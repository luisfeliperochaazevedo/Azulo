import { useEffect, useState } from 'react';
import { Flag, Send, ShieldAlert, Trash2, X } from 'lucide-react';
import { Avatar } from './Avatar';
import { formatRelativeTimePt } from '../lib/utils';
import { addComment, deleteOrModerateComment, listComments } from '../lib/db';
import type { Profile, UserRole, VideoComment, VideoPost } from '../types/app';

interface CommentsSheetProps {
  video: VideoPost | null;
  profile: Profile | null;
  profilesById: Map<string, Profile>;
  role: UserRole;
  allowCommentsGlobal: boolean;
  onClose: () => void;
  onRequireAuth: (reason: string) => void;
  onCommentCountChange: (videoId: string, delta: number) => void;
  onReportComment: (comment: VideoComment) => void;
  onToast: (text: string, type?: 'info' | 'success' | 'error') => void;
  variant?: 'sheet' | 'panel';
}

export function CommentsSheet({
  video,
  profile,
  profilesById,
  role,
  allowCommentsGlobal,
  onClose,
  onRequireAuth,
  onCommentCountChange,
  onReportComment,
  onToast,
  variant = 'sheet',
}: CommentsSheetProps) {
  const [comments, setComments] = useState<VideoComment[]>([]);
  const [loading, setLoading] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!video) return;
    let cancelled = false;
    setLoading(true);
    listComments(video.id)
      .then((list) => {
        if (!cancelled) setComments(list);
      })
      .catch(() => {
        if (!cancelled) onToast('Não foi possível carregar os comentários.', 'error');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [video?.id]);

  if (!video) return null;

  const isMod = role === 'moderator' || role === 'admin';
  const canPost = allowCommentsGlobal && profile?.status !== 'banned';

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!video) return;
    if (!profile) {
      onRequireAuth('Entre com sua conta Google para comentar.');
      return;
    }
    if (profile.status === 'banned') {
      onToast('Sua conta está impedida de comentar.', 'error');
      return;
    }
    const clean = text.trim();
    if (!clean) return;
    setSending(true);
    try {
      const created = await addComment(profile, video, clean);
      setComments((prev) => [created, ...prev]);
      setText('');
      onCommentCountChange(video.id, 1);
    } catch {
      onToast('Erro ao publicar comentário.', 'error');
    } finally {
      setSending(false);
    }
  }

  async function handleRemove(comment: VideoComment) {
    if (!video) return;
    try {
      const isModAction = isMod && comment.authorId !== profile?.uid;
      await deleteOrModerateComment(video.id, comment.id, isModAction, profile || undefined);
      setComments((prev) => prev.filter((c) => c.id !== comment.id));
      onCommentCountChange(video.id, -1);
      onToast(isModAction ? 'Comentário removido pela moderação.' : 'Comentário excluído.', 'info');
    } catch {
      onToast('Não foi possível remover este comentário.', 'error');
    }
  }

  const content = (
    <div className="flex flex-col h-full w-full bg-[var(--bg-surface)] text-[var(--text-primary)] rounded-none">
      <div className="flex items-center justify-between px-4 h-12 border-b border-[var(--border-subtle)] shrink-0">
        <div className="flex items-center gap-1.5">
          <h3 className="text-sm font-bold">Comentários</h3>
          <span className="text-xs text-[var(--text-muted)] tabular-nums">
            {comments.length || video.commentsCount}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar comentários"
          className="w-10 h-10 -mr-2 flex items-center justify-center hover:bg-[var(--bg-elevated)] cursor-pointer rounded-none"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
        {loading && (
          <p className="text-sm text-[var(--text-muted)] text-center py-8">Carregando...</p>
        )}
        {!loading && comments.length === 0 && (
          <p className="text-sm text-[var(--text-muted)] text-center py-12">
            Nenhum comentário ainda. Seja o primeiro a comentar.
          </p>
        )}
        {!loading &&
          comments.map((c) => {
            const liveAuthor = profilesById.get(c.authorId);
            const authorHandle = liveAuthor?.handle || c.authorHandle;
            const authorName = liveAuthor?.displayName || c.authorName;
            const authorPhoto = liveAuthor?.photoUrl || c.authorPhoto;
            const canDelete = profile?.uid === c.authorId || isMod;
            return (
              <div key={c.id} className="flex items-start gap-3">
                <Avatar src={authorPhoto} name={authorName} size="sm" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                    <span className="font-semibold text-[var(--text-secondary)] truncate">
                      @{authorHandle}
                    </span>
                    <span className="shrink-0">{formatRelativeTimePt(c.createdAt)}</span>
                  </div>
                  <p className="text-[13.5px] text-[var(--text-primary)] mt-0.5 leading-snug break-words">
                    {c.text}
                  </p>
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  {profile && profile.uid !== c.authorId && (
                    <button
                      type="button"
                      onClick={() => onReportComment(c)}
                      title="Denunciar comentário"
                      aria-label="Denunciar comentário"
                      className="w-8 h-8 flex items-center justify-center text-[var(--text-muted)] hover:text-rose-400 cursor-pointer"
                    >
                      <Flag className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => handleRemove(c)}
                      title={isMod && profile?.uid !== c.authorId ? 'Remover pela moderação' : 'Excluir'}
                      aria-label="Remover comentário"
                      className="w-8 h-8 flex items-center justify-center text-[var(--text-muted)] hover:text-rose-400 cursor-pointer"
                    >
                      {isMod && profile?.uid !== c.authorId ? (
                        <ShieldAlert className="w-3.5 h-3.5" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
      </div>

      <form
        onSubmit={handleSubmit}
        className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center shrink-0 pb-safe"
      >
        {canPost ? (
          <div className="flex items-center w-full gap-2 px-3 py-2.5">
            {profile && <Avatar src={profile.photoUrl} name={profile.displayName} size="sm" />}
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={500}
              placeholder={profile ? 'Adicione um comentário...' : 'Entre para comentar...'}
              className="flex-1 h-10 px-3 text-sm bg-[var(--bg-canvas)] text-[var(--text-primary)] border border-[var(--border-subtle)] rounded-none focus:outline-none focus:border-[var(--accent)]"
            />
            <button
              type="submit"
              disabled={sending || !text.trim()}
              aria-label="Enviar comentário"
              className="w-10 h-10 flex items-center justify-center bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-40 text-white rounded-none transition-colors cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <p className="text-xs text-[var(--text-muted)] w-full text-center py-3 px-4">
            {allowCommentsGlobal
              ? 'Sua conta não pode enviar comentários no momento.'
              : 'Comentários estão temporariamente desativados pela administração.'}
          </p>
        )}
      </form>
    </div>
  );

  if (variant === 'panel') {
    return (
      <div className="h-full border-l border-[var(--border-subtle)] overflow-hidden rounded-none">
        {content}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[70]">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="fixed inset-x-0 bottom-0 w-full h-[68dvh] rounded-none overflow-hidden border-t border-x-0 border-b-0 border-[var(--border-subtle)] animate-sheet-up">
        {content}
      </div>
    </div>
  );
}
