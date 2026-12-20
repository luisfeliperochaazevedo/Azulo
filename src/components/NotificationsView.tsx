import { Bell, Bookmark, CheckCheck, Heart, MessageCircle, Shield, UserPlus } from 'lucide-react';
import { formatRelativeTimePt } from '../lib/utils';
import type { NotificationItem } from '../types/app';

interface NotificationsViewProps {
  signedIn: boolean;
  items: NotificationItem[];
  loading: boolean;
  onRequireAuth: (reason: string) => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onOpenVideo: (videoId: string) => void;
}

export function NotificationsView({
  signedIn,
  items,
  loading,
  onRequireAuth,
  onMarkRead,
  onMarkAllRead,
  onOpenVideo,
}: NotificationsViewProps) {
  if (!signedIn) {
    return (
      <div className="max-w-md mx-auto px-5 py-20 text-center space-y-4">
        <Bell className="w-10 h-10 mx-auto text-[var(--accent)]" />
        <h1 className="text-xl font-bold">Notificações</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Entre com Google para acompanhar curtidas, novos seguidores, comentários e avisos da moderação.
        </p>
        <button
          type="button"
          onClick={() => onRequireAuth('Entre para ver suas notificações.')}
          className="h-11 px-6 text-sm font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] rounded-[var(--radius-control)] cursor-pointer"
        >
          Entrar com Google
        </button>
      </div>
    );
  }

  const unreadCount = items.filter((n) => !n.read).length;

  function renderIcon(type: NotificationItem['type']) {
    if (type === 'like') return <Heart className="w-4 h-4 text-[var(--accent)]" />;
    if (type === 'comment') return <MessageCircle className="w-4 h-4 text-[var(--accent)]" />;
    if (type === 'follow') return <UserPlus className="w-4 h-4 text-[var(--accent)]" />;
    if (type === 'favorite') return <Bookmark className="w-4 h-4 text-[var(--accent)]" />;
    if (type === 'moderation' || type === 'appeal') return <Shield className="w-4 h-4 text-amber-500" />;
    return <Bell className="w-4 h-4 text-[var(--text-muted)]" />;
  }

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 pt-5 pb-24 lg:pb-10 space-y-5">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Notificações</h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5 tabular-nums">
            {unreadCount > 0 ? `${unreadCount} não lida(s)` : 'Tudo atualizado'}
          </p>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={onMarkAllRead}
            className="h-9 px-3.5 text-xs font-medium bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] rounded-[var(--radius-control)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <CheckCheck className="w-4 h-4" /> Marcar lidas
          </button>
        )}
      </header>

      <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
        {loading && (
          <p className="py-12 text-center text-sm text-[var(--text-muted)]">Carregando...</p>
        )}
        {!loading && items.length === 0 && (
          <p className="py-14 text-center text-sm text-[var(--text-muted)]">
            Você ainda não tem notificações.
          </p>
        )}
        {!loading &&
          items.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => {
                if (!n.read) onMarkRead(n.id);
                if (n.targetVideoId) onOpenVideo(n.targetVideoId);
              }}
              className={`w-full flex items-start gap-3.5 py-4 px-2 text-left transition-colors hover:bg-[var(--bg-surface)]/60 cursor-pointer ${
                !n.read ? 'bg-[var(--accent-soft)]' : ''
              }`}
            >
              <div className="w-9 h-9 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
                {renderIcon(n.type)}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm leading-snug text-[var(--text-primary)]">{n.message}</p>
                <p className="text-xs text-[var(--text-muted)] mt-1">
                  {n.senderName} · {formatRelativeTimePt(n.createdAt)}
                </p>
              </div>
            </button>
          ))}
      </div>
    </div>
  );
}
