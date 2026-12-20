import { useEffect, useRef, useState } from 'react';
import { Film, Globe, ImagePlus, Lock, Music2, Trash2, Upload, Video } from 'lucide-react';
import { POSTER_PRESETS, type Profile } from '../types/app';
import { createSafeId, extractHashtags, resolveMediaUrl, sanitizeSafeUrl } from '../lib/utils';
import {
  compressImageFile,
  extractVideoPosterAndDuration,
  saveVideoBlobLocal,
} from '../lib/media';
import { publishVideo } from '../lib/db';

interface PublishViewProps {
  profile: Profile | null;
  allowUploads: boolean;
  onRequireAuth: (reason: string) => void;
  onPublished: (videoId: string) => void;
  onToast: (text: string, type?: 'info' | 'success' | 'error') => void;
}

export function PublishView({
  profile,
  allowUploads,
  onRequireAuth,
  onPublished,
  onToast,
}: PublishViewProps) {
  const [caption, setCaption] = useState('');
  const [extraTags, setExtraTags] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [posterUrl, setPosterUrl] = useState(POSTER_PRESETS[0].url);
  const [customPosterUrl, setCustomPosterUrl] = useState('');
  const [soundName, setSoundName] = useState(POSTER_PRESETS[0].soundName);
  const [durationSec, setDurationSec] = useState(15);
  const [visibility, setVisibility] = useState<'public' | 'followers'>('public');

  const [selectedVideoFile, setSelectedVideoFile] = useState<File | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState('');
  const [processingMedia, setProcessingMedia] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showUrlInputs, setShowUrlInputs] = useState(false);

  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
    };
  }, [videoPreviewUrl]);

  const effectivePoster = customPosterUrl || posterUrl;
  const parsedTags = Array.from(
    new Set([
      ...extractHashtags(caption),
      ...extraTags
        .split(/[\s,]+/)
        .map((t) => t.replace(/^#/, '').toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 32))
        .filter(Boolean),
    ])
  ).slice(0, 10);

  if (!profile) {
    return (
      <div className="max-w-lg mx-auto px-5 py-16 text-center space-y-4">
        <Film className="w-10 h-10 mx-auto text-[var(--accent)]" />
        <h1 className="text-xl font-bold">Publicar vídeo ou foto</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Entre com sua conta Google para enviar vídeos ou fotos diretamente do seu dispositivo.
        </p>
        <button
          type="button"
          onClick={() => onRequireAuth('Entre para publicar no Azulo.')}
          className="h-11 px-6 text-sm font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] rounded-[var(--radius-control)] cursor-pointer"
        >
          Entrar com Google
        </button>
      </div>
    );
  }

  if (!allowUploads) {
    return (
      <div className="max-w-lg mx-auto px-5 py-16 text-center space-y-3">
        <Lock className="w-9 h-9 mx-auto text-[var(--text-muted)]" />
        <h1 className="text-lg font-bold">Publicações pausadas</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          A administração desativou temporariamente o envio de novos vídeos.
        </p>
      </div>
    );
  }

  if (profile.status === 'banned' || profile.status === 'suspended') {
    return (
      <div className="max-w-lg mx-auto px-5 py-16 text-center space-y-3">
        <Lock className="w-9 h-9 mx-auto text-rose-400" />
        <h1 className="text-lg font-bold">
          {profile.status === 'banned' ? 'Conta banida' : 'Conta suspensa'}
        </h1>
        <p className="text-sm text-[var(--text-secondary)]">
          {profile.banReason || 'Você não pode publicar enquanto houver uma restrição ativa.'}
        </p>
      </div>
    );
  }

  async function handlePickVideo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setProcessingMedia(true);
    try {
      const { posterDataUrl, durationSec: detectedSec } = await extractVideoPosterAndDuration(file);
      if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
      setSelectedVideoFile(file);
      setVideoPreviewUrl(URL.createObjectURL(file));
      setCustomPosterUrl(posterDataUrl);
      setDurationSec(detectedSec);
      setVideoUrl('');
      onToast(`Vídeo carregado (${detectedSec}s).`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erro ao processar o vídeo.', 'error');
    } finally {
      setProcessingMedia(false);
    }
  }

  async function handlePickPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setProcessingMedia(true);
    try {
      const compressed = await compressImageFile(file, {
        maxWidth: 720,
        maxHeight: 1280,
        quality: 0.78,
        maxChars: 250_000,
      });
      if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
      setSelectedVideoFile(null);
      setVideoPreviewUrl('');
      setCustomPosterUrl(compressed);
      onToast('Foto otimizada e pronta para publicar.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erro ao processar a foto.', 'error');
    } finally {
      setProcessingMedia(false);
    }
  }

  function clearSelectedMedia() {
    if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
    setSelectedVideoFile(null);
    setVideoPreviewUrl('');
    setCustomPosterUrl('');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    if (!caption.trim()) {
      onToast('Escreva uma legenda antes de publicar.', 'error');
      return;
    }
    if (!selectedVideoFile && videoUrl.trim() && !sanitizeSafeUrl(videoUrl)) {
      onToast('Informe um link de vídeo válido (https:// ou http://).', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const newVideoId = createSafeId('vid');
      let finalVideoUrl = videoUrl.trim();
      if (selectedVideoFile) {
        finalVideoUrl = await saveVideoBlobLocal(newVideoId, selectedVideoFile);
      }

      const id = await publishVideo(profile, {
        videoId: newVideoId,
        caption: caption.trim(),
        hashtags: parsedTags,
        videoUrl: finalVideoUrl,
        posterUrl: effectivePoster,
        soundName,
        durationSec,
        visibility,
      });
      setCaption('');
      setExtraTags('');
      setVideoUrl('');
      clearSelectedMedia();
      onToast('Publicado com sucesso!', 'success');
      onPublished(id);
    } catch {
      onToast('Não foi possível publicar agora. Tente novamente.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-5 pb-24 lg:pb-12">
      <header className="mb-6 pb-4 border-b border-[var(--border-subtle)]">
        <h1 className="text-2xl font-bold tracking-tight">Publicar</h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">
          Envie um vídeo ou foto direto do celular, adicione legenda e publique no feed.
        </p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-[1fr_260px] gap-8 items-start">
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Device Upload Triggers */}
          <div className="space-y-3">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Enviar do dispositivo
            </span>
            <input
              ref={videoInputRef}
              type="file"
              accept="video/*"
              onChange={handlePickVideo}
              className="hidden"
            />
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              onChange={handlePickPhoto}
              className="hidden"
            />
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={processingMedia}
                onClick={() => videoInputRef.current?.click()}
                className="h-24 flex flex-col items-center justify-center gap-2 border border-dashed border-[var(--accent)]/60 hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] rounded-[var(--radius-card)] transition-colors cursor-pointer"
              >
                <Video className="w-6 h-6 text-[var(--accent)]" />
                <span className="text-xs font-semibold">Escolher vídeo</span>
              </button>
              <button
                type="button"
                disabled={processingMedia}
                onClick={() => photoInputRef.current?.click()}
                className="h-24 flex flex-col items-center justify-center gap-2 border border-dashed border-[var(--border-subtle)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] rounded-[var(--radius-card)] transition-colors cursor-pointer"
              >
                <ImagePlus className="w-6 h-6 text-[var(--accent)]" />
                <span className="text-xs font-semibold">Escolher foto</span>
              </button>
            </div>

            {processingMedia && (
              <p className="text-xs text-[var(--accent)]">Otimizando mídia selecionada...</p>
            )}

            {(selectedVideoFile || customPosterUrl) && (
              <div className="flex items-center justify-between gap-3 py-2 border-b border-[var(--border-subtle)]">
                <p className="text-xs text-[var(--text-secondary)] truncate">
                  {selectedVideoFile
                    ? `Vídeo: ${selectedVideoFile.name} · ${durationSec}s`
                    : 'Foto pronta para publicação'}
                </p>
                <button
                  type="button"
                  onClick={clearSelectedMedia}
                  className="text-xs text-rose-400 hover:underline inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Remover
                </button>
              </div>
            )}

            {selectedVideoFile && (
              <p className="text-xs text-[var(--text-muted)]">
                A miniatura é salva na nuvem para todos; o arquivo de vídeo fica pronto para reprodução rápida neste dispositivo.
              </p>
            )}

            {/* Mobile live preview inline */}
            <div className="md:hidden pt-1">
              <div className="relative aspect-[9/16] max-h-[300px] mx-auto rounded-[var(--radius-card)] overflow-hidden bg-[#040812]">
                {videoPreviewUrl ? (
                  <video
                    src={videoPreviewUrl}
                    poster={resolveMediaUrl(effectivePoster)}
                    controls
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <img
                    src={resolveMediaUrl(effectivePoster)}
                    alt="Prévia"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
            </div>
          </div>

          {/* Caption */}
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--text-secondary)]">Legenda</span>
            <textarea
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              maxLength={300}
              rows={3}
              required
              placeholder="Escreva uma legenda... use #hashtags para facilitar a busca"
              className="w-full px-3.5 py-3 text-sm bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)] rounded-[var(--radius-control)] focus:outline-none focus:border-[var(--accent)] resize-none"
            />
            <span className="block text-right text-xs text-[var(--text-muted)] tabular-nums">
              {caption.length}/300
            </span>
          </label>

          {/* Extra Hashtags */}
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Hashtags extras
            </span>
            <input
              type="text"
              value={extraTags}
              onChange={(e) => setExtraTags(e.target.value)}
              placeholder="viagem musica design"
              className="w-full h-11 px-3.5 text-sm bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)] rounded-[var(--radius-control)] focus:outline-none focus:border-[var(--accent)]"
            />
            {parsedTags.length > 0 && (
              <p className="text-xs text-[var(--accent)]">
                {parsedTags.map((t) => `#${t}`).join(' · ')}
              </p>
            )}
          </label>

          {/* Curated vertical covers (shown if no device file picked) */}
          {!selectedVideoFile && (
            <div className="space-y-2">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                Ou escolha uma capa pronta
              </span>
              <div className="grid grid-cols-5 gap-2">
                {POSTER_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setPosterUrl(preset.url);
                      setCustomPosterUrl('');
                      setSoundName(preset.soundName);
                    }}
                    className={`relative aspect-[9/16] rounded-[var(--radius-control)] overflow-hidden border-2 transition-transform cursor-pointer ${
                      !customPosterUrl && posterUrl === preset.url
                        ? 'border-[var(--accent)] scale-[0.97]'
                        : 'border-transparent opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={resolveMediaUrl(preset.url)}
                      alt={preset.label}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Optional external URL section */}
          <div>
            <button
              type="button"
              onClick={() => setShowUrlInputs((prev) => !prev)}
              className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
            >
              {showUrlInputs ? 'Ocultar opção por link (URL)' : 'Ou usar link externo de vídeo / capa'}
            </button>
            {showUrlInputs && (
              <div className="mt-3 space-y-3">
                <input
                  type="url"
                  value={videoUrl}
                  onChange={(e) => {
                    setVideoUrl(e.target.value);
                    if (e.target.value) {
                      setSelectedVideoFile(null);
                      if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
                      setVideoPreviewUrl('');
                    }
                  }}
                  maxLength={800}
                  placeholder="URL direta do vídeo (https://.../video.mp4)"
                  className="w-full h-11 px-3.5 text-sm bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)] rounded-[var(--radius-control)] focus:outline-none focus:border-[var(--accent)]"
                />
                <input
                  type="url"
                  value={customPosterUrl.startsWith('data:') ? '' : customPosterUrl}
                  onChange={(e) => setCustomPosterUrl(e.target.value)}
                  maxLength={800}
                  placeholder="URL da imagem de capa (https://...)"
                  className="w-full h-11 px-3.5 text-sm bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)] rounded-[var(--radius-control)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
            )}
          </div>

          {/* Sound & Duration */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[var(--text-secondary)] flex items-center gap-1.5">
                <Music2 className="w-3.5 h-3.5" /> Trilha / Som
              </span>
              <input
                type="text"
                value={soundName}
                onChange={(e) => setSoundName(e.target.value)}
                maxLength={100}
                className="w-full h-11 px-3.5 text-sm bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)] rounded-[var(--radius-control)] focus:outline-none focus:border-[var(--accent)]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                Duração (seg)
              </span>
              <input
                type="number"
                min={1}
                max={600}
                value={durationSec}
                onChange={(e) => setDurationSec(Number(e.target.value) || 15)}
                className="w-full h-11 px-3.5 text-sm bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)] rounded-[var(--radius-control)] focus:outline-none focus:border-[var(--accent)] tabular-nums"
              />
            </label>
          </div>

          {/* Visibility */}
          <div className="space-y-2">
            <span className="text-xs font-medium text-[var(--text-secondary)]">Visibilidade</span>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setVisibility('public')}
                className={`h-11 px-3 text-sm font-medium rounded-[var(--radius-control)] border flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                  visibility === 'public'
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                }`}
              >
                <Globe className="w-4 h-4" /> Público
              </button>
              <button
                type="button"
                onClick={() => setVisibility('followers')}
                className={`h-11 px-3 text-sm font-medium rounded-[var(--radius-control)] border flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                  visibility === 'followers'
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                }`}
              >
                <Lock className="w-4 h-4" /> Seguidores
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || processingMedia}
            className="w-full h-12 flex items-center justify-center gap-2 text-sm font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 rounded-[var(--radius-control)] transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            {submitting ? 'Publicando...' : 'Publicar no Azulo'}
          </button>
        </form>

        {/* Desktop Live Preview */}
        <aside className="hidden md:block sticky top-6">
          <p className="text-xs font-medium text-[var(--text-muted)] mb-2">Prévia no feed</p>
          <div className="relative aspect-[9/16] rounded-[var(--radius-card)] overflow-hidden bg-[#040812]">
            {videoPreviewUrl ? (
              <video
                src={videoPreviewUrl}
                poster={resolveMediaUrl(effectivePoster)}
                controls
                playsInline
                muted
                className="w-full h-full object-cover"
              />
            ) : (
              <img
                src={resolveMediaUrl(effectivePoster)}
                alt="Prévia da capa"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-transparent pointer-events-none" />
            <div className="absolute bottom-4 left-3.5 right-3.5 text-white space-y-1 pointer-events-none">
              <p className="text-xs font-bold">@{profile.handle}</p>
              <p className="text-xs text-white/90 line-clamp-3">
                {caption || 'Sua legenda aparecerá aqui.'}
              </p>
              <p className="text-[11px] text-[var(--accent-light)] truncate">{soundName}</p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
