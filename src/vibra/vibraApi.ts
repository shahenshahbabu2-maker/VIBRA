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
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type {
  MediaItem,
  VibraBlockedUser,
  VibraCollection,
  VibraComment,
  VibraConversation,
  VibraFollowEdge,
  VibraFollowRequest,
  VibraHashtag,
  VibraMessage,
  VibraNotification,
  VibraPost,
  VibraProfile,
  VibraReply,
  VibraSavedPost,
  VibraSettings,
  VibraStory,
  VibraUserPrivate,
} from './types';

export function makeId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function cleanUsername(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[^a-z0-9._]/g, '')
    .slice(0, 30);
}

export function extractHashtags(text: string): string[] {
  const matches = text.match(/#[a-zA-Z0-9_]{1,40}/g) || [];
  const unique = Array.from(
    new Set(matches.map((m) => m.slice(1).toLowerCase()))
  );
  return unique.slice(0, 20);
}

export function extractMentions(text: string): string[] {
  const matches = text.match(/@[a-zA-Z0-9._]{2,30}/g) || [];
  const unique = Array.from(
    new Set(matches.map((m) => m.slice(1).toLowerCase()))
  );
  return unique.slice(0, 20);
}

export function timestampToMs(val: unknown): number {
  if (!val) return 0;
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'object' && val !== null && 'seconds' in val) {
    return Number((val as { seconds: number }).seconds) * 1000;
  }
  if (typeof val === 'string') return new Date(val).getTime() || 0;
  return 0;
}

export function formatVibraTime(val: unknown): string {
  const ms = timestampToMs(val);
  if (!ms) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return new Date(ms).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

export function uploadMediaFile(
  file: File,
  onProgress?: (pct: number) => void
): Promise<{
  mediaId: string;
  fileName: string;
  url: string;
  mediaType: 'image' | 'video';
  fileSize: number;
}> {
  return new Promise((resolve, reject) => {
    const fd = new FormData();
    fd.append('file', file);
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/media/upload');
    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && onProgress) {
        onProgress(Math.round((evt.loaded / evt.total) * 100));
      }
    };
    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(data);
        } else {
          reject(new Error(data.error || 'Media upload failed.'));
        }
      } catch {
        reject(new Error('Invalid upload server response.'));
      }
    };
    xhr.onerror = () => reject(new Error('Network error uploading media.'));
    xhr.send(fd);
  });
}

export async function checkUsernameAvailable(usernameRaw: string): Promise<{
  clean: string;
  valid: boolean;
  available: boolean;
}> {
  const clean = cleanUsername(usernameRaw);
  const valid = /^[a-z0-9._]{3,30}$/.test(clean) && clean === usernameRaw.toLowerCase();
  if (!valid) {
    return { clean, valid: false, available: false };
  }
  const path = `usernames/${clean}`;
  try {
    const snap = await getDoc(doc(db, 'usernames', clean));
    return { clean, valid: true, available: !snap.exists() };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function getProfileByUid(uid: string): Promise<VibraProfile | null> {
  const path = `profiles/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'profiles', uid));
    return snap.exists() ? (snap.data() as VibraProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function getUserPrivate(uid: string): Promise<VibraUserPrivate | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as VibraUserPrivate) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function getUserSettings(uid: string): Promise<VibraSettings | null> {
  const path = `settings/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'settings', uid));
    return snap.exists() ? (snap.data() as VibraSettings) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createVibraAccountDocs(params: {
  uid: string;
  fullName: string;
  username: string;
  email: string;
  phone: string;
  dob: string;
  photoURL: string;
  loginProvider: string;
}): Promise<VibraProfile> {
  const { uid, loginProvider } = params;
  const username = cleanUsername(params.username);
  if (!/^[a-z0-9._]{3,30}$/.test(username)) {
    throw new Error('Username must be 3–30 lowercase letters, numbers, dots, or underscores.');
  }
  const fullName = params.fullName.trim().slice(0, 80) || username;

  const batch = writeBatch(db);
  const now = serverTimestamp();

  const profileData = {
    uid,
    fullName,
    username,
    bio: '',
    website: '',
    photoURL: params.photoURL.slice(0, 500),
    isPrivate: false,
    isVerified: false,
    followersCount: 0,
    followingCount: 0,
    postsCount: 0,
    isOnline: true,
    lastSeen: now,
    createdAt: now,
    updatedAt: now,
  };

  const userPrivateData = {
    uid,
    fullName,
    username,
    email: params.email.slice(0, 160),
    phone: params.phone.slice(0, 32),
    dob: params.dob.slice(0, 20),
    loginProvider: loginProvider.slice(0, 40),
    createdAt: now,
    updatedAt: now,
  };

  const usernameData = {
    uid,
    username,
    createdAt: now,
  };

  const settingsData = {
    uid,
    isPrivate: false,
    whoCanFollow: 'everyone',
    whoCanMessage: 'everyone',
    storyPrivacy: 'everyone',
    notifyLikes: true,
    notifyComments: true,
    notifyFollowers: true,
    notifyMessages: true,
    notifyStories: true,
    themeMode: 'dark',
    updatedAt: now,
  };

  batch.set(doc(db, 'usernames', username), usernameData);
  batch.set(doc(db, 'profiles', uid), profileData);
  batch.set(doc(db, 'users', uid), userPrivateData);
  batch.set(doc(db, 'settings', uid), settingsData);

  try {
    await batch.commit();
    const created = await getProfileByUid(uid);
    if (!created) throw new Error('Profile creation could not be verified.');
    return created;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `profiles/${uid}`);
  }
}

