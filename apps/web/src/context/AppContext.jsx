import React, { createContext, useContext, useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ShieldAlert, Sparkles, Trash2, X, CheckCircle2, XCircle, Info } from 'lucide-react';
import { api } from '../lib/api.js';
import { createTranslator } from '../lib/i18n.js';

const AppContext = createContext(null);

function CustomDialogPortal({ dialog, onClose }) {
  const [value, setValue] = useState(dialog?.defaultValue || '');
  const inputRef = useRef(null);

  useEffect(() => {
    setValue(dialog?.defaultValue || '');
    if (dialog?.kind === 'prompt') {
      setTimeout(() => inputRef.current?.focus(), 30);
    }
    const onKey = (e) => {
      if (e.key === 'Escape') onClose(dialog?.kind === 'confirm' ? false : null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dialog, onClose]);

  if (!dialog || typeof document === 'undefined') return null;

  const isAlert = dialog.kind === 'alert';
  const isSuccess = dialog.tone === 'success';
  const isDanger = dialog.tone === 'danger' || dialog.tone === 'error';
  const submit = (e) => {
    e.preventDefault();
    if (dialog.kind === 'confirm' || isAlert) onClose(true);
    else onClose(value.trim() ? value.trim() : null);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] bg-black/75 backdrop-blur-md flex items-center justify-center p-4 animate-backdrop"
      onClick={() => onClose(dialog.kind === 'confirm' ? false : isAlert ? true : null)}
    >
      <form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md rounded-3xl overflow-hidden bg-gradient-to-b from-[#0f192e] to-[#080f1e] border shadow-2xl animate-modal-pop ${
          isDanger
            ? 'border-red-500/45 shadow-red-950/50'
            : isSuccess
              ? 'border-emerald-400/55 shadow-emerald-950/50'
              : 'border-emerald-500/40 shadow-emerald-950/40'
        }`}
      >
        <div className={`h-1.5 w-full bg-gradient-to-r ${
          isDanger
            ? 'from-red-500 via-orange-500 to-rose-500'
            : isSuccess
              ? 'from-emerald-400 via-teal-300 to-emerald-500'
              : 'from-emerald-400 via-indigo-500 to-emerald-400'
        }`} />

        {isAlert ? (
          <div className="p-6 text-center space-y-4">
            <div className={`w-16 h-16 rounded-full mx-auto grid place-items-center border-2 shadow-xl ${
              isDanger
                ? 'bg-red-500/15 border-red-400/50 text-red-400'
                : isSuccess
                  ? 'bg-emerald-500/15 border-emerald-400/60 text-emerald-400'
                  : 'bg-sky-500/15 border-sky-400/50 text-sky-300'
            }`}>
              {isDanger ? <XCircle className="w-8 h-8" /> : isSuccess ? <CheckCircle2 className="w-8 h-8" /> : <Info className="w-8 h-8" />}
            </div>
            <div className="space-y-1">
              <h3 className="text-xl font-black text-white">{dialog.title}</h3>
              {dialog.subtitle && <p className="text-xs font-bold text-slate-400">{dialog.subtitle}</p>}
              {dialog.message && <p className="text-sm text-slate-200 leading-relaxed pt-1">{dialog.message}</p>}
            </div>
            <button
              type="submit"
              className={`w-full py-3 rounded-2xl text-sm font-black transition shadow-lg ${
                isDanger
                  ? 'bg-gradient-to-r from-red-500 to-rose-600 hover:brightness-110 text-white'
                  : 'bg-gradient-to-r from-emerald-500 to-teal-400 hover:brightness-110 text-slate-950'
              }`}
            >
              {dialog.confirmText || (isDanger ? 'Close' : 'OK')}
            </button>
          </div>
        ) : (
        <div className="p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-2xl grid place-items-center shrink-0 border ${
                isDanger
                  ? 'bg-red-500/15 border-red-500/35 text-red-400'
                  : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
              }`}>
                {isDanger ? <Trash2 className="w-5 h-5" /> : dialog.kind === 'prompt' ? <Sparkles className="w-5 h-5" /> : <ShieldAlert className="w-5 h-5" />}
              </div>
              <div>
                <h3 className="text-lg font-black text-white leading-tight">{dialog.title}</h3>
                {dialog.subtitle && <p className="text-xs text-slate-400 mt-0.5">{dialog.subtitle}</p>}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onClose(dialog.kind === 'confirm' ? false : null)}
              className="w-8 h-8 rounded-full bg-slate-800/80 hover:bg-slate-700 grid place-items-center text-slate-300 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {dialog.message && (
            <p className="text-sm text-slate-300 leading-relaxed">{dialog.message}</p>
          )}

          {dialog.kind === 'prompt' && (
            dialog.multiline ? (
              <textarea
                ref={inputRef}
                rows={3}
                required
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder={dialog.placeholder || 'Type details here…'}
                className="w-full rounded-2xl bg-[#060c18] border border-slate-700 focus:border-emerald-400 px-4 py-3 text-sm text-white placeholder:text-slate-500 outline-none transition"
              />
            ) : (
              <input
                ref={inputRef}
                required
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder={dialog.placeholder || 'Enter value…'}
                className="w-full rounded-2xl bg-[#060c18] border border-slate-700 focus:border-emerald-400 px-4 py-3 text-sm text-white placeholder:text-slate-500 outline-none transition"
              />
            )
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => onClose(dialog.kind === 'confirm' ? false : null)}
              className="px-4 py-2.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-slate-200 text-xs font-bold transition"
            >
              {dialog.cancelText || 'Cancel'}
            </button>
            <button
              type="submit"
              className={`px-5 py-2.5 rounded-xl text-xs font-black transition shadow-lg ${
                isDanger
                  ? 'bg-gradient-to-r from-red-500 to-rose-600 hover:brightness-110 text-white'
                  : 'bg-gradient-to-r from-emerald-500 to-emerald-600 hover:brightness-110 text-slate-950'
              }`}
            >
              {dialog.confirmText || (isDanger ? 'Delete' : 'Confirm')}
            </button>
          </div>
        </div>
        )}
      </form>
    </div>,
    document.body
  );
}

