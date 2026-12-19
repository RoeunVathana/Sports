import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { User, Mail, Lock, Shield, Eye, EyeOff, CheckCircle2, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { api, startGoogleSignIn, completeGoogleSignIn } from '../lib/api.js';
import { OtpPinInput } from '../components/OtpPinInput.jsx';

const INPUT_CLS = 'w-full rounded-2xl bg-[#070f1e] border border-slate-700/80 px-4 py-3.5 text-sm text-white placeholder:text-slate-500 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20 transition';
const INPUT_ICON_CLS = 'w-full rounded-2xl bg-[#070f1e] border border-slate-700/80 pl-11 pr-4 py-3.5 text-sm text-white placeholder:text-slate-500 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20 transition';
const LABEL_CLS = 'block text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-2';

function PasswordField({ value, onChange, placeholder, minLength, required = true }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Lock className="w-4 h-4 text-slate-500 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        required={required}
        minLength={minLength}
        type={show ? 'text' : 'password'}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        className={`${INPUT_ICON_CLS} pr-12`}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? 'Hide password' : 'Show password'}
        className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition"
      >
        {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  );
}

function DevOtpBanner({ devCode, onFill, t }) {
  if (!devCode) return null;
  return (
    <div className="px-4 py-3 rounded-2xl bg-amber-500/12 border border-amber-400/35 flex items-center justify-between gap-3">
      <div className="text-xs text-amber-200 font-bold">
        {t('Test OTP Code')}: <span className="font-mono text-sm text-white ml-1.5 tracking-wider">{devCode}</span>
      </div>
      <button
        type="button"
        onClick={() => onFill(devCode)}
        className="px-3 py-1 rounded-full bg-amber-400/20 hover:bg-amber-400 text-amber-200 hover:text-slate-950 text-[11px] font-extrabold transition"
      >
        Fill
      </button>
    </div>
  );
}

