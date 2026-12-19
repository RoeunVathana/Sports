import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext.jsx';
import { api, startGoogleSignIn, completeGoogleSignIn } from '../lib/api.js';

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
    <div className="space-y-3">
      <button
        type="button"
        disabled={busy}
        onClick={onClick}
        className="w-full py-2.5 px-4 rounded-full bg-white hover:bg-slate-100 text-slate-900 font-bold text-sm flex items-center justify-center gap-2.5 transition"
      >
        <svg viewBox="0 0 24 24" className="w-4 h-4">
          <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
          <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
          <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
          <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
        </svg>
        {busy ? t('Signing in with Google…') : t('Continue with Google')}
      </button>
      <div className="flex items-center gap-3 text-sm text-slate-500">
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
    <div className="max-w-4xl mx-auto grid md:grid-cols-2 gap-5 sm:gap-6 items-stretch my-4 sm:my-6">
      <div className="p-5 sm:p-7 rounded-3xl bg-[#0f192d] border border-slate-800 space-y-5">
        <div>
          <span className="text-emerald-400 font-extrabold text-sm">☀ Sunny Sport Club</span>
          <h1 className="text-3xl font-black mt-1">{t('Welcome back')}</h1>
          <p className="text-base text-slate-400">{t('Sign in to your Stadium 9v9 account.')}</p>
        </div>

        <GoogleButton onError={setError} />

        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-900 border border-slate-800">
          <button
            type="button"
            onClick={() => { setMode('password'); setError(''); }}
            className={`py-2 rounded-lg text-xs font-extrabold transition ${mode === 'password' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'}`}
          >
            {t('Password')}
          </button>
          <button
            type="button"
            onClick={() => { setMode('otp'); setError(''); }}
            className={`py-2 rounded-lg text-xs font-extrabold transition ${mode === 'otp' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'}`}
          >
            {t('Email / Phone OTP')}
          </button>
        </div>

        <form onSubmit={submit} className="space-y-3.5">
          {mode === 'password' ? (
            <>
              <input required value={emailOrUsername} onChange={(e) => setEmailOrUsername(e.target.value)} placeholder="Email, phone or username (e.g. admin or fan)" className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500" />
              <input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500" />
            </>
          ) : (
            <>
              <div className="flex gap-2">
                <input required value={otpTarget} onChange={(e) => setOtpTarget(e.target.value)} placeholder="Email or phone (+85512345678)" className="flex-1 rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500" />
                <button type="button" disabled={otpBusy || !otpTarget.trim()} onClick={sendLoginOtp} className="px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-xs whitespace-nowrap disabled:opacity-50">
                  {otpBusy ? t('Sending…') : otpSent ? t('Resend OTP') : t('Send OTP')}
                </button>
              </div>
              {devCode && (
                <div className="px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-400/40 text-xs text-amber-200 font-bold">
                  {t('Test OTP Code')}: <span className="font-mono text-sm text-white">{devCode}</span>
                </div>
              )}
              <input required value={otpCode} onChange={(e) => setOtpCode(e.target.value)} placeholder={t('Enter 6-digit OTP code')} maxLength={6} className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2.5 text-sm tracking-widest font-mono outline-none focus:border-emerald-500" />
            </>
          )}
          {error && <p className="text-xs font-bold text-red-400">{error}</p>}
          <button disabled={busy} type="submit" className="w-full py-3 rounded-full bg-emerald-500 text-slate-950 font-extrabold shadow-glow">
            {busy ? t('Signing in…') : mode === 'otp' ? t('Verify OTP & Sign in') : t('Sign in')}
          </button>
        </form>

        <p className="text-sm text-slate-400">
          {t('New here?')} <Link to="/register" className="text-emerald-400 font-bold hover:underline">{t('Create an account')}</Link>
        </p>
      </div>

      <aside className="p-6 sm:p-8 rounded-3xl bg-gradient-to-br from-[#0b192c] via-[#07111e] to-[#051b14] border border-emerald-500/30 flex flex-col justify-center space-y-4">
        <div className="text-4xl">🏟️</div>
        <h2 className="text-2xl font-black">One club. Every side of the game.</h2>
        <ul className="space-y-2 text-sm text-slate-300">
          <li>✓ Book Stadium 9v9 slots in seconds</li>
          <li>✓ Create your profile & verify with OTP</li>
          <li>✓ Create your own team & add players</li>
          <li>✓ Shop official kits, balls & hydration</li>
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
    <div className="max-w-md mx-auto p-5 sm:p-7 rounded-3xl bg-[#0f192d] border border-slate-800 space-y-5 my-4 sm:my-6">
      <div>
        <h1 className="text-3xl font-black">{t('Join the club')}</h1>
        <p className="text-base text-slate-400">{t('Create your free Stadium 9v9 profile & verify with OTP.')}</p>
      </div>
      <GoogleButton onError={setError} />
      <form onSubmit={submit} className="space-y-3">
        <input required value={username} onChange={(e) => setUsername(e.target.value)} placeholder={t('Username (e.g. sunnyfan)')} className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2.5 text-sm" />
        <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder={t('Display name (optional)')} className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2.5 text-sm" />
        <div className="flex gap-2">
          <input required value={identifier} onChange={(e) => { setIdentifier(e.target.value); setOtpSent(false); setDevCode(''); }} placeholder={t('Email or phone (+855...)')} className="flex-1 rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2.5 text-sm" />
          {idTrim.length >= 4 && (
            <button type="button" disabled={otpBusy} onClick={sendRegisterOtp} className="px-3.5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-xs whitespace-nowrap disabled:opacity-50">
              {otpBusy ? t('Sending…') : otpSent ? t('Resend OTP') : t('Send OTP')}
            </button>
          )}
        </div>
        {devCode && (
          <div className="px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-400/40 text-xs text-amber-200 font-bold">
            {t('Test OTP Code')}: <span className="font-mono text-sm text-white">{devCode}</span>
          </div>
        )}
        {(otpSent || otpCode) && (
          <input value={otpCode} onChange={(e) => setOtpCode(e.target.value)} placeholder={t('Enter 6-digit OTP code (optional)')} maxLength={6} className="w-full rounded-xl bg-slate-900 border border-emerald-500/50 px-3.5 py-2.5 text-sm tracking-widest font-mono" />
        )}
        <input value={favoriteClub} onChange={(e) => setFavoriteClub(e.target.value)} placeholder={t('Favorite club / team (optional)')} className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2.5 text-sm" />
        <input required type="password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t('Password (min 8 chars)')} className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2.5 text-sm" />
        {error && <p className="text-xs font-bold text-red-400">{error}</p>}
        <button disabled={busy} type="submit" className="w-full py-3 rounded-full bg-emerald-500 text-slate-950 font-extrabold shadow-glow">
          {busy ? t('Creating…') : t('Create account')}
        </button>
      </form>
      <p className="text-sm text-slate-400">{t('Already a member?')} <Link to="/login" className="text-emerald-400 font-bold">{t('Sign in')}</Link></p>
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
