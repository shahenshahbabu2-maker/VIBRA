import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  getDocs,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { Compass, Loader2, PlusSquare, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AuthPortal } from './components/vibra/AuthPortal';
import { CreatePostView } from './components/vibra/CreatePostView';
import {
  ExploreView,
  HashtagView,
} from './components/vibra/ExploreAndHashtagView';
import { MessagesView } from './components/vibra/MessagesView';
import { NotificationsView } from './components/vibra/NotificationsView';
import { PostCard } from './components/vibra/PostCard';
import {
  ProfileView,
  SavedCollectionsView,
} from './components/vibra/ProfileAndSavedView';
import { ReelsView } from './components/vibra/ReelsView';
import {
  StoriesBar,
  StoryCreatorModal,
  StoryViewerModal,
} from './components/vibra/StoriesModals';
import { VibraLogo } from './components/vibra/VibraLogo';
import {
  HelpCenterView,
  VibraSettingsView,
} from './components/vibra/VibraSettingsAndHelpView';
import { VibraShell } from './components/vibra/VibraShell';
import { auth, db } from './firebase';
import type {
  ThemeMode,
  VibraBlockedUser,
  VibraCollection,
  VibraNotification,
  VibraPost,
  VibraProfile,
  VibraRoute,
  VibraSavedPost,
  VibraSettings,
  VibraStory,
  VibraUserPrivate,
} from './vibra/types';
import {
  getProfileByUid,
  getUserPrivate,
  getUserSettings,
  setOnlineStatus,
  timestampToMs,
} from './vibra/vibraApi';

function applyThemeToDocument(mode: ThemeMode) {
  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  const shouldBeDark = mode === 'dark' || (mode === 'system' && prefersDark);
  document.documentElement.classList.toggle('dark', shouldBeDark);
}