export async function updateProfileInfo(
  uid: string,
  currentProfile: VibraProfile,
  updates: {
    fullName: string;
    username: string;
    bio: string;
    website: string;
    photoURL: string;
    isPrivate: boolean;
  }
): Promise<void> {
  const nextUsername = cleanUsername(updates.username);
  if (!/^[a-z0-9._]{3,30}$/.test(nextUsername)) {
    throw new Error('Username must be 3-30 lowercase characters (a-z, 0-9, ., _).');
  }

  const batch = writeBatch(db);
  const now = serverTimestamp();

  if (nextUsername !== currentProfile.username) {
    const existingClaim = await getDoc(doc(db, 'usernames', nextUsername));
    if (existingClaim.exists()) {
      throw new Error('That username is already taken.');
    }
    batch.delete(doc(db, 'usernames', currentProfile.username));
    batch.set(doc(db, 'usernames', nextUsername), {
      uid,
      username: nextUsername,
      createdAt: now,
    });
  }

  batch.update(doc(db, 'profiles', uid), {
    fullName: updates.fullName.trim().slice(0, 80) || currentProfile.fullName,
    username: nextUsername,
    bio: updates.bio.trim().slice(0, 300),
    website: updates.website.trim().slice(0, 200),
    photoURL: updates.photoURL.slice(0, 500),
    isPrivate: updates.isPrivate,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `profiles/${uid}`);
  }
}

