import {
  AlertTriangle,
  Archive,
  Bell,
  CheckCircle2,
  Download,
  HelpCircle,
  KeyRound,
  LifeBuoy,
  Lock,
  LogOut,
  Monitor,
  Moon,
  Search,
  Shield,
  Sun,
  Trash2,
  UserCheck,
  UserX,
} from 'lucide-react';
import {
  deleteUser,
  sendEmailVerification,
  sendPasswordResetEmail,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  where,
} from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { auth, db } from '../../firebase';
import {
  exportAccountDataJson,
  submitSupportTicket,
  unblockUser,
  updateUserSettings,
} from '../../vibra/vibraApi';
import type {
  ThemeMode,
  VibraBlockedUser,
  VibraProfile,
  VibraSettings,
  VibraUserPrivate,
} from '../../vibra/types';
import { SafetyReportModal } from './SafetyReportModal';

interface VibraSettingsViewProps {
  currentProfile: VibraProfile;
  userPrivate: VibraUserPrivate | null;
  settings: VibraSettings;
  blockedUsers: VibraBlockedUser[];
  onSettingsChanged: (next: VibraSettings) => void;
  onEditProfile: () => void;
}

export function VibraSettingsView({
  currentProfile,
  userPrivate,
  settings,
  blockedUsers,
  onSettingsChanged,
  onEditProfile,
}: VibraSettingsViewProps) {
  const [localSettings, setLocalSettings] = useState<VibraSettings>(settings);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);

  useEffect(() => {
    setLocalSettings(settings);
  }, [settings]);

  const persistSettings = async (next: VibraSettings) => {
    setLocalSettings(next);
    onSettingsChanged(next);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const { uid: _u, updatedAt: _t, ...payload } = next;
      await updateUserSettings(currentProfile.uid, payload);
      setStatusMsg('Settings saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save settings.');
    }
  };

  const handleDownloadAccountData = async () => {
    const json = await exportAccountDataJson(currentProfile.uid);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vibra-account-${currentProfile.username}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDeleteAccount = async () => {
    setDeletingAccount(true);
    setErrorMsg(null);
    try {
      const uid = currentProfile.uid;
      await Promise.all([
        deleteDoc(doc(db, 'users', uid)).catch(() => null),
        deleteDoc(doc(db, 'settings', uid)).catch(() => null),
        deleteDoc(doc(db, 'usernames', currentProfile.username)).catch(() => null),
      ]);
      if (auth.currentUser) {
        await deleteUser(auth.currentUser);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Re-authenticate first before permanently deleting your account.'
      );
      setDeletingAccount(false);
      setConfirmDeleteOpen(false);
    }
  };

  const authUser = auth.currentUser;

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
          Settings &amp; Privacy
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Control account security, privacy, appearance, notifications, and data exports.
        </p>
      </div>

      {statusMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-500">
          <CheckCircle2 className="h-4 w-4" />
          <span>{statusMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-rose-500">
          <AlertTriangle className="h-4 w-4" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Account */}
      <section className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white/90 dark:bg-[#0B0E18]/85 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-cyan-400" />
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Account
            </h2>
          </div>
          <button
            type="button"
            onClick={onEditProfile}
            className="text-xs font-semibold text-cyan-500 hover:underline cursor-pointer"
          >
            Edit Profile &amp; Username
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-2xl border border-slate-200 dark:border-white/10 p-3">
            <div className="text-slate-400">Username</div>
            <div className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5">
              @{currentProfile.username}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-white/10 p-3">
            <div className="text-slate-400">Email</div>
            <div className="font-semibold text-slate-900 dark:text-white mt-0.5 truncate">
              {userPrivate?.email || authUser?.email || 'Not linked'}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-white/10 p-3">
            <div className="text-slate-400">Phone</div>
            <div className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5">
              {userPrivate?.phone || authUser?.phoneNumber || 'Not linked'}
            </div>
          </div>
        </div>
      </section>

      {/* Appearance */}
      <section className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white/90 dark:bg-[#0B0E18]/85 p-5 space-y-3">
        <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
          Appearance
        </h2>
        <div className="grid grid-cols-3 gap-3">
          {(
            [
              { id: 'dark', label: 'Dark Mode', icon: Moon },
              { id: 'light', label: 'Light Mode', icon: Sun },
              { id: 'system', label: 'System', icon: Monitor },
            ] as Array<{ id: ThemeMode; label: string; icon: typeof Moon }>
          ).map((mode) => {
            const Icon = mode.icon;
            const active = localSettings.themeMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() =>
                  void persistSettings({ ...localSettings, themeMode: mode.id })
                }
                className={`flex items-center justify-center gap-2 rounded-2xl border py-3 text-xs font-semibold cursor-pointer transition-colors ${
                  active
                    ? 'border-cyan-400 bg-cyan-500/15 text-cyan-400'
                    : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Icon className="h-4 w-4" />
                {mode.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Privacy & Blocked Users */}
      <section className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white/90 dark:bg-[#0B0E18]/85 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Lock className="h-4 w-4 text-violet-400" />
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Privacy
          </h2>
        </div>

        <label className="flex items-center justify-between rounded-2xl border border-slate-200 dark:border-white/10 p-3.5 text-xs cursor-pointer">
          <div>
            <div className="font-semibold text-slate-900 dark:text-white">
              Private Account
            </div>
            <div className="text-slate-500">
              Require approval before others follow you and view your posts
            </div>
          </div>
          <input
            type="checkbox"
            checked={localSettings.isPrivate}
            onChange={(e) =>
              void persistSettings({
                ...localSettings,
                isPrivate: e.target.checked,
              })
            }
            className="h-4 w-4 accent-cyan-400"
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="space-y-1">
            <label className="font-medium text-slate-500">Who can follow</label>
            <select
              value={localSettings.whoCanFollow}
              onChange={(e) =>
                void persistSettings({
                  ...localSettings,
                  whoCanFollow: e.target.value as 'everyone' | 'approval',
                })
              }
              className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/45 px-3 py-2 text-slate-900 dark:text-white"
            >
              <option value="everyone">Everyone</option>
              <option value="approval">Approval Only</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="font-medium text-slate-500">Who can message</label>
            <select
              value={localSettings.whoCanMessage}
              onChange={(e) =>
                void persistSettings({
                  ...localSettings,
                  whoCanMessage: e.target.value as
                    | 'everyone'
                    | 'followers'
                    | 'nobody',
                })
              }
              className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/45 px-3 py-2 text-slate-900 dark:text-white"
            >
              <option value="everyone">Everyone</option>
              <option value="followers">Followers Only</option>
              <option value="nobody">Nobody</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="font-medium text-slate-500">Story privacy</label>
            <select
              value={localSettings.storyPrivacy}
              onChange={(e) =>
                void persistSettings({
                  ...localSettings,
                  storyPrivacy: e.target.value as
                    | 'everyone'
                    | 'followers'
                    | 'close_friends',
                })
              }
              className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/45 px-3 py-2 text-slate-900 dark:text-white"
            >
              <option value="everyone">Everyone</option>
              <option value="followers">Followers</option>
              <option value="close_friends">Close Friends</option>
            </select>
          </div>
        </div>

        {/* Blocked & Muted Users */}
        <div className="pt-2 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <UserX className="h-3.5 w-3.5 text-rose-400" />
            Blocked &amp; Muted Users ({blockedUsers.length})
          </div>
          {blockedUsers.length === 0 ? (
            <p className="text-xs text-slate-500">No blocked or muted accounts.</p>
          ) : (
            <div className="space-y-2">
              {blockedUsers.map((b) => (
                <div
                  key={b.targetUid}
                  className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-white/10 px-3 py-2 text-xs"
                >
                  <span>
                    @{b.targetUsername}{' '}
                    <span className="text-slate-400">({b.mode})</span>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void unblockUser(currentProfile.uid, b.targetUid)
                    }
                    className="text-cyan-500 font-semibold hover:underline cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Notifications */}
      <section className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white/90 dark:bg-[#0B0E18]/85 p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Bell className="h-4 w-4 text-cyan-400" />
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Notification Preferences
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          {(
            [
              { key: 'notifyLikes', label: 'Likes & Reactions' },
              { key: 'notifyComments', label: 'Comments & Replies' },
              { key: 'notifyFollowers', label: 'New Followers & Requests' },
              { key: 'notifyMessages', label: 'Direct Messages' },
              { key: 'notifyStories', label: 'Story Mentions & Replies' },
            ] as const
          ).map((item) => (
            <label
              key={item.key}
              className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-white/10 px-3.5 py-2.5 cursor-pointer"
            >
              <span className="font-medium text-slate-800 dark:text-slate-200">
                {item.label}
              </span>
              <input
                type="checkbox"
                checked={localSettings[item.key]}
                onChange={(e) =>
                  void persistSettings({
                    ...localSettings,
                    [item.key]: e.target.checked,
                  })
                }
                className="h-4 w-4 accent-cyan-400"
              />
            </label>
          ))}
        </div>
      </section>

      {/* Security & Verification Setup */}
      <section className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white/90 dark:bg-[#0B0E18]/85 p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-emerald-400" />
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Security &amp; Authentication Status
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="rounded-xl border border-slate-200 dark:border-white/10 px-3 py-2">
            Session:{' '}
            <strong className="text-emerald-400">
              {authUser?.emailVerified || authUser?.phoneNumber
                ? 'Verified Active Session'
                : 'Unverified'}
            </strong>
          </span>

          {authUser?.email && !authUser.emailVerified && (
            <button
              type="button"
              onClick={async () => {
                await sendEmailVerification(authUser);
                setStatusMsg('Verification email sent!');
              }}
              className="rounded-xl bg-cyan-500/15 px-3 py-2 font-semibold text-cyan-400 cursor-pointer"
            >
              Resend Email Verification
            </button>
          )}

          {authUser?.email && (
            <button
              type="button"
              onClick={async () => {
                if (!authUser.email) return;
                await sendPasswordResetEmail(auth, authUser.email);
                setStatusMsg(`Password reset email sent to ${authUser.email}.`);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 px-3 py-2 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <KeyRound className="h-3.5 w-3.5" />
              Reset Password via Email
            </button>
          )}

          <button
            type="button"
            onClick={() => void signOut(auth)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 px-3 py-2 font-semibold text-rose-400 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>

        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
          To enable real Phone SMS OTP and Email/Password sign-in across all
          devices, ensure <strong>Phone</strong> and <strong>Email/Password</strong>{' '}
          providers are enabled in Firebase Console → Authentication → Sign-in
          method for your provisioned project.
        </p>
      </section>

      {/* Data, Project ZIP & Danger Zone */}
      <section className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white/90 dark:bg-[#0B0E18]/85 p-5 space-y-4">
        <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
          Data &amp; Source Export
        </h2>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void handleDownloadAccountData()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/15 px-4 py-2.5 text-xs font-semibold text-slate-800 dark:text-white hover:border-cyan-400 cursor-pointer"
          >
            <Download className="h-4 w-4 text-cyan-400" />
            Download Account Data (JSON)
          </button>

          <a
            href="/api/project-zip"
            download="vibra-project.zip"
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 px-4 py-2.5 text-xs font-semibold text-white"
          >
            <Archive className="h-4 w-4" />
            Download Complete Project ZIP
          </a>

          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-rose-400 cursor-pointer ml-auto"
          >
            <Trash2 className="h-4 w-4" />
            Delete Account
          </button>
        </div>
      </section>

      {confirmDeleteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl border border-rose-500/30 bg-[#0B0E18] p-6 space-y-4 text-white">
            <h3 className="font-display text-lg font-bold text-rose-400">
              Permanently Delete Account?
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              This removes your VIBRA credentials, private settings, username
              claim (@{currentProfile.username}), and signs you out permanently.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingAccount}
                onClick={() => void handleDeleteAccount()}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                {deletingAccount ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface HelpCenterViewProps {
  currentProfile: VibraProfile;
}

const HELP_ARTICLES = [
  {
    q: 'How do Phone OTP and Email Verification work on VIBRA?',
    a: 'VIBRA uses Firebase Authentication to issue real SMS OTP codes and verified email links. Never share your 6-digit OTP. If Phone OTP displays a provider notice, ensure Phone Sign-In is activated in Firebase Console.',
  },
  {
    q: 'How do I recover my account if I forgot my password?',
    a: 'Use the Forgot Password screen on the login portal to send a secure password reset link to your registered Gmail/email, or sign back in directly with your verified phone number.',
  },
  {
    q: 'How do I upload vertical VIBRA Reels and carousel posts?',
    a: 'Open Create Post from the navigation bar, select Vertical Reel or Feed Post, upload your photos or video, add hashtags and mentions, and tap Publish.',
  },
  {
    q: 'How do Private Accounts and Follow Requests work?',
    a: 'Toggle Private Account in Settings or Edit Profile. When private, only approved followers can view your full profile posts and story highlights.',
  },
  {
    q: 'How do I block, mute, or report unsafe content?',
    a: 'Tap the three-dot menu on any post, comment, or Direct Message thread to Mute, Block, or submit a safety report to VIBRA Moderation.',
  },
];

interface SupportTicketItem {
  id: string;
  category: string;
  subject: string;
  status: string;
}

export function HelpCenterView({ currentProfile }: HelpCenterViewProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Account Recovery');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [tickets, setTickets] = useState<SupportTicketItem[]>([]);
  const [reportOpen, setReportOpen] = useState(false);

  const loadTickets = async () => {
    try {
      const snap = await getDocs(
        query(
          collection(db, 'support_tickets'),
          where('userId', '==', currentProfile.uid),
          limit(10)
        )
      );
      setTickets(snap.docs.map((d) => d.data() as SupportTicketItem));
    } catch {
      // ignore if none
    }
  };

  useEffect(() => {
    void loadTickets();
  }, [currentProfile.uid]);

  const filteredFaqs = HELP_ARTICLES.filter(
    (f) =>
      f.q.toLowerCase().includes(search.toLowerCase()) ||
      f.a.toLowerCase().includes(search.toLowerCase())
  );

  const handleSubmitTicket = async () => {
    if (!subject.trim() || !message.trim()) return;
    setSubmitting(true);
    try {
      await submitSupportTicket({
        userId: currentProfile.uid,
        category,
        subject: subject.trim(),
        message: message.trim(),
      });
      setSubject('');
      setMessage('');
      setSubmitted(true);
      await loadTickets();
      setTimeout(() => setSubmitted(false), 3000);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Help &amp; Safety Center
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Search guides, account recovery steps, safety policies, or contact support.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setReportOpen(true)}
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs font-semibold text-rose-400 cursor-pointer self-start"
        >
          Report a Problem
        </button>
      </div>

      {/* FAQ Search */}
      <div className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white/90 dark:bg-[#0B0E18]/85 p-5 space-y-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-cyan-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search FAQ & safety guides..."
            className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/45 pl-10 pr-4 py-2.5 text-sm text-slate-900 dark:text-white"
          />
        </div>

        <div className="space-y-3">
          {filteredFaqs.map((faq) => (
            <div
              key={faq.q}
              className="rounded-2xl border border-slate-200 dark:border-white/10 p-4 space-y-1.5"
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <HelpCircle className="h-4 w-4 text-cyan-400 shrink-0" />
                <span>{faq.q}</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed pl-6">
                {faq.a}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Contact Support */}
      <div className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white/90 dark:bg-[#0B0E18]/85 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <LifeBuoy className="h-4 w-4 text-violet-400" />
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Contact VIBRA Support
          </h2>
        </div>

        {submitted && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-400">
            Support ticket submitted! Our team will review your request.
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/45 px-3 py-2.5 text-slate-900 dark:text-white"
          >
            <option value="Account Recovery">Account Recovery</option>
            <option value="Privacy & Safety">Privacy &amp; Safety</option>
            <option value="Reels & Posts">Reels &amp; Posts</option>
            <option value="Bug Report">Bug Report</option>
          </select>

          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Subject..."
            className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/45 px-3 py-2.5 text-slate-900 dark:text-white"
          />
        </div>

        <textarea
          rows={3}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Explain how we can help..."
          className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/45 px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
        />

        <div className="flex justify-end">
          <button
            type="button"
            disabled={submitting || !subject.trim() || !message.trim()}
            onClick={() => void handleSubmitTicket()}
            className="rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
          >
            {submitting ? 'Submitting...' : 'Submit Ticket'}
          </button>
        </div>

        {tickets.length > 0 && (
          <div className="pt-3 border-t border-slate-200 dark:border-white/10 space-y-2">
            <h3 className="text-xs font-semibold text-slate-500">
              Your Recent Tickets
            </h3>
            {tickets.map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-white/10 px-3 py-2 text-xs"
              >
                <span className="font-medium text-slate-800 dark:text-white">
                  [{t.category}] {t.subject}
                </span>
                <span className="font-mono text-[11px] uppercase text-cyan-400">
                  {t.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {reportOpen && (
        <SafetyReportModal
          reporterId={currentProfile.uid}
          targetType="problem"
          targetId="app_feedback"
          targetLabel="VIBRA Platform Problem"
          onClose={() => setReportOpen(false)}
        />
      )}
    </div>
  );
}
