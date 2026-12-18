import React, { useState } from 'react';
import { Pencil, Trash2, Shield, Star, Crown, Trophy } from 'lucide-react';
import { isImageSrc } from './ImagePicker.jsx';

export const PLAYER_BADGES = [
  { key: '', label: 'None', icon: '', style: '' },
  {
    key: 'MVP',
    label: 'MVP',
    icon: '👑',
    style: 'from-amber-400 via-yellow-300 to-amber-500 text-slate-950 border-yellow-200 shadow-[0_0_16px_rgba(251,191,36,0.65)]'
  },
  {
    key: 'CAPTAIN',
    label: 'Captain',
    icon: '©',
    style: 'from-indigo-500 via-blue-500 to-cyan-400 text-white border-cyan-200/80 shadow-[0_0_14px_rgba(56,189,248,0.5)]'
  },
  {
    key: 'TOP SCORER',
    label: 'Top Scorer',
    icon: '⚽',
    style: 'from-emerald-400 via-teal-300 to-emerald-500 text-slate-950 border-emerald-200 shadow-[0_0_14px_rgba(52,211,153,0.55)]'
  },
  {
    key: 'PLAYMAKER',
    label: 'Playmaker',
    icon: '🎯',
    style: 'from-fuchsia-500 via-purple-500 to-indigo-500 text-white border-fuchsia-200/80 shadow-[0_0_14px_rgba(217,70,239,0.5)]'
  },
  {
    key: 'GOLDEN GLOVE',
    label: 'Golden Glove',
    icon: '🧤',
    style: 'from-amber-500 via-orange-400 to-yellow-400 text-slate-950 border-amber-200 shadow-[0_0_14px_rgba(245,158,11,0.55)]'
  },
  {
    key: 'RISING STAR',
    label: 'Rising Star',
    icon: '⚡',
    style: 'from-sky-400 via-cyan-300 to-emerald-400 text-slate-950 border-sky-100 shadow-[0_0_14px_rgba(56,189,248,0.55)]'
  },
  {
    key: 'LEGEND',
    label: 'Legend',
    icon: '🏆',
    style: 'from-yellow-300 via-amber-200 to-yellow-500 text-slate-950 border-white shadow-[0_0_18px_rgba(253,224,71,0.75)]'
  }
];

function resolveBadgeMeta(badge) {
  const clean = String(badge || '').trim();
  if (!clean) return null;
  const upper = clean.toUpperCase();
  const preset = PLAYER_BADGES.find((b) => b.key && b.key === upper);
  if (preset) return preset;
  return {
    key: clean,
    label: clean,
    icon: '★',
    style: 'from-emerald-400 via-cyan-400 to-indigo-400 text-slate-950 border-white/80 shadow-[0_0_12px_rgba(52,211,153,0.5)]'
  };
}

function ratingTier(ovr, badgeKey) {
  const upper = String(badgeKey || '').toUpperCase();
  const isGold = upper === 'MVP' || upper === 'LEGEND' || ovr >= 90;
  if (isGold) {
    return {
      name: 'GOLD',
      stars: ovr >= 92 ? 5 : 4,
      foil: 'linear-gradient(135deg, #fef08a 0%, #f59e0b 20%, #fffbeb 38%, #fbbf24 55%, #34d399 72%, #f59e0b 88%, #fef9c3 100%)',
      glowActive: '0 28px 55px rgba(0,0,0,0.78), 0 0 42px rgba(251,191,36,0.52)',
      glowIdle: '0 18px 40px rgba(0,0,0,0.68), 0 0 24px rgba(251,191,36,0.28)',
      ovrBg: 'from-amber-400 via-yellow-300 to-amber-500 text-slate-950 border-yellow-100',
      starColor: 'text-amber-300 fill-amber-300'
    };
  }
  if (ovr >= 80) {
    return {
      name: 'PRO',
      stars: 4,
      foil: 'linear-gradient(135deg, #f8fafc 0%, #94a3b8 18%, #e2e8f0 36%, #34d399 52%, #e2e8f0 68%, #6366f1 84%, #ffffff 100%)',
      glowActive: '0 28px 55px rgba(0,0,0,0.75), 0 0 38px rgba(52,211,153,0.42)',
      glowIdle: '0 18px 40px rgba(0,0,0,0.65), 0 0 22px rgba(99,102,241,0.22)',
      ovrBg: 'from-emerald-400 via-teal-300 to-cyan-400 text-slate-950 border-emerald-100',
      starColor: 'text-emerald-300 fill-emerald-300'
    };
  }
  return {
    name: 'CLUB',
    stars: ovr >= 70 ? 3 : 2,
    foil: 'linear-gradient(135deg, #e2e8f0 0%, #64748b 25%, #f1f5f9 50%, #38bdf8 75%, #cbd5e1 100%)',
    glowActive: '0 26px 50px rgba(0,0,0,0.72), 0 0 32px rgba(56,189,248,0.38)',
    glowIdle: '0 16px 36px rgba(0,0,0,0.62), 0 0 16px rgba(148,163,184,0.18)',
    ovrBg: 'from-slate-200 via-white to-slate-300 text-slate-950 border-white',
    starColor: 'text-sky-300 fill-sky-300'
  };
}

