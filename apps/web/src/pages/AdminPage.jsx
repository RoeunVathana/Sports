import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { X, Plus, Pencil, Trash2, ArrowRight, QrCode, Radio, Star, Printer, Compass, MapPin, Users, Clock, Image as ImageIcon, RotateCcw } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { api, money, fmtDate, hourLabel, isoDate } from '../lib/api.js';
import { printReceipt } from '../lib/print.js';
import { ImagePicker, MediaThumb, isImageSrc } from '../components/ImagePicker.jsx';
import { AdminShell } from '../components/AdminShell.jsx';
import { MiniPitch } from '../components/MiniPitch.jsx';
import { Panorama360 } from '../components/Panorama360.jsx';
import { PlayerCard3D, PlayerRatingControls } from '../components/PlayerCard3D.jsx';
import { TournamentBracket } from '../components/TournamentBracket.jsx';
import { FriendlyResultsSection } from '../components/FriendlyResultsSection.jsx';
import { AdminReportsSection } from '../components/AdminReportsSection.jsx';
import { AdminFinanceSection } from '../components/AdminFinanceSection.jsx';
import { AdminAlertsSection } from '../components/AdminAlertsSection.jsx';
import { AdminBakongSection } from '../components/AdminBakongSection.jsx';
import { LiveMatchModal } from '../components/LiveMatchModal.jsx';
import { PaginatedSection } from '../components/Pagination.jsx';
import { PitchHoursManagerModal } from '../components/PitchHoursManagerModal.jsx';

function StatBar({ leftVal, label, rightVal, pct = 65 }) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px] font-bold">
        <span className="text-indigo-300 tabular">{leftVal}</span>
        <span className="text-slate-400">{label}</span>
        <span className="text-emerald-300 tabular">{rightVal}</span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden flex">
        <div className="h-full bg-gradient-to-r from-indigo-500 to-blue-400" style={{ width: `${pct}%` }} />
        <div className="h-full bg-gradient-to-r from-emerald-500 to-lime-400 flex-1" />
      </div>
    </div>
  );
}

