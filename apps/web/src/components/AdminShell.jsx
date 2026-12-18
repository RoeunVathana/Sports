import React, { useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Home, Radio, ShoppingBag, MapPin, Calendar, Package, Users, Shield,
  AlertTriangle, CheckSquare, BookOpen, FileText, CreditCard, Search,
  Bell, ArrowUpRight, Menu, X, Trophy, Building2, Tag, Printer
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';

const SIDEBAR_GROUPS = [
  { to: '/admin', label: 'Overview', icon: Home, end: true },
  { to: '/dashboard', label: 'POS Register', icon: CreditCard, badge: 'POS', badgeTone: 'bg-indigo-500 text-white' },
  { to: '/admin/live-ops', label: 'Live Ops', icon: Radio, badge: 'LIVE', badgeTone: 'bg-red-500 text-white' },
  { to: '/admin/tournament', label: 'Tournament', icon: Trophy, badge: 'CUP', badgeTone: 'bg-amber-400 text-slate-950' },
  { to: '/admin/friendly-results', label: 'Friendly Results', icon: Trophy, badge: 'FT', badgeTone: 'bg-emerald-400 text-slate-950' },
  { to: '/admin/coupons', label: 'Discounts', icon: Tag, badge: '%', badgeTone: 'bg-orange-400 text-slate-950' },
  { to: '/admin/reports', label: 'Reports & Print', icon: Printer, badge: 'PDF', badgeTone: 'bg-sky-400 text-slate-950' },
  { to: '/admin/bookings', label: 'Bookings', icon: Calendar },
  { to: '/admin/orders', label: 'Shop Orders', icon: Package },
  { to: '/admin/products', label: 'Products', icon: ShoppingBag },
  { to: '/admin/pitches', label: 'Pitches', icon: MapPin },
  { to: '/admin/venues', label: 'Venues', icon: Building2 },
  { to: '/admin/teams', label: 'Teams', icon: Trophy },
  { to: '/admin/players', label: 'Players', icon: Users },
  { to: '/admin/disputes', label: 'Disputes', icon: AlertTriangle },
  { to: '/admin/approvals', label: 'Approvals', icon: CheckSquare, adminOnly: true },
  { to: '/admin/ledger', label: 'Ledger', icon: BookOpen, adminOnly: true },
  { to: '/admin/audit', label: 'Audit Logs', icon: FileText, adminOnly: true },
  { to: '/admin/users', label: 'Users & Roles', icon: Shield, adminOnly: true }
];

export function AdminShell({ children, search = '', onSearchChange }) {
  const { me, isAdmin, logout, lang, toggleLang, t } = useApp();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [mobileNav, setMobileNav] = useState(false);

  const visibleItems = SIDEBAR_GROUPS.filter((i) => !i.adminOnly || isAdmin);

  const linkCls = ({ isActive }) =>
    `flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition ${
      isActive
        ? 'bg-gradient-to-r from-indigo-600 via-blue-600 to-emerald-500/80 text-white shadow-lg shadow-indigo-950/50'
        : 'text-slate-400 hover:text-white hover:bg-white/5'
    }`;

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="px-4 py-5 flex items-center justify-between">
        <Link to="/admin" className="flex items-center gap-2.5">
          <img src="/icons/club-logo.png" alt="" className="w-8 h-8 rounded-xl shadow-glow" />
          <div>
            <div className="font-black text-base tracking-tight leading-none">
              Stadium<span className="text-indigo-400">9v9</span>
            </div>
            <div className="text-[11px] uppercase tracking-widest text-slate-400 mt-0.5">{t('Command Center')}</div>
          </div>
        </Link>
        <button onClick={() => setMobileNav(false)} className="lg:hidden w-8 h-8 rounded-lg bg-slate-800 grid place-items-center">
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 space-y-1">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink key={item.to} to={item.to} end={item.end} onClick={() => setMobileNav(false)} className={linkCls}>
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{t(item.label)}</span>
              </span>
              {item.badge && (
                <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-black ${item.badgeTone}`}>
                  {item.badge}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Bottom Featured Stadium Card */}
      <div className="p-3">
        <div className="relative overflow-hidden rounded-2xl border border-emerald-500/30 p-4 bg-gradient-to-br from-indigo-950 via-[#0d1629] to-emerald-950/70">
          <img src="/assets/stadium-hero.jpg" alt="" className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none" />
          <div className="relative z-10 space-y-2">
            <div className="text-[10px] font-black uppercase tracking-widest text-emerald-400">Phnom Penh · 9v9</div>
            <div className="font-black text-sm leading-tight">Sunny Stadium 9v9 Live Portal</div>
            <Link
              to="/"
              className="inline-flex items-center justify-center gap-1.5 w-full py-2 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur border border-white/15 text-xs font-bold transition"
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
      <aside className="hidden lg:block w-64 shrink-0 bg-[#090f1f]/90 backdrop-blur-xl border-r border-slate-800/80 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileNav && (
        <div className="fixed inset-0 z-50 lg:hidden bg-black/70 backdrop-blur-sm flex" onClick={() => setMobileNav(false)}>
          <aside className="w-64 h-full bg-[#0a0f1d] border-r border-slate-800" onClick={(e) => e.stopPropagation()}>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Command Bar */}
        <header className="sticky top-0 z-30 h-16 px-3 sm:px-4 lg:px-6 bg-[#0a0f1d]/92 backdrop-blur-xl border-b border-slate-800/80 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-3 flex-1 max-w-md">
            <button onClick={() => setMobileNav(true)} className="lg:hidden w-9 h-9 rounded-xl bg-slate-800/80 grid place-items-center">
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex-1 flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#111829] border border-slate-800 focus-within:border-indigo-500">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                value={search}
                onChange={(e) => onSearchChange?.(e.target.value)}
                placeholder={t('Search bookings, teams, players, products…')}
                className="w-full bg-transparent text-sm outline-none text-slate-100 placeholder:text-slate-500"
              />
            </div>
          </div>

          {/* Center Quick Section Links */}
          <nav className="hidden xl:flex items-center gap-5 text-sm font-bold">
            {[
              ['/admin', 'Overview'],
              ['/dashboard', 'POS'],
              ['/admin/live-ops', 'Live Ops'],
              ['/admin/bookings', 'Bookings'],
              ['/admin/orders', 'Orders'],
              ['/admin/ledger', 'Finance']
            ].map(([to, lbl]) => {
              const active = pathname === to;
              return (
                <Link key={to} to={to} className={`py-5 border-b-2 transition ${active ? 'border-indigo-500 text-white' : 'border-transparent text-slate-400 hover:text-white'}`}>
                  {t(lbl)}
                </Link>
              );
            })}
          </nav>

          {/* Right Utilities */}
          <div className="flex items-center gap-2.5">
            <button
              onClick={toggleLang}
              className="px-3.5 py-1.5 rounded-xl bg-[#111829] border border-slate-700 hover:border-emerald-400 text-sm font-extrabold text-emerald-300 transition"
              title="Switch English / Khmer"
            >
              {lang === 'km' ? 'EN' : 'ខ្មែរ'}
            </button>
            <Link to="/admin/disputes" className="relative w-9 h-9 rounded-xl bg-[#111829] border border-slate-800 hover:border-slate-700 grid place-items-center" title="Disputes & Alerts">
              <Bell className="w-4 h-4 text-slate-300" />
              <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-red-500" />
            </Link>
            <Link to="/profile" className="flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-xl bg-[#111829] border border-slate-800 hover:border-indigo-500/60">
              <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500 to-emerald-500 text-white font-black text-xs grid place-items-center">
                {(me?.displayName || 'A')[0].toUpperCase()}
              </span>
              <div className="hidden sm:block text-left leading-tight">
                <div className="text-xs font-bold">{me?.displayName || 'Admin'}</div>
                <div className="text-[10px] text-emerald-400 uppercase font-bold">{me?.role}</div>
              </div>
            </Link>
            <button
              onClick={async () => { await logout(); navigate('/login'); }}
              className="hidden sm:inline-flex px-3 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-xs font-bold text-slate-300"
            >
              {t('Sign out')}
            </button>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-3.5 sm:p-5 w-full">{children}</main>
      </div>
    </div>
  );
}
