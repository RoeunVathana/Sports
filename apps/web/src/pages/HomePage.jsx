import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, ArrowRight, Plus, Box, Layers, Compass, Calendar, Flame, Trophy, ShoppingBag } from 'lucide-react';
import { api, money, hourLabel, isoDate, fmtDate } from '../lib/api.js';
import { useApp } from '../context/AppContext.jsx';
import { MiniPitch } from '../components/MiniPitch.jsx';
import { FriendlyResultsSection } from '../components/FriendlyResultsSection.jsx';
import { ProductCard } from '../components/ProductCard.jsx';
import { MediaThumb } from '../components/ImagePicker.jsx';

export function HomePage() {
  const { me, setCart, addToast, t, heroCoverUrl } = useApp();
  const navigate = useNavigate();
  const [products, setProducts] = useState([]);
  const [pitches, setPitches] = useState([]);
  const [activePitchIdx, setActivePitchIdx] = useState(0);
  const [slots, setSlots] = useState([]);
  const [liveMatch, setLiveMatch] = useState(null);
  const [query, setQuery] = useState('');
  const [quickOpen, setQuickOpen] = useState(false);
  const today = isoDate();

  useEffect(() => {
    (async () => {
      const [pRes, pitchRes, lmRes] = await Promise.all([
        api('/api/products').catch(() => ({ products: [] })),
        api('/api/pitches').catch(() => ({ pitches: [] })),
        api('/api/v1/live-match').catch(() => ({ liveMatch: null }))
      ]);
      setProducts((pRes.products || []).slice(0, 4));
      const pitchList = pitchRes.pitches || [];
      setPitches(pitchList);
      setLiveMatch(lmRes.liveMatch || null);

      if (pitchList[0]) {
        const sRes = await api(`/api/pitches/${pitchList[0].id}/slots?date=${today}`).catch(() => ({ slots: [] }));
        setSlots((sRes.slots || []).filter((s) => s.available).slice(0, 4));
      }
    })();
  }, []);

  const liveSlots = slots.length ? slots : [
    { hour: 17, priceCents: 1500 }, { hour: 18, priceCents: 1500 },
    { hour: 19, priceCents: 1500 }, { hour: 20, priceCents: 1500 }
  ];

  const onSearch = (e) => {
    e.preventDefault();
    if (query.trim()) navigate(`/shop?q=${encodeURIComponent(query.trim())}`);
    else navigate('/stadium');
  };

  const quickAddProduct = async (p) => {
    if (!me) {
      addToast('Sign in to add gear to your match bag.', 'info');
      navigate('/login');
      return;
    }
    try {
      const updated = await api('/api/cart', { method: 'POST', body: { productId: p.id, qty: 1 } });
      setCart(updated);
      addToast(`Added ${p.name} to store cart`, 'success');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  return (
    <div className="space-y-12">
      {/* Cinematic Stadium 9v9 Hero */}
      <section className="relative overflow-hidden rounded-3xl border border-emerald-500/35 bg-[#060b14] min-h-[440px] lg:min-h-[560px] grid lg:grid-cols-12 gap-5 lg:gap-8 items-center p-4 sm:p-7 lg:p-11 shadow-2xl">
        {heroCoverUrl && (
          <img
            src={heroCoverUrl}
            alt="Sunny Stadium 9v9 night floodlights"
            className="absolute inset-0 w-full h-full object-cover object-center opacity-85 pointer-events-none"
          />
        )}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 72% 20%, rgba(16,185,129,0.22), transparent 52%), linear-gradient(100deg, rgba(4,8,18,0.88) 0%, rgba(4,8,18,0.62) 45%, rgba(4,8,18,0.28) 78%, rgba(4,8,18,0.58) 100%)'
          }}
        />

        <div className="relative z-10 lg:col-span-7 space-y-5">
          <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-extrabold uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            {t('Stadium 9v9 · Your Game. Your Field. Your Experience.')}
          </span>
          <h1 className="text-3xl sm:text-5xl xl:text-6xl font-black tracking-tight leading-[1.12]">
            {t('Book Your Field.')}<br />
            <span className="bg-gradient-to-r from-emerald-300 via-emerald-400 to-teal-200 bg-clip-text text-transparent">
              {t('Play Your Game.')}
            </span>
          </h1>
          <p className="text-slate-200 text-base sm:text-lg max-w-xl leading-relaxed">
            {t('FIFA-grade 9v9 artificial turf under pro stadium floodlights. Lock in your slot, track your match schedule, and bundle matchday gear in seconds.')}
          </p>

          {/* Compact Search Bar + Quick "+" Action Button */}
          <div className="relative flex items-center gap-2.5 max-w-md w-full">
            <form
              onSubmit={onSearch}
              className="flex-1 flex items-center gap-1.5 p-1.5 rounded-full bg-[#0b1322]/90 backdrop-blur-xl border border-emerald-500/35 shadow-xl focus-within:border-emerald-400 transition"
            >
              <div className="flex items-center gap-2 pl-3 pr-1 flex-1 min-w-0">
                <Search className="w-4 h-4 text-emerald-400 shrink-0" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('Search…')}
                  className="w-full min-w-0 bg-transparent py-1.5 text-sm outline-none text-white placeholder:text-slate-400"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs sm:text-sm shrink-0 transition"
              >
                {t('Search')}
              </button>
            </form>

            {/* Quick "+" Button */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setQuickOpen((v) => !v)}
                aria-label="Quick actions"
                title="Quick actions"
                className={`w-11 h-11 rounded-full grid place-items-center border shadow-xl transition ${
                  quickOpen
                    ? 'bg-emerald-500 text-slate-950 border-emerald-300 rotate-45'
                    : 'bg-gradient-to-br from-emerald-500 to-teal-400 hover:brightness-110 text-slate-950 border-emerald-300/60'
                }`}
              >
                <Plus className="w-5 h-5 stroke-[2.8]" />
              </button>

              {quickOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setQuickOpen(false)} />
                  <div className="absolute right-0 sm:left-0 sm:right-auto top-full mt-2.5 w-56 rounded-2xl bg-[#0b1325]/95 backdrop-blur-xl border border-emerald-500/35 shadow-2xl p-2 space-y-1 z-40 animate-modal-pop">
                    <div className="px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-emerald-300">
                      {t('Quick Actions')}
                    </div>
                    <Link
                      to="/stadium"
                      onClick={() => setQuickOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-emerald-500/15 text-sm font-bold text-slate-100 hover:text-emerald-300 transition"
                    >
                      <Calendar className="w-4 h-4 text-emerald-400" /> {t('Book Now')}
                    </Link>
                    <Link
                      to="/community"
                      onClick={() => setQuickOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-emerald-500/15 text-sm font-bold text-slate-100 hover:text-emerald-300 transition"
                    >
                      <Flame className="w-4 h-4 text-amber-400" /> {t('Find Match / Post')}
                    </Link>
                    <Link
                      to="/tournament"
                      onClick={() => setQuickOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-emerald-500/15 text-sm font-bold text-slate-100 hover:text-emerald-300 transition"
                    >
                      <Trophy className="w-4 h-4 text-sky-400" /> {t('Tournaments')}
                    </Link>
                    <Link
                      to="/shop"
                      onClick={() => setQuickOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-emerald-500/15 text-sm font-bold text-slate-100 hover:text-emerald-300 transition"
                    >
                      <ShoppingBag className="w-4 h-4 text-orange-400" /> {t('Sports Shop')}
                    </Link>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-1">
            <Link to="/stadium" className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-gradient-to-r from-emerald-400 via-emerald-500 to-teal-500 text-slate-950 font-extrabold text-base shadow-glow hover:brightness-110 hover:-translate-y-0.5 transition">
              {t('Book Now')} <ArrowRight className="w-4 h-4" />
            </Link>
            <Link to="/schedule" className="px-6 py-3 rounded-full bg-white/[0.06] hover:bg-white/[0.12] backdrop-blur-md border border-white/15 font-bold text-base hover:-translate-y-0.5 transition">
              {t('Schedule')}
            </Link>
            <Link to="/shop" className="px-6 py-3 rounded-full bg-gradient-to-r from-[#ff6b2c] to-orange-500 text-white font-extrabold text-base shadow-lg shadow-orange-600/25 hover:brightness-110 hover:-translate-y-0.5 transition">
              {t('Sports Shop')}
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-bold text-slate-200">
            <span className="px-3 py-1 rounded-full bg-black/45 backdrop-blur-md border border-white/10">⚡ FIFA 9v9 Turf</span>
            <span className="px-3 py-1 rounded-full bg-black/45 backdrop-blur-md border border-white/10">📱 Bakong KHQR</span>
            <span className="px-3 py-1 rounded-full bg-black/45 backdrop-blur-md border border-white/10">🧭 360° Arena Tour</span>
            <span className="px-3 py-1 rounded-full bg-black/45 backdrop-blur-md border border-white/10">🎟️ Instant QR Pass</span>
          </div>
        </div>

        {/* Live Availability Preview */}
        <aside className="relative z-10 lg:col-span-5 p-5 rounded-3xl bg-gradient-to-b from-[#0d172c]/92 to-[#070d1b]/95 backdrop-blur-2xl border border-emerald-400/25 shadow-2xl space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-black bg-emerald-500/15 text-emerald-300 border border-emerald-400/35">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" /> {t('LIVE AVAILABILITY')}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-white/[0.05] border border-white/10 text-xs font-bold text-slate-300">{fmtDate(`${today}T00:00:00`)}</span>
          </div>
          <div>
            <h3 className="font-black text-xl text-white">{pitches[0]?.name || 'Sunny Stadium 9v9'}</h3>
            <p className="text-xs sm:text-sm text-slate-400">{t('Open floodlight slots ready today:')}</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {liveSlots.map((s) => (
              <Link
                key={s.hour}
                to="/stadium"
                className="group flex items-center justify-between px-3.5 py-2.5 rounded-2xl bg-white/[0.04] hover:bg-emerald-500/15 border border-white/10 hover:border-emerald-400/60 transition-all hover:-translate-y-0.5"
              >
                <span className="font-bold text-xs sm:text-sm text-slate-100 group-hover:text-white whitespace-nowrap flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                  {(s.slotHours || 1) > 1 ? `${hourLabel(s.hour)} – ${hourLabel(s.hour + s.slotHours)}` : hourLabel(s.hour)}
                </span>
                <span className="font-black text-xs text-emerald-400 tabular">{money(s.priceCents)}</span>
              </Link>
            ))}
          </div>
          <MiniPitch label={pitches[0]?.name || 'Sunny Stadium 9v9'} kind={pitches[0]?.kind || '9v9'} image={pitches[0]?.image || ''} panorama360={pitches[0]?.panorama360 || ''} />
        </aside>
      </section>

      {/* Live Playing Now Broadcast Strip (Any Team vs Any Team) */}
      {liveMatch && (
        <section className="glass-panel rounded-3xl p-4 sm:p-6 flex flex-col md:flex-row items-center justify-between gap-4 border-emerald-500/25">
          <div className="flex items-center gap-2.5 shrink-0">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-red-600/90 text-white shadow">
              <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
              {liveMatch.status === 'LIVE' ? t('Playing Now') : liveMatch.status === 'UPCOMING' ? t('Next Match') : 'FT'}
            </span>
            <span className="text-xs font-bold text-slate-300 hidden sm:inline">{liveMatch.pitchName}</span>
          </div>

          <div className="flex items-center justify-center gap-3 sm:gap-5 flex-wrap">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#070f1e] border border-emerald-400/40 p-1 grid place-items-center overflow-hidden shrink-0">
                <MediaThumb value={liveMatch.homeTeamLogo} fallback="⚽" className="w-full h-full object-cover rounded-lg" />
              </div>
              <span className="font-black text-sm sm:text-base text-white">{liveMatch.homeTeamName}</span>
            </div>

            <div className="px-4 py-1.5 rounded-2xl bg-[#060c18] border border-white/10 flex items-center gap-3 shadow-inner">
              <span className="text-xl sm:text-2xl font-black text-emerald-400 tabular">{liveMatch.homeScore}</span>
              <span className="text-[11px] font-extrabold text-slate-400 uppercase">{liveMatch.timeLabel}</span>
              <span className="text-xl sm:text-2xl font-black text-indigo-400 tabular">{liveMatch.awayScore}</span>
            </div>

            <div className="flex items-center gap-2.5">
              <span className="font-black text-sm sm:text-base text-white">{liveMatch.awayTeamName}</span>
              <div className="w-10 h-10 rounded-xl bg-[#070f1e] border border-indigo-400/40 p-1 grid place-items-center overflow-hidden shrink-0">
                <MediaThumb value={liveMatch.awayTeamLogo} fallback="🛡️" className="w-full h-full object-cover rounded-lg" />
              </div>
            </div>
          </div>

          <Link
            to="/stadium"
            className="px-4 py-2 rounded-full bg-emerald-500/15 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 border border-emerald-400/35 text-xs font-extrabold whitespace-nowrap transition shrink-0"
          >
            {t('Book Pitch →')}
          </Link>
        </section>
      )}

      {/* Full-Width Interactive 2D · 3D · 360° Stadium Tour Showcase */}
      <section className="rounded-3xl border border-emerald-500/30 bg-gradient-to-br from-[#0b1528] via-[#091220] to-[#061813] p-5 sm:p-7 shadow-2xl space-y-5">
        <div className="flex items-end justify-between flex-wrap gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
              <Compass className="w-3.5 h-3.5" /> {t('Interactive Stadium Explorer')}
            </span>
            <h2 className="text-2xl sm:text-4xl font-black tracking-tight">
              {t('Explore Stadium in')} <span className="text-emerald-400">2D · 3D · 360°</span>
            </h2>
            <p className="text-sm sm:text-base text-slate-300 max-w-2xl">
              {t('Inspect 9v9 and 11v11 pitch layouts in 2D tactical view, rotate our floodlit 3D arena, or drag through a live 360° virtual stadium tour.')}
            </p>
          </div>
          <Link
            to="/stadium"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm shadow-glow transition"
          >
            {t('Book This Field')} <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {/* Pitch Switcher Pills */}
        {pitches.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap">
            {pitches.map((p, idx) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setActivePitchIdx(idx)}
                className={`px-4 py-2 rounded-full text-sm font-extrabold border transition ${
                  activePitchIdx === idx
                    ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow'
                    : 'bg-white/5 text-slate-300 border-slate-700 hover:border-emerald-500/50'
                }`}
              >
                {p.name} · {(p.kind || '9v9').toUpperCase()}
              </button>
            ))}
          </div>
        )}

        {/* Main Showcase Stage */}
        <MiniPitch
          size="showcase"
          allowFormatSwitch
          defaultMode="3d"
          label={pitches[activePitchIdx]?.name || 'Sunny Stadium 9v9'}
          kind={pitches[activePitchIdx]?.kind || '9v9'}
          image={pitches[activePitchIdx]?.image || ''}
          panorama360={pitches[activePitchIdx]?.panorama360 || ''}
        />

        {/* Quick Mode Highlight Cards */}
        <div className="grid sm:grid-cols-3 gap-3">
          {[
            { icon: Layers, title: '2D Tactical Pitch', desc: 'Top-down FIFA field dimensions, 9v9 & 11v11 player roles, and formation map.' },
            { icon: Box, title: '3D Floodlight Arena', desc: 'Drag to orbit & tilt camera, switch Broadcast / Corner / Aerial angles, zoom in.' },
            { icon: Compass, title: '360° Virtual Tour', desc: 'Drag 360° around the stadium and tap glowing pins for turf, lights & lockers.' }
          ].map(({ icon: Icon, title, desc }) => (
            <div key={title} className="p-4 rounded-2xl bg-[#070f1d]/80 border border-slate-800/90 flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 grid place-items-center text-emerald-300 shrink-0">
                <Icon className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-extrabold text-sm text-white">{t(title)}</h3>
                <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">{desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Friendly Match Results Scoreboard */}
      <FriendlyResultsSection limit={6} />

      {/* Sports Shop Preview */}
      {products.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-end justify-between">
            <div>
              <h2 className="text-2xl sm:text-3xl font-black">{t('Sports Shop Preview')}</h2>
              <p className="text-base text-slate-400">{t('Official kits, match balls, hydration and 9v9 gear.')}</p>
            </div>
            <Link to="/shop" className="text-sm font-bold text-emerald-400 hover:underline">{t('Explore shop →')}</Link>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {products.map((p) => (
              <ProductCard key={p.id} product={p} onAdd={quickAddProduct} t={t} linkToShop />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
