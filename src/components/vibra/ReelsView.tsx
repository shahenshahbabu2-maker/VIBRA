import {
  Bookmark,
  Film,
  Heart,
  MessageCircle,
  Music,
  Play,
  PlusSquare,
  Share2,
  UserCheck,
  UserPlus,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useState } from 'react';
import {
  addPostComment,
  followOrRequestUser,
  getProfileByUid,
  savePostToCollection,
  createCollection,
  togglePostLike,
  unsavePost,
} from '../../vibra/vibraApi';
import type {
  VibraCollection,
  VibraPost,
  VibraProfile,
} from '../../vibra/types';
import { Avatar } from './Avatar';
import { ShareModal } from './ShareModal';

interface ReelsViewProps {
  reels: VibraPost[];
  currentProfile: VibraProfile;
  followingIds: Record<string, boolean>;
  savedPostIds: Record<string, boolean>;
  collections: VibraCollection[];
  onOpenProfile: (uid: string) => void;
  onOpenHashtag: (tag: string) => void;
  onCreateReel: () => void;
  onFollowStateChanged: () => void;
  onCollectionsChanged: () => void;
}

export function ReelsView({
  reels,
  currentProfile,
  followingIds,
  savedPostIds,
  collections,
  onOpenProfile,
  onOpenHashtag,
  onCreateReel,
  onFollowStateChanged,
  onCollectionsChanged,
}: ReelsViewProps) {
  const [muted, setMuted] = useState(true);
  const [likedMap, setLikedMap] = useState<Record<string, boolean>>({});
  const [sharePost, setSharePost] = useState<VibraPost | null>(null);
  const [commentDrawerReel, setCommentDrawerReel] = useState<VibraPost | null>(
    null
  );
  const [commentInput, setCommentInput] = useState('');

  if (reels.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center space-y-5">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-white/10 bg-white dark:bg-[#0B0E18] text-cyan-400">
          <Film className="h-8 w-8" />
        </div>
        <div className="space-y-2">
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            VIBRA Reels
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            No vertical Reels yet. Upload your first video Reel from Create Post
            to share it with the VIBRA community!
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateReel}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 px-5 py-3 text-sm font-semibold text-white cursor-pointer"
        >
          <PlusSquare className="h-4 w-4" />
          Create Reel
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl px-2 sm:px-4 py-4 space-y-4">
      <div className="flex items-center justify-between px-2">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Reels
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Vertical 9:16 Shorts &amp; Video Feed
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateReel}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
        >
          <PlusSquare className="h-3.5 w-3.5" />
          Create Reel
        </button>
      </div>

      {/* Snap Vertical Feed */}
      <div className="h-[78vh] overflow-y-auto snap-y snap-mandatory space-y-6 pr-1">
        {reels.map((reel) => {
          const videoItem = reel.mediaItems.find((m) => m.type === 'video');
          const mediaUrl = videoItem?.url || reel.mediaItems[0]?.url;
          const isLiked = Boolean(likedMap[reel.id]);
          const isSaved = Boolean(savedPostIds[reel.id]);
          const isFollowing = Boolean(followingIds[reel.authorId]);
          const isSelf = reel.authorId === currentProfile.uid;

          return (
            <div
              key={reel.id}
              className="snap-start relative mx-auto h-[76vh] max-w-[410px] rounded-3xl overflow-hidden border border-white/15 bg-black shadow-2xl flex items-center justify-center"
            >
              {mediaUrl ? (
                <video
                  src={mediaUrl}
                  autoPlay
                  loop
                  muted={muted}
                  playsInline
                  controls
                  className="h-full w-full object-contain bg-black"
                />
              ) : (
                <div className="text-slate-400 flex flex-col items-center gap-2">
                  <Play className="h-8 w-8" />
                  <span className="text-xs">No video source</span>
                </div>
              )}

              {/* Bottom Info Scrim */}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />

              {/* Top Mute Toggle */}
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? 'Unmute reel' : 'Mute reel'}
                className="absolute top-4 right-4 z-20 rounded-full bg-black/55 p-2.5 text-white backdrop-blur-md cursor-pointer"
              >
                {muted ? (
                  <VolumeX className="h-4 w-4" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </button>

              {/* Bottom Left Creator + Caption */}
              <div className="absolute left-4 right-16 bottom-5 z-20 space-y-2 text-white">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onOpenProfile(reel.authorId)}
                    className="flex items-center gap-2 cursor-pointer"
                  >
                    <Avatar
                      src={reel.authorPhoto}
                      name={reel.authorUsername}
                      size="sm"
                    />
                    <span className="text-xs font-bold">
                      @{reel.authorUsername}
                    </span>
                  </button>

                  {!isSelf && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (isFollowing) return;
                        const target = await getProfileByUid(reel.authorId);
                        if (target) {
                          await followOrRequestUser(currentProfile, target);
                          onFollowStateChanged();
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/30 bg-white/10 px-2.5 py-1 text-[11px] font-semibold backdrop-blur-md cursor-pointer"
                    >
                      {isFollowing ? (
                        <>
                          <UserCheck className="h-3 w-3 text-cyan-300" />
                          Following
                        </>
                      ) : (
                        <>
                          <UserPlus className="h-3 w-3" />
                          Follow
                        </>
                      )}
                    </button>
                  )}
                </div>

                {reel.caption && (
                  <p className="text-xs text-slate-100 line-clamp-3 leading-relaxed">
                    {reel.caption}
                  </p>
                )}

                {reel.hashtags?.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {reel.hashtags.slice(0, 4).map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => onOpenHashtag(tag)}
                        className="text-[11px] font-semibold text-cyan-300 hover:underline cursor-pointer"
                      >
                        #{tag}
                      </button>
                    ))}
                  </div>
                )}

                {reel.audioTitle && (
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-300">
                    <Music className="h-3 w-3 text-cyan-400" />
                    <span className="truncate">{reel.audioTitle}</span>
                  </div>
                )}
              </div>

              {/* Right Action Column */}
              <div className="absolute right-3 bottom-6 z-20 flex flex-col items-center gap-4 text-white">
                <button
                  type="button"
                  onClick={async () => {
                    const next = await togglePostLike(
                      reel,
                      currentProfile,
                      isLiked
                    );
                    setLikedMap((prev) => ({ ...prev, [reel.id]: next }));
                  }}
                  className="flex flex-col items-center gap-1 cursor-pointer"
                >
                  <span className="rounded-full bg-black/50 p-2.5 backdrop-blur-md">
                    <Heart
                      className={`h-5 w-5 ${
                        isLiked ? 'text-rose-500 fill-rose-500' : ''
                      }`}
                    />
                  </span>
                  <span className="text-[11px] font-mono">
                    {reel.likesCount + (isLiked ? 1 : 0)}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setCommentDrawerReel(reel)}
                  className="flex flex-col items-center gap-1 cursor-pointer"
                >
                  <span className="rounded-full bg-black/50 p-2.5 backdrop-blur-md">
                    <MessageCircle className="h-5 w-5" />
                  </span>
                  <span className="text-[11px] font-mono">
                    {reel.commentsCount}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setSharePost(reel)}
                  className="flex flex-col items-center gap-1 cursor-pointer"
                >
                  <span className="rounded-full bg-black/50 p-2.5 backdrop-blur-md">
                    <Share2 className="h-5 w-5" />
                  </span>
                  <span className="text-[11px] font-mono">
                    {reel.sharesCount}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    if (isSaved) {
                      await unsavePost(currentProfile.uid, reel);
                    } else {
                      const colId =
                        collections[0]?.id ||
                        (
                          await createCollection(
                            currentProfile.uid,
                            'Saved Reels',
                            mediaUrl || ''
                          )
                        ).id;
                      await savePostToCollection(
                        currentProfile.uid,
                        reel,
                        colId
                      );
                    }
                    onCollectionsChanged();
                  }}
                  className="flex flex-col items-center gap-1 cursor-pointer"
                >
                  <span className="rounded-full bg-black/50 p-2.5 backdrop-blur-md">
                    <Bookmark
                      className={`h-5 w-5 ${
                        isSaved ? 'text-cyan-400 fill-cyan-400' : ''
                      }`}
                    />
                  </span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Quick Reel Comment Dialog */}
      {commentDrawerReel && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-white dark:bg-[#0B0E18] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Comment on @{commentDrawerReel.authorUsername}&apos;s Reel
              </h3>
              <button
                type="button"
                onClick={() => setCommentDrawerReel(null)}
                className="text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={commentInput}
                onChange={(e) => setCommentInput(e.target.value)}
                placeholder="Write a comment..."
                className="flex-1 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/45 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!commentInput.trim()) return;
                  await addPostComment(
                    commentDrawerReel,
                    currentProfile,
                    commentInput
                  );
                  setCommentInput('');
                  setCommentDrawerReel(null);
                }}
                className="rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Post
              </button>
            </div>
          </div>
        </div>
      )}

      {sharePost && (
        <ShareModal
          post={sharePost}
          currentProfile={currentProfile}
          onClose={() => setSharePost(null)}
        />
      )}
    </div>
  );
}