export async function updateUserSettings(
  uid: string,
  next: Omit<VibraSettings, 'uid' | 'updatedAt'>
): Promise<void> {
  const path = `settings/${uid}`;
  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();
    batch.set(doc(db, 'settings', uid), {
      uid,
      ...next,
      updatedAt: now,
    });
    batch.update(doc(db, 'profiles', uid), {
      isPrivate: next.isPrivate,
      updatedAt: now,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function sendNotification(params: {
  recipientId: string;
  actor: VibraProfile;
  type: VibraNotification['type'];
  targetId: string;
  message: string;
}): Promise<void> {
  if (!params.recipientId || params.recipientId === params.actor.uid) {
    if (params.type !== 'security') return;
  }
  const notifId = makeId('ntf');
  const path = `notifications/${params.recipientId}/items/${notifId}`;
  try {
    await setDoc(doc(db, 'notifications', params.recipientId, 'items', notifId), {
      id: notifId,
      recipientId: params.recipientId,
      actorId: params.actor.uid,
      actorUsername: params.actor.username,
      actorPhoto: params.actor.photoURL || '',
      type: params.type,
      targetId: params.targetId.slice(0, 128),
      message: params.message.slice(0, 300),
      isRead: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createVibraPost(params: {
  author: VibraProfile;
  caption: string;
  location: string;
  altText: string;
  mediaType: 'image' | 'carousel' | 'video' | 'reel';
  mediaItems: MediaItem[];
  taggedUsers: string[];
  audioTitle: string;
  isDraft: boolean;
  mediaIdToIndex?: { id: string; url: string; mediaType: 'image' | 'video'; fileSize: number };
}): Promise<string> {
  const postId = makeId('post');
  const hashtags = extractHashtags(params.caption);
  const mentions = extractMentions(params.caption);
  const now = serverTimestamp();

  const batch = writeBatch(db);
  batch.set(doc(db, 'posts', postId), {
    id: postId,
    authorId: params.author.uid,
    authorUsername: params.author.username,
    authorName: params.author.fullName,
    authorPhoto: params.author.photoURL || '',
    isAuthorPrivate: params.author.isPrivate,
    caption: params.caption.trim().slice(0, 2200),
    location: params.location.trim().slice(0, 120),
    altText: params.altText.trim().slice(0, 300),
    mediaType: params.mediaType,
    mediaItems: params.mediaItems.slice(0, 10),
    hashtags,
    mentions,
    taggedUsers: params.taggedUsers.slice(0, 20),
    audioTitle: params.audioTitle.trim().slice(0, 120),
    likesCount: 0,
    commentsCount: 0,
    sharesCount: 0,
    savesCount: 0,
    isDraft: params.isDraft,
    createdAt: now,
    updatedAt: now,
  });

  if (params.mediaIdToIndex) {
    batch.set(doc(db, 'post_media', params.mediaIdToIndex.id), {
      id: params.mediaIdToIndex.id,
      ownerId: params.author.uid,
      url: params.mediaIdToIndex.url,
      mediaType: params.mediaIdToIndex.mediaType,
      fileSize: params.mediaIdToIndex.fileSize,
      createdAt: now,
    });
  }

  if (!params.isDraft) {
    batch.update(doc(db, 'profiles', params.author.uid), {
      postsCount: increment(1),
      updatedAt: now,
    });

    for (const tag of hashtags) {
      const linkId = `${tag}_${postId}`.slice(0, 128);
      batch.set(doc(db, 'post_hashtags', linkId), {
        tag,
        postId,
        authorId: params.author.uid,
        createdAt: now,
      });
    }
  }

  try {
    await batch.commit();

    // Update hashtag counters safely outside batch (supports create or increment)
    if (!params.isDraft) {
      for (const tag of hashtags) {
        const tagRef = doc(db, 'hashtags', tag);
        const snap = await getDoc(tagRef);
        const count = snap.exists() ? Number(snap.data().postsCount || 0) + 1 : 1;
        await setDoc(tagRef, {
          tag,
          postsCount: count,
          lastUsedAt: serverTimestamp(),
        });
      }
    }
    return postId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `posts/${postId}`);
  }
}

export async function togglePostLike(
  post: VibraPost,
  actor: VibraProfile,
  currentlyLiked: boolean
): Promise<boolean> {
  const likeRef = doc(db, 'posts', post.id, 'likes', actor.uid);
  const postRef = doc(db, 'posts', post.id);
  const batch = writeBatch(db);

  if (currentlyLiked) {
    batch.delete(likeRef);
    batch.update(postRef, {
      likesCount: Math.max(0, post.likesCount - 1),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(likeRef, {
      userId: actor.uid,
      createdAt: serverTimestamp(),
    });
    batch.update(postRef, {
      likesCount: post.likesCount + 1,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    if (!currentlyLiked && post.authorId !== actor.uid) {
      await sendNotification({
        recipientId: post.authorId,
        actor,
        type: 'like',
        targetId: post.id,
        message: `@${actor.username} liked your post.`,
      });
    }
    return !currentlyLiked;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `posts/${post.id}/likes/${actor.uid}`);
  }
}

export async function addPostComment(
  post: VibraPost,
  actor: VibraProfile,
  text: string
): Promise<VibraComment> {
  const commentId = makeId('cmt');
  const cleanText = text.trim().slice(0, 1000);
  if (!cleanText) throw new Error('Comment cannot be empty.');

  const batch = writeBatch(db);
  batch.set(doc(db, 'posts', post.id, 'comments', commentId), {
    id: commentId,
    postId: post.id,
    authorId: actor.uid,
    authorUsername: actor.username,
    authorPhoto: actor.photoURL || '',
    text: cleanText,
    likesCount: 0,
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'posts', post.id), {
    commentsCount: post.commentsCount + 1,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    if (post.authorId !== actor.uid) {
      await sendNotification({
        recipientId: post.authorId,
        actor,
        type: 'comment',
        targetId: post.id,
        message: `@${actor.username} commented: "${cleanText.slice(0, 60)}"`,
      });
    }
    return {
      id: commentId,
      postId: post.id,
      authorId: actor.uid,
      authorUsername: actor.username,
      authorPhoto: actor.photoURL || '',
      text: cleanText,
      likesCount: 0,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `posts/${post.id}/comments/${commentId}`);
  }
}

export async function addCommentReply(
  postId: string,
  comment: VibraComment,
  actor: VibraProfile,
  text: string
): Promise<VibraReply> {
  const replyId = makeId('rpl');
  const cleanText = text.trim().slice(0, 1000);
  if (!cleanText) throw new Error('Reply cannot be empty.');

  try {
    await setDoc(doc(db, 'posts', postId, 'comments', comment.id, 'replies', replyId), {
      id: replyId,
      commentId: comment.id,
      postId,
      authorId: actor.uid,
      authorUsername: actor.username,
      authorPhoto: actor.photoURL || '',
      text: cleanText,
      createdAt: serverTimestamp(),
    });
    if (comment.authorId !== actor.uid) {
      await sendNotification({
        recipientId: comment.authorId,
        actor,
        type: 'reply',
        targetId: postId,
        message: `@${actor.username} replied: "${cleanText.slice(0, 60)}"`,
      });
    }
    return {
      id: replyId,
      commentId: comment.id,
      postId,
      authorId: actor.uid,
      authorUsername: actor.username,
      authorPhoto: actor.photoURL || '',
      text: cleanText,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `posts/${postId}/comments/${comment.id}/replies/${replyId}`
    );
  }
}

export async function deletePostComment(
  post: VibraPost,
  commentId: string
): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'posts', post.id, 'comments', commentId));
  batch.update(doc(db, 'posts', post.id), {
    commentsCount: Math.max(0, post.commentsCount - 1),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `posts/${post.id}/comments/${commentId}`);
  }
}

export async function toggleCommentLike(
  postId: string,
  comment: VibraComment,
  uid: string,
  currentlyLiked: boolean
): Promise<boolean> {
  const likeRef = doc(db, 'posts', postId, 'comments', comment.id, 'likes', uid);
  const cmtRef = doc(db, 'posts', postId, 'comments', comment.id);
  const batch = writeBatch(db);

  if (currentlyLiked) {
    batch.delete(likeRef);
    batch.update(cmtRef, { likesCount: Math.max(0, comment.likesCount - 1) });
  } else {
    batch.set(likeRef, { userId: uid, createdAt: serverTimestamp() });
    batch.update(cmtRef, { likesCount: comment.likesCount + 1 });
  }

  try {
    await batch.commit();
    return !currentlyLiked;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `posts/${postId}/comments/${comment.id}/likes/${uid}`);
  }
}

export async function incrementPostShare(post: VibraPost): Promise<void> {
  try {
    await updateDoc(doc(db, 'posts', post.id), {
      sharesCount: post.sharesCount + 1,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `posts/${post.id}`);
  }
}

export async function deleteVibraPost(post: VibraPost): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'posts', post.id));
  if (!post.isDraft) {
    batch.update(doc(db, 'profiles', post.authorId), {
      postsCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `posts/${post.id}`);
  }
}

export async function createVibraStory(params: {
  author: VibraProfile;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  textOverlay: string;
  sticker: string;
  musicTitle: string;
  location: string;
  filterName: string;
  durationSec: number;
  isHighlight: boolean;
  highlightTitle: string;
}): Promise<string> {
  const storyId = makeId('str');
  const expiresAt = Timestamp.fromMillis(Date.now() + 24 * 60 * 60 * 1000);
  try {
    await setDoc(doc(db, 'stories', storyId), {
      id: storyId,
      authorId: params.author.uid,
      authorUsername: params.author.username,
      authorPhoto: params.author.photoURL || '',
      isAuthorPrivate: params.author.isPrivate,
      mediaUrl: params.mediaUrl.slice(0, 500),
      mediaType: params.mediaType,
      textOverlay: params.textOverlay.slice(0, 300),
      sticker: params.sticker.slice(0, 64),
      musicTitle: params.musicTitle.slice(0, 120),
      location: params.location.slice(0, 120),
      filterName: params.filterName.slice(0, 40),
      durationSec: Math.max(3, Math.min(60, Math.round(params.durationSec))),
      isHighlight: params.isHighlight,
      highlightTitle: params.highlightTitle.slice(0, 60),
      mentions: extractMentions(params.textOverlay),
      hashtags: extractHashtags(params.textOverlay),
      expiresAt,
      createdAt: serverTimestamp(),
    });
    return storyId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `stories/${storyId}`);
  }
}

export async function recordStoryView(
  storyId: string,
  viewer: VibraProfile
): Promise<void> {
  try {
    await setDoc(doc(db, 'stories', storyId, 'views', viewer.uid), {
      userId: viewer.uid,
      viewerUsername: viewer.username,
      viewedAt: serverTimestamp(),
    });
  } catch {
    // non-fatal if already viewed
  }
}

export async function reactToStory(
  story: VibraStory,
  actor: VibraProfile,
  emoji: string
): Promise<void> {
  try {
    await setDoc(doc(db, 'stories', story.id, 'reactions', actor.uid), {
      userId: actor.uid,
      emoji: emoji.slice(0, 16),
      createdAt: serverTimestamp(),
    });
    if (story.authorId !== actor.uid) {
      await sendNotification({
        recipientId: story.authorId,
        actor,
        type: 'story',
        targetId: story.id,
        message: `@${actor.username} reacted ${emoji} to your story.`,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `stories/${story.id}/reactions/${actor.uid}`);
  }
}

export async function toggleStoryHighlight(
  story: VibraStory,
  isHighlight: boolean,
  highlightTitle: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'stories', story.id), {
      isHighlight,
      highlightTitle: highlightTitle.trim().slice(0, 60) || 'Highlights',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `stories/${story.id}`);
  }
}

export async function followOrRequestUser(
  actor: VibraProfile,
  target: VibraProfile
): Promise<'following' | 'requested'> {
  const now = serverTimestamp();
  if (target.isPrivate) {
    const reqPath = `follow_requests/${target.uid}/requests/${actor.uid}`;
    try {
      await setDoc(doc(db, 'follow_requests', target.uid, 'requests', actor.uid), {
        requesterUid: actor.uid,
        targetUid: target.uid,
        requesterUsername: actor.username,
        requesterName: actor.fullName,
        requesterPhoto: actor.photoURL || '',
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      });
      await sendNotification({
        recipientId: target.uid,
        actor,
        type: 'follow_request',
        targetId: actor.uid,
        message: `@${actor.username} requested to follow you.`,
      });
      return 'requested';
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, reqPath);
    }
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'followers', target.uid, 'items', actor.uid), {
    followerUid: actor.uid,
    targetUid: target.uid,
    username: actor.username,
    fullName: actor.fullName,
    photoURL: actor.photoURL || '',
    createdAt: now,
  });
  batch.set(doc(db, 'following', actor.uid, 'items', target.uid), {
    followerUid: actor.uid,
    targetUid: target.uid,
    username: target.username,
    fullName: target.fullName,
    photoURL: target.photoURL || '',
    createdAt: now,
  });
  batch.update(doc(db, 'profiles', target.uid), {
    followersCount: target.followersCount + 1,
    updatedAt: now,
  });
  batch.update(doc(db, 'profiles', actor.uid), {
    followingCount: actor.followingCount + 1,
    updatedAt: now,
  });

  try {
    await batch.commit();
    await sendNotification({
      recipientId: target.uid,
      actor,
      type: 'follow',
      targetId: actor.uid,
      message: `@${actor.username} started following you.`,
    });
    return 'following';
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `followers/${target.uid}/items/${actor.uid}`);
  }
}

export async function unfollowUser(
  actor: VibraProfile,
  target: VibraProfile
): Promise<void> {
  const now = serverTimestamp();
  const batch = writeBatch(db);
  batch.delete(doc(db, 'followers', target.uid, 'items', actor.uid));
  batch.delete(doc(db, 'following', actor.uid, 'items', target.uid));
  batch.update(doc(db, 'profiles', target.uid), {
    followersCount: Math.max(0, target.followersCount - 1),
    updatedAt: now,
  });
  batch.update(doc(db, 'profiles', actor.uid), {
    followingCount: Math.max(0, actor.followingCount - 1),
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `followers/${target.uid}/items/${actor.uid}`);
  }
}

export async function respondToFollowRequest(
  owner: VibraProfile,
  req: VibraFollowRequest,
  accept: boolean
): Promise<void> {
  const now = serverTimestamp();
  const batch = writeBatch(db);
  batch.update(
    doc(db, 'follow_requests', owner.uid, 'requests', req.requesterUid),
    {
      status: accept ? 'accepted' : 'declined',
      updatedAt: now,
    }
  );

  if (accept) {
    batch.set(doc(db, 'followers', owner.uid, 'items', req.requesterUid), {
      followerUid: req.requesterUid,
      targetUid: owner.uid,
      username: req.requesterUsername,
      fullName: req.requesterName,
      photoURL: req.requesterPhoto || '',
      createdAt: now,
    });
    batch.set(doc(db, 'following', req.requesterUid, 'items', owner.uid), {
      followerUid: req.requesterUid,
      targetUid: owner.uid,
      username: owner.username,
      fullName: owner.fullName,
      photoURL: owner.photoURL || '',
      createdAt: now,
    });
    batch.update(doc(db, 'profiles', owner.uid), {
      followersCount: owner.followersCount + 1,
      updatedAt: now,
    });
  }

  try {
    await batch.commit();
    if (accept) {
      await sendNotification({
        recipientId: req.requesterUid,
        actor: owner,
        type: 'follow',
        targetId: owner.uid,
        message: `@${owner.username} accepted your follow request.`,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `follow_requests/${owner.uid}/requests/${req.requesterUid}`);
  }
}

export async function removeFollowerEdge(
  owner: VibraProfile,
  followerUid: string
): Promise<void> {
  const now = serverTimestamp();
  const batch = writeBatch(db);
  batch.delete(doc(db, 'followers', owner.uid, 'items', followerUid));
  batch.delete(doc(db, 'following', followerUid, 'items', owner.uid));
  batch.update(doc(db, 'profiles', owner.uid), {
    followersCount: Math.max(0, owner.followersCount - 1),
    updatedAt: now,
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `followers/${owner.uid}/items/${followerUid}`);
  }
}

export async function savePostToCollection(
  uid: string,
  post: VibraPost,
  collectionId: string
): Promise<void> {
  const batch = writeBatch(db);
  batch.set(doc(db, 'saved_posts', uid, 'items', post.id), {
    postId: post.id,
    ownerId: uid,
    collectionId,
    savedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'posts', post.id), {
    savesCount: post.savesCount + 1,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `saved_posts/${uid}/items/${post.id}`);
  }
}

export async function unsavePost(uid: string, post: VibraPost): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'saved_posts', uid, 'items', post.id));
  batch.update(doc(db, 'posts', post.id), {
    savesCount: Math.max(0, post.savesCount - 1),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `saved_posts/${uid}/items/${post.id}`);
  }
}

