import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Camera,
  Clock,
  Edit3,
  Flag,
  Grid3X3,
  Heart,
  LogOut,
  Settings,
  Shield,
  Trash2,
} from 'lucide-react';
import { Avatar } from './Avatar';
import { formatCompactCount, resolveMediaUrl } from '../lib/utils';
import { compressImageFile, deleteVideoBlobLocal } from '../lib/media';
import {
  deleteVideoPermanently,
  listUserCollectionItems,
  listVideosByAuthor,
  submitBanAppeal,
  updateMyProfile,
} from '../lib/db';
import type { InteractionItem, Profile, UserRole, VideoPost } from '../types/app';

interface ProfileViewProps {
  profile: Profile | null;
  currentUser: Profile | null;
  role: UserRole;
  isFollowing: boolean;
  onRequireAuth: (reason: string) => void;
  onSignOut: () => void;
  onToggleFollow: (target: Profile) => void;
  onOpenSettings: () => void;
  onOpenHistory: () => void;
  onOpenAdmin: () => void;
  onOpenVideo: (videoId: string) => void;
  onReportUser: (target: Profile) => void;
  onProfileUpdated: (next: Profile) => void;
  onToast: (text: string, type?: 'info' | 'success' | 'error') => void;
}

type ProfileTab = 'videos' | 'likes' | 'favorites';

