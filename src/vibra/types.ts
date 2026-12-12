export type ThemeMode = 'dark' | 'light' | 'system';

export type VibraRoute =
  | 'home'
  | 'explore'
  | 'create'
  | 'reels'
  | 'profile'
  | 'messages'
  | 'notifications'
  | 'saved'
  | 'settings'
  | 'help'
  | 'hashtag';

export interface VibraProfile {
  uid: string;
  fullName: string;
  username: string;
  bio: string;
  website: string;
  photoURL: string;
  isPrivate: boolean;
  isVerified: boolean;
  followersCount: number;
  followingCount: number;
  postsCount: number;
  isOnline: boolean;
  lastSeen?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VibraUserPrivate {
  uid: string;
  fullName: string;
  username: string;
  email: string;
  phone: string;
  dob: string;
  loginProvider: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VibraSettings {
  uid: string;
  isPrivate: boolean;
  whoCanFollow: 'everyone' | 'approval';
  whoCanMessage: 'everyone' | 'followers' | 'nobody';
  storyPrivacy: 'everyone' | 'followers' | 'close_friends';
  notifyLikes: boolean;
  notifyComments: boolean;
  notifyFollowers: boolean;
  notifyMessages: boolean;
  notifyStories: boolean;
  themeMode: ThemeMode;
  updatedAt?: unknown;
}

export interface MediaItem {
  url: string;
  type: 'image' | 'video';
  alt?: string;
}

export interface VibraPost {
  id: string;
  authorId: string;
  authorUsername: string;
  authorName: string;
  authorPhoto: string;
  isAuthorPrivate: boolean;
  caption: string;
  location: string;
  altText: string;
  mediaType: 'image' | 'carousel' | 'video' | 'reel';
  mediaItems: MediaItem[];
  hashtags: string[];
  mentions: string[];
  taggedUsers: string[];
  audioTitle: string;
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  savesCount: number;
  isDraft: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VibraComment {
  id: string;
  postId: string;
  authorId: string;
  authorUsername: string;
  authorPhoto: string;
  text: string;
  likesCount: number;
  createdAt?: unknown;
}

export interface VibraReply {
  id: string;
  commentId: string;
  postId: string;
  authorId: string;
  authorUsername: string;
  authorPhoto: string;
  text: string;
  createdAt?: unknown;
}

export interface VibraStory {
  id: string;
  authorId: string;
  authorUsername: string;
  authorPhoto: string;
  isAuthorPrivate: boolean;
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
  mentions: string[];
  hashtags: string[];
  expiresAt?: unknown;
  createdAt?: unknown;
}

export interface VibraFollowEdge {
  followerUid: string;
  targetUid: string;
  username: string;
  fullName: string;
  photoURL: string;
  createdAt?: unknown;
}

export interface VibraFollowRequest {
  requesterUid: string;
  targetUid: string;
  requesterUsername: string;
  requesterName: string;
  requesterPhoto: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VibraCollection {
  id: string;
  ownerId: string;
  name: string;
  coverUrl: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VibraSavedPost {
  postId: string;
  ownerId: string;
  collectionId: string;
  savedAt?: unknown;
}

export interface VibraNotification {
  id: string;
  recipientId: string;
  actorId: string;
  actorUsername: string;
  actorPhoto: string;
  type:
    | 'follow'
    | 'follow_request'
    | 'like'
    | 'comment'
    | 'reply'
    | 'mention'
    | 'story'
    | 'message'
    | 'security';
  targetId: string;
  message: string;
  isRead: boolean;
  createdAt?: unknown;
}

export interface VibraConversation {
  id: string;
  participantIds: string[];
  lastMessage: string;
  lastSenderId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VibraMessage {
  id: string;
  convId: string;
  senderId: string;
  text: string;
  mediaUrl: string;
  mediaType: 'text' | 'image' | 'video';
  seenBy: string[];
  deletedForAll: boolean;
  createdAt?: unknown;
}

export interface VibraHashtag {
  tag: string;
  postsCount: number;
  lastUsedAt?: unknown;
}

export interface VibraBlockedUser {
  targetUid: string;
  mode: 'block' | 'mute';
  targetUsername: string;
  createdAt?: unknown;
}