export async function createCollection(
  uid: string,
  name: string,
  coverUrl = ''
): Promise<VibraCollection> {
  const colId = makeId('col');
  const now = serverTimestamp();
  const cleanName = name.trim().slice(0, 60) || 'Saved';
  try {
    await setDoc(doc(db, 'collections', uid, 'items', colId), {
      id: colId,
      ownerId: uid,
      name: cleanName,
      coverUrl: coverUrl.slice(0, 500),
      createdAt: now,
      updatedAt: now,
    });
    return {
      id: colId,
      ownerId: uid,
      name: cleanName,
      coverUrl,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `collections/${uid}/items/${colId}`);
  }
}

export async function renameCollection(
  uid: string,
  colId: string,
  name: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'collections', uid, 'items', colId), {
      name: name.trim().slice(0, 60),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `collections/${uid}/items/${colId}`);
  }
}

export async function deleteCollection(uid: string, colId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'collections', uid, 'items', colId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `collections/${uid}/items/${colId}`);
  }
}

export function deterministicConvId(uidA: string, uidB: string): string {
  const sorted = [uidA, uidB].sort();
  return `conv_${sorted[0]}_${sorted[1]}`.slice(0, 128);
}

export async function getOrCreateConversation(
  uidA: string,
  uidB: string
): Promise<VibraConversation> {
  const convId = deterministicConvId(uidA, uidB);
  const convRef = doc(db, 'conversations', convId);
  try {
    const snap = await getDoc(convRef);
    if (snap.exists()) {
      return snap.data() as VibraConversation;
    }
    const now = serverTimestamp();
    const sorted = [uidA, uidB].sort();
    await setDoc(convRef, {
      id: convId,
      participantIds: sorted,
      lastMessage: '',
      lastSenderId: uidA,
      createdAt: now,
      updatedAt: now,
    });
    return {
      id: convId,
      participantIds: sorted,
      lastMessage: '',
      lastSenderId: uidA,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `conversations/${convId}`);
  }
}

