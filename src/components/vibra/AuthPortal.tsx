import {
  createUserWithEmailAndPassword,
  RecaptchaVerifier,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  updateProfile,
  type ConfirmationResult,
  type User,
} from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  HelpCircle,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { auth, googleProvider } from '../../firebase';
import {
  checkUsernameAvailable,
  cleanUsername,
  createVibraAccountDocs,
  getProfileByUid,
  uploadMediaFile,
} from '../../vibra/vibraApi';
import type { VibraProfile } from '../../vibra/types';
import { VibraLogo } from './VibraLogo';

type AuthScreen =
  | 'login'
  | 'signup'
  | 'otp-verify'
  | 'email-verify'
  | 'forgot'
  | 'help-recovery'
  | 'creating-profile'
  | 'welcome';

type AuthMethod = 'phone' | 'email';

const COUNTRY_CODES = [
  { code: '+1', label: 'US / CA (+1)' },
  { code: '+91', label: 'India (+91)' },
  { code: '+44', label: 'UK (+44)' },
  { code: '+61', label: 'Australia (+61)' },
  { code: '+971', label: 'UAE (+971)' },
  { code: '+49', label: 'Germany (+49)' },
  { code: '+33', label: 'France (+33)' },
  { code: '+81', label: 'Japan (+81)' },
  { code: '+82', label: 'South Korea (+82)' },
  { code: '+55', label: 'Brazil (+55)' },
];

interface AuthPortalProps {
  pendingEmailVerificationUser: User | null;
  onAuthenticated: (profile: VibraProfile) => void;
}

