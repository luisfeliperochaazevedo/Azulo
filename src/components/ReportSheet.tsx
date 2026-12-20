import { useState } from 'react';
import { Flag, X } from 'lucide-react';
import type { ReportSeverity, ReportTargetType } from '../types/app';

interface ReportSheetProps {
  open: boolean;
  targetType: ReportTargetType;
  targetLabel: string;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (payload: { reason: string; severity: ReportSeverity; details: string }) => void;
}

const REASONS: { label: string; severity: ReportSeverity }[] = [
  { label: 'Spam ou conteúdo repetitivo', severity: 'low' },
  { label: 'Assédio ou discurso abusivo', severity: 'high' },
  { label: 'Desinformação prejudicial', severity: 'medium' },
  { label: 'Conteúdo impróprio ou sensível', severity: 'high' },
  { label: 'Violação grave / risco à segurança', severity: 'critical' },
  { label: 'Falsa identidade ou fraude', severity: 'critical' },
];

export function ReportSheet({
  open,
  targetType,
  targetLabel,
  submitting,
  onClose,
  onSubmit,
}: ReportSheetProps) {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [details, setDetails] = useState('');

  if (!open) return null;

  const typeLabel =
    targetType === 'video' ? 'vídeo' : targetType === 'comment' ? 'comentário' : 'conta';

  return (
    <div className="fixed inset-0 z-[85] flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/65" onClick={onClose} />
      <div className="relative w-full sm:max-w-md bg-[var(--bg-surface)] text-[var(--text-primary)] border-t border-x-0 border-b-0 sm:border border-[var(--border-subtle)] rounded-none px-5 py-5 space-y-4 max-h-[88dvh] overflow-y-auto shadow-2xl animate-sheet-up pb-safe">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold flex items-center gap-2">
              <Flag className="w-4 h-4 text-rose-400" />
              Denunciar {typeLabel}
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-1 truncate max-w-[260px]">
              {targetLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar denúncia"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full hover:bg-[var(--bg-elevated)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
          {REASONS.map((r, idx) => (
            <button
              key={r.label}
              type="button"
              onClick={() => setSelectedIdx(idx)}
              className={`w-full text-left px-2 py-3.5 text-sm transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                selectedIdx === idx
                  ? 'text-[var(--accent)] font-semibold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span>{r.label}</span>
              <span className="text-xs text-[var(--text-muted)] shrink-0">
                {r.severity === 'critical'
                  ? 'Grave'
                  : r.severity === 'high'
                  ? 'Alta'
                  : r.severity === 'medium'
                  ? 'Média'
                  : 'Baixa'}
              </span>
            </button>
          ))}
        </div>

        <label className="block space-y-1.5">
          <span className="text-xs text-[var(--text-secondary)]">Detalhes adicionais (opcional)</span>
          <textarea
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            maxLength={500}
            rows={3}
            placeholder="Descreva o ocorrido para ajudar a moderação..."
            className="w-full px-3.5 py-2.5 text-sm bg-[var(--bg-canvas)] text-[var(--text-primary)] border border-[var(--border-subtle)] rounded-[var(--radius-control)] focus:outline-none focus:border-[var(--accent)] resize-none"
          />
        </label>

        <div className="flex items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 h-11 text-sm font-medium bg-[var(--bg-elevated)] hover:opacity-90 rounded-[var(--radius-control)] cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() =>
              onSubmit({
                reason: REASONS[selectedIdx].label,
                severity: REASONS[selectedIdx].severity,
                details,
              })
            }
            className="flex-1 h-11 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-500 disabled:opacity-60 rounded-[var(--radius-control)] cursor-pointer"
          >
            {submitting ? 'Enviando...' : 'Enviar denúncia'}
          </button>
        </div>
      </div>
    </div>
  );
}