export async function sendDirectMessage(params: {
  convId: string;
  sender: VibraProfile;
  recipientUid: string;
  text: string;
  mediaUrl?: string;
  mediaType?: 'text' | 'image' | 'video';
}): Promise<void> {
  const msgId = makeId('msg');
  const now = serverTimestamp();
  const mediaType = params.mediaType || 'text';
  const cleanText = params.text.trim().slice(0, 2000);
  const mediaUrl = (params.mediaUrl || '').slice(0, 500);

  const batch = writeBatch(db);
  batch.set(doc(db, 'conversations', params.convId, 'messages', msgId), {
    id: msgId,
    convId: params.convId,
    senderId: params.sender.uid,
    text: cleanText,
    mediaUrl,
    mediaType,
    seenBy: [params.sender.uid],
    deletedForAll: false,
    createdAt: now,
  });

  const preview =
    cleanText || (mediaType === 'image' ? 'Sent a photo' : 'Sent a video');
  batch.update(doc(db, 'conversations', params.convId), {
    lastMessage: preview.slice(0, 500),
    lastSenderId: params.sender.uid,
    updatedAt: now,
  });

  try {
    await batch.commit();
    await sendNotification({
      recipientId: params.recipientUid,
      actor: params.sender,
      type: 'message',
      targetId: params.convId,
      message: `@${params.sender.username}: ${preview.slice(0, 80)}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `conversations/${params.convId}/messages/${msgId}`);
  }
}

export async function deleteMessageForAll(
  convId: string,
  msgId: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', convId, 'messages', msgId), {
      deletedForAll: true,
      text: '',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `conversations/${convId}/messages/${msgId}`);
  }
}

export async function markMessageSeen(
  convId: string,
  msg: VibraMessage,
  uid: string
): Promise<void> {
  if (msg.seenBy.includes(uid)) return;
  try {
    const next = Array.from(new Set([...msg.seenBy, uid])).slice(0, 2);
    await updateDoc(doc(db, 'conversations', convId, 'messages', msg.id), {
      seenBy: next,
    });
  } catch {
    // ignore transient seen updates
  }
}

export async function blockOrMuteUser(
  actorUid: string,
  target: VibraProfile,
  mode: 'block' | 'mute'
): Promise<void> {
  try {
    await setDoc(doc(db, 'blocked_users', actorUid, 'blocked', target.uid), {
      targetUid: target.uid,
      mode,
      targetUsername: target.username,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `blocked_users/${actorUid}/blocked/${target.uid}`);
  }
}

export async function unblockUser(
  actorUid: string,
  targetUid: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'blocked_users', actorUid, 'blocked', targetUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `blocked_users/${actorUid}/blocked/${targetUid}`);
  }
}

export async function submitSafetyReport(params: {
  reporterId: string;
  targetType: 'user' | 'post' | 'comment' | 'message' | 'problem';
  targetId: string;
  reason: string;
  details: string;
}): Promise<void> {
  const reportId = makeId('rep');
  try {
    await setDoc(doc(db, 'reports', reportId), {
      id: reportId,
      reporterId: params.reporterId,
      targetType: params.targetType,
      targetId: params.targetId.slice(0, 128),
      reason: params.reason.slice(0, 120),
      details: params.details.slice(0, 1500),
      status: 'open',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reports/${reportId}`);
  }
}

export async function submitSupportTicket(params: {
  userId: string;
  category: string;
  subject: string;
  message: string;
}): Promise<void> {
  const ticketId = makeId('tkt');
  try {
    await setDoc(doc(db, 'support_tickets', ticketId), {
      id: ticketId,
      userId: params.userId,
      category: params.category.slice(0, 80),
      subject: params.subject.slice(0, 140),
      message: params.message.slice(0, 2000),
      status: 'open',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `support_tickets/${ticketId}`);
  }
}

export async function markNotificationRead(
  uid: string,
  notifId: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', uid, 'items', notifId), {
      isRead: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${uid}/items/${notifId}`);
  }
}

export async function markAllNotificationsRead(
  uid: string,
  items: VibraNotification[]
): Promise<void> {
  const unread = items.filter((n) => !n.isRead);
  if (unread.length === 0) return;
  const batch = writeBatch(db);
  for (const n of unread.slice(0, 50)) {
    batch.update(doc(db, 'notifications', uid, 'items', n.id), { isRead: true });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${uid}/items`);
  }
}