export function ProfileView({
  profile,
  currentUser,
  role,
  isFollowing,
  onRequireAuth,
  onSignOut,
  onToggleFollow,
  onOpenSettings,
  onOpenHistory,
  onOpenAdmin,
  onOpenVideo,
  onReportUser,
  onProfileUpdated,
  onToast,
}: ProfileViewProps) {
  const [tab, setTab] = useState<ProfileTab>('videos');
  const [videos, setVideos] = useState<VideoPost[]>([]);
  const [likedItems, setLikedItems] = useState<InteractionItem[]>([]);
  const [favoriteItems, setFavoriteItems] = useState<InteractionItem[]>([]);
  const [loading, setLoading] = useState(false);

  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [handle, setHandle] = useState('');
  const [bio, setBio] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const [appealOpen, setAppealOpen] = useState(false);
  const [appealText, setAppealText] = useState('');
  const [sendingAppeal, setSendingAppeal] = useState(false);

  const isOwnProfile = Boolean(currentUser && profile && currentUser.uid === profile.uid);
  const isMod = role === 'moderator' || role === 'admin';

  useEffect(() => {
    if (!profile) return;
    let cancelled = false;
    setLoading(true);
    listVideosByAuthor(profile.uid)
      .then((list) => {
        if (!cancelled) {
          setVideos(isOwnProfile || isMod ? list : list.filter((v) => v.visibility === 'public'));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    if (isOwnProfile) {
      Promise.all([
        listUserCollectionItems(profile.uid, 'likes'),
        listUserCollectionItems(profile.uid, 'favorites'),
      ])
        .then(([l, f]) => {
          if (!cancelled) {
            setLikedItems(l);
            setFavoriteItems(f);
          }
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [profile?.uid, isOwnProfile, isMod]);

  if (!profile) {
    return (
      <div className="max-w-md mx-auto px-5 py-20 text-center space-y-4">
        <Avatar name="A" size="xl" className="mx-auto" />
        <h1 className="text-xl font-bold">Seu perfil Azulo</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Crie sua conta com Google para publicar vídeos, acompanhar seguidores, curtidas e personalizar tudo no celular.
        </p>
        <button
          type="button"
          onClick={() => onRequireAuth('Entre para acessar e editar seu perfil.')}
          className="h-11 px-6 text-sm font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] rounded-[var(--radius-control)] cursor-pointer"
        >
          Entrar com Google
        </button>
      </div>
    );
  }

  function startEditing() {
    if (!profile) return;
    setDisplayName(profile.displayName);
    setHandle(profile.handle);
    setBio(profile.bio);
    setPhotoUrl(profile.photoUrl);
    setEditing(true);
  }

  async function handlePickAvatar(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setProcessingPhoto(true);
    try {
      const compressed = await compressImageFile(file, {
        maxWidth: 360,
        maxHeight: 360,
        quality: 0.78,
        maxChars: 110_000,
      });
      setPhotoUrl(compressed);
      onToast('Foto de perfil pronta. Toque em Salvar para confirmar.', 'info');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erro ao processar foto.', 'error');
    } finally {
      setProcessingPhoto(false);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    try {
      const synced = await updateMyProfile(profile.uid, {
        displayName,
        handle,
        bio,
        photoUrl,
        isPrivate: profile.isPrivate,
        allowComments: profile.allowComments,
      });
      onProfileUpdated({
        ...profile,
        displayName: synced.displayName,
        handle: synced.handle,
        bio: synced.bio,
        photoUrl: synced.photoUrl,
      });
      setEditing(false);
      onToast('Perfil e publicações atualizados.', 'success');
    } catch {
      onToast('Não foi possível salvar as alterações.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleAppealSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!profile || appealText.trim().length < 5) {
      onToast('Descreva o motivo com pelo menos 5 caracteres.', 'error');
      return;
    }
    setSendingAppeal(true);
    try {
      await submitBanAppeal(profile, appealText);
      setAppealOpen(false);
      setAppealText('');
      onToast('Pedido de revisão enviado à moderação.', 'success');
    } catch {
      onToast('Não foi possível enviar o pedido agora.', 'error');
    } finally {
      setSendingAppeal(false);
    }
  }

  async function handleDeleteVideo(video: VideoPost) {
    try {
      await deleteVideoPermanently(video.id, video.authorId, currentUser || undefined);
      if (video.videoUrl) await deleteVideoBlobLocal(video.videoUrl);
      setVideos((prev) => prev.filter((v) => v.id !== video.id));
      onToast('Vídeo excluído.', 'info');
    } catch {
      onToast('Não foi possível excluir este vídeo.', 'error');
    }
  }

  return (
    <div className="max-w-4xl mx-auto pt-4 pb-20 lg:pb-10 lg:px-6 space-y-5">
      {/* Restriction notice & ban appeal trigger */}
      {profile.status !== 'active' && (
        <div className="mx-4 lg:mx-0 py-3 border-y border-rose-500/40 space-y-2.5">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div className="flex-1 text-sm">
              <p className="font-semibold text-rose-600 dark:text-rose-300">
                {profile.status === 'banned' ? 'Conta banida' : 'Conta suspensa temporariamente'}
              </p>
              <p className="text-[var(--text-secondary)] mt-0.5">
                {profile.banReason || 'Restrição aplicada pela moderação.'}
              </p>
            </div>
          </div>
          {isOwnProfile && (
            <button
              type="button"
              onClick={() => setAppealOpen(true)}
              className="h-9 px-4 text-xs font-semibold bg-[var(--bg-elevated)] hover:opacity-90 rounded-[var(--radius-control)] cursor-pointer"
            >
              Pedir revisão da decisão
            </button>
          )}
        </div>
      )}

      {/* Profile Header */}
      <header className="px-4 lg:px-0 flex flex-col sm:flex-row items-center sm:items-start gap-4 text-center sm:text-left">
        <Avatar src={profile.photoUrl} name={profile.displayName} size="xl" />
        <div className="flex-1 min-w-0 space-y-2.5">
          <div>
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <h1 className="text-2xl font-bold tracking-tight">{profile.displayName}</h1>
              {isOwnProfile && role !== 'user' && (
                <span className="text-xs font-medium text-[var(--accent)]">
                  · {role === 'admin' ? 'Administrador' : 'Moderador'}
                </span>
              )}
            </div>
            <p className="text-sm text-[var(--text-muted)]">@{profile.handle}</p>
          </div>

          {profile.bio && (
            <p className="text-sm text-[var(--text-secondary)] max-w-lg leading-relaxed">
              {profile.bio}
            </p>
          )}

          {/* Clean unboxed tabular stats */}
          <div className="flex items-center justify-center sm:justify-start gap-6 pt-1 text-sm">
            <div>
              <span className="font-bold tabular-nums">{formatCompactCount(profile.followersCount)}</span>{' '}
              <span className="text-[var(--text-muted)]">seguidores</span>
            </div>
            <div>
              <span className="font-bold tabular-nums">{formatCompactCount(profile.followingCount)}</span>{' '}
              <span className="text-[var(--text-muted)]">seguindo</span>
            </div>
            <div>
              <span className="font-bold tabular-nums">{formatCompactCount(profile.likesReceived)}</span>{' '}
              <span className="text-[var(--text-muted)]">curtidas</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-2">
            {isOwnProfile ? (
              <>
                <button
                  type="button"
                  onClick={startEditing}
                  className="h-10 px-4 text-sm font-medium bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] rounded-[var(--radius-control)] inline-flex items-center gap-2 cursor-pointer"
                >
                  <Edit3 className="w-4 h-4" /> Editar perfil
                </button>
                <button
                  type="button"
                  onClick={onOpenHistory}
                  className="h-10 px-4 text-sm font-medium bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] rounded-[var(--radius-control)] inline-flex items-center gap-2 cursor-pointer"
                >
                  <Clock className="w-4 h-4" /> Histórico
                </button>
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="h-10 px-4 text-sm font-medium bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] rounded-[var(--radius-control)] inline-flex items-center gap-2 cursor-pointer"
                >
                  <Settings className="w-4 h-4" /> Ajustes
                </button>
                {isMod && (
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    className="h-10 px-4 text-sm font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] rounded-[var(--radius-control)] inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Shield className="w-4 h-4" /> Moderação
                  </button>
                )}
                <button
                  type="button"
                  onClick={onSignOut}
                  className="h-10 px-3 text-sm text-[var(--text-muted)] hover:text-rose-400 rounded-[var(--radius-control)] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" /> Sair
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onToggleFollow(profile)}
                  className={`h-10 px-6 text-sm font-semibold rounded-[var(--radius-control)] transition-colors cursor-pointer ${
                    isFollowing
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                      : 'bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white'
                  }`}
                >
                  {isFollowing ? 'Seguindo' : 'Seguir'}
                </button>
                <button
                  type="button"
                  onClick={() => onReportUser(profile)}
                  className="h-10 px-4 text-sm text-[var(--text-muted)] hover:text-rose-400 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[var(--radius-control)] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Flag className="w-4 h-4" /> Denunciar
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Tabs */}
      <div className="grid grid-cols-3 border-y border-[var(--border-subtle)] sm:flex sm:items-center sm:gap-1 sm:border-t-0">
        <button
          type="button"
          onClick={() => setTab('videos')}
          className={`flex items-center justify-center gap-1.5 px-4 h-11 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
            tab === 'videos'
              ? 'border-[var(--accent)] text-[var(--text-primary)]'
              : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Grid3X3 className="w-4 h-4" /> Vídeos
        </button>
        {isOwnProfile && (
          <>
            <button
              type="button"
              onClick={() => setTab('likes')}
              className={`flex items-center justify-center gap-1.5 px-4 h-11 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
                tab === 'likes'
                  ? 'border-[var(--accent)] text-[var(--text-primary)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Heart className="w-4 h-4" /> Curtidos
            </button>
            <button
              type="button"
              onClick={() => setTab('favorites')}
              className={`flex items-center justify-center gap-1.5 px-4 h-11 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
                tab === 'favorites'
                  ? 'border-[var(--accent)] text-[var(--text-primary)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Bookmark className="w-4 h-4" /> Favoritos
            </button>
          </>
        )}
      </div>

      {/* Grid content — tight 3-column TikTok / Reels edge-to-edge grid */}
      {tab === 'videos' && (
        loading ? (
          <p className="text-sm text-[var(--text-muted)] py-10 text-center">Carregando vídeos...</p>
        ) : videos.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)] py-12 text-center">
            Nenhum vídeo publicado ainda.
          </p>
        ) : (
          <div className="grid grid-cols-3 gap-[2px]">
            {videos.map((v) => (
              <div
                key={v.id}
                className="relative aspect-[3/4] overflow-hidden bg-[var(--bg-surface)] group rounded-none"
              >
                <button
                  type="button"
                  onClick={() => onOpenVideo(v.id)}
                  className="w-full h-full block cursor-pointer"
                >
                  <img
                    src={resolveMediaUrl(v.posterUrl)}
                    alt={v.caption}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                  <div className="absolute bottom-1.5 left-2 right-2 text-left text-white">
                    <p className="text-[11px] font-semibold tabular-nums drop-shadow">
                      {formatCompactCount(v.likesCount)} curt.
                      {v.visibility === 'removed' ? ' · Removido' : ''}
                    </p>
                  </div>
                </button>
                {(isOwnProfile || isMod) && (
                  <button
                    type="button"
                    onClick={() => handleDeleteVideo(v)}
                    aria-label="Excluir vídeo"
                    className="absolute top-1.5 right-1.5 w-7 h-7 bg-black/60 text-white/90 hover:text-rose-400 flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer rounded-none"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )
      )}

      {(tab === 'likes' || tab === 'favorites') && (
        <div className="grid grid-cols-3 gap-[2px]">
          {(tab === 'likes' ? likedItems : favoriteItems).length === 0 ? (
            <p className="col-span-full text-sm text-[var(--text-muted)] py-12 text-center">
              {tab === 'likes'
                ? 'Os vídeos que você curtir aparecem aqui.'
                : 'Os vídeos que você favoritar aparecem aqui.'}
            </p>
          ) : (
            (tab === 'likes' ? likedItems : favoriteItems).map((item) => (
              <button
                key={item.videoId}
                type="button"
                onClick={() => onOpenVideo(item.videoId)}
                className="relative aspect-[3/4] overflow-hidden bg-[var(--bg-surface)] text-left cursor-pointer rounded-none"
              >
                {item.posterUrl && (
                  <img
                    src={resolveMediaUrl(item.posterUrl)}
                    alt={item.caption || 'Vídeo'}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                <div className="absolute bottom-1.5 left-2 right-2 text-white">
                  {item.authorHandle && (
                    <p className="text-[11px] font-semibold truncate">@{item.authorHandle}</p>
                  )}
                </div>
              </button>
            ))
          )}
        </div>
      )}

      {/* Edit Profile Modal — 100% straight-edged flush on mobile */}
      {editing && (
        <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center">
          <div className="absolute inset-0 bg-black/65" onClick={() => setEditing(false)} />
          <form
            onSubmit={handleSaveProfile}
            className="relative w-full sm:max-w-md bg-[var(--bg-surface)] border-t border-x-0 border-b-0 sm:border border-[var(--border-subtle)] rounded-none px-5 py-5 space-y-4 max-h-[90dvh] overflow-y-auto shadow-2xl animate-sheet-up pb-safe"
          >
            <h2 className="text-lg font-bold">Editar perfil</h2>

            {/* Device Avatar Upload */}
            <div className="flex items-center gap-4 py-1">
              <div className="relative">
                <Avatar src={photoUrl} name={displayName || profile.displayName} size="lg" />
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  aria-label="Trocar foto de perfil"
                  className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-[var(--accent)] text-white flex items-center justify-center shadow cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-1">
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePickAvatar}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={processingPhoto}
                  onClick={() => photoInputRef.current?.click()}
                  className="h-9 px-3.5 text-xs font-semibold bg-[var(--bg-elevated)] hover:opacity-90 rounded-[var(--radius-control)] cursor-pointer"
                >
                  {processingPhoto ? 'Otimizando...' : 'Escolher foto do dispositivo'}
                </button>
                <p className="text-[11px] text-[var(--text-muted)]">
                  JPG, PNG ou WebP · redimensionada automaticamente.
                </p>
              </div>
            </div>

            <label className="block space-y-1">
              <span className="text-xs text-[var(--text-secondary)]">Nome exibido</span>
              <input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={60}
                required
                className="w-full h-11 px-3.5 text-sm bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded-[var(--radius-control)] focus:outline-none focus:border-[var(--accent)]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-[var(--text-secondary)]">Nome de usuário (@)</span>
              <input
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                maxLength={32}
                required
                className="w-full h-11 px-3.5 text-sm bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded-[var(--radius-control)] focus:outline-none focus:border-[var(--accent)]"
              />
              <span className="text-[11px] text-[var(--text-muted)]">
                O novo @ é atualizado em todos os seus vídeos publicados.
              </span>
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-[var(--text-secondary)]">Biografia</span>
              <textarea
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                maxLength={240}
                rows={3}
                className="w-full px-3.5 py-2.5 text-sm bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded-[var(--radius-control)] focus:outline-none focus:border-[var(--accent)] resize-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-[var(--text-secondary)]">Ou URL da foto (https://)</span>
              <input
                type="url"
                value={photoUrl.startsWith('data:') ? '' : photoUrl}
                onChange={(e) => setPhotoUrl(e.target.value)}
                maxLength={500}
                placeholder="https://..."
                className="w-full h-11 px-3.5 text-sm bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded-[var(--radius-control)] focus:outline-none focus:border-[var(--accent)]"
              />
            </label>
            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="flex-1 h-11 text-sm font-medium bg-[var(--bg-elevated)] rounded-[var(--radius-control)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving || processingPhoto}
                className="flex-1 h-11 text-sm font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 rounded-[var(--radius-control)] cursor-pointer"
              >
                {saving ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Ban Appeal Modal — 100% straight-edged flush on mobile */}
      {appealOpen && (
        <div className="fixed inset-0 z-[85] flex items-end sm:items-center justify-center">
          <div className="absolute inset-0 bg-black/65" onClick={() => setAppealOpen(false)} />
          <form
            onSubmit={handleAppealSubmit}
            className="relative w-full sm:max-w-md bg-[var(--bg-surface)] border-t border-x-0 border-b-0 sm:border border-[var(--border-subtle)] rounded-none px-5 py-5 space-y-4 shadow-2xl animate-sheet-up pb-safe"
          >
            <h2 className="text-lg font-bold">Solicitar revisão</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Explique por que sua conta deve ser reavaliada pela equipe de moderação.
            </p>
            <textarea
              value={appealText}
              onChange={(e) => setAppealText(e.target.value)}
              maxLength={600}
              minLength={5}
              required
              rows={4}
              placeholder="Escreva sua justificativa..."
              className="w-full px-3.5 py-2.5 text-sm bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded-[var(--radius-control)] focus:outline-none focus:border-[var(--accent)] resize-none"
            />
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setAppealOpen(false)}
                className="flex-1 h-11 text-sm font-medium bg-[var(--bg-elevated)] rounded-[var(--radius-control)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={sendingAppeal}
                className="flex-1 h-11 text-sm font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] rounded-[var(--radius-control)] cursor-pointer"
              >
                {sendingAppeal ? 'Enviando...' : 'Enviar pedido'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
