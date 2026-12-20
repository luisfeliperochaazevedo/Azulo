import { useMemo, useState } from 'react';
import { Hash, Play, Search, Users, X } from 'lucide-react';
import { Avatar } from './Avatar';
import { formatCompactCount, resolveMediaUrl } from '../lib/utils';
import type { Profile, VideoPost } from '../types/app';

interface ExploreViewProps {
  videos: VideoPost[];
  profiles: Profile[];
  profilesById: Map<string, Profile>;
  featuredHashtags: string[];
  initialQuery?: string;
  onOpenVideo: (videoId: string) => void;
  onOpenProfile: (uid: string) => void;
}

type SearchTab = 'videos' | 'perfis' | 'hashtags';

export function ExploreView({
  videos,
  profiles,
  profilesById,
  featuredHashtags,
  initialQuery = '',
  onOpenVideo,
  onOpenProfile,
}: ExploreViewProps) {
  const [query, setQuery] = useState(initialQuery);
  const [tab, setTab] = useState<SearchTab>('videos');

  const normalized = query.trim().toLowerCase().replace(/^#/, '').replace(/^@/, '');

  const filteredVideos = useMemo(() => {
    if (!normalized) return videos;
    return videos.filter((v) => {
      const liveAuthor = profilesById.get(v.authorId);
      const handle = (liveAuthor?.handle || v.authorHandle).toLowerCase();
      const name = (liveAuthor?.displayName || v.authorName).toLowerCase();
      return (
        v.caption.toLowerCase().includes(normalized) ||
        handle.includes(normalized) ||
        name.includes(normalized) ||
        v.hashtags.some((t) => t.toLowerCase().includes(normalized))
      );
    });
  }, [videos, profilesById, normalized]);

  const filteredProfiles = useMemo(() => {
    if (!normalized) return profiles;
    return profiles.filter(
      (p) =>
        p.displayName.toLowerCase().includes(normalized) ||
        p.handle.toLowerCase().includes(normalized) ||
        p.bio.toLowerCase().includes(normalized)
    );
  }, [profiles, normalized]);

  const hashtagStats = useMemo(() => {
    const counts = new Map<string, number>();
    featuredHashtags.forEach((t) => counts.set(t.toLowerCase(), 0));
    videos.forEach((v) => {
      v.hashtags.forEach((tag) => {
        const key = tag.toLowerCase();
        counts.set(key, (counts.get(key) || 0) + 1);
      });
    });
    return Array.from(counts.entries())
      .filter(([tag]) => !normalized || tag.includes(normalized))
      .sort((a, b) => b[1] - a[1]);
  }, [videos, featuredHashtags, normalized]);

  return (
    <div className="max-w-5xl mx-auto pt-4 pb-20 lg:pb-10 lg:px-6 space-y-4">
      <header className="px-4 lg:px-0 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar vídeos, perfis ou #hashtags..."
            className="w-full h-11 pl-10 pr-10 text-sm bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)] rounded-none focus:outline-none focus:border-[var(--accent)]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Limpar busca"
              className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Clean underline tabs */}
        <div className="grid grid-cols-3 border-b border-[var(--border-subtle)] sm:flex sm:gap-6">
          {(
            [
              { id: 'videos', label: 'Vídeos' },
              { id: 'perfis', label: 'Perfis' },
              { id: 'hashtags', label: 'Hashtags' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`h-10 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === item.id
                  ? 'border-[var(--accent)] text-[var(--text-primary)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      {/* Trending quick strip when browsing */}
      {tab === 'videos' && !normalized && hashtagStats.length > 0 && (
        <div className="px-4 lg:px-0 flex items-center gap-4 overflow-x-auto no-scrollbar text-sm">
          {hashtagStats.slice(0, 8).map(([tag]) => (
            <button
              key={tag}
              type="button"
              onClick={() => setQuery(`#${tag}`)}
              className="whitespace-nowrap shrink-0 text-[var(--text-secondary)] hover:text-[var(--accent)] font-medium transition-colors cursor-pointer"
            >
              #{tag}
            </button>
          ))}
        </div>
      )}

      {/* Results — tight 3-column TikTok/Reels grid */}
      {tab === 'videos' && (
        <>
          {filteredVideos.length === 0 ? (
            <div className="text-center py-14 text-sm text-[var(--text-muted)]">
              Nenhum vídeo encontrado para essa busca.
            </div>
          ) : (
            <div className="grid grid-cols-3 lg:grid-cols-4 gap-[2px]">
              {filteredVideos.map((video) => (
                <button
                  key={video.id}
                  type="button"
                  onClick={() => onOpenVideo(video.id)}
                  className="group relative aspect-[3/4] overflow-hidden bg-[var(--bg-surface)] text-left cursor-pointer rounded-none"
                >
                  <img
                    src={resolveMediaUrl(video.posterUrl)}
                    alt={video.caption}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                  <div className="absolute bottom-1.5 left-2 right-2 text-white">
                    <p className="text-[11px] font-semibold flex items-center gap-1 tabular-nums drop-shadow truncate">
                      <Play className="w-3 h-3 fill-white shrink-0" />
                      {formatCompactCount(video.viewsCount)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'perfis' && (
        <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
          {filteredProfiles.length === 0 ? (
            <div className="text-center py-14 text-sm text-[var(--text-muted)]">
              <Users className="w-7 h-7 mx-auto mb-2 opacity-50" />
              Nenhum perfil encontrado.
            </div>
          ) : (
            filteredProfiles.map((p) => (
              <button
                key={p.uid}
                type="button"
                onClick={() => onOpenProfile(p.uid)}
                className="w-full flex items-center gap-3.5 py-4 px-1 text-left hover:bg-[var(--bg-surface)]/60 transition-colors cursor-pointer"
              >
                <Avatar src={p.photoUrl} name={p.displayName} size="md" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold truncate">{p.displayName}</p>
                  <p className="text-xs text-[var(--text-muted)] truncate">
                    @{p.handle} · <span className="tabular-nums">{formatCompactCount(p.followersCount)}</span> seguidores
                  </p>
                  {p.bio && (
                    <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">{p.bio}</p>
                  )}
                </div>
              </button>
            ))
          )}
        </div>
      )}

      {tab === 'hashtags' && (
        <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
          {hashtagStats.length === 0 ? (
            <div className="text-center py-14 text-sm text-[var(--text-muted)]">
              Nenhuma hashtag encontrada.
            </div>
          ) : (
            hashtagStats.map(([tag, count]) => (
              <button
                key={tag}
                type="button"
                onClick={() => {
                  setQuery(`#${tag}`);
                  setTab('videos');
                }}
                className="w-full flex items-center justify-between gap-3 py-4 px-1 hover:bg-[var(--bg-surface)]/60 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5 text-sm font-semibold">
                  <Hash className="w-4 h-4 text-[var(--accent)]" />
                  {tag}
                </span>
                <span className="text-xs text-[var(--text-muted)] tabular-nums">
                  {count} {count === 1 ? 'vídeo' : 'vídeos'}
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
