export function formatCompactCount(num: number): string {
  if (!Number.isFinite(num) || num < 0) return '0';
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace('.0', '')}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1).replace('.0', '')} mil`;
  return String(Math.floor(num));
}

export function formatRelativeTimePt(date?: Date): string {
  if (!date) return 'agora';
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'agora';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `há ${diffHour} h`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 30) return `há ${diffDay} d`;
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
}

export function slugifyHandle(input: string): string {
  const cleaned = input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9_.]+/g, '')
    .slice(0, 28);
  return cleaned.length >= 2 ? cleaned : 'usuario.azulo';
}

export function extractHashtags(text: string): string[] {
  const matches = text.match(/#([\p{L}\p{N}_]+)/gu) || [];
  const unique: string[] = [];
  for (const m of matches) {
    const clean = m
      .slice(1)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9_]/g, '')
      .slice(0, 32);
    if (clean && !unique.includes(clean)) {
      unique.push(clean);
    }
    if (unique.length >= 10) break;
  }
  return unique;
}

export function sanitizeSafeUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/src/assets/images/') ||
    /^idb:[a-zA-Z0-9_-]+$/.test(trimmed) ||
    /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)
  ) {
    return trimmed;
  }
  return '';
}

export function resolveMediaUrl(url: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/src/assets/images/')) {
    const base = import.meta.env.BASE_URL || '/';
    return `${base}${trimmed.slice(1)}`;
  }
  return trimmed;
}

export function createSafeId(prefix = 'id'): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function parseFriendlyError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  try {
    const parsed = JSON.parse(raw) as { error?: string };
    if (parsed.error?.includes('Missing or insufficient permissions')) {
      return 'Você não tem permissão para realizar esta ação.';
    }
    if (parsed.error?.includes('Quota exceeded')) {
      return 'Limite diário do banco de dados atingido. Tente novamente amanhã.';
    }
    if (parsed.error) return parsed.error;
  } catch {
    // not JSON
  }
  if (raw.includes('popup-closed-by-user')) {
    return 'Login cancelado antes de concluir.';
  }
  if (raw.includes('popup-blocked')) {
    return 'O navegador bloqueou a janela de login. Permita pop-ups e tente novamente.';
  }
  return 'Não foi possível concluir a operação agora.';
}
