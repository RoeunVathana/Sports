import React, { useEffect, useRef, useState } from 'react';
import { RotateCw, ZoomIn, ZoomOut, MapPin, Sparkles, X, Eye } from 'lucide-react';

const VERT_SRC = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

// True spherical ray-cast 360° camera shader with smooth seam cross-fade,
// natural twilight zenith sky, and deep emerald nadir turf blending.
const FRAG_SRC = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uRes;
uniform float uYaw;
uniform float uPitch;
uniform float uFov;

const float PI = 3.14159265359;

vec3 sampleSeamless(float u, float v) {
  // Smooth 6% cosine cross-fade across wrap seam so there is NEVER a hard cut or mirror butterfly
  float uWrap = fract(u);
  float edge = 0.06;
  // Map inner image region slightly cropped away from edges for cleanest continuity
  float uInner = 0.02 + uWrap * 0.96;
  vec3 cMain = texture2D(uTex, vec2(uInner, clamp(v, 0.01, 0.99))).rgb;

  if (uWrap < edge) {
    float t = smoothstep(0.0, edge, uWrap);
    float uAlt = 0.98 - (edge - uWrap) * 0.96;
    vec3 cAlt = texture2D(uTex, vec2(uAlt, clamp(v, 0.01, 0.99))).rgb;
    return mix(mix(cAlt, cMain, 0.5), cMain, t);
  }
  if (uWrap > 1.0 - edge) {
    float t = smoothstep(1.0, 1.0 - edge, uWrap);
    float uAlt = 0.02 + (uWrap - (1.0 - edge)) * 0.96;
    vec3 cAlt = texture2D(uTex, vec2(uAlt, clamp(v, 0.01, 0.99))).rgb;
    return mix(mix(cAlt, cMain, 0.5), cMain, t);
  }
  return cMain;
}

