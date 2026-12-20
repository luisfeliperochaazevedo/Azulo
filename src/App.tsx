import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Home,
  LogIn,
  Plus,
  PlusSquare,
  Search,
  Settings,
  Shield,
  Sparkles,
  User as UserIcon,
} from 'lucide-react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleProvider, testConnection } from './lib/firebase';
import {
  clearAllHistory,
  ensureUserProfile,
  getPlatformConfig,
  getProfileById,
  listNotifications,
  listProfiles,
  listPublicVideos,
  listUserHistory,
  loadUserInteractionSets,
  markAllNotificationsRead,
  markNotificationRead,
  recordShare,
  recordViewAndHistory,
  removeHistoryItem,
  saveUserSettings,
  seedInitialShowcaseVideos,
  submitReport,
  toggleFollowUser,
  toggleVideoReaction,
} from './lib/db';
import { createSafeId, parseFriendlyError, resolveMediaUrl } from './lib/utils';
import {
  ACCENT_TOKENS,
  DEFAULT_PLATFORM_CONFIG,
  DEFAULT_USER_SETTINGS,
  POSTER_PRESETS,
  THEME_TOKENS,
  isLightTheme,
  type AppView,
  type InteractionItem,
  type NotificationItem,
  type PlatformConfig,
  type Profile,
  type ReportSeverity,
  type ReportTargetType,
  type ToastMessage,
  type UserRole,
  type UserSettings,
  type VideoComment,
  type VideoPost,
} from './types/app';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastStack } from './components/Toast';
import { AuthSheet } from './components/AuthSheet';
import { VideoCard } from './components/VideoCard';
import { CommentsSheet } from './components/CommentsSheet';
import { ReportSheet } from './components/ReportSheet';
import { PublishView } from './components/PublishView';
import { ExploreView } from './components/ExploreView';
import { ProfileView } from './components/ProfileView';
import { NotificationsView } from './components/NotificationsView';
import { HistoryView } from './components/HistoryView';
import { SettingsView } from './components/SettingsView';
import { ModerationAdminView } from './components/ModerationAdminView';
import { Avatar } from './components/Avatar';
import { AzuloLogo } from './components/AzuloLogo';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';

const SETTINGS_STORAGE_KEY = 'azulo_user_settings_v1';

const THEME_META_COLORS: Record<UserSettings['theme'], string> = {
  claro: '#f8fbff',
  neve: '#ffffff',
  creme: '#fdfbf7',
  menta: '#f7fdfb',
  noite: '#080e1a',
  oceano: '#041326',
  grafite: '#111214',
  amoled: '#000000',
};

function hasSavedLocalSettings(): boolean {
  try {
    return Boolean(localStorage.getItem(SETTINGS_STORAGE_KEY));
  } catch {
    return false;
  }
}

function loadLocalSettings(): UserSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_USER_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    const merged = { ...DEFAULT_USER_SETTINGS, ...parsed };
    if (!(merged.theme in THEME_TOKENS)) merged.theme = DEFAULT_USER_SETTINGS.theme;
    if (!(merged.accent in ACCENT_TOKENS)) merged.accent = DEFAULT_USER_SETTINGS.accent;
    return merged;
  } catch {
    return DEFAULT_USER_SETTINGS;
  }
}

function applySettingsToDocument(settings: UserSettings) {
  const root = document.documentElement;
  const themeId = settings.theme in THEME_TOKENS ? settings.theme : DEFAULT_USER_SETTINGS.theme;
  const accentId = settings.accent in ACCENT_TOKENS ? settings.accent : DEFAULT_USER_SETTINGS.accent;
  const light = isLightTheme(themeId);
  const tokens = THEME_TOKENS[themeId];
  const accent = ACCENT_TOKENS[accentId];
  const schemeValue = light ? 'only light' : 'dark';

  root.dataset.theme = themeId;
  root.dataset.accent = accentId;
  root.dataset.font = settings.font;
  root.dataset.fontSize = settings.fontSize;
  root.dataset.radius = settings.radius;
  root.dataset.reducedMotion = settings.reducedMotion ? 'true' : 'false';

  // Set CSS variables directly as inline properties so no stylesheet rule or cache can override the active theme
  root.style.setProperty('--bg-canvas', tokens.bgCanvas);
  root.style.setProperty('--bg-surface', tokens.bgSurface);
  root.style.setProperty('--bg-elevated', tokens.bgElevated);
  root.style.setProperty('--text-primary', tokens.textPrimary);
  root.style.setProperty('--text-secondary', tokens.textSecondary);
  root.style.setProperty('--text-muted', tokens.textMuted);
  root.style.setProperty('--border-subtle', tokens.borderSubtle);
  root.style.setProperty('--accent', accent.accent);
  root.style.setProperty('--accent-hover', accent.hover);
  root.style.setProperty('--accent-soft', accent.soft);
  root.style.setProperty('--accent-light', accent.light);

  root.style.colorScheme = schemeValue;
  root.style.backgroundColor = tokens.bgCanvas;
  root.style.color = tokens.textPrimary;
  if (document.body) {
    document.body.style.colorScheme = schemeValue;
    document.body.style.backgroundColor = tokens.bgCanvas;
    document.body.style.color = tokens.textPrimary;
  }

  if (light) {
    root.classList.remove('dark');
  } else {
    root.classList.add('dark');
  }

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', THEME_META_COLORS[themeId] || tokens.bgCanvas);
  }
  const metaScheme = document.querySelector('meta[name="color-scheme"]');
  if (metaScheme) {
    metaScheme.setAttribute('content', schemeValue);
  }
  const metaAppleBar = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
  if (metaAppleBar) {
    metaAppleBar.setAttribute('content', light ? 'default' : 'black-translucent');
  }
}

