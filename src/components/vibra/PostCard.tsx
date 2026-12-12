import {
  Ban,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Flag,
  Heart,
  Loader2,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  Music,
  Send,
  Share2,
  Trash2,
  UserX,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Fragment, useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import { db } from '../../firebase';
import {
  addCommentReply,
  addPostComment,
  blockOrMuteUser,
  createCollection,
  deletePostComment,
  deleteVibraPost,
  formatVibraTime,
  savePostToCollection,
  toggleCommentLike,
  togglePostLike,
  unsavePost,
} from '../../vibra/vibraApi';
import type {
  VibraCollection,
  VibraComment,
  VibraPost,
  VibraProfile,
  VibraReply,
} from '../../vibra/types';
import { Avatar } from './Avatar';
import { SafetyReportModal } from './SafetyReportModal';
import { ShareModal } from './ShareModal';

interface PostCardProps {
  post: VibraPost;
  currentProfile: VibraProfile;
  collections: VibraCollection[];
  savedPostIds: Record<string, boolean>;
  onOpenProfile: (uid: string) => void;
  onOpenHashtag: (tag: string) => void;
  onCollectionsChanged: () => void;
}

export function PostCard({
  post,
  currentProfile,
  collections,
  savedPostIds,
  onOpenProfile,
  onOpenHashtag,
  onCollectionsChanged,
}: PostCardProps) {
  const [slideIdx, setSlideIdx] = useState(0);
  const [liked, setLiked] = useState(false);
  const [likePop, setLikePop] = useState(false);
  const [muted, setMuted] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comments, setComments] = useState<VibraComment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [replyingTo, setReplyingTo] = useState<VibraComment | null>(null);
  const [repliesByComment, setRepliesByComment] = useState<
    Record<string, VibraReply[]>
  >({});
  const [likedComments, setLikedComments] = useState<Record<string, boolean>>({});
  const [savePickerOpen, setSavePickerOpen] = useState(false);
  const [newColName, setNewColName] = useState('');
  const [shareOpen, setShareOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<{
    targetType: 'post' | 'comment' | 'user';
    targetId: string;
    targetLabel: string;
  } | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  const isSaved = Boolean(savedPostIds[post.id]);
  const isOwner = post.authorId === currentProfile.uid;
  const mediaList = post.mediaItems || [];
  const currentMedia = mediaList[slideIdx] || mediaList[0];

  useEffect(() => {
    getDoc(doc(db, 'posts', post.id, 'likes', currentProfile.uid))
      .then((snap) => setLiked(snap.exists()))
      .catch(() => null);
  }, [post.id, currentProfile.uid]);

  useEffect(() => {
    if (!commentsOpen) return;
    const q = query(
      collection(db, 'posts', post.id, 'comments'),
      orderBy('createdAt', 'asc'),
      limit(40)
    );
    const unsub = onSnapshot(q, (snap) => {
      const list = snap.docs.map((d) => d.data() as VibraComment);
      setComments(list);
      for (const c of list) {
        getDoc(doc(db, 'posts', post.id, 'comments', c.id, 'likes', currentProfile.uid))
          .then((ls) => {
            if (ls.exists()) {
              setLikedComments((prev) => ({ ...prev, [c.id]: true }));
            }
          })
          .catch(() => null);
      }
    });
    return () => unsub();
  }, [commentsOpen, post.id, currentProfile.uid]);

  const loadRepliesFor = (commentId: string) => {
    const q = query(
      collection(db, 'posts', post.id, 'comments', commentId, 'replies'),
      orderBy('createdAt', 'asc'),
      limit(20)
    );
    onSnapshot(q, (snap) => {
      setRepliesByComment((prev) => ({
        ...prev,
        [commentId]: snap.docs.map((d) => d.data() as VibraReply),
      }));
    });
  };

  const handleToggleLike = async () => {
    if (busyAction) return;
    setBusyAction(true);
    try {
      const next = await togglePostLike(post, currentProfile, liked);
      setLiked(next);
      if (next) {
        setLikePop(true);
        setTimeout(() => setLikePop(false), 500);
      }
    } finally {
      setBusyAction(false);
    }
  };

  const handleAddComment = async () => {
    if (!commentText.trim() || submittingComment) return;
    setSubmittingComment(true);
    try {
      if (replyingTo) {
        await addCommentReply(post.id, replyingTo, currentProfile, commentText);
        loadRepliesFor(replyingTo.id);
        setReplyingTo(null);
      } else {
        await addPostComment(post, currentProfile, commentText);
      }
      setCommentText('');
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleToggleSaveDefault = async () => {
    if (isSaved) {
      await unsavePost(currentProfile.uid, post);
      onCollectionsChanged();
      return;
    }
    if (collections.length > 0) {
      setSavePickerOpen(true);
    } else {
      const col = await createCollection(
        currentProfile.uid,
        'All Saved',
        currentMedia?.url || ''
      );
      await savePostToCollection(currentProfile.uid, post, col.id);
      onCollectionsChanged();
    }
  };

  const handleSaveToCollection = async (colId: string) => {
    await savePostToCollection(currentProfile.uid, post, colId);
    setSavePickerOpen(false);
    onCollectionsChanged();
  };

  const handleCreateAndSave = async () => {
    if (!newColName.trim()) return;
    const col = await createCollection(
      currentProfile.uid,
      newColName.trim(),
      currentMedia?.url || ''
    );
    await savePostToCollection(currentProfile.uid, post, col.id);
    setNewColName('');
    setSavePickerOpen(false);
    onCollectionsChanged();
  };

  const renderRichCaption = (text: string) => {
    const parts = text.split(/(#[a-zA-Z0-9_]+|@[a-zA-Z0-9._]+)/g);
    return parts.map((part, idx) => {
      if (part.startsWith('#') && part.length > 1) {
        const tag = part.slice(1).toLowerCase();
        return (
          <button
            key={idx}
            type="button"
            onClick={() => onOpenHashtag(tag)}
            className="text-cyan-600 dark:text-cyan-400 font-semibold hover:underline cursor-pointer"
          >
            {part}
          </button>
        );
      }
      if (part.startsWith('@') && part.length > 1) {
        return (
          <span
            key={idx}
            className="text-violet-600 dark:text-violet-400 font-semibold"
          >
            {part}
          </span>
        );
      }
      return <Fragment key={idx}>{part}</Fragment>;
    });
  };

  return (
    <article className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white/90 dark:bg-[#0B0E18]/85 backdrop-blur-xl shadow-lg shadow-slate-200/40 dark:shadow-black/40 overflow-hidden transition-colors">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 px-4 py-3.5">
        <button
          type="button"
          onClick={() => onOpenProfile(post.authorId)}
          className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
        >
          <Avatar
            src={post.authorPhoto}
            name={post.authorName || post.authorUsername}
            size="sm"
            ring="unviewed"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                {post.authorUsername}
              </span>
              <span className="text-[11px] text-slate-400">·</span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {formatVibraTime(post.createdAt)}
              </span>
            </div>
            {post.location && (
              <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                <MapPin className="h-3 w-3 text-cyan-500 shrink-0" />
                <span className="truncate">{post.location}</span>
              </div>
            )}
          </div>
        </button>

        {/* More Menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-label="Post options"
            className="rounded-xl p-2 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
          >
            <MoreHorizontal className="h-5 w-5" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 mt-1 w-48 z-30 rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#111524] p-1.5 shadow-2xl text-xs">
              {isOwner ? (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    void deleteVibraPost(post);
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-rose-500 hover:bg-rose-500/10 font-semibold cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Post
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setReportTarget({
                        targetType: 'post',
                        targetId: post.id,
                        targetLabel: `Post by @${post.authorUsername}`,
                      });
                    }}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-rose-500 hover:bg-rose-500/10 font-semibold cursor-pointer"
                  >
                    <Flag className="h-3.5 w-3.5" />
                    Report Post
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      void blockOrMuteUser(
                        currentProfile.uid,
                        {
                          ...currentProfile,
                          uid: post.authorId,
                          username: post.authorUsername,
                        },
                        'mute'
                      );
                    }}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <UserX className="h-3.5 w-3.5" />
                    Mute @{post.authorUsername}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      void blockOrMuteUser(
                        currentProfile.uid,
                        {
                          ...currentProfile,
                          uid: post.authorId,
                          username: post.authorUsername,
                        },
                        'block'
                      );
                    }}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    Block @{post.authorUsername}
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Media Stage */}
      {mediaList.length > 0 && currentMedia && (
        <div
          className="relative bg-black flex items-center justify-center overflow-hidden"
          onDoubleClick={() => {
            if (!liked) void handleToggleLike();
          }}
        >
          {currentMedia.type === 'video' ? (
            <div className="relative w-full max-h-[540px] flex items-center justify-center bg-black">
              <video
                src={currentMedia.url}
                controls
                playsInline
                muted={muted}
                loop
                preload="metadata"
                className="w-full max-h-[540px] object-contain"
              />
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? 'Unmute video' : 'Mute video'}
                className="absolute top-3 right-3 rounded-full bg-black/60 p-2 text-white backdrop-blur-md cursor-pointer"
              >
                {muted ? (
                  <VolumeX className="h-4 w-4" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </button>
            </div>
          ) : (
            <img
              src={currentMedia.url}
              alt={currentMedia.alt || post.altText || post.caption.slice(0, 120)}
              className="w-full max-h-[540px] object-cover"
            />
          )}

          {/* Double-tap heart pop */}
          {likePop && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center animate-vibra-pop">
              <Heart className="h-20 w-20 text-rose-500 fill-rose-500 drop-shadow-2xl" />
            </div>
          )}

          {/* Multi-image carousel controls */}
          {mediaList.length > 1 && (
            <>
              <div className="absolute top-3 left-3 rounded-full bg-black/65 px-2.5 py-0.5 text-[11px] font-mono text-white">
                {slideIdx + 1}/{mediaList.length}
              </div>
              {slideIdx > 0 && (
                <button
                  type="button"
                  aria-label="Previous slide"
                  onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-1.5 text-white hover:bg-black/80 cursor-pointer"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
              )}
              {slideIdx < mediaList.length - 1 && (
                <button
                  type="button"
                  aria-label="Next slide"
                  onClick={() =>
                    setSlideIdx((i) => Math.min(mediaList.length - 1, i + 1))
                  }
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-1.5 text-white hover:bg-black/80 cursor-pointer"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              )}
              <div className="absolute bottom-3 inset-x-0 flex justify-center gap-1.5">
                {mediaList.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-label={`Slide ${i + 1}`}
                    onClick={() => setSlideIdx(i)}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      i === slideIdx ? 'w-5 bg-cyan-400' : 'w-1.5 bg-white/50'
                    }`}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* Action Bar */}
      <div className="px-4 pt-3 pb-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={handleToggleLike}
              aria-label={liked ? 'Unlike post' : 'Like post'}
              className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200 hover:text-rose-500 transition-colors cursor-pointer"
            >
              <Heart
                className={`h-6 w-6 transition-transform ${
                  liked
                    ? 'text-rose-500 fill-rose-500 scale-110'
                    : ''
                }`}
              />
              <span className="text-xs font-mono tabular-nums font-semibold">
                {post.likesCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setCommentsOpen((o) => !o)}
              aria-label="Comments"
              className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200 hover:text-cyan-400 transition-colors cursor-pointer"
            >
              <MessageCircle className="h-6 w-6" />
              <span className="text-xs font-mono tabular-nums font-semibold">
                {post.commentsCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShareOpen(true)}
              aria-label="Share post"
              className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200 hover:text-violet-400 transition-colors cursor-pointer"
            >
              <Share2 className="h-5 w-5" />
              <span className="text-xs font-mono tabular-nums font-semibold">
                {post.sharesCount}
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleToggleSaveDefault}
            aria-label={isSaved ? 'Unsave post' : 'Save post'}
            className="text-slate-700 dark:text-slate-200 hover:text-cyan-400 transition-colors cursor-pointer"
          >
            <Bookmark
              className={`h-6 w-6 ${
                isSaved ? 'text-cyan-400 fill-cyan-400' : ''
              }`}
            />
          </button>
        </div>

        {/* Audio track & tagged users */}
        {(post.audioTitle || post.taggedUsers?.length > 0) && (
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
            {post.audioTitle && (
              <span className="inline-flex items-center gap-1 text-cyan-600 dark:text-cyan-300">
                <Music className="h-3 w-3" />
                {post.audioTitle}
              </span>
            )}
            {post.taggedUsers?.length > 0 && (
              <span>Tagged: {post.taggedUsers.map((u) => `@${u}`).join(', ')}</span>
            )}
          </div>
        )}

        {/* Caption */}
        {post.caption && (
          <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-wrap">
            <button
              type="button"
              onClick={() => onOpenProfile(post.authorId)}
              className="font-semibold text-slate-900 dark:text-white mr-1.5 hover:underline cursor-pointer"
            >
              {post.authorUsername}
            </button>
            {renderRichCaption(post.caption)}
          </p>
        )}

        {/* View Comments Trigger */}
        <button
          type="button"
          onClick={() => setCommentsOpen((o) => !o)}
          className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
        >
          {commentsOpen
            ? 'Hide comments'
            : post.commentsCount > 0
            ? `View all ${post.commentsCount} comments`
            : 'Add a comment...'}
        </button>

        {/* Comments Drawer */}
        {commentsOpen && (
          <div className="mt-2 pt-3 border-t border-slate-200 dark:border-white/10 space-y-3">
            <div className="max-h-60 overflow-y-auto space-y-2.5 pr-1">
              {comments.length === 0 ? (
                <p className="text-xs text-slate-500">No comments yet. Start the vibe.</p>
              ) : (
                comments.map((c) => {
                  const replies = repliesByComment[c.id] || [];
                  const cLiked = Boolean(likedComments[c.id]);
                  return (
                    <div key={c.id} className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2 text-xs">
                        <div className="flex items-start gap-2 min-w-0">
                          <Avatar
                            src={c.authorPhoto}
                            name={c.authorUsername}
                            size="xs"
                          />
                          <div className="min-w-0">
                            <p className="text-slate-800 dark:text-slate-100 leading-snug">
                              <span className="font-semibold mr-1.5">
                                {c.authorUsername}
                              </span>
                              {c.text}
                            </p>
                            <div className="flex items-center gap-3 mt-1 text-[11px] text-slate-400">
                              <span>{formatVibraTime(c.createdAt)}</span>
                              <button
                                type="button"
                                onClick={() => {
                                  setReplyingTo(c);
                                  loadRepliesFor(c.id);
                                }}
                                className="hover:text-cyan-400 font-medium cursor-pointer"
                              >
                                Reply
                              </button>
                              <button
                                type="button"
                                onClick={() => loadRepliesFor(c.id)}
                                className="hover:text-cyan-400 cursor-pointer"
                              >
                                Show replies
                              </button>
                              {(c.authorId === currentProfile.uid || isOwner) && (
                                <button
                                  type="button"
                                  onClick={() => void deletePostComment(post, c.id)}
                                  className="text-rose-400 hover:underline cursor-pointer"
                                >
                                  Delete
                                </button>
                              )}
                              {c.authorId !== currentProfile.uid && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setReportTarget({
                                      targetType: 'comment',
                                      targetId: c.id,
                                      targetLabel: `Comment by @${c.authorUsername}`,
                                    })
                                  }
                                  className="hover:text-rose-400 cursor-pointer"
                                >
                                  Report
                                </button>
                              )}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={async () => {
                            const next = await toggleCommentLike(
                              post.id,
                              c,
                              currentProfile.uid,
                              cLiked
                            );
                            setLikedComments((prev) => ({ ...prev, [c.id]: next }));
                          }}
                          className="inline-flex items-center gap-1 text-slate-400 hover:text-rose-500 cursor-pointer shrink-0"
                        >
                          <Heart
                            className={`h-3.5 w-3.5 ${
                              cLiked ? 'text-rose-500 fill-rose-500' : ''
                            }`}
                          />
                          <span className="font-mono text-[10px]">
                            {c.likesCount}
                          </span>
                        </button>
                      </div>

                      {replies.length > 0 && (
                        <div className="ml-8 pl-3 border-l border-slate-200 dark:border-white/10 space-y-1.5">
                          {replies.map((r) => (
                            <div
                              key={r.id}
                              className="flex items-start gap-2 text-[11px]"
                            >
                              <Avatar
                                src={r.authorPhoto}
                                name={r.authorUsername}
                                size="xs"
                              />
                              <div>
                                <span className="font-semibold text-slate-900 dark:text-white mr-1">
                                  {r.authorUsername}
                                </span>
                                <span className="text-slate-700 dark:text-slate-200">
                                  {r.text}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Reply / Comment Input */}
            {replyingTo && (
              <div className="flex items-center justify-between rounded-lg bg-cyan-500/10 px-2.5 py-1 text-[11px] text-cyan-500">
                <span>Replying to @{replyingTo.authorUsername}</span>
                <button
                  type="button"
                  onClick={() => setReplyingTo(null)}
                  className="cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleAddComment();
                }}
                placeholder={
                  replyingTo
                    ? `Reply to @${replyingTo.authorUsername}...`
                    : 'Write a comment...'
                }
                className="flex-1 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white focus:border-cyan-400 focus:outline-none"
              />
              <button
                type="button"
                disabled={submittingComment || !commentText.trim()}
                onClick={handleAddComment}
                className="inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
              >
                {submittingComment ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Save Collection Picker Modal */}
      {savePickerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-white dark:bg-[#0B0E18] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Save to Collection
              </h4>
              <button
                type="button"
                onClick={() => setSavePickerOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {collections.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => void handleSaveToCollection(c.id)}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-200 dark:border-white/10 px-3.5 py-2.5 text-xs font-semibold text-slate-800 dark:text-white hover:border-cyan-400 cursor-pointer"
                >
                  <span>{c.name}</span>
                  <Bookmark className="h-3.5 w-3.5 text-cyan-400" />
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-slate-200 dark:border-white/10">
              <input
                type="text"
                value={newColName}
                onChange={(e) => setNewColName(e.target.value)}
                placeholder="New collection name..."
                className="flex-1 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={() => void handleCreateAndSave()}
                className="rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Create
              </button>
            </div>
          </div>
        </div>
      )}

      {shareOpen && (
        <ShareModal
          post={post}
          currentProfile={currentProfile}
          onClose={() => setShareOpen(false)}
        />
      )}

      {reportTarget && (
        <SafetyReportModal
          reporterId={currentProfile.uid}
          targetType={reportTarget.targetType}
          targetId={reportTarget.targetId}
          targetLabel={reportTarget.targetLabel}
          onClose={() => setReportTarget(null)}
        />
      )}
    </article>
  );
}
