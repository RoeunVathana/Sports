import React, { useState, useEffect } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { ShoppingBag, X, Send, Sparkles, Home, Calendar, User, Shield, MapPin, Package, Trophy } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { api } from '../lib/api.js';

function SunnyAIWidget() {
  const { lang, t } = useApp();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([
    { role: 'bot', text: "Hi! I'm Sunny AI ☀ Ask me about 9v9 stadium booking, shop gear, teams, or memberships." }
  ]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const send = async (e) => {
    e?.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    setInput('');
    setMessages((m) => [...m, { role: 'user', text }]);
    setBusy(true);
    try {
      const data = await api('/api/ai/chat', { method: 'POST', body: { message: text, lang } });
      setMessages((m) => [...m, { role: 'bot', text: data.reply }]);
    } catch (err) {
      setMessages((m) => [...m, { role: 'bot', text: `Error: ${err.message}` }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        onClick={() => setOpen((v) => !v)}
        className="fixed right-4 bottom-20 md:bottom-6 z-40 flex items-center gap-2 px-4 py-2.5 rounded-full bg-gradient-to-r from-slate-900 to-emerald-950 border border-emerald-500/40 text-white font-bold text-sm shadow-glow hover:scale-105 transition"
      >
        <Sparkles className="w-4 h-4 text-emerald-400" /> {t('Ask Sunny')}
      </button>

      {open && (
        <div className="fixed right-4 bottom-32 md:bottom-20 z-50 w-[min(380px,calc(100vw-2rem))] h-[480px] bg-[#0b1322] border border-slate-700/70 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
          <div className="px-4 py-3 bg-[#070d18] border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-400 grid place-items-center">☀</div>
              <div>
                <div className="font-extrabold text-sm">Sunny AI</div>
                <div className="text-[11px] text-slate-400">Club helper · instant answers</div>
              </div>
            </div>
            <button onClick={() => setOpen(false)} className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 grid place-items-center">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[85%] px-3.5 py-2 rounded-2xl text-sm whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-emerald-500 text-slate-950 font-semibold'
                    : 'bg-[#13213b] text-slate-100 border border-slate-700/60'
                }`}>
                  {m.text}
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={send} className="p-2.5 border-t border-slate-800 flex gap-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about pitches, shop, teams…"
              className="flex-1 rounded-full bg-[#0f192d] border border-slate-700 px-3.5 py-2 text-sm outline-none focus:border-emerald-500"
            />
            <button type="submit" disabled={busy} className="w-9 h-9 rounded-full bg-emerald-500 text-slate-950 grid place-items-center font-bold">
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}

export function Layout({ children }) {
  const { me, cart, isStaff, toasts, lang, toggleLang, t } = useApp();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const inAdmin = (pathname.startsWith('/admin') || pathname.startsWith('/dashboard')) && isStaff;

  if (inAdmin) {
    return (
      <>
        {children}
        <div className="fixed top-20 right-4 z-50 space-y-2 max-w-xs">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`px-4 py-2.5 rounded-xl text-sm font-bold border shadow-xl ${
                t.tone === 'error'
                  ? 'bg-red-950/95 border-red-500/50 text-red-200'
                  : t.tone === 'success'
                    ? 'bg-emerald-950/95 border-emerald-500/50 text-emerald-200'
                    : 'bg-[#0f192d]/95 border-slate-700 text-slate-100'
              }`}
            >
              {t.message}
            </div>
          ))}
        </div>
      </>
    );
  }

  const navCls = ({ isActive }) =>
    `px-2.5 lg:px-3.5 py-1.5 rounded-full text-xs lg:text-sm font-semibold whitespace-nowrap transition ${
      isActive ? 'bg-emerald-500 text-slate-950 font-extrabold shadow-glow' : 'text-slate-400 hover:text-white hover:bg-white/5'
    }`;

  return (
    <div className="min-h-[100dvh] flex flex-col">
      <header className="sticky top-0 z-40 bg-[#060b14]/92 backdrop-blur-xl border-b border-slate-800/80">
        <div className="w-full max-w-[1800px] mx-auto px-3 sm:px-5 lg:px-6 py-3 flex items-center justify-between gap-2 sm:gap-3">
          <Link to={inAdmin ? '/admin' : '/'} className="flex items-center gap-2 font-extrabold text-base sm:text-lg tracking-tight shrink-0">
            <img src="/icons/club-logo.png" alt="" className="w-8 h-8 rounded-xl shadow-glow shrink-0" />
            <span className="whitespace-nowrap">
              Sunny <span className="text-emerald-400">{inAdmin ? 'Admin' : 'Sport'}</span>
              {!inAdmin && <span className="hidden xl:inline"> Club</span>}
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-1 lg:gap-1.5 overflow-x-auto">
            <>
              <NavLink to="/" end className={navCls}>{t('Home')}</NavLink>
              <NavLink to="/stadium" className={navCls}>{t('Stadiums')}</NavLink>
              <NavLink to="/schedule" className={navCls}>{t('Schedule')}</NavLink>
              <NavLink to="/tournament" className={navCls}>{t('Tournament')}</NavLink>
              <NavLink to="/shop" className={navCls}>{t('Shop')}</NavLink>
              <NavLink to="/community" className={navCls}>{t('Community')}</NavLink>
            </>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              onClick={toggleLang}
              className="px-2.5 sm:px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-extrabold border border-slate-700 bg-[#0f192d] hover:border-emerald-400 text-slate-100 transition"
              title="Switch English / Khmer"
            >
              {lang === 'km' ? 'EN' : 'ខ្មែរ'}
            </button>
            {isStaff && (
              <Link
                to="/admin"
                className="px-2.5 sm:px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-bold border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 flex items-center gap-1.5 whitespace-nowrap"
                title={t('Admin Panel')}
              >
                <Shield className="w-4 h-4 shrink-0" />
                <span className="hidden lg:inline">{t('Admin Panel')}</span>
              </Link>
            )}

            {!inAdmin && (
              <button
                onClick={() => navigate(me ? '/cart' : '/login')}
                className="relative w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#0f192d] border border-slate-700/80 hover:border-emerald-500 grid place-items-center transition shrink-0"
                aria-label="Open store cart page"
              >
                <ShoppingBag className="w-4 h-4" />
                {cart?.count > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#ff6b2c] text-white text-[11px] font-black grid place-items-center">
                    {cart.count}
                  </span>
                )}
              </button>
            )}

            {me ? (
              <Link to="/profile" className="flex items-center gap-2 p-1 sm:pl-1.5 sm:pr-3 rounded-full bg-[#0f192d] border border-slate-700/80 hover:border-emerald-500 text-sm font-bold shrink-0">
                <span className="w-7 h-7 rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 text-slate-950 font-black grid place-items-center text-xs">
                  {(me.displayName || me.username || 'U')[0].toUpperCase()}
                </span>
                <span className="hidden xl:inline max-w-[100px] truncate">{me.displayName}</span>
              </Link>
            ) : (
              <div className="flex items-center gap-1.5">
                <Link to="/login" className="px-3 sm:px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-bold text-slate-300 hover:text-white border border-slate-700 whitespace-nowrap">
                  {t('Sign in')}
                </Link>
                <Link to="/register" className="hidden sm:inline-block px-3.5 py-1.5 rounded-full text-sm font-extrabold bg-emerald-500 text-slate-950 whitespace-nowrap">
                  {t('Join')}
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1800px] mx-auto px-3 sm:px-5 lg:px-6 pt-4 sm:pt-6 pb-28 md:pb-14">{children}</main>

      <footer className="border-t border-slate-800/80 bg-[#04070e] py-7 sm:py-8 px-3 sm:px-5 lg:px-6 mb-16 md:mb-0">
        <div className="w-full max-w-[1800px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs sm:text-sm text-slate-400 text-center sm:text-left">
          <div className="flex items-center gap-2.5">
            <img src="/icons/club-logo.png" alt="" className="w-7 h-7 rounded-lg" />
            <span className="font-bold text-slate-200">Sunny Sport Club · Stadium 9v9</span>
          </div>
          <div>React + Tailwind CSS · NestJS · PostgreSQL</div>
        </div>
      </footer>

      {/* Mobile 5-Tab Bottom Navigation (iPhone Safe-Area Ready) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#060b14]/95 backdrop-blur-xl border-t border-slate-800/90 grid grid-cols-5 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] px-1 shadow-2xl">
        {(inAdmin
          ? [
              ['/admin', 'Overview', Home],
              ['/admin/bookings', 'Bookings', Calendar],
              ['/admin/orders', 'Orders', Package],
              ['/admin/products', 'Shop', ShoppingBag],
              ['/', 'User Site', MapPin]
            ]
          : [
              ['/', 'Home', Home],
              ['/stadium', 'Stadiums', MapPin],
              ['/schedule', 'Schedule', Calendar],
              ['/tournament', 'Tournament', Trophy],
              ['/shop', 'Shop', ShoppingBag]
            ]
        ).map(([to, label, Icon]) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/' || to === '/admin'}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-1 py-1 rounded-xl text-[10px] font-bold transition ${
                isActive ? 'text-emerald-400 bg-emerald-500/10' : 'text-slate-400'
              }`
            }
          >
            <Icon className="w-5 h-5" />
            <span className="truncate max-w-[64px]">{t(label)}</span>
          </NavLink>
        ))}
      </nav>

      {/* Toasts */}
      <div className="fixed top-20 right-4 z-50 space-y-2 max-w-xs">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`px-4 py-2.5 rounded-xl text-sm font-bold border shadow-xl ${
              t.tone === 'error'
                ? 'bg-red-950/95 border-red-500/50 text-red-200'
                : t.tone === 'success'
                  ? 'bg-emerald-950/95 border-emerald-500/50 text-emerald-200'
                  : 'bg-[#0f192d]/95 border-slate-700 text-slate-100'
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>

      {!inAdmin && <SunnyAIWidget />}
    </div>
  );
}
