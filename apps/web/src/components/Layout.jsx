import React, { useState, useEffect } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  ShoppingBag, X, Send, Sparkles, Home, Calendar, Shield, MapPin, Package,
  Trophy, Users, CheckCircle2, AlertCircle, Info, Clock, Phone, Menu, CreditCard, LogOut
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { api } from '../lib/api.js';

function ToastStack({ toasts, onDismiss, t }) {
  if (!toasts?.length) return null;
  return (
    <div className="fixed top-20 inset-x-3 sm:left-auto sm:right-4 z-[9998] space-y-2.5 sm:max-w-sm sm:w-full pointer-events-none">
      {toasts.map((item) => {
        const isErr = item.tone === 'error';
        const isOk = item.tone === 'success';
        const Icon = isErr ? AlertCircle : isOk ? CheckCircle2 : Info;
        const label = isErr ? t('Failed') : isOk ? t('Success') : t('Notice');
        return (
          <div
            key={item.id}
            className={`animate-toast pointer-events-auto relative overflow-hidden flex items-start gap-3 p-3.5 rounded-2xl border backdrop-blur-2xl shadow-2xl ${
              isErr
                ? 'bg-gradient-to-r from-red-950/95 to-[#160a12]/95 border-red-500/60 text-red-100'
                : isOk
                  ? 'bg-gradient-to-r from-emerald-950/95 to-[#071916]/95 border-emerald-400/60 text-emerald-50'
                  : 'bg-gradient-to-r from-[#0f192d]/95 to-[#091021]/95 border-indigo-400/50 text-slate-100'
            }`}
          >
            <div className={`w-8 h-8 rounded-xl grid place-items-center shrink-0 ${
              isErr ? 'bg-red-500/20 text-red-400' : isOk ? 'bg-emerald-500/20 text-emerald-400' : 'bg-sky-500/20 text-sky-400'
            }`}>
              <Icon className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
              <div className={`text-[10px] font-black uppercase tracking-wider ${
                isErr ? 'text-red-300' : isOk ? 'text-emerald-300' : 'text-sky-300'
              }`}>
                {label}
              </div>
              <div className="text-xs sm:text-sm font-bold leading-snug break-words mt-0.5">{item.message}</div>
            </div>
            {onDismiss && (
              <button
                type="button"
                onClick={() => onDismiss(item.id)}
                className="w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 grid place-items-center text-slate-300 shrink-0 transition"
                aria-label="Close alert"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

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
        className="fixed right-4 bottom-20 md:bottom-6 z-40 flex items-center gap-2 px-4 py-2.5 rounded-full bg-gradient-to-r from-[#0d192e] via-[#0e2629] to-emerald-950 border border-emerald-400/45 text-white font-extrabold text-sm shadow-glow hover:scale-105 active:scale-95 transition"
      >
        <Sparkles className="w-4 h-4 text-emerald-400" /> {t('Ask Sunny')}
      </button>

      {open && (
        <div className="fixed right-4 bottom-32 md:bottom-20 z-50 w-[min(390px,calc(100vw-2rem))] h-[490px] bg-[#0a1222]/98 backdrop-blur-xl border border-emerald-500/35 rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-toast">
          <div className="px-4 py-3.5 bg-gradient-to-r from-[#081020] to-[#0a1d1f] border-b border-white/10 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 text-slate-950 font-black grid place-items-center shadow">☀</div>
              <div>
                <div className="font-black text-sm text-white">{t('Sunny AI Concierge')}</div>
                <div className="text-[11px] text-emerald-300 font-semibold">{t('Instant 9v9 booking & club help')}</div>
              </div>
            </div>
            <button onClick={() => setOpen(false)} className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 grid place-items-center transition">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[85%] px-3.5 py-2.5 rounded-2xl text-sm whitespace-pre-wrap leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-bold rounded-br-md'
                    : 'bg-[#121e36] text-slate-100 border border-white/10 rounded-bl-md'
                }`}>
                  {m.text}
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={send} className="p-3 border-t border-white/10 bg-[#070d19] flex gap-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about pitches, shop, teams…"
              className="flex-1 rounded-full bg-[#0f192d] border border-slate-700 px-4 py-2 text-sm outline-none focus:border-emerald-400 text-white"
            />
            <button type="submit" disabled={busy} className="w-10 h-10 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 grid place-items-center font-bold shrink-0 transition">
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}

export function Layout({ children }) {
  const { me, cart, isStaff, toasts, dismissToast, lang, toggleLang, logout, t } = useApp();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const inAdmin = (pathname.startsWith('/admin') || pathname.startsWith('/dashboard')) && isStaff;

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  if (inAdmin) {
    return (
      <>
        {children}
        <ToastStack toasts={toasts} onDismiss={dismissToast} t={t} />
      </>
    );
  }

  const navCls = ({ isActive }) =>
    `px-2.5 lg:px-4 py-1.5 rounded-full text-xs lg:text-sm font-bold whitespace-nowrap transition-all shrink-0 ${
      isActive
        ? 'bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black shadow-md shadow-emerald-500/25'
        : 'text-slate-300 hover:text-white hover:bg-white/[0.07]'
    }`;

  return (
    <div className="min-h-[100dvh] flex flex-col">
      {/* Sleek Glass Header with Pill Navigation */}
      <header className="sticky top-0 z-40 bg-[#050a14]/82 backdrop-blur-2xl border-b border-white/[0.08] shadow-[0_8px_32px_rgba(0,0,0,0.45)]">
        <div className="h-[2px] w-full bg-gradient-to-r from-emerald-500/80 via-sky-400/70 to-indigo-500/80" />
        <div className="w-full max-w-[1800px] mx-auto px-3 sm:px-5 lg:px-6 py-2.5 flex items-center justify-between gap-2 sm:gap-4">
          <Link to="/" className="flex items-center gap-2.5 font-black text-base sm:text-lg tracking-tight shrink-0 group">
            <img src="/icons/club-logo.png" alt="Sunny Sport Club" className="w-9 h-9 rounded-xl shadow-glow shrink-0 group-hover:scale-105 transition" />
            <div className="leading-none">
              <span className="whitespace-nowrap block">
                Sunny <span className="text-emerald-400">Sport</span>
                <span className="hidden xl:inline"> Club</span>
              </span>
              <span className="hidden xl:block text-[10px] font-bold uppercase tracking-widest text-slate-400 mt-0.5">
                Stadium 9v9 · Phnom Penh
              </span>
            </div>
          </Link>

          {/* Unified Pill Navbar */}
          <nav className="hidden md:flex items-center gap-0.5 lg:gap-1 p-1 rounded-full bg-white/[0.04] border border-white/[0.09] backdrop-blur-md min-w-0 overflow-x-auto max-w-full">
            <NavLink to="/" end className={navCls}>{t('Home')}</NavLink>
            <NavLink to="/stadium" className={navCls}>{t('Stadiums')}</NavLink>
            <NavLink to="/schedule" className={navCls}>{t('Schedule')}</NavLink>
            <NavLink to="/tournament" className={navCls}>{t('Tournament')}</NavLink>
            <NavLink to="/shop" className={navCls}>{t('Shop')}</NavLink>
            <NavLink to="/community" className={navCls}>{t('Community')}</NavLink>
          </nav>

          {/* Right Utility Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              onClick={toggleLang}
              className="px-3 py-1.5 rounded-full text-xs sm:text-sm font-black border border-white/15 bg-white/[0.05] hover:border-emerald-400/70 hover:text-emerald-300 text-slate-100 transition"
              title="Switch English / Khmer"
            >
              {lang === 'km' ? 'EN' : 'ខ្មែរ'}
            </button>

            {isStaff && (
              <Link
                to="/admin"
                className="px-3 py-1.5 rounded-full text-xs sm:text-sm font-extrabold border border-emerald-400/45 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500 hover:text-slate-950 flex items-center gap-1.5 whitespace-nowrap transition"
                title={t('Admin Panel')}
              >
                <Shield className="w-4 h-4 shrink-0" />
                <span className="hidden lg:inline">{t('Admin Panel')}</span>
              </Link>
            )}

            <button
              onClick={() => navigate(me ? '/cart' : '/login')}
              className="relative w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white/[0.05] border border-white/15 hover:border-emerald-400 hover:bg-emerald-500/15 grid place-items-center transition shrink-0"
              aria-label="Open store cart page"
            >
              <ShoppingBag className="w-4 h-4" />
              {cart?.count > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-gradient-to-r from-[#ff6b2c] to-orange-500 text-white text-[10px] font-black grid place-items-center shadow">
                  {cart.count}
                </span>
              )}
            </button>

            {me ? (
              <Link
                to="/profile"
                className="flex items-center gap-2 p-1 sm:pl-1 sm:pr-3 rounded-full bg-white/[0.05] border border-white/15 hover:border-emerald-400 text-sm font-bold shrink-0 transition"
              >
                {me.avatar ? (
                  <img src={me.avatar} alt="" className="w-7 h-7 rounded-full object-cover border border-emerald-400/60 shadow shrink-0" />
                ) : (
                  <span className="w-7 h-7 rounded-full bg-gradient-to-br from-emerald-400 to-teal-500 text-slate-950 font-black grid place-items-center text-xs shadow shrink-0">
                    {(me.displayName || me.username || 'U')[0].toUpperCase()}
                  </span>
                )}
                <span className="hidden xl:inline max-w-[100px] truncate text-xs font-extrabold">{me.displayName}</span>
              </Link>
            ) : (
              <div className="flex items-center gap-1.5">
                <Link to="/login" className="px-4 py-2 rounded-full text-xs sm:text-sm font-bold text-slate-200 hover:text-white border border-white/15 hover:border-white/35 whitespace-nowrap transition">
                  {t('Sign in')}
                </Link>
                <Link to="/register" className="hidden sm:inline-block px-4 py-2 rounded-full text-sm font-black bg-gradient-to-r from-emerald-500 to-teal-400 hover:brightness-110 text-slate-950 whitespace-nowrap shadow-glow transition">
                  {t('Join')}
                </Link>
              </div>
            )}

            {/* Mobile Menu Toggle Button */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle mobile menu"
              className={`md:hidden w-9 h-9 rounded-full border grid place-items-center shrink-0 transition-all duration-200 active:scale-90 ${
                mobileMenuOpen
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300 rotate-90'
                  : 'bg-white/[0.07] border-white/15 hover:border-emerald-400 text-slate-100'
              }`}
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Sub-Navbar Strip (Smooth Horizontal Scroll) */}
        <div className="md:hidden border-t border-white/[0.06] bg-[#040812]/90 px-3 py-2 flex items-center gap-2 overflow-x-auto no-scrollbar touch-pan-x scroll-smooth">
          {[
            ['/', 'Home', true],
            ['/stadium', 'Stadiums', false],
            ['/schedule', 'Schedule', false],
            ['/tournament', 'Tournament', false],
            ['/shop', 'Shop', false],
            ['/community', 'Community', false]
          ].map(([to, lbl, isEnd]) => (
            <NavLink
              key={to}
              to={to}
              end={isEnd}
              className={({ isActive }) =>
                `px-3.5 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap shrink-0 transition-all active:scale-95 ${
                  isActive
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black shadow-md shadow-emerald-500/25'
                    : 'bg-white/[0.05] text-slate-300 border border-white/[0.08] hover:text-white'
                }`
              }
            >
              {t(lbl)}
            </NavLink>
          ))}
        </div>
      </header>

      {/* Mobile Slide-In Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex justify-end animate-backdrop"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-72 max-w-[85vw] h-full bg-[#080f1e] border-l border-white/10 p-4 flex flex-col justify-between shadow-2xl overflow-y-auto animate-drawer-right"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-white/10">
                <div className="flex items-center gap-2">
                  <img src="/icons/club-logo.png" alt="" className="w-8 h-8 rounded-xl" />
                  <div>
                    <div className="font-black text-sm text-white">Sunny Sport Club</div>
                    <div className="text-[10px] text-emerald-400 font-bold">Stadium 9v9</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-8 h-8 rounded-full bg-white/10 grid place-items-center text-slate-200"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-1">
                {[
                  ['/', 'Home', Home],
                  ['/stadium', 'Stadiums', MapPin],
                  ['/schedule', 'Schedule', Calendar],
                  ['/tournament', 'Tournament', Trophy],
                  ['/shop', 'Shop', ShoppingBag],
                  ['/community', 'Community', Users],
                  ['/orders', 'Orders', Package]
                ].map(([to, lbl, Icon]) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={to === '/'}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-bold transition ${
                        isActive
                          ? 'bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black'
                          : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{t(lbl)}</span>
                  </NavLink>
                ))}
              </div>

              {isStaff && (
                <div className="pt-2 border-t border-white/10 space-y-1.5">
                  <div className="px-2 text-[10px] font-black uppercase tracking-widest text-slate-500">Staff &amp; Admin</div>
                  <Link
                    to="/admin"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-sm font-extrabold"
                  >
                    <Shield className="w-4 h-4" /> {t('Admin Panel')}
                  </Link>
                  <Link
                    to="/dashboard"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-indigo-500/15 border border-indigo-500/35 text-indigo-300 text-sm font-extrabold"
                  >
                    <CreditCard className="w-4 h-4" /> POS Register
                  </Link>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-white/10 space-y-2">
              <button
                type="button"
                onClick={toggleLang}
                className="w-full py-2.5 px-3 rounded-xl bg-white/[0.05] border border-white/10 text-xs font-extrabold text-slate-200 flex items-center justify-between"
              >
                <span>Language</span>
                <span className="text-emerald-400">{lang === 'km' ? 'ភាសាខ្មែរ (KM)' : 'English (EN)'}</span>
              </button>

              {me ? (
                <button
                  type="button"
                  onClick={async () => {
                    setMobileMenuOpen(false);
                    await logout();
                    navigate('/');
                  }}
                  className="w-full py-2.5 px-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-xs font-extrabold flex items-center justify-center gap-1.5"
                >
                  <LogOut className="w-4 h-4" /> {t('Sign out')}
                </button>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    to="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="py-2.5 rounded-xl bg-white/10 text-center text-xs font-bold text-white"
                  >
                    {t('Sign in')}
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setMobileMenuOpen(false)}
                    className="py-2.5 rounded-xl bg-emerald-500 text-center text-xs font-black text-slate-950"
                  >
                    {t('Join')}
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <main key={pathname} className="flex-1 w-full max-w-[1800px] mx-auto px-3 sm:px-5 lg:px-6 pt-4 sm:pt-6 pb-28 md:pb-14 animate-page-enter">
        {children}
      </main>

      {/* Modern Multi-Column Club Footer */}
      <footer className="border-t border-white/[0.08] bg-gradient-to-b from-[#050914] to-[#03060c] pt-10 pb-8 px-3 sm:px-5 lg:px-6 mb-16 md:mb-0">
        <div className="w-full max-w-[1800px] mx-auto space-y-8">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-8">
            <div className="space-y-3 lg:col-span-2">
              <div className="flex items-center gap-2.5">
                <img src="/icons/club-logo.png" alt="" className="w-9 h-9 rounded-xl shadow-glow" />
                <div>
                  <div className="font-black text-base text-white">Sunny Sport Club · Stadium 9v9</div>
                  <div className="text-xs text-emerald-400 font-bold">Phnom Penh Premier Football Arena</div>
                </div>
              </div>
              <p className="text-xs sm:text-sm text-slate-400 max-w-md leading-relaxed">
                Book FIFA-grade 9v9 &amp; 11v11 pitches under stadium floodlights, explore our 2D/3D/360° arena, organize teams &amp; tournaments, and order matchday gear directly to your field.
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="text-xs font-black uppercase tracking-widest text-slate-300">{t('Explore')}</div>
              <div className="grid grid-cols-2 gap-1.5 text-xs text-slate-400">
                <Link to="/stadium" className="hover:text-emerald-300 transition">{t('9v9 Stadiums')}</Link>
                <Link to="/schedule" className="hover:text-emerald-300 transition">{t('Match Schedule')}</Link>
                <Link to="/tournament" className="hover:text-emerald-300 transition">{t('Tournaments')}</Link>
                <Link to="/shop" className="hover:text-emerald-300 transition">{t('Sports Shop')}</Link>
                <Link to="/community" className="hover:text-emerald-300 transition">{t('Match Finder')}</Link>
                <Link to="/profile" className="hover:text-emerald-300 transition">{t('My Account')}</Link>
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="text-xs font-black uppercase tracking-widest text-slate-300">{t('Stadium Info')}</div>
              <div className="space-y-1.5 text-xs text-slate-400">
                <div className="flex items-center gap-2"><MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> Street 271, Sen Sok, Phnom Penh</div>
                <div className="flex items-center gap-2"><Clock className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> Daily 08:00 AM – 10:00 PM</div>
                <div className="flex items-center gap-2"><Phone className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> +855 16 212 268</div>
              </div>
            </div>
          </div>

          <div className="pt-5 border-t border-white/[0.06] flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
            <div>© {new Date().getFullYear()} Sunny Sport Club · Stadium 9v9. All rights reserved.</div>
            <div className="flex items-center gap-3">
              <span>KHR &amp; USD Supported</span>
              <span>·</span>
              <span>Asia/Phnom_Penh</span>
            </div>
          </div>
        </div>
      </footer>

      {/* Mobile 5-Tab Bottom Navigation (iPhone Safe-Area Ready) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#060b14]/95 backdrop-blur-2xl border-t border-white/10 grid grid-cols-5 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] px-1 shadow-2xl">
        {[
          ['/', 'Home', Home],
          ['/stadium', 'Stadiums', MapPin],
          ['/tournament', 'Cup', Trophy],
          ['/shop', 'Shop', ShoppingBag],
          ['/community', 'Community', Users]
        ].map(([to, label, Icon]) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-1 py-1.5 rounded-2xl text-[10px] font-extrabold transition ${
                isActive ? 'text-emerald-400 bg-emerald-500/12' : 'text-slate-400 hover:text-slate-200'
              }`
            }
          >
            <Icon className="w-5 h-5" />
            <span className="truncate max-w-[64px]">{t(label)}</span>
          </NavLink>
        ))}
      </nav>

      <ToastStack toasts={toasts} onDismiss={dismissToast} t={t} />
      <SunnyAIWidget />
    </div>
  );
}