function AzuloShell() {
  const [view, setView] = useState<AppView>('feed');
  const [settingsReturnView, setSettingsReturnView] = useState<AppView>('feed');
  const [feedTab, setFeedTab] = useState<'forYou' | 'following'>('forYou');
  const [settings, setSettings] = useState<UserSettings>(() => loadLocalSettings());
  const [savingSettings, setSavingSettings] = useState(false);

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authSheet, setAuthSheet] = useState<{ open: boolean; reason?: string }>({ open: false });

  const [profile, setProfile] = useState<Profile | null>(null);
  const [role, setRole] = useState<UserRole>('user');
  const [viewedProfile, setViewedProfile] = useState<Profile | null>(null);

  const [platformConfig, setPlatformConfig] = useState<PlatformConfig>(DEFAULT_PLATFORM_CONFIG);
  const [videos, setVideos] = useState<VideoPost[]>([]);
  const [allProfiles, setAllProfiles] = useState<Profile[]>([]);
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const [muted, setMuted] = useState(() => loadLocalSettings().startMuted);

  const [likesSet, setLikesSet] = useState<Set<string>>(new Set());
  const [dislikesSet, setDislikesSet] = useState<Set<string>>(new Set());
  const [favoritesSet, setFavoritesSet] = useState<Set<string>>(new Set());
  const [followingSet, setFollowingSet] = useState<Set<string>>(new Set());

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loadingNotifications, setLoadingNotifications] = useState(false);
  const [historyItems, setHistoryItems] = useState<InteractionItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [commentsVideo, setCommentsVideo] = useState<VideoPost | null>(null);
  const [exploreQuery, setExploreQuery] = useState('');
  const [reportTarget, setReportTarget] = useState<{
    open: boolean;
    type: ReportTargetType;
    targetId: string;
    parentVideoId?: string;
    ownerId?: string;
    label: string;
  }>({ open: false, type: 'video', targetId: '', label: '' });
  const [submittingReport, setSubmittingReport] = useState(false);

  const [seedingHome, setSeedingHome] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const feedScrollRef = useRef<HTMLDivElement | null>(null);
  const recordedViewsRef = useRef<Set<string>>(new Set());
  const autoSaveSettingsTimerRef = useRef<number | null>(null);
  const settingsChangedLocallyRef = useRef(false);
  const hadLocalOnBootRef = useRef(hasSavedLocalSettings());
  const latestSettingsRef = useRef<UserSettings>(settings);

  const pushToast = useCallback((text: string, type: ToastMessage['type'] = 'info') => {
    const id = createSafeId('toast');
    setToasts((prev) => [...prev.slice(-3), { id, text, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  // Apply customization settings immediately on mount and change
  useEffect(() => {
    latestSettingsRef.current = settings;
    applySettingsToDocument(settings);
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage errors
    }
  }, [settings]);

  // Startup Firestore connection check
  useEffect(() => {
    testConnection();
  }, []);

  const loadFeedData = useCallback(async () => {
    setLoadingFeed(true);
    try {
      const [cfg, vids, profs] = await Promise.all([
        getPlatformConfig(),
        listPublicVideos(40),
        listProfiles(50),
      ]);
      setPlatformConfig(cfg);
      setVideos(vids);
      setAllProfiles(profs);
    } catch (error) {
      console.warn('Erro ao carregar feed:', error);
    } finally {
      setLoadingFeed(false);
    }
  }, []);

  useEffect(() => {
    loadFeedData();
  }, [loadFeedData]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          const boot = await ensureUserProfile(user);
          setProfile(boot.profile);
          setRole(boot.role);

          if (hadLocalOnBootRef.current || settingsChangedLocallyRef.current) {
            const currentLocal = latestSettingsRef.current;
            applySettingsToDocument(currentLocal);
            if (currentLocal.theme !== boot.settings.theme || currentLocal.accent !== boot.settings.accent) {
              saveUserSettings(user.uid, user.email || '', currentLocal).catch(() => {});
            }
          } else {
            latestSettingsRef.current = boot.settings;
            applySettingsToDocument(boot.settings);
            setSettings(boot.settings);
            setMuted(boot.settings.startMuted);
          }

          const [sets, notifs, hist] = await Promise.all([
            loadUserInteractionSets(user.uid),
            listNotifications(user.uid),
            listUserHistory(user.uid),
          ]);
          setLikesSet(sets.likes);
          setDislikesSet(sets.dislikes);
          setFavoritesSet(sets.favorites);
          setFollowingSet(sets.following);
          setNotifications(notifs);
          setHistoryItems(hist);
        } catch (error) {
          pushToast(parseFriendlyError(error), 'error');
        }
      } else {
        setProfile(null);
        setRole('user');
        setLikesSet(new Set());
        setDislikesSet(new Set());
        setFavoritesSet(new Set());
        setFollowingSet(new Set());
        setNotifications([]);
        setHistoryItems([]);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [pushToast]);

  const profilesById = useMemo(() => {
    const map = new Map<string, Profile>();
    allProfiles.forEach((p) => map.set(p.uid, p));
    if (profile) map.set(profile.uid, profile);
    return map;
  }, [allProfiles, profile]);

  const feedVideos = useMemo(() => {
    if (feedTab === 'following') {
      return videos.filter((v) => followingSet.has(v.authorId));
    }
    return videos;
  }, [videos, feedTab, followingSet]);

  const currentVideo = feedVideos[activeIndex] || null;

  // Record view & history when active video changes
  useEffect(() => {
    if (view !== 'feed' || !currentVideo || !profile) return;
    if (recordedViewsRef.current.has(currentVideo.id)) return;
    recordedViewsRef.current.add(currentVideo.id);
    recordViewAndHistory(profile.uid, currentVideo, settings.saveHistory);
  }, [view, currentVideo?.id, profile?.uid, settings.saveHistory]);

  // Keyboard navigation on desktop feed
  useEffect(() => {
    if (view !== 'feed' || commentsVideo || reportTarget.open || authSheet.open) return;
    function onKey(e: KeyboardEvent) {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'j') {
        e.preventDefault();
        scrollToVideo(Math.min(feedVideos.length - 1, activeIndex + 1));
      } else if (e.key === 'ArrowUp' || e.key === 'k') {
        e.preventDefault();
        scrollToVideo(Math.max(0, activeIndex - 1));
      } else if (e.key === 'm') {
        setMuted((prev) => !prev);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view, activeIndex, feedVideos.length, commentsVideo, reportTarget.open, authSheet.open]);

  function scrollToVideo(idx: number) {
    const el = feedScrollRef.current;
    if (!el) return;
    setActiveIndex(idx);
    el.scrollTo({ top: idx * el.clientHeight, behavior: 'smooth' });
  }

  function handleFeedScroll() {
    const el = feedScrollRef.current;
    if (!el || el.clientHeight === 0) return;
    const nextIdx = Math.round(el.scrollTop / el.clientHeight);
    if (nextIdx !== activeIndex && nextIdx >= 0 && nextIdx < feedVideos.length) {
      setActiveIndex(nextIdx);
    }
  }

  function requireAuth(reason: string): boolean {
    if (profile) return true;
    setAuthSheet({ open: true, reason });
    return false;
  }

  async function handleGoogleSignIn() {
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      setAuthSheet({ open: false });
      pushToast('Sessão iniciada com Google.', 'success');
    } catch (error) {
      pushToast(parseFriendlyError(error), 'error');
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleSignOut() {
    await signOut(auth);
    setViewedProfile(null);
    setView('feed');
    pushToast('Você saiu da sua conta.', 'info');
  }

  async function handleToggleReaction(video: VideoPost, kind: 'likes' | 'dislikes' | 'favorites') {
    if (!requireAuth('Entre com sua conta Google para interagir com os vídeos.')) return;
    if (!profile) return;

    const currentSet =
      kind === 'likes' ? likesSet : kind === 'dislikes' ? dislikesSet : favoritesSet;
    const isActive = currentSet.has(video.id);
    const nextSet = new Set(currentSet);
    if (isActive) nextSet.delete(video.id);
    else nextSet.add(video.id);

    const delta = isActive ? -1 : 1;
    const countKey =
      kind === 'likes'
        ? 'likesCount'
        : kind === 'dislikes'
        ? 'dislikesCount'
        : 'favoritesCount';

    if (kind === 'likes') setLikesSet(nextSet);
    else if (kind === 'dislikes') setDislikesSet(nextSet);
    else setFavoritesSet(nextSet);

    setVideos((prev) =>
      prev.map((v) => (v.id === video.id ? { ...v, [countKey]: Math.max(0, v[countKey] + delta) } : v))
    );

    try {
      await toggleVideoReaction(profile, video, kind, isActive);
    } catch (error) {
      pushToast(parseFriendlyError(error), 'error');
      loadFeedData();
    }
  }

  async function handleFollow(target: { uid: string; handle: string; displayName: string }) {
    if (!requireAuth('Entre com sua conta Google para seguir criadores.')) return;
    if (!profile || profile.uid === target.uid) return;
    const isFollowing = followingSet.has(target.uid);
    const next = new Set(followingSet);
    if (isFollowing) next.delete(target.uid);
    else next.add(target.uid);
    setFollowingSet(next);
    try {
      await toggleFollowUser(profile, target, isFollowing);
      pushToast(isFollowing ? `Você deixou de seguir @${target.handle}.` : `Agora você segue @${target.handle}.`, 'info');
    } catch (error) {
      pushToast(parseFriendlyError(error), 'error');
    }
  }

  async function handleShare(video: VideoPost) {
    const shareText = `${video.caption} — @${video.authorHandle} no Azulo`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Azulo', text: shareText, url: window.location.href });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(`${shareText} (${window.location.href})`);
        pushToast('Link copiado para compartilhar.', 'success');
      }
      if (profile) {
        await recordShare(video.id);
        setVideos((prev) =>
          prev.map((v) => (v.id === video.id ? { ...v, sharesCount: v.sharesCount + 1 } : v))
        );
      }
    } catch {
      // user cancelled share sheet
    }
  }

  async function handleOpenProfile(uid: string) {
    if (profile && uid === profile.uid) {
      setViewedProfile(profile);
      setView('profile');
      return;
    }
    const cached = allProfiles.find((p) => p.uid === uid);
    if (cached) {
      setViewedProfile(cached);
      setView('profile');
      return;
    }
    const fetched = await getProfileById(uid);
    if (fetched) {
      setViewedProfile(fetched);
      setView('profile');
    }
  }

  function handleOpenVideoFromList(videoId: string) {
    const idx = videos.findIndex((v) => v.id === videoId);
    setFeedTab('forYou');
    setView('feed');
    if (idx >= 0) {
      window.setTimeout(() => scrollToVideo(idx), 80);
    } else {
      pushToast('Este vídeo não está mais disponível publicamente.', 'info');
    }
  }

  async function handleReportSubmit(payload: {
    reason: string;
    severity: ReportSeverity;
    details: string;
  }) {
    if (!profile) return;
    setSubmittingReport(true);
    try {
      await submitReport(profile, {
        targetType: reportTarget.type,
        targetId: reportTarget.targetId,
        parentVideoId: reportTarget.parentVideoId,
        targetOwnerId: reportTarget.ownerId,
        targetLabel: reportTarget.label,
        reason: payload.reason,
        details: payload.details,
        severity: payload.severity,
      });
      setReportTarget({ open: false, type: 'video', targetId: '', label: '' });
      pushToast('Denúncia enviada para análise da moderação.', 'success');
    } catch (error) {
      pushToast(parseFriendlyError(error), 'error');
    } finally {
      setSubmittingReport(false);
    }
  }

  async function handleSaveRemoteSettings(next: UserSettings) {
    if (!profile || !firebaseUser) return;
    setSavingSettings(true);
    try {
      await saveUserSettings(profile.uid, firebaseUser.email || '', next);
      setProfile({
        ...profile,
        isPrivate: next.isPrivate,
        allowComments: next.allowComments,
      });
      pushToast('Configurações salvas na sua conta.', 'success');
    } catch (error) {
      pushToast(parseFriendlyError(error), 'error');
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleSeedFromEmpty() {
    if (!profile || role !== 'admin') return;
    setSeedingHome(true);
    try {
      const count = await seedInitialShowcaseVideos(profile, platformConfig);
      setPlatformConfig((prev) => ({ ...prev, seeded: true }));
      pushToast(`${count} vídeos iniciais adicionados ao feed.`, 'success');
      await loadFeedData();
    } catch (error) {
      pushToast(parseFriendlyError(error), 'error');
    } finally {
      setSeedingHome(false);
    }
  }

  async function refreshNotifications() {
    if (!profile) return;
    setLoadingNotifications(true);
    try {
      setNotifications(await listNotifications(profile.uid));
    } finally {
      setLoadingNotifications(false);
    }
  }

  async function refreshHistory() {
    if (!profile) return;
    setLoadingHistory(true);
    try {
      setHistoryItems(await listUserHistory(profile.uid));
    } finally {
      setLoadingHistory(false);
    }
  }

  const unreadNotifications = notifications.filter((n) => !n.read).length;
  const isMod = role === 'moderator' || role === 'admin';

  // Maintenance gate for regular users
  if (platformConfig.maintenanceMode && !isMod) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center p-6 bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        <div className="max-w-sm text-center space-y-4">
          <h1 className="text-2xl font-bold text-[var(--accent)]">Azulo</h1>
          <p className="text-base font-semibold">Estamos em manutenção rápida</p>
          <p className="text-sm text-[var(--text-secondary)]">
            {platformConfig.announcementText || 'Voltamos em instantes com melhorias.'}
          </p>
        </div>
      </div>
    );
  }

  const desktopNavItems: {
    id: AppView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: 'feed', label: 'Início', icon: Home },
    { id: 'explore', label: 'Explorar', icon: Compass },
    { id: 'publish', label: 'Publicar', icon: PlusSquare },
    { id: 'notifications', label: 'Notificações', icon: Bell, badge: unreadNotifications },
    { id: 'history', label: 'Histórico', icon: Clock },
    { id: 'profile', label: 'Perfil', icon: UserIcon },
    { id: 'settings', label: 'Ajustes', icon: Settings },
  ];
  if (isMod) {
    desktopNavItems.push({ id: 'admin', label: 'Moderação', icon: Shield });
  }

  return (
    <div className="min-h-[100dvh] bg-[var(--bg-canvas)] text-[var(--text-primary)] flex">
      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />

      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex flex-col w-60 shrink-0 h-[100dvh] sticky top-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-5">
        <button
          type="button"
          onClick={() => setView('feed')}
          className="flex items-center gap-2.5 text-left px-3 mb-6 cursor-pointer"
        >
          <AzuloLogo size={30} />
          <span className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">
            Azulo
          </span>
        </button>

        <nav className="flex-1 space-y-1">
          {desktopNavItems.map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'profile') setViewedProfile(profile);
                  if (item.id === 'notifications') refreshNotifications();
                  if (item.id === 'history') refreshHistory();
                  setView(item.id);
                }}
                className={`w-full h-11 px-3 rounded-[var(--radius-control)] flex items-center gap-3 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span className="flex-1 text-left truncate">{item.label}</span>
                {item.badge && item.badge > 0 ? (
                  <span className="text-xs font-bold tabular-nums text-[var(--accent)]">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="pt-4 border-t border-[var(--border-subtle)] space-y-2.5">
          <PWAInstallButton variant="button" />
          {profile ? (
            <button
              type="button"
              onClick={() => {
                setViewedProfile(profile);
                setView('profile');
              }}
              className="w-full flex items-center gap-2.5 px-2 py-2 rounded-[var(--radius-control)] hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer"
            >
              <Avatar src={profile.photoUrl} name={profile.displayName} size="sm" />
              <div className="flex-1 min-w-0 text-left">
                <p className="text-sm font-semibold truncate">{profile.displayName}</p>
                <p className="text-xs text-[var(--text-muted)] truncate">@{profile.handle}</p>
              </div>
            </button>
          ) : (
            <button
              type="button"
              disabled={!authReady}
              onClick={() => setAuthSheet({ open: true })}
              className="w-full h-11 flex items-center justify-center gap-2 text-sm font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] rounded-[var(--radius-control)] cursor-pointer"
            >
              <LogIn className="w-4 h-4" /> Entrar com Google
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 relative">
        {/* Optional remote admin announcement banner */}
        {platformConfig.announcementText && view !== 'feed' && (
          <div className="bg-[var(--accent)] text-white text-xs font-medium text-center px-4 py-2">
            {platformConfig.announcementText}
          </div>
        )}

        {/* FEED VIEW */}
        {view === 'feed' && (
          <div className="relative h-[100dvh] flex overflow-hidden">
            {/* Mobile compact TikTok/Shorts top feed switcher */}
            <header
              className={`absolute top-0 left-0 right-0 z-30 h-13 px-4 flex items-center justify-between lg:from-transparent lg:bg-none lg:px-6 lg:pointer-events-none ${
                !loadingFeed && feedVideos.length > 0
                  ? 'bg-gradient-to-b from-black/60 to-transparent'
                  : 'bg-[var(--bg-canvas)] border-b border-[var(--border-subtle)] lg:border-b-0'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setSettingsReturnView('feed');
                  setView('settings');
                }}
                aria-label="Ajustes"
                className={`lg:hidden w-9 h-9 -ml-2 flex items-center justify-center cursor-pointer transition-colors ${
                  !loadingFeed && feedVideos.length > 0
                    ? 'text-white/90 hover:text-white drop-shadow'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Settings className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-5 mx-auto pointer-events-auto text-[15px] font-bold">
                <button
                  type="button"
                  onClick={() => {
                    setFeedTab('following');
                    setActiveIndex(0);
                  }}
                  className={`whitespace-nowrap shrink-0 cursor-pointer transition-opacity ${
                    !loadingFeed && feedVideos.length > 0
                      ? feedTab === 'following'
                        ? 'text-white underline underline-offset-[6px] decoration-2 decoration-white drop-shadow'
                        : 'text-white/65 lg:text-[var(--text-muted)] hover:opacity-100 drop-shadow'
                      : feedTab === 'following'
                      ? 'text-[var(--accent)] underline underline-offset-[6px] decoration-2 decoration-[var(--accent)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Seguindo
                </button>
                <span
                  className={`h-3.5 w-px ${
                    !loadingFeed && feedVideos.length > 0
                      ? 'bg-white/30'
                      : 'bg-[var(--border-subtle)]'
                  }`}
                  aria-hidden="true"
                />
                <button
                  type="button"
                  onClick={() => {
                    setFeedTab('forYou');
                    setActiveIndex(0);
                  }}
                  className={`whitespace-nowrap shrink-0 cursor-pointer transition-opacity ${
                    !loadingFeed && feedVideos.length > 0
                      ? feedTab === 'forYou'
                        ? 'text-white underline underline-offset-[6px] decoration-2 decoration-white drop-shadow'
                        : 'text-white/65 lg:text-[var(--text-muted)] hover:opacity-100 drop-shadow'
                      : feedTab === 'forYou'
                      ? 'text-[var(--accent)] underline underline-offset-[6px] decoration-2 decoration-[var(--accent)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Para você
                </button>
              </div>

              <button
                type="button"
                onClick={() => setView('explore')}
                aria-label="Buscar"
                className={`lg:hidden w-9 h-9 -mr-2 flex items-center justify-center cursor-pointer transition-colors ${
                  !loadingFeed && feedVideos.length > 0
                    ? 'text-white/90 hover:text-white drop-shadow'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Search className="w-5 h-5" />
              </button>
            </header>

            {/* Centered vertical stage */}
            <div className="flex-1 flex items-center justify-center lg:py-4 lg:px-6 relative min-w-0">
              {loadingFeed ? (
                <div className="text-sm text-[var(--text-muted)]">Carregando vídeos...</div>
              ) : feedVideos.length === 0 ? (
                <div className="max-w-sm w-full mx-4 p-6 text-center space-y-5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[var(--radius-card)]">
                  <div className="flex justify-center -space-x-4">
                    {POSTER_PRESETS.slice(0, 3).map((preset) => (
                      <img
                        key={preset.id}
                        src={resolveMediaUrl(preset.url)}
                        alt={preset.label}
                        referrerPolicy="no-referrer"
                        className="w-16 h-24 rounded-xl object-cover border-2 border-[var(--bg-surface)]"
                      />
                    ))}
                  </div>
                  <div className="space-y-1.5">
                    <h1 className="text-lg font-bold">
                      {feedTab === 'following'
                        ? 'Você ainda não segue criadores'
                        : 'Nenhum vídeo publicado ainda'}
                    </h1>
                    <p className="text-sm text-[var(--text-secondary)]">
                      {feedTab === 'following'
                        ? 'Explore o feed geral para seguir pessoas com conteúdo interessante.'
                        : 'Publique o primeiro vídeo curto ou carregue os destaques iniciais.'}
                    </p>
                  </div>
                  <div className="flex flex-col gap-2">
                    {feedTab === 'following' ? (
                      <button
                        type="button"
                        onClick={() => setFeedTab('forYou')}
                        className="h-11 text-sm font-semibold text-white bg-[var(--accent)] rounded-[var(--radius-control)] cursor-pointer"
                      >
                        Ir para Para você
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => setView('publish')}
                          className="h-11 text-sm font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] rounded-[var(--radius-control)] cursor-pointer"
                        >
                          Publicar primeiro vídeo
                        </button>
                        {role === 'admin' && (
                          <button
                            type="button"
                            disabled={seedingHome}
                            onClick={handleSeedFromEmpty}
                            className="h-11 text-sm font-medium bg-[var(--bg-elevated)] hover:opacity-90 rounded-[var(--radius-control)] inline-flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <Sparkles className="w-4 h-4 text-[var(--accent)]" />
                            {seedingHome ? 'Carregando...' : 'Carregar 5 vídeos iniciais'}
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              ) : (
                <div
                  ref={feedScrollRef}
                  onScroll={handleFeedScroll}
                  className={`w-full h-full overflow-y-auto snap-y snap-mandatory no-scrollbar ${
                    settings.feedLayout === 'cinema'
                      ? 'lg:max-w-[520px] lg:rounded-[var(--radius-card)]'
                      : settings.feedLayout === 'compacto'
                      ? 'lg:max-w-[400px] lg:h-[92%] lg:rounded-[var(--radius-card)]'
                      : 'lg:max-w-[450px] lg:h-[calc(100dvh-2rem)] lg:rounded-[var(--radius-card)]'
                  }`}
                >
                  {feedVideos.map((video, idx) => (
                    <div
                      key={video.id}
                      className="w-full h-full snap-start snap-always shrink-0"
                    >
                      <VideoCard
                        video={video}
                        authorProfile={profilesById.get(video.authorId)}
                        isActive={idx === activeIndex}
                        settings={settings}
                        liked={likesSet.has(video.id)}
                        disliked={dislikesSet.has(video.id)}
                        favorited={favoritesSet.has(video.id)}
                        following={followingSet.has(video.authorId)}
                        isOwnVideo={profile?.uid === video.authorId}
                        muted={muted}
                        onToggleMute={() => setMuted((prev) => !prev)}
                        onLike={() => handleToggleReaction(video, 'likes')}
                        onDislike={() => handleToggleReaction(video, 'dislikes')}
                        onFavorite={() => handleToggleReaction(video, 'favorites')}
                        onFollow={() =>
                          handleFollow({
                            uid: video.authorId,
                            handle: video.authorHandle,
                            displayName: video.authorName,
                          })
                        }
                        onOpenComments={() => setCommentsVideo(video)}
                        onShare={() => handleShare(video)}
                        onReport={() => {
                          if (!requireAuth('Entre com sua conta Google para enviar uma denúncia.')) return;
                          setReportTarget({
                            open: true,
                            type: 'video',
                            targetId: video.id,
                            ownerId: video.authorId,
                            label: video.caption,
                          });
                        }}
                        onOpenProfile={handleOpenProfile}
                        onSelectHashtag={(tag) => {
                          setExploreQuery(`#${tag}`);
                          setView('explore');
                        }}
                      />
                    </div>
                  ))}
                </div>
              )}

              {/* Desktop prev/next quick buttons */}
              {feedVideos.length > 1 && (
                <div className="hidden lg:flex flex-col gap-2 absolute right-5 top-1/2 -translate-y-1/2 z-20">
                  <button
                    type="button"
                    aria-label="Vídeo anterior"
                    disabled={activeIndex === 0}
                    onClick={() => scrollToVideo(Math.max(0, activeIndex - 1))}
                    className="w-11 h-11 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center disabled:opacity-35 hover:bg-[var(--bg-elevated)] cursor-pointer"
                  >
                    <ChevronUp className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Próximo vídeo"
                    disabled={activeIndex >= feedVideos.length - 1}
                    onClick={() => scrollToVideo(Math.min(feedVideos.length - 1, activeIndex + 1))}
                    className="w-11 h-11 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center disabled:opacity-35 hover:bg-[var(--bg-elevated)] cursor-pointer"
                  >
                    <ChevronDown className="w-5 h-5" />
                  </button>
                </div>
              )}
            </div>

            {/* Desktop docked Comments Panel */}
            {commentsVideo && (
              <div className="hidden lg:block w-[360px] shrink-0 h-[100dvh]">
                <CommentsSheet
                  variant="panel"
                  video={commentsVideo}
                  profile={profile}
                  profilesById={profilesById}
                  role={role}
                  allowCommentsGlobal={platformConfig.allowCommentsGlobal}
                  onClose={() => setCommentsVideo(null)}
                  onRequireAuth={(reason) => setAuthSheet({ open: true, reason })}
                  onCommentCountChange={(vid, delta) =>
                    setVideos((prev) =>
                      prev.map((v) =>
                        v.id === vid
                          ? { ...v, commentsCount: Math.max(0, v.commentsCount + delta) }
                          : v
                      )
                    )
                  }
                  onReportComment={(c: VideoComment) => {
                    if (!requireAuth('Entre para denunciar um comentário.')) return;
                    setReportTarget({
                      open: true,
                      type: 'comment',
                      targetId: c.id,
                      parentVideoId: commentsVideo.id,
                      ownerId: c.authorId,
                      label: c.text,
                    });
                  }}
                  onToast={pushToast}
                />
              </div>
            )}
          </div>
        )}

        {/* EXPLORE */}
        {view === 'explore' && (
          <ExploreView
            videos={videos}
            profiles={allProfiles}
            profilesById={profilesById}
            featuredHashtags={platformConfig.featuredHashtags}
            initialQuery={exploreQuery}
            onOpenVideo={handleOpenVideoFromList}
            onOpenProfile={handleOpenProfile}
          />
        )}

        {/* PUBLISH */}
        {view === 'publish' && (
          <PublishView
            profile={profile}
            allowUploads={platformConfig.allowUploads}
            onRequireAuth={(reason) => setAuthSheet({ open: true, reason })}
            onPublished={async (newId) => {
              await loadFeedData();
              setFeedTab('forYou');
              setView('feed');
              window.setTimeout(() => {
                const idx = videos.findIndex((v) => v.id === newId);
                scrollToVideo(idx >= 0 ? idx : 0);
              }, 120);
            }}
            onToast={pushToast}
          />
        )}

        {/* NOTIFICATIONS */}
        {view === 'notifications' && (
          <NotificationsView
            signedIn={Boolean(profile)}
            items={notifications}
            loading={loadingNotifications}
            onRequireAuth={(reason) => setAuthSheet({ open: true, reason })}
            onMarkRead={async (id) => {
              if (!profile) return;
              await markNotificationRead(profile.uid, id);
              setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
            }}
            onMarkAllRead={async () => {
              if (!profile) return;
              await markAllNotificationsRead(profile.uid, notifications);
              setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
            }}
            onOpenVideo={handleOpenVideoFromList}
          />
        )}

        {/* HISTORY */}
        {view === 'history' && (
          <HistoryView
            signedIn={Boolean(profile)}
            saveHistory={settings.saveHistory}
            items={historyItems}
            loading={loadingHistory}
            onRequireAuth={(reason) => setAuthSheet({ open: true, reason })}
            onOpenVideo={handleOpenVideoFromList}
            onRemoveItem={async (videoId) => {
              if (!profile) return;
              await removeHistoryItem(profile.uid, videoId);
              setHistoryItems((prev) => prev.filter((i) => i.videoId !== videoId));
            }}
            onClearAll={async () => {
              if (!profile) return;
              await clearAllHistory(profile.uid, historyItems);
              setHistoryItems([]);
              pushToast('Histórico limpo.', 'info');
            }}
          />
        )}

        {/* PROFILE */}
        {view === 'profile' && (
          <ProfileView
            profile={viewedProfile || profile}
            currentUser={profile}
            role={role}
            isFollowing={Boolean(viewedProfile && followingSet.has(viewedProfile.uid))}
            onRequireAuth={(reason) => setAuthSheet({ open: true, reason })}
            onSignOut={handleSignOut}
            onToggleFollow={handleFollow}
            onOpenHistory={() => {
              refreshHistory();
              setView('history');
            }}
            onOpenSettings={() => {
              setSettingsReturnView('profile');
              setView('settings');
            }}
            onOpenAdmin={() => setView('admin')}
            onOpenVideo={handleOpenVideoFromList}
            onReportUser={(target) => {
              if (!requireAuth('Entre para denunciar uma conta.')) return;
              setReportTarget({
                open: true,
                type: 'user',
                targetId: target.uid,
                ownerId: target.uid,
                label: `@${target.handle}`,
              });
            }}
            onProfileUpdated={(next) => {
              setProfile(next);
              setViewedProfile(next);
              setAllProfiles((prev) => prev.map((p) => (p.uid === next.uid ? next : p)));
              setVideos((prev) =>
                prev.map((v) =>
                  v.authorId === next.uid
                    ? {
                        ...v,
                        authorName: next.displayName,
                        authorHandle: next.handle,
                        authorPhoto: next.photoUrl,
                      }
                    : v
                )
              );
            }}
            onToast={pushToast}
          />
        )}

        {/* SETTINGS */}
        {view === 'settings' && (
          <SettingsView
            settings={settings}
            signedIn={Boolean(profile)}
            saving={savingSettings}
            onChange={(next) => {
              settingsChangedLocallyRef.current = true;
              latestSettingsRef.current = next;
              applySettingsToDocument(next);
              try {
                localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
              } catch {
                // ignore storage errors
              }
              setSettings(next);
              if (next.startMuted !== settings.startMuted) setMuted(next.startMuted);
              if (profile && firebaseUser) {
                if (autoSaveSettingsTimerRef.current) {
                  window.clearTimeout(autoSaveSettingsTimerRef.current);
                }
                autoSaveSettingsTimerRef.current = window.setTimeout(() => {
                  saveUserSettings(profile.uid, firebaseUser.email || '', next).catch(() => {});
                }, 600);
              }
            }}
            onSaveRemote={handleSaveRemoteSettings}
            onReset={() => {
              settingsChangedLocallyRef.current = true;
              latestSettingsRef.current = DEFAULT_USER_SETTINGS;
              applySettingsToDocument(DEFAULT_USER_SETTINGS);
              try {
                localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(DEFAULT_USER_SETTINGS));
              } catch {
                // ignore storage errors
              }
              setSettings(DEFAULT_USER_SETTINGS);
              if (profile && firebaseUser) {
                saveUserSettings(profile.uid, firebaseUser.email || '', DEFAULT_USER_SETTINGS).catch(() => {});
              }
              pushToast('Configurações restauradas para o padrão.', 'info');
            }}
            onBack={() => setView(settingsReturnView)}
          />
        )}

        {/* MODERATION & REMOTE ADMIN PANEL */}
        {view === 'admin' && (
          <ModerationAdminView
            currentUser={profile}
            role={role}
            platformConfig={platformConfig}
            onConfigUpdated={setPlatformConfig}
            onFeedChanged={loadFeedData}
            onToast={pushToast}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Navigation Bar — unified theme across all views */}
      <nav
        aria-label="Navegação principal"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-[52px] pb-safe grid grid-cols-5 items-center border-t bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-muted)]"
      >
        <MobileTab
          label="Início"
          active={view === 'feed'}
          icon={<Home className={`w-[22px] h-[22px] ${view === 'feed' ? 'stroke-[2.5]' : ''}`} />}
          onClick={() => setView('feed')}
        />
        <MobileTab
          label="Explorar"
          active={view === 'explore'}
          icon={<Compass className={`w-[22px] h-[22px] ${view === 'explore' ? 'stroke-[2.5]' : ''}`} />}
          onClick={() => setView('explore')}
        />
        <button
          type="button"
          onClick={() => setView('publish')}
          aria-label="Publicar"
          className="h-full flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
        >
          <span className="w-11 h-7 rounded-[var(--radius-control)] bg-[var(--accent)] text-white flex items-center justify-center border-x-[3px] border-x-[var(--accent-light)]">
            <Plus className="w-5 h-5 stroke-[3]" />
          </span>
        </button>
        <MobileTab
          label={unreadNotifications > 0 ? `Avisos (${unreadNotifications})` : 'Avisos'}
          active={view === 'notifications'}
          icon={<Bell className={`w-[22px] h-[22px] ${view === 'notifications' ? 'stroke-[2.5]' : ''}`} />}
          onClick={() => {
            refreshNotifications();
            setView('notifications');
          }}
        />
        <MobileTab
          label="Perfil"
          active={view === 'profile'}
          icon={<UserIcon className={`w-[22px] h-[22px] ${view === 'profile' ? 'stroke-[2.5]' : ''}`} />}
          onClick={() => {
            setViewedProfile(profile);
            setView('profile');
          }}
        />
      </nav>

      {/* Mobile Comments Bottom Sheet */}
      {commentsVideo && (
        <div className="lg:hidden">
          <CommentsSheet
            variant="sheet"
            video={commentsVideo}
            profile={profile}
            profilesById={profilesById}
            role={role}
            allowCommentsGlobal={platformConfig.allowCommentsGlobal}
            onClose={() => setCommentsVideo(null)}
            onRequireAuth={(reason) => setAuthSheet({ open: true, reason })}
            onCommentCountChange={(vid, delta) =>
              setVideos((prev) =>
                prev.map((v) =>
                  v.id === vid
                    ? { ...v, commentsCount: Math.max(0, v.commentsCount + delta) }
                    : v
                )
              )
            }
            onReportComment={(c: VideoComment) => {
              if (!requireAuth('Entre para denunciar um comentário.')) return;
              setReportTarget({
                open: true,
                type: 'comment',
                targetId: c.id,
                parentVideoId: commentsVideo.id,
                ownerId: c.authorId,
                label: c.text,
              });
            }}
            onToast={pushToast}
          />
        </div>
      )}

      {/* Auth Sheet */}
      <AuthSheet
        open={authSheet.open}
        loading={authLoading}
        reason={authSheet.reason}
        onClose={() => setAuthSheet({ open: false })}
        onGoogleSignIn={handleGoogleSignIn}
      />

      {/* Report Sheet */}
      <ReportSheet
        open={reportTarget.open}
        targetType={reportTarget.type}
        targetLabel={reportTarget.label}
        submitting={submittingReport}
        onClose={() => setReportTarget({ open: false, type: 'video', targetId: '', label: '' })}
        onSubmit={handleReportSubmit}
      />

      {/* Offline Connectivity Banner */}
      <OfflineIndicator />
    </div>
  );
}

function MobileTab({
  label,
  icon,
  active,
  onClick,
}: {
  label: string;
  icon: React.ReactNode;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${
        active ? 'text-[var(--accent)]' : 'hover:text-[var(--text-primary)]'
      }`}
    >
      {icon}
      <span className="text-[10px] font-medium leading-none truncate max-w-full px-1">
        {label}
      </span>
    </button>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AzuloShell />
    </ErrorBoundary>
  );
}
