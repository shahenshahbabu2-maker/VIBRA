import {
  Check,
  Copy,
  Loader2,
  Send,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { db } from '../../firebase';
import {
  createVibraPost,
  getOrCreateConversation,
  incrementPostShare,
  sendDirectMessage,
} from '../../vibra/vibraApi';
import type { VibraPost, VibraProfile } from '../../vibra/types';
import { Avatar } from './Avatar';

interface ShareModalProps {
  post: VibraPost;
  currentProfile: VibraProfile;
  onClose: () => void;
  onShared?: () => void;
}

export function ShareModal({
  post,
  currentProfile,
  onClose,
  onShared,
}: ShareModalProps) {
  const [users, setUsers] = useState<VibraProfile[]>([]);
  const [search, setSearch] = useState('');
  const [copied, setCopied] = useState(false);
  const [sentTo, setSentTo] = useState<Record<string, boolean>>({});
  const [sendingUid, setSendingUid] = useState<string | null>(null);
  const [reposting, setReposting] = useState(false);
  const [reposted, setReposted] = useState(false);

  const shareUrl = `${window.location.origin}/?post=${encodeURIComponent(post.id)}`;

  useEffect(() => {
    getDocs(query(collection(db, 'profiles'), limit(25)))
      .then((snap) => {
        const list = snap.docs
          .map((d) => d.data() as VibraProfile)
          .filter((p) => p.uid !== currentProfile.uid);
        setUsers(list);
      })
      .catch(() => null);
  }, [currentProfile.uid]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      await incrementPostShare(post);
      onShared?.();
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard denial
    }
  };

  const handleDeviceShare = async () => {
    if (!navigator.share) return;
    try {
      await navigator.share({
        title: `VIBRA post by @${post.authorUsername}`,
        text: post.caption.slice(0, 140),
        url: shareUrl,
      });
      await incrementPostShare(post);
      onShared?.();
    } catch {
      // user cancelled share sheet
    }
  };

  const handleSendToUser = async (target: VibraProfile) => {
    setSendingUid(target.uid);
    try {
      const conv = await getOrCreateConversation(currentProfile.uid, target.uid);
      const mediaPreview = post.mediaItems[0];
      await sendDirectMessage({
        convId: conv.id,
        sender: currentProfile,
        recipientUid: target.uid,
        text: `Shared @${post.authorUsername}'s post: "${post.caption.slice(
          0,
          90
        )}" (${shareUrl})`,
        mediaUrl: mediaPreview?.url || '',
        mediaType: mediaPreview?.type || 'text',
      });
      await incrementPostShare(post);
      setSentTo((prev) => ({ ...prev, [target.uid]: true }));
      onShared?.();
    } finally {
      setSendingUid(null);
    }
  };

  const handleRepostToVibra = async () => {
    setReposting(true);
    try {
      await createVibraPost({
        author: currentProfile,
        caption: `Shared from @${post.authorUsername}: ${post.caption}`.slice(
          0,
          2000
        ),
        location: post.location,
        altText: post.altText,
        mediaType: post.mediaType,
        mediaItems: post.mediaItems,
        taggedUsers: [post.authorUsername],
        audioTitle: post.audioTitle,
        isDraft: false,
      });
      await incrementPostShare(post);
      setReposted(true);
      onShared?.();
    } finally {
      setReposting(false);
    }
  };

  const filtered = users.filter(
    (u) =>
      u.username.toLowerCase().includes(search.toLowerCase()) ||
      u.fullName.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Share post"
    >
      <div className="w-full max-w-md rounded-2xl border border-white/15 bg-white dark:bg-[#0B0E18] p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 pb-3">
          <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Share Post
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Quick Actions */}
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={handleRepostToVibra}
            disabled={reposting || reposted}
            className="flex flex-col items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 p-3 text-xs font-semibold text-slate-800 dark:text-white hover:border-cyan-400/40 cursor-pointer disabled:opacity-60"
          >
            {reposting ? (
              <Loader2 className="h-4 w-4 animate-spin text-cyan-400" />
            ) : reposted ? (
              <Check className="h-4 w-4 text-emerald-400" />
            ) : (
              <Sparkles className="h-4 w-4 text-cyan-400" />
            )}
            <span>{reposted ? 'Shared!' : 'Share to VIBRA'}</span>
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="flex flex-col items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 p-3 text-xs font-semibold text-slate-800 dark:text-white hover:border-cyan-400/40 cursor-pointer"
          >
            {copied ? (
              <Check className="h-4 w-4 text-emerald-400" />
            ) : (
              <Copy className="h-4 w-4 text-violet-400" />
            )}
            <span>{copied ? 'Copied!' : 'Copy Link'}</span>
          </button>

          <button
            type="button"
            disabled={!navigator.share}
            onClick={handleDeviceShare}
            className="flex flex-col items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 p-3 text-xs font-semibold text-slate-800 dark:text-white hover:border-cyan-400/40 disabled:opacity-40 cursor-pointer"
          >
            <Share2 className="h-4 w-4 text-sky-400" />
            <span>More Apps</span>
          </button>
        </div>

        {/* Send to VIBRA Users */}
        <div className="space-y-2.5 pt-1">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Send directly to VIBRA user..."
            className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/40 px-3.5 py-2 text-xs text-slate-900 dark:text-white focus:border-cyan-400 focus:outline-none"
          />

          <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
            {filtered.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-4">
                No matching VIBRA users found yet.
              </p>
            ) : (
              filtered.map((u) => (
                <div
                  key={u.uid}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-white/10 px-3 py-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar src={u.photoURL} name={u.fullName} size="sm" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {u.fullName}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 truncate">
                        @{u.username}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={sendingUid === u.uid || sentTo[u.uid]}
                    onClick={() => handleSendToUser(u)}
                    className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                      sentTo[u.uid]
                        ? 'bg-emerald-500/20 text-emerald-400'
                        : 'bg-gradient-to-r from-cyan-500 to-violet-600 text-white'
                    }`}
                  >
                    {sendingUid === u.uid ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : sentTo[u.uid] ? (
                      'Sent'
                    ) : (
                      <>
                        <Send className="h-3 w-3" />
                        Send
                      </>
                    )}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