export function AdminPage() {
  const { me, isStaff, isAdmin, config, heroCoverUrl, refreshConfig, addToast, t, confirmDialog, promptDialog } = useApp();
  const navigate = useNavigate();
  const { tab = 'overview' } = useParams();
  const [data, setData] = useState({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [overviewFilter, setOverviewFilter] = useState('all');
  const [playerTeamFilter, setPlayerTeamFilter] = useState('all');
  const [quickQr, setQuickQr] = useState('');
  const [modal, setModal] = useState(null);
  const [hoursPitch, setHoursPitch] = useState(null);
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [liveMatchModalOpen, setLiveMatchModalOpen] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      if (tab === 'overview') {
        const [s, a, m, b, p, prod, lm, tm, pt] = await Promise.all([
          api('/api/admin/stats'),
          api('/api/admin/activity'),
          api('/api/v1/admin/dashboard/metrics').catch(() => ({ metrics: {} })),
          api('/api/bookings?all=1').catch(() => ({ bookings: [] })),
          api('/api/v1/matches').catch(() => ({ matches: [] })),
          api('/api/products?all=1').catch(() => ({ products: [] })),
          api('/api/v1/live-match').catch(() => ({ liveMatch: null })),
          api('/api/teams').catch(() => ({ teams: [] })),
          api('/api/pitches').catch(() => ({ pitches: [] }))
        ]);
        setData({
          stats: s.stats,
          activity: a.activity,
          metrics: m.metrics,
          bookings: b.bookings,
          matches: p.matches,
          products: prod.products,
          liveMatch: lm.liveMatch,
          teams: tm.teams || [],
          pitches: pt.pitches || []
        });
      } else if (tab === 'tournament' || tab === 'friendly-results' || tab === 'reports') setData({});
      else if (tab === 'coupons') setData(await api('/api/v1/admin/coupons'));
      else if (tab === 'live-ops') setData(await api('/api/v1/staff/today'));
      else if (tab === 'venues') setData(await api('/api/v1/admin/venues?all=1'));
      else if (tab === 'disputes') setData(await api('/api/v1/admin/disputes'));
      else if (tab === 'approvals') setData(await api('/api/v1/admin/approvals'));
      else if (tab === 'ledger') setData(await api('/api/v1/admin/ledger'));
      else if (tab === 'audit') setData(await api('/api/v1/admin/audit-logs'));
      else if (tab === 'products') setData(await api('/api/products?all=1'));
      else if (tab === 'pitches') setData(await api('/api/pitches?all=1'));
      else if (tab === 'bookings') {
        const [bRes, pRes] = await Promise.all([api('/api/bookings?all=1'), api('/api/pitches').catch(() => ({ pitches: [] }))]);
        setData({ bookings: bRes.bookings || [], pitches: pRes.pitches || [] });
      }
      else if (tab === 'orders') setData(await api('/api/orders?all=1'));
      else if (tab === 'players') {
        const [pRes, tRes] = await Promise.all([api('/api/players'), api('/api/teams').catch(() => ({ teams: [] }))]);
        setData({ players: pRes.players || [], teams: tRes.teams || [] });
      }
      else if (tab === 'teams') setData(await api('/api/teams'));
      else if (tab === 'team-requests') setData(await api('/api/team-requests?all=1'));
      else if (tab === 'users') setData(await api('/api/admin/users'));
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { if (isStaff) load(); }, [tab, isStaff]);

  if (!me || !isStaff) {
    return (
      <div className="max-w-md mx-auto p-8 rounded-3xl bg-[#0f192d] border border-slate-800 text-center space-y-4 my-12">
        <div className="text-4xl">🔒</div>
        <h2 className="text-xl font-black">Admin / Staff Access Required</h2>
        <p className="text-sm text-slate-400">Sign in with a staff, admin, owner, or dev account to open the Stadium 9v9 Command Center.</p>
        <Link to="/login" className="inline-block px-5 py-2.5 rounded-full bg-emerald-500 text-slate-950 font-extrabold text-sm">Sign in</Link>
      </div>
    );
  }

  const openEditor = (type, item = null) => {
    if (type === 'product') {
      setForm({
        name: item?.name || '', category: item?.category || 'Jerseys',
        price: item ? (item.priceCents / 100).toFixed(2) : '25.00',
        stock: item?.stock ?? 10, description: item?.description || '',
        image: item?.image || '👕', active: item ? Boolean(item.active) : true
      });
    } else if (type === 'pitch') {
      setForm({
        name: item?.name || '', kind: item?.kind || '9v9', surface: item?.surface || 'Artificial turf',
        openHour: item?.openHour ?? 8, closeHour: item?.closeHour ?? 21,
        slotHours: item?.slotHours ?? 1,
        dayPrice: ((item?.dayPriceCents ?? item?.pricePerHourCents ?? 1000) / 100).toFixed(2),
        eveningPrice: ((item?.eveningPriceCents ?? 1500) / 100).toFixed(2),
        weekendDayPrice: ((item?.weekendDayPriceCents ?? 1500) / 100).toFixed(2),
        weekendEveningPrice: ((item?.weekendEveningPriceCents ?? 2000) / 100).toFixed(2),
        eveningStartHour: item?.eveningStartHour ?? 17,
        image: item?.image || '🏟️', panorama360: item?.panorama360 || '', active: item ? Boolean(item.active) : true
      });
    } else if (type === 'booking') {
      const firstPitch = (data.pitches || [])[0];
      setForm({
        pitchId: item?.pitchId ? String(item.pitchId) : (firstPitch ? String(firstPitch.id) : '1'),
        pitchName: item?.pitchName || firstPitch?.name || 'Sunny Stadium 9v9',
        userName: item?.userName || me?.displayName || 'Walk-in Member',
        date: item?.date || new Date().toISOString().slice(0, 10),
        startHour: item?.startHour ?? 18,
        hours: item?.hours ?? 1,
        price: ((item?.totalCents ?? 1500) / 100).toFixed(2),
        status: item?.status || 'confirmed',
        note: item?.note || ''
      });
    } else if (type === 'order') {
      setForm({
        contactName: item?.contactName || '',
        contactPhone: item?.contactPhone || '+855 ',
        address: item?.address || 'Stadium Pickup',
        itemName: item?.items?.[0]?.name || 'Match Gear / Drinks Bundle',
        qty: item?.items?.[0]?.qty ?? 1,
        price: ((item?.totalCents ?? 1000) / 100).toFixed(2),
        status: item?.status || 'paid',
        note: item?.note || ''
      });
    } else if (type === 'coupon') {
      setForm({
        code: item?.code || '',
        title: item?.title || '',
        kind: item?.kind || 'PERCENT',
        value: item ? (item.kind === 'FIXED' ? (item.value / 100).toFixed(2) : String(item.value)) : '15',
        minHours: item?.min_hours ?? 1,
        maxUses: item?.max_uses ?? 500,
        active: item ? Boolean(item.active) : true
      });
    } else if (type === 'dispute') {
      setForm({
        category: item?.category || 'Booking conflict',
        priority: item?.priority || 'NORMAL',
        summary: item?.summary || '',
        resolution: item?.resolution || '',
        status: item?.status || 'OPEN'
      });
    } else if (type === 'ledger') {
      setForm({
        debitAccount: 'cash:club_register',
        creditAccount: 'revenue:manual_adjustment',
        amount: '10.00',
        note: ''
      });
    } else if (type === 'user') {
      setForm({
        username: item?.username || '',
        displayName: item?.displayName || '',
        email: item?.email || '',
        password: '',
        role: item?.role || 'user',
        membershipTier: item?.membership?.id || 'none',
        status: item?.status || 'active'
      });
    } else if (type === 'pitch360') {
      setForm({
        name: item?.name || 'Sunny Stadium 9v9',
        panorama360: item?.panorama360 || ''
      });
    } else if (type === 'heroCover') {
      setForm({
        heroCover: config?.heroCover === 'NONE' ? '' : (config?.heroCover || '')
      });
    } else if (type === 'player') {
      setForm({
        name: item?.name || '', position: item?.position || 'LW',
        number: item?.number ?? '10', club: item?.club || 'Sunny FC',
        teamId: item?.teamId ? String(item.teamId) : '',
        teamLogo: item?.teamLogo || '',
        nationality: item?.nationality || 'Cambodia', bio: item?.bio || '', photo: item?.photo || '⚽',
        rating: item?.rating ?? 85,
        badge: item?.badge || '',
        mvpCount: item?.mvpCount ?? 0,
        goals: item?.goals ?? 0,
        assists: item?.assists ?? 0,
        matchesPlayed: item?.matchesPlayed ?? 0
      });
    } else if (type === 'team') {
      setForm({ name: item?.name || '', city: item?.city || 'Phnom Penh', description: item?.description || '', logo: item?.logo || '⚽' });
    } else if (type === 'venue') {
      setForm({
        name: item?.name || '',
        city: item?.city || 'Phnom Penh',
        address: item?.address || '',
        phone: item?.phone || '+855 16 212 268',
        timezone: item?.timezone || 'Asia/Phnom_Penh',
        status: item?.status || 'ACTIVE',
        rating: item?.rating ?? 4.9,
        facilities: Array.isArray(item?.facilities) ? item.facilities.join(', ') : (item?.facilities || 'Floodlights, Free Parking, Changing Rooms, Hot Showers, Match Café'),
        rules: item?.rules || 'Turf/AG boots only. Arrive 15 minutes early for QR check-in.',
        cancellationPolicy: item?.cancellation_policy || 'Free cancellation up to 6 hours before kickoff.',
        emergencyContact: item?.emergency_contact || '+855 16 212 268'
      });
    }
    setModal({ type, item: item?.id ? item : null });
  };

  const saveModal = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { type, item } = modal;
      if (type === 'product') {
        const body = {
          name: form.name, category: form.category,
          priceCents: Math.round(Number(form.price) * 100),
          stock: Number(form.stock), description: form.description,
          image: form.image, active: form.active
        };
        await api(item ? `/api/products/${item.id}` : '/api/products', { method: item ? 'PATCH' : 'POST', body });
      } else if (type === 'pitch') {
        const body = {
          name: form.name, kind: form.kind, surface: form.surface,
          openHour: Number(form.openHour), closeHour: Number(form.closeHour),
          slotHours: Number(form.slotHours || 1),
          dayPriceCents: Math.round(Number(form.dayPrice || 10) * 100),
          eveningPriceCents: Math.round(Number(form.eveningPrice || 15) * 100),
          weekendDayPriceCents: Math.round(Number(form.weekendDayPrice || 15) * 100),
          weekendEveningPriceCents: Math.round(Number(form.weekendEveningPrice || 20) * 100),
          eveningStartHour: Number(form.eveningStartHour || 17),
          image: form.image, panorama360: form.panorama360 || '', active: form.active
        };
        await api(item ? `/api/pitches/${item.id}` : '/api/pitches', { method: item ? 'PATCH' : 'POST', body });
      } else if (type === 'booking') {
        const totalCents = Math.round(Number(form.price || 0) * 100);
        if (item) {
          await api(`/api/bookings/${item.id}`, {
            method: 'PATCH',
            body: {
              date: form.date,
              startHour: Number(form.startHour),
              hours: Number(form.hours),
              totalCents,
              status: form.status,
              note: form.note || ''
            }
          });
        } else {
          const created = await api('/api/bookings', {
            method: 'POST',
            body: {
              pitchId: Number(form.pitchId || 1),
              date: form.date,
              startHour: Number(form.startHour),
              hours: Number(form.hours),
              note: form.note || ''
            }
          });
          if (created?.booking?.id) {
            await api(`/api/bookings/${created.booking.id}`, {
              method: 'PATCH',
              body: { totalCents, status: form.status }
            });
          }
        }
      } else if (type === 'order') {
        const totalCents = Math.round(Number(form.price || 0) * 100);
        if (item) {
          await api(`/api/orders/${item.id}`, {
            method: 'PATCH',
            body: {
              contactName: form.contactName,
              contactPhone: form.contactPhone,
              address: form.address,
              totalCents,
              status: form.status,
              note: form.note || ''
            }
          });
        } else {
          await api('/api/admin/orders', {
            method: 'POST',
            body: {
              contactName: form.contactName,
              contactPhone: form.contactPhone,
              address: form.address,
              itemName: form.itemName,
              qty: Number(form.qty || 1),
              totalCents,
              status: form.status,
              note: form.note || ''
            }
          });
        }
      } else if (type === 'coupon') {
        const val = form.kind === 'FIXED' ? Math.round(Number(form.value) * 100) : Math.round(Number(form.value));
        await api(`/api/v1/admin/coupons/${item.id}`, {
          method: 'PATCH',
          body: {
            title: form.title,
            kind: form.kind,
            value: val,
            minHours: Number(form.minHours || 1),
            maxUses: Number(form.maxUses || 500),
            active: Boolean(form.active)
          }
        });
      } else if (type === 'dispute') {
        if (item) {
          await api(`/api/v1/admin/disputes/${item.id}`, { method: 'PATCH', body: form });
        } else {
          await api('/api/v1/disputes', { method: 'POST', body: { category: form.category, priority: form.priority, summary: form.summary } });
        }
      } else if (type === 'ledger') {
        await api('/api/v1/admin/ledger', {
          method: 'POST',
          body: {
            debitAccount: form.debitAccount,
            creditAccount: form.creditAccount,
            amountCents: Math.round(Number(form.amount || 0) * 100),
            note: form.note
          }
        });
      } else if (type === 'user') {
        if (item) {
          const body = { displayName: form.displayName, email: form.email || '' };
          if (item.id !== me.id) {
            body.role = form.role;
            body.membershipTier = form.membershipTier;
            body.status = form.status;
          }
          if (form.password) body.password = form.password;
          await api(`/api/admin/users/${item.id}`, { method: 'PATCH', body });
        } else {
          await api('/api/admin/users', {
            method: 'POST',
            body: {
              username: form.username,
              displayName: form.displayName || form.username,
              email: form.email || '',
              password: form.password,
              role: form.role,
              membershipTier: form.membershipTier
            }
          });
        }
      } else if (type === 'pitch360') {
        await api(`/api/pitches/${item.id}`, { method: 'PATCH', body: { panorama360: form.panorama360 || '' } });
      } else if (type === 'heroCover') {
        await api('/api/v1/admin/site/cover', { method: 'PATCH', body: { heroCover: form.heroCover || '' } });
        await refreshConfig();
      } else if (type === 'player') {
        const body = {
          name: form.name, position: form.position,
          number: form.number === '' ? null : Number(form.number),
          teamId: form.teamId ? Number(form.teamId) : null,
          club: form.club, nationality: form.nationality, bio: form.bio, photo: form.photo,
          rating: Number(form.rating ?? 80),
          badge: form.badge || '',
          mvpCount: Number(form.mvpCount ?? 0),
          goals: Number(form.goals ?? 0),
          assists: Number(form.assists ?? 0),
          matchesPlayed: Number(form.matchesPlayed ?? 0)
        };
        await api(item ? `/api/players/${item.id}` : '/api/players', { method: item ? 'PATCH' : 'POST', body });
      } else if (type === 'team') {
        await api(item ? `/api/teams/${item.id}` : '/api/teams', { method: item ? 'PATCH' : 'POST', body: form });
      } else if (type === 'venue') {
        await api(item ? `/api/v1/admin/venues/${item.id}` : '/api/v1/admin/venues', {
          method: item ? 'PATCH' : 'POST',
          body: { ...form, rating: Number(form.rating || 4.9) }
        });
      }
      addToast('Saved successfully!', 'success');
      setModal(null);
      await load();
    } catch (err) { addToast(err.message, 'error'); }
    finally { setSaving(false); }
  };

  const updateStatus = async (url, status) => {
    try { await api(url, { method: 'PATCH', body: { status } }); addToast(`Updated to ${status}`, 'success'); load(); }
    catch (err) { addToast(err.message, 'error'); }
  };

  const deleteItem = async (url, label) => {
    const ok = await confirmDialog({
      title: 'Delete Item',
      subtitle: 'This action cannot be undone.',
      message: `Are you sure you want to permanently delete ${label}?`,
      confirmText: 'Yes, Delete'
    });
    if (!ok) return;
    try { await api(url, { method: 'DELETE' }); addToast(`Deleted ${label}`, 'success'); load(); }
    catch (err) { addToast(err.message, 'error'); }
  };

  const handleQuickCheckIn = async (e) => {
    e.preventDefault();
    if (!quickQr.trim()) return;
    try {
      await api('/api/v1/staff/check-ins', { method: 'POST', body: { bookingCode: quickQr.trim(), balanceCollectedCents: 0, notes: 'Quick dashboard check-in' } });
      addToast(`Checked in ${quickQr.trim()}!`, 'success');
      setQuickQr('');
      load();
    } catch (err) { addToast(err.message, 'error'); }
  };

  const q = search.trim().toLowerCase();

  return (
    <AdminShell search={search} onSearchChange={setSearch}>
      {loading ? (
        <div className="grid lg:grid-cols-12 gap-5 animate-pulse">
          <div className="lg:col-span-8 space-y-4">
            <div className="h-56 rounded-3xl bg-[#111829]" />
            <div className="h-72 rounded-3xl bg-[#111829]" />
          </div>
          <div className="lg:col-span-4 space-y-4">
            <div className="h-56 rounded-3xl bg-[#111829]" />
            <div className="h-56 rounded-3xl bg-[#111829]" />
          </div>
        </div>
      ) : tab === 'overview' && data.stats ? (
        /* ========================= SCORE90X-STYLE BROADCAST OVERVIEW ========================= */
        <div className="grid xl:grid-cols-12 gap-5 items-start">
          {/* Center Broadcast Canvas (8 cols) */}
          <div className="xl:col-span-8 space-y-5">
            {/* Hero Live Match & Operations Banner */}
            <section className="relative overflow-hidden rounded-3xl border border-emerald-500/35 bg-[#080f1d] p-6 sm:p-8 shadow-2xl">
              {heroCoverUrl && (
                <img
                  src={heroCoverUrl}
                  alt="Sunny Stadium 9v9"
                  className="absolute inset-0 w-full h-full object-cover object-center opacity-75 pointer-events-none scale-[1.01]"
                />
              )}
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  background:
                    'radial-gradient(circle at 18% 18%, rgba(79,70,229,0.28), transparent 50%), radial-gradient(circle at 82% 24%, rgba(16,185,129,0.24), transparent 50%), linear-gradient(180deg, rgba(6,11,20,0.42) 0%, rgba(6,11,20,0.62) 52%, rgba(6,11,20,0.88) 100%)'
                }}
              />
              <div className="relative z-10 flex flex-col items-center text-center space-y-4">
                <div className="w-full flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-red-600 text-white shadow-lg">
                      <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" /> {t('LIVE NOW')}
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-black/55 backdrop-blur-md border border-emerald-400/35 text-emerald-300">
                      <img src="/icons/club-logo.png" alt="Sunny Sport Club" className="w-4 h-4 rounded-md object-cover" />
                      Sunny Sport Club
                    </span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-3 py-1 rounded-full text-xs font-bold bg-black/55 backdrop-blur-md border border-white/15 text-slate-200">
                      Phnom Penh · Asia/Phnom_Penh
                    </span>
                    <button
                      type="button"
                      onClick={() => setLiveMatchModalOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-black bg-indigo-500 hover:bg-indigo-400 text-white border border-indigo-300/60 shadow transition"
                    >
                      <Pencil className="w-3.5 h-3.5" /> {t('Edit Live Match')}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditor('heroCover')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-black bg-emerald-500 hover:bg-emerald-400 text-slate-950 border border-emerald-300 shadow-glow transition"
                      title="Upload, update, or delete website hero background cover"
                    >
                      <ImageIcon className="w-3.5 h-3.5" /> {t('Edit Cover')}
                    </button>
                  </div>
                </div>

                <div className="text-xs sm:text-sm font-black uppercase tracking-widest text-emerald-300 drop-shadow">
                  {t('Stadium 9v9 · Live Control Center')}
                </div>

                {(() => {
                  const lm = data.liveMatch || {
                    homeTeamName: data.teams?.[0]?.name || 'Home FC',
                    homeTeamLogo: data.teams?.[0]?.logo || '⚽',
                    awayTeamName: data.teams?.[1]?.name || 'Challenger FC',
                    awayTeamLogo: data.teams?.[1]?.logo || '🛡️',
                    homeScore: 0,
                    awayScore: 0,
                    status: 'LIVE',
                    pitchName: 'Sunny Stadium 9v9',
                    timeLabel: 'Playing Now'
                  };

                  return (
                    <div className="w-full max-w-3xl flex items-center justify-center gap-4 sm:gap-7 flex-wrap">
                      {/* Left: Home Team (Any Team) */}
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-[#070d19]/85 border-2 border-emerald-400/60 p-1.5 shadow-[0_0_25px_rgba(16,185,129,0.35)] backdrop-blur grid place-items-center overflow-hidden shrink-0">
                          <MediaThumb value={lm.homeTeamLogo} fallback="⚽" className="w-full h-full object-cover rounded-xl" />
                        </div>
                        <div className="text-left min-w-0">
                          <div className="text-[11px] font-black uppercase tracking-wider text-emerald-300">{t('Home Team')}</div>
                          <div className="text-xl sm:text-2xl font-black text-white drop-shadow break-words max-w-[200px]">
                            {lm.homeTeamName}
                          </div>
                          <div className="text-xs font-semibold text-emerald-200">{lm.pitchName}</div>
                        </div>
                      </div>

                      {/* Center Live Match Scoreboard Pill */}
                      <div className="px-5 py-3 rounded-2xl bg-[#070b14]/85 border border-emerald-400/40 backdrop-blur-md shadow-xl flex items-center gap-4">
                        <span className="text-3xl sm:text-4xl font-black text-emerald-400 tabular">{lm.homeScore}</span>
                        <div className="text-center min-w-[96px]">
                          <div className="text-[11px] font-black uppercase tracking-wider text-red-400">
                            {lm.status === 'LIVE' ? `● ${t('Playing Now')}` : lm.status === 'UPCOMING' ? t('Next Match') : 'FT'}
                          </div>
                          <div className="text-xs font-bold text-slate-200 mt-0.5">{lm.timeLabel}</div>
                        </div>
                        <span className="text-3xl sm:text-4xl font-black text-indigo-400 tabular">{lm.awayScore}</span>
                      </div>

                      {/* Right: Away Team (Any Team) */}
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="text-right min-w-0">
                          <div className="text-[11px] font-black uppercase tracking-wider text-indigo-300">{t('Away Team')}</div>
                          <div className="text-xl sm:text-2xl font-black text-white drop-shadow break-words max-w-[200px]">
                            {lm.awayTeamName}
                          </div>
                          <div className="text-xs font-semibold text-indigo-200">
                            {money(data.stats.revenueCents)} · {data.stats.bookings} {t('Bookings')}
                          </div>
                        </div>
                        <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-[#070d19]/85 border-2 border-indigo-400/60 p-1.5 overflow-hidden shadow-[0_0_25px_rgba(99,102,241,0.35)] backdrop-blur grid place-items-center shrink-0">
                          <MediaThumb value={lm.awayTeamLogo} fallback="🛡️" className="w-full h-full object-cover rounded-xl" />
                        </div>
                      </div>
                    </div>
                  );
                })()}

                <div className="flex flex-wrap justify-center gap-3 pt-1">
                  <Link to="/dashboard" className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 hover:brightness-110 text-white font-extrabold text-sm shadow-lg transition">
                    {t('Open POS Register')} <ArrowRight className="w-4 h-4" />
                  </Link>
                  <Link to="/admin/live-ops" className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-emerald-500/25 hover:bg-emerald-500/35 backdrop-blur-md border border-emerald-400/50 text-emerald-200 font-extrabold text-sm transition">
                    <Radio className="w-4 h-4" /> {t('Live Operations Board')}
                  </Link>
                </div>
              </div>
            </section>

            {/* Quick Command Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                ['/dashboard', t('POS Register'), '💳', 'from-emerald-500/20 to-teal-500/10 border-emerald-400/30 text-emerald-300'],
                ['/admin/live-ops', t('Live Ops'), '📡', 'from-rose-500/20 to-orange-500/10 border-rose-400/30 text-rose-300'],
                ['/admin/bakong', t('Bakong KHQR'), '📱', 'from-red-500/20 to-pink-500/10 border-red-400/30 text-red-300'],
                ['/admin/alerts', t('Alert Settings'), '🔔', 'from-sky-500/20 to-indigo-500/10 border-sky-400/30 text-sky-300']
              ].map(([to, lbl, icon, tone]) => (
                <Link
                  key={to}
                  to={to}
                  className={`p-3.5 sm:p-4 rounded-2xl bg-gradient-to-br ${tone} border hover:-translate-y-0.5 transition flex items-center justify-between gap-2 shadow-card`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-xl shrink-0">{icon}</span>
                    <span className="font-black text-xs sm:text-sm text-white truncate">{lbl}</span>
                  </div>
                  <ArrowRight className="w-4 h-4 shrink-0 opacity-80" />
                </Link>
              ))}
            </div>

            {/* Tabbed Matches & Bookings Broadcast Feed */}
            <section className="rounded-3xl bg-[#0d1322] border border-slate-800/80 overflow-hidden shadow-xl">
              <div className="p-4 border-b border-slate-800/80 flex items-center justify-between flex-wrap gap-3">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {[
                    ['all', `All Bookings (${data.bookings?.length || 0})`],
                    ['confirmed', 'Confirmed'],
                    ['pending', 'Pending'],
                    ['completed', 'Completed']
                  ].map(([id, lbl]) => (
                    <button
                      key={id}
                      onClick={() => setOverviewFilter(id)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
                        overviewFilter === id
                          ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow'
                          : 'text-slate-400 hover:text-white hover:bg-white/5'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <Link to="/admin/bookings" className="text-xs font-bold text-indigo-400 hover:underline">
                  View Full Schedule →
                </Link>
              </div>

              <div className="p-4">
                {(data.bookings || []).length ? (
                  <PaginatedSection
                    items={(data.bookings || [])
                      .filter((b) => overviewFilter === 'all' || b.status === overviewFilter)
                      .filter((b) => !q || `${b.userName} ${b.pitchName} ${b.note || ''}`.toLowerCase().includes(q))}
                    initialPageSize={6}
                    resetKey={`ov|${overviewFilter}|${q}`}
                  >
                    {(pageBookings) => (
                      <div className="grid sm:grid-cols-2 gap-3.5">
                        {pageBookings.map((b) => (
                        <div key={b.id} className="p-4 rounded-2xl bg-[#131b2e] border border-slate-800 hover:border-emerald-500/45 transition flex flex-col justify-between gap-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                                  b.status === 'confirmed' ? 'bg-emerald-500/20 text-emerald-300'
                                    : b.status === 'pending' ? 'bg-amber-500/20 text-amber-300'
                                      : 'bg-slate-800 text-slate-400'
                                }`}>
                                  {b.status === 'confirmed' ? 'LIVE' : b.status}
                                </span>
                                <span className="text-xs text-slate-400 tabular">{b.date} · {hourLabel(b.startHour)}</span>
                              </div>
                              <div className="font-extrabold text-sm text-white truncate mt-1.5">{b.pitchName}</div>
                              <div className="text-xs text-slate-400 truncate">Member: <strong className="text-slate-200">{b.userName}</strong></div>
                            </div>
                            <span className="px-2.5 py-1 rounded-xl bg-emerald-500/10 border border-emerald-500/30 font-black text-xs text-emerald-300 tabular shrink-0">
                              {b.hours}h · {money(b.totalCents)}
                            </span>
                          </div>
                          <div className="pt-2.5 border-t border-slate-800/80 flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] text-slate-500">Booking #{b.id}</span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditor('booking', b)}
                                className="px-2.5 py-1 rounded-xl bg-indigo-600/25 hover:bg-indigo-600 text-indigo-200 hover:text-white border border-indigo-500/40 text-[11px] font-bold inline-flex items-center gap-1 transition"
                                title="Edit hours & custom price"
                              >
                                <Pencil className="w-3 h-3" /> Hours & Price
                              </button>
                              <select
                                value={b.status}
                                onChange={(e) => updateStatus(`/api/bookings/${b.id}`, e.target.value)}
                                className="rounded-xl bg-[#0d1322] border border-slate-700 px-2.5 py-1 text-[11px] font-bold"
                              >
                                {['pending', 'confirmed', 'completed', 'cancelled'].map((s) => <option key={s} value={s}>{s}</option>)}
                              </select>
                              <button
                                type="button"
                                onClick={() => deleteItem(`/api/bookings/${b.id}`, `booking #${b.id}`)}
                                className="p-1.5 rounded-xl bg-red-600/20 hover:bg-red-600 text-red-300 hover:text-white border border-red-500/30 transition"
                                title="Delete booking"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                      </div>
                    )}
                  </PaginatedSection>
                ) : (
                  <div className="p-8 text-center text-sm text-slate-400">No bookings yet — create one via POS Register or Stadium page.</div>
                )}
              </div>
            </section>

            {/* Bottom 2-Panel Strip: Platform Standings + Activity Updates */}
            <div className="grid md:grid-cols-2 gap-4 sm:gap-5">
              <section className="p-4 sm:p-5 rounded-3xl bg-gradient-to-b from-[#0e1629] to-[#090f1d] border border-white/10 shadow-card space-y-3.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-black text-base text-white">{t('Platform Overview')}</h3>
                  <Link to="/admin/ledger" className="text-xs font-extrabold text-emerald-400 hover:underline">{t('Ledger')} →</Link>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    ['Members', data.stats.users, '/admin/users', 'text-indigo-300', 'from-indigo-500 to-blue-400', '👥'],
                    ['Active Venues', data.metrics?.activeVenues ?? 1, '/admin/venues', 'text-emerald-300', 'from-emerald-400 to-teal-400', '🏟️'],
                    ['Open Disputes', data.metrics?.openDisputes ?? 0, '/admin/disputes', 'text-amber-300', 'from-amber-400 to-orange-400', '🛡️'],
                    ['Unpaid Balance', money(data.metrics?.unpaidBalancesCents ?? 0), '/admin/live-ops', 'text-rose-300', 'from-rose-500 to-pink-500', '💳']
                  ].map(([lbl, val, to, color, bar, icon]) => (
                    <Link
                      key={lbl}
                      to={to}
                      className="group relative overflow-hidden p-3.5 rounded-2xl bg-[#111b30]/90 hover:bg-[#16233d] border border-white/[0.08] hover:border-emerald-400/40 transition-all hover:-translate-y-0.5 shadow-lg"
                    >
                      <div className={`absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r ${bar} opacity-80`} />
                      <div className="flex items-center justify-between gap-2">
                        <div className={`text-xl sm:text-2xl font-black tabular leading-none ${color}`}>{val}</div>
                        <span className="w-7 h-7 rounded-xl bg-white/[0.05] border border-white/10 grid place-items-center text-xs shrink-0 group-hover:scale-110 transition">
                          {icon}
                        </span>
                      </div>
                      <div className="text-[11px] sm:text-xs text-slate-300 font-bold mt-2 truncate">{t(lbl)}</div>
                    </Link>
                  ))}
                </div>
              </section>

              <section className="p-4 sm:p-5 rounded-3xl bg-gradient-to-b from-[#0e1629] to-[#090f1d] border border-white/10 shadow-card space-y-3.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-black text-base text-white">{t('Recent Activity')}</h3>
                  <Link to="/admin/audit" className="text-xs font-extrabold text-indigo-300 hover:underline">Audit Logs →</Link>
                </div>
                <div className="space-y-2.5">
                  {(data.activity || []).slice(0, 3).map((a) => (
                    <div
                      key={a.id}
                      className="flex items-center gap-3 p-3 rounded-2xl bg-[#111b30]/85 hover:bg-[#15223b] border border-white/[0.07] hover:border-emerald-400/35 transition"
                    >
                      <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500/25 to-emerald-500/20 border border-white/10 text-indigo-200 grid place-items-center text-base shrink-0">
                        {a.kind === 'Order' ? '🛍️' : '🏟️'}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                          <span className="text-[10px] font-black uppercase tracking-wider text-emerald-300 truncate">{a.kind} · {a.status}</span>
                        </div>
                        <div className="text-xs sm:text-sm font-bold text-white truncate mt-0.5">{a.person} — {a.reference}</div>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-white/[0.05] border border-white/10 text-xs font-black text-emerald-300 tabular shrink-0">
                        {a.kind === 'Order' ? money(a.totalCents) : `${a.hours}h`}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </div>

          {/* Right Rail (4 cols) — Score90X Live Match / Stats / Leaderboard */}
          <aside className="xl:col-span-4 space-y-4 sm:space-y-5">
            {/* Live QR Check-In Card */}
            <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-b from-[#0e1629] to-[#090f1d] border border-emerald-500/25 space-y-4 shadow-card">
              <div className="flex items-center justify-between">
                <h3 className="font-black text-base text-white">{t('Live Match Check-In')}</h3>
                <Link to="/admin/live-ops" className="text-xs font-extrabold text-emerald-400 hover:underline">{t('Live Ops')} →</Link>
              </div>
              <div className="relative overflow-hidden p-4 rounded-2xl bg-gradient-to-br from-[#121f3a] via-[#0c1528] to-[#071b18] border border-white/10 text-center space-y-2.5">
                <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[10px] font-black bg-red-500/20 text-red-300 border border-red-500/40">
                  <span className="w-1.5 h-1.5 rounded-full bg-red-400 animate-pulse" /> QR SCANNER
                </div>
                <div className="flex items-center justify-center gap-4 py-1">
                  <div className="w-11 h-11 rounded-2xl bg-indigo-500/20 border border-indigo-400/40 grid place-items-center shadow-lg">
                    <QrCode className="w-5 h-5 text-indigo-300" />
                  </div>
                  <div>
                    <div className="text-2xl sm:text-3xl font-black text-white tabular leading-none">{data.metrics?.liveMatches ?? 0} Live</div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300 mt-1">Active Today</div>
                  </div>
                  <div className="w-11 h-11 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 grid place-items-center text-lg shadow-lg">🏟️</div>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">Enter customer QR booking code to verify payment &amp; open field access.</p>
              </div>
              <form onSubmit={handleQuickCheckIn} className="space-y-2.5">
                <input
                  value={quickQr}
                  onChange={(e) => setQuickQr(e.target.value)}
                  placeholder="Enter QR code (e.g. S9V9-XXXXXX)"
                  className="w-full rounded-xl bg-[#070d1a] border border-slate-700 focus:border-emerald-400 px-3.5 py-2.5 text-xs font-mono text-white outline-none transition"
                />
                <button type="submit" className="w-full py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 via-blue-600 to-emerald-500 hover:brightness-110 active:scale-[0.99] text-white font-black text-sm shadow-lg transition">
                  {t('Verify & Check In →')}
                </button>
              </form>
            </div>

            {/* Club Performance Stats (Score90X Dual-Color Bars) */}
            <div className="p-5 rounded-3xl bg-[#0d1322] border border-slate-800/80 space-y-3.5 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="font-extrabold text-base">{t('Club Operations Stats')}</h3>
                <span className="text-xs text-emerald-400 font-bold">Real-time</span>
              </div>
              <StatBar leftVal={`${data.stats.bookings}`} label="Bookings vs Orders" rightVal={`${data.stats.orders}`} pct={Math.min(85, Math.max(20, (data.stats.bookings / Math.max(1, data.stats.bookings + data.stats.orders)) * 100))} />
              <StatBar leftVal={`${data.stats.products}`} label="In-Stock vs Low-Stock" rightVal={`${data.metrics?.lowStockProducts ?? 0}`} pct={80} />
              <StatBar leftVal={`${data.stats.teams}`} label="Teams vs Players" rightVal={`${data.stats.players}`} pct={45} />
              <StatBar leftVal={`${data.metrics?.activeVenues ?? 1}`} label="Active vs Suspended" rightVal={`${data.metrics?.suspendedVenues ?? 0}`} pct={92} />
              <Link to="/admin/ledger" className="block w-full text-center py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-slate-800 text-xs font-bold text-indigo-300 transition">
                View Full Finance & Ledger →
              </Link>
            </div>

            {/* Top Products Leaderboard */}
            <div className="p-5 rounded-3xl bg-[#0d1322] border border-slate-800/80 space-y-3 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="font-extrabold text-base">{t('Top Club Gear')}</h3>
                <Link to="/admin/products" className="text-sm font-bold text-indigo-400">{t('Products')}</Link>
              </div>
              <div className="space-y-2.5">
                {(data.products || []).slice(0, 4).map((p, idx) => (
                  <div key={p.id} className="flex items-center justify-between gap-2.5 text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-5 text-slate-500 font-black">{idx + 1}</span>
                      <div className="w-8 h-8 rounded-lg bg-[#141c31] grid place-items-center overflow-hidden shrink-0">
                        <MediaThumb value={p.image} fallback="⚽" className="w-full h-full object-cover" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold truncate">{p.name}</div>
                        <div className="text-[10px] text-slate-400">{p.category} · {p.stock} left</div>
                      </div>
                    </div>
                    <span className="font-black text-emerald-400 tabular">{money(p.priceCents)}</span>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </div>
      ) : tab === 'tournament' ? (
        <TournamentBracket adminMode />
      ) : tab === 'friendly-results' ? (
        <FriendlyResultsSection adminMode />
      ) : tab === 'reports' ? (
        <AdminReportsSection />
      ) : tab === 'finance' ? (
        <AdminFinanceSection />
      ) : tab === 'alerts' ? (
        <AdminAlertsSection />
      ) : tab === 'bakong' ? (
        <AdminBakongSection />
      ) : tab === 'coupons' ? (
        <div className="space-y-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const fd = new FormData(e.target);
              const kind = fd.get('kind');
              const rawVal = Number(fd.get('value'));
              try {
                await api('/api/v1/admin/coupons', {
                  method: 'POST',
                  body: {
                    code: fd.get('code'),
                    title: fd.get('title'),
                    kind,
                    value: kind === 'FIXED' ? Math.round(rawVal * 100) : Math.round(rawVal),
                    minHours: Number(fd.get('minHours') || 1),
                    maxUses: Number(fd.get('maxUses') || 500)
                  }
                });
                addToast('Booking discount code created!', 'success');
                e.target.reset();
                load();
              } catch (err) { addToast(err.message, 'error'); }
            }}
            className="p-5 rounded-3xl bg-[#0d1322] border border-amber-400/30 space-y-3"
          >
            <div>
              <h2 className="font-black text-xl">🏷️ {t('Create Booking Discount / Promo Code')}</h2>
              <p className="text-xs text-slate-400">Customers also automatically get 5% off 2-hour bookings, 10% off 3+ hour bookings, plus their member tier discount.</p>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
              <input name="code" required placeholder="Code (e.g. WEEKEND25)" className="rounded-xl bg-[#131b2e] border border-slate-700 px-3 py-2 text-sm font-mono uppercase font-bold" />
              <input name="title" required placeholder="Title (e.g. 25% Off Weekend)" className="lg:col-span-2 rounded-xl bg-[#131b2e] border border-slate-700 px-3 py-2 text-sm" />
              <select name="kind" className="rounded-xl bg-[#131b2e] border border-slate-700 px-3 py-2 text-sm font-bold">
                <option value="PERCENT">Percent (%)</option>
                <option value="FIXED">Fixed ($)</option>
              </select>
              <input name="value" required type="number" step="0.01" min="1" placeholder="Value (20 or 5)" className="rounded-xl bg-[#131b2e] border border-slate-700 px-3 py-2 text-sm font-bold" />
              <input name="minHours" type="number" min="1" max="4" defaultValue="1" placeholder="Min hrs" className="rounded-xl bg-[#131b2e] border border-slate-700 px-3 py-2 text-sm" />
            </div>
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span>Max redemptions:</span>
                <input name="maxUses" type="number" min="1" defaultValue="500" className="w-24 rounded-lg bg-[#131b2e] border border-slate-700 px-2.5 py-1 text-xs text-white" />
              </div>
              <button type="submit" className="px-5 py-2 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs">
                + Publish Promo Code
              </button>
            </div>
          </form>

          <PaginatedSection items={data.coupons || []} initialPageSize={6} resetKey={`coupons|${q}`}>
            {(pageCoupons) => (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {pageCoupons.map((c) => (
              <div key={c.id} className="p-4 rounded-2xl bg-[#0d1322] border border-slate-800 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-3 py-1 rounded-lg bg-amber-400/15 border border-amber-400/40 font-mono font-black text-sm text-amber-300">
                    {c.code}
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${c.active ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-400'}`}>
                    {c.active ? 'ACTIVE' : 'PAUSED'}
                  </span>
                </div>
                <div>
                  <div className="font-bold text-sm">{c.title}</div>
                  <div className="text-xs text-emerald-400 font-black mt-0.5">
                    {c.kind === 'FIXED' ? `${money(c.value)} OFF` : `${c.value}% OFF`} · Min {c.min_hours}h
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-400 pt-2 border-t border-slate-800">
                  <span>Used: <strong className="text-white tabular">{c.used_count} / {c.max_uses}</strong></span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditor('coupon', c)}
                      className="px-2.5 py-1 rounded-lg bg-indigo-600/25 hover:bg-indigo-600 text-indigo-200 hover:text-white text-xs font-bold transition"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await api(`/api/v1/admin/coupons/${c.id}`, { method: 'PATCH', body: { active: !c.active } });
                        addToast(`Promo ${c.code} ${c.active ? 'paused' : 'activated'}`, 'success');
                        load();
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 text-xs font-bold transition"
                    >
                      {c.active ? 'Pause' : 'Activate'}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteItem(`/api/v1/admin/coupons/${c.id}`, `coupon ${c.code}`)}
                      className="p-1.5 rounded-lg bg-red-500/15 hover:bg-red-500 text-red-300 hover:text-white transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
              </div>
            )}
          </PaginatedSection>
        </div>
      ) : tab === 'live-ops' ? (
        <div className="space-y-5">
          <div className="grid md:grid-cols-2 gap-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                try {
                  await api('/api/v1/staff/check-ins', {
                    method: 'POST',
                    body: { bookingCode: fd.get('code'), balanceCollectedCents: Math.round(Number(fd.get('balance') || 0) * 100), notes: fd.get('notes') }
                  });
                  addToast('Player checked in & audit recorded!', 'success');
                  e.target.reset();
                  load();
                } catch (err) { addToast(err.message, 'error'); }
              }}
              className="p-5 rounded-3xl bg-[#0d1322] border border-emerald-500/30 space-y-3"
            >
              <h2 className="font-extrabold text-lg">📲 {t('Staff QR Check-In')}</h2>
              <input name="code" required placeholder="Booking QR Code (e.g. S9V9-XXXXXX)" className="w-full rounded-xl bg-[#131b2e] border border-slate-700 px-3 py-2 text-sm font-mono" />
              <div className="grid grid-cols-2 gap-2">
                <input name="balance" type="number" step="0.01" min="0" placeholder="Balance collected ($)" className="rounded-xl bg-[#131b2e] border border-slate-700 px-3 py-2 text-sm" />
                <input name="notes" placeholder="Notes (e.g. bibs handed)" className="rounded-xl bg-[#131b2e] border border-slate-700 px-3 py-2 text-sm" />
              </div>
              <button type="submit" className="w-full py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-extrabold text-xs">Complete Check-In</button>
            </form>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                try {
                  await api(`/api/v1/pitches/${fd.get('pitchId')}/blocks`, {
                    method: 'POST',
                    body: { date: fd.get('date'), startHour: Number(fd.get('startHour')), endHour: Number(fd.get('endHour')), kind: fd.get('kind'), reason: fd.get('reason') }
                  });
                  addToast('Maintenance / Weather block created!', 'success');
                  e.target.reset();
                  load();
                } catch (err) { addToast(err.message, 'error'); }
              }}
              className="p-5 rounded-3xl bg-[#0d1322] border border-orange-500/30 space-y-3"
            >
              <h2 className="font-extrabold text-lg">🚧 {t('Create Maintenance / Weather Block')}</h2>
              <div className="grid grid-cols-2 gap-2">
                <select name="pitchId" className="rounded-xl bg-[#131b2e] border border-slate-700 px-3 py-2 text-sm">
                  {(data.pitches || []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                <select name="kind" className="rounded-xl bg-[#131b2e] border border-slate-700 px-3 py-2 text-sm">
                  <option value="MAINTENANCE">{t('Maintenance')}</option>
                  <option value="WEATHER">{t('Severe Weather')}</option>
                  <option value="PRIVATE_EVENT">{t('Private Event')}</option>
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input name="date" type="date" defaultValue={data.date} className="rounded-xl bg-[#131b2e] border border-slate-700 px-2.5 py-2 text-xs" />
                <input name="startHour" type="number" min="8" max="20" defaultValue="14" className="rounded-xl bg-[#131b2e] border border-slate-700 px-2.5 py-2 text-xs" />
                <input name="endHour" type="number" min="9" max="21" defaultValue="16" className="rounded-xl bg-[#131b2e] border border-slate-700 px-2.5 py-2 text-xs" />
              </div>
              <input name="reason" placeholder="Reason (e.g. turf grooming / heavy rain)" className="w-full rounded-xl bg-[#131b2e] border border-slate-700 px-3 py-2 text-sm" />
              <button type="submit" className="w-full py-2.5 rounded-xl bg-[#ff6b2c] text-white font-extrabold text-xs">{t('Block Pitch Hours')}</button>
            </form>
          </div>

          <div className="p-5 rounded-3xl bg-[#0d1322] border border-slate-800 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h3 className="font-extrabold text-base">{t('Today’s Live Schedule')} ({data.date})</h3>
              <div className="flex items-center gap-2 text-[11px] font-bold">
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">{data.bookings?.length || 0} Bookings</span>
                <span className="px-2.5 py-1 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">{data.holds?.length || 0} Holds</span>
                <span className="px-2.5 py-1 rounded-full bg-orange-500/15 text-orange-300 border border-orange-500/30">{data.blocks?.length || 0} Blocks</span>
              </div>
            </div>
            {!(data.bookings || []).length ? (
              <div className="p-6 rounded-2xl bg-[#131b2e]/60 border border-slate-800 text-center text-xs text-slate-400">
                No matches scheduled for {data.date} yet.
              </div>
            ) : (
              <PaginatedSection items={data.bookings || []} initialPageSize={6} resetKey={`live|${data.date}`}>
                {(pageLive) => (
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {pageLive.map((b) => (
                  <div key={b.id} className="p-4 rounded-2xl bg-[#131b2e] border border-slate-800 hover:border-emerald-500/45 transition space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-black text-amber-300">{b.booking_code || `#${b.id}`}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/5 text-slate-300">{hourLabel(b.start_hour)} · {b.hours}h</span>
                    </div>
                    <div className="font-extrabold text-sm text-white truncate">{b.pitch_name}</div>
                    <div className="text-xs text-slate-400 truncate">Captain: <strong className="text-slate-200">{b.user_name}</strong></div>
                    <div className="flex items-center gap-2 flex-wrap pt-2 border-t border-slate-800">
                      {b.checked_in_at ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-black">✓ CHECKED IN</span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-400 text-[10px] font-bold">AWAITING QR</span>
                      )}
                      {b.balance_due_cents > 0 && (
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-black">Due {money(b.balance_due_cents)}</span>
                      )}
                    </div>
                  </div>
                ))}
                  </div>
                )}
              </PaginatedSection>
            )}
          </div>

          {(data.blocks || []).length > 0 && (
            <div className="p-5 rounded-3xl bg-[#0d1322] border border-orange-500/30 space-y-3">
              <h3 className="font-extrabold text-base text-orange-300">🚧 Active Maintenance & Weather Blocks ({data.blocks.length})</h3>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {data.blocks.map((bl) => (
                  <div key={bl.id} className="p-4 rounded-2xl bg-[#131b2e] border border-orange-500/30 flex items-start justify-between gap-3">
                    <div className="space-y-1 text-xs">
                      <span className="px-2 py-0.5 rounded-full bg-orange-500/20 text-orange-300 text-[10px] font-black">{bl.kind}</span>
                      <div className="font-bold text-white">{bl.date} · {hourLabel(bl.start_hour)} – {hourLabel(bl.end_hour)}</div>
                      <div className="text-slate-400">{bl.reason || 'Pitch blocked'}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteItem(`/api/v1/pitches/blocks/${bl.id}`, `block #${bl.id}`)}
                      className="p-2 rounded-xl bg-red-600/20 hover:bg-red-600 text-red-300 hover:text-white border border-red-500/30 transition shrink-0"
                      title="Remove block"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : tab === 'venues' ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <h2 className="font-black text-xl">{t('Venue Governance')} <span className="text-emerald-400">({data.venues?.length || 0})</span></h2>
              <p className="text-xs text-slate-400">Create, edit, approve, suspend, or remove stadium venues across Cambodia.</p>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={() => openEditor('venue')}
                className="px-4 py-2.5 rounded-full bg-gradient-to-r from-indigo-600 to-emerald-500 text-white font-extrabold text-xs flex items-center gap-1.5 shadow-glow"
              >
                <Plus className="w-4 h-4" /> Add Venue
              </button>
            )}
          </div>
          <PaginatedSection
            items={(data.venues || []).filter((v) => !q || `${v.name} ${v.city} ${v.address}`.toLowerCase().includes(q))}
            initialPageSize={6}
            resetKey={`venues|${q}`}
          >
            {(pageVenues) => (
              <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
                {pageVenues.map((v) => (
              <div key={v.id} className="p-5 rounded-3xl bg-[#0d1322] border border-slate-800 hover:border-emerald-500/50 transition space-y-3 shadow-lg flex flex-col justify-between">
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-black text-base text-white truncate">{v.name}</div>
                      <div className="text-xs text-emerald-400 font-bold">{v.city} · {v.timezone}</div>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0">
                      ★ {v.rating || '4.9'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-400 space-y-0.5">
                    <div>{v.address || 'Address not set'}</div>
                    <div>{v.phone}</div>
                  </div>
                  {Array.isArray(v.facilities) && v.facilities.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {v.facilities.slice(0, 4).map((f) => (
                        <span key={f} className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-white/5 border border-slate-800 text-slate-300">{f}</span>
                      ))}
                      {v.facilities.length > 4 && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold text-slate-500">+{v.facilities.length - 4}</span>
                      )}
                    </div>
                  )}
                </div>
                <div className="pt-3 border-t border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] uppercase font-bold text-slate-500">Status</span>
                    <select value={v.status} onChange={async (e) => {
                      try { await api(`/api/v1/admin/venues/${v.id}/status`, { method: 'PATCH', body: { status: e.target.value, reason: 'Admin status update' } }); addToast(`Venue set to ${e.target.value}`, 'success'); load(); }
                      catch (err) { addToast(err.message, 'error'); }
                    }} className="rounded-xl bg-[#131b2e] border border-slate-700 px-3 py-1.5 text-xs font-bold">
                      {['DRAFT', 'PENDING_REVIEW', 'CHANGES_REQUESTED', 'APPROVED', 'ACTIVE', 'SUSPENDED', 'CLOSED'].map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  {isAdmin && (
                    <div className="grid grid-cols-[1fr_auto] gap-2">
                      <button
                        type="button"
                        onClick={() => openEditor('venue', v)}
                        className="py-2 rounded-xl bg-slate-800 hover:bg-indigo-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition"
                      >
                        <Pencil className="w-3.5 h-3.5" /> Edit Venue
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteItem(`/api/v1/admin/venues/${v.id}`, `venue "${v.name}"`)}
                        className="px-3 py-2 rounded-xl bg-red-600/20 hover:bg-red-600 text-red-300 hover:text-white border border-red-500/30 transition"
                        title="Delete venue"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
              </div>
            )}
          </PaginatedSection>
        </div>
      ) : tab === 'disputes' ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <h2 className="font-black text-xl">{t('Disputes & Support Cases')} <span className="text-emerald-400">({data.disputes?.length || 0})</span></h2>
            <button onClick={() => openEditor('dispute')} className="px-4 py-2 rounded-full bg-gradient-to-r from-indigo-600 to-emerald-500 text-white font-extrabold text-xs flex items-center gap-1.5 shadow">
              <Plus className="w-4 h-4" /> New Dispute Case
            </button>
          </div>
          {!(data.disputes || []).length ? (
            <div className="p-8 rounded-3xl bg-[#0d1322] border border-slate-800 text-center text-sm text-slate-400">No open disputes.</div>
          ) : (
            <PaginatedSection items={data.disputes || []} initialPageSize={6} resetKey="disputes">
              {(pageDisputes) => (
                <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
                  {pageDisputes.map((d) => (
                <div key={d.id} className="p-5 rounded-3xl bg-[#0d1322] border border-slate-800 hover:border-amber-400/50 transition space-y-3 shadow-lg flex flex-col justify-between">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-amber-300">Case #{d.id} · {d.priority}</span>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/5 border border-slate-700 text-slate-300">{d.category}</span>
                    </div>
                    <div className="font-bold text-sm text-white">{d.user_name}</div>
                    <p className="text-xs text-slate-300 leading-relaxed">{d.summary}</p>
                    {d.resolution && <p className="text-[11px] text-emerald-300 bg-emerald-500/10 p-2 rounded-xl border border-emerald-500/20">Resolution: {d.resolution}</p>}
                  </div>
                  <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-2 flex-wrap">
                    <select value={d.status} onChange={async (e) => {
                      try { await api(`/api/v1/admin/disputes/${d.id}/transition`, { method: 'POST', body: { status: e.target.value } }); addToast('Dispute updated', 'success'); load(); }
                      catch (err) { addToast(err.message, 'error'); }
                    }} className="rounded-xl bg-[#131b2e] border border-slate-700 px-2.5 py-1.5 text-xs font-bold">
                      {['OPEN', 'TRIAGED', 'INVESTIGATING', 'WAITING_FOR_CUSTOMER', 'WAITING_FOR_VENUE', 'RESOLVED', 'CLOSED'].map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                    <div className="flex items-center gap-1.5">
                      <button type="button" onClick={() => openEditor('dispute', d)} className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-indigo-600 text-xs font-bold inline-flex items-center gap-1 transition">
                        <Pencil className="w-3 h-3" /> Edit
                      </button>
                      <button type="button" onClick={() => deleteItem(`/api/v1/admin/disputes/${d.id}`, `dispute #${d.id}`)} className="p-1.5 rounded-xl bg-red-600/20 hover:bg-red-600 text-red-300 hover:text-white border border-red-500/30 transition" title="Delete dispute">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
                </div>
              )}
            </PaginatedSection>
          )}
        </div>
      ) : tab === 'approvals' && isAdmin ? (
        <div className="space-y-4">
          <div className="flex justify-between items-center flex-wrap gap-3">
            <div>
              <h2 className="font-black text-xl">{t('Maker-Checker Approvals')} <span className="text-emerald-400">({data.approvals?.length || 0})</span></h2>
              <p className="text-xs text-slate-400">A maker cannot approve their own high-risk request.</p>
            </div>
            <button onClick={async () => {
              const reason = await promptDialog({
                title: 'High-Risk Approval Request',
                subtitle: 'Maker-Checker Governance · Audited Action',
                message: 'Provide a clear reason for this high-risk approval request (e.g. large refund, payout override, or weather emergency).',
                placeholder: 'e.g. Severe storm cancellation — full refund approval',
                confirmText: 'Submit Request',
                multiline: true
              });
              if (!reason) return;
              try { await api('/api/v1/admin/approvals', { method: 'POST', body: { actionType: 'LARGE_REFUND', entityType: 'payout', entityId: '1', reason } }); addToast('Approval requested', 'success'); load(); }
              catch (err) { addToast(err.message, 'error'); }
            }} className="px-4 py-2.5 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-xs shadow transition">+ Request Approval</button>
          </div>
          <PaginatedSection items={data.approvals || []} initialPageSize={6} resetKey="approvals">
            {(pageApprovals) => (
              <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
                {pageApprovals.map((a) => (
              <div key={a.id} className="p-5 rounded-3xl bg-[#0d1322] border border-slate-800 hover:border-indigo-500/50 transition space-y-3 shadow-lg flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-black text-slate-400">#{a.id} · {a.entity_type} #{a.entity_id}</span>
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-black ${
                      a.status === 'APPROVED' ? 'bg-emerald-500/20 text-emerald-300'
                        : a.status === 'REJECTED' ? 'bg-red-500/20 text-red-300'
                          : 'bg-amber-500/20 text-amber-300'
                    }`}>{a.status}</span>
                  </div>
                  <div className="font-black text-sm text-white">{a.action_type}</div>
                  <div className="text-xs text-slate-400">Maker: <strong className="text-slate-200">{a.maker_name}</strong></div>
                  <p className="text-xs text-slate-300 bg-slate-950/60 p-2.5 rounded-xl border border-slate-800/80">{a.reason}</p>
                </div>
                <div className="flex items-center gap-2 pt-2 border-t border-slate-800">
                  {a.status === 'PENDING' && (
                    <>
                      <button onClick={async () => { try { await api(`/api/v1/admin/approvals/${a.id}/decide`, { method: 'POST', body: { decision: 'APPROVED' } }); addToast('Approved!', 'success'); load(); } catch (err) { addToast(err.message, 'error'); } }} className="flex-1 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs">Approve</button>
                      <button onClick={async () => { try { await api(`/api/v1/admin/approvals/${a.id}/decide`, { method: 'POST', body: { decision: 'REJECTED' } }); addToast('Rejected', 'info'); load(); } catch (err) { addToast(err.message, 'error'); } }} className="flex-1 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs">Reject</button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => deleteItem(`/api/v1/admin/approvals/${a.id}`, `approval #${a.id}`)}
                    className="ml-auto px-3 py-2 rounded-xl bg-red-600/20 hover:bg-red-600 text-red-300 hover:text-white border border-red-500/30 text-xs font-bold inline-flex items-center gap-1 transition"
                    title="Delete approval record"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
              </div>
            )}
          </PaginatedSection>
        </div>
      ) : tab === 'ledger' && isAdmin ? (
        <div className="space-y-4">
          {data.summary && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-4 rounded-2xl bg-[#0d1322] border border-slate-800"><div className="text-xs text-slate-400">Total Debits</div><div className="text-xl font-black text-indigo-400 tabular">{money(data.summary.totalDebitsCents)}</div></div>
              <div className="p-4 rounded-2xl bg-[#0d1322] border border-slate-800"><div className="text-xs text-slate-400">Total Credits</div><div className="text-xl font-black text-emerald-400 tabular">{money(data.summary.totalCreditsCents)}</div></div>
              <div className="p-4 rounded-2xl bg-[#0d1322] border border-slate-800"><div className="text-xs text-slate-400">Platform Commission (10%)</div><div className="text-xl font-black text-sky-400 tabular">{money(data.summary.platformCommissionCents)}</div></div>
              <div className="p-4 rounded-2xl bg-[#0d1322] border border-slate-800"><div className="text-xs text-slate-400">Net Venue Payout</div><div className="text-xl font-black text-amber-300 tabular">{money(data.summary.netVenuePayoutCents)}</div></div>
            </div>
          )}
          <div className="space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <h2 className="font-black text-xl">Double-Entry Financial Ledger {data.summary?.balanced ? <span className="text-emerald-400 text-sm">✓ Balanced</span> : ''}</h2>
              <button onClick={() => openEditor('ledger')} className="px-4 py-2 rounded-full bg-gradient-to-r from-indigo-600 to-emerald-500 text-white font-extrabold text-xs flex items-center gap-1.5 shadow">
                <Plus className="w-4 h-4" /> New Adjustment Entry
              </button>
            </div>
            <PaginatedSection items={data.entries || []} initialPageSize={12} resetKey="ledger">
              {(pageEntries) => (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                  {pageEntries.map((e) => (
                <div key={e.id} className="p-4 rounded-2xl bg-[#0d1322] border border-slate-800 hover:border-emerald-500/40 transition space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs text-slate-400">#{e.id} · {e.ref_type}</span>
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-black ${e.direction === 'DEBIT' ? 'bg-indigo-500/20 text-indigo-300' : 'bg-emerald-500/20 text-emerald-300'}`}>{e.direction}</span>
                  </div>
                  <div className="font-mono text-xs text-slate-200 truncate">{e.account}</div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-800">
                    <span className="text-[11px] text-slate-400 truncate max-w-[62%]">{e.note || 'Ledger entry'}</span>
                    <strong className="tabular font-black text-base text-white">{money(e.amount_cents)}</strong>
                  </div>
                </div>
              ))}
                </div>
              )}
            </PaginatedSection>
          </div>
        </div>
      ) : tab === 'audit' && isAdmin ? (
        <div className="space-y-4">
          <h2 className="font-black text-xl">{t('Immutable Audit Logs')} <span className="text-emerald-400">({data.logs?.length || 0})</span></h2>
          <PaginatedSection items={data.logs || []} initialPageSize={9} resetKey="audit">
            {(pageLogs) => (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {pageLogs.map((l) => (
              <div key={l.id} className="p-4 rounded-2xl bg-[#0d1322] border border-slate-800 hover:border-emerald-500/40 transition space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">{l.action}</span>
                  <span className="text-[11px] text-slate-400">{fmtDate(l.created_at)}</span>
                </div>
                <div className="text-xs font-bold text-white">
                  {l.actor_name || 'System'} <span className="text-slate-400 font-normal">({l.actor_role})</span>
                </div>
                <div className="text-xs text-indigo-300 font-semibold">{l.entity_type} #{l.entity_id}</div>
                {l.after_json && (
                  <div className="font-mono text-[10px] text-slate-400 bg-slate-950/70 p-2 rounded-xl border border-slate-800/80 truncate" title={JSON.stringify(l.after_json)}>
                    {JSON.stringify(l.after_json)}
                  </div>
                )}
              </div>
            ))}
              </div>
            )}
          </PaginatedSection>
        </div>
      ) : tab === 'products' ? (
        <div className="space-y-4">
          <div className="flex justify-between items-center flex-wrap gap-3">
            <h2 className="font-black text-xl">{t('Shop Products')} <span className="text-emerald-400">({data.products?.length || 0})</span></h2>
            <button onClick={() => openEditor('product')} className="px-4 py-2.5 rounded-full bg-gradient-to-r from-indigo-600 to-emerald-500 text-white font-extrabold text-xs flex items-center gap-1.5 shadow">
              <Plus className="w-4 h-4" /> Add Product
            </button>
          </div>
          <PaginatedSection
            items={(data.products || []).filter((p) => !q || p.name.toLowerCase().includes(q))}
            initialPageSize={8}
            resetKey={`products|${q}`}
          >
            {(pageProducts) => (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {pageProducts.map((p) => (
              <div key={p.id} className="rounded-3xl bg-[#0d1322] border border-slate-800 hover:border-emerald-500/50 overflow-hidden flex flex-col transition shadow-lg">
                <div className="h-40 bg-gradient-to-b from-slate-800 to-slate-900 grid place-items-center relative overflow-hidden">
                  <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-black/70 text-slate-200 border border-white/10">
                    {p.category}
                  </span>
                  <span className={`absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full text-[11px] font-black ${p.stock <= 5 ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'}`}>
                    {p.stock} in stock
                  </span>
                  <MediaThumb value={p.image} fallback="🛍️" className="w-full h-full object-cover" />
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <div className="font-extrabold text-base text-white truncate">{p.name}</div>
                    <div className="text-lg font-black text-emerald-400 tabular mt-0.5">{money(p.priceCents)}</div>
                  </div>
                  <div className="grid grid-cols-[1fr_auto] gap-2 pt-2 border-t border-slate-800">
                    <button onClick={() => openEditor('product', p)} className="py-2 rounded-xl bg-slate-800 hover:bg-indigo-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition">
                      <Pencil className="w-3.5 h-3.5" /> Edit
                    </button>
                    <button onClick={() => deleteItem(`/api/products/${p.id}`, p.name)} className="px-3 py-2 rounded-xl bg-red-600/20 hover:bg-red-600 text-red-300 hover:text-white border border-red-500/30 transition">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
              </div>
            )}
          </PaginatedSection>
        </div>
      ) : tab === 'pitches' ? (
        <div className="space-y-4">
          <div className="p-5 rounded-3xl bg-[#0d1322] border border-slate-800 space-y-4">
            <div className="flex justify-between items-center flex-wrap gap-3">
              <div>
                <h2 className="font-extrabold text-xl">Stadiums & Pitches ({data.pitches?.length || 0})</h2>
                <p className="text-sm text-slate-400">Switch any stadium between 9 Players (9v9) and 11 Players (11v11) and preview in 2D / 3D / 360°.</p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button type="button" onClick={() => openEditor('heroCover')} className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-extrabold text-sm flex items-center gap-1.5 transition">
                  <ImageIcon className="w-4 h-4" /> Hero Cover
                </button>
                <button onClick={() => openEditor('pitch')} className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-emerald-500 text-white font-extrabold text-sm flex items-center gap-1"><Plus className="w-4 h-4" /> Add Pitch</button>
              </div>
            </div>
            <PaginatedSection items={data.pitches || []} initialPageSize={4} resetKey="pitches">
              {(pagePitches) => (
                <div className="grid lg:grid-cols-2 gap-4">
                  {pagePitches.map((p) => (
                <div key={p.id} className="p-4 rounded-2xl bg-[#131b2e] border border-slate-800 space-y-3">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-xl bg-slate-800 grid place-items-center overflow-hidden"><MediaThumb value={p.image} fallback="🏟️" className="w-full h-full object-cover" /></div>
                      <div>
                        <div className="font-extrabold text-base">{p.name}</div>
                        <div className="text-xs text-slate-400">
                          {p.surface} · {hourLabel(p.openHour)} – {hourLabel(p.closeHour)} ·{' '}
                          <span className="text-emerald-300 font-bold">Renew every {p.slotHours || 1}h</span>
                        </div>
                        <div className="text-[11px] text-amber-300 font-bold mt-0.5 tabular">
                          Day {money(p.dayPriceCents ?? p.pricePerHourCents ?? 1000)}/h · Night ({hourLabel(p.eveningStartHour ?? 17)}+) {money(p.eveningPriceCents ?? 1500)}/h · Wknd {money(p.weekendDayPriceCents ?? 1500)}–{money(p.weekendEveningPriceCents ?? 2000)}/h
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {['9v9', '11v11'].map((fmt) => (
                        <button
                          key={fmt}
                          onClick={async () => {
                            try {
                              await api(`/api/pitches/${p.id}`, { method: 'PATCH', body: { kind: fmt } });
                              addToast(`${p.name} switched to ${fmt} (${fmt === '11v11' ? '11' : '9'} players/side)`, 'success');
                              load();
                            } catch (err) { addToast(err.message, 'error'); }
                          }}
                          className={`px-2.5 py-1 rounded-lg text-xs font-extrabold transition ${
                            String(p.kind).toLowerCase() === fmt
                              ? 'bg-emerald-500 text-slate-950'
                              : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                          }`}
                        >
                          {fmt === '11v11' ? '11 Players' : '9 Players'}
                        </button>
                      ))}
                      {[1, 2, 3].map((hrs) => (
                        <button
                          key={hrs}
                          type="button"
                          onClick={async () => {
                            try {
                              await api(`/api/pitches/${p.id}`, { method: 'PATCH', body: { slotHours: hrs } });
                              addToast(`${p.name} match slots set to ${hrs} hour(s) per match!`, 'success');
                              load();
                            } catch (err) { addToast(err.message, 'error'); }
                          }}
                          className={`px-2.5 py-1 rounded-lg text-xs font-extrabold transition ${
                            Number(p.slotHours || 1) === hrs
                              ? 'bg-sky-400 text-slate-950'
                              : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                          }`}
                          title={`Renew match slot every ${hrs} hour(s)`}
                        >
                          {hrs}h Match
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setHoursPitch(p)}
                        className="px-3 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 border border-emerald-400/40 text-xs font-extrabold inline-flex items-center gap-1 transition"
                        title="Manage 7-day hours, block slots, hide hours & set custom per-hour prices"
                      >
                        <Clock className="w-3.5 h-3.5" /> Manage Hours
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditor('pitch360', p)}
                        className="px-3 py-1 rounded-lg bg-amber-400/20 hover:bg-amber-400 text-amber-300 hover:text-slate-950 border border-amber-400/40 text-xs font-extrabold inline-flex items-center gap-1 transition"
                      >
                        <Compass className="w-3.5 h-3.5" /> Upload 360°
                      </button>
                      <button onClick={() => openEditor('pitch', p)} className="px-3 py-1 rounded-lg bg-indigo-600/80 hover:bg-indigo-500 text-white text-xs font-bold">Edit</button>
                      <button
                        type="button"
                        onClick={() => deleteItem(`/api/pitches/${p.id}`, `pitch "${p.name}"`)}
                        className="p-1.5 rounded-lg bg-red-600/20 hover:bg-red-600 text-red-300 hover:text-white border border-red-500/30 transition"
                        title="Delete pitch"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <MiniPitch label={p.name} kind={p.kind} image={p.image} panorama360={p.panorama360} />
                </div>
              ))}
                </div>
              )}
            </PaginatedSection>
          </div>
        </div>
      ) : tab === 'bookings' ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <h2 className="font-black text-xl">{t('All Bookings')} <span className="text-emerald-400">({data.bookings?.length || 0})</span></h2>
            <button onClick={() => openEditor('booking')} className="px-4 py-2.5 rounded-full bg-gradient-to-r from-indigo-600 to-emerald-500 text-white font-extrabold text-xs flex items-center gap-1.5 shadow">
              <Plus className="w-4 h-4" /> New Booking
            </button>
          </div>
          <PaginatedSection
            items={(data.bookings || []).filter((b) => !q || `${b.userName} ${b.pitchName}`.toLowerCase().includes(q))}
            initialPageSize={8}
            resetKey={`bookings|${q}`}
          >
            {(pageBookings) => (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {pageBookings.map((b) => (
              <div key={b.id} className="p-4 rounded-3xl bg-[#0d1322] border border-slate-800 hover:border-emerald-500/50 transition shadow-lg flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-black text-slate-400">Booking #{b.id}</span>
                    <span className="font-black text-base text-emerald-400 tabular">{money(b.totalCents)}</span>
                  </div>
                  <div className="font-extrabold text-sm text-white truncate">{b.pitchName}</div>
                  <div className="text-xs text-slate-300">Member: <strong>{b.userName}</strong></div>
                  <div className="text-xs text-slate-400">{b.date} · {hourLabel(b.startHour)} ({b.hours}h)</div>
                </div>
                <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-1.5 flex-wrap">
                  <select value={b.status} onChange={(e) => updateStatus(`/api/bookings/${b.id}`, e.target.value)} className="rounded-xl bg-[#131b2e] border border-slate-700 px-2 py-1.5 text-xs font-bold">
                    {['pending', 'confirmed', 'completed', 'cancelled'].map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditor('booking', b)}
                      className="px-2.5 py-1.5 rounded-xl bg-indigo-600/25 hover:bg-indigo-600 text-indigo-200 hover:text-white border border-indigo-500/40 text-xs font-bold inline-flex items-center gap-1 transition"
                      title="Customize booking hours & price"
                    >
                      <Pencil className="w-3 h-3" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => printReceipt({
                        title: 'STADIUM BOOKING RECEIPT',
                        receiptNo: `BK-${b.id}`,
                        dateText: fmtDate(b.createdAt),
                        customerName: b.userName || 'Member',
                        status: b.status,
                        items: [{ name: `${b.pitchName} (${b.hours}h)`, sub: `${b.date} · ${hourLabel(b.startHour)}`, qty: b.hours, totalCents: b.subtotalCents || b.totalCents }],
                        subtotalCents: b.subtotalCents || b.totalCents,
                        discountCents: b.discountCents || 0,
                        totalCents: b.totalCents,
                        note: b.note || ''
                      })}
                      className="p-1.5 rounded-xl bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 text-xs font-bold transition"
                      title="Print receipt"
                    >
                      <Printer className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteItem(`/api/bookings/${b.id}`, `booking #${b.id}`)}
                      className="p-1.5 rounded-xl bg-red-600/20 hover:bg-red-600 text-red-300 hover:text-white border border-red-500/30 transition"
                      title="Delete booking"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
              </div>
            )}
          </PaginatedSection>
        </div>
      ) : tab === 'orders' ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <h2 className="font-black text-xl">{t('Shop Orders')} <span className="text-emerald-400">({data.orders?.length || 0})</span></h2>
            <button onClick={() => openEditor('order')} className="px-4 py-2.5 rounded-full bg-gradient-to-r from-indigo-600 to-emerald-500 text-white font-extrabold text-xs flex items-center gap-1.5 shadow">
              <Plus className="w-4 h-4" /> New Order
            </button>
          </div>
          <PaginatedSection
            items={(data.orders || []).filter((o) => !q || o.contactName.toLowerCase().includes(q))}
            initialPageSize={8}
            resetKey={`orders|${q}`}
          >
            {(pageOrders) => (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {pageOrders.map((o) => (
              <div key={o.id} className="p-4 rounded-3xl bg-[#0d1322] border border-slate-800 hover:border-emerald-500/50 transition shadow-lg flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-black text-slate-400">Order #{o.id}</span>
                    <span className="font-black text-base text-emerald-400 tabular">{money(o.totalCents)}</span>
                  </div>
                  <div className="font-extrabold text-sm text-white truncate">{o.contactName}</div>
                  <p className="text-xs text-slate-400 line-clamp-2">{o.items.map((i) => `${i.qty}x ${i.name}`).join(', ')}</p>
                </div>
                <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-1.5 flex-wrap">
                  <select value={o.status} onChange={(e) => updateStatus(`/api/orders/${o.id}`, e.target.value)} className="rounded-xl bg-[#131b2e] border border-slate-700 px-2 py-1.5 text-xs font-bold">
                    {['pending', 'paid', 'shipped', 'completed', 'cancelled'].map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditor('order', o)}
                      className="px-2.5 py-1.5 rounded-xl bg-indigo-600/25 hover:bg-indigo-600 text-indigo-200 hover:text-white border border-indigo-500/40 text-xs font-bold inline-flex items-center gap-1 transition"
                      title="Edit order"
                    >
                      <Pencil className="w-3 h-3" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => printReceipt({
                        title: 'STORE ORDER RECEIPT',
                        receiptNo: `ORD-${o.id}`,
                        dateText: fmtDate(o.createdAt),
                        customerName: o.contactName || o.userName || 'Customer',
                        customerPhone: o.contactPhone || '',
                        paymentMethod: o.address || 'Store / POS',
                        status: o.status,
                        items: (o.items || []).map((i) => ({ name: i.name, qty: i.qty, totalCents: i.lineTotalCents || i.unitPriceCents * i.qty })),
                        subtotalCents: o.subtotalCents || o.totalCents,
                        discountCents: o.discountCents || 0,
                        totalCents: o.totalCents,
                        note: o.note || ''
                      })}
                      className="p-1.5 rounded-xl bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 text-xs font-bold transition"
                      title="Print receipt"
                    >
                      <Printer className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteItem(`/api/orders/${o.id}`, `order #${o.id}`)}
                      className="p-1.5 rounded-xl bg-red-600/20 hover:bg-red-600 text-red-300 hover:text-white border border-red-500/30 transition"
                      title="Delete order"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
              </div>
            )}
          </PaginatedSection>
        </div>
      ) : tab === 'players' ? (
        <div className="space-y-5">
          <div className="flex justify-between items-center flex-wrap gap-3">
            <div>
              <h2 className="font-black text-2xl">{t('3D Player Cards & Squad Roster')} <span className="text-emerald-400">({data.players?.length || 0})</span></h2>
              <p className="text-xs text-slate-400">Hover or tilt any holographic 3D player card · Linked directly to club teams in PostgreSQL.</p>
            </div>
            <button onClick={() => openEditor('player')} className="px-5 py-2.5 rounded-full bg-gradient-to-r from-indigo-600 to-emerald-500 text-white font-extrabold text-xs flex items-center gap-1.5 shadow-glow"><Plus className="w-4 h-4" /> Add Player</button>
          </div>

          {/* Filter Players by Linked Team */}
          {(data.teams || []).length > 0 && (
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setPlayerTeamFilter('all')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold transition ${
                  playerTeamFilter === 'all' ? 'bg-emerald-500 text-slate-950 shadow' : 'bg-[#0d1322] border border-slate-800 text-slate-300 hover:border-emerald-500/50'
                }`}
              >
                All Teams ({data.players?.length || 0})
              </button>
              {(data.teams || []).map((tm) => {
                const cnt = (data.players || []).filter((pl) => Number(pl.teamId) === Number(tm.id)).length;
                return (
                  <button
                    key={tm.id}
                    type="button"
                    onClick={() => setPlayerTeamFilter(String(tm.id))}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold transition flex items-center gap-1.5 ${
                      playerTeamFilter === String(tm.id)
                        ? 'bg-emerald-500 text-slate-950 shadow'
                        : 'bg-[#0d1322] border border-slate-800 text-slate-300 hover:border-emerald-500/50'
                    }`}
                  >
                    <span>{tm.name}</span>
                    <span className="opacity-70">({cnt})</span>
                  </button>
                );
              })}
            </div>
          )}

          <PaginatedSection
            items={(data.players || [])
              .filter((p) => playerTeamFilter === 'all' || String(p.teamId || '') === playerTeamFilter)
              .filter((p) => !q || `${p.name} ${p.club} ${p.position} ${p.teamName || ''}`.toLowerCase().includes(q))}
            initialPageSize={8}
            resetKey={`players|${playerTeamFilter}|${q}`}
          >
            {(pagePlayers) => (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 pt-2">
                {pagePlayers.map((p) => (
                  <PlayerCard3D
                    key={p.id}
                    player={p}
                    onEdit={() => openEditor('player', p)}
                    onDelete={() => deleteItem(`/api/players/${p.id}`, p.name)}
                  />
                ))}
              </div>
            )}
          </PaginatedSection>
        </div>
      ) : tab === 'teams' ? (
        <div className="space-y-5">
          <div className="flex justify-between items-center flex-wrap gap-3">
            <div>
              <h2 className="font-black text-2xl">{t('Football Teams')} <span className="text-emerald-400">({data.teams?.length || 0})</span></h2>
              <p className="text-xs text-slate-400">Manage registered clubs, crests, and linked 3D player rosters.</p>
            </div>
            <button onClick={() => openEditor('team')} className="px-5 py-2.5 rounded-full bg-gradient-to-r from-indigo-600 to-emerald-500 text-white font-extrabold text-xs flex items-center gap-1.5 shadow-glow">
              <Plus className="w-4 h-4" /> Add Team
            </button>
          </div>
          {!(data.teams || []).length ? (
            <div className="p-10 rounded-3xl bg-[#0d1322] border border-slate-800 text-center space-y-2">
              <div className="text-4xl">🛡️</div>
              <div className="font-extrabold text-base text-white">No teams yet</div>
              <p className="text-xs text-slate-400">Create your first club to link 3D players and join tournaments.</p>
            </div>
          ) : (
            <PaginatedSection
              items={(data.teams || []).filter((tm) => !q || `${tm.name} ${tm.city || ''} ${tm.description || ''}`.toLowerCase().includes(q))}
              initialPageSize={8}
              resetKey={`teams|${q}`}
            >
              {(pageTeams) => (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                  {pageTeams.map((tm, idx) => {
                  const accents = [
                    { glow: 'from-emerald-500/40 via-teal-500/20 to-[#0a1120]', ring: 'border-emerald-400/70 shadow-[0_0_28px_rgba(16,185,129,0.35)]', badge: 'text-emerald-300 border-emerald-400/40' },
                    { glow: 'from-sky-500/40 via-indigo-500/25 to-[#0a1120]', ring: 'border-sky-400/70 shadow-[0_0_28px_rgba(56,189,248,0.35)]', badge: 'text-sky-300 border-sky-400/40' },
                    { glow: 'from-amber-400/35 via-orange-500/20 to-[#0a1120]', ring: 'border-amber-400/70 shadow-[0_0_28px_rgba(251,191,36,0.32)]', badge: 'text-amber-300 border-amber-400/40' },
                    { glow: 'from-violet-500/40 via-fuchsia-500/20 to-[#0a1120]', ring: 'border-violet-400/70 shadow-[0_0_28px_rgba(139,92,246,0.35)]', badge: 'text-violet-300 border-violet-400/40' }
                  ];
                  const ac = accents[idx % accents.length];
                  return (
                    <div
                      key={tm.id}
                      className="group relative rounded-3xl bg-[#0a1120] border border-white/10 hover:border-emerald-400/60 overflow-hidden transition-all duration-300 shadow-[0_18px_45px_rgba(0,0,0,0.45)] hover:-translate-y-1 flex flex-col justify-between"
                    >
                      <div>
                        {/* Cinematic Stadium Crest Banner (No harsh border line) */}
                        <div className="relative h-28 overflow-hidden">
                          <img
                            src="/assets/stadium-hero.jpg"
                            alt=""
                            className="absolute inset-0 w-full h-full object-cover opacity-35 group-hover:scale-105 transition duration-500 pointer-events-none"
                          />
                          <div className={`absolute inset-0 bg-gradient-to-b ${ac.glow}`} />
                          <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#0a1120] to-transparent" />
                          <div className="relative z-10 px-4 pt-3.5 flex items-center justify-between">
                            <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black bg-black/55 backdrop-blur-md border ${ac.badge}`}>
                              <MapPin className="w-3 h-3" /> {tm.city || 'Phnom Penh'}
                            </span>
                            <span className="font-mono text-[10px] font-black tracking-wider text-slate-300 bg-black/55 backdrop-blur-md px-2.5 py-1 rounded-full border border-white/10">
                              CLUB #{String(tm.id).padStart(2, '0')}
                            </span>
                          </div>
                        </div>

                        {/* Centered Floating Club Crest (Clean Z-Index Above Banner) */}
                        <div className="relative z-20 px-5 -mt-11 flex flex-col items-center text-center">
                          <div className={`w-20 h-20 rounded-3xl bg-[#0d172a] border-2 ${ac.ring} grid place-items-center overflow-hidden text-4xl group-hover:scale-105 transition duration-300`}>
                            <MediaThumb value={tm.logo} fallback="🛡️" className="w-full h-full object-cover" />
                          </div>

                          <h3 className="mt-3.5 font-black text-lg text-white tracking-tight truncate max-w-full" title={tm.name}>
                            {tm.name}
                          </h3>

                          {tm.leaderName ? (
                            <span className="mt-1 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400/12 border border-amber-400/25 text-[11px] font-bold text-amber-300">
                              👑 {tm.leaderName}
                            </span>
                          ) : (
                            <span className="mt-1 inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/5 text-[11px] font-semibold text-slate-400">
                              Official 9v9 Club
                            </span>
                          )}

                          <p className="mt-2.5 text-xs text-slate-400 leading-relaxed line-clamp-2 min-h-[2.25rem]">
                            {tm.description || 'Official Sunny Sport Club 9v9 competitive football squad.'}
                          </p>

                          {/* Unified Glass Stat Strip */}
                          <div className="mt-4 w-full grid grid-cols-2 divide-x divide-white/10 rounded-2xl bg-white/[0.03] border border-white/10 py-2.5">
                            <div className="px-2">
                              <div className="text-xl font-black text-emerald-400 tabular leading-none">{tm.playerCount ?? 0}</div>
                              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mt-1">3D Players</div>
                            </div>
                            <div className="px-2">
                              <div className="text-xl font-black text-sky-300 tabular leading-none">{tm.memberCount ?? 0}</div>
                              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mt-1">Members</div>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Sleek Action Footer */}
                      <div className="p-5 pt-4 space-y-2">
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setPlayerTeamFilter(String(tm.id));
                              navigate('/admin/players');
                            }}
                            className="py-2.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:brightness-110 text-slate-950 text-xs font-black flex items-center justify-center gap-1 shadow-lg shadow-emerald-950/50 transition"
                          >
                            <Users className="w-3.5 h-3.5" /> 3D Squad
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditor('player', { teamId: tm.id, club: tm.name, teamLogo: tm.logo })}
                            className="py-2.5 rounded-2xl bg-indigo-600/25 hover:bg-indigo-600 border border-indigo-400/40 text-indigo-200 hover:text-white text-xs font-extrabold flex items-center justify-center gap-1 transition"
                          >
                            <Plus className="w-3.5 h-3.5" /> Add Player
                          </button>
                        </div>
                        <div className="grid grid-cols-[1fr_auto] gap-2">
                          <button
                            type="button"
                            onClick={() => openEditor('team', tm)}
                            className="py-2 rounded-xl bg-white/[0.06] hover:bg-indigo-600 border border-white/10 hover:border-indigo-500 text-slate-200 hover:text-white text-xs font-bold flex items-center justify-center gap-1.5 transition"
                          >
                            <Pencil className="w-3.5 h-3.5" /> Edit Team
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteItem(`/api/teams/${tm.id}`, tm.name)}
                            className="px-3 py-2 rounded-xl bg-red-500/12 hover:bg-red-600 text-red-300 hover:text-white border border-red-500/25 transition"
                            title="Delete team"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
                </div>
              )}
            </PaginatedSection>
          )}
        </div>
      ) : tab === 'team-requests' ? (
        <div className="space-y-4">
          <h2 className="font-black text-xl">{t('Team Requests')} <span className="text-emerald-400">({data.requests?.length || 0})</span></h2>
          <PaginatedSection items={data.requests || []} initialPageSize={6} resetKey="team-requests">
            {(pageReqs) => (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {pageReqs.map((r) => (
              <div key={r.id} className="p-4 rounded-3xl bg-[#0d1322] border border-slate-800 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-white">{r.name}</strong>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-800 text-emerald-300 capitalize">{r.status}</span>
                </div>
                <div className="text-xs text-slate-400">Requested by {r.requesterName || r.userName}</div>
                {r.status === 'pending' && (
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800">
                    <button onClick={() => updateStatus(`/api/team-requests/${r.id}`, 'approved')} className="py-1.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-black">Approve</button>
                    <button onClick={() => updateStatus(`/api/team-requests/${r.id}`, 'rejected')} className="py-1.5 rounded-xl bg-red-600 text-white text-xs font-bold">Reject</button>
                  </div>
                )}
              </div>
            ))}
              </div>
            )}
          </PaginatedSection>
        </div>
      ) : tab === 'users' && isAdmin ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <h2 className="font-black text-xl">{t('Users & Roles')} <span className="text-emerald-400">({data.users?.length || 0})</span></h2>
            <button onClick={() => openEditor('user')} className="px-4 py-2.5 rounded-full bg-gradient-to-r from-indigo-600 to-emerald-500 text-white font-extrabold text-xs flex items-center gap-1.5 shadow">
              <Plus className="w-4 h-4" /> Add User
            </button>
          </div>
          <PaginatedSection
            items={(data.users || []).filter((u) => !q || `${u.displayName} ${u.username}`.toLowerCase().includes(q))}
            initialPageSize={8}
            resetKey={`users|${q}`}
          >
            {(pageUsers) => (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {pageUsers.map((u) => (
              <div key={u.id} className="p-4 rounded-3xl bg-[#0d1322] border border-slate-800 hover:border-indigo-500/50 transition shadow-lg space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-500 to-emerald-500 text-white font-black grid place-items-center shrink-0">
                    {(u.displayName || u.username || 'U')[0].toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-extrabold text-sm text-white truncate">{u.displayName}</div>
                    <div className="text-xs text-slate-400 truncate">@{u.username}</div>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${u.status === 'blocked' ? 'bg-red-500/20 text-red-300' : 'bg-emerald-500/15 text-emerald-300'}`}>{u.status}</span>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800">
                  <div>
                    <div className="text-[10px] text-slate-500 uppercase font-bold mb-1">Role</div>
                    <select disabled={u.id === me.id} value={u.role} onChange={async (e) => {
                      try { await api(`/api/admin/users/${u.id}`, { method: 'PATCH', body: { role: e.target.value } }); addToast('Role updated', 'success'); load(); }
                      catch (err) { addToast(err.message, 'error'); }
                    }} className="w-full rounded-xl bg-[#131b2e] border border-slate-700 px-2.5 py-1.5 text-xs font-bold">
                      {['user', 'staff', 'admin', 'owner', 'dev'].map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500 uppercase font-bold mb-1">Tier</div>
                    <select disabled={u.id === me.id} value={u.membership?.id || 'none'} onChange={async (e) => {
                      try { await api(`/api/admin/users/${u.id}`, { method: 'PATCH', body: { membershipTier: e.target.value } }); addToast('Membership updated', 'success'); load(); }
                      catch (err) { addToast(err.message, 'error'); }
                    }} className="w-full rounded-xl bg-[#131b2e] border border-slate-700 px-2.5 py-1.5 text-xs font-bold">
                      <option value="none">Standard</option>
                      {(config.membershipTiers || []).map((t) => <option key={t.id} value={t.id}>{t.name} ({t.discountPercent}%)</option>)}
                    </select>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800">
                  <span className="text-[11px] text-slate-500">Joined {fmtDate(u.createdAt)}</span>
                  <div className="flex items-center gap-1.5">
                    <button type="button" onClick={() => openEditor('user', u)} className="px-2.5 py-1 rounded-xl bg-slate-800 hover:bg-indigo-600 text-xs font-bold inline-flex items-center gap-1 transition">
                      <Pencil className="w-3 h-3" /> Edit
                    </button>
                    {u.id !== me.id && (
                      <button type="button" onClick={() => deleteItem(`/api/admin/users/${u.id}`, `user "@${u.username}"`)} className="p-1.5 rounded-xl bg-red-600/20 hover:bg-red-600 text-red-300 hover:text-white border border-red-500/30 transition" title="Delete user">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
              </div>
            )}
          </PaginatedSection>
        </div>
      ) : null}

      {/* Universal Create / Edit Modal with Image Upload */}
      {modal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm grid place-items-center p-4" onClick={() => setModal(null)}>
          <form onSubmit={saveModal} className="w-full max-w-lg rounded-3xl bg-[#0d172a] border border-indigo-500/40 p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-black capitalize">
                {modal.type === 'heroCover'
                  ? '🖼️ Website Background Cover'
                  : (modal.item ? `Edit ${modal.type}` : `New ${modal.type}`)}
              </h2>
              <button type="button" onClick={() => setModal(null)} className="w-8 h-8 rounded-full bg-slate-800 grid place-items-center"><X className="w-4 h-4" /></button>
            </div>

            {modal.type === 'product' && (
              <div className="space-y-3 text-sm">
                <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Product name" className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2" />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input required value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="Category" className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-2" />
                  <input required type="number" step="0.01" min="0" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} placeholder="Price $" className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-2" />
                  <input required type="number" min="0" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} placeholder="Stock" className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-2" />
                </div>
                <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Description" className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2" />
                <ImagePicker label="Product Image" value={form.image} onChange={(v) => setForm({ ...form, image: v })} fallback="🛍️" />
              </div>
            )}

            {modal.type === 'pitch' && (
              <div className="space-y-3 text-sm">
                <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Stadium / Pitch name" className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2" />
                <div className="grid grid-cols-2 gap-2">
                  <select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })} className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 font-bold">
                    <option value="9v9">9v9 · 9 Players / Side</option>
                    <option value="11v11">11v11 · 11 Players / Side</option>
                    <option value="7v7">7v7 · 7 Players / Side</option>
                    <option value="5v5">5v5 · 5 Players / Side</option>
                  </select>
                  <input required value={form.surface} onChange={(e) => setForm({ ...form, surface: e.target.value })} placeholder="Surface" className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-2" />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[11px] text-slate-400 font-bold">Open Hour (0–23)</label>
                    <input type="number" min="0" max="23" value={form.openHour} onChange={(e) => setForm({ ...form, openHour: e.target.value })} className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 font-bold" />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400 font-bold">Close Hour (1–24)</label>
                    <input type="number" min="1" max="24" value={form.closeHour} onChange={(e) => setForm({ ...form, closeHour: e.target.value })} className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 font-bold" />
                  </div>
                  <div>
                    <label className="text-[11px] text-emerald-300 font-bold">Match Renew Interval</label>
                    <select value={form.slotHours || 1} onChange={(e) => setForm({ ...form, slotHours: Number(e.target.value) })} className="mt-1 w-full rounded-xl bg-slate-900 border border-emerald-500/40 px-2.5 py-2 font-bold text-emerald-300">
                      <option value={1}>1 Hour / Match</option>
                      <option value={2}>2 Hours / Match</option>
                      <option value={3}>3 Hours / Match</option>
                    </select>
                  </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-amber-400/30 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-amber-300">Custom Hourly Pricing ($)</span>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <span>Night starts:</span>
                      <select
                        value={form.eveningStartHour ?? 17}
                        onChange={(e) => setForm({ ...form, eveningStartHour: Number(e.target.value) })}
                        className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-0.5 text-xs font-bold text-amber-300"
                      >
                        {[15, 16, 17, 18, 19, 20].map((hr) => <option key={hr} value={hr}>{hourLabel(hr)}</option>)}
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div>
                      <label className="text-[10px] text-slate-400 font-bold">Weekday Day ($)</label>
                      <input required type="number" step="0.5" min="0" value={form.dayPrice} onChange={(e) => setForm({ ...form, dayPrice: e.target.value })} className="mt-1 w-full rounded-xl bg-slate-950 border border-slate-700 px-2.5 py-1.5 font-black text-emerald-400" />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 font-bold">Weekday Night ($)</label>
                      <input required type="number" step="0.5" min="0" value={form.eveningPrice} onChange={(e) => setForm({ ...form, eveningPrice: e.target.value })} className="mt-1 w-full rounded-xl bg-slate-950 border border-slate-700 px-2.5 py-1.5 font-black text-amber-300" />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 font-bold">Weekend Day ($)</label>
                      <input required type="number" step="0.5" min="0" value={form.weekendDayPrice} onChange={(e) => setForm({ ...form, weekendDayPrice: e.target.value })} className="mt-1 w-full rounded-xl bg-slate-950 border border-slate-700 px-2.5 py-1.5 font-black text-sky-300" />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 font-bold">Weekend Night ($)</label>
                      <input required type="number" step="0.5" min="0" value={form.weekendEveningPrice} onChange={(e) => setForm({ ...form, weekendEveningPrice: e.target.value })} className="mt-1 w-full rounded-xl bg-slate-950 border border-slate-700 px-2.5 py-1.5 font-black text-indigo-300" />
                    </div>
                  </div>
                </div>
                <ImagePicker label="Stadium Cover Thumbnail" value={form.image} onChange={(v) => setForm({ ...form, image: v })} fallback="🏟️" />
                <ImagePicker label="360° VR Stadium Panorama (HD up to 2K)" value={form.panorama360} onChange={(v) => setForm({ ...form, panorama360: v })} fallback="🌐" panorama />
                <MiniPitch label={form.name || 'Stadium Preview'} kind={form.kind} image={form.image} panorama360={form.panorama360} defaultMode="360" />
              </div>
            )}

            {modal.type === 'booking' && (
              <div className="space-y-3.5 text-sm">
                {modal.item ? (
                  <div className="p-3.5 rounded-2xl bg-slate-900/90 border border-slate-800 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-black text-white">{form.pitchName}</div>
                      <div className="text-xs text-slate-400">Customer: <strong className="text-emerald-300">{form.userName}</strong></div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-xs font-mono font-black text-indigo-300">
                      Booking #{modal.item?.id}
                    </span>
                  </div>
                ) : (
                  <div>
                    <label className="text-[11px] text-slate-400 font-bold">Select Stadium / Pitch</label>
                    <select
                      value={form.pitchId || ''}
                      onChange={(e) => setForm({ ...form, pitchId: e.target.value })}
                      className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs font-bold"
                    >
                      {(data.pitches || []).map((p) => (
                        <option key={p.id} value={p.id}>{p.name} ({p.kind})</option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="text-[11px] text-slate-400 font-bold">Match Date</label>
                    <input required type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs font-bold" />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400 font-bold">Start Time</label>
                    <select value={form.startHour} onChange={(e) => setForm({ ...form, startHour: Number(e.target.value) })} className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs font-bold">
                      {Array.from({ length: 18 }, (_, i) => i + 6).map((hr) => (
                        <option key={hr} value={hr}>{hourLabel(hr)}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] text-emerald-300 font-bold">Duration (Hours)</label>
                    <input required type="number" min="1" max="8" value={form.hours} onChange={(e) => setForm({ ...form, hours: Number(e.target.value) })} className="mt-1 w-full rounded-xl bg-slate-900 border border-emerald-500/40 px-3 py-2 text-xs font-black text-emerald-300" />
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] text-slate-400 font-bold mr-1">Quick hours:</span>
                  {[1, 2, 3, 4].map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => setForm({ ...form, hours: h })}
                      className={`px-3 py-1 rounded-lg text-xs font-black transition ${
                        Number(form.hours) === h ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {h}h
                    </button>
                  ))}
                  <span className="ml-auto text-[11px] text-slate-400 font-semibold">
                    {hourLabel(Number(form.startHour))} – {hourLabel(Math.min(24, Number(form.startHour) + Number(form.hours || 1)))}
                  </span>
                </div>

                <div className="grid sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[11px] text-amber-300 font-bold">Custom Total Price ($ USD)</label>
                    <input
                      required
                      type="number"
                      step="0.01"
                      min="0"
                      value={form.price}
                      onChange={(e) => setForm({ ...form, price: e.target.value })}
                      className="mt-1 w-full rounded-xl bg-slate-900 border border-amber-400/40 px-3 py-2 text-base font-black text-emerald-400 tabular"
                    />
                    <div className="text-[11px] text-slate-400 mt-1">
                      ≈ {Math.round(Number(form.price || 0) * 4100).toLocaleString()} ៛ KHR
                    </div>
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400 font-bold">Booking Status</label>
                    <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2.5 text-xs font-bold">
                      {['pending', 'confirmed', 'completed', 'cancelled'].map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                </div>

                <textarea
                  rows={2}
                  value={form.note}
                  onChange={(e) => setForm({ ...form, note: e.target.value })}
                  placeholder="Admin note (e.g. VIP discount, tournament match…)"
                  className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2 text-xs"
                />
              </div>
            )}

            {modal.type === 'order' && (
              <div className="space-y-3 text-sm">
                <div className="grid sm:grid-cols-2 gap-2.5">
                  <input required value={form.contactName} onChange={(e) => setForm({ ...form, contactName: e.target.value })} placeholder="Customer name" className="rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2 font-bold" />
                  <input value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} placeholder="Phone (+855…)" className="rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2" />
                </div>
                {!modal.item && (
                  <div className="grid grid-cols-[1fr_90px] gap-2.5">
                    <input required value={form.itemName} onChange={(e) => setForm({ ...form, itemName: e.target.value })} placeholder="Item description (e.g. Water Pack + Ball)" className="rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2" />
                    <input required type="number" min="1" max="99" value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value })} placeholder="Qty" className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 font-bold text-center" />
                  </div>
                )}
                <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Fulfillment / Delivery (e.g. Stadium Pickup, Pitch 9v9)" className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2" />
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[11px] text-amber-300 font-bold">Total Price ($ USD)</label>
                    <input required type="number" step="0.01" min="0" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} className="mt-1 w-full rounded-xl bg-slate-900 border border-amber-400/40 px-3 py-2 font-black text-emerald-400" />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400 font-bold">Order Status</label>
                    <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 font-bold">
                      {['pending', 'paid', 'shipped', 'completed', 'cancelled'].map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                </div>
                <textarea rows={2} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Order note" className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2 text-xs" />
              </div>
            )}

            {modal.type === 'coupon' && (
              <div className="space-y-3 text-sm">
                <div className="px-3 py-2 rounded-xl bg-amber-400/15 border border-amber-400/40 font-mono font-black text-amber-300 text-center">
                  {form.code}
                </div>
                <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Discount title" className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2 font-bold" />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })} className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 font-bold">
                    <option value="PERCENT">Percent (%)</option>
                    <option value="FIXED">Fixed ($)</option>
                  </select>
                  <input required type="number" step="0.01" min="1" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} placeholder="Value" className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 font-black text-emerald-400" />
                  <input required type="number" min="1" max="4" value={form.minHours} onChange={(e) => setForm({ ...form, minHours: e.target.value })} placeholder="Min hrs" className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-2" />
                </div>
                <div className="grid grid-cols-2 gap-2 items-center">
                  <div>
                    <label className="text-[11px] text-slate-400 font-bold">Max Uses</label>
                    <input required type="number" min="1" value={form.maxUses} onChange={(e) => setForm({ ...form, maxUses: e.target.value })} className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2" />
                  </div>
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-200 pt-5">
                    <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
                    Active & redeemable
                  </label>
                </div>
              </div>
            )}

            {modal.type === 'dispute' && (
              <div className="space-y-3 text-sm">
                <div className="grid grid-cols-2 gap-2.5">
                  <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 font-bold">
                    {['Booking conflict', 'Payment issue', 'Refund issue', 'Stadium complaint', 'Missing product', 'Weather cancellation', 'Safety incident', 'Other'].map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 font-bold">
                    {['LOW', 'NORMAL', 'HIGH', 'URGENT'].map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
                <textarea required rows={3} value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} placeholder="Describe the issue or customer report…" className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2" />
                {modal.item && (
                  <>
                    <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 font-bold">
                      {['OPEN', 'TRIAGED', 'INVESTIGATING', 'WAITING_FOR_CUSTOMER', 'WAITING_FOR_VENUE', 'RESOLVED', 'CLOSED'].map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                    <textarea rows={2} value={form.resolution} onChange={(e) => setForm({ ...form, resolution: e.target.value })} placeholder="Resolution note (optional)" className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2" />
                  </>
                )}
              </div>
            )}

            {modal.type === 'ledger' && (
              <div className="space-y-3 text-sm">
                <p className="text-xs text-slate-400">Posts a balanced double-entry DEBIT + CREDIT pair so the ledger remains strictly balanced.</p>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[11px] text-indigo-300 font-bold">Debit Account</label>
                    <input required value={form.debitAccount} onChange={(e) => setForm({ ...form, debitAccount: e.target.value })} className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 font-mono text-xs" />
                  </div>
                  <div>
                    <label className="text-[11px] text-emerald-300 font-bold">Credit Account</label>
                    <input required value={form.creditAccount} onChange={(e) => setForm({ ...form, creditAccount: e.target.value })} className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 font-mono text-xs" />
                  </div>
                </div>
                <div>
                  <label className="text-[11px] text-amber-300 font-bold">Amount ($ USD)</label>
                  <input required type="number" step="0.01" min="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className="mt-1 w-full rounded-xl bg-slate-900 border border-amber-400/40 px-3 py-2 font-black text-emerald-400" />
                </div>
                <input required value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Reason / Reversing entry note (e.g. Weather refund adjustment)" className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2" />
              </div>
            )}

            {modal.type === 'user' && (
              <div className="space-y-3 text-sm">
                <div className="grid sm:grid-cols-2 gap-2.5">
                  <input
                    required={!modal.item}
                    disabled={Boolean(modal.item)}
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                    placeholder="Username (e.g. sokha_staff)"
                    className="rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2 font-bold disabled:opacity-50"
                  />
                  <input required value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} placeholder="Display Name" className="rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2 font-bold" />
                </div>
                <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="Email (optional)" className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2" />
                <input
                  required={!modal.item}
                  type="password"
                  minLength={8}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder={modal.item ? 'New Password (leave blank to keep current)' : 'Password (min 8 characters)'}
                  className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2"
                />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="text-[11px] text-slate-400 font-bold">Role</label>
                    <select disabled={modal.item?.id === me.id} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-2.5 py-2 font-bold">
                      {['user', 'staff', 'admin', 'owner', 'dev'].map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400 font-bold">Membership</label>
                    <select disabled={modal.item?.id === me.id} value={form.membershipTier} onChange={(e) => setForm({ ...form, membershipTier: e.target.value })} className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-2.5 py-2 font-bold">
                      <option value="none">Standard</option>
                      {(config.membershipTiers || []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400 font-bold">Status</label>
                    <select disabled={modal.item?.id === me.id} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="mt-1 w-full rounded-xl bg-slate-900 border border-slate-700 px-2.5 py-2 font-bold">
                      <option value="active">active</option>
                      <option value="blocked">blocked</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {modal.type === 'heroCover' && (
              <div className="space-y-4 text-sm">
                <p className="text-xs text-slate-300">
                  Upload &amp; crop a widescreen stadium photo (16:9 HD), paste an image URL, reset to the default stadium photo, or delete the cover image completely. Changes apply live on the Home Page and Admin Banner.
                </p>

                <ImagePicker
                  label="Hero Background Cover (16:9 HD)"
                  value={form.heroCover}
                  onChange={(v) => setForm({ ...form, heroCover: v })}
                  fallback="🏟️"
                  aspect="16:9"
                  panorama
                />

                {/* 1-Click Quick Cover Presets */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                    Quick Stadium Presets
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      ['Floodlight Stadium', '/assets/stadium-hero.jpg'],
                      ['360° Arena Wide', '/assets/stadium-360.jpg']
                    ].map(([lbl, src]) => (
                      <button
                        key={src}
                        type="button"
                        onClick={() => setForm({ ...form, heroCover: src })}
                        className={`group relative h-16 rounded-xl overflow-hidden border text-left transition ${
                          form.heroCover === src ? 'border-emerald-400 ring-2 ring-emerald-400/40' : 'border-slate-700 hover:border-emerald-400/60'
                        }`}
                      >
                        <img src={src} alt={lbl} className="absolute inset-0 w-full h-full object-cover opacity-70 group-hover:scale-105 transition" />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
                        <span className="relative z-10 px-2.5 py-1.5 block text-[11px] font-black text-white mt-6 truncate">{lbl}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Live Hero Cover Preview */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider">
                    <span className="text-emerald-300">Live Website Hero Preview</span>
                    <span className="text-slate-400">
                      {form.heroCover ? 'Custom Cover' : config?.heroCover === 'NONE' ? 'No Cover (Gradient Only)' : 'Default Stadium Photo'}
                    </span>
                  </div>
                  <div className="relative h-44 rounded-2xl overflow-hidden border border-emerald-500/35 bg-[#060b14] p-4 flex flex-col justify-end">
                    {(form.heroCover || (config?.heroCover !== 'NONE' && '/assets/stadium-hero.jpg')) && (
                      <img
                        src={form.heroCover || '/assets/stadium-hero.jpg'}
                        alt="Hero cover preview"
                        className="absolute inset-0 w-full h-full object-cover object-center opacity-85"
                      />
                    )}
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        background:
                          'radial-gradient(circle at 72% 20%, rgba(16,185,129,0.24), transparent 55%), linear-gradient(100deg, rgba(4,8,18,0.88) 0%, rgba(4,8,18,0.55) 55%, rgba(4,8,18,0.35) 100%)'
                      }}
                    />
                    <div className="relative z-10 space-y-1">
                      <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-400/35">
                        STADIUM 9V9
                      </span>
                      <div className="text-lg font-black text-white leading-tight">
                        Book Your Field. <span className="text-emerald-400">Play Your Game.</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Reset Default & Delete Cover Actions */}
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={async () => {
                      setSaving(true);
                      try {
                        await api('/api/v1/admin/site/cover?mode=reset', { method: 'DELETE' });
                        await refreshConfig();
                        setForm({ heroCover: '' });
                        addToast('Restored default stadium background cover!', 'success');
                        setModal(null);
                      } catch (err) {
                        addToast(err.message, 'error');
                      } finally {
                        setSaving(false);
                      }
                    }}
                    className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs font-extrabold flex items-center justify-center gap-1.5 transition"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-emerald-400" /> Reset Default
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await confirmDialog({
                        title: 'Delete Background Cover',
                        subtitle: 'Website Hero & Banner',
                        message: 'Remove the background cover photo? The hero will switch to a clean dark stadium gradient until you upload a new cover.',
                        confirmText: 'Delete Cover'
                      });
                      if (!ok) return;
                      setSaving(true);
                      try {
                        await api('/api/v1/admin/site/cover', { method: 'DELETE' });
                        await refreshConfig();
                        setForm({ heroCover: '' });
                        addToast('Background cover deleted!', 'success');
                        setModal(null);
                      } catch (err) {
                        addToast(err.message, 'error');
                      } finally {
                        setSaving(false);
                      }
                    }}
                    className="py-2.5 px-3 rounded-xl bg-red-600/20 hover:bg-red-600 border border-red-500/40 text-red-300 hover:text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete Cover
                  </button>
                </div>
              </div>
            )}

            {modal.type === 'pitch360' && (
              <div className="space-y-4 text-sm">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <p className="text-xs text-slate-300">
                    Upload a wide / 360° stadium photo (JPG, PNG, WebP up to 2048px HD) or paste an image URL. Drag the live WebGL preview below to test before saving!
                  </p>
                  {form.panorama360 && (
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, panorama360: '' })}
                      className="text-xs font-bold text-amber-300 hover:underline"
                    >
                      Reset to Default 360°
                    </button>
                  )}
                </div>
                <ImagePicker label={`360° Panorama · ${form.name}`} value={form.panorama360} onChange={(v) => setForm({ ...form, panorama360: v })} fallback="🌐" panorama />
                <div className="space-y-1.5">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">Live 360° VR Preview</div>
                  <Panorama360
                    src={isImageSrc(form.panorama360) ? form.panorama360 : '/assets/stadium-360.jpg'}
                    label={form.name}
                    heightClass="h-64"
                    isLarge={false}
                  />
                </div>
              </div>
            )}

            {modal.type === 'player' && (
              <div className="space-y-3.5 text-sm">
                <div className="grid sm:grid-cols-2 gap-3">
                  <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Player name (e.g. Kenan YILDIZ)" className="rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2 font-bold" />
                  <select
                    value={form.teamId || ''}
                    onChange={(e) => {
                      const tid = e.target.value;
                      const found = (data.teams || []).find((tm) => String(tm.id) === tid);
                      setForm({
                        ...form,
                        teamId: tid,
                        club: found ? found.name : form.club,
                        teamLogo: found ? found.logo : ''
                      });
                    }}
                    className="rounded-xl bg-slate-900 border border-emerald-500/40 px-3 py-2 font-bold text-emerald-300"
                  >
                    <option value="">Link to Team (Optional)…</option>
                    {(data.teams || []).map((tm) => (
                      <option key={tm.id} value={tm.id}>{tm.name} ({tm.city || 'Club'})</option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select value={form.position} onChange={(e) => setForm({ ...form, position: e.target.value })} className="rounded-xl bg-slate-900 border border-slate-700 px-2.5 py-2 font-bold">
                    {['LW', 'RW', 'ST', 'Forward', 'CM', 'CAM', 'CDM', 'Midfielder', 'CB', 'LB', 'RB', 'Defender', 'GK'].map((pos) => (
                      <option key={pos} value={pos}>{pos}</option>
                    ))}
                  </select>
                  <input type="number" min="0" max="99" value={form.number} onChange={(e) => setForm({ ...form, number: e.target.value })} placeholder="Jersey #" className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 font-black" />
                  <input value={form.nationality} onChange={(e) => setForm({ ...form, nationality: e.target.value })} placeholder="Nationality (e.g. Cambodia)" className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-2" />
                </div>
                <ImagePicker label="Player Portrait Photo" value={form.photo} onChange={(v) => setForm({ ...form, photo: v })} fallback="⚽" />
                <PlayerRatingControls form={form} setForm={setForm} />
                <div className="pt-2">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-300 text-center mb-2">Live 3D Holographic Card Preview</div>
                  <PlayerCard3D
                    compact
                    player={{
                      name: form.name || 'Player Name',
                      position: form.position || 'LW',
                      number: form.number || '10',
                      club: form.club || 'Sunny FC',
                      teamName: (data.teams || []).find((tm) => String(tm.id) === String(form.teamId))?.name || form.club || 'Sunny FC',
                      teamLogo: (data.teams || []).find((tm) => String(tm.id) === String(form.teamId))?.logo || form.teamLogo || '🛡️',
                      nationality: form.nationality || 'Cambodia',
                      photo: form.photo,
                      rating: form.rating,
                      badge: form.badge,
                      mvpCount: form.mvpCount,
                      goals: form.goals,
                      assists: form.assists,
                      matchesPlayed: form.matchesPlayed
                    }}
                  />
                </div>
              </div>
            )}

            {modal.type === 'team' && (
              <div className="space-y-3 text-sm">
                <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Team name" className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2" />
                <input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder="City" className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2" />
                <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Description" className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2" />
                <ImagePicker label="Team Logo" value={form.logo} onChange={(v) => setForm({ ...form, logo: v })} fallback="⚽" />
              </div>
            )}

            {modal.type === 'venue' && (
              <div className="space-y-3 text-sm">
                <div className="grid sm:grid-cols-2 gap-2.5">
                  <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Venue name (e.g. Sunny Arena Sen Sok)" className="rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2 font-bold" />
                  <input required value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder="City (e.g. Phnom Penh)" className="rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2" />
                </div>
                <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Full street address" className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2" />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+855…" className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-2" />
                  <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="rounded-xl bg-slate-900 border border-slate-700 px-2.5 py-2 font-bold">
                    {['DRAFT', 'PENDING_REVIEW', 'CHANGES_REQUESTED', 'APPROVED', 'ACTIVE', 'SUSPENDED', 'CLOSED'].map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <input type="number" step="0.05" min="1" max="5" value={form.rating} onChange={(e) => setForm({ ...form, rating: e.target.value })} placeholder="Rating" className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-2" />
                </div>
                <input value={form.facilities} onChange={(e) => setForm({ ...form, facilities: e.target.value })} placeholder="Facilities (comma separated: Floodlights, Parking, Showers…)" className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2" />
                <textarea rows={2} value={form.rules} onChange={(e) => setForm({ ...form, rules: e.target.value })} placeholder="Venue rules" className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2" />
                <textarea rows={2} value={form.cancellationPolicy} onChange={(e) => setForm({ ...form, cancellationPolicy: e.target.value })} placeholder="Cancellation policy" className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2" />
                <input value={form.emergencyContact} onChange={(e) => setForm({ ...form, emergencyContact: e.target.value })} placeholder="Emergency contact & nearest clinic" className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2" />
              </div>
            )}

            <button disabled={saving} type="submit" className="w-full py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-emerald-500 text-white font-extrabold shadow-lg">
              {saving ? 'Saving…' : 'Save Changes'}
            </button>
          </form>
        </div>
      )}
      {hoursPitch && (
        <PitchHoursManagerModal
          pitch={hoursPitch}
          onClose={() => setHoursPitch(null)}
          onSaved={() => load()}
        />
      )}
      <LiveMatchModal
        open={liveMatchModalOpen}
        liveMatch={data?.liveMatch}
        teams={data?.teams || []}
        pitches={data?.pitches || []}
        onClose={() => setLiveMatchModalOpen(false)}
        onSaved={(nextLm) => setData((prev) => ({ ...prev, liveMatch: nextLm }))}
      />
    </AdminShell>
  );
}