export function AuthPortal({
  pendingEmailVerificationUser,
  onAuthenticated,
}: AuthPortalProps) {
  const [screen, setScreen] = useState<AuthScreen>(
    pendingEmailVerificationUser ? 'email-verify' : 'login'
  );
  const [method, setMethod] = useState<AuthMethod>('email');

  // Login / Signup shared fields
  const [countryCode, setCountryCode] = useState('+1');
  const [phoneInput, setPhoneInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [dob, setDob] = useState('');
  const [photoURL, setPhotoURL] = useState('');
  const [photoUploading, setPhotoUploading] = useState(false);

  // Username availability
  const [usernameState, setUsernameState] = useState<
    'idle' | 'checking' | 'available' | 'taken' | 'invalid'
  >('idle');

  // OTP state
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', '']);
  const [confirmationResult, setConfirmationResult] =
    useState<ConfirmationResult | null>(null);
  const [otpContext, setOtpContext] = useState<'login' | 'signup' | 'recovery'>(
    'login'
  );
  const [resendTimer, setResendTimer] = useState(0);

  // Email verify / forgot state
  const [activeEmailUser, setActiveEmailUser] = useState<User | null>(
    pendingEmailVerificationUser
  );
  const [resetSent, setResetSent] = useState(false);

  // Status
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [providerConfigNotice, setProviderConfigNotice] = useState<string | null>(
    null
  );
  const [createdProfile, setCreatedProfile] = useState<VibraProfile | null>(null);

  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);
  const otpInputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const photoFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (pendingEmailVerificationUser) {
      setActiveEmailUser(pendingEmailVerificationUser);
      setEmailInput(pendingEmailVerificationUser.email || '');
      setScreen('email-verify');
    }
  }, [pendingEmailVerificationUser]);

  useEffect(() => {
    if (resendTimer <= 0) return;
    const t = setTimeout(() => setResendTimer((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendTimer]);

  // Real-time username availability checking
  useEffect(() => {
    if (screen !== 'signup') return;
    if (!username.trim()) {
      setUsernameState('idle');
      return;
    }
    const clean = cleanUsername(username);
    if (clean !== username.toLowerCase() || clean.length < 3) {
      setUsernameState('invalid');
      return;
    }
    setUsernameState('checking');
    const timer = setTimeout(async () => {
      try {
        const res = await checkUsernameAvailable(clean);
        if (!res.valid) setUsernameState('invalid');
        else setUsernameState(res.available ? 'available' : 'taken');
      } catch {
        setUsernameState('idle');
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [username, screen]);

  const ensureRecaptcha = () => {
    if (!recaptchaRef.current) {
      recaptchaRef.current = new RecaptchaVerifier(auth, 'vibra-recaptcha-container', {
        size: 'invisible',
      });
    }
    return recaptchaRef.current;
  };

  const formatFirebaseAuthError = (err: unknown): string => {
    const raw = err instanceof Error ? err.message : String(err);
    if (
      raw.includes('auth/operation-not-allowed') ||
      raw.includes('auth/configuration-not-found')
    ) {
      setProviderConfigNotice(
        'Connect authentication service to enable real OTP and Email/Password sign-in: enable Phone and Email/Password in Firebase Console → Authentication → Sign-in method. Google Sign-In is ready immediately.'
      );
      return 'Connect authentication service to enable real OTP.';
    }
    if (raw.includes('auth/invalid-verification-code')) {
      return 'Invalid 6-digit OTP code. Please check your SMS and try again.';
    }
    if (raw.includes('auth/invalid-phone-number')) {
      return 'Please enter a valid phone number including digits only.';
    }
    if (raw.includes('auth/email-already-in-use')) {
      return 'An account with this email already exists. Try logging in.';
    }
    if (raw.includes('auth/wrong-password') || raw.includes('auth/invalid-credential')) {
      return 'Incorrect email or password. Please verify or reset your password.';
    }
    if (raw.includes('auth/too-many-requests')) {
      return 'Too many verification attempts. Please wait a moment before retrying.';
    }
    if (raw.includes('auth/popup-closed-by-user')) {
      return 'Google sign-in window was closed before completing.';
    }
    return raw.replace(/^Firebase:\s*/i, '');
  };

  const fullPhoneE164 = `${countryCode}${phoneInput.replace(/\D/g, '')}`;

  const handleGoogleAuth = async () => {
    setError(null);
    setProviderConfigNotice(null);
    setBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const existing = await getProfileByUid(cred.user.uid);
      if (existing) {
        onAuthenticated(existing);
        return;
      }

      // First-time Google user: provision VIBRA profile automatically
      setScreen('creating-profile');
      const baseHandle = cleanUsername(
        (cred.user.email?.split('@')[0] || cred.user.displayName || 'vibrauser') +
          '_' +
          cred.user.uid.slice(0, 4).toLowerCase()
      );
      const profile = await createVibraAccountDocs({
        uid: cred.user.uid,
        fullName: cred.user.displayName || 'VIBRA Creator',
        username: baseHandle,
        email: cred.user.email || '',
        phone: cred.user.phoneNumber || '',
        dob: '',
        photoURL: cred.user.photoURL || '',
        loginProvider: 'google',
      });
      setCreatedProfile(profile);
      setScreen('welcome');
    } catch (err) {
      setScreen('login');
      setError(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSendPhoneOtp = async (context: 'login' | 'signup' | 'recovery') => {
    setError(null);
    setProviderConfigNotice(null);

    const digits = phoneInput.replace(/\D/g, '');
    if (digits.length < 7) {
      setError('Enter a valid phone number.');
      return;
    }

    if (context === 'signup') {
      if (!fullName.trim()) {
        setError('Please enter your full name.');
        return;
      }
      if (usernameState !== 'available') {
        setError('Please choose a valid, available username without spaces.');
        return;
      }
    }

    setBusy(true);
    try {
      const verifier = ensureRecaptcha();
      const confirmation = await signInWithPhoneNumber(
        auth,
        fullPhoneE164,
        verifier
      );
      setConfirmationResult(confirmation);
      setOtpContext(context);
      setOtpDigits(['', '', '', '', '', '']);
      setResendTimer(30);
      setScreen('otp-verify');
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    setError(null);
    const code = otpDigits.join('');
    if (code.length !== 6 || !confirmationResult) {
      setError('Enter the 6-digit verification code.');
      return;
    }

    setBusy(true);
    try {
      const cred = await confirmationResult.confirm(code);
      const existing = await getProfileByUid(cred.user.uid);
      if (existing) {
        onAuthenticated(existing);
        return;
      }

      setScreen('creating-profile');
      const fallbackHandle = cleanUsername(
        username || `vibra_${cred.user.uid.slice(0, 6).toLowerCase()}`
      );
      const profile = await createVibraAccountDocs({
        uid: cred.user.uid,
        fullName: fullName.trim() || 'VIBRA Member',
        username: fallbackHandle,
        email: emailInput.trim(),
        phone: cred.user.phoneNumber || fullPhoneE164,
        dob,
        photoURL,
        loginProvider: 'phone',
      });
      setCreatedProfile(profile);
      setScreen('welcome');
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailLogin = async () => {
    setError(null);
    setProviderConfigNotice(null);
    if (!emailInput.trim() || !passwordInput) {
      setError('Please enter both your email and password.');
      return;
    }
    setBusy(true);
    try {
      const cred = await signInWithEmailAndPassword(
        auth,
        emailInput.trim(),
        passwordInput
      );
      if (!cred.user.emailVerified) {
        await sendEmailVerification(cred.user);
        setActiveEmailUser(cred.user);
        setResendTimer(30);
        setScreen('email-verify');
        return;
      }
      const existing = await getProfileByUid(cred.user.uid);
      if (existing) {
        onAuthenticated(existing);
      } else {
        setScreen('creating-profile');
        const profile = await createVibraAccountDocs({
          uid: cred.user.uid,
          fullName: cred.user.displayName || 'VIBRA Creator',
          username: cleanUsername(
            (cred.user.email?.split('@')[0] || 'vibra') +
              '_' +
              cred.user.uid.slice(0, 4).toLowerCase()
          ),
          email: cred.user.email || emailInput.trim(),
          phone: '',
          dob: '',
          photoURL: cred.user.photoURL || '',
          loginProvider: 'email',
        });
        setCreatedProfile(profile);
        setScreen('welcome');
      }
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSignup = async () => {
    setError(null);
    setProviderConfigNotice(null);
    if (!fullName.trim()) {
      setError('Full name is required.');
      return;
    }
    if (usernameState !== 'available') {
      setError('Please choose an available username (no spaces).');
      return;
    }
    if (!emailInput.trim() || passwordInput.length < 6) {
      setError('Enter a valid email and a password of at least 6 characters.');
      return;
    }

    setBusy(true);
    try {
      const cred = await createUserWithEmailAndPassword(
        auth,
        emailInput.trim(),
        passwordInput
      );
      await updateProfile(cred.user, {
        displayName: fullName.trim(),
        photoURL: photoURL || undefined,
      });
      await createVibraAccountDocs({
        uid: cred.user.uid,
        fullName: fullName.trim(),
        username: cleanUsername(username),
        email: emailInput.trim(),
        phone: phoneInput ? fullPhoneE164 : '',
        dob,
        photoURL,
        loginProvider: 'email',
      });
      await sendEmailVerification(cred.user);
      setActiveEmailUser(cred.user);
      setResendTimer(30);
      setScreen('email-verify');
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCheckEmailVerified = async () => {
    setError(null);
    const u = activeEmailUser || auth.currentUser;
    if (!u) return;
    setBusy(true);
    try {
      await u.reload();
      if (!u.emailVerified) {
        setError(
          'Email is not verified yet. Open the verification link sent to your inbox, then tap Verify & Continue.'
        );
        return;
      }
      setScreen('creating-profile');
      const existing = await getProfileByUid(u.uid);
      if (existing) {
        setCreatedProfile(existing);
        setScreen('welcome');
      } else {
        const profile = await createVibraAccountDocs({
          uid: u.uid,
          fullName: fullName.trim() || u.displayName || 'VIBRA Creator',
          username: cleanUsername(
            username ||
              (u.email?.split('@')[0] || 'vibra') +
                '_' +
                u.uid.slice(0, 4).toLowerCase()
          ),
          email: u.email || emailInput.trim(),
          phone: phoneInput ? fullPhoneE164 : '',
          dob,
          photoURL: photoURL || u.photoURL || '',
          loginProvider: 'email',
        });
        setCreatedProfile(profile);
        setScreen('welcome');
      }
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleResendEmailVerification = async () => {
    const u = activeEmailUser || auth.currentUser;
    if (!u || resendTimer > 0) return;
    setError(null);
    setBusy(true);
    try {
      await sendEmailVerification(u);
      setResendTimer(30);
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleForgotEmailReset = async () => {
    setError(null);
    setResetSent(false);
    if (!emailInput.trim()) {
      setError('Enter the email address associated with your VIBRA account.');
      return;
    }
    setBusy(true);
    try {
      await sendPasswordResetEmail(auth, emailInput.trim());
      setResetSent(true);
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleAvatarUpload = async (file: File | undefined) => {
    if (!file) return;
    setPhotoUploading(true);
    setError(null);
    try {
      const uploaded = await uploadMediaFile(file);
      if (uploaded.mediaType !== 'image') {
        throw new Error('Please choose an image file for your profile photo.');
      }
      setPhotoURL(uploaded.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload photo.');
    } finally {
      setPhotoUploading(false);
    }
  };

  const handleOtpDigitChange = (idx: number, val: string) => {
    const digit = val.replace(/\D/g, '').slice(-1);
    const next = [...otpDigits];
    next[idx] = digit;
    setOtpDigits(next);
    if (digit && idx < 5) {
      otpInputRefs.current[idx + 1]?.focus();
    }
  };

  return (
    <div className="min-h-screen relative flex flex-col justify-between bg-[#05060B] text-slate-100 overflow-hidden">
      {/* Ambient Neon Gradient Mesh */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0">
        <div className="absolute -top-40 -left-24 h-[520px] w-[520px] rounded-full bg-cyan-500/15 blur-[150px]" />
        <div className="absolute top-1/3 -right-24 h-[520px] w-[520px] rounded-full bg-violet-600/20 blur-[150px]" />
      </div>

      {/* Hidden Firebase Recaptcha mount */}
      <div id="vibra-recaptcha-container" />

      {/* Top Bar */}
      <header className="relative z-10 mx-auto w-full max-w-6xl px-4 py-5 sm:px-8 flex items-center justify-between">
        <VibraLogo size="md" />
      </header>

      {/* Main Auth Stage */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-md rounded-3xl border border-white/12 bg-[#0B0E18]/85 p-6 sm:p-8 backdrop-blur-2xl shadow-[0_24px_80px_rgba(0,0,0,0.65)]">
          {/* SCREEN: CREATING PROFILE ANIMATION */}
          {screen === 'creating-profile' && (
            <div className="py-12 text-center space-y-6 animate-vibra-pop">
              <div className="relative mx-auto h-28 w-28 flex items-center justify-center">
                <div className="absolute inset-0 rounded-full border-2 border-cyan-400/40 border-t-violet-500 animate-spin" />
                <div className="h-20 w-20 rounded-full bg-gradient-to-br from-cyan-500/20 to-violet-600/20 border border-white/15 flex items-center justify-center">
                  <UserIcon className="h-9 w-9 text-cyan-300" />
                </div>
              </div>
              <div className="space-y-2">
                <h2 className="font-display text-2xl font-bold text-white">
                  Creating your profile
                </h2>
                <p className="text-sm text-slate-400">
                  Setting up your VIBRA identity, privacy vault, and real-time
                  feed...
                </p>
              </div>
            </div>
          )}

          {/* SCREEN: WELCOME TO VIBRA */}
          {screen === 'welcome' && createdProfile && (
            <div className="py-10 text-center space-y-6 animate-vibra-pop">
              <VibraLogo size="lg" />
              <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-cyan-400/25 to-violet-500/25 border border-cyan-400/50 shadow-[0_0_35px_rgba(34,211,238,0.35)]">
                <Check className="h-10 w-10 text-cyan-300" />
              </div>
              <div className="space-y-2">
                <h2 className="font-display text-3xl font-extrabold tracking-tight text-white">
                  Welcome to VIBRA ✨
                </h2>
                <p className="text-sm text-slate-300">
                  Your account{' '}
                  <span className="font-mono text-cyan-300">
                    @{createdProfile.username}
                  </span>{' '}
                  is ready.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onAuthenticated(createdProfile)}
                className="w-full rounded-xl bg-gradient-to-r from-cyan-500 via-sky-500 to-violet-600 py-3.5 text-sm font-bold text-white shadow-lg shadow-cyan-950/50 hover:opacity-95 transition-all cursor-pointer"
              >
                Enter VIBRA Feed
              </button>
            </div>
          )}

          {/* SCREEN: OTP VERIFICATION */}
          {screen === 'otp-verify' && (
            <div className="space-y-6 animate-vibra-pop">
              <button
                type="button"
                onClick={() => setScreen(otpContext === 'signup' ? 'signup' : 'login')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                Change phone number
              </button>

              <div className="text-center space-y-2">
                <h2 className="font-display text-2xl font-bold text-white">
                  Verify your number
                </h2>
                <p className="text-sm text-slate-400">
                  We sent a 6-digit OTP to{' '}
                  <span className="font-mono text-cyan-300">{fullPhoneE164}</span>
                </p>
              </div>

              <div className="grid grid-cols-6 gap-2">
                {otpDigits.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => {
                      otpInputRefs.current[idx] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    aria-label={`OTP digit ${idx + 1}`}
                    value={digit}
                    onChange={(e) => handleOtpDigitChange(idx, e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Backspace' && !digit && idx > 0) {
                        otpInputRefs.current[idx - 1]?.focus();
                      }
                    }}
                    className="h-12 rounded-xl border border-white/15 bg-black/50 text-center font-mono text-lg font-bold text-white focus:border-cyan-400 focus:outline-none"
                  />
                ))}
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-950/35 px-3.5 py-2.5 text-xs text-rose-200">
                  <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={handleVerifyOtp}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 py-3 text-sm font-bold text-white shadow-lg shadow-cyan-950/40 hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                {busy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Verifying OTP...
                  </>
                ) : (
                  'Verify & Continue'
                )}
              </button>

              <div className="text-center text-xs text-slate-400">
                {resendTimer > 0 ? (
                  <span className="font-mono tabular-nums">
                    Resend OTP in 00:{String(resendTimer).padStart(2, '0')}
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleSendPhoneOtp(otpContext)}
                    className="text-cyan-300 font-semibold hover:underline cursor-pointer"
                  >
                    Resend OTP
                  </button>
                )}
              </div>
            </div>
          )}

          {/* SCREEN: EMAIL VERIFICATION */}
          {screen === 'email-verify' && (
            <div className="space-y-6 animate-vibra-pop">
              <button
                type="button"
                onClick={() => setScreen('signup')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                Change email
              </button>

              <div className="text-center space-y-2">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan-500/15 border border-cyan-400/30 text-cyan-300">
                  <Mail className="h-7 w-7" />
                </div>
                <h2 className="font-display text-2xl font-bold text-white">
                  Verify your email
                </h2>
                <p className="text-sm text-slate-400">
                  We sent a verification link to{' '}
                  <span className="font-medium text-cyan-300">
                    {activeEmailUser?.email || emailInput}
                  </span>
                  . Open the link, then tap below.
                </p>
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-950/35 px-3.5 py-2.5 text-xs text-rose-200">
                  <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={handleCheckEmailVerified}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 py-3 text-sm font-bold text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                {busy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Checking Verification...
                  </>
                ) : (
                  'I Verified My Email — Continue'
                )}
              </button>

              <div className="text-center text-xs text-slate-400">
                {resendTimer > 0 ? (
                  <span className="font-mono tabular-nums">
                    Resend email in 00:{String(resendTimer).padStart(2, '0')}
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleResendEmailVerification}
                    className="text-cyan-300 font-semibold hover:underline cursor-pointer"
                  >
                    Resend Verification Email
                  </button>
                )}
              </div>
            </div>
          )}

          {/* SCREEN: FORGOT PASSWORD / ACCOUNT RECOVERY */}
          {screen === 'forgot' && (
            <div className="space-y-5">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setResetSent(false);
                  setScreen('login');
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to Login
              </button>

              <div className="space-y-1.5">
                <h2 className="font-display text-2xl font-bold text-white">
                  Account Recovery
                </h2>
                <p className="text-xs text-slate-400">
                  Reset your password by email or recover access via Phone OTP.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-black/50 p-1 border border-white/10">
                <button
                  type="button"
                  onClick={() => setMethod('email')}
                  className={`rounded-lg py-2 text-xs font-semibold cursor-pointer ${
                    method === 'email'
                      ? 'bg-gradient-to-r from-cyan-500 to-violet-600 text-white'
                      : 'text-slate-400'
                  }`}
                >
                  Email Reset
                </button>
                <button
                  type="button"
                  onClick={() => setMethod('phone')}
                  className={`rounded-lg py-2 text-xs font-semibold cursor-pointer ${
                    method === 'phone'
                      ? 'bg-gradient-to-r from-cyan-500 to-violet-600 text-white'
                      : 'text-slate-400'
                  }`}
                >
                  Phone OTP
                </button>
              </div>

              {method === 'email' ? (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="forgot-email"
                      className="text-xs font-medium text-slate-300"
                    >
                      Registered Email
                    </label>
                    <input
                      id="forgot-email"
                      type="email"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full rounded-xl border border-white/15 bg-black/50 px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleForgotEmailReset}
                    className="w-full rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 py-3 text-sm font-bold text-white cursor-pointer disabled:opacity-50"
                  >
                    {busy ? 'Sending Reset Link...' : 'Send Password Reset Link'}
                  </button>
                  {resetSent && (
                    <div className="flex items-start gap-2 rounded-xl border border-emerald-500/35 bg-emerald-950/35 px-3.5 py-2.5 text-xs text-emerald-200">
                      <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                      <span>
                        Password reset link sent to {emailInput}. Follow the link in
                        your inbox to set and confirm your new password.
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex gap-2">
                    <select
                      aria-label="Country code"
                      value={countryCode}
                      onChange={(e) => setCountryCode(e.target.value)}
                      className="w-28 rounded-xl border border-white/15 bg-black/50 px-2.5 py-2.5 text-xs text-white"
                    >
                      {COUNTRY_CODES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="tel"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      placeholder="Phone number"
                      className="flex-1 rounded-xl border border-white/15 bg-black/50 px-3.5 py-2.5 text-sm text-white"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleSendPhoneOtp('recovery')}
                    className="w-full rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 py-3 text-sm font-bold text-white cursor-pointer disabled:opacity-50"
                  >
                    {busy ? 'Sending OTP...' : 'Send Recovery OTP'}
                  </button>
                </div>
              )}

              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-950/35 px-3.5 py-2.5 text-xs text-rose-200">
                  <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="button"
                onClick={() => setScreen('help-recovery')}
                className="w-full text-center text-xs text-cyan-300 hover:underline cursor-pointer pt-1"
              >
                Can&apos;t access your account? View Recovery Guide
              </button>
            </div>
          )}

          {/* SCREEN: HELP / ACCOUNT RECOVERY ROUTE */}
          {screen === 'help-recovery' && (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => setScreen('login')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to Login
              </button>
              <div className="flex items-center gap-2.5">
                <HelpCircle className="h-5 w-5 text-cyan-400" />
                <h2 className="font-display text-xl font-bold text-white">
                  Account Access &amp; Security Help
                </h2>
              </div>
              <div className="space-y-3 text-xs text-slate-300 leading-relaxed">
                <div className="rounded-xl border border-white/10 bg-black/40 p-3.5 space-y-1">
                  <div className="font-semibold text-white">
                    1. Lost Email or Password
                  </div>
                  <p>
                    Use the Email Reset flow to receive a Firebase-verified reset
                    link. Check spam or promotions folders if it does not arrive
                    within 2 minutes.
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/40 p-3.5 space-y-1">
                  <div className="font-semibold text-white">
                    2. Phone OTP &amp; Provider Configuration
                  </div>
                  <p>
                    Real SMS OTP and Email/Password login use Firebase
                    Authentication. In Firebase Console &gt; Authentication &gt;
                    Sign-in method, ensure Phone and Email/Password are enabled.
                    Google Sign-In works immediately.
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/40 p-3.5 space-y-1">
                  <div className="font-semibold text-white">
                    3. Locked Out of Both Phone &amp; Email?
                  </div>
                  <p>
                    Sign in with Google or create a recovery ticket once logged
                    in via the VIBRA Help Center.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* SCREEN: LOGIN OR SIGNUP */}
          {(screen === 'login' || screen === 'signup') && (
            <div className="space-y-5">
              <div className="text-center space-y-1.5">
                <div className="flex justify-center pb-1">
                  <VibraLogo size="md" />
                </div>
                <h1 className="font-display text-2xl font-bold text-white">
                  {screen === 'login' ? 'Welcome Back' : 'Create your account'}
                </h1>
                <p className="text-xs tracking-wide text-slate-400">
                  &ldquo;Connect. Share. Vibe.&rdquo;
                </p>
              </div>

              {/* Method Switcher */}
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-black/50 p-1 border border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setMethod('email');
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all cursor-pointer ${
                    method === 'email'
                      ? 'bg-gradient-to-r from-cyan-500 to-violet-600 text-white shadow'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Mail className="h-3.5 w-3.5" />
                  Gmail / Email
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setMethod('phone');
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all cursor-pointer ${
                    method === 'phone'
                      ? 'bg-gradient-to-r from-cyan-500 to-violet-600 text-white shadow'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Phone className="h-3.5 w-3.5" />
                  Phone OTP
                </button>
              </div>

              {/* Signup Extra Fields */}
              {screen === 'signup' && (
                <div className="space-y-3">
                  {/* Profile Photo Upload */}
                  <div className="flex items-center gap-3.5">
                    <input
                      ref={photoFileRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => handleAvatarUpload(e.target.files?.[0])}
                    />
                    <button
                      type="button"
                      onClick={() => photoFileRef.current?.click()}
                      className="relative h-14 w-14 rounded-full border border-cyan-400/40 bg-black/60 flex items-center justify-center overflow-hidden shrink-0 cursor-pointer hover:border-cyan-300"
                    >
                      {photoURL ? (
                        <img
                          src={photoURL}
                          alt="Profile preview"
                          className="h-full w-full object-cover"
                        />
                      ) : photoUploading ? (
                        <Loader2 className="h-5 w-5 animate-spin text-cyan-300" />
                      ) : (
                        <Camera className="h-5 w-5 text-cyan-300" />
                      )}
                    </button>
                    <div className="text-xs">
                      <div className="font-semibold text-white">
                        Profile Photo (Optional)
                      </div>
                      <button
                        type="button"
                        onClick={() => photoFileRef.current?.click()}
                        className="text-cyan-300 hover:underline cursor-pointer"
                      >
                        {photoURL ? 'Change photo' : 'Upload avatar'}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="signup-fullname"
                      className="text-xs font-medium text-slate-300"
                    >
                      Full Name
                    </label>
                    <input
                      id="signup-fullname"
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Shahenshah Babu"
                      className="w-full rounded-xl border border-white/15 bg-black/50 px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="signup-username"
                        className="text-xs font-medium text-slate-300"
                      >
                        Username
                      </label>
                      {usernameState === 'checking' && (
                        <span className="text-[11px] text-slate-400">
                          Checking...
                        </span>
                      )}
                      {usernameState === 'available' && (
                        <span className="text-[11px] text-emerald-400 font-medium">
                          Available
                        </span>
                      )}
                      {usernameState === 'taken' && (
                        <span className="text-[11px] text-rose-400 font-medium">
                          Already taken
                        </span>
                      )}
                      {usernameState === 'invalid' && (
                        <span className="text-[11px] text-amber-400">
                          3-30 lowercase chars, no spaces
                        </span>
                      )}
                    </div>
                    <input
                      id="signup-username"
                      type="text"
                      value={username}
                      onChange={(e) =>
                        setUsername(e.target.value.replace(/\s+/g, '').toLowerCase())
                      }
                      placeholder="shahenshah.vibra"
                      className="w-full rounded-xl border border-white/15 bg-black/50 px-3.5 py-2.5 text-sm font-mono text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="signup-dob"
                      className="text-xs font-medium text-slate-300"
                    >
                      Date of Birth
                    </label>
                    <input
                      id="signup-dob"
                      type="date"
                      value={dob}
                      onChange={(e) => setDob(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-black/50 px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {/* Method Specific Inputs */}
              {method === 'email' ? (
                <div className="space-y-3">
                  <div className="space-y-1">
                    <label
                      htmlFor="auth-email"
                      className="text-xs font-medium text-slate-300"
                    >
                      Email Address
                    </label>
                    <input
                      id="auth-email"
                      type="email"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="creator@vibra.social"
                      className="w-full rounded-xl border border-white/15 bg-black/50 px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="auth-password"
                        className="text-xs font-medium text-slate-300"
                      >
                        Password
                      </label>
                      {screen === 'login' && (
                        <button
                          type="button"
                          onClick={() => {
                            setError(null);
                            setScreen('forgot');
                          }}
                          className="text-xs text-cyan-300 hover:underline cursor-pointer"
                        >
                          Forgot Password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="h-4 w-4 text-slate-500 absolute left-3.5 top-3" />
                      <input
                        id="auth-password"
                        type="password"
                        value={passwordInput}
                        onChange={(e) => setPasswordInput(e.target.value)}
                        placeholder="••••••••"
                        className="w-full rounded-xl border border-white/15 bg-black/50 pl-10 pr-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <label
                    htmlFor="auth-phone"
                    className="block text-xs font-medium text-slate-300"
                  >
                    Phone Number (Real SMS OTP)
                  </label>
                  <div className="flex gap-2">
                    <select
                      aria-label="Country code"
                      value={countryCode}
                      onChange={(e) => setCountryCode(e.target.value)}
                      className="w-32 rounded-xl border border-white/15 bg-black/50 px-2.5 py-2.5 text-xs text-white focus:border-cyan-400 focus:outline-none"
                    >
                      {COUNTRY_CODES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <input
                      id="auth-phone"
                      type="tel"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      placeholder="9123456789"
                      className="flex-1 rounded-xl border border-white/15 bg-black/50 px-3.5 py-2.5 text-sm font-mono text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-950/35 px-3.5 py-2.5 text-xs text-rose-200">
                  <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {providerConfigNotice && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-950/30 px-3.5 py-3 text-xs text-amber-200 leading-relaxed">
                  <KeyRound className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>{providerConfigNotice}</span>
                </div>
              )}

              {/* Submit Button */}
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  if (method === 'phone') {
                    void handleSendPhoneOtp(screen === 'signup' ? 'signup' : 'login');
                  } else if (screen === 'signup') {
                    void handleEmailSignup();
                  } else {
                    void handleEmailLogin();
                  }
                }}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 via-sky-500 to-violet-600 py-3 text-sm font-bold text-white shadow-lg shadow-cyan-950/50 hover:opacity-95 disabled:opacity-50 transition-all cursor-pointer"
              >
                {busy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Please wait...
                  </>
                ) : method === 'phone' ? (
                  'Send Verification OTP'
                ) : screen === 'signup' ? (
                  'Create VIBRA Account'
                ) : (
                  'Sign In to VIBRA'
                )}
              </button>

              {/* Google OAuth Button */}
              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-white/10" />
                <span className="mx-3 text-[11px] text-slate-500">or</span>
                <div className="flex-grow border-t border-white/10" />
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleAuth}
                className="w-full inline-flex items-center justify-center gap-2.5 rounded-xl border border-white/15 bg-white/5 py-2.5 text-sm font-semibold text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <Sparkles className="h-4 w-4 text-cyan-300" />
                Continue with Google
              </button>

              {/* Toggle Login / Signup & Help */}
              <div className="flex flex-col items-center gap-2 pt-2 text-xs text-slate-400">
                <div>
                  {screen === 'login' ? (
                    <>
                      New to VIBRA?{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setError(null);
                          setScreen('signup');
                        }}
                        className="text-cyan-300 font-semibold hover:underline cursor-pointer"
                      >
                        Sign Up
                      </button>
                    </>
                  ) : (
                    <>
                      Already have an account?{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setError(null);
                          setScreen('login');
                        }}
                        className="text-cyan-300 font-semibold hover:underline cursor-pointer"
                      >
                        Login
                      </button>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setScreen('help-recovery')}
                  className="text-slate-400 hover:text-cyan-300 transition-colors cursor-pointer"
                >
                  Can&apos;t access your account?
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      <footer className="relative z-10 py-4 px-6 text-center text-xs text-slate-500 flex items-center justify-center gap-3">
        <ShieldCheck className="h-3.5 w-3.5 text-cyan-400" />
        <span>VIBRA · Real Firebase Authentication &amp; Encrypted Sessions</span>
      </footer>
    </div>
  );
}
