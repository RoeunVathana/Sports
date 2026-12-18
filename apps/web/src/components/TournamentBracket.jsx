import React, { useEffect, useState } from 'react';
import {
  Trophy, Pencil, Plus, X, Sparkles, Settings2, Shuffle, Users, Trash2, Check, ArrowUp, ArrowDown, Upload, Image as ImageIcon
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { api } from '../lib/api.js';
import { isImageSrc } from './ImagePicker.jsx';
import { ImageCropModal } from './ImageCropModal.jsx';

const CREST_ICONS = [
  '⚡', '🦁', '🐬', '🦉', '🛡️', '⭐', '💚', '🌊',
  '🦅', '🔥', '🏟️', '⚓', '🏙️', '👑', '🐉', '🌅',
  '⚽', '🏆', '🐅', '🦈', '🐺', '🦊', '⚔️', '🎯'
];

function compressLogoFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image'));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => resolve(String(reader.result));
      img.onload = () => {
        const size = 192;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        try {
          resolve(canvas.toDataURL('image/webp', 0.88));
        } catch {
          resolve(canvas.toDataURL('image/png'));
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function LogoPickerButton({ value, onChange, clubTeams = [], label = 'Select Logo' }) {
  const [open, setOpen] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [cropSrc, setCropSrc] = useState(null);
  const fileRef = React.useRef(null);

  const handleFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setCropSrc(String(reader.result));
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setUrlInput(isImageSrc(value) ? value : '');
          setOpen(true);
        }}
        title="Click to select or upload logo"
        className="group relative w-9 h-9 rounded-xl bg-slate-950 border border-slate-700 hover:border-emerald-400 grid place-items-center overflow-hidden shrink-0 transition"
      >
        {isImageSrc(value) ? (
          <img src={value} alt="" className="w-full h-full object-cover" />
        ) : (
          <span className="text-base leading-none">{value || '⚽'}</span>
        )}
        <span className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 grid place-items-center transition">
          <ImageIcon className="w-3.5 h-3.5 text-emerald-300" />
        </span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[80] bg-black/75 backdrop-blur-sm grid place-items-center p-4"
          onClick={() => setOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-[#0d1629] border border-emerald-500/45 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-black text-base text-white">{label}</h4>
                <p className="text-[11px] text-slate-400">Upload a custom team crest or pick an emblem below.</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 grid place-items-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Preview + Upload Button */}
            <div className="flex items-center gap-3 p-3 rounded-2xl bg-[#131d33] border border-slate-800">
              <div className="w-14 h-14 rounded-2xl bg-slate-950 border border-emerald-500/40 grid place-items-center overflow-hidden shrink-0">
                {isImageSrc(value) ? (
                  <img src={value} alt="" className="w-full h-full object-cover" />
                ) : (
                  <span className="text-3xl">{value || '⚽'}</span>
                )}
              </div>
              <div className="flex-1 space-y-1.5">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="w-full py-2 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 transition"
                >
                  <Upload className="w-3.5 h-3.5" /> Upload & Crop Logo
                </button>
                <div className="flex gap-1.5">
                  <input
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder="Or paste image URL…"
                    className="flex-1 min-w-0 rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1 text-[11px]"
                  />
                  <button
                    type="button"
                    disabled={!urlInput.trim()}
                    onClick={() => { onChange(urlInput.trim()); setOpen(false); }}
                    className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-[11px] font-bold"
                  >
                    Use
                  </button>
                </div>
              </div>
            </div>

            {/* Registered DB Club Crests */}
            {clubTeams.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
                  Club Logos in Database
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {clubTeams.map((ct) => (
                    <button
                      key={ct.id}
                      type="button"
                      onClick={() => { onChange(ct.logo || '🛡️'); setOpen(false); }}
                      className="px-2.5 py-1.5 rounded-xl bg-[#131d33] hover:bg-emerald-500/20 border border-slate-800 hover:border-emerald-400 flex items-center gap-1.5 text-[11px] font-bold transition"
                    >
                      <TeamLogo logo={ct.logo} size="sm" />
                      <span>{ct.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 24 Quick Crest Icons */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                Quick Crest Icons
              </div>
              <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
                {CREST_ICONS.map((icon) => (
                  <button
                    key={icon}
                    type="button"
                    onClick={() => { onChange(icon); setOpen(false); }}
                    className={`h-9 rounded-xl border text-lg grid place-items-center transition ${
                      value === icon
                        ? 'bg-emerald-500/25 border-emerald-400 scale-105'
                        : 'bg-[#131d33] border-slate-800 hover:border-emerald-500/60 hover:bg-slate-800'
                    }`}
                  >
                    {icon}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
      {cropSrc && (
        <ImageCropModal
          src={cropSrc}
          title={`Crop · ${label}`}
          defaultAspect="1:1"
          maxOutputEdge={256}
          maxBytes={140_000}
          onCancel={() => setCropSrc(null)}
          onComplete={(croppedUrl) => {
            onChange(croppedUrl);
            setCropSrc(null);
            setOpen(false);
          }}
        />
      )}
    </>
  );
}

const THEMES = {
  emerald: {
    label: 'Emerald Gold',
    bg: 'radial-gradient(circle at 50% 48%, rgba(34, 197, 94, 0.34) 0%, rgba(6, 78, 38, 0.78) 42%, #032211 75%, #02140a 100%)',
    border: 'border-emerald-500/35',
    line: '#a3e635',
    glow: '#fde047',
    accent: 'text-lime-300',
    cardBg: 'bg-[#04190e]/95 border-lime-400/35 shadow-[0_12px_28px_rgba(0,0,0,0.55)]'
  },
  blue: {
    label: 'Champions Blue',
    bg: 'radial-gradient(circle at 50% 48%, rgba(59, 130, 246, 0.34) 0%, rgba(15, 42, 92, 0.84) 42%, #07142b 75%, #040917 100%)',
    border: 'border-blue-500/40',
    line: '#38bdf8',
    glow: '#fbbf24',
    accent: 'text-sky-300',
    cardBg: 'bg-[#06142a]/95 border-sky-400/35 shadow-[0_12px_28px_rgba(0,0,0,0.55)]'
  },
  purple: {
    label: 'Royal Purple',
    bg: 'radial-gradient(circle at 50% 48%, rgba(139, 92, 246, 0.34) 0%, rgba(46, 16, 101, 0.82) 42%, #14082b 75%, #090416 100%)',
    border: 'border-violet-500/40',
    line: '#c084fc',
    glow: '#fde047',
    accent: 'text-violet-300',
    cardBg: 'bg-[#120726]/95 border-violet-400/35 shadow-[0_12px_28px_rgba(0,0,0,0.55)]'
  },
  crimson: {
    label: 'Crimson Cup',
    bg: 'radial-gradient(circle at 50% 48%, rgba(239, 68, 68, 0.3) 0%, rgba(92, 14, 24, 0.82) 42%, #24060b 75%, #120306 100%)',
    border: 'border-red-500/40',
    line: '#fb923c',
    glow: '#fde047',
    accent: 'text-orange-300',
    cardBg: 'bg-[#22070c]/95 border-orange-400/35 shadow-[0_12px_28px_rgba(0,0,0,0.55)]'
  }
};

const SPORT_OPTIONS = [
  { id: 'Football', icon: '⚽', formats: ['9v9', '11v11', '7v7', '5v5'] },
  { id: 'Futsal', icon: '🥅', formats: ['5v5', '6v6', '7v7'] },
  { id: 'Volleyball', icon: '🏐', formats: ['6v6', '4v4', '2v2'] },
  { id: 'Basketball', icon: '🏀', formats: ['5v5', '3v3'] },
  { id: 'Badminton', icon: '🏸', formats: ['1v1', '2v2', 'Team'] },
  { id: 'Esports / Other', icon: '🏆', formats: ['5v5', '3v3', '1v1', 'Custom'] }
];

const MAX_TOURNAMENT_TEAMS = 32;

const DEFAULT_TEAM_POOL = [
  { name: 'Sunny Strikers', logo: '⚡' },
  { name: 'Phnom Penh FC', logo: '🦁' },
  { name: 'Mekong United', logo: '🐬' },
  { name: 'Night Owls', logo: '🦉' },
  { name: 'Angkor Warriors', logo: '🛡️' },
  { name: 'Sen Sok Stars', logo: '⭐' },
  { name: 'Emerald 9v9', logo: '💚' },
  { name: 'Riverside SC', logo: '🌊' },
  { name: 'Golden Eagles', logo: '🦅' },
  { name: 'Kandal Rovers', logo: '🔥' },
  { name: 'Olympic FC', logo: '🏟️' },
  { name: 'Chroy Changvar', logo: '⚓' },
  { name: 'Toul Kork City', logo: '🏙️' },
  { name: 'BKK Legends', logo: '👑' },
  { name: 'Vientiane FC', logo: '🐉' },
  { name: 'Sunset Athletic', logo: '🌅' }
];

function TeamLogo({ logo, size = 'md' }) {
  const cls = size === 'lg' ? 'w-8 h-8 text-2xl' : size === 'sm' ? 'w-5 h-5 text-base' : 'w-6 h-6 text-lg';
  if (isImageSrc(logo)) {
    return <img src={logo} alt="" className={`${cls} rounded-full object-cover border border-white/20 shrink-0`} />;
  }
  return <span className={`${cls} grid place-items-center shrink-0 leading-none`}>{logo || '⚽'}</span>;
}

function getBracketSize(bracket) {
  if (bracket?.bracketSize) return bracket.bracketSize;
  if (bracket?.r32?.length === 16) return 32;
  if (bracket?.r16?.length === 8) return 16;
  if (bracket?.qf?.length === 4) return 8;
  if (bracket?.sf?.length === 2) return 4;
  return 2;
}

function winnerOf(m) {
  if (!m) return null;
  if (m.a?.bye && !m.b?.bye) return { winner: m.b, loser: m.a };
  if (m.b?.bye && !m.a?.bye) return { winner: m.a, loser: m.b };
  if (m.sa === null || m.sb === null || m.sa === '' || m.sb === '') return null;
  if (Number(m.sa) > Number(m.sb)) return { winner: m.a, loser: m.b };
  if (Number(m.sb) > Number(m.sa)) return { winner: m.b, loser: m.a };
  return null;
}

function autoAdvanceBracket(bracket) {
  const b = structuredClone(bracket);
  const size = getBracketSize(b);

  if (size >= 32 && b.r32?.length === 16 && b.r16?.length === 8) {
    for (let i = 0; i < 8; i++) {
      const w1 = winnerOf(b.r32[i * 2])?.winner;
      const w2 = winnerOf(b.r32[i * 2 + 1])?.winner;
      if (w1 && !w1.bye) b.r16[i].a = { ...w1 };
      if (w2 && !w2.bye) b.r16[i].b = { ...w2 };
    }
  }

  if (size >= 16 && b.r16?.length === 8 && b.qf?.length === 4) {
    const r16Pairs = [[0, 1, 0], [2, 3, 1], [4, 5, 2], [6, 7, 3]];
    for (const [i1, i2, qIdx] of r16Pairs) {
      const w1 = winnerOf(b.r16[i1])?.winner;
      const w2 = winnerOf(b.r16[i2])?.winner;
      if (w1 && !w1.bye) b.qf[qIdx].a = { ...w1 };
      if (w2 && !w2.bye) b.qf[qIdx].b = { ...w2 };
    }
  }

  if (size >= 8 && b.qf?.length === 4 && b.sf?.length === 2) {
    const q0 = winnerOf(b.qf[0])?.winner;
    const q1 = winnerOf(b.qf[1])?.winner;
    const q2 = winnerOf(b.qf[2])?.winner;
    const q3 = winnerOf(b.qf[3])?.winner;
    if (q0 && !q0.bye) b.sf[0].a = { ...q0 };
    if (q1 && !q1.bye) b.sf[0].b = { ...q1 };
    if (q2 && !q2.bye) b.sf[1].a = { ...q2 };
    if (q3 && !q3.bye) b.sf[1].b = { ...q3 };
  }

  if (size >= 4 && b.sf?.length === 2) {
    const s0 = winnerOf(b.sf[0]);
    const s1 = winnerOf(b.sf[1]);
    if (s0?.winner && !s0.winner.bye) b.final.a = { ...s0.winner };
    if (s1?.winner && !s1.winner.bye) b.final.b = { ...s1.winner };
    if (b.third) {
      if (s0?.loser && !s0.loser.bye) b.third.a = { ...s0.loser };
      if (s1?.loser && !s1.loser.bye) b.third.b = { ...s1.loser };
    }
  }

  return b;
}

function buildBracketFromTeams(rawTeams, theme = 'emerald', sport = 'Football') {
  const clean = rawTeams
    .map((t, i) => ({
      teamId: t.teamId || null,
      name: (t.name || `Team ${i + 1}`).trim(),
      logo: t.logo || DEFAULT_TEAM_POOL[i % 16].logo
    }))
    .slice(0, MAX_TOURNAMENT_TEAMS);

  const teamCount = Math.max(2, clean.length);
  const bracketSize = teamCount <= 2 ? 2 : teamCount <= 4 ? 4 : teamCount <= 8 ? 8 : teamCount <= 16 ? 16 : 32;

  // Distribute real teams and BYEs fairly so BYEs don't face each other
  const slots = [];
  const byeCount = bracketSize - clean.length;
  const realQueue = [...clean];
  for (let i = 0; i < bracketSize / 2; i++) {
    const a = realQueue.shift() || { name: 'BYE', logo: '—', bye: true };
    const b = i < byeCount
      ? { name: 'BYE', logo: '—', bye: true }
      : (realQueue.shift() || { name: 'BYE', logo: '—', bye: true });
    slots.push([a, b]);
  }

  const tbd = (lbl) => ({ name: lbl, logo: '⚽' });
  const makePair = (id, a, b) => ({
    id,
    a,
    b,
    sa: a.bye ? 0 : b.bye ? 3 : 0,
    sb: b.bye ? 0 : a.bye ? 3 : 0
  });

  const bracket = {
    teamCount,
    bracketSize,
    theme,
    sport,
    teams: clean,
    r32: [],
    r16: [],
    qf: [],
    sf: [],
    third: { id: 'third', a: tbd('SF 1 Loser'), b: tbd('SF 2 Loser'), sa: 0, sb: 0 },
    final: { id: 'final', a: tbd('Finalist A'), b: tbd('Finalist B'), sa: 0, sb: 0 }
  };

  if (bracketSize === 2) {
    bracket.final = makePair('final', slots[0][0], slots[0][1]);
    bracket.third = null;
  } else if (bracketSize === 4) {
    bracket.sf = slots.map(([a, b], i) => makePair(`sf-${i + 1}`, a, b));
  } else if (bracketSize === 8) {
    bracket.qf = slots.map(([a, b], i) => makePair(`qf-${i + 1}`, a, b));
    bracket.sf = [
      { id: 'sf-1', a: tbd('QF 1 Winner'), b: tbd('QF 2 Winner'), sa: 0, sb: 0 },
      { id: 'sf-2', a: tbd('QF 3 Winner'), b: tbd('QF 4 Winner'), sa: 0, sb: 0 }
    ];
  } else if (bracketSize === 16) {
    bracket.r16 = slots.map(([a, b], i) => makePair(`r16-${i + 1}`, a, b));
    bracket.qf = [0, 1, 2, 3].map((i) => ({
      id: `qf-${i + 1}`,
      a: tbd(`R16 #${i * 2 + 1}`),
      b: tbd(`R16 #${i * 2 + 2}`),
      sa: 0,
      sb: 0
    }));
    bracket.sf = [
      { id: 'sf-1', a: tbd('QF 1 Winner'), b: tbd('QF 2 Winner'), sa: 0, sb: 0 },
      { id: 'sf-2', a: tbd('QF 3 Winner'), b: tbd('QF 4 Winner'), sa: 0, sb: 0 }
    ];
  } else {
    bracket.r32 = slots.map(([a, b], i) => makePair(`r32-${i + 1}`, a, b));
    bracket.r16 = Array.from({ length: 8 }, (_, i) => ({
      id: `r16-${i + 1}`,
      a: tbd(`R32 #${i * 2 + 1}`),
      b: tbd(`R32 #${i * 2 + 2}`),
      sa: 0,
      sb: 0
    }));
    bracket.qf = [0, 1, 2, 3].map((i) => ({
      id: `qf-${i + 1}`,
      a: tbd(`R16 #${i * 2 + 1}`),
      b: tbd(`R16 #${i * 2 + 2}`),
      sa: 0,
      sb: 0
    }));
    bracket.sf = [
      { id: 'sf-1', a: tbd('QF 1 Winner'), b: tbd('QF 2 Winner'), sa: 0, sb: 0 },
      { id: 'sf-2', a: tbd('QF 3 Winner'), b: tbd('QF 4 Winner'), sa: 0, sb: 0 }
    ];
  }

  return autoAdvanceBracket(bracket);
}

function extractTeamsFromBracket(bracket) {
  if (Array.isArray(bracket?.teams) && bracket.teams.length >= 2) return bracket.teams;
  const size = getBracketSize(bracket);
  const src = size === 32 ? bracket.r32 : size === 16 ? bracket.r16 : size === 8 ? bracket.qf : size === 4 ? bracket.sf : [bracket.final];
  const out = [];
  for (const m of src || []) {
    if (m?.a && !m.a.bye) out.push({ name: m.a.name, logo: m.a.logo || '⚽' });
    if (m?.b && !m.b.bye) out.push({ name: m.b.name, logo: m.b.logo || '⚽' });
  }
  return out.length >= 2 ? out : DEFAULT_TEAM_POOL.slice(0, 8);
}

function RowMatchCard({ match, stage, editable, onEdit, theme, label = '' }) {
  if (!match) return null;
  const aWin = Number(match.sa) > Number(match.sb) || match.b?.bye;
  const bWin = Number(match.sb) > Number(match.sa) || match.a?.bye;
  return (
    <div
      onClick={() => editable && onEdit(stage, match)}
      className={`rounded-xl border px-3 py-2.5 backdrop-blur-md transition ${theme.cardBg} ${
        editable ? 'cursor-pointer hover:border-amber-300 hover:scale-[1.02]' : ''
      }`}
    >
      {label && (
        <div className={`text-[10px] font-black uppercase tracking-wider mb-1.5 ${theme.accent}`}>
          {label}
        </div>
      )}
      <div className="flex items-center justify-between gap-2 py-0.5 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <TeamLogo logo={match.a.logo} size="sm" />
          <span className={`truncate ${match.a.bye ? 'italic text-slate-500' : aWin ? 'font-extrabold text-white' : 'text-slate-300'}`}>
            {match.a.name}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className={`w-1.5 h-1.5 rounded-full ${aWin ? 'bg-lime-400' : bWin ? 'bg-red-500' : 'bg-slate-600'}`} />
          <span className="font-black tabular w-4 text-right">{match.a.bye ? '–' : match.sa}</span>
        </div>
      </div>
      <div className="h-px bg-white/10 my-1" />
      <div className="flex items-center justify-between gap-2 py-0.5 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <TeamLogo logo={match.b.logo} size="sm" />
          <span className={`truncate ${match.b.bye ? 'italic text-slate-500' : bWin ? 'font-extrabold text-white' : 'text-slate-300'}`}>
            {match.b.name}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className={`w-1.5 h-1.5 rounded-full ${bWin ? 'bg-lime-400' : aWin ? 'bg-red-500' : 'bg-slate-600'}`} />
          <span className="font-black tabular w-4 text-right">{match.b.bye ? '–' : match.sb}</span>
        </div>
      </div>
    </div>
  );
}

function CompactMatchCard({ label, match, stage, editable, onEdit, theme, large = false, className = '' }) {
  if (!match) return null;
  return (
    <div
      onClick={() => editable && onEdit(stage, match)}
      className={`w-full overflow-hidden rounded-2xl border text-center shadow-2xl backdrop-blur-md transition ${
        large
          ? 'bg-[#041b0f]/95 border-amber-400/75 px-5 py-4 shadow-[0_0_50px_rgba(250,204,21,0.25)]'
          : `${theme.cardBg} px-3 py-2.5`
      } ${editable ? 'cursor-pointer hover:border-amber-300 hover:scale-[1.03]' : ''} ${className}`}
    >
      <div className={`font-black uppercase tracking-wider mb-2 ${large ? 'text-sm text-amber-300' : `text-[10px] ${theme.accent}`}`}>
        {label}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
        <div className="min-w-0 flex flex-col items-center">
          <TeamLogo logo={match.a.logo} size={large ? 'lg' : 'md'} />
          <span
            title={match.a.name}
            className={`w-full truncate text-center mt-1 leading-tight ${
              large ? 'text-xs font-bold text-white' : 'text-[11px] font-semibold text-slate-200'
            }`}
          >
            {match.a.name}
          </span>
        </div>
        <div className={`font-black tabular whitespace-nowrap shrink-0 px-1 ${large ? 'text-2xl sm:text-3xl text-white' : 'text-sm sm:text-base text-white'}`}>
          {match.sa} <span className="text-lime-400">–</span> {match.sb}
        </div>
        <div className="min-w-0 flex flex-col items-center">
          <TeamLogo logo={match.b.logo} size={large ? 'lg' : 'md'} />
          <span
            title={match.b.name}
            className={`w-full truncate text-center mt-1 leading-tight ${
              large ? 'text-xs font-bold text-white' : 'text-[11px] font-semibold text-slate-200'
            }`}
          >
            {match.b.name}
          </span>
        </div>
      </div>
    </div>
  );
}

export function TournamentBracket({ adminMode = false }) {
  const { isStaff, addToast, confirmDialog } = useApp();
  const editable = Boolean(adminMode && isStaff);
  const [tournaments, setTournaments] = useState([]);
  const [clubTeams, setClubTeams] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [editing, setEditing] = useState(null); // { stage, match }
  const [form, setForm] = useState({});
  const [customizer, setCustomizer] = useState(null); // { mode: 'edit' | 'create', name, season, sport, format, theme, teamCount, teams }
  const [countDraft, setCountDraft] = useState('8');
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [quickClubName, setQuickClubName] = useState('');
  const [quickClubCity, setQuickClubCity] = useState('Phnom Penh');
  const [quickClubLogo, setQuickClubLogo] = useState('🛡️');
  const [creatingClub, setCreatingClub] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const [tRes, teamRes] = await Promise.all([
        api('/api/v1/tournaments'),
        api('/api/teams').catch(() => ({ teams: [] }))
      ]);
      const list = tRes.tournaments || [];
      setTournaments(list);
      setClubTeams(teamRes.teams || []);
      if (list.length && (!selectedId || !list.some((x) => x.id === selectedId))) {
        setSelectedId(list[0].id);
      }
    } catch { /* ignore */ }
  };

  useEffect(() => { load(); }, []);

  const active = tournaments.find((t) => t.id === selectedId) || tournaments[0];
  const bracket = active?.bracket;
  const bracketSize = bracket ? getBracketSize(bracket) : 16;
  const theme = THEMES[bracket?.theme] || THEMES.emerald;
  const champion = bracket ? winnerOf(bracket.final)?.winner : null;
  const actualTeamCount = bracket?.teamCount || bracketSize;

  const openMatchEdit = (stage, match) => {
    setForm({
      aName: match.a.name, aLogo: match.a.logo || '⚽', sa: match.sa ?? 0,
      bName: match.b.name, bLogo: match.b.logo || '⚽', sb: match.sb ?? 0,
      autoAdvance: true
    });
    setEditing({ stage, match });
  };

  const openCustomizer = async (mode) => {
    let latestClubs = clubTeams;
    try {
      const teamRes = await api('/api/teams');
      latestClubs = teamRes.teams || [];
      setClubTeams(latestClubs);
    } catch { /* keep cached */ }

    if (mode === 'edit' && active) {
      const existingTeams = extractTeamsFromBracket(active.bracket);
      setCountDraft(String(existingTeams.length));
      setBulkOpen(false);
      setCustomizer({
        mode: 'edit',
        name: active.name,
        season: active.season || 'Knockout Stage',
        sport: active.bracket?.sport || 'Football',
        format: active.format || '9v9',
        theme: active.bracket?.theme || 'emerald',
        teamCount: existingTeams.length,
        teams: existingTeams
      });
    } else {
      const realSeed = latestClubs.slice(0, MAX_TOURNAMENT_TEAMS).map((ct, i) => ({
        teamId: ct.id,
        name: ct.name,
        logo: ct.logo || DEFAULT_TEAM_POOL[i % 16].logo
      }));
      const seed = realSeed.length >= 2
        ? realSeed
        : [
            ...realSeed,
            ...DEFAULT_TEAM_POOL.slice(realSeed.length, 2).map((t) => ({ ...t }))
          ];
      setCountDraft(String(seed.length));
      setBulkOpen(false);
      setCustomizer({
        mode: 'create',
        name: 'Sunny Cup Open',
        season: 'Knockout Stage',
        sport: 'Football',
        format: '9v9',
        theme: 'emerald',
        teamCount: seed.length,
        teams: seed
      });
    }
  };

  const setCustomizerTeamCount = (nextCount) => {
    const count = Math.max(2, Math.min(MAX_TOURNAMENT_TEAMS, Number(nextCount) || 2));
    setCountDraft(String(count));
    setCustomizer((c) => {
      const list = [...c.teams];
      const usedNames = new Set(list.map((x) => x.name.toLowerCase()));
      while (list.length < count) {
        const nextUnusedClub = clubTeams.find((ct) => !usedNames.has(ct.name.toLowerCase()));
        if (nextUnusedClub) {
          usedNames.add(nextUnusedClub.name.toLowerCase());
          list.push({
            teamId: nextUnusedClub.id,
            name: nextUnusedClub.name,
            logo: nextUnusedClub.logo || DEFAULT_TEAM_POOL[list.length % 16].logo
          });
        } else {
          const fallback = DEFAULT_TEAM_POOL.find((d) => !usedNames.has(d.name.toLowerCase()))
            || { name: `Team ${list.length + 1}`, logo: CREST_ICONS[list.length % CREST_ICONS.length] };
          usedNames.add(fallback.name.toLowerCase());
          list.push({ ...fallback });
        }
      }
      return { ...c, teamCount: count, teams: list.slice(0, count) };
    });
  };

  const addDynamicTeam = () => {
    setCustomizer((c) => {
      if (!c || c.teams.length >= MAX_TOURNAMENT_TEAMS) return c;
      const usedNames = new Set(c.teams.map((x) => x.name.toLowerCase()));
      const nextUnusedClub = clubTeams.find((ct) => !usedNames.has(ct.name.toLowerCase()));
      const nextTeam = nextUnusedClub
        ? { teamId: nextUnusedClub.id, name: nextUnusedClub.name, logo: nextUnusedClub.logo || '🛡️' }
        : { name: `Team ${c.teams.length + 1}`, logo: CREST_ICONS[c.teams.length % CREST_ICONS.length] };
      const teams = [...c.teams, nextTeam];
      setCountDraft(String(teams.length));
      return { ...c, teamCount: teams.length, teams };
    });
  };

  const addBulkTeams = () => {
    const lines = bulkText
      .split(/\r?\n|,/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!lines.length) return;
    setCustomizer((c) => {
      if (!c) return c;
      const list = [...c.teams];
      for (const name of lines) {
        if (list.length >= MAX_TOURNAMENT_TEAMS) break;
        const matchClub = clubTeams.find((ct) => ct.name.toLowerCase() === name.toLowerCase());
        list.push(
          matchClub
            ? { teamId: matchClub.id, name: matchClub.name, logo: matchClub.logo || '🛡️' }
            : { name, logo: CREST_ICONS[list.length % CREST_ICONS.length] }
        );
      }
      setCountDraft(String(list.length));
      return { ...c, teamCount: list.length, teams: list };
    });
    setBulkText('');
    setBulkOpen(false);
    addToast(`Added ${lines.length} team(s) to the bracket!`, 'success');
  };

  const removeDynamicTeam = (idx) => {
    setCustomizer((c) => {
      if (!c || c.teams.length <= 2) return c;
      const teams = c.teams.filter((_, i) => i !== idx);
      setCountDraft(String(teams.length));
      return { ...c, teamCount: teams.length, teams };
    });
  };

  const moveDynamicTeam = (idx, dir) => {
    setCustomizer((c) => {
      if (!c) return c;
      const target = idx + dir;
      if (target < 0 || target >= c.teams.length) return c;
      const teams = [...c.teams];
      [teams[idx], teams[target]] = [teams[target], teams[idx]];
      return { ...c, teams };
    });
  };

  const toggleClubTeam = (ct) => {
    setCustomizer((c) => {
      if (!c) return c;
      const existingIdx = c.teams.findIndex(
        (x) => (x.teamId && Number(x.teamId) === Number(ct.id)) || x.name.toLowerCase() === ct.name.toLowerCase()
      );
      if (existingIdx >= 0) {
        if (c.teams.length <= 2) {
          addToast('Keep at least 2 teams in a tournament.', 'info');
          return c;
        }
        const teams = c.teams.filter((_, i) => i !== existingIdx);
        setCountDraft(String(teams.length));
        return { ...c, teamCount: teams.length, teams };
      }
      if (c.teams.length >= MAX_TOURNAMENT_TEAMS) {
        addToast(`Maximum ${MAX_TOURNAMENT_TEAMS} teams per knockout bracket.`, 'info');
        return c;
      }
      const teams = [...c.teams, { teamId: ct.id, name: ct.name, logo: ct.logo || '🛡️' }];
      setCountDraft(String(teams.length));
      return { ...c, teamCount: teams.length, teams };
    });
  };

  const assignClubToSlot = (idx, clubId) => {
    const ct = clubTeams.find((x) => String(x.id) === String(clubId));
    if (!ct) return;
    setCustomizer((c) => ({
      ...c,
      teams: c.teams.map((x, i) => (i === idx ? { teamId: ct.id, name: ct.name, logo: ct.logo || '🛡️' } : x))
    }));
  };

  const quickCreateClub = async () => {
    const name = quickClubName.trim();
    if (!name) return;
    setCreatingClub(true);
    try {
      const logo = quickClubLogo || DEFAULT_TEAM_POOL[clubTeams.length % 16].logo;
      const res = await api('/api/teams', {
        method: 'POST',
        body: { name, city: quickClubCity.trim() || 'Phnom Penh', logo, description: 'Registered via Tournament Builder' }
      });
      const created = res.team;
      setClubTeams((prev) => [created, ...prev]);
      setQuickClubName('');
      setQuickClubLogo(CREST_ICONS[(clubTeams.length + 1) % CREST_ICONS.length]);
      setCustomizer((c) => {
        if (!c || c.teams.length >= MAX_TOURNAMENT_TEAMS) return c;
        const teams = [...c.teams, { teamId: created.id, name: created.name, logo: created.logo || logo }];
        setCountDraft(String(teams.length));
        return { ...c, teamCount: teams.length, teams };
      });
      addToast(`Created club "${created.name}" & added to bracket!`, 'success');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setCreatingClub(false);
    }
  };

  const loadClubTeamsIntoCustomizer = () => {
    if (!clubTeams.length) {
      addToast('No registered club teams found yet — create one below!', 'info');
      return;
    }
    setCustomizer((c) => {
      const count = Math.max(2, Math.min(MAX_TOURNAMENT_TEAMS, clubTeams.length));
      const mapped = clubTeams.slice(0, count).map((ct, i) => ({
        teamId: ct.id,
        name: ct.name,
        logo: ct.logo || DEFAULT_TEAM_POOL[i % 16].logo
      }));
      while (mapped.length < 2) {
        mapped.push({ ...DEFAULT_TEAM_POOL[mapped.length] });
      }
      setCountDraft(String(mapped.length));
      return { ...c, teamCount: mapped.length, teams: mapped };
    });
    addToast(`Loaded ${Math.min(MAX_TOURNAMENT_TEAMS, clubTeams.length)} real club team(s) & resized bracket!`, 'success');
  };

  const shuffleCustomizerTeams = () => {
    setCustomizer((c) => {
      const arr = [...c.teams];
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return { ...c, teams: arr };
    });
  };

  const saveCustomizer = async (e) => {
    e.preventDefault();
    if (!customizer) return;
    setSaving(true);
    try {
      const nextBracket = buildBracketFromTeams(customizer.teams, customizer.theme, customizer.sport || 'Football');
      if (customizer.mode === 'create') {
        const res = await api('/api/v1/admin/tournaments', {
          method: 'POST',
          body: {
            name: customizer.name,
            season: customizer.season,
            format: customizer.format,
            bracket: nextBracket
          }
        });
        setTournaments((prev) => [res.tournament, ...prev]);
        setSelectedId(res.tournament.id);
        addToast(`Created ${customizer.name} (${customizer.teams.length} teams)!`, 'success');
      } else if (active) {
        const res = await api(`/api/v1/admin/tournaments/${active.id}`, {
          method: 'PATCH',
          body: {
            name: customizer.name,
            season: customizer.season,
            format: customizer.format,
            bracket: nextBracket
          }
        });
        setTournaments((prev) => prev.map((t) => (t.id === active.id ? res.tournament : t)));
        addToast(`Map rebuilt for ${customizer.teams.length} teams!`, 'success');
      }
      setCustomizer(null);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const deleteActiveTournament = async () => {
    if (!active || tournaments.length <= 1) {
      addToast('Keep at least one tournament in the system.', 'info');
      return;
    }
    const ok = await confirmDialog({
      title: 'Delete Tournament Cup',
      subtitle: 'All knockout rounds in this cup will be removed.',
      message: `Are you sure you want to delete "${active.name}"?`,
      confirmText: 'Delete Cup'
    });
    if (!ok) return;
    try {
      await api(`/api/v1/admin/tournaments/${active.id}`, { method: 'DELETE' });
      const remaining = tournaments.filter((t) => t.id !== active.id);
      setTournaments(remaining);
      setSelectedId(remaining[0]?.id || null);
      addToast(`Deleted ${active.name}`, 'success');
    } catch (err) { addToast(err.message, 'error'); }
  };

  const saveMatch = async (e) => {
    e.preventDefault();
    if (!active || !editing) return;
    setSaving(true);
    try {
      let next = structuredClone(active.bracket);
      const updated = {
        ...editing.match,
        a: { name: form.aName, logo: form.aLogo || '⚽' },
        b: { name: form.bName, logo: form.bLogo || '⚽' },
        sa: Number(form.sa),
        sb: Number(form.sb)
      };

      if (editing.stage === 'r32') next.r32 = next.r32.map((m) => (m.id === updated.id ? updated : m));
      else if (editing.stage === 'r16') next.r16 = next.r16.map((m) => (m.id === updated.id ? updated : m));
      else if (editing.stage === 'qf') next.qf = next.qf.map((m) => (m.id === updated.id ? updated : m));
      else if (editing.stage === 'sf') next.sf = next.sf.map((m) => (m.id === updated.id ? updated : m));
      else if (editing.stage === 'third') next.third = updated;
      else if (editing.stage === 'final') next.final = updated;

      if (form.autoAdvance) next = autoAdvanceBracket(next);

      const res = await api(`/api/v1/admin/tournaments/${active.id}`, { method: 'PATCH', body: { bracket: next } });
      setTournaments((prev) => prev.map((t) => (t.id === active.id ? res.tournament : t)));
      addToast('Bracket updated & winner advanced!', 'success');
      setEditing(null);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  if (!active || !bracket) {
    return <div className="p-10 text-center text-slate-400 font-bold">Loading Tournament Knockout Map…</div>;
  }

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          {tournaments.map((t) => {
            const cnt = t.bracket?.teamCount || getBracketSize(t.bracket);
            return (
              <button
                key={t.id}
                onClick={() => setSelectedId(t.id)}
                className={`px-4 py-2 rounded-full text-sm font-extrabold transition ${
                  active.id === t.id
                    ? 'bg-gradient-to-r from-emerald-500 to-lime-400 text-slate-950 shadow-glow'
                    : 'bg-[#0f192d] border border-slate-800 text-slate-300 hover:border-emerald-500'
                }`}
              >
                🏆 {t.name} · {cnt}T ({t.format})
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {editable && (
            <>
              <span className="px-3 py-1.5 rounded-full text-xs font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30 flex items-center gap-1.5">
                <Pencil className="w-3.5 h-3.5" /> Click any match to edit score
              </span>
              <button
                type="button"
                onClick={() => openCustomizer('edit')}
                className="px-4 py-2 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 shadow-glow transition"
              >
                <Settings2 className="w-3.5 h-3.5" /> Customize Map & Teams ({actualTeamCount})
              </button>
              <button
                type="button"
                onClick={() => openCustomizer('create')}
                className="px-4 py-2 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold flex items-center gap-1.5 transition"
              >
                <Plus className="w-3.5 h-3.5" /> New Cup
              </button>
              {tournaments.length > 1 && (
                <button
                  type="button"
                  onClick={deleteActiveTournament}
                  className="p-2 rounded-full bg-red-500/15 hover:bg-red-500 text-red-300 hover:text-white border border-red-500/30 transition"
                  title="Delete tournament"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Broadcast Knockout Stage Map Canvas — Responsive Mobile/iPad Cards + Desktop/MacBook Radial Map */}
      <div
        className={`relative rounded-3xl border ${theme.border} shadow-2xl overflow-hidden`}
        style={{ background: theme.bg }}
      >
        {/* Mobile & iPad Portrait Vertical Round-by-Round View (zero horizontal squashing!) */}
        <div className="xl:hidden p-4 sm:p-6 space-y-6">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3">
              <img src="/icons/club-logo.png" alt="" className="w-10 h-10 rounded-full border-2 border-amber-400/70 shadow-lg" />
              <div>
                <div className="text-lg sm:text-xl font-black text-white leading-none">{active.name}</div>
                <div className={`text-[11px] font-bold tracking-widest uppercase mt-1 ${theme.accent}`}>
                  {active.format.toUpperCase()} · {actualTeamCount} TEAMS
                </div>
              </div>
            </div>
            <span className="px-3 py-1 rounded-full bg-black/40 border border-white/10 text-xs font-extrabold text-white">
              {active.season}
            </span>
          </div>

          {/* Golden Trophy & Final Centerpiece */}
          <div className="flex flex-col items-center gap-3 py-2">
            <div className="w-16 h-16 rounded-full bg-gradient-to-b from-amber-300 via-yellow-500 to-amber-700 grid place-items-center shadow-[0_0_45px_rgba(250,204,21,0.75)] border-2 border-yellow-200">
              <Trophy className="w-8 h-8 text-slate-950" />
            </div>
            {champion && !champion.bye && (
              <div className="px-3.5 py-1 rounded-full bg-amber-400 text-slate-950 font-black text-xs shadow-lg flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" /> Champion: {champion.name}
              </div>
            )}
            <CompactMatchCard label="FINAL" match={bracket.final} stage="final" editable={editable} onEdit={openMatchEdit} theme={theme} large className="max-w-md" />
            {bracket.third && (
              <CompactMatchCard label="Third Place" match={bracket.third} stage="third" editable={editable} onEdit={openMatchEdit} theme={theme} className="max-w-sm" />
            )}
          </div>

          {bracketSize >= 4 && bracket.sf?.length > 0 && (
            <div className="space-y-2.5">
              <div className={`text-xs font-black uppercase tracking-wider ${theme.accent}`}>Semi-Finals</div>
              <div className="grid sm:grid-cols-2 gap-3">
                {bracket.sf.map((m, i) => (
                  <CompactMatchCard key={m.id} label={`Semi-Final ${i + 1}`} match={m} stage="sf" editable={editable} onEdit={openMatchEdit} theme={theme} />
                ))}
              </div>
            </div>
          )}

          {bracketSize >= 8 && bracket.qf?.length > 0 && (
            <div className="space-y-2.5">
              <div className={`text-xs font-black uppercase tracking-wider ${theme.accent}`}>Quarter-Finals</div>
              <div className="grid sm:grid-cols-2 gap-3">
                {bracket.qf.map((m, i) => (
                  <CompactMatchCard key={m.id} label={`Quarter-Final ${i + 1}`} match={m} stage="qf" editable={editable} onEdit={openMatchEdit} theme={theme} />
                ))}
              </div>
            </div>
          )}

          {bracketSize >= 16 && bracket.r16?.length > 0 && (
            <div className="space-y-2.5">
              <div className={`text-xs font-black uppercase tracking-wider ${theme.accent}`}>Round of 16</div>
              <div className="grid sm:grid-cols-2 gap-3">
                {bracket.r16.map((m) => (
                  <RowMatchCard key={m.id} match={m} stage="r16" editable={editable} onEdit={openMatchEdit} theme={theme} />
                ))}
              </div>
            </div>
          )}

          {bracketSize === 32 && bracket.r32?.length > 0 && (
            <div className="space-y-2.5">
              <div className={`text-xs font-black uppercase tracking-wider ${theme.accent}`}>Round of 32 ({bracket.r32.length} Opening Matches)</div>
              <div className="grid sm:grid-cols-2 gap-3">
                {bracket.r32.map((m, i) => (
                  <RowMatchCard key={m.id} label={`Match ${i + 1}`} match={m} stage="r32" editable={editable} onEdit={openMatchEdit} theme={theme} />
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Desktop & MacBook Full Radial Broadcast Map */}
        <div className="hidden xl:block overflow-x-auto">
        <div className={`relative ${bracketSize >= 16 ? 'min-w-[1220px]' : bracketSize === 8 ? 'min-w-[920px]' : 'min-w-[700px]'} px-7 py-8`}>
          {/* Dynamic Concentric Rings & Glowing SVG Bracket Connectors */}
          <svg
            viewBox="0 0 1200 680"
            className="absolute inset-0 w-full h-full pointer-events-none"
            preserveAspectRatio="none"
          >
            <defs>
              <radialGradient id="trophySun" cx="50%" cy="46%" r="34%">
                <stop offset="0%" stopColor="rgba(250,204,21,0.42)" />
                <stop offset="55%" stopColor="rgba(163,230,53,0.12)" />
                <stop offset="100%" stopColor="transparent" />
              </radialGradient>
              <filter id="glowLine">
                <feGaussianBlur stdDeviation="2.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            <rect x="0" y="0" width="1200" height="680" fill="url(#trophySun)" />
            <circle cx="600" cy="340" r="195" fill="none" stroke={theme.line} strokeOpacity="0.22" strokeWidth="1.5" />
            <circle cx="600" cy="340" r="255" fill="none" stroke={theme.line} strokeOpacity="0.12" strokeWidth="1" />
            <circle cx="600" cy="340" r="320" fill="none" stroke={theme.line} strokeOpacity="0.07" strokeWidth="1" />

            {/* 16-TEAM CONNECTORS */}
            {bracketSize === 16 && (
              <>
                <path d="M 225 170 H 252 V 265 H 225 M 252 218 H 282" fill="none" stroke={theme.line} strokeWidth="2.4" filter="url(#glowLine)" />
                <path d="M 225 435 H 252 V 530 H 225 M 252 482 H 282" fill="none" stroke={theme.line} strokeWidth="2.4" filter="url(#glowLine)" />
                <path d="M 975 170 H 948 V 265 H 975 M 948 218 H 918" fill="none" stroke={theme.line} strokeWidth="2.4" filter="url(#glowLine)" />
                <path d="M 975 435 H 948 V 530 H 975 M 948 482 H 918" fill="none" stroke={theme.line} strokeWidth="2.4" filter="url(#glowLine)" />
                <path d="M 435 218 C 482 218, 488 105, 535 105" fill="none" stroke={theme.line} strokeWidth="2.4" filter="url(#glowLine)" />
                <path d="M 435 482 C 490 482, 488 105, 535 105" fill="none" stroke={theme.line} strokeWidth="1.8" opacity="0.65" />
                <path d="M 765 218 C 710 218, 712 548, 665 548" fill="none" stroke={theme.line} strokeWidth="1.8" opacity="0.65" />
                <path d="M 765 482 C 718 482, 712 548, 665 548" fill="none" stroke={theme.line} strokeWidth="2.4" filter="url(#glowLine)" />
                <path d="M 600 148 V 285 M 600 395 V 505" fill="none" stroke={theme.glow} strokeWidth="2.4" filter="url(#glowLine)" />
                {[[535, 105], [665, 548], [405, 340], [795, 340]].map(([cx, cy], i) => (
                  <circle key={i} cx={cx} cy={cy} r="4.5" fill={theme.glow} filter="url(#glowLine)" />
                ))}
              </>
            )}

            {/* 8-TEAM CONNECTORS (QF -> SF -> Final) */}
            {bracketSize === 8 && (
              <>
                <path d="M 315 215 C 405 215, 435 105, 510 105" fill="none" stroke={theme.line} strokeWidth="2.5" filter="url(#glowLine)" />
                <path d="M 315 470 C 415 470, 435 105, 510 105" fill="none" stroke={theme.line} strokeWidth="2" opacity="0.7" />
                <path d="M 885 215 C 785 215, 765 548, 690 548" fill="none" stroke={theme.line} strokeWidth="2" opacity="0.7" />
                <path d="M 885 470 C 795 470, 765 548, 690 548" fill="none" stroke={theme.line} strokeWidth="2.5" filter="url(#glowLine)" />
                <path d="M 600 148 V 285 M 600 395 V 505" fill="none" stroke={theme.glow} strokeWidth="2.5" filter="url(#glowLine)" />
                {[[510, 105], [690, 548], [405, 340], [795, 340]].map(([cx, cy], i) => (
                  <circle key={i} cx={cx} cy={cy} r="4.5" fill={theme.glow} filter="url(#glowLine)" />
                ))}
              </>
            )}

            {/* 4-TEAM CONNECTORS (Left SF + Right SF -> Center Final) */}
            {bracketSize === 4 && (
              <>
                <path d="M 340 340 H 460" fill="none" stroke={theme.glow} strokeWidth="2.8" filter="url(#glowLine)" />
                <path d="M 860 340 H 740" fill="none" stroke={theme.glow} strokeWidth="2.8" filter="url(#glowLine)" />
                <path d="M 600 415 V 525" fill="none" stroke={theme.line} strokeWidth="2" opacity="0.6" strokeDasharray="6 6" />
                {[[405, 340], [795, 340]].map(([cx, cy], i) => (
                  <circle key={i} cx={cx} cy={cy} r="5" fill={theme.glow} filter="url(#glowLine)" />
                ))}
              </>
            )}
          </svg>

          {/* Header Bar Inside Map */}
          <div className="relative z-10 flex items-center justify-between mb-6 flex-wrap gap-3">
            <div className="flex items-center gap-3">
              <img src="/icons/club-logo.png" alt="" className="w-10 h-10 rounded-full border-2 border-amber-400/70 shadow-lg" />
              <div>
                <div className="text-xl font-black tracking-tight text-white leading-none">{active.name}</div>
                <div className={`text-xs font-bold tracking-widest uppercase mt-0.5 ${theme.accent}`}>
                  STADIUM {active.format.toUpperCase()} · {actualTeamCount} TEAMS ({bracketSize}-SLOT BRACKET)
                </div>
              </div>
            </div>
            <div className="text-right">
              <div className={`text-xs font-extrabold uppercase tracking-widest ${theme.accent}`}>
                {(bracket.sport || 'Football').toUpperCase()} · {active.format.toUpperCase()} TOURNAMENT
              </div>
              <div className="text-2xl font-black text-white">{active.season}</div>
            </div>
          </div>

          {/* ================= ROUND OF 32 QUALIFYING STAGE (WHEN 17–32 TEAMS) ================= */}
          {bracketSize === 32 && bracket.r32?.length > 0 && (
            <div className="relative z-10 mb-8 p-4 rounded-2xl bg-black/30 border border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <span className={`text-xs font-black uppercase tracking-widest ${theme.accent}`}>
                  Round of 32 · Opening Knockout Stage (Winners advance into Round of 16 below)
                </span>
                <span className="text-[11px] font-bold text-slate-300">{actualTeamCount} Teams · 32-Slot Draw</span>
              </div>
              <div className="grid grid-cols-4 gap-3">
                {bracket.r32.map((m, i) => (
                  <RowMatchCard key={m.id} label={`R32 #${i + 1}`} match={m} stage="r32" editable={editable} onEdit={openMatchEdit} theme={theme} />
                ))}
              </div>
            </div>
          )}

          {/* ================= 16-TEAM SYMMETRIC KNOCKOUT MAP ================= */}
          {bracketSize >= 16 && (
            <div className="relative z-10 grid grid-cols-[224px_214px_minmax(320px,1fr)_214px_224px] gap-4 items-center min-h-[540px]">
              {/* Col 1: Left R16 */}
              <div className="flex flex-col justify-between h-full py-3 gap-6">
                <div className="space-y-2.5">
                  <div className={`text-[11px] font-extrabold uppercase tracking-wider text-center ${theme.accent}`}>Round of 16</div>
                  <RowMatchCard match={bracket.r16[0]} stage="r16" editable={editable} onEdit={openMatchEdit} theme={theme} />
                  <RowMatchCard match={bracket.r16[1]} stage="r16" editable={editable} onEdit={openMatchEdit} theme={theme} />
                </div>
                <div className="space-y-2.5">
                  <RowMatchCard match={bracket.r16[2]} stage="r16" editable={editable} onEdit={openMatchEdit} theme={theme} />
                  <RowMatchCard match={bracket.r16[3]} stage="r16" editable={editable} onEdit={openMatchEdit} theme={theme} />
                </div>
              </div>

              {/* Col 2: Left QF (Clean full-name row cards, zero truncation) */}
              <div className="flex flex-col justify-around h-full py-10 gap-8">
                <RowMatchCard label="Quarter-Final 1" match={bracket.qf[0]} stage="qf" editable={editable} onEdit={openMatchEdit} theme={theme} />
                <RowMatchCard label="Quarter-Final 2" match={bracket.qf[1]} stage="qf" editable={editable} onEdit={openMatchEdit} theme={theme} />
              </div>

              {/* Col 3: Center Axis */}
              <div className="flex flex-col items-center justify-between h-full gap-4 py-1 w-full">
                <CompactMatchCard label="Semi-Final 1" match={bracket.sf[0]} stage="sf" editable={editable} onEdit={openMatchEdit} theme={theme} className="max-w-[300px]" />

                <div className="flex flex-col items-center gap-3 my-1 w-full">
                  <div className="relative">
                    <div className="w-16 h-16 rounded-full bg-gradient-to-b from-amber-300 via-yellow-500 to-amber-700 grid place-items-center shadow-[0_0_45px_rgba(250,204,21,0.75)] border-2 border-yellow-200">
                      <Trophy className="w-8 h-8 text-slate-950" />
                    </div>
                  </div>
                  {champion && !champion.bye && (
                    <div className="px-3.5 py-1 rounded-full bg-amber-400 text-slate-950 font-black text-xs shadow-lg flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" /> Champion: {champion.name}
                    </div>
                  )}
                  <CompactMatchCard label="GRAND FINAL" match={bracket.final} stage="final" editable={editable} onEdit={openMatchEdit} theme={theme} large className="max-w-[360px]" />
                </div>

                <div className="space-y-2.5 flex flex-col items-center w-full">
                  <CompactMatchCard label="Semi-Final 2" match={bracket.sf[1]} stage="sf" editable={editable} onEdit={openMatchEdit} theme={theme} className="max-w-[300px]" />
                  {bracket.third && (
                    <CompactMatchCard label="Third Place" match={bracket.third} stage="third" editable={editable} onEdit={openMatchEdit} theme={theme} className="max-w-[300px]" />
                  )}
                </div>
              </div>

              {/* Col 4: Right QF (Clean full-name row cards, zero truncation) */}
              <div className="flex flex-col justify-around h-full py-10 gap-8">
                <RowMatchCard label="Quarter-Final 3" match={bracket.qf[2]} stage="qf" editable={editable} onEdit={openMatchEdit} theme={theme} />
                <RowMatchCard label="Quarter-Final 4" match={bracket.qf[3]} stage="qf" editable={editable} onEdit={openMatchEdit} theme={theme} />
              </div>

              {/* Col 5: Right R16 */}
              <div className="flex flex-col justify-between h-full py-3 gap-6">
                <div className="space-y-2.5">
                  <div className={`text-[11px] font-extrabold uppercase tracking-wider text-center ${theme.accent}`}>Round of 16</div>
                  <RowMatchCard match={bracket.r16[4]} stage="r16" editable={editable} onEdit={openMatchEdit} theme={theme} />
                  <RowMatchCard match={bracket.r16[5]} stage="r16" editable={editable} onEdit={openMatchEdit} theme={theme} />
                </div>
                <div className="space-y-2.5">
                  <RowMatchCard match={bracket.r16[6]} stage="r16" editable={editable} onEdit={openMatchEdit} theme={theme} />
                  <RowMatchCard match={bracket.r16[7]} stage="r16" editable={editable} onEdit={openMatchEdit} theme={theme} />
                </div>
              </div>
            </div>
          )}

          {/* ================= 8-TEAM SYMMETRIC KNOCKOUT MAP ================= */}
          {bracketSize === 8 && (
            <div className="relative z-10 grid grid-cols-[240px_1fr_240px] gap-8 items-center min-h-[520px]">
              {/* Left 2 Quarter-Finals */}
              <div className="flex flex-col justify-around h-full py-8 gap-8">
                <div className="space-y-2">
                  <div className={`text-[11px] font-extrabold uppercase tracking-wider text-center ${theme.accent}`}>Quarter-Final 1</div>
                  <RowMatchCard match={bracket.qf[0]} stage="qf" editable={editable} onEdit={openMatchEdit} theme={theme} />
                </div>
                <div className="space-y-2">
                  <div className={`text-[11px] font-extrabold uppercase tracking-wider text-center ${theme.accent}`}>Quarter-Final 2</div>
                  <RowMatchCard match={bracket.qf[1]} stage="qf" editable={editable} onEdit={openMatchEdit} theme={theme} />
                </div>
              </div>

              {/* Center Axis: SF1 -> Trophy & Final -> SF2 & 3rd Place */}
              <div className="flex flex-col items-center justify-between h-full gap-4 py-1 w-full">
                <CompactMatchCard label="Semi-Final 1" match={bracket.sf[0]} stage="sf" editable={editable} onEdit={openMatchEdit} theme={theme} className="max-w-[280px]" />

                <div className="flex flex-col items-center gap-3 my-1 w-full">
                  <div className="w-16 h-16 rounded-full bg-gradient-to-b from-amber-300 via-yellow-500 to-amber-700 grid place-items-center shadow-[0_0_45px_rgba(250,204,21,0.75)] border-2 border-yellow-200">
                    <Trophy className="w-8 h-8 text-slate-950" />
                  </div>
                  {champion && !champion.bye && (
                    <div className="px-3.5 py-1 rounded-full bg-amber-400 text-slate-950 font-black text-xs shadow-lg flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" /> Champion: {champion.name}
                    </div>
                  )}
                  <CompactMatchCard label="FINAL" match={bracket.final} stage="final" editable={editable} onEdit={openMatchEdit} theme={theme} large className="max-w-[340px]" />
                </div>

                <div className="space-y-2.5 flex flex-col items-center w-full">
                  <CompactMatchCard label="Semi-Final 2" match={bracket.sf[1]} stage="sf" editable={editable} onEdit={openMatchEdit} theme={theme} className="max-w-[280px]" />
                  {bracket.third && (
                    <CompactMatchCard label="Third Place" match={bracket.third} stage="third" editable={editable} onEdit={openMatchEdit} theme={theme} className="max-w-[280px]" />
                  )}
                </div>
              </div>

              {/* Right 2 Quarter-Finals */}
              <div className="flex flex-col justify-around h-full py-8 gap-8">
                <div className="space-y-2">
                  <div className={`text-[11px] font-extrabold uppercase tracking-wider text-center ${theme.accent}`}>Quarter-Final 3</div>
                  <RowMatchCard match={bracket.qf[2]} stage="qf" editable={editable} onEdit={openMatchEdit} theme={theme} />
                </div>
                <div className="space-y-2">
                  <div className={`text-[11px] font-extrabold uppercase tracking-wider text-center ${theme.accent}`}>Quarter-Final 4</div>
                  <RowMatchCard match={bracket.qf[3]} stage="qf" editable={editable} onEdit={openMatchEdit} theme={theme} />
                </div>
              </div>
            </div>
          )}

          {/* ================= 4-TEAM SYMMETRIC KNOCKOUT MAP ================= */}
          {bracketSize === 4 && (
            <div className="relative z-10 grid grid-cols-[240px_1fr_240px] gap-8 items-center min-h-[460px]">
              <div className="space-y-2">
                <div className={`text-xs font-extrabold uppercase tracking-wider text-center ${theme.accent}`}>Semi-Final 1</div>
                <RowMatchCard match={bracket.sf[0]} stage="sf" editable={editable} onEdit={openMatchEdit} theme={theme} />
              </div>

              <div className="flex flex-col items-center justify-center gap-5 py-6">
                <div className="w-20 h-20 rounded-full bg-gradient-to-b from-amber-300 via-yellow-500 to-amber-700 grid place-items-center shadow-[0_0_55px_rgba(250,204,21,0.8)] border-2 border-yellow-200">
                  <Trophy className="w-10 h-10 text-slate-950" />
                </div>
                {champion && !champion.bye && (
                  <div className="px-4 py-1.5 rounded-full bg-amber-400 text-slate-950 font-black text-xs shadow-lg flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" /> Champion: {champion.name}
                  </div>
                )}
                <CompactMatchCard label="GRAND FINAL" match={bracket.final} stage="final" editable={editable} onEdit={openMatchEdit} theme={theme} large className="max-w-[350px]" />
                {bracket.third && (
                  <CompactMatchCard label="Third Place" match={bracket.third} stage="third" editable={editable} onEdit={openMatchEdit} theme={theme} className="max-w-[280px]" />
                )}
              </div>

              <div className="space-y-2">
                <div className={`text-xs font-extrabold uppercase tracking-wider text-center ${theme.accent}`}>Semi-Final 2</div>
                <RowMatchCard match={bracket.sf[1]} stage="sf" editable={editable} onEdit={openMatchEdit} theme={theme} />
              </div>
            </div>
          )}

          {/* ================= 2-TEAM GRAND FINAL SHOWDOWN ================= */}
          {bracketSize === 2 && (
            <div className="relative z-10 flex flex-col items-center justify-center min-h-[420px] gap-5 py-6">
              <div className="w-20 h-20 rounded-full bg-gradient-to-b from-amber-300 via-yellow-500 to-amber-700 grid place-items-center shadow-[0_0_55px_rgba(250,204,21,0.8)] border-2 border-yellow-200">
                <Trophy className="w-10 h-10 text-slate-950" />
              </div>
              {champion && !champion.bye && (
                <div className="px-4 py-1.5 rounded-full bg-amber-400 text-slate-950 font-black text-sm shadow-lg flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" /> Champion: {champion.name}
                </div>
              )}
              <CompactMatchCard label="CHAMPIONSHIP FINAL" match={bracket.final} stage="final" editable={editable} onEdit={openMatchEdit} theme={theme} large className="max-w-[380px]" />
            </div>
          )}

          {/* Footer Bar Inside Map */}
          <div className="relative z-10 flex items-center justify-between text-xs text-emerald-200/70 mt-6 pt-3 border-t border-white/10">
            <span>Sunny Sport Club · Phnom Penh</span>
            <span>{actualTeamCount} Teams · {active.format.toUpperCase()} Knockout Map</span>
            <span className="font-bold">stadium9v9.live</span>
          </div>
        </div>
        </div>
      </div>

      {/* ================= ADMIN CUSTOMIZE MAP & TEAMS MODAL ================= */}
      {customizer && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm grid place-items-center p-4" onClick={() => setCustomizer(null)}>
          <form
            onSubmit={saveCustomizer}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-3xl bg-[#0b1325] border border-emerald-500/45 p-6 space-y-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xl font-black">
                  {customizer.mode === 'create' ? '🏆 Create Custom Tournament Map' : '⚙️ Customize Tournament Map & Teams'}
                </h3>
                <p className="text-xs text-slate-400">
                  The knockout map automatically builds a 2, 4, 8, or 16-slot layout based on how many teams you choose (with automatic BYEs for odd counts).
                </p>
              </div>
              <button type="button" onClick={() => setCustomizer(null)} className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 grid place-items-center">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Tournament Settings + Dynamic Sport Selector */}
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-400">Tournament Name</label>
                <input
                  required
                  value={customizer.name}
                  onChange={(e) => setCustomizer((c) => ({ ...c, name: e.target.value }))}
                  className="mt-1 w-full rounded-xl bg-[#131d33] border border-slate-700 px-3 py-2 text-sm font-bold"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-400">Stage / Subtitle</label>
                <input
                  value={customizer.season}
                  onChange={(e) => setCustomizer((c) => ({ ...c, season: e.target.value }))}
                  className="mt-1 w-full rounded-xl bg-[#131d33] border border-slate-700 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-emerald-300">Sport Type</label>
                <select
                  value={customizer.sport || 'Football'}
                  onChange={(e) => {
                    const sp = SPORT_OPTIONS.find((s) => s.id === e.target.value);
                    setCustomizer((c) => ({
                      ...c,
                      sport: e.target.value,
                      format: sp?.formats?.[0] || c.format
                    }));
                  }}
                  className="mt-1 w-full rounded-xl bg-[#131d33] border border-emerald-500/40 px-3 py-2 text-sm font-bold text-emerald-300"
                >
                  {SPORT_OPTIONS.map((sp) => (
                    <option key={sp.id} value={sp.id}>{sp.icon} {sp.id}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-400">Match Format</label>
                <select
                  value={customizer.format}
                  onChange={(e) => setCustomizer((c) => ({ ...c, format: e.target.value }))}
                  className="mt-1 w-full rounded-xl bg-[#131d33] border border-slate-700 px-3 py-2 text-sm font-bold"
                >
                  {(SPORT_OPTIONS.find((s) => s.id === (customizer.sport || 'Football'))?.formats || ['9v9', '11v11', '7v7', '5v5']).map((fmt) => (
                    <option key={fmt} value={fmt}>{fmt}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Theme Picker */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-400">Map Color Theme</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {Object.entries(THEMES).map(([id, th]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setCustomizer((c) => ({ ...c, theme: id }))}
                    className={`px-3 py-2 rounded-xl border text-xs font-extrabold flex items-center justify-between transition ${
                      customizer.theme === id ? 'border-emerald-400 bg-emerald-500/15 text-white' : 'border-slate-800 bg-[#131d33] text-slate-300'
                    }`}
                  >
                    <span>{th.label}</span>
                    {customizer.theme === id && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                  </button>
                ))}
              </div>
            </div>

            {/* Number of Teams Control */}
            <div className="p-4 rounded-2xl bg-[#111b31] border border-slate-800 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <div className="text-sm font-extrabold text-white">
                    How Many Teams? <span className="text-emerald-400">{customizer.teamCount} Teams</span>
                  </div>
                  <div className="text-xs text-slate-400">
                    Bracket layout:{' '}
                    <strong className="text-lime-300">
                      {customizer.teamCount <= 2
                        ? '2-Team Final Showdown'
                        : customizer.teamCount <= 4
                          ? '4-Team Semi-Finals → Final'
                          : customizer.teamCount <= 8
                            ? '8-Team Quarter-Finals → SF → Final'
                            : customizer.teamCount <= 16
                              ? '16-Team Round of 16 → QF → SF → Final'
                              : '32-Team Round of 32 → R16 → QF → SF → Final'}
                    </strong>
                    {![2, 4, 8, 16, 32].includes(customizer.teamCount) && ' (Auto-BYE for remaining slots)'}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {[2, 4, 6, 8, 12, 16, 24, 32].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setCustomizerTeamCount(n)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-black transition ${
                        customizer.teamCount === n
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-slate-900 border border-slate-700 text-slate-300 hover:border-emerald-400'
                      }`}
                    >
                      {n}T
                    </button>
                  ))}
                  <input
                    type="number"
                    min="2"
                    max={MAX_TOURNAMENT_TEAMS}
                    value={countDraft}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setCountDraft(raw);
                      const parsed = Number(raw);
                      if (Number.isInteger(parsed) && parsed >= 2 && parsed <= MAX_TOURNAMENT_TEAMS) {
                        setCustomizerTeamCount(parsed);
                      }
                    }}
                    onBlur={() => setCustomizerTeamCount(countDraft)}
                    className="w-16 rounded-lg bg-slate-950 border border-emerald-500/40 px-2 py-1 text-center text-xs font-black text-emerald-300"
                    aria-label="Custom team count (2 to 32)"
                    title="Type any team count from 2 to 32"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap pt-1">
                <button
                  type="button"
                  onClick={loadClubTeamsIntoCustomizer}
                  className="px-3.5 py-1.5 rounded-full bg-indigo-600/25 hover:bg-indigo-600 text-indigo-200 hover:text-white border border-indigo-500/40 text-xs font-bold flex items-center gap-1.5 transition"
                >
                  <Users className="w-3.5 h-3.5" /> Auto-Fill from Club Teams ({clubTeams.length})
                </button>
                <button
                  type="button"
                  onClick={shuffleCustomizerTeams}
                  className="px-3.5 py-1.5 rounded-full bg-amber-500/15 hover:bg-amber-500 text-amber-200 hover:text-slate-950 border border-amber-500/40 text-xs font-bold flex items-center gap-1.5 transition"
                >
                  <Shuffle className="w-3.5 h-3.5" /> Random Draw / Shuffle
                </button>
              </div>
            </div>

            {/* Dynamic Club Picker from PostgreSQL */}
            <div className="p-4 rounded-2xl bg-[#111b31] border border-slate-800 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                    Registered Club Teams ({clubTeams.length}) · Click to Add / Remove
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Synced live from PostgreSQL teams — or create a new club below and add it instantly.
                  </div>
                </div>
              </div>

              {clubTeams.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {clubTeams.map((ct) => {
                    const selected = customizer.teams.some(
                      (x) => (x.teamId && Number(x.teamId) === Number(ct.id)) || x.name.toLowerCase() === ct.name.toLowerCase()
                    );
                    return (
                      <button
                        key={ct.id}
                        type="button"
                        onClick={() => toggleClubTeam(ct)}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-2 transition ${
                          selected
                            ? 'bg-emerald-500/20 border-emerald-400 text-white shadow'
                            : 'bg-[#0b1325] border-slate-800 text-slate-300 hover:border-emerald-500/50'
                        }`}
                      >
                        <TeamLogo logo={ct.logo} size="sm" />
                        <span>{ct.name}</span>
                        {selected ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Plus className="w-3.5 h-3.5 text-slate-500" />}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Quick Create New Club into DB */}
              <div className="flex items-center gap-2 flex-wrap pt-2 border-t border-slate-800/80">
                <LogoPickerButton
                  value={quickClubLogo}
                  onChange={setQuickClubLogo}
                  clubTeams={clubTeams}
                  label="Select New Club Logo"
                />
                <input
                  value={quickClubName}
                  onChange={(e) => setQuickClubName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      quickCreateClub();
                    }
                  }}
                  placeholder="Quick add new club to database (e.g. Angkor FC)…"
                  className="flex-1 min-w-[180px] rounded-xl bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs font-semibold"
                />
                <input
                  value={quickClubCity}
                  onChange={(e) => setQuickClubCity(e.target.value)}
                  placeholder="City"
                  className="w-28 rounded-xl bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  disabled={creatingClub || !quickClubName.trim()}
                  onClick={quickCreateClub}
                  className="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 text-xs font-black flex items-center gap-1 transition"
                >
                  <Plus className="w-3.5 h-3.5" /> {creatingClub ? 'Saving…' : 'Create & Add'}
                </button>
              </div>
            </div>

            {/* Dynamic Team Roster Grid */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Participating Teams ({customizer.teams.length} / {MAX_TOURNAMENT_TEAMS})
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Click any logo badge to upload/crop a crest, or select a registered team from the dropdown.
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBulkOpen((v) => !v)}
                    className="px-3 py-1.5 rounded-full bg-indigo-500/20 hover:bg-indigo-500 text-indigo-200 hover:text-white border border-indigo-400/40 text-xs font-extrabold transition"
                  >
                    + Bulk Paste Teams
                  </button>
                  <button
                    type="button"
                    disabled={customizer.teams.length >= MAX_TOURNAMENT_TEAMS}
                    onClick={addDynamicTeam}
                    className="px-3.5 py-1.5 rounded-full bg-emerald-500/20 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 disabled:opacity-40 border border-emerald-500/40 text-xs font-extrabold flex items-center gap-1 transition"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Team Slot
                  </button>
                </div>
              </div>

              {bulkOpen && (
                <div className="p-3 rounded-2xl bg-slate-950/90 border border-indigo-500/40 space-y-2">
                  <div className="text-[11px] font-bold text-indigo-300">
                    Paste team names (one per line or comma-separated) to add multiple teams at once:
                  </div>
                  <textarea
                    rows={3}
                    value={bulkText}
                    onChange={(e) => setBulkText(e.target.value)}
                    placeholder={"Angkor United\nKampot Wave\nSiem Reap Stars\nBattambang FC"}
                    className="w-full rounded-xl bg-[#0d1629] border border-slate-700 px-3 py-2 text-xs text-white"
                  />
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setBulkOpen(false)} className="px-3 py-1 rounded-lg bg-slate-800 text-xs font-bold">Cancel</button>
                    <button type="button" onClick={addBulkTeams} className="px-4 py-1 rounded-lg bg-emerald-500 text-slate-950 text-xs font-black">Add All to Bracket</button>
                  </div>
                </div>
              )}
              <div className="grid sm:grid-cols-2 gap-2.5">
                {customizer.teams.map((tm, idx) => (
                  <div key={idx} className="p-2.5 rounded-2xl bg-[#131d33] border border-slate-800 hover:border-emerald-500/40 transition space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="w-6 text-center text-[11px] font-black text-emerald-400">#{idx + 1}</span>
                      <LogoPickerButton
                        value={tm.logo}
                        onChange={(nextLogo) => setCustomizer((c) => ({
                          ...c,
                          teams: c.teams.map((x, i) => (i === idx ? { ...x, logo: nextLogo } : x))
                        }))}
                        clubTeams={clubTeams}
                        label={`Select Logo · Slot #${idx + 1}`}
                      />
                      <input
                        required
                        value={tm.name}
                        onChange={(e) => setCustomizer((c) => ({
                          ...c,
                          teams: c.teams.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x))
                        }))}
                        placeholder={`Team ${idx + 1}`}
                        className="flex-1 min-w-0 rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs font-bold text-white"
                      />
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveDynamicTeam(idx, -1)}
                          className="p-1 rounded-lg bg-slate-900 hover:bg-slate-700 disabled:opacity-30 text-slate-300"
                          title="Move up"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === customizer.teams.length - 1}
                          onClick={() => moveDynamicTeam(idx, 1)}
                          className="p-1 rounded-lg bg-slate-900 hover:bg-slate-700 disabled:opacity-30 text-slate-300"
                          title="Move down"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={customizer.teams.length <= 2}
                          onClick={() => removeDynamicTeam(idx)}
                          className="p-1 rounded-lg bg-red-600/20 hover:bg-red-600 disabled:opacity-30 text-red-300 hover:text-white transition"
                          title="Remove team"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pl-7">
                      {clubTeams.length > 0 && (
                        <select
                          value={tm.teamId || ''}
                          onChange={(e) => assignClubToSlot(idx, e.target.value)}
                          className="flex-1 min-w-0 rounded-lg bg-slate-950 border border-slate-800 px-2 py-1 text-[11px] font-semibold text-emerald-300"
                        >
                          <option value="">Select team + logo from club…</option>
                          {clubTeams.map((ct) => (
                            <option key={ct.id} value={ct.id}>{ct.name} ({ct.city || 'Club'})</option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
              <button type="button" onClick={() => setCustomizer(null)} className="px-4 py-2.5 rounded-xl bg-slate-800 text-xs font-bold">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-lime-400 text-slate-950 text-xs font-black shadow-glow">
                {saving ? 'Generating Map…' : `Generate & Save ${customizer.teams.length}-Team Map`}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= ADMIN EDIT MATCH SCORE MODAL ================= */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm grid place-items-center p-4" onClick={() => setEditing(null)}>
          <form
            onSubmit={saveMatch}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-[#0d1527] border border-emerald-500/40 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black uppercase">Edit Match · {editing.stage}</h3>
              <button type="button" onClick={() => setEditing(null)} className="w-8 h-8 rounded-full bg-slate-800 grid place-items-center">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-[auto_1fr_70px] gap-2 items-center">
              <LogoPickerButton
                value={form.aLogo}
                onChange={(v) => setForm((f) => ({ ...f, aLogo: v }))}
                clubTeams={clubTeams}
                label="Select Team A Logo"
              />
              <input required value={form.aName} onChange={(e) => setForm((f) => ({ ...f, aName: e.target.value }))} className="rounded-xl bg-[#131d33] border border-slate-700 px-3 py-2 text-sm font-bold" placeholder="Team A" />
              <input type="number" min="0" value={form.sa} onChange={(e) => setForm((f) => ({ ...f, sa: e.target.value }))} className="rounded-xl bg-[#131d33] border border-slate-700 px-2 py-2 text-center font-black text-lg text-emerald-400" />
            </div>

            <div className="grid grid-cols-[auto_1fr_70px] gap-2 items-center">
              <LogoPickerButton
                value={form.bLogo}
                onChange={(v) => setForm((f) => ({ ...f, bLogo: v }))}
                clubTeams={clubTeams}
                label="Select Team B Logo"
              />
              <input required value={form.bName} onChange={(e) => setForm((f) => ({ ...f, bName: e.target.value }))} className="rounded-xl bg-[#131d33] border border-slate-700 px-3 py-2 text-sm font-bold" placeholder="Team B" />
              <input type="number" min="0" value={form.sb} onChange={(e) => setForm((f) => ({ ...f, sb: e.target.value }))} className="rounded-xl bg-[#131d33] border border-slate-700 px-2 py-2 text-center font-black text-lg text-emerald-400" />
            </div>

            {clubTeams.length > 0 && (
              <div className="grid grid-cols-2 gap-2">
                <select
                  defaultValue=""
                  onChange={(e) => {
                    const ct = clubTeams.find((x) => String(x.id) === e.target.value);
                    if (ct) setForm((f) => ({ ...f, aName: ct.name, aLogo: ct.logo || f.aLogo }));
                  }}
                  className="rounded-xl bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-slate-300"
                >
                  <option value="">Pick Team A from club…</option>
                  {clubTeams.map((ct) => <option key={ct.id} value={ct.id}>{ct.name}</option>)}
                </select>
                <select
                  defaultValue=""
                  onChange={(e) => {
                    const ct = clubTeams.find((x) => String(x.id) === e.target.value);
                    if (ct) setForm((f) => ({ ...f, bName: ct.name, bLogo: ct.logo || f.bLogo }));
                  }}
                  className="rounded-xl bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-slate-300"
                >
                  <option value="">Pick Team B from club…</option>
                  {clubTeams.map((ct) => <option key={ct.id} value={ct.id}>{ct.name}</option>)}
                </select>
              </div>
            )}

            <label className="flex items-center gap-2 text-xs font-bold text-slate-300">
              <input type="checkbox" checked={form.autoAdvance} onChange={(e) => setForm((f) => ({ ...f, autoAdvance: e.target.checked }))} />
              Auto-advance winner to next round
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 rounded-xl bg-slate-800 text-xs font-bold">Cancel</button>
              <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-extrabold">
                {saving ? 'Saving…' : 'Save & Update Map'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
