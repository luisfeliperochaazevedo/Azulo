export type ThemeId =
  | 'claro'
  | 'neve'
  | 'creme'
  | 'menta'
  | 'noite'
  | 'oceano'
  | 'grafite'
  | 'amoled';

export const LIGHT_THEMES: ThemeId[] = ['claro', 'neve', 'creme', 'menta'];

export function isLightTheme(theme: ThemeId): boolean {
  return LIGHT_THEMES.includes(theme);
}

export interface ThemeTokens {
  bgCanvas: string;
  bgSurface: string;
  bgElevated: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  borderSubtle: string;
}

export const THEME_TOKENS: Record<ThemeId, ThemeTokens> = {
  claro: {
    bgCanvas: '#f8fbff',
    bgSurface: '#ffffff',
    bgElevated: '#f1f5fe',
    textPrimary: '#0f172a',
    textSecondary: '#334155',
    textMuted: '#64748b',
    borderSubtle: 'rgba(15, 23, 42, 0.08)',
  },
  neve: {
    bgCanvas: '#ffffff',
    bgSurface: '#ffffff',
    bgElevated: '#f6f7f9',
    textPrimary: '#111318',
    textSecondary: '#3f4552',
    textMuted: '#6b7280',
    borderSubtle: 'rgba(15, 23, 42, 0.07)',
  },
  creme: {
    bgCanvas: '#fdfbf7',
    bgSurface: '#ffffff',
    bgElevated: '#f6f2ea',
    textPrimary: '#221c15',
    textSecondary: '#53483b',
    textMuted: '#7d7061',
    borderSubtle: 'rgba(66, 48, 28, 0.08)',
  },
  menta: {
    bgCanvas: '#f7fdfb',
    bgSurface: '#ffffff',
    bgElevated: '#eaf6f1',
    textPrimary: '#0e241b',
    textSecondary: '#355447',
    textMuted: '#5c7d6e',
    borderSubtle: 'rgba(12, 58, 40, 0.08)',
  },
  noite: {
    bgCanvas: '#080e1a',
    bgSurface: '#0f1729',
    bgElevated: '#16223b',
    textPrimary: '#f1f5fb',
    textSecondary: '#b4c2d9',
    textMuted: '#7f91b0',
    borderSubtle: 'rgba(148, 179, 226, 0.12)',
  },
  oceano: {
    bgCanvas: '#041326',
    bgSurface: '#08203c',
    bgElevated: '#0e2e54',
    textPrimary: '#eef6ff',
    textSecondary: '#a8c7e8',
    textMuted: '#6f95be',
    borderSubtle: 'rgba(125, 180, 240, 0.15)',
  },
  grafite: {
    bgCanvas: '#111214',
    bgSurface: '#191b1f',
    bgElevated: '#23262c',
    textPrimary: '#f4f4f6',
    textSecondary: '#b8bcc6',
    textMuted: '#848a98',
    borderSubtle: 'rgba(255, 255, 255, 0.1)',
  },
  amoled: {
    bgCanvas: '#000000',
    bgSurface: '#0a0c10',
    bgElevated: '#141820',
    textPrimary: '#f8fafc',
    textSecondary: '#b3c0d4',
    textMuted: '#7688a6',
    borderSubtle: 'rgba(148, 163, 184, 0.16)',
  },
};

export type AccentId =
  | 'cobalto'
  | 'celeste'
  | 'safira'
  | 'indigo'
  | 'esmeralda'
  | 'turquesa'
  | 'violeta'
  | 'rosa'
  | 'coral'
  | 'ambar';

export const ACCENT_TOKENS: Record<
  AccentId,
  { accent: string; hover: string; soft: string; light: string }
