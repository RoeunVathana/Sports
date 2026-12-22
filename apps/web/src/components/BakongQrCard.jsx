import React, { useEffect, useState } from 'react';
import { Copy, Check, Maximize2, X, Send, ExternalLink } from 'lucide-react';
import { api } from '../lib/api.js';
import { useApp } from '../context/AppContext.jsx';

export function BakongQrCard({ amountCents = 0, reference = '', previewSettings = null, compact = false }) {
  const { addToast, t } = useApp();
  const [qrData, setQrData] = useState(null);
  const [copied, setCopied] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);

  useEffect(() => {
    let active = true;
    if (previewSettings) {
      api('/api/v1/bakong/qr', { method: 'POST', body: { amountCents, reference } })
        .then((res) => { if (active) setQrData({ ...res, bakong: { ...res.bakong, ...previewSettings } }); })
        .catch(() => {});
      return () => { active = false; };
    }
    api('/api/v1/bakong/qr', { method: 'POST', body: { amountCents, reference } })
      .then((res) => { if (active) setQrData(res); })
      .catch(() => {});
    return () => { active = false; };
  }, [amountCents, reference, previewSettings?.accountId, previewSettings?.merchantName, previewSettings?.qrImage, previewSettings?.khrRate, previewSettings?.bankName, previewSettings?.telegramUsername, previewSettings?.bakongUrl]);

  const bakong = previewSettings || qrData?.bakong || {
    accountId: 'sunnysport@aba',
    merchantName: 'SUNNY SPORT CLUB',
    bankName: 'ABA · BAKONG',
    khrRate: 4100,
    qrImage: ''
  };

  const amountUsd = (Number(amountCents || 0) / 100).toFixed(2);
  const amountKhr = Math.round((Number(amountCents || 0) / 100) * Number(bakong.khrRate || 4100)).toLocaleString();
  const qrSrc = bakong.qrImage
    ? bakong.qrImage
    : qrData?.payload
      ? `https://api.qrserver.com/v1/create-qr-code/?size=280x280&margin=8&data=${encodeURIComponent(qrData.payload)}`
      : '';

  const copyAccount = async () => {
    try {
      await navigator.clipboard.writeText(bakong.accountId || '');
      setCopied(true);
      addToast(t('Bakong Account ID copied!'), 'success');
      setTimeout(() => setCopied(false), 1800);
    } catch { /* ignore */ }
  };

  return (
    <>
      <div className="rounded-3xl overflow-hidden bg-white text-slate-900 shadow-2xl border border-rose-500/40 max-w-sm mx-auto w-full">
        {/* Official Red KHQR / Bakong Header */}
        <div className="bg-gradient-to-r from-[#e1232e] to-[#c81d25] px-5 py-3.5 text-white flex items-center justify-between gap-2">
          <div>
            <div className="font-black text-lg tracking-wider leading-none">KHQR</div>
            <div className="text-[10px] font-bold opacity-90 mt-0.5 uppercase">{bakong.bankName || 'ABA · BAKONG'}</div>
          </div>
          <button
            type="button"
            onClick={() => setZoomOpen(true)}
            className="px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 text-[11px] font-bold inline-flex items-center gap-1 transition"
          >
            <Maximize2 className="w-3 h-3" /> {t('Zoom')}
          </button>
        </div>

        {/* Merchant + Amount */}
        <div className="px-5 pt-4 pb-3 border-b border-dashed border-slate-200 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-extrabold uppercase text-slate-500 truncate">{bakong.merchantName || 'SUNNY SPORT CLUB'}</div>
            <div className="text-2xl font-black text-slate-900 tabular mt-0.5">${amountUsd}</div>
          </div>
          <div className="text-right shrink-0">
            <div className="text-sm font-black text-[#e1232e] tabular">{amountKhr} ៛</div>
            <div className="text-[10px] font-bold text-slate-500">{t('Scan to Pay')}</div>
          </div>
        </div>

        {/* QR Code */}
        <div className={`px-5 ${compact ? 'py-4' : 'py-5'} flex flex-col items-center gap-3`}>
          <div
            role="button"
            tabIndex={0}
            onClick={() => setZoomOpen(true)}
            onKeyDown={(e) => e.key === 'Enter' && setZoomOpen(true)}
            className="p-2.5 rounded-2xl border-2 border-[#e1232e]/80 bg-white shadow-sm cursor-pointer hover:scale-[1.02] transition"
          >
            {qrSrc ? (
              <img
                src={qrSrc}
                alt="Bakong KHQR"
                className={`${compact ? 'w-44 h-44' : 'w-52 h-52'} object-contain rounded-xl`}
              />
            ) : (
              <div className={`${compact ? 'w-44 h-44' : 'w-52 h-52'} rounded-xl bg-slate-100 grid place-items-center text-xs text-slate-400`}>
                Loading KHQR…
              </div>
            )}
          </div>

          <div className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-100 border border-slate-200 text-xs">
            <div className="min-w-0">
              <div className="text-[10px] font-bold text-slate-500 uppercase">{t('Bakong Account')}</div>
              <div className="font-mono font-extrabold text-slate-900 truncate">{bakong.accountId}</div>
            </div>
            <button
              type="button"
              onClick={copyAccount}
              className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] inline-flex items-center gap-1 shrink-0"
            >
              {copied ? <><Check className="w-3 h-3 text-emerald-400" /> {t('Copied')}</> : <><Copy className="w-3 h-3" /> {t('Copy')}</>}
            </button>
          </div>

          {bakong.bakongUrl && /^https?:\/\//i.test(bakong.bakongUrl) && (
            <a
              href={bakong.bakongUrl}
              target="_blank"
              rel="noreferrer"
              className="w-full py-2.5 px-3 rounded-xl bg-[#e1232e] hover:bg-[#c81d25] text-white font-extrabold text-xs inline-flex items-center justify-center gap-1.5 transition shadow-sm"
            >
              <ExternalLink className="w-3.5 h-3.5" /> {t('Open Bakong Pay Link')}
            </a>
          )}

          {bakong.telegramUsername && (
            <a
              href={`https://t.me/${String(bakong.telegramUsername).replace(/^@+/, '')}`}
              target="_blank"
              rel="noreferrer"
              className="w-full py-2.5 px-3 rounded-xl bg-sky-500 hover:bg-sky-600 text-white font-extrabold text-xs inline-flex items-center justify-center gap-1.5 transition shadow-sm"
            >
              <Send className="w-3.5 h-3.5" /> {t('Send Slip on Telegram')} (@{String(bakong.telegramUsername).replace(/^@+/, '')})
            </a>
          )}
        </div>
      </div>

      {/* Fullscreen QR Zoom Modal */}
      {zoomOpen && (
        <div className="fixed inset-0 z-[70] bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4" onClick={() => setZoomOpen(false)}>
          <div className="w-full max-w-sm rounded-3xl overflow-hidden bg-white text-slate-900 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="bg-[#e1232e] px-5 py-4 text-white flex items-center justify-between">
              <div>
                <div className="font-black text-xl">KHQR · BAKONG</div>
                <div className="text-xs opacity-90">{bakong.merchantName}</div>
              </div>
              <button type="button" onClick={() => setZoomOpen(false)} className="w-8 h-8 rounded-full bg-white/20 grid place-items-center">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 flex flex-col items-center gap-3">
              <div className="text-3xl font-black text-slate-900 tabular">${amountUsd} <span className="text-base text-[#e1232e]">({amountKhr} ៛)</span></div>
              {qrSrc && <img src={qrSrc} alt="Bakong KHQR Large" className="w-72 h-72 object-contain rounded-2xl border-2 border-[#e1232e]" />}
              <div className="text-xs font-mono font-bold text-slate-600">{bakong.accountId}</div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function BakongPayModal({
  open,
  amountCents = 0,
  reference = '',
  onClose,
  onConfirm,
  confirmLabel = 'Confirm Payment',
  busy = false
}) {
  const { t } = useApp();
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[65] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto animate-backdrop"
      onClick={() => !busy && onClose?.()}
    >
      <div
        className="w-full max-w-sm space-y-3 my-auto animate-modal-pop"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-1">
          <span className="text-xs font-black uppercase tracking-wider text-rose-300">
            {t('Bakong KHQR')}
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white grid place-items-center transition"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <BakongQrCard amountCents={amountCents} reference={reference} />

        <div className="flex gap-2.5 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="flex-1 py-3 rounded-full bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm transition"
          >
            {t('Cancel')}
          </button>
          {onConfirm && (
            <button
              type="button"
              disabled={busy}
              onClick={onConfirm}
              className="flex-[1.5] py-3 rounded-full bg-gradient-to-r from-emerald-400 to-emerald-500 hover:brightness-110 text-slate-950 font-black text-sm shadow-glow disabled:opacity-50 transition"
            >
              {busy ? t('Saving…') : confirmLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
