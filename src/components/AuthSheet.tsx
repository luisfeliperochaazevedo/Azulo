import { LogIn, ShieldCheck, X } from 'lucide-react';
import { AzuloLogo } from './AzuloLogo';

interface AuthSheetProps {
  open: boolean;
  loading: boolean;
  onClose: () => void;
  onGoogleSignIn: () => void;
  reason?: string;
}

export function AuthSheet({ open, loading, onClose, onGoogleSignIn, reason }: AuthSheetProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/65" onClick={onClose} />
      <div className="relative w-full sm:max-w-sm bg-[var(--bg-surface)] text-[var(--text-primary)] border-t border-x-0 border-b-0 sm:border border-[var(--border-subtle)] rounded-none px-5 py-5 sm:p-6 space-y-5 shadow-2xl animate-sheet-up pb-safe">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <AzuloLogo size={36} className="mt-0.5" />
            <div>
              <h2 className="text-xl font-bold tracking-tight">Entrar no Azulo</h2>
              <p className="text-sm text-[var(--text-secondary)] mt-1">
                {reason || 'Use sua conta Google para publicar vídeos, fotos, curtir, comentar e salvar preferências.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full hover:bg-[var(--bg-elevated)] text-[var(--text-muted)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={onGoogleSignIn}
          className="w-full h-12 flex items-center justify-center gap-2.5 text-sm font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60 rounded-[var(--radius-control)] transition-colors cursor-pointer active:scale-[0.98]"
        >
          <LogIn className="w-4 h-4" />
          {loading ? 'Conectando...' : 'Continuar com Google'}
        </button>

        <div className="flex items-start gap-2.5 text-xs text-[var(--text-muted)] pt-2 border-t border-[var(--border-subtle)]">
          <ShieldCheck className="w-4 h-4 shrink-0 text-[var(--accent)] mt-0.5" />
          <p className="leading-relaxed">
            Autenticação real via Firebase. Seu e-mail permanece privado e nunca é exibido no seu perfil público.
          </p>
        </div>
      </div>
    </div>
  );
}