function posCode(position) {
  const s = String(position || 'FW').toUpperCase();
  if (s.includes('GOAL') || s === 'GK') return 'GK';
  if (s.includes('LEFT WING') || s === 'LW') return 'LW';
  if (s.includes('RIGHT WING') || s === 'RW') return 'RW';
  if (s.includes('STRIK') || s === 'ST') return 'ST';
  if (s.includes('FORW') || s === 'FW') return 'FW';
  if (s.includes('MID') || s === 'CM' || s === 'CAM' || s === 'CDM') return 'CM';
  if (s.includes('DEF') || s === 'CB' || s === 'LB' || s === 'RB') return 'DF';
  return s.slice(0, 3);
}

function nationFlag(nat) {
  const s = String(nat || '').toLowerCase();
  if (s.includes('cambodia') || s.includes('khmer') || s === 'kh') return '🇰🇭';
  if (s.includes('turkey') || s === 'tr') return '🇹🇷';
  if (s.includes('brazil')) return '🇧🇷';
  if (s.includes('argentina')) return '🇦🇷';
  if (s.includes('france')) return '🇫🇷';
  if (s.includes('spain')) return '🇪🇸';
  if (s.includes('england') || s.includes('uk')) return '🏴󠁧󠁢󠁥󠁮󠁧󠁿';
  if (s.includes('japan')) return '🇯🇵';
  if (s.includes('thailand')) return '🇹🇭';
  if (s.includes('vietnam')) return '🇻🇳';
  if (s.includes('lao')) return '🇱🇦';
  return '🇰🇭';
}