> = {
  cobalto: { accent: '#1d63ff', hover: '#154fe0', soft: 'rgba(29, 99, 255, 0.14)', light: '#7db4ff' },
  celeste: { accent: '#0284c7', hover: '#0369a1', soft: 'rgba(2, 132, 199, 0.14)', light: '#7dd3fc' },
  safira: { accent: '#2563eb', hover: '#1e40af', soft: 'rgba(37, 99, 235, 0.14)', light: '#93c5fd' },
  indigo: { accent: '#4f46e5', hover: '#4338ca', soft: 'rgba(79, 70, 229, 0.14)', light: '#a5b4fc' },
  esmeralda: { accent: '#059669', hover: '#047857', soft: 'rgba(5, 150, 105, 0.14)', light: '#6ee7b7' },
  turquesa: { accent: '#0d9488', hover: '#0f766e', soft: 'rgba(13, 148, 136, 0.14)', light: '#5eead4' },
  violeta: { accent: '#7c3aed', hover: '#6d28d9', soft: 'rgba(124, 58, 237, 0.14)', light: '#c4b5fd' },
  rosa: { accent: '#e11d48', hover: '#be123c', soft: 'rgba(225, 29, 72, 0.13)', light: '#fda4af' },
  coral: { accent: '#ea580c', hover: '#c2410c', soft: 'rgba(234, 88, 12, 0.13)', light: '#fdba74' },
  ambar: { accent: '#d97706', hover: '#b45309', soft: 'rgba(217, 119, 6, 0.14)', light: '#fcd34d' },
};

export type FontId = 'jakarta' | 'dm' | 'serif' | 'mono' | 'system';
export type FontSizeId = 'compacto' | 'normal' | 'grande' | 'extra';
export type RadiusId = 'reto' | 'suave' | 'arredondado';
export type FeedLayoutId = 'imersivo' | 'compacto' | 'cinema';
export type ActionRailPosition = 'direita' | 'esquerda';
export type DensityId = 'confortavel' | 'compacta';

export interface UserSettings {
  // Aparência & Tema (5)
  theme: ThemeId;
  accent: AccentId;
  font: FontId;
  fontSize: FontSizeId;
  radius: RadiusId;
  // Layout & Navegação (5)
  feedLayout: FeedLayoutId;
  actionRailPosition: ActionRailPosition;
  density: DensityId;
  showCounts: boolean;
  reducedMotion: boolean;
  // Player de Vídeo (4)
  autoplay: boolean;
  startMuted: boolean;
  loopVideo: boolean;
  playbackRate: number;
  // Privacidade & Conta (3)
  isPrivate: boolean;
  allowComments: boolean;
  saveHistory: boolean;
}

export const DEFAULT_USER_SETTINGS: UserSettings = {
  theme: 'noite',
  accent: 'cobalto',
  font: 'jakarta',
  fontSize: 'normal',
  radius: 'suave',
  feedLayout: 'imersivo',
  actionRailPosition: 'direita',
  density: 'confortavel',
  showCounts: true,
  reducedMotion: false,
  autoplay: true,
  startMuted: true,
  loopVideo: true,
  playbackRate: 1,
  isPrivate: false,
  allowComments: true,
  saveHistory: true,
};

export interface PosterPreset {
  id: string;
  label: string;
  url: string;
  soundName: string;
}

export const POSTER_PRESETS: PosterPreset[] = [
  {
    id: 'surfe',
    label: 'Onda Azul',
    url: '/src/assets/images/poster_surfe_azul_1797799205128.jpg',
    soundName: 'Maré da Manhã · Áudio Original',
  },
  {
    id: 'arquitetura',
    label: 'Vidro e Céu',
    url: '/src/assets/images/poster_arquitetura_rio_1797799204940.jpg',
    soundName: 'Horizonte Urbano · Instrumental',
  },
  {
    id: 'musica',
    label: 'Estúdio Noturno',
    url: '/src/assets/images/poster_musica_studio_1797799204924.jpg',
    soundName: 'Sintetizador Azul · Live Take',
  },
  {
    id: 'cafe',
    label: 'Café Gelado',
    url: '/src/assets/images/poster_cafe_minimal_1797799206844.jpg',
    soundName: 'Pausa da Tarde · Lo-fi',
  },
  {
    id: 'cidade',
    label: 'Noite na Orla',
    url: '/src/assets/images/poster_noite_cidade_1797799205731.jpg',
    soundName: 'Reflexos da Cidade · Ambiente',
  },
];

export type UserStatus = 'active' | 'suspended' | 'banned';
export type UserRole = 'user' | 'moderator' | 'admin';