export default function App() {
  // =========================================================
  // Auth & Profile State
  // =========================================================
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [currentProfile, setCurrentProfile] = useState<VibraProfile | null>(null);
  const [userPrivate, setUserPrivate] = useState<VibraUserPrivate | null>(null);
  const [vibraSettings, setVibraSettings] = useState<VibraSettings | null>(null);

  // =========================================================
  // Navigation & UI State
  // =========================================================
  const [route, setRoute] = useState<VibraRoute>('home');
  const [viewedProfileUid, setViewedProfileUid] = useState<string>('');
  const [activeHashtag, setActiveHashtag] = useState<string>('vibra');
  const [messageTargetUid, setMessageTargetUid] = useState<string | null>(null);

  // =========================================================
  // Social Real-Time Data State
  // =========================================================
  const [publicPosts, setPublicPosts] = useState<VibraPost[]>([]);
  const [ownPosts, setOwnPosts] = useState<VibraPost[]>([]);
  const [publicStories, setPublicStories] = useState<VibraStory[]>([]);
  const [ownStories, setOwnStories] = useState<VibraStory[]>([]);
  const [notifications, setNotifications] = useState<VibraNotification[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<VibraBlockedUser[]>([]);
  const [collections, setCollections] = useState<VibraCollection[]>([]);
  const [savedEntries, setSavedEntries] = useState<VibraSavedPost[]>([]);
  const [followingIds, setFollowingIds] = useState<Record<string, boolean>>({});
  const [viewedStoryIds, setViewedStoryIds] = useState<Record<string, boolean>>(
    {}
  );

  // Stories Modals
  const [storyCreatorOpen, setStoryCreatorOpen] = useState(false);
  const [openStoryAuthorId, setOpenStoryAuthorId] = useState<string | null>(null);

  // Initialize theme
  useEffect(() => {
    applyThemeToDocument(vibraSettings?.themeMode || 'dark');
  }, [vibraSettings?.themeMode]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setCurrentProfile(null);
        setUserPrivate(null);
        setVibraSettings(null);
        setAuthReady(true);
        return;
      }

      const verified = user.emailVerified || Boolean(user.phoneNumber);
      if (!verified) {
        setCurrentProfile(null);
        setAuthReady(true);
        return;
      }

      try {
        const [prof, priv, sett] = await Promise.all([
          getProfileByUid(user.uid),
          getUserPrivate(user.uid),
          getUserSettings(user.uid),
        ]);
        setCurrentProfile(prof);
        setUserPrivate(priv);
        setVibraSettings(sett);
        if (prof) {
          setViewedProfileUid(prof.uid);
          void setOnlineStatus(prof.uid, true);
        }
      } catch {
        // handled cleanly
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsub();
  }, []);

  // Load collections / saved / following
  const refreshUserMeta = useCallback(async () => {
    if (!currentProfile) return;
    try {
      const [colSnap, savedSnap, folSnap] = await Promise.all([
        getDocs(collection(db, 'collections', currentProfile.uid, 'items')),
        getDocs(collection(db, 'saved_posts', currentProfile.uid, 'items')),
        getDocs(collection(db, 'following', currentProfile.uid, 'items')),
      ]);
      setCollections(colSnap.docs.map((d) => d.data() as VibraCollection));
      setSavedEntries(savedSnap.docs.map((d) => d.data() as VibraSavedPost));
      const fMap: Record<string, boolean> = {};
      folSnap.docs.forEach((d) => {
        fMap[d.id] = true;
      });
      setFollowingIds(fMap);
    } catch {
      // ignore if empty
    }
  }, [currentProfile]);

  useEffect(() => {
    void refreshUserMeta();
  }, [refreshUserMeta]);

  // Real-time Firestore listeners when signed in with profile
  useEffect(() => {
    if (!currentProfile) return;
    const uid = currentProfile.uid;

    const unsubPublicPosts = onSnapshot(
      query(
        collection(db, 'posts'),
        where('isDraft', '==', false),
        where('isAuthorPrivate', '==', false),
        limit(50)
      ),
      (snap) => setPublicPosts(snap.docs.map((d) => d.data() as VibraPost)),
      () => null
    );

    const unsubOwnPosts = onSnapshot(
      query(collection(db, 'posts'), where('authorId', '==', uid), limit(40)),
      (snap) => setOwnPosts(snap.docs.map((d) => d.data() as VibraPost)),
      () => null
    );

    const unsubPublicStories = onSnapshot(
      query(
        collection(db, 'stories'),
        where('isAuthorPrivate', '==', false),
        limit(40)
      ),
      (snap) => setPublicStories(snap.docs.map((d) => d.data() as VibraStory)),
      () => null
    );

    const unsubOwnStories = onSnapshot(
      query(collection(db, 'stories'), where('authorId', '==', uid), limit(25)),
      (snap) => setOwnStories(snap.docs.map((d) => d.data() as VibraStory)),
      () => null
    );

    const unsubNotifs = onSnapshot(
      query(collection(db, 'notifications', uid, 'items'), limit(50)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as VibraNotification)
          .sort((a, b) => timestampToMs(b.createdAt) - timestampToMs(a.createdAt));
        setNotifications(list);
      },
      () => null
    );

    const unsubBlocked = onSnapshot(
      query(collection(db, 'blocked_users', uid, 'blocked'), limit(50)),
      (snap) => setBlockedUsers(snap.docs.map((d) => d.data() as VibraBlockedUser)),
      () => null
    );

    return () => {
      unsubPublicPosts();
      unsubOwnPosts();
      unsubPublicStories();
      unsubOwnStories();
      unsubNotifs();
      unsubBlocked();
    };
  }, [currentProfile?.uid]);

  // =========================================================
  // Derived Social Data
  // =========================================================
  const blockedMap = useMemo(() => {
    const m: Record<string, boolean> = {};
    blockedUsers.forEach((b) => {
      m[b.targetUid] = true;
    });
    return m;
  }, [blockedUsers]);

  const savedPostIds = useMemo(() => {
    const m: Record<string, boolean> = {};
    savedEntries.forEach((s) => {
      m[s.postId] = true;
    });
    return m;
  }, [savedEntries]);

  const mergedFeedPosts = useMemo(() => {
    const map = new Map<string, VibraPost>();
    [...publicPosts, ...ownPosts].forEach((p) => {
      if (!p.isDraft && !blockedMap[p.authorId]) {
        map.set(p.id, p);
      }
    });
    return Array.from(map.values()).sort(
      (a, b) => timestampToMs(b.createdAt) - timestampToMs(a.createdAt)
    );
  }, [publicPosts, ownPosts, blockedMap]);

  const activeStories = useMemo(() => {
    const now = Date.now();
    const map = new Map<string, VibraStory>();
    [...publicStories, ...ownStories].forEach((s) => {
      const exp = timestampToMs(s.expiresAt);
      if ((!exp || exp > now) && !blockedMap[s.authorId]) {
        map.set(s.id, s);
      }
    });
    return Array.from(map.values()).sort(
      (a, b) => timestampToMs(a.createdAt) - timestampToMs(b.createdAt)
    );
  }, [publicStories, ownStories, blockedMap]);

  const reelsList = useMemo(
    () =>
      mergedFeedPosts.filter(
        (p) => p.mediaType === 'reel' || p.mediaType === 'video'
      ),
    [mergedFeedPosts]
  );

  const unreadNotifCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const openProfile = (uid: string) => {
    setViewedProfileUid(uid);
    setRoute('profile');
  };

  const openHashtag = (tag: string) => {
    setActiveHashtag(tag.replace(/^#/, '').toLowerCase());
    setRoute('hashtag');
  };

  // =========================================================
  // 1. Loading Gate
  // =========================================================
  if (!authReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#05060B] text-white gap-4">
        <VibraLogo size="lg" />
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin text-cyan-400" />
          <span>Loading your VIBRA feed...</span>
        </div>
      </div>
    );
  }

  // =========================================================
  // 2. Authentication & Onboarding Portal
  // =========================================================
  const isEmailPending =
    firebaseUser &&
    !firebaseUser.emailVerified &&
    !firebaseUser.phoneNumber;

  if (!firebaseUser || isEmailPending || !currentProfile) {
    return (
      <AuthPortal
        pendingEmailVerificationUser={isEmailPending ? firebaseUser : null}
        onAuthenticated={async (prof) => {
          setCurrentProfile(prof);
          setViewedProfileUid(prof.uid);
          const [priv, sett] = await Promise.all([
            getUserPrivate(prof.uid),
            getUserSettings(prof.uid),
          ]);
          setUserPrivate(priv);
          setVibraSettings(sett);
          setRoute('home');
        }}
      />
    );
  }

  // =========================================================
  // 4. Authenticated VIBRA Platform
  // =========================================================
  const activeStoryGroup = openStoryAuthorId
    ? activeStories.filter((s) => s.authorId === openStoryAuthorId)
    : [];

  return (
    <VibraShell
      activeRoute={route}
      currentProfile={currentProfile}
      unreadNotifications={unreadNotifCount}
      onNavigate={(r) => {
        if (r === 'profile') setViewedProfileUid(currentProfile.uid);
        setRoute(r);
      }}
      onOpenOwnProfile={() => openProfile(currentProfile.uid)}
    >
      {route === 'home' && (
        <div className="mx-auto max-w-2xl px-4 py-6 sm:px-6 space-y-6">
          <StoriesBar
            currentProfile={currentProfile}
            stories={activeStories}
            viewedStoryIds={viewedStoryIds}
            onAddStory={() => setStoryCreatorOpen(true)}
            onOpenStoryGroup={(uid) => setOpenStoryAuthorId(uid)}
          />

          {mergedFeedPosts.length === 0 ? (
            <div className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white/90 dark:bg-[#0B0E18]/85 p-10 text-center space-y-5">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-tr from-cyan-500/20 to-violet-600/20 border border-cyan-400/30 text-cyan-400">
                <Sparkles className="h-7 w-7" />
              </div>
              <div className="space-y-2">
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  Welcome to VIBRA, @{currentProfile.username}
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Your luxury social feed is ready. Publish your first photo,
                  story, or Reel to kick off the vibe.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setRoute('create')}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 px-5 py-2.5 text-xs font-semibold text-white cursor-pointer"
                >
                  <PlusSquare className="h-4 w-4" />
                  Create First Post
                </button>
                <button
                  type="button"
                  onClick={() => setRoute('explore')}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/15 px-5 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <Compass className="h-4 w-4" />
                  Explore Creators
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {mergedFeedPosts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  currentProfile={currentProfile}
                  collections={collections}
                  savedPostIds={savedPostIds}
                  onOpenProfile={openProfile}
                  onOpenHashtag={openHashtag}
                  onCollectionsChanged={() => void refreshUserMeta()}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {route === 'explore' && (
        <ExploreView
          currentProfile={currentProfile}
          collections={collections}
          savedPostIds={savedPostIds}
          onOpenProfile={openProfile}
          onOpenHashtag={openHashtag}
          onCollectionsChanged={() => void refreshUserMeta()}
        />
      )}

      {route === 'hashtag' && (
        <HashtagView
          tag={activeHashtag}
          posts={mergedFeedPosts}
          currentProfile={currentProfile}
          collections={collections}
          savedPostIds={savedPostIds}
          onBack={() => setRoute('explore')}
          onOpenProfile={openProfile}
          onOpenHashtag={openHashtag}
          onCollectionsChanged={() => void refreshUserMeta()}
        />
      )}

      {route === 'create' && (
        <CreatePostView
          currentProfile={currentProfile}
          onPostPublished={() => setRoute('home')}
        />
      )}

      {route === 'reels' && (
        <ReelsView
          reels={reelsList}
          currentProfile={currentProfile}
          followingIds={followingIds}
          savedPostIds={savedPostIds}
          collections={collections}
          onOpenProfile={openProfile}
          onOpenHashtag={openHashtag}
          onCreateReel={() => setRoute('create')}
          onFollowStateChanged={() => void refreshUserMeta()}
          onCollectionsChanged={() => void refreshUserMeta()}
        />
      )}

      {route === 'profile' && (
        <ProfileView
          targetUid={viewedProfileUid || currentProfile.uid}
          currentProfile={currentProfile}
          collections={collections}
          savedPostIds={savedPostIds}
          onProfileUpdated={(next) => setCurrentProfile(next)}
          onStartMessage={(uid) => {
            setMessageTargetUid(uid);
            setRoute('messages');
          }}
          onOpenProfile={openProfile}
          onOpenHashtag={openHashtag}
          onCollectionsChanged={() => void refreshUserMeta()}
        />
      )}

      {route === 'messages' && (
        <MessagesView
          currentProfile={currentProfile}
          initialTargetUid={messageTargetUid}
          blockedIds={blockedMap}
          onOpenProfile={openProfile}
        />
      )}

      {route === 'notifications' && (
        <NotificationsView
          currentProfile={currentProfile}
          notifications={notifications}
          onOpenProfile={openProfile}
          onOpenMessages={(uid) => {
            setMessageTargetUid(uid);
            setRoute('messages');
          }}
        />
      )}

      {route === 'saved' && (
        <SavedCollectionsView
          currentProfile={currentProfile}
          collections={collections}
          savedEntries={savedEntries}
          allPosts={mergedFeedPosts}
          savedPostIds={savedPostIds}
          onCollectionsChanged={() => void refreshUserMeta()}
          onOpenProfile={openProfile}
          onOpenHashtag={openHashtag}
        />
      )}

      {route === 'settings' && (
        <VibraSettingsView
          currentProfile={currentProfile}
          userPrivate={userPrivate}
          settings={
            vibraSettings || {
              uid: currentProfile.uid,
              isPrivate: currentProfile.isPrivate,
              whoCanFollow: 'everyone',
              whoCanMessage: 'everyone',
              storyPrivacy: 'everyone',
              notifyLikes: true,
              notifyComments: true,
              notifyFollowers: true,
              notifyMessages: true,
              notifyStories: true,
              themeMode: 'dark',
            }
          }
          blockedUsers={blockedUsers}
          onSettingsChanged={(next) => {
            setVibraSettings(next);
            setCurrentProfile((p) =>
              p ? { ...p, isPrivate: next.isPrivate } : p
            );
          }}
          onEditProfile={() => openProfile(currentProfile.uid)}
        />
      )}

      {route === 'help' && <HelpCenterView currentProfile={currentProfile} />}

      {/* Story Modals */}
      {storyCreatorOpen && (
        <StoryCreatorModal
          currentProfile={currentProfile}
          onClose={() => setStoryCreatorOpen(false)}
          onCreated={() => null}
        />
      )}

      {openStoryAuthorId && activeStoryGroup.length > 0 && (
        <StoryViewerModal
          stories={activeStoryGroup}
          currentProfile={currentProfile}
          onClose={() => setOpenStoryAuthorId(null)}
          onViewed={(storyId) =>
            setViewedStoryIds((prev) => ({ ...prev, [storyId]: true }))
          }
          onStoryUpdated={() => null}
        />
      )}
    </VibraShell>
  );
}
