import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Clock, Lock, Unlock, EyeOff, Eye, Save, X, Calendar, Trash2 } from 'lucide-react';
import { api, hourLabel, isoDate, money } from '../lib/api.js';
import { useApp } from '../context/AppContext.jsx';

export function PitchHoursManagerModal({ pitch, onClose, onSaved }) {
  const { addToast, confirmDialog } = useApp();
  const [date, setDate] = useState(isoDate());
  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [openHour, setOpenHour] = useState(Number(pitch.openHour ?? 8));
  const [closeHour, setCloseHour] = useState(Number(pitch.closeHour ?? 21));
  const [slotHours, setSlotHours] = useState(Number(pitch.slotHours ?? 1));
  const [dayPrice, setDayPrice] = useState(((pitch.dayPriceCents ?? 1000) / 100).toFixed(2));
  const [eveningPrice, setEveningPrice] = useState(((pitch.eveningPriceCents ?? 1500) / 100).toFixed(2));
  const [weekendDayPrice, setWeekendDayPrice] = useState(((pitch.weekendDayPriceCents ?? 1500) / 100).toFixed(2));
  const [weekendEveningPrice, setWeekendEveningPrice] = useState(((pitch.weekendEveningPriceCents ?? 2000) / 100).toFixed(2));
  const [eveningStartHour, setEveningStartHour] = useState(Number(pitch.eveningStartHour ?? 17));
  const [disabledHours, setDisabledHours] = useState(Array.isArray(pitch.disabledHours) ? pitch.disabledHours.map(Number) : []);
  const [customPrices, setCustomPrices] = useState(() => {
    const out = {};
    for (const [k, v] of Object.entries(pitch.customHourPrices || {})) {
      out[k] = (Number(v) / 100).toFixed(2);
    }
    return out;
  });

  const next7Days = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(Date.now() + i * 86_400_000);
      return {
        iso: isoDate(d),
        dayName: d.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase(),
        dayNum: d.getDate(),
        isWeekend: d.getDay() === 0 || d.getDay() === 6
      };
    });
  }, []);

  const loadSlots = async (targetDate = date) => {
    setLoading(true);
    try {
      const res = await api(`/api/pitches/${pitch.id}/slots?date=${targetDate}&includeAdmin=1`);
      setSlots(res.slots || []);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSlots(date);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, pitch.id]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const buildPayload = (overrides = {}) => {
    const customHourPrices = {};
    const cpSrc = overrides.customPrices ?? customPrices;
    for (const [k, v] of Object.entries(cpSrc)) {
      if (v === '' || v === null || v === undefined) continue;
      const n = Number(v);
      if (Number.isFinite(n) && n >= 0) customHourPrices[k] = Math.round(n * 100);
    }
    return {
      openHour: Number(overrides.openHour ?? openHour),
      closeHour: Number(overrides.closeHour ?? closeHour),
      slotHours: Number(overrides.slotHours ?? slotHours),
      dayPriceCents: Math.round(Number(dayPrice || 10) * 100),
      eveningPriceCents: Math.round(Number(eveningPrice || 15) * 100),
      weekendDayPriceCents: Math.round(Number(weekendDayPrice || 15) * 100),
      weekendEveningPriceCents: Math.round(Number(weekendEveningPrice || 20) * 100),
      eveningStartHour: Number(eveningStartHour),
      disabledHours: overrides.disabledHours ?? disabledHours,
      customHourPrices
    };
  };

  const saveAllSettings = async (overrides = {}, silentMsg = 'Pitch hours & prices saved!') => {
    setSaving(true);
    try {
      await api(`/api/pitches/${pitch.id}`, {
        method: 'PATCH',
        body: buildPayload(overrides)
      });
      if (silentMsg) addToast(silentMsg, 'success');
      await loadSlots(date);
      onSaved?.();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleDisableHour = async (hr) => {
    const exists = disabledHours.includes(hr);
    const next = exists ? disabledHours.filter((h) => h !== hr) : [...disabledHours, hr].sort((a, b) => a - b);
    setDisabledHours(next);
    await saveAllSettings(
      { disabledHours: next },
      exists ? `${hourLabel(hr)} re-enabled for booking` : `${hourLabel(hr)} hidden permanently`
    );
  };

  const toggleDateBlock = async (slot) => {
    try {
      const res = await api(`/api/pitches/${pitch.id}/hours/toggle-block`, {
        method: 'POST',
        body: {
          date,
          startHour: slot.hour,
          endHour: slot.endHour,
          kind: 'MAINTENANCE',
          reason: `Closed by Admin for ${date}`
        }
      });
      addToast(
        res.blocked
          ? `Blocked ${hourLabel(slot.hour)} on ${date}`
          : `Unblocked ${hourLabel(slot.hour)} on ${date}`,
        res.blocked ? 'info' : 'success'
      );
      await loadSlots(date);
      onSaved?.();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const freeBookedSlot = async (slot) => {
    if (!slot.bookingId) return;
    const ok = await confirmDialog({
      title: 'Free Booked Slot',
      subtitle: `${hourLabel(slot.hour)} · Booking #${slot.bookingId}`,
      message: `Cancel & delete ${slot.bookingUser || 'customer'}'s booking (#${slot.bookingId}) so this hour becomes available again?`,
      confirmText: 'Free Slot'
    });
    if (!ok) return;
    try {
      await api(`/api/bookings/${slot.bookingId}`, { method: 'DELETE' });
      addToast(`Booking #${slot.bookingId} removed — ${hourLabel(slot.hour)} is open again!`, 'success');
      await loadSlots(date);
      onSaved?.();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[9990] bg-black/80 backdrop-blur-md grid place-items-center p-3 sm:p-6 overflow-y-auto"
      onClick={() => onClose?.()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-3xl bg-[#0a1222] border border-emerald-500/45 p-5 sm:p-6 space-y-5 shadow-[0_25px_90px_rgba(0,0,0,0.85)]"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 grid place-items-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-black text-white leading-tight">
                Manage Hours & Slots · <span className="text-emerald-400">{pitch.name}</span>
              </h2>
              <p className="text-xs text-slate-400">
                Set operating hours, match interval, custom prices per individual hour, or block/hide specific slots.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onClose?.()}
            className="w-9 h-9 rounded-full bg-slate-800 hover:bg-slate-700 grid place-items-center transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Operating Hours & Default Rate Controls */}
        <div className="p-4 rounded-2xl bg-[#111b31] border border-slate-800 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 text-xs">
            <div>
              <label className="text-[10px] font-bold uppercase text-slate-400">Open</label>
              <select
                value={openHour}
                onChange={(e) => setOpenHour(Number(e.target.value))}
                className="mt-1 w-full rounded-xl bg-slate-950 border border-slate-700 px-2 py-2 font-bold"
              >
                {Array.from({ length: 19 }, (_, i) => i + 5).map((h) => (
                  <option key={h} value={h}>{hourLabel(h)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase text-slate-400">Close</label>
              <select
                value={closeHour}
                onChange={(e) => setCloseHour(Number(e.target.value))}
                className="mt-1 w-full rounded-xl bg-slate-950 border border-slate-700 px-2 py-2 font-bold"
              >
                {Array.from({ length: 19 }, (_, i) => i + 6).map((h) => (
                  <option key={h} value={h}>{hourLabel(h)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase text-emerald-300">Interval</label>
              <select
                value={slotHours}
                onChange={(e) => setSlotHours(Number(e.target.value))}
                className="mt-1 w-full rounded-xl bg-slate-950 border border-emerald-500/40 px-2 py-2 font-black text-emerald-300"
              >
                <option value={1}>1h / Slot</option>
                <option value={2}>2h / Slot</option>
                <option value={3}>3h / Slot</option>
              </select>
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase text-amber-300">Night From</label>
              <select
                value={eveningStartHour}
                onChange={(e) => setEveningStartHour(Number(e.target.value))}
                className="mt-1 w-full rounded-xl bg-slate-950 border border-slate-700 px-2 py-2 font-bold text-amber-300"
              >
                {[15, 16, 17, 18, 19, 20].map((h) => (
                  <option key={h} value={h}>{hourLabel(h)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase text-slate-400">Day ($)</label>
              <input type="number" step="0.5" min="0" value={dayPrice} onChange={(e) => setDayPrice(e.target.value)} className="mt-1 w-full rounded-xl bg-slate-950 border border-slate-700 px-2.5 py-2 font-black text-emerald-400" />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase text-slate-400">Night ($)</label>
              <input type="number" step="0.5" min="0" value={eveningPrice} onChange={(e) => setEveningPrice(e.target.value)} className="mt-1 w-full rounded-xl bg-slate-950 border border-slate-700 px-2.5 py-2 font-black text-amber-300" />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase text-slate-400">Wknd Day</label>
              <input type="number" step="0.5" min="0" value={weekendDayPrice} onChange={(e) => setWeekendDayPrice(e.target.value)} className="mt-1 w-full rounded-xl bg-slate-950 border border-slate-700 px-2.5 py-2 font-black text-sky-300" />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase text-slate-400">Wknd Night</label>
              <input type="number" step="0.5" min="0" value={weekendEveningPrice} onChange={(e) => setWeekendEveningPrice(e.target.value)} className="mt-1 w-full rounded-xl bg-slate-950 border border-slate-700 px-2.5 py-2 font-black text-indigo-300" />
            </div>
          </div>

          <div className="flex items-center justify-between flex-wrap gap-2 pt-1">
            <div className="flex items-center gap-2 flex-wrap">
              {disabledHours.length > 0 && (
                <button
                  type="button"
                  onClick={() => { setDisabledHours([]); saveAllSettings({ disabledHours: [] }, 'All hours re-enabled!'); }}
                  className="px-3 py-1.5 rounded-full bg-slate-800 hover:bg-emerald-500/20 border border-slate-700 text-xs font-bold text-slate-200 transition"
                >
                  Re-enable All Hidden Hours ({disabledHours.length})
                </button>
              )}
              {Object.keys(customPrices).length > 0 && (
                <button
                  type="button"
                  onClick={() => { setCustomPrices({}); saveAllSettings({ customPrices: {} }, 'Custom per-hour overrides cleared!'); }}
                  className="px-3 py-1.5 rounded-full bg-slate-800 hover:bg-amber-500/20 border border-slate-700 text-xs font-bold text-amber-300 transition"
                >
                  Reset Custom Slot Prices
                </button>
              )}
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={() => saveAllSettings()}
              className="px-5 py-2 rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 hover:brightness-110 disabled:opacity-50 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 shadow-glow transition"
            >
              <Save className="w-3.5 h-3.5" /> {saving ? 'Saving…' : 'Save Hours & Custom Prices'}
            </button>
          </div>
        </div>

        {/* 7-Day Availability Strip + Date Picker */}
        <div className="space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-300">
              <Calendar className="w-4 h-4 text-emerald-400" /> 7-Day Availability Control
            </div>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-xl bg-[#111b31] border border-slate-700 px-3 py-1.5 text-xs font-bold text-white"
            />
          </div>

          <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
            {next7Days.map((d) => {
              const active = d.iso === date;
              return (
                <button
                  key={d.iso}
                  type="button"
                  onClick={() => setDate(d.iso)}
                  className={`py-2.5 rounded-2xl border text-center transition ${
                    active
                      ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-glow'
                      : 'bg-[#111b31] border-slate-800 hover:border-emerald-500/50 text-slate-200'
                  }`}
                >
                  <div className={`text-[10px] font-black ${active ? 'text-slate-900' : 'text-slate-400'}`}>{d.dayName}</div>
                  <div className="text-lg font-black tabular leading-tight">{d.dayNum}</div>
                  <span className={`inline-block w-1.5 h-1.5 rounded-full mt-0.5 ${active ? 'bg-slate-950' : d.isWeekend ? 'bg-orange-400' : 'bg-emerald-400'}`} />
                </button>
              );
            })}
          </div>
        </div>

        {/* Interactive Hourly Slot Grid */}
        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 animate-pulse">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <div key={n} className="h-32 rounded-2xl bg-[#111b31]" />)}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {slots.map((s) => {
              const isBooked = s.reason === 'booked';
              const isBlocked = s.reason === 'blocked';
              const isDisabled = s.reason === 'disabled' || disabledHours.includes(s.hour);
              const hourKey = String(s.hour);
              const hasCustom = customPrices[hourKey] !== undefined && customPrices[hourKey] !== '';

              return (
                <div
                  key={s.hour}
                  className={`p-3.5 rounded-2xl border transition flex flex-col justify-between gap-2.5 ${
                    isDisabled
                      ? 'bg-slate-950/80 border-slate-800 opacity-75'
                      : isBooked
                        ? 'bg-indigo-950/40 border-indigo-500/45'
                        : isBlocked
                          ? 'bg-orange-950/35 border-orange-500/50'
                          : 'bg-[#102026] border-emerald-500/35 hover:border-emerald-400'
                  }`}
                >
                  {/* Top Time + Status */}
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-black text-sm text-white flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span>{(s.slotHours || 1) > 1 ? `${hourLabel(s.hour)} – ${hourLabel(s.endHour)}` : hourLabel(s.hour)}</span>
                      </div>
                      {isBooked && (
                        <div className="text-[11px] text-indigo-300 font-semibold mt-0.5 truncate">
                          #{s.bookingId} · {s.bookingUser || 'Booked'}
                        </div>
                      )}
                      {isBlocked && (
                        <div className="text-[11px] text-orange-300 font-semibold mt-0.5 truncate">
                          {s.blockReason || 'Blocked for this date'}
                        </div>
                      )}
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase shrink-0 ${
                      isDisabled
                        ? 'bg-slate-800 text-slate-400'
                        : isBooked
                          ? 'bg-indigo-500/25 text-indigo-200'
                          : isBlocked
                            ? 'bg-orange-500/25 text-orange-200'
                            : 'bg-emerald-500/20 text-emerald-300'
                    }`}>
                      {isDisabled ? 'Hidden' : isBooked ? 'Booked' : isBlocked ? 'Blocked' : 'Open'}
                    </span>
                  </div>

                  {/* Per-Hour Custom Price Box */}
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-bold text-slate-400">$</span>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      value={customPrices[hourKey] ?? ''}
                      onChange={(e) => setCustomPrices((prev) => ({ ...prev, [hourKey]: e.target.value }))}
                      placeholder={(s.subtotalCents / 100).toFixed(2)}
                      className={`flex-1 min-w-0 rounded-xl bg-slate-950 border px-2.5 py-1.5 text-xs font-black tabular outline-none ${
                        hasCustom ? 'border-amber-400/70 text-amber-300' : 'border-slate-700 text-emerald-400'
                      }`}
                      title="Leave blank to use default rate, or enter a custom price for this exact hour"
                    />
                    <span className="text-[10px] font-bold text-slate-500 shrink-0">
                      {hasCustom ? 'Custom' : money(s.subtotalCents)}
                    </span>
                  </div>

                  {/* Quick 1-Click Actions */}
                  <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-white/10">
                    {isBooked ? (
                      <button
                        type="button"
                        onClick={() => freeBookedSlot(s)}
                        className="col-span-2 py-1.5 rounded-xl bg-red-600/20 hover:bg-red-600 text-red-200 hover:text-white border border-red-500/35 text-[11px] font-extrabold inline-flex items-center justify-center gap-1 transition"
                      >
                        <Trash2 className="w-3 h-3" /> Free Booked Slot
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={isDisabled}
                          onClick={() => toggleDateBlock(s)}
                          className={`py-1.5 rounded-xl text-[11px] font-extrabold inline-flex items-center justify-center gap-1 transition disabled:opacity-35 ${
                            isBlocked
                              ? 'bg-emerald-500/20 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 border border-emerald-500/35'
                              : 'bg-orange-500/15 hover:bg-orange-500 text-orange-300 hover:text-slate-950 border border-orange-500/35'
                          }`}
                        >
                          {isBlocked ? <><Unlock className="w-3 h-3" /> Unblock</> : <><Lock className="w-3 h-3" /> Block Day</>}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleDisableHour(s.hour)}
                          className={`py-1.5 rounded-xl text-[11px] font-extrabold inline-flex items-center justify-center gap-1 transition ${
                            isDisabled
                              ? 'bg-indigo-600 hover:bg-indigo-500 text-white'
                              : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                          }`}
                        >
                          {isDisabled ? <><Eye className="w-3 h-3" /> Enable</> : <><EyeOff className="w-3 h-3" /> Hide</>}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