function GoogleButton({ onError }) {
  const { config, setMe, refreshCart, addToast, t } = useApp();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  const onClick = async () => {
    onError('');
    if (!config.googleAuthEnabled) {
      onError('Google sign-in needs CLERK_PUBLISHABLE_KEY and CLERK_SECRET_KEY in .env.local.');
      return;
    }
    setBusy(true);
    try {
      const res = await startGoogleSignIn(config.clerkPublishableKey);
      if (res?.user) {
        setMe(res.user);
        await refreshCart(res.user);
        addToast(`Welcome back, ${res.user.displayName}!`, 'success');
        navigate(['staff', 'admin', 'owner', 'dev'].includes(res.user.role) ? '/admin' : '/');
      }
    } catch (err) {
      onError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <button
        type="button"
        disabled={busy}
        onClick={onClick}
        className="w-full py-3 px-4 rounded-2xl bg-white hover:bg-slate-100 text-slate-900 font-bold text-sm flex items-center justify-center gap-2.5 shadow-sm transition"
      >
        <svg viewBox="0 0 24 24" className="w-4 h-4">
          <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
          <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
          <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
          <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
        </svg>
        {busy ? t('Signing in with Google…') : t('Continue with Google')}
      </button>
      <div className="flex items-center gap-3 text-xs font-bold uppercase tracking-wider text-slate-500">
        <div className="flex-1 h-px bg-slate-800" /><span>{t('or')}</span><div className="flex-1 h-px bg-slate-800" />
      </div>
    </div>
  );
}

export function LoginPage() {
  const { setMe, refreshCart, addToast, t } = useApp();
  const navigate = useNavigate();
  const [mode, setMode] = useState('password'); // 'password' | 'otp'
  const [emailOrUsername, setEmailOrUsername] = useState('');
  const [password, setPassword] = useState('');
  const [otpTarget, setOtpTarget] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [devCode, setDevCode] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const data = mode === 'password'
        ? await api('/api/auth/login', { method: 'POST', body: { emailOrUsername, password } })
        : await api('/api/auth/otp/verify', { method: 'POST', body: { identifier: otpTarget.trim(), purpose: 'login', code: otpCode } });
      setMe(data.user);
      await refreshCart(data.user);
      addToast(`Welcome back, ${data.user.displayName}!`, 'success');
      navigate(['staff', 'admin', 'owner', 'dev'].includes(data.user.role) ? '/admin' : '/');
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const sendLoginOtp = async () => {
    setError('');
    setOtpBusy(true);
    try {
      const res = await api('/api/auth/otp/request', { method: 'POST', body: { identifier: otpTarget.trim(), purpose: 'login' } });
      setOtpSent(true);
      setDevCode(res.devCode || '');
      addToast(res.message || 'OTP sent!', 'success');
    } catch (err) {
      setError(err.message);
    } finally {
      setOtpBusy(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto grid lg:grid-cols-12 gap-6 items-stretch my-6 sm:my-10">
      <div className="lg:col-span-7 p-7 sm:p-10 rounded-3xl bg-gradient-to-b from-[#101c33] to-[#0a1222] border border-slate-800/90 shadow-2xl space-y-6">
        <div className="space-y-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 font-extrabold text-[11px] uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5" /> Sunny Sport Club · Stadium 9v9
          </span>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight">{t('Welcome back')}</h1>
          <p className="text-sm sm:text-base text-slate-400">{t('Sign in to your Stadium 9v9 account.')}</p>
        </div>

        <GoogleButton onError={setError} />

        <div className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl bg-[#070f1e] border border-slate-800">
          <button
            type="button"
            onClick={() => { setMode('password'); setError(''); }}
            className={`py-2.5 rounded-xl text-xs font-extrabold transition ${mode === 'password' ? 'bg-emerald-500 text-slate-950 shadow-glow' : 'text-slate-300 hover:text-white'}`}
          >
            {t('Password')}
          </button>
          <button
            type="button"
            onClick={() => { setMode('otp'); setError(''); }}
            className={`py-2.5 rounded-xl text-xs font-extrabold transition ${mode === 'otp' ? 'bg-emerald-500 text-slate-950 shadow-glow' : 'text-slate-300 hover:text-white'}`}
          >
            {t('Email / Phone OTP')}
          </button>
        </div>

        <form onSubmit={submit} className="space-y-4">
          {mode === 'password' ? (
            <>
              <div>
                <label className={LABEL_CLS}>{t('Email, Phone or Username')}</label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-500 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input required value={emailOrUsername} onChange={(e) => setEmailOrUsername(e.target.value)} placeholder="admin, fan, email or +855..." className={INPUT_ICON_CLS} />
                </div>
              </div>
              <div>
                <label className={LABEL_CLS}>{t('Password')}</label>
                <PasswordField value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div>
                <label className={LABEL_CLS}>{t('Email or Phone')}</label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <div className="relative flex-1">
                    <Mail className="w-4 h-4 text-slate-500 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input required value={otpTarget} onChange={(e) => setOtpTarget(e.target.value)} placeholder="you@example.com or +85512345678" className={INPUT_ICON_CLS} />
                  </div>
                  <button type="button" disabled={otpBusy || !otpTarget.trim()} onClick={sendLoginOtp} className="px-5 py-3.5 rounded-2xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-xs whitespace-nowrap disabled:opacity-50 transition">
                    {otpBusy ? t('Sending…') : otpSent ? t('Resend OTP') : t('Send OTP')}
                  </button>
                </div>
              </div>

              <DevOtpBanner devCode={devCode} onFill={setOtpCode} t={t} />

              <div className="p-4 rounded-2xl bg-[#091326] border border-slate-800/90 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">{t('6-Digit OTP Code')}</label>
                  {otpSent && <span className="text-[11px] font-bold text-emerald-400 inline-flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> {t('Sent')}</span>}
                </div>
                <OtpPinInput value={otpCode} onChange={setOtpCode} />
              </div>
            </div>
          )}

          {error && <p className="text-xs font-bold text-red-300 bg-red-500/10 border border-red-500/30 rounded-2xl px-4 py-3">{error}</p>}

          <button disabled={busy || (mode === 'otp' && otpCode.length < 6)} type="submit" className="w-full py-3.5 rounded-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-extrabold text-sm shadow-glow transition">
            {busy ? t('Signing in…') : mode === 'otp' ? t('Verify OTP & Sign in') : t('Sign in')}
          </button>
        </form>

        <p className="text-sm text-slate-400 pt-1">
          {t('New here?')} <Link to="/register" className="text-emerald-400 font-bold hover:underline">{t('Create an account')}</Link>
        </p>
      </div>

      <aside className="lg:col-span-5 p-7 sm:p-10 rounded-3xl bg-gradient-to-br from-[#0b192c] via-[#07111e] to-[#051b14] border border-emerald-500/30 flex flex-col justify-center space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 grid place-items-center text-3xl">🏟️</div>
        <h2 className="text-2xl font-black leading-snug">One club. Every side of the game.</h2>
        <ul className="space-y-3 text-sm text-slate-300">
          <li className="flex items-center gap-2.5"><CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" /> Book Stadium 9v9 slots in seconds</li>
          <li className="flex items-center gap-2.5"><CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" /> Verify account with Email or Phone OTP</li>
          <li className="flex items-center gap-2.5"><CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" /> Create your own team &amp; add 3D players</li>
          <li className="flex items-center gap-2.5"><CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" /> Shop official kits, balls &amp; hydration</li>
        </ul>
      </aside>
    </div>
  );
}

export function RegisterPage() {
  const { setMe, refreshCart, addToast, t } = useApp();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [favoriteClub, setFavoriteClub] = useState('');
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [devCode, setDevCode] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const idTrim = identifier.trim();
  const isEmail = idTrim.includes('@');
  const isPhone = idTrim.length > 0 && !isEmail;
  const formattedTarget = isEmail ? idTrim : (isPhone ? (idTrim.startsWith('+') ? idTrim : `+${idTrim}`) : '');

  const sendRegisterOtp = async () => {
    setError('');
    setOtpBusy(true);
    try {
      const res = await api('/api/auth/register/otp/request', {
        method: 'POST',
        body: { identifier: formattedTarget }
      });
      setOtpSent(true);
      setDevCode(res.devCode || '');
      addToast(res.message || 'OTP sent!', 'success');
    } catch (err) {
      setError(err.message);
    } finally {
      setOtpBusy(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const data = await api('/api/auth/register', {
        method: 'POST',
        body: {
          username,
          displayName,
          favoriteClub,
          email: isEmail ? idTrim : undefined,
          phone: isPhone ? formattedTarget : undefined,
          otpCode: otpCode.trim() ? otpCode.trim() : undefined,
          password
        }
      });
      setMe(data.user);
      await refreshCart(data.user);
      addToast('Welcome to Sunny Sport Club!', 'success');
      navigate('/profile');
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto grid lg:grid-cols-12 gap-6 items-stretch my-6 sm:my-10">
      <div className="lg:col-span-7 p-7 sm:p-10 rounded-3xl bg-gradient-to-b from-[#101c33] to-[#0a1222] border border-slate-800/90 shadow-2xl space-y-6">
        <div className="space-y-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 font-extrabold text-[11px] uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5" /> Sunny Sport Club · Profile &amp; OTP
          </span>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight">{t('Join the club')}</h1>
          <p className="text-sm sm:text-base text-slate-400">{t('Create your free Stadium 9v9 profile & verify with OTP.')}</p>
        </div>

        <GoogleButton onError={setError} />

        <form onSubmit={submit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLS}>{t('Username')}</label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-500 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input required value={username} onChange={(e) => setUsername(e.target.value)} placeholder="sunnyfan" className={INPUT_ICON_CLS} />
              </div>
            </div>
            <div>
              <label className={LABEL_CLS}>{t('Display Name')}</label>
              <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder={t('Display name (optional)')} className={INPUT_CLS} />
            </div>
          </div>

          <div>
            <label className={LABEL_CLS}>Email or Phone</label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Mail className="w-4 h-4 text-slate-500 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input required value={identifier} onChange={(e) => { setIdentifier(e.target.value); setOtpSent(false); setDevCode(''); }} placeholder={t('Email or phone (+855...)')} className={INPUT_ICON_CLS} />
              </div>
              {idTrim.length >= 4 && (
                <button type="button" disabled={otpBusy} onClick={sendRegisterOtp} className="px-5 py-3.5 rounded-2xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-xs whitespace-nowrap disabled:opacity-50 transition">
                  {otpBusy ? t('Sending…') : otpSent ? t('Resend OTP') : t('Send OTP')}
                </button>
              )}
            </div>
          </div>

          <DevOtpBanner devCode={devCode} onFill={setOtpCode} t={t} />

          {(otpSent || otpCode) && (
            <div className="p-4 rounded-2xl bg-[#091326] border border-emerald-500/35 space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">{t('6-Digit OTP Verification')}</label>
                <span className="text-[11px] text-slate-400">{t('Optional')}</span>
              </div>
              <OtpPinInput value={otpCode} onChange={setOtpCode} />
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLS}>{t('Favorite Club')}</label>
              <div className="relative">
                <Shield className="w-4 h-4 text-slate-500 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input value={favoriteClub} onChange={(e) => setFavoriteClub(e.target.value)} placeholder={t('Favorite club / team (optional)')} className={INPUT_ICON_CLS} />
              </div>
            </div>
            <div>
              <label className={LABEL_CLS}>{t('Password')}</label>
              <PasswordField minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t('Password (min 8 chars)')} />
            </div>
          </div>

          {error && <p className="text-xs font-bold text-red-300 bg-red-500/10 border border-red-500/30 rounded-2xl px-4 py-3">{error}</p>}

          <button disabled={busy} type="submit" className="w-full py-3.5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm shadow-glow transition">
            {busy ? t('Creating…') : t('Create account')}
          </button>
        </form>

        <p className="text-sm text-slate-400 pt-1">{t('Already a member?')} <Link to="/login" className="text-emerald-400 font-bold hover:underline">{t('Sign in')}</Link></p>
      </div>

      <aside className="lg:col-span-5 p-7 sm:p-10 rounded-3xl bg-gradient-to-br from-[#0b192c] via-[#07111e] to-[#051b14] border border-emerald-500/30 flex flex-col justify-center space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-sky-500/15 border border-sky-400/30 grid place-items-center text-3xl">🛡️</div>
        <h2 className="text-2xl font-black leading-snug">Build your squad &amp; verify in seconds.</h2>
        <ul className="space-y-3 text-sm text-slate-300">
          <li className="flex items-center gap-2.5"><CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0" /> Instant 6-digit OTP via Email or Phone</li>
          <li className="flex items-center gap-2.5"><CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0" /> Create your own 9v9 football team</li>
          <li className="flex items-center gap-2.5"><CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0" /> Add players &amp; edit team logos anytime</li>
          <li className="flex items-center gap-2.5"><CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0" /> Join live match finder &amp; club chat</li>
        </ul>
      </aside>
    </div>
  );
}

export function SsoCallbackPage() {
  const { config, setMe, refreshCart, addToast } = useApp();
  const navigate = useNavigate();
  const [error, setError] = useState('');

  useEffect(() => {
    if (!config.clerkPublishableKey) return;
    completeGoogleSignIn(config.clerkPublishableKey)
      .then(async (user) => {
        setMe(user);
        await refreshCart(user);
        addToast(`Welcome back, ${user.displayName}!`, 'success');
        navigate(['staff', 'admin', 'owner', 'dev'].includes(user.role) ? '/admin' : '/');
      })
      .catch((err) => setError(err.message));
  }, [config.clerkPublishableKey]);

  return (
    <div className="max-w-md mx-auto p-8 rounded-3xl bg-[#0f192d] border border-slate-800 text-center space-y-4 my-10">
      <h2 className="text-xl font-black">{error ? 'Google Sign-In Failed' : 'Completing Google Sign-In…'}</h2>
      {error && <p className="text-sm text-red-400">{error}</p>}
      {error && <Link to="/login" className="inline-block px-5 py-2 rounded-full bg-emerald-500 text-slate-950 font-bold text-sm">Back to Sign in</Link>}
    </div>
  );
}
