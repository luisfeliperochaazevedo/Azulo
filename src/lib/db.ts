import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  BOOTSTRAP_OWNER_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from './firebase';
import { createSafeId, sanitizeSafeUrl, slugifyHandle } from './utils';
import {
  DEFAULT_PLATFORM_CONFIG,
  DEFAULT_USER_SETTINGS,
  POSTER_PRESETS,
  type BanAppealItem,
  type InteractionItem,
  type ModerationLogItem,
  type NotificationItem,
  type PlatformConfig,
  type Profile,
  type ReportItem,
  type ReportSeverity,
  type ReportStatus,
  type ReportTargetType,
  type RoleRecord,
  type UserRole,
  type UserSettings,
  type UserStatus,
  type VideoComment,
  type VideoPost,
} from '../types/app';

function toDate(val: unknown): Date | undefined {
  if (val instanceof Timestamp) return val.toDate();
  if (val instanceof Date) return val;
  return undefined;
}

function mapProfile(id: string, d: Record<string, unknown>): Profile {
  return {
    uid: String(d.uid || id),
    displayName: String(d.displayName || 'Usuário'),
    handle: String(d.handle || 'usuario'),
    bio: String(d.bio || ''),
    photoUrl: String(d.photoUrl || ''),
    isPrivate: Boolean(d.isPrivate),
    allowComments: d.allowComments !== false,
    followersCount: Number(d.followersCount || 0),
    followingCount: Number(d.followingCount || 0),
    videosCount: Number(d.videosCount || 0),
    likesReceived: Number(d.likesReceived || 0),
    status: (d.status as UserStatus) || 'active',
    strikeCount: Number(d.strikeCount || 0),
    bannedUntil: d.bannedUntil ? String(d.bannedUntil) : undefined,
    banReason: d.banReason ? String(d.banReason) : undefined,
    createdAt: toDate(d.createdAt),
    updatedAt: toDate(d.updatedAt),
  };
}

function mapVideo(id: string, d: Record<string, unknown>): VideoPost {
  return {
    id,
    authorId: String(d.authorId || ''),
    authorName: String(d.authorName || 'Criador'),
    authorHandle: String(d.authorHandle || 'criador'),
    authorPhoto: String(d.authorPhoto || ''),
    caption: String(d.caption || ''),
    hashtags: Array.isArray(d.hashtags) ? d.hashtags.map(String) : [],
    videoUrl: String(d.videoUrl || ''),
    posterUrl: String(d.posterUrl || POSTER_PRESETS[0].url),
    soundName: String(d.soundName || 'Áudio original'),
    durationSec: Number(d.durationSec || 15),
    visibility: (d.visibility as VideoPost['visibility']) || 'public',
    likesCount: Number(d.likesCount || 0),
    dislikesCount: Number(d.dislikesCount || 0),
    commentsCount: Number(d.commentsCount || 0),
    favoritesCount: Number(d.favoritesCount || 0),
    sharesCount: Number(d.sharesCount || 0),
    viewsCount: Number(d.viewsCount || 0),
    isPinned: Boolean(d.isPinned),
    isFeatured: Boolean(d.isFeatured),
    reportCount: Number(d.reportCount || 0),
    createdAt: toDate(d.createdAt),
    updatedAt: toDate(d.updatedAt),
  };
}

// -----------------------------------------------------------------------------
// Auth Bootstrap, Profile & Roles
// -----------------------------------------------------------------------------
export async function resolveUserRole(user: User): Promise<UserRole> {
  if (user.emailVerified && user.email === BOOTSTRAP_OWNER_EMAIL) {
    return 'admin';
  }
  const path = `roles/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'roles', user.uid));
    if (snap.exists()) {
      const role = snap.data().role;
      if (role === 'admin' || role === 'moderator') return role;
    }
    return 'user';
  } catch (error) {
    console.warn('Could not read role document:', error);
    return 'user';
  }
}

export async function ensureUserProfile(
  user: User
): Promise<{ profile: Profile; settings: UserSettings; role: UserRole }> {
  const profileRef = doc(db, 'profiles', user.uid);
  const privateRef = doc(db, 'users', user.uid, 'private', 'account');
  let profile: Profile;
  let settings: UserSettings = { ...DEFAULT_USER_SETTINGS };

  try {
    const snap = await getDoc(profileRef);
    if (!snap.exists()) {
      const baseHandle = slugifyHandle(
        user.email?.split('@')[0] || user.displayName || 'criador'
      );
      const cleanName = (user.displayName || 'Novo Criador').slice(0, 60);
      const cleanPhoto = sanitizeSafeUrl(user.photoURL || '').slice(0, 120000);
      await setDoc(profileRef, {
        uid: user.uid,
        displayName: cleanName,
        handle: baseHandle,
        bio: '',
        photoUrl: cleanPhoto,
        isPrivate: false,
        allowComments: true,
        followersCount: 0,
        followingCount: 0,
        videosCount: 0,
        likesReceived: 0,
        status: 'active',
        strikeCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      profile = {
        uid: user.uid,
        displayName: cleanName,
        handle: baseHandle,
        bio: '',
        photoUrl: cleanPhoto,
        isPrivate: false,
        allowComments: true,
        followersCount: 0,
        followingCount: 0,
        videosCount: 0,
        likesReceived: 0,
        status: 'active',
        strikeCount: 0,
      };
    } else {
      profile = mapProfile(snap.id, snap.data());
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `profiles/${user.uid}`);
  }

  try {
    const privSnap = await getDoc(privateRef);
    if (!privSnap.exists()) {
      await setDoc(privateRef, {
        uid: user.uid,
        email: (user.email || '').slice(0, 200),
        saveHistory: true,
        settings: DEFAULT_USER_SETTINGS,
        updatedAt: serverTimestamp(),
      });
    } else {
      const data = privSnap.data();
      if (data.settings && typeof data.settings === 'object') {
        settings = { ...DEFAULT_USER_SETTINGS, ...(data.settings as Partial<UserSettings>) };
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}/private/account`);
  }

  const role = await resolveUserRole(user);
  return { profile, settings, role };
}