void main() {
  vec2 ndc = (vUv * 2.0 - 1.0);
  float aspect = uRes.x / max(uRes.y, 1.0);
  float tanHalf = tan(radians(uFov) * 0.5);

  // Local camera ray (forward = +Z, right = +X, up = +Y)
  vec3 ray = normalize(vec3(ndc.x * aspect * tanHalf, ndc.y * tanHalf, 1.0));

  // Apply vertical pitch rotation around X
  float cp = cos(uPitch), sp = sin(uPitch);
  vec3 r1 = vec3(ray.x, ray.y * cp - ray.z * sp, ray.y * sp + ray.z * cp);

  // Apply horizontal yaw rotation around Y
  float cy = cos(uYaw), sy = sin(uYaw);
  vec3 dir = vec3(r1.x * cy + r1.z * sy, r1.y, -r1.x * sy + r1.z * cy);

  float lon = atan(dir.x, dir.z); // -PI..PI
  float lat = asin(clamp(dir.y, -1.0, 1.0)); // -PI/2..PI/2

  float u = lon / (2.0 * PI) + 0.5;
  // Map vertical latitude nicely to the 16:9 panoramic horizon band (-34deg .. +34deg)
  float v = 0.5 - (lat / radians(74.0));

  vec3 col = sampleSeamless(u, v);

  // Blend smoothly into deep starry twilight sky when looking high up
  if (v < 0.08) {
    float skyMix = smoothstep(0.08, -0.22, v);
    vec3 zenith = mix(vec3(0.03, 0.08, 0.19), vec3(0.015, 0.035, 0.095), smoothstep(-0.05, -0.5, v));
    col = mix(col, zenith, skyMix);
  }

  // Blend smoothly into rich floodlit turf color when looking straight down at feet
  if (v > 0.92) {
    float grassMix = smoothstep(0.92, 1.24, v);
    float stripe = 0.94 + 0.06 * sin(lon * 24.0);
    vec3 turf = vec3(0.14, 0.33, 0.11) * stripe;
    col = mix(col, turf, grassMix);
  }

  // Subtle broadcast color grade + gentle edge vignette
  col = pow(max(col, 0.0), vec3(0.96)) * 1.04;
  float vig = 1.0 - dot(ndc * 0.42, ndc * 0.42) * 0.25;
  gl_FragColor = vec4(col * vig, 1.0);
}
`;

const TOUR_STOPS = [
  { id: 'center', label: 'Center Circle', yaw: 0, pitch: -4, fov: 76 },
  { id: 'lights', label: 'Floodlights', yaw: 34, pitch: 14, fov: 72 },
  { id: 'goal', label: 'North Goal', yaw: -68, pitch: -5, fov: 68 },
  { id: 'dugout', label: 'VIP Dugout', yaw: 148, pitch: -3, fov: 74 },
  { id: 'wide', label: 'Wide Bowl', yaw: 0, pitch: 4, fov: 96 }
];

const SPHERICAL_HOTSPOTS = [
  { id: 'floodlights', lon: 28, lat: 17, title: 'Pro LED Floodlights', detail: '1,200 lux anti-glare stadium roof floodlights for broadcast-clear night games.' },
  { id: 'turf', lon: -14, lat: -15, title: 'FIFA Quality Pro Turf', detail: '55mm hybrid shock-absorbing grass with crisp center circle and drainage.' },
  { id: 'goal', lon: -66, lat: -3, title: 'Pro 9v9 / 11v11 Goal Box', detail: 'Reinforced pro aluminum goals with high-visibility penalty markings.' },
  { id: 'dugout', lon: 152, lat: -2, title: 'VIP Glass Dugouts & Tunnel', detail: 'Shaded team benches, cold water coolers, locker rooms, and Match Café.' }
];

function projectHotspot(lonDeg, latDeg, yawRad, pitchRad, fovDeg, width, height) {
  const lon = (lonDeg * Math.PI) / 180;
  const lat = (latDeg * Math.PI) / 180;
  // World unit vector
  const wx = Math.cos(lat) * Math.sin(lon);
  const wy = Math.sin(lat);
  const wz = Math.cos(lat) * Math.cos(lon);

  // Inverse yaw
  const cy = Math.cos(-yawRad), sy = Math.sin(-yawRad);
  const x1 = wx * cy + wz * sy;
  const y1 = wy;
  const z1 = -wx * sy + wz * cy;

  // Inverse pitch
  const cp = Math.cos(-pitchRad), sp = sinSafe(-pitchRad);
  const cx = x1;
  const cy2 = y1 * cp - z1 * sp;
  const cz = y1 * sp + z1 * cp;

  if (cz <= 0.15) return null; // behind camera
  const aspect = width / Math.max(height, 1);
  const tanHalf = Math.tan(((fovDeg * Math.PI) / 180) * 0.5);
  const ndcX = cx / (cz * tanHalf * aspect);
  const ndcY = cy2 / (cz * tanHalf);
  if (Math.abs(ndcX) > 1.05 || Math.abs(ndcY) > 1.05) return null;
  return { x: (ndcX * 0.5 + 0.5) * 100, y: (1 - (ndcY * 0.5 + 0.5)) * 100 };
}

function sinSafe(v) { return Math.sin(v); }

export function Panorama360({ src, label = 'Sunny Stadium 9v9', heightClass = 'h-56', isLarge = false }) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const stateRef = useRef({
    yaw: 0,
    pitch: -0.06,
    fov: 78,
    velYaw: 0,
    velPitch: 0,
    target: null,
    autoSpin: true,
    dragging: false,
    lastX: 0,
    lastY: 0
  });
  const [hud, setHud] = useState({ heading: 0, pitchDeg: -3, fov: 78, autoSpin: true, pins: [] });
  const [activeStop, setActiveStop] = useState('center');
  const [activeHotspot, setActiveHotspot] = useState(null);
  const [webglOk, setWebglOk] = useState(true);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl', { antialias: true, powerPreference: 'high-performance' });
    if (!gl) { setWebglOk(false); return; }

    const compile = (type, source) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, source);
      gl.compileShader(sh);
      return sh;
    };

    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT_SRC));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG_SRC));
    gl.linkProgram(prog);
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    // 1x1 dark placeholder before image loads
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([8, 18, 34, 255]));

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    };
    img.src = src;

    const uRes = gl.getUniformLocation(prog, 'uRes');
    const uYaw = gl.getUniformLocation(prog, 'uYaw');
    const uPitch = gl.getUniformLocation(prog, 'uPitch');
    const uFov = gl.getUniformLocation(prog, 'uFov');

    let raf = 0;
    let frameCount = 0;
    const render = () => {
      const st = stateRef.current;
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(rect.width * dpr));
      const h = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      if (st.target) {
        const dy = Math.atan2(Math.sin(st.target.yaw - st.yaw), Math.cos(st.target.yaw - st.yaw));
        st.yaw += dy * 0.1;
        st.pitch += (st.target.pitch - st.pitch) * 0.1;
        st.fov += (st.target.fov - st.fov) * 0.1;
        if (Math.abs(dy) < 0.004 && Math.abs(st.target.pitch - st.pitch) < 0.004 && Math.abs(st.target.fov - st.fov) < 0.2) {
          st.target = null;
        }
      } else if (!st.dragging) {
        if (st.autoSpin) {
          st.yaw += 0.0026;
        } else {
          st.yaw += st.velYaw;
          st.pitch = Math.max(-0.62, Math.min(0.68, st.pitch + st.velPitch));
          st.velYaw *= 0.92;
          st.velPitch *= 0.92;
        }
      }

      gl.viewport(0, 0, w, h);
      gl.uniform2f(uRes, w, h);
      gl.uniform1f(uYaw, st.yaw);
      gl.uniform1f(uPitch, st.pitch);
      gl.uniform1f(uFov, st.fov);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      frameCount += 1;
      if (frameCount % 2 === 0) {
        const deg = Math.round((((st.yaw * 180) / Math.PI) % 360 + 360) % 360);
        const pins = SPHERICAL_HOTSPOTS.map((hp) => {
          const p = projectHotspot(hp.lon, hp.lat, st.yaw, st.pitch, st.fov, rect.width, rect.height);
          return p ? { ...hp, x: p.x, y: p.y } : null;
        }).filter(Boolean);
        setHud({
          heading: deg,
          pitchDeg: Math.round((st.pitch * 180) / Math.PI),
          fov: Math.round(st.fov),
          autoSpin: st.autoSpin,
          pins
        });
      }

      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [src]);

  const onPointerDown = (e) => {
    const st = stateRef.current;
    st.dragging = true;
    st.autoSpin = false;
    st.target = null;
    st.velYaw = 0;
    st.velPitch = 0;
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const onPointerMove = (e) => {
    const st = stateRef.current;
    if (!st.dragging) return;
    const dx = e.clientX - st.lastX;
    const dy = e.clientY - st.lastY;
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    const sens = 0.0042 * (st.fov / 78);
    st.velYaw = -dx * sens;
    st.velPitch = dy * sens;
    st.yaw += st.velYaw;
    st.pitch = Math.max(-0.62, Math.min(0.68, st.pitch + st.velPitch));
  };

  const onPointerUp = () => { stateRef.current.dragging = false; };

  const onWheel = (e) => {
    e.preventDefault();
    const st = stateRef.current;
    st.target = null;
    st.fov = Math.max(46, Math.min(104, st.fov + e.deltaY * 0.04));
  };

  const flyTo = (stop) => {
    setActiveStop(stop.id);
    setActiveHotspot(null);
    stateRef.current.autoSpin = false;
    stateRef.current.target = {
      yaw: (stop.yaw * Math.PI) / 180,
      pitch: (stop.pitch * Math.PI) / 180,
      fov: stop.fov
    };
  };

  const adjustFov = (delta) => {
    const st = stateRef.current;
    st.target = null;
    st.fov = Math.max(46, Math.min(104, st.fov + delta));
  };

  const toggleAuto = (e) => {
    e.stopPropagation();
    const st = stateRef.current;
    st.autoSpin = !st.autoSpin;
    st.target = null;
  };

  const compassDir = hud.heading < 45 || hud.heading >= 315 ? 'N · Main Stand'
    : hud.heading < 135 ? 'E · Floodlight End'
      : hud.heading < 225 ? 'S · VIP Dugout'
        : 'W · Goal End';

  return (
    <div
      ref={containerRef}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onWheel={onWheel}
      className={`relative ${heightClass} rounded-2xl overflow-hidden border border-emerald-500/40 bg-[#040914] cursor-grab active:cursor-grabbing select-none touch-none shadow-2xl`}
    >
      {webglOk ? (
        <canvas ref={canvasRef} className="w-full h-full block" />
      ) : (
        <img src={src} alt={label} className="w-full h-full object-cover" />
      )}

      {/* Subtle Top & Bottom Cinematic Vignette for crisp HUD readability */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{ background: 'linear-gradient(180deg, rgba(4,9,20,0.42) 0%, transparent 24%, transparent 74%, rgba(4,9,20,0.78) 100%)' }}
      />

      {/* True 3D-Projected Floating Hotspots */}
      {hud.pins.map((pin) => {
        const isOpen = activeHotspot?.id === pin.id;
        return (
          <button
            key={pin.id}
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              stateRef.current.autoSpin = false;
              setActiveHotspot(isOpen ? null : pin);
            }}
            style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
            className="absolute -translate-x-1/2 -translate-y-1/2 z-10 group"
          >
            <span className="relative flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/75 hover:bg-emerald-400 text-white hover:text-slate-950 border border-emerald-400/70 text-[11px] font-extrabold shadow-xl backdrop-blur-md transition">
              <span className="w-2 h-2 rounded-full bg-emerald-400 group-hover:bg-slate-950 animate-ping absolute -left-0.5 opacity-60" />
              <MapPin className="w-3 h-3 shrink-0 text-emerald-300 group-hover:text-slate-950" />
              <span className={isLarge ? 'inline' : 'hidden sm:inline'}>{pin.title}</span>
            </span>
          </button>
        );
      })}

      {/* Hotspot Detail Popover */}
      {activeHotspot && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute left-1/2 bottom-16 -translate-x-1/2 z-20 w-[90%] max-w-sm p-4 rounded-2xl bg-[#07111f]/95 border border-emerald-400/55 backdrop-blur-xl shadow-2xl space-y-1.5"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-emerald-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> {activeHotspot.title}
            </span>
            <button type="button" onClick={() => setActiveHotspot(null)} className="text-slate-400 hover:text-white">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-xs text-slate-200 leading-relaxed">{activeHotspot.detail}</p>
        </div>
      )}

      {/* Top HUD: Mini-Radar FOV Compass + Zoom & Auto-Tour */}
      <div className="absolute top-3 inset-x-3 z-10 flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-2xl bg-black/70 backdrop-blur-xl border border-emerald-400/35 shadow-lg">
          {/* Mini Rotating Radar Cone */}
          <div className="relative w-7 h-7 rounded-full bg-emerald-950/90 border border-emerald-400/50 grid place-items-center shrink-0">
            <div
              className="w-full h-full rounded-full"
              style={{
                background: 'conic-gradient(from -32deg, rgba(52,211,153,0.75) 0deg 64deg, transparent 64deg 360deg)',
                transform: `rotate(${hud.heading}deg)`
              }}
            />
            <span className="w-1.5 h-1.5 rounded-full bg-white absolute shadow" />
          </div>
          <div className="leading-tight">
            <div className="text-[11px] font-black text-emerald-300 tabular">
              360° VR · {hud.heading}° · {compassDir}
            </div>
            <div className="text-[10px] text-slate-400 font-semibold hidden sm:block">
              Look 360° · Pitch {hud.pitchDeg}° · FOV {hud.fov}°
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => { e.stopPropagation(); adjustFov(10); }}
            className="p-2 rounded-full bg-black/70 hover:bg-emerald-500/25 border border-slate-700 hover:border-emerald-400/60 text-slate-200 backdrop-blur transition"
            aria-label="Zoom out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => { e.stopPropagation(); adjustFov(-10); }}
            className="p-2 rounded-full bg-black/70 hover:bg-emerald-500/25 border border-slate-700 hover:border-emerald-400/60 text-slate-200 backdrop-blur transition"
            aria-label="Zoom in"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={toggleAuto}
            className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold backdrop-blur border flex items-center gap-1.5 transition ${
              hud.autoSpin ? 'bg-indigo-600/90 border-indigo-400 text-white shadow' : 'bg-black/70 border-slate-700 text-slate-200 hover:border-emerald-400/60'
            }`}
          >
            <RotateCw className={`w-3 h-3 ${hud.autoSpin ? 'animate-spin' : ''}`} />
            <span>{hud.autoSpin ? 'Touring' : 'Manual'}</span>
          </button>
        </div>
      </div>

      {/* Bottom Camera Stop Dock + Label */}
      <div className="absolute bottom-3 inset-x-3 z-10 flex items-center justify-between gap-2 flex-wrap">
        {isLarge ? (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="flex items-center gap-1.5 p-1 rounded-full bg-black/75 backdrop-blur-xl border border-white/15 overflow-x-auto max-w-full"
          >
            <span className="pl-2 pr-1 text-[10px] font-black uppercase text-emerald-300 hidden md:inline-flex items-center gap-1">
              <Eye className="w-3 h-3" /> Views:
            </span>
            {TOUR_STOPS.map((stop) => (
              <button
                key={stop.id}
                type="button"
                onClick={(e) => { e.stopPropagation(); flyTo(stop); }}
                className={`px-3 py-1 rounded-full text-[11px] font-extrabold whitespace-nowrap transition ${
                  activeStop === stop.id
                    ? 'bg-emerald-500 text-slate-950 shadow'
                    : 'text-slate-300 hover:text-white hover:bg-white/10'
                }`}
              >
                {stop.label}
              </button>
            ))}
          </div>
        ) : (
          <span className="px-2.5 py-1 rounded-full bg-black/70 backdrop-blur text-[10px] font-bold text-slate-200">
            ↔ Drag any direction (360° + Up/Down)
          </span>
        )}

        <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 backdrop-blur text-[11px] font-extrabold shrink-0">
          {label}
        </span>
      </div>
    </div>
  );
}
