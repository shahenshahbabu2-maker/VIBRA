import {
  Bookmark,
  Check,
  Edit3,
  Film,
  FolderPlus,
  Globe,
  Grid,
  Heart,
  Loader2,
  Lock,
  MessageCircle,
  MessageSquare,
  Pencil,
  Share2,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  UserCheck,
  UserMinus,
  UserPlus,
  Verified,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  where,
} from 'firebase/firestore';
import { db } from '../../firebase';
import {
  checkUsernameAvailable,
  createCollection,
  deleteCollection,
  followOrRequestUser,
  getProfileByUid,
  loadFollowList,
  removeFollowerEdge,
  renameCollection,
  respondToFollowRequest,
  unfollowUser,
  unsavePost,
  updateProfileInfo,
  uploadMediaFile,
} from '../../vibra/vibraApi';
import type {
  VibraCollection,
  VibraFollowEdge,
  VibraFollowRequest,
  VibraPost,
  VibraProfile,
  VibraSavedPost,
  VibraStory,
} from '../../vibra/types';
import { Avatar } from './Avatar';
import { PostCard } from './PostCard';
import { StoryViewerModal } from './StoriesModals';

interface ProfileViewProps {
  targetUid: string;
  currentProfile: VibraProfile;
  collections: VibraCollection[];
  savedPostIds: Record<string, boolean>;
  onProfileUpdated: (next: VibraProfile) => void;
  onStartMessage: (targetUid: string) => void;
  onOpenProfile: (uid: string) => void;
  onOpenHashtag: (tag: string) => void;
  onCollectionsChanged: () => void;
}