export async function getProfileById(uid: string): Promise<Profile | null> {
  const path = `profiles/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'profiles', uid));
    if (!snap.exists()) return null;
    return mapProfile(snap.id, snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function listProfiles(maxItems = 50): Promise<Profile[]> {
  const path = 'profiles';
  try {
    const q = query(
      collection(db, 'profiles'),
      where('status', 'in', ['active', 'suspended', 'banned']),
      limit(maxItems)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapProfile(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateMyProfile(
  uid: string,
  patch: {
    displayName: string;
    handle: string;
    bio: string;
    photoUrl: string;
    isPrivate: boolean;
    allowComments: boolean;
  }
): Promise<{ displayName: string; handle: string; bio: string; photoUrl: string }> {
  const path = `profiles/${uid}`;
  const cleanName = patch.displayName.trim().slice(0, 60) || 'Usuário';
  const cleanHandle = slugifyHandle(patch.handle);
  const cleanBio = patch.bio.trim().slice(0, 240);
  const cleanPhoto = sanitizeSafeUrl(patch.photoUrl).slice(0, 120000);

  try {
    await updateDoc(doc(db, 'profiles', uid), {
      displayName: cleanName,
      handle: cleanHandle,
      bio: cleanBio,
      photoUrl: cleanPhoto,
      isPrivate: Boolean(patch.isPrivate),
      allowComments: Boolean(patch.allowComments),
      updatedAt: serverTimestamp(),
    });

    // Sync @handle, name, and photo across all videos already published by this user
    try {
      const vidsSnap = await getDocs(
        query(collection(db, 'videos'), where('authorId', '==', uid), limit(100))
      );
      if (!vidsSnap.empty) {
        const batch = writeBatch(db);
        vidsSnap.docs.forEach((d) => {
          batch.update(d.ref, {
            authorName: cleanName,
            authorHandle: cleanHandle,
            authorPhoto: cleanPhoto,
            updatedAt: serverTimestamp(),
          });
        });
        await batch.commit();
      }
    } catch (syncErr) {
      console.warn('Could not sync author info to existing videos:', syncErr);
    }

    return {
      displayName: cleanName,
      handle: cleanHandle,
      bio: cleanBio,
      photoUrl: cleanPhoto,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveUserSettings(
  uid: string,
  email: string,
  settings: UserSettings
): Promise<void> {
  const path = `users/${uid}/private/account`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'private', 'account'),
      {
        uid,
        email: email.slice(0, 200),
        saveHistory: settings.saveHistory,
        settings,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    // Keep public profile flags synced
    await updateDoc(doc(db, 'profiles', uid), {
      isPrivate: settings.isPrivate,
      allowComments: settings.allowComments,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// -----------------------------------------------------------------------------
// Platform Config (Remote Admin & Auto-Ban Rules)
// -----------------------------------------------------------------------------
export async function getPlatformConfig(): Promise<PlatformConfig> {
  const path = 'config/platform';
  try {
    const snap = await getDoc(doc(db, 'config', 'platform'));
    if (!snap.exists()) return { ...DEFAULT_PLATFORM_CONFIG };
    const d = snap.data();
    return {
      primaryModeratorName: String(d.primaryModeratorName || DEFAULT_PLATFORM_CONFIG.primaryModeratorName),
      primaryModeratorHandle: String(d.primaryModeratorHandle || DEFAULT_PLATFORM_CONFIG.primaryModeratorHandle),
      autoBanEnabled: d.autoBanEnabled !== false,
      maxStrikesBeforeSuspend: Number(d.maxStrikesBeforeSuspend || 3),
      maxStrikesBeforeBan: Number(d.maxStrikesBeforeBan || 5),
      suspendDurationHours: Number(d.suspendDurationHours || 48),
      autoBanOnCriticalReports: d.autoBanOnCriticalReports !== false,
      criticalReportThreshold: Number(d.criticalReportThreshold || 2),
      allowUploads: d.allowUploads !== false,
      allowCommentsGlobal: d.allowCommentsGlobal !== false,
      maintenanceMode: Boolean(d.maintenanceMode),
      announcementText: String(d.announcementText || ''),
      featuredHashtags: Array.isArray(d.featuredHashtags)
        ? d.featuredHashtags.map(String)
        : DEFAULT_PLATFORM_CONFIG.featuredHashtags,
      seeded: Boolean(d.seeded),
      updatedAt: toDate(d.updatedAt),
      updatedBy: String(d.updatedBy || 'system'),
    };
  } catch (error) {
    console.warn('Fallback to default platform config:', error);
    return { ...DEFAULT_PLATFORM_CONFIG };
  }
}

export async function savePlatformConfig(
  actor: Profile,
  next: Omit<PlatformConfig, 'updatedAt' | 'updatedBy'>
): Promise<void> {
  const path = 'config/platform';
  try {
    await setDoc(doc(db, 'config', 'platform'), {
      primaryModeratorName: next.primaryModeratorName.trim().slice(0, 80) || 'Moderador Principal',
      primaryModeratorHandle: slugifyHandle(next.primaryModeratorHandle || 'moderador_principal'),
      autoBanEnabled: Boolean(next.autoBanEnabled),
      maxStrikesBeforeSuspend: Math.min(20, Math.max(1, Math.round(next.maxStrikesBeforeSuspend))),
      maxStrikesBeforeBan: Math.min(50, Math.max(1, Math.round(next.maxStrikesBeforeBan))),
      suspendDurationHours: Math.min(8760, Math.max(1, Math.round(next.suspendDurationHours))),
      autoBanOnCriticalReports: Boolean(next.autoBanOnCriticalReports),
      criticalReportThreshold: Math.min(50, Math.max(1, Math.round(next.criticalReportThreshold))),
      allowUploads: Boolean(next.allowUploads),
      allowCommentsGlobal: Boolean(next.allowCommentsGlobal),
      maintenanceMode: Boolean(next.maintenanceMode),
      announcementText: next.announcementText.trim().slice(0, 240),
      featuredHashtags: next.featuredHashtags.slice(0, 12).map((t) => t.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 32)).filter(Boolean),
      seeded: Boolean(next.seeded),
      updatedAt: serverTimestamp(),
      updatedBy: actor.uid,
    });
    await writeModerationLog({
      actorId: actor.uid,
      actorHandle: actor.handle,
      action: 'Atualizou configurações da plataforma',
      targetType: 'config',
      targetId: 'platform',
      targetLabel: next.primaryModeratorHandle,
      reason: 'Alteração remota via painel administrativo',
      automated: false,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// -----------------------------------------------------------------------------
// Videos
// -----------------------------------------------------------------------------
export async function listPublicVideos(maxItems = 40): Promise<VideoPost[]> {
  const path = 'videos';
  try {
    const q = query(
      collection(db, 'videos'),
      where('visibility', '==', 'public'),
      limit(maxItems)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapVideo(d.id, d.data()))
      .sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        return (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listAllVideosAdmin(maxItems = 100): Promise<VideoPost[]> {
  const path = 'videos';
  try {
    const q = query(collection(db, 'videos'), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapVideo(d.id, d.data()))
      .sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listVideosByAuthor(authorId: string, maxItems = 40): Promise<VideoPost[]> {
  const path = 'videos';
  try {
    const q = query(
      collection(db, 'videos'),
      where('authorId', '==', authorId),
      limit(maxItems)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapVideo(d.id, d.data()))
      .sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function publishVideo(
  author: Profile,
  input: {
    videoId?: string;
    caption: string;
    hashtags: string[];
    videoUrl: string;
    posterUrl: string;
    soundName: string;
    durationSec: number;
    visibility: 'public' | 'followers';
  }
): Promise<string> {
  const videoId = input.videoId || createSafeId('vid');
  const path = `videos/${videoId}`;
  try {
    const safePoster = sanitizeSafeUrl(input.posterUrl) || POSTER_PRESETS[0].url;
    const safeVideo = sanitizeSafeUrl(input.videoUrl);
    await setDoc(doc(db, 'videos', videoId), {
      authorId: author.uid,
      authorName: author.displayName.slice(0, 60),
      authorHandle: author.handle.slice(0, 32),
      authorPhoto: sanitizeSafeUrl(author.photoUrl).slice(0, 120000),
      caption: input.caption.trim().slice(0, 300),
      hashtags: input.hashtags.slice(0, 10),
      videoUrl: safeVideo.slice(0, 800),
      posterUrl: safePoster.slice(0, 280000),
      soundName: (input.soundName.trim() || 'Áudio original').slice(0, 100),
      durationSec: Math.min(600, Math.max(1, Math.round(input.durationSec || 15))),
      visibility: input.visibility,
      likesCount: 0,
      dislikesCount: 0,
      commentsCount: 0,
      favoritesCount: 0,
      sharesCount: 0,
      viewsCount: 0,
      isPinned: false,
      isFeatured: false,
      reportCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'profiles', author.uid), {
      videosCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    return videoId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateVideoAdmin(
  actor: Profile,
  videoId: string,
  videoLabel: string,
  patch: Partial<Pick<VideoPost, 'visibility' | 'isPinned' | 'isFeatured' | 'caption'>>,
  reason: string
): Promise<void> {
  const path = `videos/${videoId}`;
  try {
    const updatePayload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.visibility !== undefined) updatePayload.visibility = patch.visibility;
    if (patch.isPinned !== undefined) updatePayload.isPinned = patch.isPinned;
    if (patch.isFeatured !== undefined) updatePayload.isFeatured = patch.isFeatured;
    if (patch.caption !== undefined) updatePayload.caption = patch.caption.slice(0, 300);
    await updateDoc(doc(db, 'videos', videoId), updatePayload);
    await writeModerationLog({
      actorId: actor.uid,
      actorHandle: actor.handle,
      action:
        patch.visibility === 'removed'
          ? 'Removeu vídeo'
          : patch.visibility === 'public'
          ? 'Restaurou vídeo'
          : 'Editou vídeo remotamente',
      targetType: 'video',
      targetId: videoId,
      targetLabel: videoLabel.slice(0, 120),
      reason: reason.slice(0, 300),
      automated: false,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteVideoPermanently(
  videoId: string,
  authorId: string,
  actor?: Profile
): Promise<void> {
  const path = `videos/${videoId}`;
  try {
    await deleteDoc(doc(db, 'videos', videoId));
    if (actor && actor.uid !== authorId) {
      await writeModerationLog({
        actorId: actor.uid,
        actorHandle: actor.handle,
        action: 'Excluiu vídeo permanentemente',
        targetType: 'video',
        targetId: videoId,
        targetLabel: authorId,
        reason: 'Exclusão definitiva pelo painel',
        automated: false,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedInitialShowcaseVideos(adminProfile: Profile, config: PlatformConfig): Promise<number> {
  const samples = [
    {
      caption: 'Primeira luz do dia na onda mais limpa da temporada. #surfe #mar #azulo',
      hashtags: ['surfe', 'mar', 'azulo'],
      posterUrl: POSTER_PRESETS[0].url,
      soundName: POSTER_PRESETS[0].soundName,
      durationSec: 18,
    },
    {
      caption: 'Reflexos geométricos e céu aberto no centro financeiro. #arquitetura #cidade #design',
      hashtags: ['arquitetura', 'cidade', 'design'],
      posterUrl: POSTER_PRESETS[1].url,
      soundName: POSTER_PRESETS[1].soundName,
      durationSec: 14,
    },
    {
      caption: 'Construindo um beat atmosférico direto no sintetizador analógico. #musica #estudio #synth',
      hashtags: ['musica', 'estudio', 'synth'],
      posterUrl: POSTER_PRESETS[2].url,
      soundName: POSTER_PRESETS[2].soundName,
      durationSec: 22,
    },
    {
      caption: 'Receita simples de café gelado cremoso para começar a manhã focado. #cafe #minimal #rotina',
      hashtags: ['cafe', 'minimal', 'rotina'],
      posterUrl: POSTER_PRESETS[3].url,
      soundName: POSTER_PRESETS[3].soundName,
      durationSec: 16,
    },
    {
      caption: 'A hora azul transforma qualquer orla em cena de cinema. #cidade #noite #fotografia',
      hashtags: ['cidade', 'noite', 'fotografia'],
      posterUrl: POSTER_PRESETS[4].url,
      soundName: POSTER_PRESETS[4].soundName,
      durationSec: 20,
    },
  ];

  const batch = writeBatch(db);
  samples.forEach((s, idx) => {
    const id = `seed_${idx + 1}`;
    batch.set(doc(db, 'videos', id), {
      authorId: adminProfile.uid,
      authorName: adminProfile.displayName.slice(0, 60),
      authorHandle: adminProfile.handle.slice(0, 32),
      authorPhoto: sanitizeSafeUrl(adminProfile.photoUrl).slice(0, 120000),
      caption: s.caption,
      hashtags: s.hashtags,
      videoUrl: '',
      posterUrl: s.posterUrl,
      soundName: s.soundName,
      durationSec: s.durationSec,
      visibility: 'public',
      likesCount: 0,
      dislikesCount: 0,
      commentsCount: 0,
      favoritesCount: 0,
      sharesCount: 0,
      viewsCount: 0,
      isPinned: idx === 0,
      isFeatured: idx < 2,
      reportCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });
  batch.set(doc(db, 'config', 'platform'), {
    ...config,
    seeded: true,
    updatedAt: serverTimestamp(),
    updatedBy: adminProfile.uid,
  });

  try {
    await batch.commit();
    return samples.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'videos/seed');
  }
}

// -----------------------------------------------------------------------------
// Interactions (Like, Dislike, Favorite, Share, View, History, Follow)
// -----------------------------------------------------------------------------
export async function loadUserInteractionSets(uid: string): Promise<{
  likes: Set<string>;
  dislikes: Set<string>;
  favorites: Set<string>;
  following: Set<string>;
}> {
  try {
    const [likesSnap, dislikesSnap, favsSnap, folSnap] = await Promise.all([
      getDocs(query(collection(db, 'users', uid, 'likes'), where('userId', '==', uid), limit(200))),
      getDocs(query(collection(db, 'users', uid, 'dislikes'), where('userId', '==', uid), limit(200))),
      getDocs(query(collection(db, 'users', uid, 'favorites'), where('userId', '==', uid), limit(200))),
      getDocs(query(collection(db, 'users', uid, 'following'), where('followerId', '==', uid), limit(200))),
    ]);
    return {
      likes: new Set(likesSnap.docs.map((d) => d.id)),
      dislikes: new Set(dislikesSnap.docs.map((d) => d.id)),
      favorites: new Set(favsSnap.docs.map((d) => d.id)),
      following: new Set(folSnap.docs.map((d) => d.id)),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/interactions`);
  }
}