export interface Profile {
  uid: string;
  displayName: string;
  handle: string;
  bio: string;
  photoUrl: string;
  isPrivate: boolean;
  allowComments: boolean;
  followersCount: number;
  followingCount: number;
  videosCount: number;
  likesReceived: number;
  status: UserStatus;
  strikeCount: number;
  bannedUntil?: string;
  banReason?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface VideoPost {
  id: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  authorPhoto: string;
  caption: string;
  hashtags: string[];
  videoUrl: string;
  posterUrl: string;
  soundName: string;
  durationSec: number;
  visibility: 'public' | 'followers' | 'removed';
  likesCount: number;
  dislikesCount: number;
  commentsCount: number;
  favoritesCount: number;
  sharesCount: number;
  viewsCount: number;
  isPinned: boolean;
  isFeatured: boolean;
  reportCount: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface VideoComment {
  id: string;
  videoId: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  authorPhoto: string;
  text: string;
  status: 'active' | 'removed';
  reportCount: number;
  createdAt?: Date;
}

export interface InteractionItem {
  userId: string;
  videoId: string;
  caption?: string;
  posterUrl?: string;
  authorHandle?: string;
  createdAt?: Date;
}

export interface NotificationItem {
  id: string;
  recipientId: string;
  senderId: string;
  senderName: string;
  type: 'like' | 'comment' | 'follow' | 'favorite' | 'moderation' | 'appeal' | 'system';
  message: string;
  targetVideoId?: string;
  read: boolean;
  createdAt?: Date;
}

export type ReportTargetType = 'video' | 'comment' | 'user';
export type ReportSeverity = 'low' | 'medium' | 'high' | 'critical';
export type ReportStatus = 'pending' | 'reviewed' | 'actioned' | 'dismissed';

export interface ReportItem {
  id: string;
  reporterId: string;
  reporterHandle?: string;
  targetType: ReportTargetType;
  targetId: string;
  parentVideoId?: string;
  targetOwnerId?: string;
  targetLabel?: string;
  reason: string;
  details?: string;
  severity: ReportSeverity;
  status: ReportStatus;
  resolutionNote?: string;
  reviewedBy?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface ModerationLogItem {
  id: string;
  actorId: string;
  actorHandle: string;
  action: string;
  targetType: 'video' | 'comment' | 'user' | 'report' | 'appeal' | 'config' | 'role';
  targetId: string;
  targetLabel?: string;
  reason: string;
  automated: boolean;
  reverted: boolean;
  createdAt?: Date;
}

export interface BanAppealItem {
  id: string;
  userId: string;
  userHandle: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewNote?: string;
  reviewedBy?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface RoleRecord {
  uid: string;
  role: 'admin' | 'moderator';
  handle?: string;
  assignedBy: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface PlatformConfig {
  primaryModeratorName: string;
  primaryModeratorHandle: string;
  autoBanEnabled: boolean;
  maxStrikesBeforeSuspend: number;
  maxStrikesBeforeBan: number;
  suspendDurationHours: number;
  autoBanOnCriticalReports: boolean;
  criticalReportThreshold: number;
  allowUploads: boolean;
  allowCommentsGlobal: boolean;
  maintenanceMode: boolean;
  announcementText: string;
  featuredHashtags: string[];
  seeded: boolean;
  updatedAt?: Date;
  updatedBy: string;
}

export const DEFAULT_PLATFORM_CONFIG: PlatformConfig = {
  primaryModeratorName: 'Moderador Principal',
  primaryModeratorHandle: 'moderador_principal',
  autoBanEnabled: true,
  maxStrikesBeforeSuspend: 3,
  maxStrikesBeforeBan: 5,
  suspendDurationHours: 48,
  autoBanOnCriticalReports: true,
  criticalReportThreshold: 2,
  allowUploads: true,
  allowCommentsGlobal: true,
  maintenanceMode: false,
  announcementText: '',
  featuredHashtags: ['surfe', 'arquitetura', 'musica', 'cafe', 'cidade', 'azulo'],
  seeded: false,
  updatedBy: 'system',
};

export type AppView =
  | 'feed'
  | 'explore'
  | 'publish'
  | 'notifications'
  | 'history'
  | 'profile'
  | 'settings'
  | 'admin';

export interface ToastMessage {
  id: string;
  text: string;
  type: 'info' | 'success' | 'error';
}
