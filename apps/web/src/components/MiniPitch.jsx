import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  RotateCw, Compass, Box, Layers, Maximize2, X,
  ZoomIn, ZoomOut
} from 'lucide-react';
import { isImageSrc } from './ImagePicker.jsx';
import { Panorama360 } from './Panorama360.jsx';

const FORMATIONS = {
  '11v11': {
    label: '11v11 · Full FIFA Pitch (22 Players)',
    dims: '105m × 68m',
    tactic: '4-3-3 Pro',
    home: [
      [18, 90, 'GK'],
      [54, 28, 'LB'], [54, 68, 'CB'], [54, 112, 'CB'], [54, 152, 'RB'],
      [104, 42, 'CM'], [104, 90, 'CDM'], [104, 138, 'CM'],
      [144, 34, 'LW'], [148, 90, 'ST'], [144, 146, 'RW']
    ],
    away: [
      [302, 90, 'GK'],
      [266, 28, 'RB'], [266, 68, 'CB'], [266, 112, 'CB'], [266, 152, 'LB'],
      [216, 42, 'CM'], [216, 90, 'CDM'], [216, 138, 'CM'],
      [176, 34, 'RW'], [172, 90, 'ST'], [176, 146, 'LW']
    ]
  },
  '9v9': {
    label: '9v9 · Club Pro Stadium (18 Players)',
    dims: '72m × 48m',
    tactic: '3-4-1 Diamond',
    home: [
      [20, 90, 'GK'],
      [62, 40, 'LCB'], [62, 90, 'CB'], [62, 140, 'RCB'],
      [112, 32, 'LM'], [112, 70, 'CM'], [112, 110, 'CM'], [112, 148, 'RM'],
      [148, 90, 'ST']
    ],
    away: [
      [300, 90, 'GK'],
      [258, 40, 'RCB'], [258, 90, 'CB'], [258, 140, 'LCB'],
      [208, 32, 'RM'], [208, 70, 'CM'], [208, 110, 'CM'], [208, 148, 'LM'],
      [172, 90, 'ST']
    ]
  },
  '7v7': {
    label: '7v7 · Compact Turf (14 Players)',
    dims: '55m × 36m',
    tactic: '2-3-1 Fast',
    home: [
      [22, 90, 'GK'], [68, 52, 'DEF'], [68, 128, 'DEF'],
      [112, 36, 'LM'], [112, 90, 'CM'], [112, 144, 'RM'], [146, 90, 'ST']
    ],
    away: [
      [298, 90, 'GK'], [252, 52, 'DEF'], [252, 128, 'DEF'],
      [208, 36, 'RM'], [208, 90, 'CM'], [208, 144, 'LM'], [174, 90, 'ST']
    ]
  },
  '5v5': {
    label: '5v5 · Futsal Arena (10 Players)',
    dims: '40m × 22m',
    tactic: '2-2 Indoor',
    home: [[24, 90, 'GK'], [72, 55, 'FIX'], [72, 125, 'FIX'], [122, 60, 'ALA'], [122, 120, 'PIV']],
    away: [[296, 90, 'GK'], [248, 55, 'FIX'], [248, 125, 'FIX'], [198, 60, 'PIV'], [198, 120, 'ALA']]
  }
};

const HOTSPOTS_360 = [
  { id: 'floodlights', angle: 28, y: 24, title: 'Pro LED Floodlights', detail: '1,200 lux anti-glare night stadium lighting for broadcast-clear evening matches.' },
  { id: 'turf', angle: 112, y: 66, title: 'FIFA Quality Pro Turf', detail: 'Shock-absorbing 55mm hybrid artificial turf with rubber infill and drainage.' },
  { id: 'bench', angle: 205, y: 58, title: 'Covered Team Dugouts', detail: 'Shaded benches with cold drinking water, ice coolers, and live tactical board.' },
  { id: 'tunnel', angle: 295, y: 48, title: 'Players Tunnel & Lockers', detail: 'Air-conditioned changing rooms, hot showers, first-aid station, and Match Café.' }
];

const CAMERA_PRESETS = [
  { id: 'broadcast', label: 'Broadcast', tilt: 50, yaw: 0, zoom: 1 },
  { id: 'corner', label: 'Corner 3D', tilt: 56, yaw: -22, zoom: 1.08 },
  { id: 'aerial', label: 'Aerial', tilt: 28, yaw: 0, zoom: 0.96 },
  { id: 'sideline', label: 'Sideline', tilt: 62, yaw: 18, zoom: 1.12 }
];

