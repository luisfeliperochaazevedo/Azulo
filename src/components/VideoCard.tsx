import { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Flag,
  Heart,
  MessageCircle,
  Music2,
  Pause,
  Play,
  Plus,
  Check,
  Share2,
  ThumbsDown,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Avatar } from './Avatar';
import { formatCompactCount, resolveMediaUrl } from '../lib/utils';
import { getVideoBlobUrl, isIndexedDbVideoUrl } from '../lib/media';
import type { Profile, UserSettings, VideoPost } from '../types/app';

interface VideoCardProps {
  video: VideoPost;
  authorProfile?: Profile;
  isActive: boolean;
  settings: UserSettings;
  liked: boolean;
  disliked: boolean;
  favorited: boolean;
  following: boolean;
  isOwnVideo: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onLike: () => void;
  onDislike: () => void;
  onFavorite: () => void;
  onFollow: () => void;
  onOpenComments: () => void;
  onShare: () => void;
  onReport: () => void;
  onOpenProfile: (uid: string) => void;
  onSelectHashtag: (tag: string) => void;
}

export function VideoCard({
  video,
  authorProfile,
  isActive,
  settings,
  liked,
  disliked,
  favorited,
  following,
  isOwnVideo,
  muted,
  onToggleMute,
  onLike,
  onDislike,
  onFavorite,
  onFollow,
  onOpenComments,
  onShare,
  onReport,
  onOpenProfile,
  onSelectHashtag,
}: VideoCardProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastTapRef = useRef(0);
  const [playing, setPlaying] = useState(settings.autoplay);
  const [videoFailed, setVideoFailed] = useState(false);
  const [posterFailed, setPosterFailed] = useState(false);
  const [progress, setProgress] = useState(0);
  const [burstKey, setBurstKey] = useState(0);
  const [showControlsHint, setShowControlsHint] = useState(false);
  const [speed, setSpeed] = useState(settings.playbackRate || 1);
  const [resolvedVideoSrc, setResolvedVideoSrc] = useState<string>(
    isIndexedDbVideoUrl(video.videoUrl) ? '' : video.videoUrl
  );

  const authorName = authorProfile?.displayName || video.authorName;
  const authorHandle = authorProfile?.handle || video.authorHandle;
  const authorPhoto = authorProfile?.photoUrl || video.authorPhoto;

  useEffect(() => {
    let activeObjectUrl: string | null = null;
    let cancelled = false;
    if (!video.videoUrl) {
      setResolvedVideoSrc('');
      return;
    }
    if (isIndexedDbVideoUrl(video.videoUrl)) {
      getVideoBlobUrl(video.videoUrl).then((objUrl) => {
        if (cancelled) {
          if (objUrl) URL.revokeObjectURL(objUrl);
          return;
        }
        activeObjectUrl = objUrl;
        setResolvedVideoSrc(objUrl || '');
        if (!objUrl) setVideoFailed(true);
      });
    } else {
      setResolvedVideoSrc(video.videoUrl);
    }
    return () => {
      cancelled = true;
      if (activeObjectUrl) URL.revokeObjectURL(activeObjectUrl);
    };
  }, [video.videoUrl]);

  const hasRealVideo = Boolean(resolvedVideoSrc) && !videoFailed;

  useEffect(() => {
    setSpeed(settings.playbackRate || 1);
  }, [settings.playbackRate]);

  useEffect(() => {
    if (!isActive) {
      setPlaying(false);
      videoRef.current?.pause();
      return;
    }
    const shouldPlay = settings.autoplay;
    setPlaying(shouldPlay);
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
      if (shouldPlay) {
        videoRef.current.play().catch(() => setPlaying(false));
      } else {
        videoRef.current.pause();
      }
    }
  }, [isActive, settings.autoplay]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = muted;
      videoRef.current.playbackRate = speed;
    }
  }, [muted, speed]);

  // Smooth simulated progress bar for visual poster reels (when no external mp4 URL is provided)
  useEffect(() => {
    if (!isActive || !playing || hasRealVideo) return;
    const durationMs = Math.max(5, video.durationSec || 15) * 1000;
    const tickMs = 120;
    const step = (tickMs / durationMs) * 100 * speed;
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        const next = prev + step;
        if (next >= 100) return settings.loopVideo ? 0 : 100;
        return next;
      });
    }, tickMs);
    return () => window.clearInterval(timer);
  }, [isActive, playing, hasRealVideo, video.durationSec, settings.loopVideo, speed]);

  function handleSurfaceTap() {
    const now = Date.now();
    if (now - lastTapRef.current < 270) {
      // Double tap -> like burst
      setBurstKey(now);
      if (!liked) onLike();
      lastTapRef.current = 0;
      return;
    }
    lastTapRef.current = now;
    window.setTimeout(() => {
      if (lastTapRef.current === 0) return;
      setPlaying((prev) => {
        const next = !prev;
        if (videoRef.current) {
          if (next) videoRef.current.play().catch(() => {});
          else videoRef.current.pause();
        }
        return next;
      });
      setShowControlsHint(true);
      window.setTimeout(() => setShowControlsHint(false), 650);
    }, 220);
  }

  function cycleSpeed(e: React.MouseEvent) {
    e.stopPropagation();
    const order = [1, 1.25, 1.5, 2, 0.75];
    const next = order[(order.indexOf(speed) + 1) % order.length];
    setSpeed(next);
  }

  const railOnLeft = settings.actionRailPosition === 'esquerda';
  const showCounts = settings.showCounts;
  const isCompact = settings.feedLayout === 'compacto';
  const isCinema = settings.feedLayout === 'cinema';

  return (
    <article
      className={`relative w-full h-full overflow-hidden select-none bg-[#040812] ${
        isCompact ? 'rounded-[var(--radius-card)] border border-[var(--border-subtle)]' : ''
      }`}
    >
      {/* Media Layer */}
      <div
        onClick={handleSurfaceTap}
        className="absolute inset-0 cursor-pointer overflow-hidden"
      >
        {hasRealVideo ? (
          <video
            ref={videoRef}
            src={resolvedVideoSrc}
            poster={resolveMediaUrl(video.posterUrl)}
            playsInline
            muted={muted}
            loop={settings.loopVideo}
            preload="metadata"
            onTimeUpdate={(e) => {
              const el = e.currentTarget;
              if (el.duration > 0) setProgress((el.currentTime / el.duration) * 100);
            }}
            onError={() => setVideoFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : posterFailed ? (
          <div className="w-full h-full bg-gradient-to-br from-[#061833] via-[#0c2e63] to-[#081326] flex items-center justify-center">
            <Play className="w-12 h-12 text-[var(--accent-light)]/45" />
          </div>
        ) : (
          <img
            src={resolveMediaUrl(video.posterUrl)}
            alt={video.caption}
            referrerPolicy="no-referrer"
            onError={() => setPosterFailed(true)}
            className={`w-full h-full object-cover reel-motion ${
              !playing || !isActive ? 'reel-motion-paused' : ''
            }`}
          />
        )}

        {/* Measured readability scrims */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-black/35 pointer-events-none" />
      </div>

      {/* Center play/pause momentary indicator */}
      {(!playing || showControlsHint) && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-10">
          <div className="w-16 h-16 rounded-full bg-black/45 backdrop-blur-md flex items-center justify-center text-white transition-opacity">
            {playing ? <Play className="w-7 h-7 fill-white ml-0.5" /> : <Pause className="w-7 h-7 fill-white" />}
          </div>
        </div>
      )}

      {/* Double-tap heart burst */}
      {burstKey > 0 && (
        <div
          key={burstKey}
          className="pointer-events-none absolute inset-0 flex items-center justify-center z-20 animate-like-burst"
        >
          <Heart className="w-24 h-24 text-[var(--accent-light)] fill-[var(--accent-light)] drop-shadow-2xl" />
        </div>
      )}

      {/* Discreet top-right mini player controls */}
      <div className="absolute top-14 lg:top-4 right-3 z-20 flex items-center gap-1.5">
        <button
          type="button"
          onClick={cycleSpeed}
          aria-label="Velocidade de reprodução"
          className="h-8 px-2 text-white/90 text-[11px] font-semibold tabular-nums drop-shadow cursor-pointer hover:text-white"
        >
          {speed}x
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleMute();
          }}
          aria-label={muted ? 'Ativar som' : 'Silenciar'}
          className="w-8 h-8 text-white/90 flex items-center justify-center drop-shadow cursor-pointer hover:text-white"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
      </div>

      {/* Action Rail — authentic TikTok / Reels / Shorts stack */}
      <div
        className={`absolute ${railOnLeft ? 'left-2' : 'right-2'} ${
          isCinema ? 'bottom-16' : 'bottom-[68px] lg:bottom-6'
        } z-20 flex flex-col items-center gap-3`}
      >
        {/* Author Avatar + overlapping Follow badge */}
        <div className="relative mb-2">
          <button
            type="button"
            onClick={() => onOpenProfile(video.authorId)}
            aria-label={`Ver perfil de ${authorName}`}
            className="block rounded-full ring-2 ring-white cursor-pointer"
          >
            <Avatar src={authorPhoto} name={authorName} size="md" />
          </button>
          {!isOwnVideo && (
            <button
              type="button"
              onClick={onFollow}
              aria-label={following ? 'Deixar de seguir' : 'Seguir'}
              className={`absolute -bottom-2 left-1/2 -translate-x-1/2 w-[22px] h-[22px] rounded-full flex items-center justify-center text-white border border-black/40 cursor-pointer transition-colors ${
                following ? 'bg-slate-800' : 'bg-[var(--accent)] hover:bg-[var(--accent-hover)]'
              }`}
            >
              {following ? <Check className="w-3 h-3 stroke-[3]" /> : <Plus className="w-3.5 h-3.5 stroke-[3]" />}
            </button>
          )}
        </div>

        {/* Like */}
        <ActionBtn
          label="Curtir"
          active={liked}
          activeClass="text-[var(--accent-light)]"
          count={showCounts ? formatCompactCount(video.likesCount) : undefined}
          onClick={onLike}
          icon={<Heart className={`w-7 h-7 stroke-[2] ${liked ? 'fill-[var(--accent-light)] text-[var(--accent-light)]' : ''}`} />}
        />

        {/* Dislike */}
        <ActionBtn
          label="Não gostei"
          active={disliked}
          activeClass="text-slate-200"
          count={showCounts ? formatCompactCount(video.dislikesCount) : undefined}
          onClick={onDislike}
          icon={<ThumbsDown className={`w-6 h-6 stroke-[2] ${disliked ? 'fill-white text-white' : ''}`} />}
        />

        {/* Comments */}
        <ActionBtn
          label="Comentários"
          count={showCounts ? formatCompactCount(video.commentsCount) : undefined}
          onClick={onOpenComments}
          icon={<MessageCircle className="w-7 h-7 stroke-[2] fill-white/15" />}
        />

        {/* Favorites */}
        <ActionBtn
          label="Favoritar"
          active={favorited}
          activeClass="text-[var(--accent-light)]"
          count={showCounts ? formatCompactCount(video.favoritesCount) : undefined}
          onClick={onFavorite}
          icon={<Bookmark className={`w-7 h-7 stroke-[2] ${favorited ? 'fill-[var(--accent-light)] text-[var(--accent-light)]' : ''}`} />}
        />

        {/* Share */}
        <ActionBtn
          label="Compartilhar"
          count={showCounts ? formatCompactCount(video.sharesCount) : undefined}
          onClick={onShare}
          icon={<Share2 className="w-6 h-6 stroke-[2]" />}
        />

        {/* Report */}
        <ActionBtn
          label="Denunciar"
          onClick={onReport}
          icon={<Flag className="w-5 h-5 text-white/80" />}
        />

        {/* Spinning Audio Disc (TikTok / Reels signature) */}
        <div
          aria-hidden="true"
          className={`mt-1 w-10 h-10 rounded-full p-[6px] bg-gradient-to-tr from-[#050a14] via-[#10264a] to-[#081226] border border-white/25 ${
            playing && isActive && !settings.reducedMotion ? 'animate-[spin_5s_linear_infinite]' : ''
          }`}
        >
          <div className="w-full h-full rounded-full overflow-hidden">
            <img
              src={authorPhoto || resolveMediaUrl(video.posterUrl)}
              alt=""
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </div>

      {/* Bottom Info Metadata — Reels / Shorts style with inline Seguir */}
      <div
        className={`absolute ${railOnLeft ? 'left-16 right-3 text-right' : 'left-3.5 right-[68px]'} ${
          isCinema ? 'bottom-5' : 'bottom-[68px] lg:bottom-5'
        } z-20 text-white space-y-1.5 pointer-events-none`}
      >
        <div className={`flex items-center gap-2 ${railOnLeft ? 'justify-end' : ''}`}>
          <button
            type="button"
            onClick={() => onOpenProfile(video.authorId)}
            className="pointer-events-auto font-bold text-[14px] leading-tight drop-shadow hover:underline cursor-pointer"
          >
            @{authorHandle}
          </button>
          {!isOwnVideo && (
            <button
              type="button"
              onClick={onFollow}
              className={`pointer-events-auto h-6 px-2.5 text-[11px] font-semibold rounded-[4px] border transition-colors cursor-pointer ${
                following
                  ? 'border-white/40 bg-black/25 text-white/90'
                  : 'border-white/85 bg-transparent text-white hover:bg-white/15'
              }`}
            >
              {following ? 'Seguindo' : 'Seguir'}
            </button>
          )}
          {video.isPinned && (
            <span className="text-[11px] text-[var(--accent-light)] font-medium drop-shadow">Fixado</span>
          )}
        </div>

        <p className="text-[13.5px] leading-snug text-white/95 line-clamp-2 drop-shadow">
          {video.caption}
        </p>

        {video.hashtags.length > 0 && (
          <div className={`flex flex-wrap items-center gap-1.5 text-[13px] text-[var(--accent-light)] font-semibold drop-shadow ${railOnLeft ? 'justify-end' : ''}`}>
            {video.hashtags.slice(0, 4).map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => onSelectHashtag(tag)}
                className="pointer-events-auto hover:underline cursor-pointer"
              >
                #{tag}
              </button>
            ))}
          </div>
        )}

        <div className={`flex items-center gap-1.5 text-[12px] text-white/85 pt-0.5 drop-shadow ${railOnLeft ? 'justify-end' : ''}`}>
          <Music2 className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{video.soundName}</span>
        </div>
      </div>

      {/* Razor-thin scrub progress bar right above bottom nav */}
      <div
        aria-hidden="true"
        className="absolute bottom-[52px] lg:bottom-0 left-0 right-0 h-[2px] bg-white/20 z-30"
      >
        <div
          className="h-full bg-[var(--accent)] transition-[width] duration-150 linear"
          style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
        />
      </div>
    </article>
  );
}

function ActionBtn({
  label,
  icon,
  count,
  active,
  activeClass = '',
  onClick,
}: {
  label: string;
  icon: React.ReactNode;
  count?: string;
  active?: boolean;
  activeClass?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      aria-label={label}
      className="min-w-[44px] flex flex-col items-center justify-center gap-1 text-white transition-transform active:scale-90 cursor-pointer"
    >
      <span className={`drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)] ${active ? activeClass : 'text-white'}`}>
        {icon}
      </span>
      {count !== undefined && (
        <span className="text-[11px] font-semibold leading-none tabular-nums drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] text-white">
          {count}
        </span>
      )}
    </button>
  );
}