export function PlayerRatingControls({ form, setForm }) {
  const ratingVal = Math.max(1, Math.min(99, Number(form.rating ?? 80) || 80));
  const tierLabel = ratingVal >= 90 ? 'LEGEND · GOLD' : ratingVal >= 80 ? 'PRO · HOLO' : ratingVal >= 70 ? 'CLUB · SILVER' : 'RISING';
  const tierColor = ratingVal >= 90 ? 'text-amber-300 bg-amber-400/15 border-amber-400/40' : ratingVal >= 80 ? 'text-emerald-300 bg-emerald-500/15 border-emerald-400/40' : 'text-sky-300 bg-sky-500/15 border-sky-400/40';
  const isPresetBadge = PLAYER_BADGES.some((b) => b.key === String(form.badge || '').toUpperCase());

  return (
    <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-700/80 space-y-3">
      {/* OVR Rating Slider + Input */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label className="text-xs font-black text-amber-300 flex items-center gap-1.5">
            <Star className="w-3.5 h-3.5 fill-amber-300" /> Player Rating (OVR)
          </label>
          <div className="flex items-center gap-2">
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${tierColor}`}>
              {tierLabel}
            </span>
            <input
              type="number"
              min="1"
              max="99"
              value={form.rating ?? 80}
              onChange={(e) => setForm({ ...form, rating: e.target.value })}
              className="w-16 rounded-lg bg-slate-950 border border-amber-400/40 px-2 py-1 text-center font-black text-amber-300 text-sm tabular"
            />
          </div>
        </div>
        <input
          type="range"
          min="50"
          max="99"
          value={ratingVal}
          onChange={(e) => setForm({ ...form, rating: Number(e.target.value) })}
          className="w-full accent-amber-400 cursor-pointer"
        />
      </div>

      {/* Special Award Badge Pills (MVP, Captain, Top Scorer, etc.) */}
      <div className="space-y-1.5">
        <label className="text-xs font-black text-slate-200 flex items-center gap-1.5">
          <Crown className="w-3.5 h-3.5 text-amber-300" /> Award / Honor Badge
        </label>
        <div className="flex flex-wrap gap-1.5">
          {PLAYER_BADGES.map((b) => {
            const active = String(form.badge || '').toUpperCase() === b.key;
            return (
              <button
                key={b.key || 'NONE'}
                type="button"
                onClick={() => setForm({ ...form, badge: b.key })}
                className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold transition border ${
                  active
                    ? 'bg-amber-400 text-slate-950 border-amber-200 shadow'
                    : 'bg-slate-950 text-slate-300 border-slate-700 hover:border-amber-400/50 hover:text-white'
                }`}
              >
                {b.icon ? `${b.icon} ` : ''}{b.label}
              </button>
            );
          })}
        </div>
        <input
          maxLength={28}
          value={isPresetBadge ? '' : (form.badge || '')}
          onChange={(e) => setForm({ ...form, badge: e.target.value })}
          placeholder="Or type custom badge (e.g. MAN OF MATCH, STAR 9v9)…"
          className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs text-white"
        />
      </div>

      {/* Match Stats: Goals, Assists, Matches, MVP Awards */}
      <div className="grid grid-cols-4 gap-2 pt-1">
        <div>
          <label className="text-[10px] font-extrabold uppercase text-slate-400 block mb-1">Goals</label>
          <input
            type="number"
            min="0"
            max="9999"
            value={form.goals ?? 0}
            onChange={(e) => setForm({ ...form, goals: e.target.value })}
            className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 text-xs font-black text-center text-emerald-300 tabular"
          />
        </div>
        <div>
          <label className="text-[10px] font-extrabold uppercase text-slate-400 block mb-1">Assists</label>
          <input
            type="number"
            min="0"
            max="9999"
            value={form.assists ?? 0}
            onChange={(e) => setForm({ ...form, assists: e.target.value })}
            className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 text-xs font-black text-center text-sky-300 tabular"
          />
        </div>
        <div>
          <label className="text-[10px] font-extrabold uppercase text-slate-400 block mb-1">Matches</label>
          <input
            type="number"
            min="0"
            max="9999"
            value={form.matchesPlayed ?? 0}
            onChange={(e) => setForm({ ...form, matchesPlayed: e.target.value })}
            className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 text-xs font-black text-center text-white tabular"
          />
        </div>
        <div>
          <label className="text-[10px] font-extrabold uppercase text-amber-300 block mb-1">MVP ×</label>
          <input
            type="number"
            min="0"
            max="999"
            value={form.mvpCount ?? 0}
            onChange={(e) => setForm({ ...form, mvpCount: e.target.value })}
            className="w-full rounded-lg bg-slate-950 border border-amber-400/40 px-2 py-1.5 text-xs font-black text-center text-amber-300 tabular"
          />
        </div>
      </div>
    </div>
  );
}

