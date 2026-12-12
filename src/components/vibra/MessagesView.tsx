import {
  Ban,
  CheckCheck,
  Flag,
  ImagePlus,
  Loader2,
  MessageSquarePlus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  collection,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { db } from '../../firebase';
import {
  blockOrMuteUser,
  deleteMessageForAll,
  formatVibraTime,
  getOrCreateConversation,
  getProfileByUid,
  markMessageSeen,
  sendDirectMessage,
  uploadMediaFile,
} from '../../vibra/vibraApi';
import type {
  VibraConversation,
  VibraMessage,
  VibraProfile,
} from '../../vibra/types';
import { Avatar } from './Avatar';
import { SafetyReportModal } from './SafetyReportModal';

interface MessagesViewProps {
  currentProfile: VibraProfile;
  initialTargetUid?: string | null;
  blockedIds: Record<string, boolean>;
  onOpenProfile: (uid: string) => void;
}

const QUICK_EMOJIS = ['✨', '❤️', '🔥', '😂', '🙌', '🚀'];

export function MessagesView({
  currentProfile,
  initialTargetUid,
  blockedIds,
  onOpenProfile,
}: MessagesViewProps) {
  const [conversations, setConversations] = useState<VibraConversation[]>([]);
  const [peerProfiles, setPeerProfiles] = useState<Record<string, VibraProfile>>(
    {}
  );
  const [activeConv, setActiveConv] = useState<VibraConversation | null>(null);
  const [messages, setMessages] = useState<VibraMessage[]>([]);
  const [draftText, setDraftText] = useState('');
  const [sending, setSending] = useState(false);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [directoryUsers, setDirectoryUsers] = useState<VibraProfile[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [reportTarget, setReportTarget] = useState<{
    uid: string;
    username: string;
  } | null>(null);

  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const q = query(
      collection(db, 'conversations'),
      where('participantIds', 'array-contains', currentProfile.uid),
      limit(30)
    );
    const unsub = onSnapshot(q, async (snap) => {
      const list = snap.docs.map((d) => d.data() as VibraConversation);
      setConversations(list);

      const updates: Record<string, VibraProfile> = {};
      for (const c of list) {
        const otherId = c.participantIds.find((id) => id !== currentProfile.uid);
        if (otherId && !peerProfiles[otherId]) {
          const p = await getProfileByUid(otherId);
          if (p) updates[otherId] = p;
        }
      }
      if (Object.keys(updates).length > 0) {
        setPeerProfiles((prev) => ({ ...prev, ...updates }));
      }
    });
    return () => unsub();
  }, [currentProfile.uid]);

  useEffect(() => {
    if (!initialTargetUid || initialTargetUid === currentProfile.uid) return;
    getOrCreateConversation(currentProfile.uid, initialTargetUid)
      .then(async (conv) => {
        setActiveConv(conv);
        const p = await getProfileByUid(initialTargetUid);
        if (p) {
          setPeerProfiles((prev) => ({ ...prev, [initialTargetUid]: p }));
        }
      })
      .catch(() => null);
  }, [initialTargetUid, currentProfile.uid]);

  useEffect(() => {
    if (!activeConv) return;
    const q = query(
      collection(db, 'conversations', activeConv.id, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(100)
    );
    const unsub = onSnapshot(q, (snap) => {
      const list = snap.docs.map((d) => d.data() as VibraMessage);
      setMessages(list);
      for (const m of list) {
        if (m.senderId !== currentProfile.uid && !m.seenBy.includes(currentProfile.uid)) {
          void markMessageSeen(activeConv.id, m, currentProfile.uid);
        }
      }
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
    });
    return () => unsub();
  }, [activeConv?.id, currentProfile.uid]);

  const openNewChatModal = async () => {
    setNewChatOpen(true);
    const snap = await getDocs(query(collection(db, 'profiles'), limit(40)));
    setDirectoryUsers(
      snap.docs
        .map((d) => d.data() as VibraProfile)
        .filter((u) => u.uid !== currentProfile.uid && !blockedIds[u.uid])
    );
  };

  const activePeerId = activeConv?.participantIds.find(
    (id) => id !== currentProfile.uid
  );
  const activePeer = activePeerId ? peerProfiles[activePeerId] : undefined;

  const handleSend = async (media?: { url: string; type: 'image' | 'video' }) => {
    if (!activeConv || !activePeerId) return;
    if (!draftText.trim() && !media) return;
    setSending(true);
    try {
      await sendDirectMessage({
        convId: activeConv.id,
        sender: currentProfile,
        recipientUid: activePeerId,
        text: draftText,
        mediaUrl: media?.url,
        mediaType: media?.type || 'text',
      });
      setDraftText('');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-5 sm:px-6">
      <div className="grid grid-cols-1 md:grid-cols-12 h-[78vh] rounded-3xl border border-slate-200 dark:border-white/10 bg-white/90 dark:bg-[#0B0E18]/85 overflow-hidden shadow-2xl">
        {/* Left Conversations List */}
        <div
          className={`md:col-span-4 border-r border-slate-200 dark:border-white/10 flex flex-col min-h-0 ${
            activeConv ? 'hidden md:flex' : 'flex'
          }`}
        >
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 px-4 py-3.5">
            <h1 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Messages
            </h1>
            <button
              type="button"
              onClick={() => void openNewChatModal()}
              aria-label="Start new chat"
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              New
            </button>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-white/5">
            {conversations.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 space-y-2">
                <p>No conversations yet.</p>
                <button
                  type="button"
                  onClick={() => void openNewChatModal()}
                  className="text-cyan-500 font-semibold hover:underline cursor-pointer"
                >
                  Message a VIBRA creator
                </button>
              </div>
            ) : (
              conversations.map((c) => {
                const peerId =
                  c.participantIds.find((id) => id !== currentProfile.uid) || '';
                if (blockedIds[peerId]) return null;
                const peer = peerProfiles[peerId];
                const isSelected = activeConv?.id === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setActiveConv(c)}
                    className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-cyan-500/10'
                        : 'hover:bg-slate-50 dark:hover:bg-white/5'
                    }`}
                  >
                    <Avatar
                      src={peer?.photoURL}
                      name={peer?.fullName || 'User'}
                      size="md"
                      isOnline={peer?.isOnline}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {peer?.fullName || 'VIBRA Member'}
                        </span>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {formatVibraTime(c.updatedAt)}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {c.lastMessage || 'Start chatting...'}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Chat Thread */}
        <div
          className={`md:col-span-8 flex flex-col min-h-0 ${
            activeConv ? 'flex' : 'hidden md:flex'
          }`}
        >
          {!activeConv ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
              <MessageSquarePlus className="h-10 w-10 text-cyan-400" />
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                VIBRA Direct Messages
              </h2>
              <p className="text-xs text-slate-500 max-w-xs">
                Real-time encrypted-in-transit messaging with photos, videos,
                seen indicators, and instant notifications.
              </p>
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-white/10 px-4 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setActiveConv(null)}
                    className="md:hidden text-xs font-semibold text-cyan-500 cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={() => activePeerId && onOpenProfile(activePeerId)}
                    className="flex items-center gap-2.5 text-left cursor-pointer"
                  >
                    <Avatar
                      src={activePeer?.photoURL}
                      name={activePeer?.fullName || 'User'}
                      size="sm"
                      isOnline={activePeer?.isOnline}
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        {activePeer?.fullName || 'VIBRA User'}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {activePeer?.isOnline
                          ? 'Active now'
                          : activePeer
                          ? `@${activePeer.username}`
                          : ''}
                      </div>
                    </div>
                  </button>
                </div>

                {activePeer && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setReportTarget({
                          uid: activePeer.uid,
                          username: activePeer.username,
                        })
                      }
                      title="Report user"
                      className="rounded-lg p-2 text-slate-400 hover:text-rose-400 cursor-pointer"
                    >
                      <Flag className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await blockOrMuteUser(
                          currentProfile.uid,
                          activePeer,
                          'block'
                        );
                        setActiveConv(null);
                      }}
                      title="Block user"
                      className="rounded-lg p-2 text-slate-400 hover:text-rose-400 cursor-pointer"
                    >
                      <Ban className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>

              {/* Messages */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {messages.map((m) => {
                  const mine = m.senderId === currentProfile.uid;
                  const seenByOther =
                    mine && activePeerId && m.seenBy.includes(activePeerId);

                  return (
                    <div
                      key={m.id}
                      className={`flex ${mine ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`group max-w-[78%] rounded-2xl px-3.5 py-2.5 text-xs space-y-1.5 ${
                          mine
                            ? 'bg-gradient-to-r from-cyan-600 to-violet-600 text-white'
                            : 'bg-slate-100 dark:bg-white/10 text-slate-900 dark:text-white'
                        }`}
                      >
                        {m.deletedForAll ? (
                          <span className="italic opacity-70">
                            Message deleted
                          </span>
                        ) : (
                          <>
                            {m.mediaUrl && m.mediaType === 'image' && (
                              <img
                                src={m.mediaUrl}
                                alt="Chat attachment"
                                className="rounded-xl max-h-56 object-cover"
                              />
                            )}
                            {m.mediaUrl && m.mediaType === 'video' && (
                              <video
                                src={m.mediaUrl}
                                controls
                                className="rounded-xl max-h-56"
                              />
                            )}
                            {m.text && (
                              <p className="leading-relaxed whitespace-pre-wrap">
                                {m.text}
                              </p>
                            )}
                          </>
                        )}

                        <div className="flex items-center justify-end gap-1.5 text-[10px] opacity-75">
                          <span>{formatVibraTime(m.createdAt)}</span>
                          {mine && (
                            <CheckCheck
                              className={`h-3 w-3 ${
                                seenByOther ? 'text-cyan-200' : 'opacity-60'
                              }`}
                            />
                          )}
                          {mine && !m.deletedForAll && (
                            <button
                              type="button"
                              aria-label="Delete message"
                              onClick={() =>
                                void deleteMessageForAll(activeConv.id, m.id)
                              }
                              className="opacity-0 group-hover:opacity-100 hover:text-rose-200 cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
                <div ref={bottomRef} />
              </div>

              {/* Composer */}
              <div className="border-t border-slate-200 dark:border-white/10 p-3 space-y-2">
                <div className="flex items-center gap-1.5 px-1">
                  {QUICK_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => setDraftText((t) => `${t}${em}`)}
                      className="rounded-lg px-1.5 py-0.5 text-sm hover:bg-white/10 cursor-pointer"
                    >
                      {em}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    ref={mediaInputRef}
                    type="file"
                    accept="image/*,video/mp4,video/quicktime,video/webm"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setSending(true);
                      try {
                        const up = await uploadMediaFile(f);
                        await handleSend({
                          url: up.url,
                          type: up.mediaType,
                        });
                      } finally {
                        setSending(false);
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => mediaInputRef.current?.click()}
                    aria-label="Send photo or video"
                    className="rounded-xl border border-slate-200 dark:border-white/15 p-2.5 text-slate-500 dark:text-slate-300 hover:border-cyan-400 cursor-pointer"
                  >
                    <ImagePlus className="h-4 w-4" />
                  </button>

                  <input
                    type="text"
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleSend();
                    }}
                    placeholder="Write a message..."
                    className="flex-1 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/45 px-3.5 py-2.5 text-xs text-slate-900 dark:text-white focus:border-cyan-400 focus:outline-none"
                  />

                  <button
                    type="button"
                    disabled={sending || !draftText.trim()}
                    onClick={() => void handleSend()}
                    className="inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
                  >
                    {sending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* New Chat Directory Modal */}
      {newChatOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-white dark:bg-[#0B0E18] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Start New Chat
              </h3>
              <button
                type="button"
                onClick={() => setNewChatOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search username or name..."
              className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/45 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />

            <div className="max-h-64 overflow-y-auto space-y-2">
              {directoryUsers
                .filter(
                  (u) =>
                    u.username.includes(userSearch.toLowerCase()) ||
                    u.fullName.toLowerCase().includes(userSearch.toLowerCase())
                )
                .map((u) => (
                  <button
                    key={u.uid}
                    type="button"
                    onClick={async () => {
                      const conv = await getOrCreateConversation(
                        currentProfile.uid,
                        u.uid
                      );
                      setPeerProfiles((prev) => ({ ...prev, [u.uid]: u }));
                      setActiveConv(conv);
                      setNewChatOpen(false);
                    }}
                    className="flex w-full items-center gap-3 rounded-xl border border-slate-200 dark:border-white/10 p-2.5 text-left hover:border-cyan-400 cursor-pointer"
                  >
                    <Avatar src={u.photoURL} name={u.fullName} size="sm" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {u.fullName}
                      </div>
                      <div className="text-[11px] font-mono text-cyan-500">
                        @{u.username}
                      </div>
                    </div>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {reportTarget && (
        <SafetyReportModal
          reporterId={currentProfile.uid}
          targetType="user"
          targetId={reportTarget.uid}
          targetLabel={`@${reportTarget.username}`}
          onClose={() => setReportTarget(null)}
        />
      )}
    </div>
  );
}