export async function searchVibraData(searchTerm: string): Promise<{
  users: VibraProfile[];
  hashtags: VibraHashtag[];
  posts: VibraPost[];
}> {
  const qClean = searchTerm.trim().toLowerCase().replace(/^[#@]/, '');
  try {
    const [profilesSnap, tagsSnap, postsSnap] = await Promise.all([
      getDocs(query(collection(db, 'profiles'), limit(40))),
      getDocs(query(collection(db, 'hashtags'), orderBy('postsCount', 'desc'), limit(25))),
      getDocs(
        query(
          collection(db, 'posts'),
          where('isDraft', '==', false),
          where('isAuthorPrivate', '==', false),
          limit(40)
        )
      ),
    ]);

    const allUsers = profilesSnap.docs.map((d) => d.data() as VibraProfile);
    const allTags = tagsSnap.docs.map((d) => d.data() as VibraHashtag);
    const allPosts = postsSnap.docs.map((d) => d.data() as VibraPost);

    if (!qClean) {
      return { users: allUsers, hashtags: allTags, posts: allPosts };
    }

    return {
      users: allUsers.filter(
        (u) =>
          u.username.toLowerCase().includes(qClean) ||
          u.fullName.toLowerCase().includes(qClean)
      ),
      hashtags: allTags.filter((h) => h.tag.toLowerCase().includes(qClean)),
      posts: allPosts.filter(
        (p) =>
          p.caption.toLowerCase().includes(qClean) ||
          p.authorUsername.toLowerCase().includes(qClean) ||
          p.hashtags.some((t) => t.toLowerCase().includes(qClean))
      ),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'explore_search');
  }
}

export async function loadFollowList(
  type: 'followers' | 'following',
  uid: string
): Promise<VibraFollowEdge[]> {
  const path = `${type}/${uid}/items`;
  try {
    const snap = await getDocs(query(collection(db, type, uid, 'items'), limit(50)));
    return snap.docs.map((d) => d.data() as VibraFollowEdge);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function exportAccountDataJson(uid: string): Promise<string> {
  const [profile, priv, settings, savedSnap, postsSnap] = await Promise.all([
    getProfileByUid(uid),
    getUserPrivate(uid),
    getUserSettings(uid),
    getDocs(query(collection(db, 'saved_posts', uid, 'items'), limit(50))),
    getDocs(query(collection(db, 'posts'), where('authorId', '==', uid), limit(50))),
  ]);

  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      uid,
      profile,
      account: priv,
      settings,
      posts: postsSnap.docs.map((d) => d.data()),
      savedPosts: savedSnap.docs.map((d) => d.data()),
    },
    null,
    2
  );
}

export async function setOnlineStatus(uid: string, isOnline: boolean): Promise<void> {
  if (!auth.currentUser) return;
  try {
    await updateDoc(doc(db, 'profiles', uid), {
      isOnline,
      lastSeen: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // ignore offline presence failure
  }
}
