import React, { useState } from 'react';
import { Upload, X, Crop } from 'lucide-react';
import { ImageCropModal } from './ImageCropModal.jsx';

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      reject(new Error('Choose a JPG, PNG or WebP image.'));
      return;
    }
    if (file.size > 18 * 1024 * 1024) {
      reject(new Error('Choose an image smaller than 18 MB.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Image could not be opened.'));
    reader.readAsDataURL(file);
  });
}

function inferAspect(label = '', panorama = false, explicit = '') {
  if (explicit) return explicit;
  if (panorama) return '2:1';
  const low = String(label || '').toLowerCase();
  if (low.includes('player') || low.includes('portrait')) return '3:4';
  if (low.includes('cover') || low.includes('stadium') || low.includes('banner')) return '16:9';
  return '1:1';
}

export function isImageSrc(val) {
  const s = String(val || '');
  return s.startsWith('data:image/') || /^https?:\/\//i.test(s) || s.startsWith('/');
}

export function MediaThumb({ value, fallback = '⚽', className = 'w-12 h-12 rounded-xl object-cover' }) {
  if (isImageSrc(value)) return <img src={value} alt="" className={className} />;
  return <span className="text-2xl">{value || fallback}</span>;
}

export function ImagePicker({ label = 'Image / Photo', value, onChange, fallback = '🖼️', panorama = false, aspect = '' }) {
  const [err, setErr] = useState('');
  const [cropSrc, setCropSrc] = useState(null);

  const defaultAspect = inferAspect(label, panorama, aspect);

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr('');
    try {
      const rawUrl = await readFileAsDataUrl(file);
      setCropSrc(rawUrl);
    } catch (error) {
      setErr(error.message);
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-slate-300">{label}</span>
        {value && (
          <button type="button" onClick={() => onChange('')} className="text-[11px] font-bold text-red-400 hover:underline flex items-center gap-1">
            <X className="w-3 h-3" /> Remove
          </button>
        )}
      </div>

      <div className="flex items-center gap-3 p-3 rounded-2xl bg-slate-900 border border-slate-700/80">
        <div className="w-16 h-16 rounded-xl bg-slate-800 grid place-items-center overflow-hidden shrink-0">
          <MediaThumb value={value} fallback={fallback} className="w-full h-full object-cover" />
        </div>
        <div className="flex-1 space-y-2 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-xs font-bold cursor-pointer transition">
              <Upload className="w-3.5 h-3.5" /> Upload & Crop Photo
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={onFile} className="hidden" />
            </label>
            {isImageSrc(value) && (
              <button
                type="button"
                onClick={() => setCropSrc(value)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-indigo-500/20 hover:bg-indigo-500/35 border border-indigo-400/40 text-indigo-200 text-xs font-bold transition"
                title="Re-crop current image"
              >
                <Crop className="w-3.5 h-3.5" /> Crop
              </button>
            )}
          </div>
          <input
            value={isImageSrc(value) && String(value).startsWith('data:') ? '' : (value || '')}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Or paste image URL / emoji (e.g. ⚽, 👕)"
            className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs outline-none focus:border-emerald-500"
          />
        </div>
      </div>
      {err && <p className="text-xs text-red-400 font-bold">{err}</p>}

      {cropSrc && (
        <ImageCropModal
          src={cropSrc}
          title={`Crop · ${label}`}
          defaultAspect={defaultAspect}
          panorama={panorama}
          onCancel={() => setCropSrc(null)}
          onComplete={(croppedDataUrl) => {
            onChange(croppedDataUrl);
            setCropSrc(null);
          }}
        />
      )}
    </div>
  );
}
