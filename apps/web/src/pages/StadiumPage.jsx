import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, Calendar, Clock, MapPin, ShieldCheck, QrCode, Lock, Tag, Sparkles, X, Printer } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { api, money, hourLabel, isoDate, fmtDate } from '../lib/api.js';
import { printReceipt } from '../lib/print.js';
import { MiniPitch } from '../components/MiniPitch.jsx';
import { isImageSrc } from '../components/ImagePicker.jsx';
import { BakongPayModal } from '../components/BakongQrCard.jsx';

export function StadiumPage() {
  const { me, cart, setCart, addToast, t } = useApp();
  const navigate = useNavigate();
  const [venue, setVenue] = useState(null);
  const [pitches, setPitches] = useState([]);
  const [selectedPitch, setSelectedPitch] = useState(null);
  const [date, setDate] = useState(isoDate());
  const [slots, setSlots] = useState([]);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [payMethod, setPayMethod] = useState('bakong'); // 'bakong' | 'cash'
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [hours, setHours] = useState(1);
  const [note, setNote] = useState('');
  const [paymentMode, setPaymentMode] = useState('FULL');
  const [activeHold, setActiveHold] = useState(null);
  const [holdSecs, setHoldSecs] = useState(0);
  const [products, setProducts] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState('');
  const [couponErr, setCouponErr] = useState('');
  const [quote, setQuote] = useState(null);
  const [confirmation, setConfirmation] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    Promise.all([
      api('/api/v1/venues').catch(() => ({ venues: [] })),
      api('/api/pitches').catch(() => ({ pitches: [] })),
      api('/api/products').catch(() => ({ products: [] })),
      api('/api/v1/coupons').catch(() => ({ coupons: [] }))
    ]).then(([vRes, pRes, prodRes, cRes]) => {
      if (vRes.venues?.[0]) setVenue(vRes.venues[0]);
      const list = pRes.pitches || [];
      setPitches(list);
      if (list[0]) setSelectedPitch(list[0]);
      setProducts((prodRes.products || []).slice(0, 4));
      setCoupons(cRes.coupons || []);
    });
  }, []);

  useEffect(() => {
    if (!selectedPitch) return;
    let active = true;
    setSelectedSlot(null);
    setActiveHold(null);
    api(`/api/pitches/${selectedPitch.id}/slots?date=${date}`)
      .then((d) => { if (active) setSlots(d.slots || []); })
      .catch(() => { if (active) setSlots([]); });
    return () => { active = false; };
  }, [selectedPitch, date]);

  useEffect(() => {
    if (!activeHold?.expires_at) { setHoldSecs(0); return; }
    const tick = () => {
      const rem = Math.max(0, Math.floor((new Date(activeHold.expires_at).getTime() - Date.now()) / 1000));
      setHoldSecs(rem);
      if (rem === 0) setActiveHold(null);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [activeHold]);

  const holdSlot = async () => {
    if (!me) { addToast('Sign in to hold a 9v9 slot.', 'info'); navigate('/login'); return; }
    if (!selectedPitch || !selectedSlot) return;
    setSubmitting(true);
    try {
      const res = await api('/api/v1/holds', {
        method: 'POST',
        body: { pitchId: selectedPitch.id, date, startHour: selectedSlot.hour, hours }
      });
      setActiveHold(res.hold);
      addToast('Slot held for 10 minutes! Complete payment to confirm.', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    if (!selectedPitch || !selectedSlot) { setQuote(null); return; }
    let active = true;
    api('/api/v1/bookings/quote', {
      method: 'POST',
      body: {
        pitchId: selectedPitch.id,
        date,
        startHour: selectedSlot.hour,
        hours,
        paymentMode,
        couponCode: appliedCoupon || undefined
      }
    })
      .then((res) => {
        if (!active) return;
        setQuote(res.quote);
        setCouponErr('');
      })
      .catch((err) => {
        if (!active) return;
        setCouponErr(err.message);
        if (appliedCoupon) setAppliedCoupon('');
      });
    return () => { active = false; };
  }, [selectedPitch, selectedSlot, date, hours, paymentMode, appliedCoupon]);

  const applyPromoCode = async (codeRaw) => {
    const code = String(codeRaw || '').trim().toUpperCase();
    setCouponInput(code);
    setCouponErr('');
    if (!code) { setAppliedCoupon(''); return; }
    if (!selectedPitch || !selectedSlot) {
      setAppliedCoupon(code);
      addToast(`Promo ${code} ready — pick a time slot to see discount!`, 'info');
      return;
    }
    try {
      const res = await api('/api/v1/bookings/quote', {
        method: 'POST',
        body: { pitchId: selectedPitch.id, date, startHour: selectedSlot.hour, hours, paymentMode, couponCode: code }
      });
      setQuote(res.quote);
      setAppliedCoupon(code);
      addToast(`Applied promo ${code} (-${money(res.quote.couponDiscountCents)})!`, 'success');
    } catch (err) {
      setCouponErr(err.message);
      addToast(err.message, 'error');
    }
  };

  const confirmBooking = async () => {
    if (!me) { addToast('Please sign in to book a pitch.', 'info'); navigate('/login'); return; }
    if (!selectedPitch || !selectedSlot) return;
    setSubmitting(true);
    try {
      const res = await api('/api/v1/bookings', {
        method: 'POST',
        body: {
          holdId: activeHold?.id || undefined,
          pitchId: selectedPitch.id,
          date,
          startHour: selectedSlot.hour,
          hours,
          paymentMode,
          couponCode: appliedCoupon || undefined,
          note
        }
      });
      setConfirmation(res);
      setActiveHold(null);
      setSelectedSlot(null);
      setAppliedCoupon('');
      setCouponInput('');
      setNote('');
      addToast(`Booking ${res.booking.booking_code} confirmed!`, 'success');
      const sRes = await api(`/api/pitches/${selectedPitch.id}/slots?date=${date}`);
      setSlots(sRes.slots || []);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const addAddon = async (product) => {
    if (!me) { addToast('Sign in to add match gear.', 'info'); navigate('/login'); return; }
    try {
      const updated = await api('/api/cart', { method: 'POST', body: { productId: product.id, qty: 1 } });
      setCart(updated);
      addToast(`Added ${product.name} to match bag`, 'success');
    } catch (err) { addToast(err.message, 'error'); }
  };

  const slotStep = Math.max(1, Number(selectedPitch?.slotHours) || 1);
  const durationOptions = slotStep === 2 ? [2, 4] : slotStep === 3 ? [3] : [1, 2, 3, 4];
  const subtotalCost = quote
    ? quote.subtotalCents
    : (selectedSlot ? Math.round((selectedSlot.priceCents / (selectedSlot.slotHours || 1)) * hours) : 0);
  const bookingCost = quote ? quote.totalCents : subtotalCost;
  const dueNow = quote ? quote.amountDueNow : (paymentMode === 'DEPOSIT' ? Math.ceil(bookingCost * 0.3) : bookingCost);
  const balanceDue = quote ? quote.balanceDue : (bookingCost - dueNow);
  const shopCost = cart?.totalCents || 0;
  const step = confirmation ? 3 : activeHold || selectedSlot ? 2 : 1;

  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(Date.now() + i * 86_400_000);
    return { iso: isoDate(d), dow: d.toLocaleDateString('en-US', { weekday: 'short' }), num: d.getDate(), weekend: d.getDay() === 0 || d.getDay() === 6 };
  });

  return (
    <div className="space-y-6">
      {/* Venue Banner & Facilities */}
      {venue && (
        <section className="p-5 rounded-3xl bg-gradient-to-r from-[#0d1d33] via-[#0a1425] to-[#071c16] border border-emerald-500/30 space-y-3">
          <div className="flex items-start justify-between flex-wrap gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl sm:text-3xl font-black">{venue.name}</h1>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/20 text-amber-300">★ {venue.rating}</span>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-300">{venue.timezone}</span>
              </div>
              <p className="text-xs sm:text-sm text-slate-400 flex items-center gap-1.5 mt-1 break-words">
                <MapPin className="w-4 h-4 text-emerald-400 shrink-0" /> {venue.address} · {venue.phone}
              </p>
            </div>
            <Link to="/schedule" className="px-4 py-2 rounded-full bg-white/5 border border-slate-700 text-sm font-bold">
              {t('My Matches & RSVP')}
            </Link>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(venue.facilities || []).map((f) => (
              <span key={f} className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/5 border border-slate-700/80 text-slate-200">
                ✓ {f}
              </span>
            ))}
          </div>
          <p className="text-xs text-slate-400 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> {venue.cancellation_policy}
          </p>
        </section>
      )}

      {/* Visual 3-Step Booking Progress Bar */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3 p-2.5 sm:p-3 rounded-2xl bg-[#0d1629] border border-slate-800/80">
        {[
          [1, t('Pick Pitch & Date')],
          [2, t('Slot & Bakong Pay')],
          [3, t('QR Pass Ready')]
        ].map(([num, label]) => {
          const done = step > num;
          const active = step === num;
          return (
            <div
              key={num}
              className={`flex items-center gap-2 sm:gap-2.5 px-3 py-2 rounded-xl border transition ${
                active
                  ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200'
                  : done
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-slate-900/50 border-white/[0.06] text-slate-400'
              }`}
            >
              <span className={`w-6 h-6 rounded-full text-xs font-black grid place-items-center shrink-0 ${
                active || done ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-400'
              }`}>
                {done ? '✓' : num}
              </span>
              <span className="text-[11px] sm:text-xs font-extrabold truncate">{label}</span>
            </div>
          );
        })}
      </div>

      {/* 3-Step Booking Progress */}
      <div className="grid sm:grid-cols-3 gap-3">
        {[[1, 'Select Field & Date'], [2, '10-Min Hold & Gear'], [3, 'Pay & Get QR Pass']].map(([n, lbl]) => (
          <div key={n} className={`flex items-center gap-3 px-4 py-3 rounded-2xl border ${step === n ? 'bg-emerald-500/15 border-emerald-500 text-white' : step > n ? 'bg-[#0f192d] border-emerald-500/40 text-emerald-300' : 'bg-[#0f192d] border-slate-800 text-slate-400'}`}>
            <span className={`w-7 h-7 rounded-full grid place-items-center text-xs font-black ${step >= n ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-400'}`}>{n}</span>
            <span className="font-bold text-sm">{t(lbl)}</span>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-5">
          <div className="p-5 rounded-2xl bg-[#0f192d] border border-slate-800 space-y-4">
            <div className="flex flex-wrap gap-2">
              {pitches.map((p) => (
                <button key={p.id} onClick={() => setSelectedPitch(p)} className={`px-4 py-2 rounded-full text-sm font-bold transition ${selectedPitch?.id === p.id ? 'bg-emerald-500 text-slate-950' : 'bg-slate-900 text-slate-300 border border-slate-700'}`}>
                  {p.name}
                </button>
              ))}
            </div>

            {selectedPitch && (
              <div className="space-y-4">
                <div className="flex items-center gap-4 p-3.5 rounded-2xl bg-gradient-to-r from-emerald-950/60 to-slate-900 border border-emerald-500/25">
                  <img src={isImageSrc(selectedPitch.image) ? selectedPitch.image : '/assets/stadium-hero.jpg'} alt="" className="w-16 h-16 rounded-xl object-cover" />
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="font-extrabold text-lg">{selectedPitch.name}</h2>
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                        {(selectedPitch.kind || '9v9').toUpperCase()}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">
                      {selectedPitch.surface} · {hourLabel(selectedPitch.openHour)} – {hourLabel(selectedPitch.closeHour)} · +15m field buffer
                    </p>
                  </div>
                </div>

                {/* Large Interactive 2D · 3D · 360° Pitch Stage */}
                <MiniPitch
                  size="showcase"
                  allowFormatSwitch
                  defaultMode="3d"
                  label={selectedPitch.name}
                  kind={selectedPitch.kind || '9v9'}
                  image={selectedPitch.image || ''}
                  panorama360={selectedPitch.panorama360 || ''}
                />
              </div>
            )}

            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-emerald-400" /> 7-Day Availability
                </span>
                {slotStep > 1 && (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-sky-500/20 text-sky-300 border border-sky-400/40">
                    {slotStep}h Match Blocks · Renews every {slotStep}h
                  </span>
                )}
              </div>
              <input type="date" value={date} min={isoDate()} onChange={(e) => setDate(e.target.value)} className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-1.5 text-sm" />
            </div>

            <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
              {days.map((d) => (
                <button key={d.iso} onClick={() => setDate(d.iso)} className={`py-2.5 rounded-xl border flex flex-col items-center gap-1 transition ${date === d.iso ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-black' : 'bg-slate-900/80 border-slate-800 hover:border-emerald-500/50'}`}>
                  <span className="text-[10px] uppercase opacity-75">{d.dow}</span>
                  <span className="text-sm font-bold">{d.num}</span>
                  <span className={`w-1.5 h-1.5 rounded-full ${d.weekend ? 'bg-[#ff6b2c]' : 'bg-emerald-400'}`} />
                </button>
              ))}
            </div>

            <div className={`grid gap-2.5 pt-2 ${slotStep > 1 ? 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-3' : 'grid-cols-2 sm:grid-cols-4'}`}>
              {slots.map((s) => {
                const isSel = selectedSlot?.hour === s.hour;
                const step = s.slotHours || slotStep;
                return (
                  <button
                    key={s.hour}
                    disabled={!s.available}
                    onClick={() => { setSelectedSlot(s); setHours(step); setActiveHold(null); }}
                    className={`p-3 rounded-xl border text-center transition ${!s.available ? 'bg-slate-900/50 border-slate-800 text-slate-600 cursor-not-allowed' : isSel ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-black shadow-glow' : 'bg-emerald-500/10 border-emerald-500/30 hover:bg-emerald-500/20'}`}
                  >
                    <div className="font-bold text-sm flex items-center justify-center gap-1 whitespace-nowrap">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      {step > 1 ? `${hourLabel(s.hour)} – ${hourLabel(s.hour + step)}` : hourLabel(s.hour)}
                    </div>
                    <div className={`text-xs mt-0.5 tabular ${isSel ? 'text-slate-950 font-extrabold' : s.available ? 'text-emerald-400 font-bold' : s.reason === 'blocked' ? 'text-orange-400 font-bold' : 'text-slate-500 font-bold'}`}>
                      {s.available
                        ? `${money(s.priceCents)}${step > 1 ? ` · ${step}h Match` : ''}`
                        : s.reason === 'blocked'
                          ? 'Closed'
                          : s.reason === 'held'
                            ? 'On Hold'
                            : 'Booked'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-[#0f192d] border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-extrabold text-lg">{t('Add Water, Drinks & Match Gear')}</h2>
                <p className="text-xs text-slate-400">{t('Delivered directly to your 9v9 pitch or ready at reception.')}</p>
              </div>
              <Link to="/shop" className="text-xs font-bold text-emerald-400 hover:underline">{t('Full shop →')}</Link>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              {products.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-900/90 border border-slate-800">
                  <div className="min-w-0">
                    <div className="font-bold text-sm truncate">{p.name}</div>
                    <div className="text-xs text-emerald-400 font-bold tabular">{money(p.priceCents)}</div>
                  </div>
                  <button onClick={() => addAddon(p)} className="px-3 py-1.5 rounded-full bg-emerald-500/15 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 border border-emerald-500/30 text-xs font-extrabold transition shrink-0">
                    + Add
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Sticky Checkout Summary + 10-Min Hold */}
        <aside className="lg:col-span-5 p-5 rounded-2xl bg-[#0f192d] border border-slate-800 shadow-card space-y-4 lg:sticky lg:top-20">
          <div className="flex items-center justify-between">
            <h2 className="font-extrabold text-xl">{t('Booking Checkout')}</h2>
            {activeHold ? (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-amber-500/20 text-amber-300 border border-amber-500/40 tabular">
                <Lock className="w-3 h-3 inline mr-1" />
                Held {Math.floor(holdSecs / 60)}:{String(holdSecs % 60).padStart(2, '0')}
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">9v9 Field</span>
            )}
          </div>

          <MiniPitch label={selectedPitch?.name || 'Sunny Stadium 9v9'} kind={selectedPitch?.kind || '9v9'} image={selectedPitch?.image || ''} panorama360={selectedPitch?.panorama360 || ''} />

          {selectedSlot ? (
            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between gap-2 flex-wrap"><span className="text-slate-400">Date</span><strong>{fmtDate(`${date}T00:00:00`)}</strong></div>
              <div className="flex justify-between gap-2 flex-wrap"><span className="text-slate-400">Kickoff + Buffer</span><strong>{hourLabel(selectedSlot.hour)} – {hourLabel(selectedSlot.hour + hours)} (+15m)</strong></div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Duration</span>
                <select value={hours} disabled={Boolean(activeHold)} onChange={(e) => setHours(Number(e.target.value))} className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-1 text-sm font-bold">
                  {durationOptions.map((h) => (
                    <option key={h} value={h}>
                      {h} hour(s) {h === 2 ? '· Save 5%' : h >= 3 ? '· Save 10%' : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-300 font-semibold flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>Auto Multi-Hour Discount: 2h = 5% OFF · 3h+ = 10% OFF</span>
              </div>

              {/* Promo / Discount Coupon Box */}
              <div className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-extrabold text-slate-300">
                  <span className="flex items-center gap-1.5"><Tag className="w-3.5 h-3.5 text-amber-400" /> Booking Promo Code</span>
                  {appliedCoupon && (
                    <button
                      type="button"
                      onClick={() => { setAppliedCoupon(''); setCouponInput(''); setCouponErr(''); }}
                      className="text-red-400 hover:underline flex items-center gap-0.5 text-[11px]"
                    >
                      <X className="w-3 h-3" /> Remove {appliedCoupon}
                    </button>
                  )}
                </div>
                <div className="flex gap-2">
                  <input
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="Enter code (e.g. SUNNY20)"
                    className="flex-1 rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs font-mono font-bold uppercase outline-none focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => applyPromoCode(couponInput)}
                    className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs transition shrink-0"
                  >
                    Apply
                  </button>
                </div>
                {couponErr && <p className="text-[11px] text-red-400 font-semibold">{couponErr}</p>}
                {coupons.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {coupons.slice(0, 4).map((c) => {
                      const active = appliedCoupon === c.code;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => applyPromoCode(c.code)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border transition ${
                            active
                              ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                              : 'bg-white/5 hover:bg-amber-400/15 border-slate-700 hover:border-amber-400/50 text-amber-300'
                          }`}
                          title={c.title}
                        >
                          {c.code} · {c.kind === 'FIXED' ? `$${(c.value / 100).toFixed(0)} OFF` : `${c.value}% OFF`}
                          {c.min_hours > 1 ? ` (${c.min_hours}h+)` : ''}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                {[['FULL', 'Pay Full (100%)'], ['DEPOSIT', 'Deposit (30%)']].map(([m, lbl]) => (
                  <button key={m} type="button" onClick={() => setPaymentMode(m)} className={`py-2.5 rounded-xl border text-sm font-bold ${paymentMode === m ? 'bg-emerald-500 text-slate-950 border-emerald-400' : 'bg-slate-900 border-slate-700 text-slate-300'}`}>
                    {t(lbl)}
                  </button>
                ))}
              </div>
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Team name or match note (optional)…" className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm outline-none focus:border-emerald-500" />
            </div>
          ) : (
            <p className="text-sm text-slate-400">Pick an available time slot on the left to hold and book.</p>
          )}

          <div className="border-t border-slate-800 pt-3 space-y-1.5 text-sm">
            <div className="flex justify-between"><span className="text-slate-400">Pitch subtotal</span><strong className="tabular">{money(subtotalCost)}</strong></div>
            {quote?.memberDiscountCents > 0 && (
              <div className="flex justify-between text-xs text-emerald-400">
                <span>Member discount ({quote.memberPercent}%)</span>
                <strong className="tabular">−{money(quote.memberDiscountCents)}</strong>
              </div>
            )}
            {quote?.multiHourDiscountCents > 0 && (
              <div className="flex justify-between text-xs text-emerald-400">
                <span>Multi-hour bundle ({quote.multiHourPercent}% off)</span>
                <strong className="tabular">−{money(quote.multiHourDiscountCents)}</strong>
              </div>
            )}
            {quote?.couponDiscountCents > 0 && (
              <div className="flex justify-between text-xs text-amber-300">
                <span>Promo code ({quote.coupon?.code})</span>
                <strong className="tabular">−{money(quote.couponDiscountCents)}</strong>
              </div>
            )}
            {quote?.totalDiscountCents > 0 && (
              <div className="flex justify-between text-xs font-extrabold text-emerald-300 pt-1 border-t border-slate-800/70">
                <span>Total Booking Savings ({quote.effectiveDiscountPercent}%)</span>
                <span className="tabular">−{money(quote.totalDiscountCents)}</span>
              </div>
            )}
            <div className="flex justify-between pt-1"><span className="text-slate-300 font-bold">Final pitch total</span><strong className="tabular">{money(bookingCost)}</strong></div>
            <div className="flex justify-between"><span className="text-slate-400">Due now ({paymentMode})</span><strong className="tabular text-emerald-400 text-base">{money(dueNow)}</strong></div>
            {balanceDue > 0 && <div className="flex justify-between text-xs"><span className="text-slate-400">Remaining at check-in</span><span className="tabular text-amber-300 font-bold">{money(balanceDue)}</span></div>}
            <div className="flex justify-between text-xs"><span className="text-slate-400">Shop gear ({cart?.count || 0})</span><Link to="/cart" className="text-emerald-400 font-bold tabular hover:underline">{money(shopCost)}</Link></div>
          </div>

          {selectedSlot && dueNow > 0 && (
            <div className="space-y-3 pt-2 border-t border-slate-800">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPayMethod('bakong')}
                  className={`py-2 rounded-xl border text-xs font-extrabold transition ${
                    payMethod === 'bakong'
                      ? 'bg-rose-500 text-white border-rose-400'
                      : 'bg-slate-900 border-slate-700 text-slate-300'
                  }`}
                >
                  {t('Bakong KHQR')}
                </button>
                <button
                  type="button"
                  onClick={() => setPayMethod('cash')}
                  className={`py-2 rounded-xl border text-xs font-extrabold transition ${
                    payMethod === 'cash'
                      ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                      : 'bg-slate-900 border-slate-700 text-slate-300'
                  }`}
                >
                  {t('Pay at Stadium')}
                </button>
              </div>
              {payMethod === 'bakong' && (
                <button
                  type="button"
                  onClick={() => setQrModalOpen(true)}
                  className="w-full py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/40 text-rose-200 font-extrabold text-xs transition"
                >
                  📱 {t('Show Bakong KHQR')} · {money(dueNow)}
                </button>
              )}
            </div>
          )}

          <div className="space-y-2">
            {!activeHold && selectedSlot && (
              <button disabled={submitting} onClick={holdSlot} className="w-full py-2.5 rounded-full bg-white/10 hover:bg-white/15 border border-emerald-500/40 text-emerald-300 font-bold text-sm">
                {t('Lock Slot Hold (10 Minutes)')}
              </button>
            )}
            <button
              disabled={!selectedSlot || submitting}
              onClick={() => {
                if (payMethod === 'bakong') setQrModalOpen(true);
                else confirmBooking();
              }}
              className="w-full py-3.5 rounded-full bg-gradient-to-r from-emerald-500 to-emerald-600 text-slate-950 font-extrabold shadow-glow disabled:opacity-45 transition"
            >
              {submitting ? 'Processing KHQR…' : selectedSlot ? `Pay ${money(dueNow)} & Generate QR Pass` : 'Select a time slot'}
            </button>
          </div>
        </aside>
      </div>

      <BakongPayModal
        open={qrModalOpen}
        amountCents={dueNow}
        reference={`PITCH-${selectedPitch?.id || 1}`}
        busy={submitting}
        confirmLabel={`${t('Confirm Payment')} · ${money(dueNow)}`}
        onClose={() => setQrModalOpen(false)}
        onConfirm={async () => {
          setQrModalOpen(false);
          await confirmBooking();
        }}
      />

      {/* QR Booking Pass Confirmation Modal */}
      {confirmation && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm grid place-items-center p-4" onClick={() => setConfirmation(null)}>
          <div className="w-full max-w-md rounded-3xl bg-[#0d172a] border border-emerald-500/50 p-7 text-center space-y-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <CheckCircle2 className="w-14 h-14 text-emerald-400 mx-auto" />
            <h2 className="text-2xl font-black">{t('Booking Confirmed!')}</h2>
            <div className="p-4 rounded-2xl bg-white text-slate-950 inline-flex flex-col items-center gap-2 mx-auto">
              <QrCode className="w-28 h-28" />
              <div className="font-mono font-black text-base tracking-widest">{confirmation.booking.booking_code}</div>
            </div>
            <p className="text-slate-300 text-sm">
              {fmtDate(`${confirmation.booking.date}T00:00:00`)} · {hourLabel(confirmation.booking.start_hour)} ({confirmation.booking.hours}h)
            </p>
            <div className="text-xs text-slate-400 space-y-1">
              <div>Gateway Ref: <strong className="text-slate-200">{confirmation.payment?.gateway_ref}</strong></div>
              {confirmation.booking.discount_cents > 0 && (
                <div className="text-amber-300 font-bold">
                  Discount Applied{confirmation.booking.coupon_code ? ` (${confirmation.booking.coupon_code})` : ''}: −{money(confirmation.booking.discount_cents)} ({confirmation.booking.discount_percent}% saved)
                </div>
              )}
              <div>Paid: <strong className="text-emerald-400">{money(confirmation.booking.deposit_cents)}</strong> · Balance at check-in: <strong className="text-amber-300">{money(confirmation.booking.balance_due_cents)}</strong></div>
              {confirmation.match?.invite_code && <div>Match Invite Code: <strong className="text-emerald-300">{confirmation.match.invite_code}</strong></div>}
            </div>
            <div className="flex gap-2.5 justify-center flex-wrap pt-2">
              <button
                type="button"
                onClick={() => printReceipt({
                  title: 'STADIUM BOOKING RECEIPT',
                  receiptNo: confirmation.booking.booking_code || `BK-${confirmation.booking.id}`,
                  dateText: new Date().toLocaleString(),
                  customerName: me?.displayName || me?.username || 'Player',
                  customerPhone: me?.phone || '',
                  paymentMethod: confirmation.payment?.provider || 'KHQR',
                  status: confirmation.booking.status || 'CONFIRMED',
                  bookingCode: confirmation.booking.booking_code,
                  items: [{
                    name: `${selectedPitch?.name || 'Sunny Stadium 9v9'} (${confirmation.booking.hours}h)`,
                    sub: `${fmtDate(`${confirmation.booking.date}T00:00:00`)} · ${hourLabel(confirmation.booking.start_hour)} – ${hourLabel(confirmation.booking.start_hour + confirmation.booking.hours)} (+15m buffer)`,
                    qty: confirmation.booking.hours,
                    totalCents: confirmation.booking.subtotal_cents || confirmation.booking.total_cents
                  }],
                  subtotalCents: confirmation.booking.subtotal_cents || confirmation.booking.total_cents,
                  discountCents: confirmation.booking.discount_cents || 0,
                  discountLabel: confirmation.booking.coupon_code ? `Discount (${confirmation.booking.coupon_code})` : 'Booking Discount',
                  totalCents: confirmation.booking.total_cents,
                  paidCents: confirmation.booking.deposit_cents,
                  balanceCents: confirmation.booking.balance_due_cents,
                  note: confirmation.booking.note || ''
                })}
                className="px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white font-bold text-sm flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" /> Print Receipt
              </button>
              <Link to="/schedule" className="px-5 py-2.5 rounded-full bg-emerald-500 text-slate-950 font-extrabold text-sm">Open Match Hub</Link>
              <button onClick={() => setConfirmation(null)} className="px-4 py-2.5 rounded-full bg-slate-800 text-sm font-bold">Done</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