export async function toggleVideoReaction(
  actor: Profile,
  video: VideoPost,
  kind: 'likes' | 'dislikes' | 'favorites',
  active: boolean
): Promise<void> {
  const docRef = doc(db, 'users', actor.uid, kind, video.id);
  const videoRef = doc(db, 'videos', video.id);
  const field =
    kind === 'likes'
      ? 'likesCount'
      : kind === 'dislikes'
      ? 'dislikesCount'
      : 'favoritesCount';

  try {
    if (active) {
      await deleteDoc(docRef);
      await updateDoc(videoRef, {
        [field]: increment(-1),
        updatedAt: serverTimestamp(),
      });
      if (kind === 'likes' && video.authorId && video.authorId !== actor.uid) {
        await updateDoc(doc(db, 'profiles', video.authorId), {
          likesReceived: increment(-1),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    } else {
      await setDoc(docRef, {
        userId: actor.uid,
        videoId: video.id,
        caption: video.caption.slice(0, 300),
        posterUrl: sanitizeSafeUrl(video.posterUrl).slice(0, 280000),
        authorHandle: video.authorHandle.slice(0, 32),
        createdAt: serverTimestamp(),
      });
      await updateDoc(videoRef, {
        [field]: increment(1),
        updatedAt: serverTimestamp(),
      });
      if (kind === 'likes' && video.authorId !== actor.uid) {
        await updateDoc(doc(db, 'profiles', video.authorId), {
          likesReceived: increment(1),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
        await createNotification({
          recipientId: video.authorId,
          senderId: actor.uid,
          senderName: actor.displayName,
          type: 'like',
          message: `${actor.displayName} curtiu seu vídeo "${video.caption.slice(0, 50)}"`,
          targetVideoId: video.id,
        });
      } else if (kind === 'favorites' && video.authorId !== actor.uid) {
        await createNotification({
          recipientId: video.authorId,
          senderId: actor.uid,
          senderName: actor.displayName,
          type: 'favorite',
          message: `${actor.displayName} salvou seu vídeo nos favoritos`,
          targetVideoId: video.id,
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `videos/${video.id}`);
  }
}

export async function recordShare(videoId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'videos', videoId), {
      sharesCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Could not increment share count:', error);
  }
}

export async function recordViewAndHistory(
  uid: string | undefined,
  video: VideoPost,
  saveHistory: boolean
): Promise<void> {
  try {
    if (uid) {
      await updateDoc(doc(db, 'videos', video.id), {
        viewsCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      if (saveHistory) {
        await setDoc(doc(db, 'users', uid, 'history', video.id), {
          userId: uid,
          videoId: video.id,
          caption: video.caption.slice(0, 300),
          posterUrl: sanitizeSafeUrl(video.posterUrl).slice(0, 280000),
          authorHandle: video.authorHandle.slice(0, 32),
          createdAt: serverTimestamp(),
        });
      }
    }
  } catch {
    // non-fatal view/history telemetry
  }
}

export async function listUserHistory(uid: string): Promise<InteractionItem[]> {
  const path = `users/${uid}/history`;
  try {
    const q = query(
      collection(db, 'users', uid, 'history'),
      where('userId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          userId: String(data.userId),
          videoId: String(data.videoId || d.id),
          caption: String(data.caption || ''),
          posterUrl: String(data.posterUrl || ''),
          authorHandle: String(data.authorHandle || ''),
          createdAt: toDate(data.createdAt),
        };
      })
      .sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listUserCollectionItems(
  uid: string,
  sub: 'likes' | 'favorites'
): Promise<InteractionItem[]> {
  const path = `users/${uid}/${sub}`;
  try {
    const q = query(
      collection(db, 'users', uid, sub),
      where('userId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          userId: String(data.userId),
          videoId: String(data.videoId || d.id),
          caption: String(data.caption || ''),
          posterUrl: String(data.posterUrl || ''),
          authorHandle: String(data.authorHandle || ''),
          createdAt: toDate(data.createdAt),
        };
      })
      .sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function removeHistoryItem(uid: string, videoId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid, 'history', videoId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/history/${videoId}`);
  }
}

export async function clearAllHistory(uid: string, items: InteractionItem[]): Promise<void> {
  const batch = writeBatch(db);
  items.forEach((item) => {
    batch.delete(doc(db, 'users', uid, 'history', item.videoId));
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/history`);
  }
}

export async function toggleFollowUser(
  actor: Profile,
  target: Pick<Profile, 'uid' | 'handle' | 'displayName'>,
  currentlyFollowing: boolean
): Promise<void> {
  if (actor.uid === target.uid) return;
  const followRef = doc(db, 'users', actor.uid, 'following', target.uid);
  try {
    if (currentlyFollowing) {
      await deleteDoc(followRef);
      await updateDoc(doc(db, 'profiles', actor.uid), {
        followingCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'profiles', target.uid), {
        followersCount: increment(-1),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    } else {
      await setDoc(followRef, {
        followerId: actor.uid,
        targetId: target.uid,
        targetHandle: target.handle.slice(0, 32),
        targetName: target.displayName.slice(0, 60),
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'profiles', actor.uid), {
        followingCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'profiles', target.uid), {
        followersCount: increment(1),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
      await createNotification({
        recipientId: target.uid,
        senderId: actor.uid,
        senderName: actor.displayName,
        type: 'follow',
        message: `${actor.displayName} (@${actor.handle}) começou a seguir você`,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${actor.uid}/following/${target.uid}`);
  }
}

// -----------------------------------------------------------------------------
// Comments
// -----------------------------------------------------------------------------
export async function listComments(videoId: string): Promise<VideoComment[]> {
  const path = `videos/${videoId}/comments`;
  try {
    const q = query(
      collection(db, 'videos', videoId, 'comments'),
      where('status', '==', 'active'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          videoId: String(data.videoId || videoId),
          authorId: String(data.authorId || ''),
          authorName: String(data.authorName || 'Usuário'),
          authorHandle: String(data.authorHandle || 'usuario'),
          authorPhoto: String(data.authorPhoto || ''),
          text: String(data.text || ''),
          status: (data.status as VideoComment['status']) || 'active',
          reportCount: Number(data.reportCount || 0),
          createdAt: toDate(data.createdAt),
        };
      })
      .sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addComment(
  actor: Profile,
  video: VideoPost,
  text: string
): Promise<VideoComment> {
  const commentId = createSafeId('cmt');
  const path = `videos/${video.id}/comments/${commentId}`;
  const cleanText = text.trim().slice(0, 500);
  try {
    await setDoc(doc(db, 'videos', video.id, 'comments', commentId), {
      videoId: video.id,
      authorId: actor.uid,
      authorName: actor.displayName.slice(0, 60),
      authorHandle: actor.handle.slice(0, 32),
      authorPhoto: sanitizeSafeUrl(actor.photoUrl).slice(0, 120000),
      text: cleanText,
      status: 'active',
      reportCount: 0,
      createdAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'videos', video.id), {
      commentsCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    if (video.authorId !== actor.uid) {
      await createNotification({
        recipientId: video.authorId,
        senderId: actor.uid,
        senderName: actor.displayName,
        type: 'comment',
        message: `${actor.displayName} comentou: "${cleanText.slice(0, 70)}"`,
        targetVideoId: video.id,
      });
    }
    return {
      id: commentId,
      videoId: video.id,
      authorId: actor.uid,
      authorName: actor.displayName,
      authorHandle: actor.handle,
      authorPhoto: actor.photoUrl,
      text: cleanText,
      status: 'active',
      reportCount: 0,
      createdAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteOrModerateComment(
  videoId: string,
  commentId: string,
  isModAction: boolean,
  actor?: Profile
): Promise<void> {
  const path = `videos/${videoId}/comments/${commentId}`;
  try {
    if (isModAction && actor) {
      await updateDoc(doc(db, 'videos', videoId, 'comments', commentId), {
        status: 'removed',
      });
      await writeModerationLog({
        actorId: actor.uid,
        actorHandle: actor.handle,
        action: 'Removeu comentário',
        targetType: 'comment',
        targetId: commentId,
        targetLabel: `Vídeo ${videoId}`,
        reason: 'Remoção pela moderação',
        automated: false,
      });
    } else {
      await deleteDoc(doc(db, 'videos', videoId, 'comments', commentId));
    }
    await updateDoc(doc(db, 'videos', videoId), {
      commentsCount: increment(-1),
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// -----------------------------------------------------------------------------
// Notifications
// -----------------------------------------------------------------------------
export async function createNotification(input: {
  recipientId: string;
  senderId: string;
  senderName: string;
  type: NotificationItem['type'];
  message: string;
  targetVideoId?: string;
}): Promise<void> {
  const notifId = createSafeId('ntf');
  try {
    await setDoc(doc(db, 'users', input.recipientId, 'notifications', notifId), {
      recipientId: input.recipientId,
      senderId: input.senderId,
      senderName: input.senderName.slice(0, 60),
      type: input.type,
      message: input.message.slice(0, 240),
      ...(input.targetVideoId ? { targetVideoId: input.targetVideoId.slice(0, 128) } : {}),
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Could not send notification:', error);
  }
}

export async function listNotifications(uid: string): Promise<NotificationItem[]> {
  const path = `users/${uid}/notifications`;
  try {
    const q = query(
      collection(db, 'users', uid, 'notifications'),
      where('recipientId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        recipientId: String(data.recipientId || uid),
        senderId: String(data.senderId || ''),
        senderName: String(data.senderName || 'Azulo'),
        type: (data.type as NotificationItem['type']) || 'system',
        message: String(data.message || ''),
        targetVideoId: data.targetVideoId ? String(data.targetVideoId) : undefined,
        read: Boolean(data.read),
        createdAt: toDate(data.createdAt),
      };
    });
  } catch {
    // Fallback without orderBy index requirement
    const q = query(
      collection(db, 'users', uid, 'notifications'),
      where('recipientId', '==', uid),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          recipientId: String(data.recipientId || uid),
          senderId: String(data.senderId || ''),
          senderName: String(data.senderName || 'Azulo'),
          type: (data.type as NotificationItem['type']) || 'system',
          message: String(data.message || ''),
          targetVideoId: data.targetVideoId ? String(data.targetVideoId) : undefined,
          read: Boolean(data.read),
          createdAt: toDate(data.createdAt),
        };
      })
      .sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0));
  }
}

export async function markNotificationRead(uid: string, notifId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid, 'notifications', notifId), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/notifications/${notifId}`);
  }
}

export async function markAllNotificationsRead(uid: string, items: NotificationItem[]): Promise<void> {
  const unread = items.filter((n) => !n.read);
  if (unread.length === 0) return;
  const batch = writeBatch(db);
  unread.forEach((n) => {
    batch.update(doc(db, 'users', uid, 'notifications', n.id), { read: true });
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/notifications`);
  }
}

// -----------------------------------------------------------------------------
// Reports, Auto-Ban Enforcement, Moderation Logs, Appeals & Roles
// -----------------------------------------------------------------------------
export async function submitReport(
  reporter: Profile,
  input: {
    targetType: ReportTargetType;
    targetId: string;
    parentVideoId?: string;
    targetOwnerId?: string;
    targetLabel: string;
    reason: string;
    details: string;
    severity: ReportSeverity;
  }
): Promise<string> {
  const reportId = createSafeId('rep');
  const path = `reports/${reportId}`;
  try {
    await setDoc(doc(db, 'reports', reportId), {
      reporterId: reporter.uid,
      reporterHandle: reporter.handle.slice(0, 32),
      targetType: input.targetType,
      targetId: input.targetId.slice(0, 128),
      ...(input.parentVideoId ? { parentVideoId: input.parentVideoId.slice(0, 128) } : {}),
      ...(input.targetOwnerId ? { targetOwnerId: input.targetOwnerId.slice(0, 128) } : {}),
      targetLabel: input.targetLabel.slice(0, 160),
      reason: input.reason.slice(0, 80),
      details: input.details.trim().slice(0, 500),
      severity: input.severity,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (input.targetType === 'video') {
      await updateDoc(doc(db, 'videos', input.targetId), {
        reportCount: increment(1),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    } else if (input.targetType === 'comment' && input.parentVideoId) {
      await updateDoc(doc(db, 'videos', input.parentVideoId, 'comments', input.targetId), {
        reportCount: increment(1),
      }).catch(() => {});
    }
    return reportId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listReports(maxItems = 100): Promise<ReportItem[]> {
  const path = 'reports';
  try {
    const q = query(collection(db, 'reports'), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          reporterId: String(data.reporterId || ''),
          reporterHandle: String(data.reporterHandle || ''),
          targetType: (data.targetType as ReportTargetType) || 'video',
          targetId: String(data.targetId || ''),
          parentVideoId: data.parentVideoId ? String(data.parentVideoId) : undefined,
          targetOwnerId: data.targetOwnerId ? String(data.targetOwnerId) : undefined,
          targetLabel: String(data.targetLabel || ''),
          reason: String(data.reason || ''),
          details: String(data.details || ''),
          severity: (data.severity as ReportSeverity) || 'low',
          status: (data.status as ReportStatus) || 'pending',
          resolutionNote: data.resolutionNote ? String(data.resolutionNote) : undefined,
          reviewedBy: data.reviewedBy ? String(data.reviewedBy) : undefined,
          createdAt: toDate(data.createdAt),
          updatedAt: toDate(data.updatedAt),
        };
      })
      .sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function resolveReport(
  actor: Profile,
  report: ReportItem,
  status: ReportStatus,
  resolutionNote: string,
  applyStrike: boolean,
  config: PlatformConfig
): Promise<{ autoAction?: string }> {
  const path = `reports/${report.id}`;
  let autoAction: string | undefined;
  try {
    await updateDoc(doc(db, 'reports', report.id), {
      status,
      resolutionNote: resolutionNote.trim().slice(0, 300),
      reviewedBy: actor.uid,
      updatedAt: serverTimestamp(),
    });
    await writeModerationLog({
      actorId: actor.uid,
      actorHandle: actor.handle,
      action: status === 'actioned' ? 'Aprovou denúncia' : 'Arquivou denúncia',
      targetType: 'report',
      targetId: report.id,
      targetLabel: report.targetLabel || report.targetId,
      reason: resolutionNote.trim() || report.reason,
      automated: false,
    });

    if (status === 'actioned' && report.targetOwnerId && applyStrike) {
      const targetProfile = await getProfileById(report.targetOwnerId);
      if (targetProfile) {
        const nextStrikes = targetProfile.strikeCount + 1;
        let nextStatus: UserStatus = targetProfile.status;
        let bannedUntil = targetProfile.bannedUntil || '';
        let banReason = targetProfile.banReason || '';

        if (config.autoBanEnabled) {
          if (
            nextStrikes >= config.maxStrikesBeforeBan ||
            (config.autoBanOnCriticalReports && report.severity === 'critical')
          ) {
            nextStatus = 'banned';
            bannedUntil = '';
            banReason = `Banimento automático: ${report.reason} (${nextStrikes} ocorrências)`;
            autoAction = `Conta @${targetProfile.handle} banida automaticamente pelas regras.`;
          } else if (nextStrikes >= config.maxStrikesBeforeSuspend && targetProfile.status === 'active') {
            nextStatus = 'suspended';
            bannedUntil = new Date(
              Date.now() + config.suspendDurationHours * 3600 * 1000
            ).toISOString();
            banReason = `Suspensão automática (${config.suspendDurationHours}h): ${nextStrikes} advertências`;
            autoAction = `Conta @${targetProfile.handle} suspensa automaticamente por ${config.suspendDurationHours}h.`;
          }
        }

        await updateDoc(doc(db, 'profiles', targetProfile.uid), {
          strikeCount: nextStrikes,
          status: nextStatus,
          bannedUntil,
          banReason: banReason.slice(0, 300),
          updatedAt: serverTimestamp(),
        });

        await createNotification({
          recipientId: targetProfile.uid,
          senderId: actor.uid,
          senderName: config.primaryModeratorName || actor.displayName,
          type: 'moderation',
          message:
            nextStatus === 'banned'
              ? `Sua conta foi banida: ${banReason}`
              : nextStatus === 'suspended'
              ? `Sua conta foi suspensa temporariamente: ${banReason}`
              : `Você recebeu uma advertência (${nextStrikes}): ${report.reason}`,
        });

        if (autoAction) {
          await writeModerationLog({
            actorId: actor.uid,
            actorHandle: 'sistema-automatico',
            action: nextStatus === 'banned' ? 'Banimento automático' : 'Suspensão automática',
            targetType: 'user',
            targetId: targetProfile.uid,
            targetLabel: `@${targetProfile.handle}`,
            reason: banReason,
            automated: true,
          });
        }
      }
    }

    return { autoAction };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function moderateUserAccount(
  actor: Profile,
  target: Profile,
  action: 'activate' | 'suspend' | 'ban' | 'strike' | 'clear_strikes',
  reason: string,
  suspendHours = 48
): Promise<void> {
  const path = `profiles/${target.uid}`;
  try {
    let status: UserStatus = target.status;
    let strikeCount = target.strikeCount;
    let bannedUntil = '';
    let banReason = '';
    let logLabel = '';

    if (action === 'activate') {
      status = 'active';
      logLabel = 'Reativou conta';
    } else if (action === 'suspend') {
      status = 'suspended';
      bannedUntil = new Date(Date.now() + suspendHours * 3600 * 1000).toISOString();
      banReason = reason.trim() || `Suspenso por ${suspendHours}h`;
      logLabel = `Suspendeu conta (${suspendHours}h)`;
    } else if (action === 'ban') {
      status = 'banned';
      banReason = reason.trim() || 'Violação grave das diretrizes';
      logLabel = 'Baniu conta';
    } else if (action === 'strike') {
      strikeCount = target.strikeCount + 1;
      logLabel = 'Aplicou advertência';
    } else if (action === 'clear_strikes') {
      strikeCount = 0;
      logLabel = 'Zerou advertências';
    }

    await updateDoc(doc(db, 'profiles', target.uid), {
      status,
      strikeCount,
      bannedUntil,
      banReason: banReason.slice(0, 300),
      updatedAt: serverTimestamp(),
    });

    await writeModerationLog({
      actorId: actor.uid,
      actorHandle: actor.handle,
      action: logLabel,
      targetType: 'user',
      targetId: target.uid,
      targetLabel: `@${target.handle}`,
      reason: reason.trim() || logLabel,
      automated: false,
    });

    await createNotification({
      recipientId: target.uid,
      senderId: actor.uid,
      senderName: actor.displayName,
      type: 'moderation',
      message: `${logLabel}: ${reason.trim() || 'Decisão da moderação.'}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function writeModerationLog(input: {
  actorId: string;
  actorHandle: string;
  action: string;
  targetType: ModerationLogItem['targetType'];
  targetId: string;
  targetLabel?: string;
  reason: string;
  automated: boolean;
}): Promise<void> {
  const logId = createSafeId('log');
  try {
    await setDoc(doc(db, 'moderation_logs', logId), {
      actorId: input.actorId,
      actorHandle: input.actorHandle.slice(0, 60),
      action: input.action.slice(0, 80),
      targetType: input.targetType,
      targetId: input.targetId.slice(0, 128),
      targetLabel: (input.targetLabel || input.targetId).slice(0, 160),
      reason: input.reason.slice(0, 300),
      automated: Boolean(input.automated),
      reverted: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Could not write moderation log:', error);
  }
}

export async function listModerationLogs(maxItems = 100): Promise<ModerationLogItem[]> {
  const path = 'moderation_logs';
  try {
    const q = query(collection(db, 'moderation_logs'), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          actorId: String(data.actorId || ''),
          actorHandle: String(data.actorHandle || ''),
          action: String(data.action || ''),
          targetType: (data.targetType as ModerationLogItem['targetType']) || 'user',
          targetId: String(data.targetId || ''),
          targetLabel: String(data.targetLabel || ''),
          reason: String(data.reason || ''),
          automated: Boolean(data.automated),
          reverted: Boolean(data.reverted),
          createdAt: toDate(data.createdAt),
        };
      })
      .sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function markLogReverted(actor: Profile, logItem: ModerationLogItem): Promise<void> {
  try {
    if (logItem.targetType === 'user') {
      await updateDoc(doc(db, 'profiles', logItem.targetId), {
        status: 'active',
        bannedUntil: '',
        banReason: '',
        updatedAt: serverTimestamp(),
      });
    } else if (logItem.targetType === 'video') {
      await updateDoc(doc(db, 'videos', logItem.targetId), {
        visibility: 'public',
        updatedAt: serverTimestamp(),
      });
    }
    await updateDoc(doc(db, 'moderation_logs', logItem.id), { reverted: true });
    await writeModerationLog({
      actorId: actor.uid,
      actorHandle: actor.handle,
      action: 'Reverteu ação anterior',
      targetType: logItem.targetType,
      targetId: logItem.targetId,
      targetLabel: logItem.targetLabel,
      reason: `Reversão de: ${logItem.action}`,
      automated: false,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `moderation_logs/${logItem.id}`);
  }
}

export async function submitBanAppeal(user: Profile, reason: string): Promise<string> {
  const appealId = createSafeId('apl');
  const path = `ban_appeals/${appealId}`;
  try {
    await setDoc(doc(db, 'ban_appeals', appealId), {
      userId: user.uid,
      userHandle: user.handle.slice(0, 60),
      reason: reason.trim().slice(0, 600),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return appealId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listBanAppeals(isMod: boolean, myUid?: string): Promise<BanAppealItem[]> {
  const path = 'ban_appeals';
  try {
    const q = isMod
      ? query(collection(db, 'ban_appeals'), limit(80))
      : query(collection(db, 'ban_appeals'), where('userId', '==', myUid || ''), limit(20));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: String(data.userId || ''),
          userHandle: String(data.userHandle || ''),
          reason: String(data.reason || ''),
          status: (data.status as BanAppealItem['status']) || 'pending',
          reviewNote: data.reviewNote ? String(data.reviewNote) : undefined,
          reviewedBy: data.reviewedBy ? String(data.reviewedBy) : undefined,
          createdAt: toDate(data.createdAt),
          updatedAt: toDate(data.updatedAt),
        };
      })
      .sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function reviewBanAppeal(
  actor: Profile,
  appeal: BanAppealItem,
  decision: 'approved' | 'rejected',
  reviewNote: string
): Promise<void> {
  const path = `ban_appeals/${appeal.id}`;
  try {
    await updateDoc(doc(db, 'ban_appeals', appeal.id), {
      status: decision,
      reviewNote: reviewNote.trim().slice(0, 300),
      reviewedBy: actor.uid,
      updatedAt: serverTimestamp(),
    });
    if (decision === 'approved') {
      await updateDoc(doc(db, 'profiles', appeal.userId), {
        status: 'active',
        bannedUntil: '',
        banReason: '',
        updatedAt: serverTimestamp(),
      });
    }
    await writeModerationLog({
      actorId: actor.uid,
      actorHandle: actor.handle,
      action: decision === 'approved' ? 'Aprovou revisão de banimento' : 'Recusou revisão de banimento',
      targetType: 'appeal',
      targetId: appeal.id,
      targetLabel: `@${appeal.userHandle}`,
      reason: reviewNote.trim() || appeal.reason.slice(0, 120),
      automated: false,
    });
    await createNotification({
      recipientId: appeal.userId,
      senderId: actor.uid,
      senderName: actor.displayName,
      type: 'appeal',
      message:
        decision === 'approved'
          ? 'Seu pedido de revisão foi aprovado e sua conta foi reativada.'
          : `Seu pedido de revisão foi recusado. ${reviewNote.trim()}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listRoleRecords(): Promise<RoleRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'roles'), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid || d.id),
        role: (data.role as 'admin' | 'moderator') || 'moderator',
        handle: data.handle ? String(data.handle) : undefined,
        assignedBy: String(data.assignedBy || ''),
        createdAt: toDate(data.createdAt),
        updatedAt: toDate(data.updatedAt),
      };
    });
  } catch (error) {
    console.warn('Could not list roles:', error);
    return [];
  }
}

export async function assignUserRole(
  actor: Profile,
  target: Profile,
  role: 'user' | 'moderator' | 'admin'
): Promise<void> {
  const path = `roles/${target.uid}`;
  try {
    if (role === 'user') {
      await deleteDoc(doc(db, 'roles', target.uid));
    } else {
      await setDoc(doc(db, 'roles', target.uid), {
        uid: target.uid,
        role,
        handle: target.handle.slice(0, 60),
        assignedBy: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await writeModerationLog({
      actorId: actor.uid,
      actorHandle: actor.handle,
      action: role === 'user' ? 'Removeu permissão elevada' : `Definiu papel: ${role}`,
      targetType: 'role',
      targetId: target.uid,
      targetLabel: `@${target.handle}`,
      reason: 'Gestão de permissões pelo administrador',
      automated: false,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