function normalizeKind(kind) {
  const s = String(kind || '9v9').toLowerCase();
  if (s.includes('11')) return '11v11';
  if (s.includes('7')) return '7v7';
  if (s.includes('5')) return '5v5';
  return '9v9';
}

function PitchSvg({ formation, is3D, showRoles = false }) {
  return (
    <svg viewBox="0 0 320 180" className="w-full h-auto rounded-xl select-none" role="img" aria-label={formation.label}>
      <defs>
        <linearGradient id="turfBase" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#065f46" />
          <stop offset="50%" stopColor="#059669" />
          <stop offset="100%" stopColor="#064e3b" />
        </linearGradient>
        <radialGradient id="stadiumGlow" cx="50%" cy="50%" r="55%">
          <stop offset="0%" stopColor="#34d399" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#022c22" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Outer Track Apron */}
      <rect x="0" y="0" width="320" height="180" rx="10" fill="url(#turfBase)" />
      {/* Mow Stripes */}
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
        <rect key={i} x={i * 40} y="0" width="20" height="180" fill="rgba(255,255,255,0.05)" />
      ))}
      <rect x="0" y="0" width="320" height="180" rx="10" fill="url(#stadiumGlow)" />

      {/* Field Markings */}
      <rect x="10" y="10" width="300" height="160" rx="4" fill="none" stroke="rgba(255,255,255,0.8)" strokeWidth="1.6" />
      <line x1="160" y1="10" x2="160" y2="170" stroke="rgba(255,255,255,0.68)" strokeWidth="1.5" />
      <circle cx="160" cy="90" r="24" fill="none" stroke="rgba(255,255,255,0.68)" strokeWidth="1.5" />
      <circle cx="160" cy="90" r="3" fill="#a7f3d0" />

      {/* Penalty Boxes & Arcs */}
      <rect x="10" y="42" width="44" height="96" fill="none" stroke="rgba(255,255,255,0.68)" strokeWidth="1.5" />
      <rect x="10" y="64" width="16" height="52" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="1.2" />
      <circle cx="42" cy="90" r="1.8" fill="#fff" />
      <rect x="266" y="42" width="44" height="96" fill="none" stroke="rgba(255,255,255,0.68)" strokeWidth="1.5" />
      <rect x="294" y="64" width="16" height="52" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="1.2" />
      <circle cx="278" cy="90" r="1.8" fill="#fff" />

      {/* Corner Arcs */}
      <path d="M 10 16 A 6 6 0 0 0 16 10" fill="none" stroke="rgba(255,255,255,0.6)" strokeWidth="1.2" />
      <path d="M 304 10 A 6 6 0 0 0 310 16" fill="none" stroke="rgba(255,255,255,0.6)" strokeWidth="1.2" />
      <path d="M 10 164 A 6 6 0 0 1 16 170" fill="none" stroke="rgba(255,255,255,0.6)" strokeWidth="1.2" />
      <path d="M 304 170 A 6 6 0 0 1 310 164" fill="none" stroke="rgba(255,255,255,0.6)" strokeWidth="1.2" />

      {/* 3D Goals with Netting */}
      <rect x="3" y="74" width="7" height="32" fill="rgba(255,255,255,0.28)" stroke="#fff" strokeWidth="1.3" />
      <rect x="310" y="74" width="7" height="32" fill="rgba(255,255,255,0.28)" stroke="#fff" strokeWidth="1.3" />

      {/* Ball at center spot */}
      <circle cx="160" cy="90" r="3.2" fill="#ffffff" stroke="#0f172a" strokeWidth="0.9" />

      {/* Home Team (Emerald) */}
      {formation.home.map(([cx, cy, role], idx) => (
        <g key={`h-${idx}`}>
          {is3D && <ellipse cx={cx} cy={cy + 3.5} rx="6.5" ry="3.2" fill="rgba(0,0,0,0.48)" />}
          <circle cx={cx} cy={cy} r="6.4" fill="#34d399" stroke="#04120c" strokeWidth="1.3" />
          <text x={cx} y={cy + 2.5} textAnchor="middle" fontSize="6.5" fontWeight="900" fill="#04120c">{idx + 1}</text>
          {showRoles && (
            <text x={cx} y={cy + 13} textAnchor="middle" fontSize="5" fontWeight="800" fill="#d1fae5">{role}</text>
          )}
        </g>
      ))}

      {/* Away Team (Electric Orange) */}
      {formation.away.map(([cx, cy, role], idx) => (
        <g key={`a-${idx}`}>
          {is3D && <ellipse cx={cx} cy={cy + 3.5} rx="6.5" ry="3.2" fill="rgba(0,0,0,0.48)" />}
          <circle cx={cx} cy={cy} r="6.4" fill="#ff6b2c" stroke="#04120c" strokeWidth="1.3" />
          <text x={cx} y={cy + 2.5} textAnchor="middle" fontSize="6.5" fontWeight="900" fill="#fff">{idx + 1}</text>
          {showRoles && (
            <text x={cx} y={cy + 13} textAnchor="middle" fontSize="5" fontWeight="800" fill="#fed7aa">{role}</text>
          )}
        </g>
      ))}
    </svg>
  );
}

