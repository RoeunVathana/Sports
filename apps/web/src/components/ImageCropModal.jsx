import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Crop, RotateCw, ZoomIn, ZoomOut, RotateCcw, Check, X } from 'lucide-react';

const ASPECT_PRESETS = [
  { id: '1:1', label: '1:1 Square', value: 1 },
  { id: '3:4', label: '3:4 Portrait', value: 3 / 4 },
  { id: '4:3', label: '4:3 Card', value: 4 / 3 },
  { id: '16:9', label: '16:9 Wide', value: 16 / 9 },
  { id: '2:1', label: '2:1 360°', value: 2 }
];

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load image for cropping.'));
    img.src = src;
  });
}

function getRotatedCanvas(img, rotationDeg) {
  const rad = ((rotationDeg % 360) * Math.PI) / 180;
  const swap = Math.abs(rotationDeg % 180) === 90;
  const w0 = img.naturalWidth || img.width;
  const h0 = img.naturalHeight || img.height;
  const cw = swap ? h0 : w0;
  const ch = swap ? w0 : h0;
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  ctx.translate(cw / 2, ch / 2);
  ctx.rotate(rad);
  ctx.drawImage(img, -w0 / 2, -h0 / 2);
  return canvas;
}

export function ImageCropModal({
  src,
  title = 'Crop Image Before Saving',
  defaultAspect = '1:1',
  panorama = false,
  maxOutputEdge,
  maxBytes,
  onCancel,
  onComplete
}) {
  const initialPreset = ASPECT_PRESETS.find((p) => p.id === defaultAspect)
    || (panorama ? ASPECT_PRESETS[4] : ASPECT_PRESETS[0]);

  const [aspectId, setAspectId] = useState(initialPreset.id);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [natural, setNatural] = useState({ w: 0, h: 0 });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const imgRef = useRef(null);
  const boxRef = useRef(null);
  const [boxSize, setBoxSize] = useState({ w: 320, h: 320 });
  const dragRef = useRef({ active: false, startX: 0, startY: 0, startOx: 0, startOy: 0 });

  const aspect = ASPECT_PRESETS.find((p) => p.id === aspectId)?.value || 1;

  // Load source image dimensions
  useEffect(() => {
    let alive = true;
    setErr('');
    loadImage(src)
      .then((img) => {
        if (!alive) return;
        imgRef.current = img;
        setNatural({ w: img.naturalWidth || img.width, h: img.naturalHeight || img.height });
        setZoom(1);
        setRotation(0);
        setOffset({ x: 0, y: 0 });
      })
      .catch((e) => alive && setErr(e.message));
    return () => { alive = false; };
  }, [src]);

  // Lock body scroll & Escape to close
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onCancel?.(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  // Measure live crop viewport box
  useEffect(() => {
    const updateSize = () => {
      if (!boxRef.current) return;
      const r = boxRef.current.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setBoxSize({ w: r.width, h: r.height });
    };
    updateSize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateSize) : null;
    if (ro && boxRef.current) ro.observe(boxRef.current);
    window.addEventListener('resize', updateSize);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, [aspectId]);

  const rotatedW = Math.abs(rotation % 180) === 90 ? natural.h : natural.w;
  const rotatedH = Math.abs(rotation % 180) === 90 ? natural.w : natural.h;

  // Compute cover-fit base scale so image always fills crop box at zoom = 1
  const baseScale = rotatedW && rotatedH
    ? Math.max(boxSize.w / rotatedW, boxSize.h / rotatedH)
    : 1;
  const displayW = rotatedW * baseScale * zoom;
  const displayH = rotatedH * baseScale * zoom;

  const clampOffset = (ox, oy, nextZoom = zoom) => {
    const dw = rotatedW * baseScale * nextZoom;
    const dh = rotatedH * baseScale * nextZoom;
    const maxX = Math.max(0, (dw - boxSize.w) / 2);
    const maxY = Math.max(0, (dh - boxSize.h) / 2);
    return {
      x: Math.max(-maxX, Math.min(maxX, ox)),
      y: Math.max(-maxY, Math.min(maxY, oy))
    };
  };

  useEffect(() => {
    setOffset((prev) => clampOffset(prev.x, prev.y, zoom));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom, rotation, aspectId, boxSize.w, boxSize.h]);

  const onPointerDown = (e) => {
    e.preventDefault();
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      startOx: offset.x,
      startOy: offset.y
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const onPointerMove = (e) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setOffset(clampOffset(dragRef.current.startOx + dx, dragRef.current.startOy + dy));
  };

  const onPointerUp = () => { dragRef.current.active = false; };

  const onWheel = (e) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.12 : 0.12;
    setZoom((z) => Math.max(1, Math.min(3.5, Number((z + delta).toFixed(2)))));
  };

  const handleApply = async () => {
    if (!imgRef.current || !rotatedW || !rotatedH) return;
    setBusy(true);
    setErr('');
    try {
      const sourceCanvas = getRotatedCanvas(imgRef.current, rotation);
      const sw = sourceCanvas.width;
      const sh = sourceCanvas.height;

      // Map crop viewport rect back to sourceCanvas pixel coordinates
      const totalScale = baseScale * zoom;
      const cropSrcW = Math.min(sw, boxSize.w / totalScale);
      const cropSrcH = Math.min(sh, boxSize.h / totalScale);
      const centerX = sw / 2 - offset.x / totalScale;
      const centerY = sh / 2 - offset.y / totalScale;
      const sx = Math.max(0, Math.min(sw - cropSrcW, centerX - cropSrcW / 2));
      const sy = Math.max(0, Math.min(sh - cropSrcH, centerY - cropSrcH / 2));

      const edgeList = maxOutputEdge
        ? [maxOutputEdge, Math.round(maxOutputEdge * 0.75)]
        : panorama
          ? [2048, 1600, 1280, 960]
          : [760, 600, 440];
      const byteCap = maxBytes || (panorama ? 2_300_000 : 720_000);

      let resultUrl = '';
      for (const maxEdge of edgeList) {
        const outScale = Math.min(1, maxEdge / Math.max(cropSrcW, cropSrcH));
        const outW = Math.max(1, Math.round(cropSrcW * outScale));
        const outH = Math.max(1, Math.round(cropSrcH * outScale));
        const out = document.createElement('canvas');
        out.width = outW;
        out.height = outH;
        const ctx = out.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(sourceCanvas, sx, sy, cropSrcW, cropSrcH, 0, 0, outW, outH);

        for (const q of [0.9, 0.82, 0.72]) {
          const url = out.toDataURL('image/webp', q);
          if (url.length <= byteCap) {
            resultUrl = url;
            break;
          }
        }
        if (resultUrl) break;
      }

      if (!resultUrl) throw new Error('Cropped image is still too large. Try zooming out or a smaller image.');
      onComplete?.(resultUrl);
    } catch (e) {
      setErr(e.message || 'Could not crop image.');
    } finally {
      setBusy(false);
    }
  };

  // Compute responsive crop frame width/height based on aspect ratio
  const maxStageW = aspect >= 1.7 ? 560 : aspect >= 1.2 ? 480 : aspect < 1 ? 300 : 360;

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] bg-black/85 backdrop-blur-md grid place-items-center p-3 sm:p-6 overflow-y-auto"
      onClick={() => onCancel?.()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-3xl bg-[#0b1325] border border-emerald-500/45 p-5 sm:p-6 space-y-4 shadow-[0_25px_80px_rgba(0,0,0,0.8)]"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 grid place-items-center">
              <Crop className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-black text-base sm:text-lg text-white leading-tight">{title}</h3>
              <p className="text-[11px] text-slate-400">Drag photo to reposition · Scroll or slide to zoom · Rotate if needed</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onCancel?.()}
            className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 grid place-items-center transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Aspect Ratio Selector */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mr-1">Ratio:</span>
          {ASPECT_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setAspectId(p.id)}
              className={`px-3 py-1 rounded-full text-xs font-extrabold transition ${
                aspectId === p.id
                  ? 'bg-emerald-500 text-slate-950 shadow'
                  : 'bg-slate-900 border border-slate-800 text-slate-300 hover:border-emerald-500/50'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Interactive Crop Frame */}
        <div className="w-full rounded-2xl bg-[#050914] border border-slate-800/90 p-4 sm:p-5 flex items-center justify-center">
          <div
            ref={boxRef}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onWheel={onWheel}
            style={{
              width: `min(100%, ${maxStageW}px)`,
              aspectRatio: String(aspect)
            }}
            className="relative overflow-hidden rounded-2xl border-2 border-emerald-400/80 shadow-[0_0_32px_rgba(16,185,129,0.22)] cursor-grab active:cursor-grabbing select-none touch-none bg-slate-950"
          >
            {natural.w > 0 && (
              <img
                src={src}
                alt="Crop preview"
                draggable={false}
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: '50%',
                  width: `${natural.w * baseScale * zoom}px`,
                  height: `${natural.h * baseScale * zoom}px`,
                  maxWidth: 'none',
                  maxHeight: 'none',
                  transform: `translate(-50%, -50%) translate(${offset.x}px, ${offset.y}px) rotate(${rotation}deg)`,
                  transformOrigin: 'center center'
                }}
                className="pointer-events-none select-none"
              />
            )}

            {/* Rule-of-Thirds Grid Overlay */}
            <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
              {Array.from({ length: 9 }).map((_, i) => (
                <div key={i} className="border border-white/15" />
              ))}
            </div>

            {/* Corner Framing Brackets */}
            <span className="pointer-events-none absolute top-2 left-2 w-4 h-4 border-t-2 border-l-2 border-emerald-300 rounded-tl" />
            <span className="pointer-events-none absolute top-2 right-2 w-4 h-4 border-t-2 border-r-2 border-emerald-300 rounded-tr" />
            <span className="pointer-events-none absolute bottom-2 left-2 w-4 h-4 border-b-2 border-l-2 border-emerald-300 rounded-bl" />
            <span className="pointer-events-none absolute bottom-2 right-2 w-4 h-4 border-b-2 border-r-2 border-emerald-300 rounded-br" />
          </div>
        </div>

        {/* Zoom + Rotate Controls */}
        <div className="flex flex-col sm:flex-row items-center gap-3 p-3 rounded-2xl bg-slate-900/80 border border-slate-800">
          <div className="flex-1 w-full flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(1, Number((z - 0.15).toFixed(2))))}
              className="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 grid place-items-center shrink-0"
              title="Zoom out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <input
              type="range"
              min="1"
              max="3.5"
              step="0.02"
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="flex-1 accent-emerald-400 cursor-pointer"
            />
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(3.5, Number((z + 0.15).toFixed(2))))}
              className="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 grid place-items-center shrink-0"
              title="Zoom in"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <span className="w-12 text-right font-mono text-xs font-black text-emerald-400 tabular">
              {Math.round(zoom * 100)}%
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setRotation((r) => (r + 90) % 360)}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-indigo-600 text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              <RotateCw className="w-3.5 h-3.5" /> Rotate 90°
            </button>
            <button
              type="button"
              onClick={() => { setZoom(1); setRotation(0); setOffset({ x: 0, y: 0 }); }}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold inline-flex items-center gap-1 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </button>
          </div>
        </div>

        {err && <p className="text-xs font-bold text-red-400">{err}</p>}

        {/* Footer Buttons */}
        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-800">
          <button
            type="button"
            onClick={() => onCancel?.()}
            className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 transition"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy || !natural.w}
            onClick={handleApply}
            className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:brightness-110 disabled:opacity-40 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 shadow-glow transition"
          >
            <Check className="w-4 h-4" /> {busy ? 'Cropping…' : 'Apply Crop & Use Photo'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