export function ProfileView({
  targetUid,
  currentProfile,
  collections,
  savedPostIds,
  onProfileUpdated,
  onStartMessage,
  onOpenProfile,
  onOpenHashtag,
  onCollectionsChanged,
}: ProfileViewProps) {
  const isOwnProfile = targetUid === currentProfile.uid;
  const [profile, setProfile] = useState<VibraProfile | null>(
    isOwnProfile ? currentProfile : null
  );
  const [posts, setPosts] = useState<VibraPost[]>([]);
  const [taggedPosts, setTaggedPosts] = useState<VibraPost[]>([]);
  const [highlights, setHighlights] = useState<VibraStory[]>([]);
  const [followStatus, setFollowStatus] = useState<
    'none' | 'following' | 'requested'
  >('none');
  const [pendingRequests, setPendingRequests] = useState<VibraFollowRequest[]>(
    []
  );
  const [tab, setTab] = useState<'posts' | 'reels' | 'tagged' | 'highlights'>(
    'posts'
  );
  const [loading, setLoading] = useState(true);
  const [selectedPost, setSelectedPost] = useState<VibraPost | null>(null);
  const [highlightViewerOpen, setHighlightViewerOpen] = useState(false);

  // Follow modal
  const [followModalType, setFollowModalType] = useState<
    'followers' | 'following' | null
  >(null);
  const [followList, setFollowList] = useState<VibraFollowEdge[]>([]);

  // Edit profile modal
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editWebsite, setEditWebsite] = useState('');
  const [editPhoto, setEditPhoto] = useState('');
  const [editPrivate, setEditPrivate] = useState(false);
  const [usernameStatus, setUsernameStatus] = useState<
    'same' | 'checking' | 'available' | 'taken' | 'invalid'
  >('same');
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [copiedProfile, setCopiedProfile] = useState(false);

  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const p = isOwnProfile
        ? currentProfile
        : await getProfileByUid(targetUid);
      setProfile(p);
      if (!p) {
        setLoading(false);
        return;
      }

      if (!isOwnProfile) {
        const [fSnap, rSnap] = await Promise.all([
          getDoc(doc(db, 'followers', targetUid, 'items', currentProfile.uid)),
          getDoc(
            doc(db, 'follow_requests', targetUid, 'requests', currentProfile.uid)
          ),
        ]);
        if (fSnap.exists()) setFollowStatus('following');
        else if (rSnap.exists() && rSnap.data().status === 'pending')
          setFollowStatus('requested');
        else setFollowStatus('none');
      } else {
        const reqSnap = await getDocs(
          query(
            collection(db, 'follow_requests', currentProfile.uid, 'requests'),
            where('targetUid', '==', currentProfile.uid),
            limit(30)
          )
        );
        setPendingRequests(
          reqSnap.docs
            .map((d) => d.data() as VibraFollowRequest)
            .filter((r) => r.status === 'pending')
        );
      }

      // Query posts respecting Firestore list rules
      const postsQuery = isOwnProfile
        ? query(
            collection(db, 'posts'),
            where('authorId', '==', targetUid),
            limit(50)
          )
        : query(
            collection(db, 'posts'),
            where('authorId', '==', targetUid),
            where('isDraft', '==', false),
            where('isAuthorPrivate', '==', false),
            limit(50)
          );

      const storiesQuery = isOwnProfile
        ? query(
            collection(db, 'stories'),
            where('authorId', '==', targetUid),
            limit(40)
          )
        : query(
            collection(db, 'stories'),
            where('authorId', '==', targetUid),
            where('isAuthorPrivate', '==', false),
            limit(40)
          );

      const [postsSnap, storiesSnap, taggedSnap] = await Promise.all([
        getDocs(postsQuery),
        getDocs(storiesQuery),
        getDocs(
          query(
            collection(db, 'posts'),
            where('isDraft', '==', false),
            where('isAuthorPrivate', '==', false),
            limit(50)
          )
        ).catch(() => null),
      ]);

      setPosts(
        postsSnap.docs
          .map((d) => d.data() as VibraPost)
          .filter((item) => !item.isDraft)
      );
      setHighlights(
        storiesSnap.docs
          .map((d) => d.data() as VibraStory)
          .filter((s) => s.isHighlight)
      );
      if (taggedSnap) {
        setTaggedPosts(
          taggedSnap.docs
            .map((d) => d.data() as VibraPost)
            .filter((item) => item.taggedUsers?.includes(p.username))
        );
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, [targetUid, currentProfile.uid]);

  const openEditModal = () => {
    if (!profile) return;
    setEditName(profile.fullName);
    setEditUsername(profile.username);
    setEditBio(profile.bio);
    setEditWebsite(profile.website);
    setEditPhoto(profile.photoURL);
    setEditPrivate(profile.isPrivate);
    setUsernameStatus('same');
    setEditError(null);
    setEditOpen(true);
  };

  useEffect(() => {
    if (!editOpen || !profile) return;
    const clean = editUsername.trim().toLowerCase();
    if (clean === profile.username) {
      setUsernameStatus('same');
      return;
    }
    setUsernameStatus('checking');
    const timer = setTimeout(() => {
      checkUsernameAvailable(clean)
        .then((res) => {
          if (!res.valid) setUsernameStatus('invalid');
          else setUsernameStatus(res.available ? 'available' : 'taken');
        })
        .catch(() => setUsernameStatus('invalid'));
    }, 300);
    return () => clearTimeout(timer);
  }, [editUsername, editOpen, profile]);

  const handleSaveEdit = async () => {
    if (!profile) return;
    if (usernameStatus === 'taken' || usernameStatus === 'invalid') {
      setEditError('Choose a valid, available username.');
      return;
    }
    setSavingEdit(true);
    setEditError(null);
    try {
      await updateProfileInfo(profile.uid, profile, {
        fullName: editName,
        username: editUsername,
        bio: editBio,
        website: editWebsite,
        photoURL: editPhoto,
        isPrivate: editPrivate,
      });
      const updated = await getProfileByUid(profile.uid);
      if (updated) {
        setProfile(updated);
        onProfileUpdated(updated);
      }
      setEditOpen(false);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleFollowToggle = async () => {
    if (!profile) return;
    if (followStatus === 'following') {
      await unfollowUser(currentProfile, profile);
      setFollowStatus('none');
      setProfile((p) =>
        p ? { ...p, followersCount: Math.max(0, p.followersCount - 1) } : p
      );
    } else if (followStatus === 'none') {
      const next = await followOrRequestUser(currentProfile, profile);
      setFollowStatus(next);
      if (next === 'following') {
        setProfile((p) =>
          p ? { ...p, followersCount: p.followersCount + 1 } : p
        );
      }
    }
  };

  const openFollowModal = async (type: 'followers' | 'following') => {
    setFollowModalType(type);
    const list = await loadFollowList(type, targetUid);
    setFollowList(list);
  };

  if (loading && !profile) {
    return (
      <div className="py-20 text-center text-sm text-slate-400">
        <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2 text-cyan-400" />
        Loading profile...
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="py-20 text-center text-sm text-slate-400">
        Profile not found.
      </div>
    );
  }

  const isLockedPrivate =
    profile.isPrivate && !isOwnProfile && followStatus !== 'following';
  const reelPosts = posts.filter(
    (p) => p.mediaType === 'reel' || p.mediaType === 'video'
  );
  const shownGridPosts =
    tab === 'posts' ? posts : tab === 'reels' ? reelPosts : taggedPosts;

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 space-y-6">
      {/* Profile Hero Card */}
      <section className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white/90 dark:bg-[#0B0E18]/85 p-6 shadow-xl backdrop-blur-xl space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-6">
          <Avatar
            src={profile.photoURL}
            name={profile.fullName}
            size="xl"
            ring={highlights.length > 0 ? 'unviewed' : 'none'}
            isOnline={profile.isOnline}
          />

          <div className="flex-1 space-y-3 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5">
                  <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white truncate">
                    {profile.fullName}
                  </h1>
                  {profile.isVerified && (
                    <Verified className="h-5 w-5 text-cyan-400 shrink-0" />
                  )}
                  {profile.isPrivate && (
                    <Lock className="h-4 w-4 text-slate-400 shrink-0" />
                  )}
                </div>
                <p className="text-xs font-mono text-cyan-500">
                  @{profile.username}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isOwnProfile ? (
                  <>
                    <button
                      type="button"
                      onClick={openEditModal}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-white hover:border-cyan-400 cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit Profile
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard?.writeText(
                          `${window.location.origin}/?user=${profile.username}`
                        );
                        setCopiedProfile(true);
                        setTimeout(() => setCopiedProfile(false), 1800);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-white cursor-pointer"
                    >
                      {copiedProfile ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <Share2 className="h-3.5 w-3.5" />
                      )}
                      {copiedProfile ? 'Link Copied' : 'Share Profile'}
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handleFollowToggle}
                      disabled={followStatus === 'requested'}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer ${
                        followStatus === 'following'
                          ? 'border border-slate-200 dark:border-white/15 text-slate-800 dark:text-white'
                          : followStatus === 'requested'
                          ? 'bg-slate-200 dark:bg-white/10 text-slate-500'
                          : 'bg-gradient-to-r from-cyan-500 to-violet-600 text-white'
                      }`}
                    >
                      {followStatus === 'following' ? (
                        <>
                          <UserCheck className="h-3.5 w-3.5 text-cyan-400" />
                          Following
                        </>
                      ) : followStatus === 'requested' ? (
                        'Requested'
                      ) : (
                        <>
                          <UserPlus className="h-3.5 w-3.5" />
                          Follow
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartMessage(profile.uid)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-white hover:border-cyan-400 cursor-pointer"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      Message
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Bio & Website */}
            {profile.bio && (
              <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
                {profile.bio}
              </p>
            )}
            {profile.website && (
              <a
                href={
                  profile.website.startsWith('http')
                    ? profile.website
                    : `https://${profile.website}`
                }
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-500 hover:underline"
              >
                <Globe className="h-3.5 w-3.5" />
                {profile.website}
              </a>
            )}

            {/* Counters */}
            <div className="flex items-center gap-6 pt-1 text-sm">
              <div>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {profile.postsCount}
                </span>{' '}
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  posts
                </span>
              </div>
              <button
                type="button"
                onClick={() => void openFollowModal('followers')}
                className="hover:underline cursor-pointer"
              >
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {profile.followersCount}
                </span>{' '}
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  followers
                </span>
              </button>
              <button
                type="button"
                onClick={() => void openFollowModal('following')}
                className="hover:underline cursor-pointer"
              >
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {profile.followingCount}
                </span>{' '}
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  following
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Pending Follow Requests (Own Private Profile) */}
        {isOwnProfile && pendingRequests.length > 0 && (
          <div className="rounded-2xl border border-cyan-500/30 bg-cyan-500/5 p-4 space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-400">
              Pending Follow Requests ({pendingRequests.length})
            </h3>
            <div className="space-y-2">
              {pendingRequests.map((req) => (
                <div
                  key={req.requesterUid}
                  className="flex items-center justify-between gap-3 rounded-xl bg-white/70 dark:bg-black/35 px-3 py-2"
                >
                  <div className="flex items-center gap-2.5">
                    <Avatar
                      src={req.requesterPhoto}
                      name={req.requesterName}
                      size="sm"
                    />
                    <div className="text-xs">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {req.requesterName}
                      </div>
                      <div className="font-mono text-slate-400">
                        @{req.requesterUsername}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await respondToFollowRequest(currentProfile, req, true);
                        await loadAll();
                      }}
                      className="rounded-lg bg-gradient-to-r from-cyan-500 to-violet-600 px-3 py-1 text-xs font-semibold text-white cursor-pointer"
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await respondToFollowRequest(currentProfile, req, false);
                        await loadAll();
                      }}
                      className="rounded-lg border border-slate-300 dark:border-white/15 px-3 py-1 text-xs font-semibold text-slate-500 cursor-pointer"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Private Account Lock Gate */}
      {isLockedPrivate ? (
        <div className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white/90 dark:bg-[#0B0E18]/85 p-12 text-center space-y-3">
          <Lock className="h-10 w-10 text-cyan-400 mx-auto" />
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            This account is private
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
            Follow @{profile.username} to view their posts, Reels, and Story
            Highlights once approved.
          </p>
        </div>
      ) : (
        <>
          {/* Profile Tabs */}
          <div className="flex items-center justify-center gap-2 border-b border-slate-200 dark:border-white/10 pb-3">
            {(
              [
                { id: 'posts', label: 'Posts', icon: Grid },
                { id: 'reels', label: 'Reels', icon: Film },
                { id: 'tagged', label: 'Tagged', icon: Tag },
                { id: 'highlights', label: 'Highlights', icon: Sparkles },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    tab === item.id
                      ? 'bg-gradient-to-r from-cyan-500 to-violet-600 text-white'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>

          {tab === 'highlights' ? (
            highlights.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-white/10 p-10 text-center text-xs text-slate-500">
                No story highlights pinned yet.
              </div>
            ) : (
              <div className="flex flex-wrap gap-4">
                {highlights.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => setHighlightViewerOpen(true)}
                    className="flex flex-col items-center gap-2 cursor-pointer"
                  >
                    <div className="h-20 w-20 rounded-full p-[2px] bg-gradient-to-tr from-cyan-400 to-violet-500">
                      {h.mediaType === 'video' ? (
                        <video
                          src={h.mediaUrl}
                          className="h-full w-full rounded-full object-cover"
                        />
                      ) : (
                        <img
                          src={h.mediaUrl}
                          alt={h.highlightTitle}
                          className="h-full w-full rounded-full object-cover"
                        />
                      )}
                    </div>
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                      {h.highlightTitle || 'Highlights'}
                    </span>
                  </button>
                ))}
              </div>
            )
          ) : shownGridPosts.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 p-10 text-center text-xs text-slate-500">
              No {tab} to display yet.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {shownGridPosts.map((p) => {
                const first = p.mediaItems[0];
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPost(p)}
                    className="group relative aspect-square rounded-2xl overflow-hidden border border-slate-200 dark:border-white/10 bg-black cursor-pointer"
                  >
                    {first ? (
                      first.type === 'video' ? (
                        <video
                          src={first.url}
                          muted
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
                      <div className="h-full w-full p-4 flex items-center justify-center text-xs text-slate-200 bg-slate-900">
                        {p.caption.slice(0, 80)}
                      </div>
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
        </>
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

      {/* Highlights Story Viewer */}
      {highlightViewerOpen && highlights.length > 0 && (
        <StoryViewerModal
          stories={highlights}
          currentProfile={currentProfile}
          onClose={() => setHighlightViewerOpen(false)}
          onViewed={() => null}
          onStoryUpdated={() => void loadAll()}
        />
      )}

      {/* Followers / Following Modal */}
      {followModalType && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-white dark:bg-[#0B0E18] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold capitalize text-slate-900 dark:text-white">
                {followModalType}
              </h3>
              <button
                type="button"
                onClick={() => setFollowModalType(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-72 overflow-y-auto space-y-2">
              {followList.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">
                  No {followModalType} yet.
                </p>
              ) : (
                followList.map((edge) => {
                  const otherUid =
                    followModalType === 'followers'
                      ? edge.followerUid
                      : edge.targetUid;
                  return (
                    <div
                      key={otherUid}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-white/10 p-2.5"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setFollowModalType(null);
                          onOpenProfile(otherUid);
                        }}
                        className="flex items-center gap-2.5 text-left min-w-0 cursor-pointer"
                      >
                        <Avatar
                          src={edge.photoURL}
                          name={edge.fullName}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {edge.fullName}
                          </div>
                          <div className="text-[11px] font-mono text-cyan-500 truncate">
                            @{edge.username}
                          </div>
                        </div>
                      </button>

                      {isOwnProfile && followModalType === 'followers' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await removeFollowerEdge(
                              currentProfile,
                              edge.followerUid
                            );
                            setFollowList((prev) =>
                              prev.filter(
                                (f) => f.followerUid !== edge.followerUid
                              )
                            );
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 px-2.5 py-1 text-[11px] text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                        >
                          <UserMinus className="h-3 w-3" />
                          Remove
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Edit Profile Modal */}
      {editOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-3xl border border-white/15 bg-white dark:bg-[#0B0E18] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Edit Profile
              </h3>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex items-center gap-4">
              <Avatar src={editPhoto} name={editName || 'V'} size="lg" />
              <div>
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const up = await uploadMediaFile(f);
                    setEditPhoto(up.url);
                  }}
                />
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 px-3 py-1.5 text-xs font-semibold text-cyan-500 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Change Photo
                </button>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div className="space-y-1">
                <label className="font-medium text-slate-600 dark:text-slate-300">
                  Full Name
                </label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/45 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between">
                  <label className="font-medium text-slate-600 dark:text-slate-300">
                    Username
                  </label>
                  {usernameStatus !== 'same' && (
                    <span
                      className={
                        usernameStatus === 'available'
                          ? 'text-emerald-400'
                          : usernameStatus === 'checking'
                          ? 'text-cyan-400'
                          : 'text-rose-400'
                      }
                    >
                      {usernameStatus === 'available'
                        ? 'Available'
                        : usernameStatus === 'checking'
                        ? 'Checking...'
                        : usernameStatus === 'taken'
                        ? 'Already taken'
                        : 'Invalid format'}
                    </span>
                  )}
                </div>
                <input
                  type="text"
                  value={editUsername}
                  onChange={(e) => setEditUsername(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/45 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="font-medium text-slate-600 dark:text-slate-300">
                  Bio
                </label>
                <textarea
                  rows={2}
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/45 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="font-medium text-slate-600 dark:text-slate-300">
                  Website
                </label>
                <input
                  type="text"
                  value={editWebsite}
                  onChange={(e) => setEditWebsite(e.target.value)}
                  placeholder="https://vibra.social"
                  className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/45 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <label className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-white/10 p-3 cursor-pointer">
                <div>
                  <div className="font-semibold text-slate-800 dark:text-white">
                    Private Account
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Only approved followers can see your posts
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={editPrivate}
                  onChange={(e) => setEditPrivate(e.target.checked)}
                  className="h-4 w-4 accent-cyan-400"
                />
              </label>

              {editError && <p className="text-rose-400">{editError}</p>}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="rounded-xl border border-slate-200 dark:border-white/15 px-4 py-2 text-xs font-semibold text-slate-500 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingEdit}
                onClick={handleSaveEdit}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 px-5 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                {savingEdit && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface SavedCollectionsViewProps {
  currentProfile: VibraProfile;
  collections: VibraCollection[];
  savedEntries: VibraSavedPost[];
  allPosts: VibraPost[];
  savedPostIds: Record<string, boolean>;
  onCollectionsChanged: () => void;
  onOpenProfile: (uid: string) => void;
  onOpenHashtag: (tag: string) => void;
}

export function SavedCollectionsView({
  currentProfile,
  collections,
  savedEntries,
  allPosts,
  savedPostIds,
  onCollectionsChanged,
  onOpenProfile,
  onOpenHashtag,
}: SavedCollectionsViewProps) {
  const [activeColId, setActiveColId] = useState<string>('all');
  const [newColName, setNewColName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [selectedPost, setSelectedPost] = useState<VibraPost | null>(null);

  const filteredEntries =
    activeColId === 'all'
      ? savedEntries
      : savedEntries.filter((s) => s.collectionId === activeColId);

  const savedPosts = filteredEntries
    .map((entry) => allPosts.find((p) => p.id === entry.postId))
    .filter((p): p is VibraPost => Boolean(p));

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Saved &amp; Collections
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Organize bookmarked posts and Reels into private collections.
          </p>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={newColName}
            onChange={(e) => setNewColName(e.target.value)}
            placeholder="New collection..."
            className="rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0B0E18] px-3 py-2 text-xs text-slate-900 dark:text-white"
          />
          <button
            type="button"
            onClick={async () => {
              if (!newColName.trim()) return;
              await createCollection(currentProfile.uid, newColName.trim());
              setNewColName('');
              onCollectionsChanged();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            Create
          </button>
        </div>
      </div>

      {/* Collection Pills */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveColId('all')}
          className={`rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer ${
            activeColId === 'all'
              ? 'bg-gradient-to-r from-cyan-500 to-violet-600 text-white'
              : 'border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
          }`}
        >
          All Saved ({savedEntries.length})
        </button>

        {collections.map((c) => (
          <div key={c.id} className="inline-flex items-center gap-1">
            {renamingId === c.id ? (
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  value={renameText}
                  onChange={(e) => setRenameText(e.target.value)}
                  className="rounded-lg border border-cyan-400 bg-black/40 px-2 py-1 text-xs text-white w-28"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (renameText.trim()) {
                      await renameCollection(currentProfile.uid, c.id, renameText);
                      onCollectionsChanged();
                    }
                    setRenamingId(null);
                  }}
                  className="rounded-lg bg-cyan-500 px-2 py-1 text-[11px] font-semibold text-slate-950 cursor-pointer"
                >
                  Save
                </button>
              </div>
            ) : (
              <div
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold ${
                  activeColId === c.id
                    ? 'bg-gradient-to-r from-cyan-500 to-violet-600 text-white'
                    : 'border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveColId(c.id)}
                  className="cursor-pointer"
                >
                  {c.name}
                </button>
                <button
                  type="button"
                  aria-label="Rename collection"
                  onClick={() => {
                    setRenamingId(c.id);
                    setRenameText(c.name);
                  }}
                  className="opacity-70 hover:opacity-100 cursor-pointer"
                >
                  <Pencil className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  aria-label="Delete collection"
                  onClick={async () => {
                    await deleteCollection(currentProfile.uid, c.id);
                    if (activeColId === c.id) setActiveColId('all');
                    onCollectionsChanged();
                  }}
                  className="opacity-70 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {savedPosts.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 dark:border-white/10 p-12 text-center space-y-2">
          <Bookmark className="h-9 w-9 text-cyan-400 mx-auto" />
          <p className="text-sm font-semibold text-slate-800 dark:text-white">
            No saved posts in this collection
          </p>
          <p className="text-xs text-slate-500">
            Tap the bookmark icon on any post or Reel to save it here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {savedPosts.map((p) => {
            const first = p.mediaItems[0];
            return (
              <div
                key={p.id}
                className="group relative aspect-square rounded-2xl overflow-hidden border border-slate-200 dark:border-white/10 bg-black"
              >
                <button
                  type="button"
                  onClick={() => setSelectedPost(p)}
                  className="h-full w-full cursor-pointer"
                >
                  {first ? (
                    first.type === 'video' ? (
                      <video
                        src={first.url}
                        muted
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <img
                        src={first.url}
                        alt={p.caption.slice(0, 60)}
                        className="h-full w-full object-cover"
                      />
                    )
                  ) : (
                    <div className="h-full w-full p-3 flex items-center justify-center text-xs text-white">
                      {p.caption.slice(0, 60)}
                    </div>
                  )}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await unsavePost(currentProfile.uid, p);
                    onCollectionsChanged();
                  }}
                  aria-label="Remove from saved"
                  className="absolute top-2 right-2 rounded-full bg-black/70 p-1.5 text-white hover:bg-rose-600 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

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
              className="rounded-xl bg-white/10 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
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