export function MiniPitch({
  label = 'Sunny Stadium',
  kind = '9v9',
  image = '',
  panorama360 = '',
  size = 'compact', // 'compact' | 'showcase'
  allowFormatSwitch = false,
  defaultMode = '3d'
}) {
  const [activeKind, setActiveKind] = useState(normalizeKind(kind));
  const [mode, setMode] = useState(defaultMode); // '2d' | '3d' | '360'
  const [yaw, setYaw] = useState(0);
  const [tilt, setTilt] = useState(50);
  const [zoom, setZoom] = useState(1);
  const [autoSpin, setAutoSpin] = useState(true);
  const [activeHotspot, setActiveHotspot] = useState(null);
  const [fullscreen, setFullscreen] = useState(false);
  const dragRef = useRef({ active: false, startX: 0, startY: 0, startYaw: 0, startTilt: 50 });

  useEffect(() => {
    setActiveKind(normalizeKind(kind));
  }, [kind]);

  useEffect(() => {
    if (!fullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => { if (e.key === 'Escape') setFullscreen(false); };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [fullscreen]);

  const formation = FORMATIONS[activeKind] || FORMATIONS['9v9'];
  const isLarge = size === 'showcase' || fullscreen;

  useEffect(() => {
    if (!autoSpin) return;
    if (mode === '360') {
      const id = setInterval(() => setYaw((y) => (y + 0.55) % 360), 30);
      return () => clearInterval(id);
    }
    if (mode === '3d' && isLarge) {
      const id = setInterval(() => setYaw((y) => (y + 0.28) % 360), 35);
      return () => clearInterval(id);
    }
  }, [mode, autoSpin, isLarge]);

  const onPointerDown = (e) => {
    setAutoSpin(false);
    dragRef.current = { active: true, startX: e.clientX, startY: e.clientY, startYaw: yaw, startTilt: tilt };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const onPointerMove = (e) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setYaw((dragRef.current.startYaw + dx * 0.45 + 3600) % 360);
    if (mode === '3d') {
      setTilt(Math.max(18, Math.min(68, dragRef.current.startTilt - dy * 0.25)));
    }
  };

  const onPointerUp = () => { dragRef.current.active = false; };

  const panoSrc = isImageSrc(panorama360) ? panorama360 : (isImageSrc(image) ? image : '/assets/stadium-360.jpg');
  const heading = Math.round(((yaw % 360) + 360) % 360);
  const compassDir = heading < 45 || heading >= 315 ? 'N · Floodlight Stand'
    : heading < 135 ? 'E · Center Pitch'
      : heading < 225 ? 'S · Team Bench'
        : 'W · Main Entrance';

  const stageHeight = fullscreen
    ? 'h-[68vh] sm:h-[78vh] min-h-[420px] max-h-[880px]'
    : size === 'showcase'
      ? 'h-[360px] sm:h-[500px] lg:h-[620px] xl:h-[680px]'
      : 'h-[280px] sm:h-[360px] lg:h-[400px]';

  const renderViewport = () => (
    <div className="space-y-3">
      {/* Top Control Bar */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-extrabold text-emerald-300 uppercase tracking-wider">
            {activeKind.toUpperCase()} · {formation.home.length}v{formation.away.length} ({formation.home.length * 2} Players)
          </span>
          {isLarge && (
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/5 border border-slate-700 text-slate-300">
              {formation.dims} · {formation.tactic}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {allowFormatSwitch && (
            <div className="inline-flex rounded-xl bg-slate-950/90 border border-slate-800 p-0.5 text-[11px] font-extrabold">
              {['9v9', '11v11', '7v7', '5v5'].map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setActiveKind(fmt)}
                  className={`px-2.5 py-1 rounded-lg transition ${
                    activeKind === fmt
                      ? 'bg-emerald-500 text-slate-950 shadow'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {fmt}
                </button>
              ))}
            </div>
          )}

          <div className="inline-flex rounded-xl bg-slate-950/90 border border-slate-700/80 p-0.5 text-xs font-extrabold">
            {[
              ['2d', '2D', Layers],
              ['3d', '3D', Box],
              ['360', '360°', Compass]
            ].map(([id, lbl, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setMode(id);
                  setActiveHotspot(null);
                  if (id === '360' || id === '3d') setAutoSpin(true);
                }}
                className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition ${
                  mode === id
                    ? 'bg-gradient-to-r from-indigo-600 to-emerald-500 text-white shadow-lg'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {lbl}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setFullscreen((f) => !f)}
            title={fullscreen ? 'Close Theater View (Esc)' : 'Expand 2D/3D/360° Theater View'}
            className="px-2.5 py-1.5 rounded-xl bg-slate-950/90 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-500 hover:text-slate-950 text-xs font-extrabold flex items-center gap-1.5 transition"
          >
            {fullscreen ? <><X className="w-3.5 h-3.5" /> Close</> : <><Maximize2 className="w-3.5 h-3.5" /> Expand</>}
          </button>
        </div>
      </div>

      {/* 2D TACTICAL VIEW */}
      {mode === '2d' && (
        <div className={`relative rounded-2xl overflow-hidden border border-emerald-500/35 bg-[#041812] ${isLarge ? 'p-4 sm:p-6' : 'p-1.5'}`}>
          <div className={isLarge ? 'max-w-3xl mx-auto' : ''}>
            <PitchSvg formation={formation} is3D={false} showRoles={isLarge} />
          </div>
          {isLarge && (
            <div className="mt-3 flex items-center justify-between flex-wrap gap-2 text-xs font-bold text-slate-300">
              <div className="flex items-center gap-4">
                <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-emerald-400 inline-block" /> Home XI ({formation.home.length})</span>
                <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-[#ff6b2c] inline-block" /> Away XI ({formation.away.length})</span>
              </div>
              <span className="text-emerald-300">2D Tactical Blueprint · {formation.dims}</span>
            </div>
          )}
        </div>
      )}

      {/* 3D INTERACTIVE STADIUM STAGE */}
      {mode === '3d' && (
        <div
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          className={`relative ${stageHeight} rounded-2xl overflow-hidden bg-gradient-to-b from-[#040915] via-[#08172b] to-[#041e16] border border-emerald-500/35 grid place-items-center cursor-grab active:cursor-grabbing select-none touch-none`}
          style={{ perspective: isLarge ? '1200px' : '850px' }}
        >
          {/* Stadium Night Sky & 4 Floodlight Towers */}
          <div className="absolute -top-8 left-6 w-36 h-36 rounded-full bg-emerald-400/25 blur-3xl pointer-events-none" />
          <div className="absolute -top-8 right-6 w-36 h-36 rounded-full bg-indigo-400/25 blur-3xl pointer-events-none" />
          <div className="absolute top-3 left-4 w-2 h-2 rounded-full bg-white shadow-[0_0_24px_8px_rgba(167,243,208,0.85)] pointer-events-none" />
          <div className="absolute top-3 right-4 w-2 h-2 rounded-full bg-white shadow-[0_0_24px_8px_rgba(165,180,252,0.85)] pointer-events-none" />

          {/* Top 3D Camera Presets HUD */}
          <div className="absolute top-2.5 inset-x-3 z-10 flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              {isLarge && CAMERA_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setAutoSpin(false);
                    setTilt(p.tilt);
                    setYaw(p.yaw);
                    setZoom(p.zoom);
                  }}
                  className="px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-black/65 hover:bg-emerald-500/25 border border-slate-700 hover:border-emerald-400/60 text-slate-200 backdrop-blur transition"
                >
                  {p.label}
                </button>
              ))}
              {!isLarge && (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-black/65 text-emerald-300 border border-emerald-500/30">
                  3D Interactive Arena
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {isLarge && (
                <>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setZoom((z) => Math.max(0.75, +(z - 0.1).toFixed(2))); }}
                    className="p-1.5 rounded-full bg-black/65 border border-slate-700 text-slate-200 hover:text-white"
                    aria-label="Zoom out"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setZoom((z) => Math.min(1.35, +(z + 0.1).toFixed(2))); }}
                    className="p-1.5 rounded-full bg-black/65 border border-slate-700 text-slate-200 hover:text-white"
                    aria-label="Zoom in"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setAutoSpin((s) => !s); }}
                className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold backdrop-blur border flex items-center gap-1 ${
                  autoSpin ? 'bg-indigo-600/80 border-indigo-400 text-white' : 'bg-black/65 border-slate-700 text-slate-300'
                }`}
              >
                <RotateCw className={`w-3 h-3 ${autoSpin ? 'animate-spin' : ''}`} /> {autoSpin ? 'Orbit' : 'Manual'}
              </button>
            </div>
          </div>

          {/* 3D Extruded Stadium Pitch */}
          <div
            className={`${isLarge ? 'w-[76%] max-w-[660px]' : 'w-[86%]'} transition-transform duration-75 relative`}
            style={{
              transform: `scale(${zoom}) rotateX(${tilt}deg) rotateZ(${Math.sin((yaw * Math.PI) / 180) * 28}deg)`,
              transformStyle: 'preserve-3d',
              boxShadow: '0 34px 48px rgba(0,0,0,0.82), 0 12px 0 #022c22, 0 14px 0 rgba(16,185,129,0.4)'
            }}
          >
            {/* Stadium Perimeter Advertising Board Rim */}
            <div className="p-1.5 rounded-2xl bg-gradient-to-b from-slate-800 via-emerald-950 to-slate-950 border-2 border-emerald-400/50">
              <PitchSvg formation={formation} is3D showRoles={isLarge} />
            </div>
          </div>

          {/* Bottom 3D Controls */}
          <div className="absolute bottom-2.5 inset-x-3 flex items-center justify-between text-[11px] font-bold text-slate-300 gap-2">
            <span className="px-2.5 py-1 rounded-full bg-black/65 backdrop-blur border border-white/10">
              ↔ Drag to rotate & tilt 3D pitch
            </span>
            <div className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-black/65 backdrop-blur border border-white/10">
              <span className="text-[10px] text-slate-400">Angle {Math.round(tilt)}°</span>
              <input
                type="range"
                min="18"
                max="68"
                value={tilt}
                onPointerDown={(e) => e.stopPropagation()}
                onChange={(e) => { setAutoSpin(false); setTilt(Number(e.target.value)); }}
                aria-label="3D Camera Tilt"
                className="w-20 accent-emerald-400"
              />
            </div>
          </div>
        </div>
      )}

      {/* 360° TRUE WEBGL SPHERICAL VR STADIUM TOUR */}
      {mode === '360' && (
        <Panorama360 src={panoSrc} label={label} heightClass={stageHeight} isLarge={isLarge} />
      )}

      {/* Footer Info Strip */}
      <div className="flex items-center justify-between text-xs pt-0.5 flex-wrap gap-2">
        <span className="text-slate-400">{formation.label}</span>
        <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold">
          2D · 3D · 360° Live Tour
        </span>
      </div>
    </div>
  );

  return (
    <>
      <div className={`rounded-2xl ${size === 'showcase' ? 'p-4 sm:p-5' : 'p-3'} bg-gradient-to-b from-[#0b1b29] to-[#06101b] border border-emerald-500/35 shadow-inner`}>
        {renderViewport()}
      </div>

      {/* Framed Theater View 2D / 3D / 360° Portal (large cinema scale) */}
      {fullscreen && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[9999] bg-black/85 backdrop-blur-md grid place-items-center p-3 sm:p-6 overflow-y-auto"
          onClick={() => setFullscreen(false)}
        >
          <div
            className="w-full max-w-[95vw] xl:max-w-[1680px] rounded-3xl p-4 sm:p-6 bg-gradient-to-b from-[#0b1829] to-[#050b16] border border-emerald-500/45 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {renderViewport()}
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

export function CountdownTimer({ targetDate }) {
  const calc = () => {
    const diff = Math.max(0, new Date(targetDate).getTime() - Date.now());
    return {
      d: Math.floor(diff / 86_400_000),
      h: Math.floor((diff % 86_400_000) / 3_600_000),
      m: Math.floor((diff % 3_600_000) / 60_000),
      s: Math.floor((diff % 60_000) / 1000)
    };
  };
  const [time, setTime] = useState(calc);

  useEffect(() => {
    const id = setInterval(() => setTime(calc()), 1000);
    return () => clearInterval(id);
  }, [targetDate]);

  return (
    <div className="grid grid-cols-4 gap-2 my-3">
      {[['Days', time.d], ['Hrs', time.h], ['Min', time.m], ['Sec', time.s]].map(([lbl, val]) => (
        <div key={lbl} className="text-center py-2.5 px-1 rounded-xl bg-[#060b14]/80 border border-emerald-500/25">
          <div className="text-xl font-black text-emerald-400 tabular">{String(val).padStart(2, '0')}</div>
          <div className="text-[10px] uppercase tracking-wider text-slate-400">{lbl}</div>
        </div>
      ))}
    </div>
  );
}
