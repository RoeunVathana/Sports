import React, { useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Home, Radio, ShoppingBag, MapPin, Calendar, Package, Users, Shield,
  AlertTriangle, CheckSquare, BookOpen, FileText, CreditCard, Search,
  Bell, ArrowUpRight, Menu, X, Trophy, Building2, Tag, Printer, Wallet, LogOut, QrCode
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';

const SIDEBAR_SECTIONS = [
  {
    title: 'Operations',
    items: [
      { to: '/admin', label: 'Overview', icon: Home, end: true },
      { to: '/dashboard', label: 'POS Register', icon: CreditCard, badge: 'POS', badgeTone: 'bg-emerald-400 text-slate-950' },
      { to: '/admin/live-ops', label: 'Live Ops', icon: Radio, badge: 'LIVE', badgeTone: 'bg-red-500 text-white' },
      { to: '/admin/bookings', label: 'Bookings', icon: Calendar },
      { to: '/admin/finance', label: 'Income & Expense', icon: Wallet, badge: '+-', badgeTone: 'bg-emerald-400 text-slate-950' },
      { to: '/admin/reports', label: 'Reports & Print', icon: Printer, badge: 'PDF', badgeTone: 'bg-sky-400 text-slate-950' }
    ]
  },
  {
    title: 'Stadium & Club',
    items: [
      { to: '/admin/pitches', label: 'Pitches', icon: MapPin },
      { to: '/admin/venues', label: 'Venues', icon: Building2 },
      { to: '/admin/tournament', label: 'Tournament', icon: Trophy, badge: 'CUP', badgeTone: 'bg-amber-400 text-slate-950' },
      { to: '/admin/friendly-results', label: 'Friendly Results', icon: Trophy, badge: 'FT', badgeTone: 'bg-emerald-400 text-slate-950' },
      { to: '/admin/teams', label: 'Teams', icon: Trophy },
      { to: '/admin/players', label: 'Players', icon: Users }
    ]
  },
  {
    title: 'Commerce',
    items: [
      { to: '/admin/orders', label: 'Shop Orders', icon: Package },
      { to: '/admin/products', label: 'Products', icon: ShoppingBag },
      { to: '/admin/coupons', label: 'Discounts', icon: Tag, badge: '%', badgeTone: 'bg-orange-400 text-slate-950' },
      { to: '/admin/bakong', label: 'Bakong KHQR', icon: QrCode, badge: 'QR', badgeTone: 'bg-rose-500 text-white', adminOnly: true }
    ]
  },
  {
    title: 'Governance',
    items: [
      { to: '/admin/disputes', label: 'Disputes', icon: AlertTriangle },
      { to: '/admin/approvals', label: 'Approvals', icon: CheckSquare, adminOnly: true },
      { to: '/admin/ledger', label: 'Ledger', icon: BookOpen, adminOnly: true },
      { to: '/admin/audit', label: 'Audit Logs', icon: FileText, adminOnly: true },
      { to: '/admin/alerts', label: 'Alert Settings', icon: Bell, adminOnly: true },
      { to: '/admin/users', label: 'Users & Roles', icon: Shield, adminOnly: true }
    ]
  }
];

export function AdminShell({ children, search = '', onSearchChange }) {
  const { me, isAdmin, heroCoverUrl, logout, lang, toggleLang, t, bookingAlerts, unreadAlertCount, markBookingAlertsRead } = useApp();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [mobileNav, setMobileNav] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);

  const linkCls = ({ isActive }) =>
    `flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-[13px] font-bold transition-all ${
      isActive
        ? 'bg-gradient-to-r from-indigo-600 via-blue-600 to-emerald-500/85 text-white shadow-lg shadow-indigo-950/60'
        : 'text-slate-400 hover:text-white hover:bg-white/[0.06]'
    }`;

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="px-4 py-4 border-b border-white/[0.06] flex items-center justify-between">
        <Link to="/admin" className="flex items-center gap-2.5">
          <img src="/icons/club-logo.png" alt="" className="w-9 h-9 rounded-xl shadow-glow" />
          <div>
            <div className="font-black text-base tracking-tight leading-none text-white">
              Stadium<span className="text-emerald-400">9v9</span>
            </div>
            <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mt-1">{t('Command Center')}</div>
          </div>
        </Link>
        <button onClick={() => setMobileNav(false)} className="lg:hidden w-8 h-8 rounded-lg bg-slate-800 grid place-items-center">
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
        {SIDEBAR_SECTIONS.map((sec) => {
          const items = sec.items.filter((i) => !i.adminOnly || isAdmin);
          if (!items.length) return null;
          return (
            <div key={sec.title} className="space-y-1">
              <div className="px-3 pb-1 text-[10px] font-black uppercase tracking-widest text-slate-500">
                {t(sec.title)}
              </div>
              {items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink key={item.to} to={item.to} end={item.end} onClick={() => setMobileNav(false)} className={linkCls}>
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{t(item.label)}</span>
                    </span>
                    {item.badge && (
                      <span className={`px-1.5 py-0.5 rounded-md text-[9px] font-black ${item.badgeTone}`}>
                        {item.badge}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </div>
          );
        })}
      </nav>

      {/* Bottom Featured Stadium Card */}
      <div className="p-3 border-t border-white/[0.06]">
        <div className="relative overflow-hidden rounded-2xl border border-emerald-500/35 p-3.5 bg-gradient-to-br from-indigo-950 via-[#0d1629] to-emerald-950/70">
          {heroCoverUrl && (
            <img src={heroCoverUrl} alt="" className="absolute inset-0 w-full h-full object-cover opacity-25 pointer-events-none" />
          )}
          <div className="relative z-10 space-y-2">
            <div className="text-[10px] font-black uppercase tracking-widest text-emerald-300">Phnom Penh · 9v9</div>
            <div className="font-black text-sm leading-tight text-white">Sunny Stadium 9v9 Portal</div>
            <Link
              to="/"
              className="inline-flex items-center justify-center gap-1.5 w-full py-2 rounded-xl bg-white/10 hover:bg-emerald-500 hover:text-slate-950 backdrop-blur border border-white/15 text-xs font-extrabold transition"
            >
              {t('View User Site')} <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-[100dvh] text-slate-50 flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 bg-[#070c19]/92 backdrop-blur-2xl border-r border-white/[0.07] sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileNav && (
        <div className="fixed inset-0 z-50 lg:hidden bg-black/70 backdrop-blur-sm flex animate-backdrop" onClick={() => setMobileNav(false)}>
          <aside className="w-64 h-full bg-[#080e1d] border-r border-white/10 animate-drawer-left" onClick={(e) => e.stopPropagation()}>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Command Bar + Mobile/iPad Sub-Navbar */}
        <header className="sticky top-0 z-30 bg-[#070c19]/86 backdrop-blur-2xl border-b border-white/[0.08] shadow-[0_8px_32px_rgba(0,0,0,0.45)]">
          <div className="h-[2px] w-full bg-gradient-to-r from-indigo-500/85 via-sky-400/75 to-emerald-400/85" />
          <div className="h-14 sm:h-16 px-2.5 sm:px-4 lg:px-6 flex items-center justify-between gap-2 sm:gap-4">
            <div className="flex items-center gap-2 flex-1 min-w-0 max-w-md">
              <button onClick={() => setMobileNav(true)} className="lg:hidden w-9 h-9 rounded-xl bg-white/[0.07] border border-white/10 hover:border-emerald-400/50 grid place-items-center shrink-0 active:scale-95 transition">
                <Menu className="w-4 h-4" />
              </button>
              <div className="flex-1 min-w-[160px] flex items-center gap-2 px-3 py-1.5 sm:py-2 rounded-full bg-white/[0.05] border border-white/10 focus-within:border-emerald-400/70 transition">
                <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-400 shrink-0" />
                <input
                  value={search}
                  onChange={(e) => onSearchChange?.(e.target.value)}
                  placeholder={t('Search bookings, teams, players, products…')}
                  className="w-full min-w-0 bg-transparent text-xs sm:text-sm outline-none text-slate-100 placeholder:text-slate-500"
                />
              </div>
            </div>

          {/* Center Quick Pill Navigation */}
          <nav className="hidden xl:flex items-center gap-1 p-1 rounded-full bg-white/[0.04] border border-white/[0.08] shrink-0">
            {[
              ['/admin', 'Overview'],
              ['/dashboard', 'POS'],
              ['/admin/live-ops', 'Live Ops'],
              ['/admin/bookings', 'Bookings'],
              ['/admin/orders', 'Orders'],
              ['/admin/finance', 'Finance']
            ].map(([to, lbl]) => {
              const active = pathname === to;
              return (
                <Link
                  key={to}
                  to={to}
                  className={`px-3 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap transition ${
                    active
                      ? 'bg-gradient-to-r from-indigo-500 to-emerald-500 text-white shadow'
                      : 'text-slate-400 hover:text-white hover:bg-white/[0.06]'
                  }`}
                >
                  {t(lbl)}
                </Link>
              );
            })}
          </nav>

          {/* Right Utilities */}
          <div className="flex items-center gap-2">
            <button
              onClick={toggleLang}
              className="px-3 py-1.5 rounded-full bg-white/[0.05] border border-white/15 hover:border-emerald-400 text-xs sm:text-sm font-black text-emerald-300 transition"
              title="Switch English / Khmer"
            >
              {lang === 'km' ? 'EN' : 'ខ្មែរ'}
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  const next = !alertsOpen;
                  setAlertsOpen(next);
                  if (next && unreadAlertCount > 0) markBookingAlertsRead();
                }}
                className="relative w-9 h-9 rounded-full bg-white/[0.05] border border-white/10 hover:border-emerald-400/60 grid place-items-center transition"
                title={t('Live Booking Alerts')}
              >
                <Bell className={`w-4 h-4 ${unreadAlertCount > 0 ? 'text-emerald-300' : 'text-slate-300'}`} />
                {unreadAlertCount > 0 ? (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-black grid place-items-center ring-2 ring-[#070c19] animate-pulse">
                    {unreadAlertCount}
                  </span>
                ) : (
                  <span className="absolute top-2 right-2.5 w-2 h-2 rounded-full bg-emerald-400/60 ring-2 ring-[#070c19]" />
                )}
              </button>

              {alertsOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-[#0c1426] border border-slate-700/80 shadow-2xl z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                      {t('Live Booking Alerts')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setAlertsOpen(false)}
                      className="text-xs text-slate-400 hover:text-white"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-800/70">
                    {bookingAlerts.length === 0 ? (
                      <div className="p-5 text-center text-xs text-slate-400">
                        {t('No live booking alerts yet. New bookings appear here instantly.')}
                      </div>
                    ) : (
                      bookingAlerts.map((a, idx) => (
                        <Link
                          key={`${a.id}-${idx}`}
                          to="/admin/bookings"
                          onClick={() => setAlertsOpen(false)}
                          className="block px-4 py-3 hover:bg-white/[0.04] transition"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-black text-white">#{a.id} · {a.customerName}</span>
                            <span className="font-black text-emerald-400 tabular">${(Number(a.totalCents || 0) / 100).toFixed(2)}</span>
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            {a.pitchName} · {a.date} · {a.startHour}:00 ({a.hours}h)
                          </div>
                        </Link>
                      ))
                    )}
                  </div>
                  <Link
                    to="/admin/bookings"
                    onClick={() => setAlertsOpen(false)}
                    className="block px-4 py-2.5 text-center text-xs font-extrabold text-emerald-300 bg-white/[0.03] hover:bg-emerald-500/15 border-t border-slate-800 transition"
                  >
                    {t('View All Bookings')} →
                  </Link>
                </div>
              )}
            </div>
            <Link to="/profile" className="flex items-center gap-2 pl-1 pr-3 py-1 rounded-full bg-white/[0.05] border border-white/10 hover:border-emerald-400/60 shrink-0 max-w-[180px] transition">
              {me?.avatar ? (
                <img src={me.avatar} alt="" className="w-7 h-7 rounded-full object-cover border border-emerald-400/60 shrink-0" />
              ) : (
                <span className="w-7 h-7 rounded-full bg-gradient-to-br from-indigo-500 to-emerald-400 text-white font-black text-xs grid place-items-center shrink-0">
                  {(me?.displayName || 'A')[0].toUpperCase()}
                </span>
              )}
              <div className="hidden sm:block text-left leading-tight min-w-0">
                <div className="text-xs font-extrabold text-white truncate max-w-[110px]">{me?.displayName || 'Admin'}</div>
                <div className="text-[9px] text-emerald-400 uppercase font-black truncate">{me?.role}</div>
              </div>
            </Link>
            <button
              type="button"
              onClick={async () => { await logout(); navigate('/login'); }}
              title={t('Sign out')}
              aria-label={t('Sign out')}
              className="hidden sm:grid w-9 h-9 rounded-full bg-white/[0.06] hover:bg-red-500/20 hover:text-red-200 border border-white/10 place-items-center text-slate-300 transition"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
          </div>

          {/* Mobile & iPad Quick Sub-Navbar Pills */}
          <nav className="xl:hidden border-t border-white/[0.06] bg-[#040812]/90 px-2.5 sm:px-4 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {[
              ['/admin', 'Overview'],
              ['/dashboard', 'POS'],
              ['/admin/live-ops', 'Live Ops'],
              ['/admin/bookings', 'Bookings'],
              ['/admin/orders', 'Orders'],
              ['/admin/finance', 'Income & Expense']
            ].map(([to, lbl]) => {
              const active = pathname === to;
              return (
                <Link
                  key={to}
                  to={to}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap shrink-0 transition-all active:scale-95 ${
                    active
                      ? 'bg-gradient-to-r from-indigo-500 via-blue-500 to-emerald-400 text-white shadow-md shadow-emerald-500/20'
                      : 'bg-white/[0.05] text-slate-300 border border-white/10 hover:text-white hover:border-white/20'
                  }`}
                >
                  {t(lbl)}
                </Link>
              );
            })}
          </nav>
        </header>

        {/* Page Body */}
        <main key={pathname} className="flex-1 p-3.5 sm:p-5 w-full animate-page-enter">{children}</main>
      </div>
    </div>
  );
}