export function PlayerCard3D({ player, onEdit, onDelete, compact = false }) {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 25, active: false });

  const handleMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - py) * 18,
      ry: (px - 0.5) * 22,
      gx: Math.round(px * 100),
      gy: Math.round(py * 100),
      active: true
    });
  };

  const resetTilt = () => setTilt({ rx: 0, ry: 0, gx: 50, gy: 25, active: false });

  const photoIsImg = isImageSrc(player.photo);
  const teamLogoIsImg = isImageSrc(player.teamLogo);
  const shirtNo = player.number !== null && player.number !== undefined && player.number !== '' ? player.number : '9';
  const pos = posCode(player.position);
  const teamDisplay = player.teamName || player.club || 'Sunny FC';

  const ovr = Math.max(1, Math.min(99, Number(player.rating ?? 80) || 80));
  const badgeMeta = resolveBadgeMeta(player.badge);
  const tier = ratingTier(ovr, player.badge);
  const goals = Number(player.goals ?? 0) || 0;
  const assists = Number(player.assists ?? 0) || 0;
  const matchesPlayed = Number(player.matchesPlayed ?? 0) || 0;
  const mvpCount = Number(player.mvpCount ?? 0) || 0;

  return (
    <div
      className={`group relative mx-auto w-full ${compact ? 'max-w-[265px]' : 'max-w-[305px]'}`}
      style={{ perspective: '1050px' }}
      onPointerMove={handleMove}
      onPointerLeave={resetTilt}
    >
      {/* 3D Tilting Collectible Chrome-Holo Card */}
      <div
        className="relative rounded-[28px] p-[5px] transition-transform duration-150 ease-out will-change-transform select-none"
        style={{
          transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) scale(${tilt.active ? 1.03 : 1})`,
          transformStyle: 'preserve-3d',
          background: tier.foil,
          boxShadow: tilt.active ? tier.glowActive : tier.glowIdle
        }}
      >
        {/* Inner Card Canvas */}
        <div className="relative rounded-[23px] overflow-hidden bg-gradient-to-b from-[#1a2235] via-[#0c1322] to-[#050912] aspect-[3/4.35] flex flex-col">
          {/* Background Echo Portrait + Stadium Glow */}
          {photoIsImg && (
            <img
              src={player.photo}
              alt=""
              className="absolute inset-0 w-full h-full object-cover object-top scale-110 opacity-35 blur-[1.5px] pointer-events-none"
            />
          )}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                tier.name === 'GOLD'
                  ? 'radial-gradient(circle at 50% 22%, rgba(253,224,71,0.28), transparent 54%), radial-gradient(circle at 80% 72%, rgba(245,158,11,0.26), transparent 55%), linear-gradient(180deg, rgba(16,12,4,0.35) 0%, rgba(12,14,26,0.14) 45%, rgba(4,8,16,0.92) 84%, #040812 100%)'
                  : 'radial-gradient(circle at 50% 28%, rgba(255,255,255,0.22), transparent 52%), radial-gradient(circle at 80% 72%, rgba(16,185,129,0.28), transparent 55%), linear-gradient(180deg, rgba(8,14,26,0.35) 0%, rgba(8,14,26,0.12) 45%, rgba(4,8,16,0.92) 84%, #040812 100%)'
            }}
          />

          {/* Big Watermark Jersey Number in Back Layer */}
          <div
            className="absolute right-4 top-10 font-black text-[96px] leading-none text-white/10 tracking-tighter pointer-events-none select-none"
            style={{ transform: 'translateZ(6px)' }}
          >
            {shirtNo}
          </div>

          {/* Top Bar: Left OVR Rating Shield · Center Nation · Right MVP / Award Badge */}
          <div
            className="relative z-20 px-2.5 pt-2.5 flex items-start justify-between gap-1"
            style={{ transform: 'translateZ(26px)' }}
          >
            {/* OVR Rating Crest */}
            <div className="flex flex-col items-center">
              <div
                className={`px-2 py-1 rounded-xl bg-gradient-to-b ${tier.ovrBg} border shadow-lg text-center min-w-[44px]`}
              >
                <div className="font-black text-xl leading-none tracking-tighter tabular">{ovr}</div>
                <div className="text-[8px] font-black uppercase tracking-widest opacity-80 leading-none mt-0.5">OVR</div>
              </div>
              <div className="flex items-center gap-[1px] mt-1">
                {Array.from({ length: 5 }, (_, i) => (
                  <Star
                    key={i}
                    className={`w-2.5 h-2.5 ${i < tier.stars ? tier.starColor : 'text-white/20'}`}
                  />
                ))}
              </div>
            </div>

            {/* Center Nation Emblem */}
            <div
              className="px-3 py-1 bg-gradient-to-r from-red-700 via-red-600 to-rose-700 border border-white/60 shadow-lg flex items-center gap-1 text-[10px] font-black text-white shrink-0"
              style={{ clipPath: 'polygon(12% 0%, 88% 0%, 100% 50%, 88% 100%, 12% 100%, 0% 50%)' }}
            >
              <span className="text-xs leading-none">{nationFlag(player.nationality)}</span>
              <span className="uppercase tracking-wider">{player.nationality ? player.nationality.slice(0, 3) : 'KHM'}</span>
            </div>

            {/* Right Special Award Badge (MVP, Captain, Top Scorer, etc.) */}
            <div className="flex flex-col items-end min-w-[44px]">
              {badgeMeta ? (
                <div
                  className={`px-2 py-1 rounded-xl bg-gradient-to-r ${badgeMeta.style} border text-[9px] font-black uppercase tracking-wider flex items-center gap-1 max-w-[96px]`}
                  title={badgeMeta.label}
                >
                  <span className="text-[11px] leading-none shrink-0">{badgeMeta.icon}</span>
                  <span className="truncate">{badgeMeta.label}</span>
                </div>
              ) : mvpCount > 0 ? (
                <div className="px-2 py-1 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950 border border-yellow-100 text-[9px] font-black uppercase tracking-wider flex items-center gap-1 shadow">
                  <Trophy className="w-2.5 h-2.5 shrink-0" /> {mvpCount}× MVP
                </div>
              ) : (
                <div className="px-2 py-1 rounded-xl bg-black/45 border border-white/15 text-[9px] font-extrabold text-slate-300 uppercase">
                  {tier.name}
                </div>
              )}
              {badgeMeta && mvpCount > 0 && (
                <span className="mt-1 px-1.5 py-0.5 rounded-full bg-black/70 border border-amber-400/50 text-[8px] font-black text-amber-300 flex items-center gap-0.5">
                  <Trophy className="w-2.5 h-2.5" /> {mvpCount}× MVP
                </span>
              )}
            </div>
          </div>

          {/* Left Metallic Side Wing (Jersey Number) */}
          <div
            className="absolute left-0 top-[47%] -translate-y-1/2 z-20 w-9 py-3 bg-gradient-to-b from-slate-200 via-white to-slate-300 text-slate-950 font-black text-lg text-center shadow-xl border-y-2 border-r-2 border-slate-950/90 rounded-r-xl"
            style={{ transform: 'translateZ(26px)' }}
          >
            <div className="leading-none tracking-tighter">{shirtNo}</div>
            <div className={`w-4 h-0.5 mx-auto mt-1 rounded-full ${tier.name === 'GOLD' ? 'bg-amber-500' : 'bg-emerald-500'}`} />
          </div>

          {/* Right Metallic Side Wing (Linked Team Crest) */}
          <div
            className={`absolute right-0 top-[47%] -translate-y-1/2 z-20 w-9 py-2.5 bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-white grid place-items-center shadow-xl border-y-2 border-l-2 rounded-l-xl ${
              tier.name === 'GOLD' ? 'border-amber-400/75' : 'border-emerald-400/60'
            }`}
            style={{ transform: 'translateZ(26px)' }}
            title={teamDisplay}
          >
            {teamLogoIsImg ? (
              <img src={player.teamLogo} alt={teamDisplay} className="w-6 h-6 rounded-full object-cover border border-white/30" />
            ) : (
              <span className="text-lg leading-none">{player.teamLogo || '🛡️'}</span>
            )}
          </div>

          {/* Center Main Player Portrait (3D Parallax Pop-Out) */}
          <div
            className="relative z-10 flex-1 flex items-end justify-center px-6 pt-1 overflow-hidden"
            style={{ transform: 'translateZ(18px)' }}
          >
            {photoIsImg ? (
              <img
                src={player.photo}
                alt={player.name}
                className="w-[82%] h-[94%] object-cover object-top rounded-t-3xl shadow-[0_-8px_30px_rgba(0,0,0,0.6)] border-t border-x border-white/20"
              />
            ) : (
              <div className="w-28 h-28 mb-5 rounded-full bg-gradient-to-br from-emerald-500/30 to-indigo-600/30 border-2 border-emerald-400/50 grid place-items-center text-5xl shadow-2xl">
                {player.photo || '⚽'}
              </div>
            )}
          </div>

          {/* Bottom Position Pill + Metallic Nameplate + Compact Match Stats Bar */}
          <div className="relative z-20 mt-auto" style={{ transform: 'translateZ(28px)' }}>
            {/* Position Tag */}
            <div className="flex justify-center -mb-2.5 relative z-30">
              <span
                className={`px-3.5 py-0.5 rounded-t-lg bg-[#050914] border-t border-x text-[11px] font-black tracking-widest text-white uppercase shadow ${
                  tier.name === 'GOLD' ? 'border-amber-400/80' : 'border-emerald-400/70'
                }`}
              >
                {pos}
              </span>
            </div>

            {/* White Chrome Name Banner */}
            <div className="bg-gradient-to-b from-white via-slate-100 to-slate-200 text-slate-950 px-3 pt-2.5 pb-2 text-center border-t-2 border-slate-900">
              <div className="font-black text-base sm:text-lg leading-tight tracking-tight truncate" title={player.name}>
                {player.name}
              </div>
              <div className="mt-0.5 inline-flex items-center justify-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-900 text-emerald-300 text-[10px] font-extrabold max-w-full">
                <Shield className="w-3 h-3 shrink-0" />
                <span className="truncate">{teamDisplay}</span>
              </div>
            </div>

            {/* Pro Match Stats Strip (GLS · AST · MAT · MVP) */}
            <div className="bg-[#070d1a] border-t border-slate-800 px-2.5 py-1.5 grid grid-cols-4 divide-x divide-white/10 text-center">
              <div>
                <div className="text-xs font-black text-emerald-400 tabular leading-none">{goals}</div>
                <div className="text-[8px] font-extrabold uppercase tracking-wider text-slate-400 mt-0.5">GLS</div>
              </div>
              <div>
                <div className="text-xs font-black text-sky-300 tabular leading-none">{assists}</div>
                <div className="text-[8px] font-extrabold uppercase tracking-wider text-slate-400 mt-0.5">AST</div>
              </div>
              <div>
                <div className="text-xs font-black text-white tabular leading-none">{matchesPlayed}</div>
                <div className="text-[8px] font-extrabold uppercase tracking-wider text-slate-400 mt-0.5">MAT</div>
              </div>
              <div>
                <div className={`text-xs font-black tabular leading-none ${mvpCount > 0 ? 'text-amber-300' : 'text-slate-400'}`}>
                  {mvpCount}
                </div>
                <div className="text-[8px] font-extrabold uppercase tracking-wider text-amber-300/80 mt-0.5">MVP</div>
              </div>
            </div>
          </div>

          {/* Dynamic Rainbow Holographic Foil Glare Layer */}
          <div
            className="absolute inset-0 z-30 pointer-events-none mix-blend-screen transition-opacity duration-200"
            style={{
              opacity: tilt.active ? 0.55 : 0.18,
              background:
                tier.name === 'GOLD'
                  ? `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.72) 0%, rgba(251,191,36,0.42) 24%, rgba(52,211,153,0.28) 46%, rgba(245,158,11,0.22) 62%, transparent 78%)`
                  : `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.65) 0%, rgba(52,211,153,0.35) 22%, rgba(99,102,241,0.3) 44%, rgba(244,114,182,0.22) 60%, transparent 76%)`
            }}
          />
        </div>
      </div>

      {/* Optional Admin Quick Actions Bar below Card */}
      {(onEdit || onDelete) && (
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          {onEdit && (
            <button
              type="button"
              onClick={onEdit}
              className="py-2 rounded-xl bg-[#0d1629] hover:bg-indigo-600 border border-slate-700 hover:border-indigo-400 text-slate-200 hover:text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition"
            >
              <Pencil className="w-3.5 h-3.5" /> Edit
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              onClick={onDelete}
              className="py-2 rounded-xl bg-red-600/15 hover:bg-red-600 border border-red-500/30 text-red-300 hover:text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </button>
          )}
        </div>
      )}
    </div>
  );
}
