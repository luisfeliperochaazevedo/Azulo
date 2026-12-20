import { Clock, Trash2 } from 'lucide-react';
import { formatRelativeTimePt, resolveMediaUrl } from '../lib/utils';
import type { InteractionItem } from '../types/app';

interface HistoryViewProps {
  signedIn: boolean;
  saveHistory: boolean;
  items: InteractionItem[];
  loading: boolean;
  onRequireAuth: (reason: string) => void;
  onOpenVideo: (videoId: string) => void;
  onRemoveItem: (videoId: string) => void;
  onClearAll: () => void;
}

export function HistoryView({
  signedIn,
  saveHistory,
  items,
  loading,
  onRequireAuth,
  onOpenVideo,
  onRemoveItem,
  onClearAll,
}: HistoryViewProps) {
  if (!signedIn) {
    return (
      <div className="max-w-md mx-auto px-5 py-20 text-center space-y-4">
        <Clock className="w-10 h-10 mx-auto text-[var(--accent)]" />
        <h1 className="text-xl font-bold">Histórico</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Entre com Google para rever os vídeos que você assistiu recentemente.
        </p>
        <button
          type="button"
          onClick={() => onRequireAuth('Entre para consultar seu histórico de vídeos.')}
          className="h-11 px-6 text-sm font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] rounded-[var(--radius-control)] cursor-pointer"
        >
          Entrar com Google
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-5 pb-24 lg:pb-10 space-y-5">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Histórico assistido</h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            {saveHistory
              ? 'Os vídeos assistidos são salvos automaticamente na sua conta.'
              : 'O salvamento de histórico está desativado nas suas configurações de privacidade.'}
          </p>
        </div>
        {items.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="h-9 px-3.5 text-xs font-medium text-rose-400 bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] rounded-[var(--radius-control)] cursor-pointer shrink-0"
          >
            Limpar tudo
          </button>
        )}
      </header>

      {loading ? (
        <p className="text-sm text-[var(--text-muted)] py-12 text-center">Carregando...</p>
      ) : items.length === 0 ? (
        <div className="text-center py-14 text-sm text-[var(--text-muted)]">
          Nenhum vídeo no histórico ainda.
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
          {items.map((item) => (
            <div key={item.videoId} className="flex items-center gap-3.5 py-3 px-1 hover:bg-[var(--bg-surface)]/50 transition-colors">
              <button
                type="button"
                onClick={() => onOpenVideo(item.videoId)}
                className="flex-1 flex items-center gap-3.5 min-w-0 text-left cursor-pointer"
              >
                <div className="w-12 h-20 rounded-[var(--radius-control)] overflow-hidden bg-[var(--bg-canvas)] shrink-0">
                  {item.posterUrl && (
                    <img
                      src={resolveMediaUrl(item.posterUrl)}
                      alt={item.caption || 'Vídeo'}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium line-clamp-2">{item.caption || 'Vídeo assistido'}</p>
                  <p className="text-xs text-[var(--text-muted)] mt-1">
                    {item.authorHandle ? `@${item.authorHandle} · ` : ''}
                    {formatRelativeTimePt(item.createdAt)}
                  </p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => onRemoveItem(item.videoId)}
                aria-label="Remover do histórico"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-[var(--text-muted)] hover:text-rose-400 cursor-pointer shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