export function AppProvider({ children }) {
  const [config, setConfig] = useState({ clubName: 'Sunny Sport Club', currency: 'USD', googleAuthEnabled: false, membershipTiers: [] });
  const [me, setMe] = useState(null);
  const [cart, setCart] = useState(null);
  const [loading, setLoading] = useState(true);
  const [cartOpen, setCartOpen] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [dialog, setDialog] = useState(null);
  const dialogResolveRef = useRef(null);
  const [lang, setLangState] = useState(() => {
    try { return localStorage.getItem('sunny_lang') === 'km' ? 'km' : 'en'; } catch { return 'en'; }
  });
  const [bookingAlerts, setBookingAlerts] = useState([]);

  const openDialog = useCallback((opts) => new Promise((resolve) => {
    dialogResolveRef.current = resolve;
    setDialog(opts);
  }), []);

  const closeDialog = useCallback((result) => {
    setDialog(null);
    const fn = dialogResolveRef.current;
    dialogResolveRef.current = null;
    if (fn) fn(result);
  }, []);

  const confirmDialog = useCallback((opts) => openDialog({
    kind: 'confirm',
    tone: 'danger',
    title: 'Confirm Action',
    ...(typeof opts === 'string' ? { message: opts } : opts)
  }), [openDialog]);

  const promptDialog = useCallback((opts) => openDialog({
    kind: 'prompt',
    tone: 'primary',
    title: 'Enter Details',
    ...(typeof opts === 'string' ? { message: opts } : opts)
  }), [openDialog]);

  const alertDialog = useCallback((opts) => openDialog({
    kind: 'alert',
    tone: 'success',
    title: opts?.tone === 'error' ? 'Failed' : 'Success',
    ...(typeof opts === 'string' ? { message: opts } : opts)
  }), [openDialog]);

  const setLang = useCallback((next) => {
    const valid = next === 'km' ? 'km' : 'en';
    setLangState(valid);
    try { localStorage.setItem('sunny_lang', valid); } catch { /* ignore */ }
    document.documentElement.lang = valid;
  }, []);

  const toggleLang = useCallback(() => setLang(lang === 'km' ? 'en' : 'km'), [lang, setLang]);
  const t = useMemo(() => createTranslator(lang), [lang]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const addToast = useCallback((message, tone = 'info') => {
    const id = Date.now() + Math.random();
    const translated = t(String(message ?? ''));
    setToasts((prev) => [...prev.slice(-3), { id, message: translated, tone }]);
    setTimeout(() => setToasts((prev) => prev.filter((item) => item.id !== id)), 3800);
  }, [t]);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshCart = useCallback(async (userOverride) => {
    const activeUser = userOverride !== undefined ? userOverride : me;
    if (!activeUser) {
      setCart(null);
      return;
    }
    try {
      const data = await api('/api/cart');
      setCart(data);
    } catch {
      setCart(null);
    }
  }, [me]);

  const refreshMe = useCallback(async () => {
    try {
      const data = await api('/api/auth/me');
      setMe(data.user);
      await refreshCart(data.user);
      return data.user;
    } catch {
      setMe(null);
      setCart(null);
      return null;
    }
  }, [refreshCart]);

  const refreshConfig = useCallback(async () => {
    try {
      const cfg = await api('/api/config');
      setConfig(cfg);
      return cfg;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    (async () => {
      await refreshConfig();
      await refreshMe();
      setLoading(false);
    })();
  }, []);

  const logout = useCallback(async () => {
    try { await api('/api/auth/logout', { method: 'POST' }); } catch { /* ignore */ }
    try { if (window.Clerk?.session) await window.Clerk.signOut(); } catch { /* ignore */ }
    setMe(null);
    setCart(null);
    addToast('Signed out', 'info');
  }, [addToast]);

  const isStaff = Boolean(me && ['staff', 'admin', 'owner', 'dev'].includes(me.role));
  const isAdmin = Boolean(me && ['admin', 'owner', 'dev'].includes(me.role));

  useEffect(() => {
    if (!isStaff || typeof EventSource === 'undefined') return undefined;
    const es = new EventSource('/api/v1/admin/bookings/stream');
    es.addEventListener('booking', (evt) => {
      try {
        const b = JSON.parse(evt.data);
        setBookingAlerts((prev) => [{ ...b, read: false }, ...prev].slice(0, 25));
        try {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (AudioCtx) {
            const ac = new AudioCtx();
            const now = ac.currentTime;
            [[880, 0, 0.12], [1174.66, 0.11, 0.18]].forEach(([freq, offset, dur]) => {
              const osc = ac.createOscillator();
              const gain = ac.createGain();
              osc.type = 'sine';
              osc.frequency.setValueAtTime(freq, now + offset);
              gain.gain.setValueAtTime(0.06, now + offset);
              gain.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);
              osc.connect(gain);
              gain.connect(ac.destination);
              osc.start(now + offset);
              osc.stop(now + offset + dur);
            });
          }
        } catch { /* ignore audio autoplay restrictions */ }
        const total = (Number(b.totalCents || 0) / 100).toFixed(2);
        addToast(`🔔 ${t('New Booking')} #${b.id}: ${b.customerName} · ${b.date} ($${total})`, 'success');
      } catch { /* ignore */ }
    });
    return () => es.close();
  }, [isStaff, addToast, t]);

  const unreadAlertCount = bookingAlerts.filter((a) => !a.read).length;
  const markBookingAlertsRead = useCallback(() => {
    setBookingAlerts((prev) => prev.map((a) => ({ ...a, read: true })));
  }, []);
  const clearBookingAlerts = useCallback(() => setBookingAlerts([]), []);
  const heroCoverUrl = config?.heroCover === 'NONE'
    ? null
    : (config?.heroCover || '/assets/stadium-hero.jpg');

  return (
    <AppContext.Provider value={{
      config, heroCoverUrl, refreshConfig, me, setMe, cart, setCart, loading, cartOpen, setCartOpen,
      toasts, addToast, dismissToast, refreshMe, refreshCart, logout, isStaff, isAdmin,
      bookingAlerts, unreadAlertCount, markBookingAlertsRead, clearBookingAlerts,
      lang, setLang, toggleLang, t, confirmDialog, promptDialog, alertDialog
    }}>
      {children}
      <CustomDialogPortal dialog={dialog} onClose={closeDialog} />
    </AppContext.Provider>
  );
}

export const useApp = () => useContext(AppContext);
