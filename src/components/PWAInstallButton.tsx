import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { AzuloLogo } from './AzuloLogo';

interface PWAInstallButtonProps {
  variant?: 'button' | 'row';
}

export function PWAInstallButton({ variant = 'button' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (!isInstallable && !isIOS) {
    return null;
  }

  const handleClick = () => {
    if (isInstallable) {
      void install();
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      {variant === 'row' ? (
        <button
          type="button"
          onClick={handleClick}
          className="w-full px-4 sm:px-6 py-4 flex items-center gap-3.5 text-left hover:bg-[var(--bg-surface)] active:bg-[var(--bg-elevated)] transition-colors cursor-pointer"
        >
          <span className="w-9 h-9 rounded-[var(--radius-control)] bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
            <Download className="w-5 h-5" />
          </span>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
              Instalar aplicativo
            </p>
            <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">
              {isIOS
                ? 'Adicionar Azulo à tela inicial do iPhone ou iPad.'
                : 'Instale o Azulo no seu aparelho para abrir em tela cheia.'}
            </p>
          </div>
          <span className="text-xs font-semibold text-[var(--accent)] shrink-0">
            {isIOS ? 'Como fazer' : 'Instalar'}
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className="w-full h-10 px-3 flex items-center justify-center gap-2 text-xs font-semibold text-[var(--accent)] bg-[var(--accent-soft)] hover:opacity-90 rounded-[var(--radius-control)] transition-opacity cursor-pointer"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>{isIOS ? 'Instalar no iOS' : 'Instalar aplicativo'}</span>
        </button>
      )}

      {showIOSGuide && (
        <div className="fixed inset-0 z-[85] flex items-end sm:items-center justify-center">
          <div
            className="absolute inset-0 bg-black/60"
            onClick={() => setShowIOSGuide(false)}
          />
          <div className="relative w-full sm:max-w-sm bg-[var(--bg-surface)] text-[var(--text-primary)] border-t border-x-0 border-b-0 sm:border border-[var(--border-subtle)] rounded-none px-5 py-5 space-y-4 shadow-2xl animate-sheet-up pb-safe">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <AzuloLogo size={36} />
                <div>
                  <h2 className="text-base font-bold leading-tight">Instalar Azulo</h2>
                  <p className="text-xs text-[var(--text-muted)]">iPhone e iPad (Safari)</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Fechar"
                className="w-9 h-9 flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <ol className="space-y-2.5 text-sm text-[var(--text-secondary)]">
              <li className="flex items-start gap-2.5">
                <span className="font-bold text-[var(--accent)] shrink-0">1.</span>
                <span>
                  Toque no ícone <strong className="text-[var(--text-primary)] inline-flex items-center gap-1"><Share className="w-3.5 h-3.5" /> Compartilhar</strong> na barra do Safari.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-bold text-[var(--accent)] shrink-0">2.</span>
                <span>
                  Role as opções e toque em <strong className="text-[var(--text-primary)]">Adicionar à Tela de Início</strong>.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-bold text-[var(--accent)] shrink-0">3.</span>
                <span>
                  Confirme em <strong className="text-[var(--text-primary)]">Adicionar</strong> para abrir como aplicativo.
                </span>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full h-11 text-sm font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] rounded-[var(--radius-control)] cursor-pointer"
            >
              Entendi
            </button>
          </div>
        </div>
      )}
    </>
  );
}
