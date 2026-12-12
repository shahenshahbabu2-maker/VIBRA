import {
  ArrowLeft,
  Film,
  Flame,
  Hash,
  Heart,
  MessageCircle,
  Search,
  Sparkles,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { searchVibraData } from '../../vibra/vibraApi';
import type {
  VibraCollection,
  VibraHashtag,
  VibraPost,
  VibraProfile,
} from '../../vibra/types';
import { Avatar } from './Avatar';
import { PostCard } from './PostCard';

interface ExploreViewProps {
  currentProfile: VibraProfile;
  collections: VibraCollection[];
  savedPostIds: Record<string, boolean>;
  onOpenProfile: (uid: string) => void;
  onOpenHashtag: (tag: string) => void;
  onCollectionsChanged: () => void;
}

const SUGGESTED_TAGS = ['vibra', 'travel', 'gaming', 'coding', 'photography'];

export function ExploreView({
  currentProfile,
  collections,
  savedPostIds,
  onOpenProfile,
  onOpenHashtag,
  onCollectionsChanged,
}: ExploreViewProps) {
  const [queryText, setQueryText] = useState('');
  const [users, setUsers] = useState<VibraProfile[]>([]);
  const [hashtags, setHashtags] = useState<VibraHashtag[]>([]);
  const [posts, setPosts] = useState<VibraPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedPost, setSelectedPost] = useState<VibraPost | null>(null);
  const [activeFilter, setActiveFilter] = useState<
    'all' | 'users' | 'hashtags' | 'reels'
  >('all');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(() => {
      searchVibraData(queryText)
        .then((res) => {
          if (cancelled) return;
          setUsers(res.users);
          setHashtags(res.hashtags);
          setPosts(res.posts);
        })
        .catch(() => null)
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [queryText]);

  const reelsOnly = posts.filter(
    (p) => p.mediaType === 'reel' || p.mediaType === 'video'
  );
  const shownPosts = activeFilter === 'reels' ? reelsOnly : posts;

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 space-y-6">
      {/* Search Bar */}
      <div className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white/90 dark:bg-[#0B0E18]/85 p-4 sm:p-5 space-y-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-cyan-500" />
          <input
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search VIBRA users, #hashtags, posts, or reels..."
            className="w-full rounded-2xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/45 pl-11 pr-4 py-3 text-sm text-slate-900 dark:text-white focus:border-cyan-400 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'all', label: 'Explore All' },
              { id: 'users', label: `Creators (${users.length})` },
              { id: 'hashtags', label: 'Hashtags' },
              { id: 'reels', label: `Reels (${reelsOnly.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveFilter(t.id)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                activeFilter === t.id
                  ? 'bg-gradient-to-r from-cyan-500 to-violet-600 text-white'
                  : 'border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Trending Hashtags */}
      {(activeFilter === 'all' || activeFilter === 'hashtags') && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <Flame className="h-4 w-4 text-cyan-400" />
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Trending Hashtags
            </h2>
          </div>

          <div className="flex flex-wrap gap-2.5">
            {(hashtags.length > 0
              ? hashtags
              : SUGGESTED_TAGS.map((tag) => ({ tag, postsCount: 0 }))
            ).map((h) => (
              <button
                key={h.tag}
                type="button"
                onClick={() => onOpenHashtag(h.tag)}
                className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0B0E18] px-4 py-2.5 text-xs font-semibold text-slate-800 dark:text-white hover:border-cyan-400 transition-colors cursor-pointer"
              >
                <Hash className="h-3.5 w-3.5 text-cyan-400" />
                <span>{h.tag}</span>
                {h.postsCount > 0 && (
                  <span className="font-mono text-[11px] text-slate-400">
                    {h.postsCount}
                  </span>
                )}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Creators / Users */}
      {(activeFilter === 'all' || activeFilter === 'users') && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-violet-400" />
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Popular Creators
            </h2>
          </div>

          {users.length === 0 && !loading ? (
            <p className="text-xs text-slate-500">No creators match that search.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {users.slice(0, activeFilter === 'users' ? 24 : 6).map((u) => (
                <button
                  key={u.uid}
                  type="button"
                  onClick={() => onOpenProfile(u.uid)}
                  className="flex items-center gap-3 rounded-2xl border border-slate-200 dark:border-white/10 bg-white/90 dark:bg-[#0B0E18]/85 p-3.5 text-left hover:border-cyan-400/50 transition-colors cursor-pointer"
                >
                  <Avatar
                    src={u.photoURL}
                    name={u.fullName}
                    size="md"
                    isOnline={u.isOnline}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {u.fullName}
                    </div>
                    <div className="text-xs font-mono text-cyan-500 truncate">
                      @{u.username}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {u.followersCount} followers · {u.postsCount} posts
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Recommended Posts / Reels Grid */}
      {(activeFilter === 'all' || activeFilter === 'reels') && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-cyan-400" />
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {activeFilter === 'reels' ? 'Trending Reels' : 'Discover Posts'}
            </h2>
          </div>

          {shownPosts.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 p-10 text-center text-xs text-slate-500">
              {loading ? 'Loading VIBRA discovery...' : 'No public posts found yet.'}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {shownPosts.map((p) => {
                const first = p.mediaItems[0];
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPost(p)}
                    className="group relative aspect-square rounded-2xl overflow-hidden border border-slate-200 dark:border-white/10 bg-black cursor-pointer text-left"
                  >
                    {first ? (
                      first.type === 'video' ? (
                        <video
                          src={first.url}
                          muted
                          playsInline
                          preload="metadata"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <img
                          src={first.url}
                          alt={p.caption.slice(0, 80)}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      )
                    ) : (
                      <div className="h-full w-full p-4 bg-gradient-to-br from-slate-900 to-violet-950 flex items-center justify-center text-xs text-slate-200 text-center">
                        {p.caption.slice(0, 90)}
                      </div>
                    )}

                    {(p.mediaType === 'reel' || p.mediaType === 'video') && (
                      <Film className="absolute top-2.5 right-2.5 h-4 w-4 text-white drop-shadow" />
                    )}

                    <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-4 text-xs font-bold text-white">
                      <span className="inline-flex items-center gap-1">
                        <Heart className="h-4 w-4 fill-white" />
                        {p.likesCount}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MessageCircle className="h-4 w-4 fill-white" />
                        {p.commentsCount}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Selected Post Lightbox */}
      {selectedPost && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl space-y-3 my-auto">
            <button
              type="button"
              onClick={() => setSelectedPost(null)}
              className="rounded-xl bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
            >
              Close Post
            </button>
            <PostCard
              post={selectedPost}
              currentProfile={currentProfile}
              collections={collections}
              savedPostIds={savedPostIds}
              onOpenProfile={(uid) => {
                setSelectedPost(null);
                onOpenProfile(uid);
              }}
              onOpenHashtag={(tag) => {
                setSelectedPost(null);
                onOpenHashtag(tag);
              }}
              onCollectionsChanged={onCollectionsChanged}
            />
          </div>
        </div>
      )}
    </div>
  );
}

interface HashtagViewProps {
  tag: string;
  posts: VibraPost[];
  currentProfile: VibraProfile;
  collections: VibraCollection[];
  savedPostIds: Record<string, boolean>;
  onBack: () => void;
  onOpenProfile: (uid: string) => void;
  onOpenHashtag: (tag: string) => void;
  onCollectionsChanged: () => void;
}

export function HashtagView({
  tag,
  posts,
  currentProfile,
  collections,
  savedPostIds,
  onBack,
  onOpenProfile,
  onOpenHashtag,
  onCollectionsChanged,
}: HashtagViewProps) {
  const [sortBy, setSortBy] = useState<'popular' | 'recent'>('popular');
  const cleanTag = tag.replace(/^#/, '').toLowerCase();

  const matching = posts
    .filter(
      (p) =>
        !p.isDraft &&
        (p.hashtags?.includes(cleanTag) ||
          p.caption.toLowerCase().includes(`#${cleanTag}`))
    )
    .sort((a, b) => {
      if (sortBy === 'popular') {
        return b.likesCount + b.commentsCount - (a.likesCount + a.commentsCount);
      }
      return 0;
    });

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6 space-y-6">
      <div className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white/90 dark:bg-[#0B0E18]/85 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-cyan-400 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </button>
          <div className="flex items-center gap-2.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-500/20 to-violet-600/20 border border-cyan-400/30 text-cyan-400">
              <Hash className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                #{cleanTag}
              </h1>
              <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                {matching.length} {matching.length === 1 ? 'post' : 'posts'}
              </p>
            </div>
          </div>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 dark:border-white/10 p-1 text-xs self-start">
          <button
            type="button"
            onClick={() => setSortBy('popular')}
            className={`rounded-lg px-3.5 py-1.5 font-semibold cursor-pointer ${
              sortBy === 'popular'
                ? 'bg-gradient-to-r from-cyan-500 to-violet-600 text-white'
                : 'text-slate-500'
            }`}
          >
            Popular
          </button>
          <button
            type="button"
            onClick={() => setSortBy('recent')}
            className={`rounded-lg px-3.5 py-1.5 font-semibold cursor-pointer ${
              sortBy === 'recent'
                ? 'bg-gradient-to-r from-cyan-500 to-violet-600 text-white'
                : 'text-slate-500'
            }`}
          >
            Recent
          </button>
        </div>
      </div>

      {matching.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 dark:border-white/10 p-10 text-center text-sm text-slate-500">
          No posts tagged #{cleanTag} yet. Be the first to post with #{cleanTag}!
        </div>
      ) : (
        <div className="space-y-6">
          {matching.map((p) => (
            <PostCard
              key={p.id}
              post={p}
              currentProfile={currentProfile}
              collections={collections}
              savedPostIds={savedPostIds}
              onOpenProfile={onOpenProfile}
              onOpenHashtag={onOpenHashtag}
              onCollectionsChanged={onCollectionsChanged}
            />
          ))}
        </div>
      )}
    </div>
  );
}
