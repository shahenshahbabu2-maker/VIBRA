import {
  Bell,
  CheckCheck,
  Heart,
  MessageCircle,
  MessageSquare,
  ShieldAlert,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import {
  formatVibraTime,
  markAllNotificationsRead,
  markNotificationRead,
  respondToFollowRequest,
} from '../../vibra/vibraApi';
import type {
  VibraFollowRequest,
  VibraNotification,
  VibraProfile,
} from '../../vibra/types';
import { Avatar } from './Avatar';

interface NotificationsViewProps {
  currentProfile: VibraProfile;
  notifications: VibraNotification[];
  onOpenProfile: (uid: string) => void;
  onOpenMessages: (uid: string) => void;
}

export function NotificationsView({
  currentProfile,
  notifications,
  onOpenProfile,
  onOpenMessages,
}: NotificationsViewProps) {
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const renderIcon = (type: VibraNotification['type']) => {
    switch (type) {
      case 'like':
        return <Heart className="h-4 w-4 text-rose-500" />;
      case 'comment':
      case 'reply':
      case 'mention':
        return <MessageCircle className="h-4 w-4 text-cyan-400" />;
      case 'follow':
      case 'follow_request':
        return <UserPlus className="h-4 w-4 text-violet-400" />;
      case 'message':
        return <MessageSquare className="h-4 w-4 text-sky-400" />;
      case 'security':
        return <ShieldAlert className="h-4 w-4 text-amber-400" />;
      default:
        return <Sparkles className="h-4 w-4 text-cyan-400" />;
    }
  };

  const handleFollowRequestAction = async (
    notif: VibraNotification,
    accept: boolean
  ) => {
    const reqSnap = await getDoc(
      doc(db, 'follow_requests', currentProfile.uid, 'requests', notif.actorId)
    );
    if (reqSnap.exists()) {
      await respondToFollowRequest(
        currentProfile,
        reqSnap.data() as VibraFollowRequest,
        accept
      );
    }
    await markNotificationRead(currentProfile.uid, notif.id);
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-6 sm:px-6 space-y-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Notifications
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {unreadCount} unread activity alerts
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={() =>
              void markAllNotificationsRead(currentProfile.uid, notifications)
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 px-3.5 py-2 text-xs font-semibold text-cyan-500 hover:border-cyan-400 cursor-pointer"
          >
            <CheckCheck className="h-4 w-4" />
            Mark All Read
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white/90 dark:bg-[#0B0E18]/85 p-12 text-center space-y-2">
          <Bell className="h-9 w-9 text-cyan-400 mx-auto" />
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            You&apos;re all caught up
          </p>
          <p className="text-xs text-slate-500">
            Likes, comments, follows, story reactions, and messages will show up
            here in real time.
          </p>
        </div>
      ) : (
        <div className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white/90 dark:bg-[#0B0E18]/85 divide-y divide-slate-100 dark:divide-white/5 overflow-hidden">
          {notifications.map((n) => (
            <div
              key={n.id}
              className={`flex items-center justify-between gap-3 px-4 py-3.5 transition-colors ${
                n.isRead ? '' : 'bg-cyan-500/5'
              }`}
            >
              <button
                type="button"
                onClick={async () => {
                  if (!n.isRead) {
                    await markNotificationRead(currentProfile.uid, n.id);
                  }
                  if (n.type === 'message') {
                    onOpenMessages(n.actorId);
                  } else {
                    onOpenProfile(n.actorId);
                  }
                }}
                className="flex items-center gap-3 text-left min-w-0 flex-1 cursor-pointer"
              >
                <div className="relative shrink-0">
                  <Avatar
                    src={n.actorPhoto}
                    name={n.actorUsername}
                    size="sm"
                  />
                  <span className="absolute -bottom-1 -right-1 rounded-full bg-white dark:bg-[#0B0E18] p-0.5">
                    {renderIcon(n.type)}
                  </span>
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-slate-800 dark:text-slate-100 leading-snug">
                    {n.message}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {formatVibraTime(n.createdAt)}
                  </p>
                </div>
              </button>

              <div className="flex items-center gap-2 shrink-0">
                {n.type === 'follow_request' && !n.isRead && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleFollowRequestAction(n, true)}
                      className="rounded-lg bg-gradient-to-r from-cyan-500 to-violet-600 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleFollowRequestAction(n, false)}
                      className="rounded-lg border border-slate-300 dark:border-white/15 px-2.5 py-1 text-[11px] text-slate-400 cursor-pointer"
                    >
                      Decline
                    </button>
                  </>
                )}
                {!n.isRead && (
                  <span className="h-2 w-2 rounded-full bg-cyan-400" />
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
