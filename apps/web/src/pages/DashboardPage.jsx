import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search, Trash2, Printer, CreditCard, Banknote, QrCode, Receipt, X,
  CheckCircle2, Clock, PauseCircle, PlayCircle, Percent, Calculator,
  User, Phone, Plus, Minus, ShoppingBag, Store, Truck, Footprints, Delete,
  Maximize2, Upload, BarChart3, StickyNote, ArrowDown
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { api, money, hourLabel, isoDate, fmtDate } from '../lib/api.js';
import { printReceipt } from '../lib/print.js';
import { AdminShell } from '../components/AdminShell.jsx';
import { PaginatedSection } from '../components/Pagination.jsx';
import { isImageSrc } from '../components/ImagePicker.jsx';

const KHR_RATE = 4100;
const fmtKhr = (cents) => `${Math.round(((Number(cents) || 0) / 100) * KHR_RATE).toLocaleString()} ៛`;

function catAccent(cat = '') {
  const c = String(cat).toLowerCase();
  if (c.includes('jersey') || c.includes('apparel')) return 'from-emerald-400 to-teal-400';
  if (c.includes('drink') || c.includes('water')) return 'from-sky-400 to-cyan-400';
  if (c.includes('equip') || c.includes('ball')) return 'from-amber-400 to-orange-400';
  return 'from-indigo-400 to-violet-400';
}

export function DashboardPage() {
  const { me, isStaff, addToast, t } = useApp();
  const navigate = useNavigate();

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [pitches, setPitches] = useState([]);
  const [selectedPitchId, setSelectedPitchId] = useState('');
  const [slotDate, setSlotDate] = useState(isoDate());
  const [slots, setSlots] = useState([]);
  const [recentOrders, setRecentOrders] = useState([]);
  const [clock, setClock] = useState(() => new Date());

  // POS Filters & Ticket State
  const [activeCat, setActiveCat] = useState('All');
  const [search, setSearch] = useState('');
  const [ticketItems, setTicketItems] = useState([]);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [slotHours, setSlotHours] = useState(1);
  const [serviceMode, setServiceMode] = useState('Counter'); // 'Counter' | 'Pitch Delivery' | 'Pickup'
  const [customerName, setCustomerName] = useState('Walk-in Customer');
  const [customerPhone, setCustomerPhone] = useState('');
  const [discountPct, setDiscountPct] = useState(0);
  const [payMethod, setPayMethod] = useState('Cash'); // 'Cash' | 'KHQR' | 'Card'
  const [cashCurrency, setCashCurrency] = useState('USD'); // 'USD' | 'KHR'
  const [cashTendered, setCashTendered] = useState('');
  const [showNumpad, setShowNumpad] = useState(false);
  const [busy, setBusy] = useState(false);
  const registerRef = useRef(null);

  // Held / Parked Tickets (local register memory)
  const [heldTickets, setHeldTickets] = useState([]);
  const [heldOpen, setHeldOpen] = useState(false);

  // Popups
  const [receiptModal, setReceiptModal] = useState(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [shiftOpen, setShiftOpen] = useState(false);
  const [khqrZoomOpen, setKhqrZoomOpen] = useState(false);
  const [customKhqr, setCustomKhqr] = useState(() => {
    try { return localStorage.getItem('sunny_pos_khqr_img') || ''; } catch { return ''; }
  });
  const [qrImgErr, setQrImgErr] = useState(false);
  const [bakongInfo, setBakongInfo] = useState(null);
  const [bakongPayload, setBakongPayload] = useState('');

  useEffect(() => {
    api('/api/v1/bakong/config')
      .then((res) => { if (res?.bakong) setBakongInfo(res.bakong); })
      .catch(() => {});
  }, []);

  const handleUploadKhqr = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setCustomKhqr(dataUrl);
      setQrImgErr(false);
      try { localStorage.setItem('sunny_pos_khqr_img', dataUrl); } catch { /* ignore */ }
      addToast('Custom ABA / Bakong KHQR saved!', 'success');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Live Digital Register Clock
  useEffect(() => {
    const id = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const activePitch = pitches.find((p) => String(p.id) === String(selectedPitchId)) || pitches[0] || null;

  const loadSlots = async (pitchId, dateStr) => {
    if (!pitchId) return;
    const sRes = await api(`/api/pitches/${pitchId}/slots?date=${dateStr}`).catch(() => ({ slots: [] }));
    setSlots(sRes.slots || []);
  };

  const loadData = async () => {
    const [prodRes, pitchRes, ordRes] = await Promise.all([
      api('/api/products').catch(() => ({ products: [], categories: [] })),
      api('/api/pitches').catch(() => ({ pitches: [] })),
      me ? api('/api/orders?all=1').catch(() => api('/api/orders').catch(() => ({ orders: [] }))) : Promise.resolve({ orders: [] })
    ]);
    setProducts(prodRes.products || []);
    setCategories(prodRes.categories || []);
    const pitchList = pitchRes.pitches || [];
    setPitches(pitchList);
    setRecentOrders(ordRes.orders || []);

    const pid = selectedPitchId || (pitchList[0] ? String(pitchList[0].id) : '');
    if (pid) {
      if (!selectedPitchId) setSelectedPitchId(pid);
      await loadSlots(pid, slotDate);
    }
  };

  useEffect(() => {
    loadData();
  }, [me]);

  useEffect(() => {
    if (activePitch?.id) loadSlots(activePitch.id, slotDate);
  }, [selectedPitchId, slotDate]);

  const addProductToTicket = (p) => {
    if (p.stock <= 0) {
      addToast(`${p.name} is out of stock.`, 'error');
      return;
    }
    setTicketItems((prev) => {
      const idx = prev.findIndex((i) => i.id === p.id);
      if (idx >= 0) {
        if (prev[idx].qty >= p.stock) {
          addToast(`Max stock (${p.stock}) reached for ${p.name}`, 'info');
          return prev;
        }
        return prev.map((i, k) => (k === idx ? { ...i, qty: i.qty + 1 } : i));
      }
      return [...prev, { id: p.id, name: p.name, image: p.image, category: p.category, priceCents: p.priceCents, qty: 1, stock: p.stock }];
    });
  };

  const updateQty = (id, delta) => {
    setTicketItems((prev) =>
      prev
        .map((i) => (i.id === id ? { ...i, qty: Math.min(i.stock, i.qty + delta) } : i))
        .filter((i) => i.qty > 0)
    );
  };

  const removeItem = (id) => setTicketItems((prev) => prev.filter((i) => i.id !== id));

  const setItemNote = (id, itemNote) => {
    setTicketItems((prev) => prev.map((i) => (i.id === id ? { ...i, note: itemNote } : i)));
  };

  const clearTicket = () => {
    setTicketItems([]);
    setSelectedSlot(null);
    setDiscountPct(0);
    setCashTendered('');
    setCustomerName('Walk-in Customer');
    setCustomerPhone('');
  };

  const holdCurrentTicket = () => {
    if (!ticketItems.length && !selectedSlot) {
      addToast('Nothing on the current ticket to hold.', 'info');
      return;
    }
    const parked = {
      id: `H-${String(Date.now()).slice(-4)}`,
      customerName,
      customerPhone,
      serviceMode,
      ticketItems,
      selectedSlot,
      slotHours,
      discountPct,
      totalCents: grandTotal,
      parkedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    setHeldTickets((prev) => [parked, ...prev]);
    clearTicket();
    addToast(`Ticket ${parked.id} parked! Ready for next customer.`, 'info');
  };

  const recallTicket = (parked) => {
    setCustomerName(parked.customerName);
    setCustomerPhone(parked.customerPhone);
    setServiceMode(parked.serviceMode);
    setTicketItems(parked.ticketItems);
    setSelectedSlot(parked.selectedSlot);
    setSlotHours(parked.slotHours);
    setDiscountPct(parked.discountPct);
    setHeldTickets((prev) => prev.filter((h) => h.id !== parked.id));
    setHeldOpen(false);
    addToast(`Recalled ticket ${parked.id}`, 'success');
  };

  const itemsSubtotal = ticketItems.reduce((sum, i) => sum + i.priceCents * i.qty, 0);
  const bookingSubtotal = selectedSlot
    ? Math.round((selectedSlot.priceCents / (selectedSlot.slotHours || 1)) * slotHours)
    : 0;
  const rawSubtotal = itemsSubtotal + bookingSubtotal;
  const discountCents = Math.round(rawSubtotal * (discountPct / 100));
  const grandTotal = Math.max(0, rawSubtotal - discountCents);
  const totalQtyCount = ticketItems.reduce((sum, i) => sum + i.qty, 0) + (selectedSlot ? 1 : 0);

  useEffect(() => {
    let active = true;
    api('/api/v1/bakong/qr', { method: 'POST', body: { amountCents: grandTotal, reference: 'POS' } })
      .then((res) => {
        if (!active) return;
        if (res?.bakong) setBakongInfo(res.bakong);
        if (res?.payload) setBakongPayload(res.payload);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [grandTotal]);

  const effectiveKhqrImg = customKhqr || bakongInfo?.qrImage || '';
  const khqrPayload = bakongPayload || `KHQR|${bakongInfo?.merchantName || 'SUNNY SPORT CLUB'}|STADIUM 9V9|USD:${(grandTotal / 100).toFixed(2)}|KHR:${Math.round((grandTotal / 100) * KHR_RATE)}`;
  const khqrSrc = effectiveKhqrImg || `https://api.qrserver.com/v1/create-qr-code/?size=360x360&margin=6&data=${encodeURIComponent(khqrPayload)}`;

  const tenderedRaw = Number(cashTendered) || 0;
  const tenderedCents = cashCurrency === 'KHR'
    ? Math.round((tenderedRaw / KHR_RATE) * 100)
    : Math.round(tenderedRaw * 100);
  const changeDue = payMethod === 'Cash' && tenderedCents >= grandTotal && grandTotal > 0 ? tenderedCents - grandTotal : 0;
  const remainingDue = payMethod === 'Cash' && tenderedCents > 0 && tenderedCents < grandTotal ? grandTotal - tenderedCents : 0;

  // Today's POS Shift Revenue KPI & Payment Breakdown
  const todayIso = isoDate();
  const todayOrders = recentOrders.filter((o) => String(o.createdAt || '').startsWith(todayIso));
  const todayRevenueCents = todayOrders.reduce((s, o) => s + Number(o.totalCents || 0), 0);
  const shiftCashCents = todayOrders.filter((o) => String(o.address || '').includes('Cash')).reduce((s, o) => s + Number(o.totalCents || 0), 0);
  const shiftKhqrCents = todayOrders.filter((o) => String(o.address || '').includes('KHQR')).reduce((s, o) => s + Number(o.totalCents || 0), 0);
  const shiftCardCents = todayOrders.filter((o) => String(o.address || '').includes('Card')).reduce((s, o) => s + Number(o.totalCents || 0), 0);

  const filteredProducts = products.filter((p) => {
    if (activeCat !== 'All' && activeCat !== 'Pitches' && p.category !== activeCat) return false;
    if (search.trim()) {
      const needle = search.trim().toLowerCase();
      if (!`${p.name} ${p.category} ${p.id}`.toLowerCase().includes(needle)) return false;
    }
    return true;
  });

  const pressNumpad = (key) => {
    if (key === 'C') { setCashTendered(''); return; }
    if (key === 'BACK') { setCashTendered((v) => v.slice(0, -1)); return; }
    if (key === '.' && cashTendered.includes('.')) return;
    setCashTendered((v) => `${v}${key}`);
  };

  const handleCharge = async () => {
    if (!me) { addToast('Please sign in to process POS sales.', 'info'); navigate('/login'); return; }
    if (!ticketItems.length && !selectedSlot) { addToast('Add a product or pitch slot first.', 'info'); return; }
    setBusy(true);
    try {
      let createdOrder = null;
      let createdBooking = null;
      const buyer = customerName.trim() || 'Walk-in Customer';
      const discountNote = discountPct > 0 ? ` · ${discountPct}% POS Disc` : '';

      if (ticketItems.length) {
        await api('/api/cart', { method: 'DELETE' }).catch(() => {});
        for (const item of ticketItems) {
          await api('/api/cart', { method: 'POST', body: { productId: item.id, qty: item.qty } });
        }
        const oRes = await api('/api/orders', {
          method: 'POST',
          body: {
            contactName: buyer,
            contactPhone: customerPhone.trim() || me.phone || '',
            address: `POS ${serviceMode} · ${payMethod}`,
            note: `POS Sale (${payMethod} · ${serviceMode}${discountNote})`
          }
        });
        createdOrder = oRes.order;
        if (discountPct > 0 && createdOrder?.id) {
          const discountedItemsCents = Math.max(0, itemsSubtotal - Math.round(itemsSubtotal * (discountPct / 100)));
          await api(`/api/orders/${createdOrder.id}`, {
            method: 'PATCH',
            body: { totalCents: discountedItemsCents, status: 'paid' }
          }).catch(() => {});
        }
      }

      if (selectedSlot && activePitch) {
        const bRes = await api('/api/bookings', {
          method: 'POST',
          body: {
            pitchId: activePitch.id,
            date: slotDate,
            startHour: selectedSlot.hour,
            hours: slotHours,
            note: `POS Ticket · ${buyer} (${payMethod}${discountNote})`
          }
        });
        createdBooking = bRes.booking;
        if (discountPct > 0 && createdBooking?.id) {
          const discountedBookingCents = Math.max(0, bookingSubtotal - Math.round(bookingSubtotal * (discountPct / 100)));
          await api(`/api/bookings/${createdBooking.id}`, {
            method: 'PATCH',
            body: { totalCents: discountedBookingCents, status: 'confirmed' }
          }).catch(() => {});
        }
      }

      setReceiptModal({
        id: createdOrder?.id || createdBooking?.id || Date.now().toString().slice(-5),
        customer: buyer,
        phone: customerPhone.trim(),
        serviceMode,
        payMethod,
        cashier: me.displayName || me.username,
        items: ticketItems,
        booking: createdBooking || (selectedSlot ? { pitchName: activePitch?.name, date: slotDate, startHour: selectedSlot.hour, hours: slotHours, totalCents: bookingSubtotal } : null),
        subtotalCents: rawSubtotal,
        discountPct,
        discountCents,
        totalCents: grandTotal,
        tenderedCents: payMethod === 'Cash' && tenderedCents > 0 ? tenderedCents : grandTotal,
        changeDue,
        createdAt: new Date().toISOString()
      });

      addToast(`Sale #${createdOrder?.id || createdBooking?.id || 'POS'} paid via ${payMethod}!`, 'success');
      clearTicket();
      await loadData();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!me || !isStaff) {
    return (
      <div className="max-w-md mx-auto p-8 rounded-3xl bg-[#0f192d] border border-slate-800 text-center space-y-4 my-8">
        <div className="text-4xl">🔒</div>
        <h2 className="text-xl font-black">Admin / Staff POS Only</h2>
        <p className="text-sm text-slate-400">Sign in with an Admin or Staff account to use the POS Register Dashboard.</p>
        <Link to="/login" className="inline-block px-5 py-2.5 rounded-full bg-emerald-500 text-slate-950 font-extrabold text-sm">Sign in</Link>
      </div>
    );
  }

  return (
    <AdminShell search={search} onSearchChange={setSearch}>
      <div className="space-y-4">
        {/* Real POS Shift Status Terminal Header */}
        <div className="rounded-2xl bg-gradient-to-r from-[#0c162b] via-[#0e1b33] to-[#0a1a24] border border-emerald-500/30 p-3.5 sm:p-4 flex items-center justify-between flex-wrap gap-3 shadow-xl">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 text-slate-950 grid place-items-center font-black text-sm shadow-lg shadow-emerald-500/25">
              POS
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-black tracking-tight text-white">
                  {t('Stadium 9v9 · POS Register')}
                </h1>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/35">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> {t('SHIFT OPEN')}
                </span>
              </div>
              <div className="flex items-center gap-3 text-[11px] text-slate-400 mt-0.5">
                <span>{t('Cashier:')} <strong className="text-slate-200">{me.displayName}</strong></span>
                <span className="font-mono text-emerald-300 font-bold">
                  {clock.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </span>
              </div>
            </div>
          </div>

          {/* Shift KPI Pills + Register Controls */}
          <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto justify-between sm:justify-end">
            <button
              type="button"
              onClick={() => setShiftOpen(true)}
              className="flex items-center gap-3 px-3 py-1.5 rounded-xl bg-black/40 hover:bg-black/60 border border-white/10 hover:border-emerald-400/40 text-xs text-left transition"
              title="Open Shift Z-Report"
            >
              <div className="whitespace-nowrap">
                <div className="text-[10px] text-slate-400 font-bold uppercase">{t('Today Sales')}</div>
                <div className="font-black text-emerald-400 tabular">{money(todayRevenueCents)}</div>
              </div>
              <div className="w-px h-6 bg-white/10 shrink-0" />
              <div className="whitespace-nowrap">
                <div className="text-[10px] text-slate-400 font-bold uppercase">{t('Tickets')}</div>
                <div className="font-black text-white tabular">{todayOrders.length}</div>
              </div>
              <BarChart3 className="w-4 h-4 text-emerald-400 ml-1" />
            </button>

            <button
              type="button"
              onClick={() => setHeldOpen(true)}
              className={`px-3.5 py-2 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 transition ${
                heldTickets.length
                  ? 'bg-amber-500/20 border-amber-400/50 text-amber-200 hover:bg-amber-500/30'
                  : 'bg-white/5 hover:bg-white/10 border-slate-700 text-slate-300'
              }`}
            >
              <PauseCircle className="w-4 h-4 text-amber-400" /> {t('Held')} ({heldTickets.length})
            </button>

            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-slate-700 text-xs font-extrabold text-slate-200 flex items-center gap-1.5 transition"
            >
              <Receipt className="w-4 h-4 text-emerald-400" /> {t('Recent Sales')} ({recentOrders.length})
            </button>

            <Link
              to="/stadium"
              className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-slate-700 text-xs font-bold text-slate-300 transition"
            >
              {t('Full Calendar')}
            </Link>
          </div>
        </div>

        {/* Main Split POS Terminal: Left Touch Catalog + Right Cash Register (iPad Landscape & MacBook Side-by-Side) */}
        <div className="grid lg:grid-cols-12 gap-4 items-start">
          {/* LEFT: TOUCH CATALOG */}
          <div className="lg:col-span-7 2xl:col-span-8 space-y-3.5">
            {/* Fast Barcode/Search + Category Filter Strip */}
            <div className="p-3 rounded-2xl bg-[#0d1527] border border-slate-800 space-y-2.5">
              <div className="flex items-center gap-2">
                <div className="flex-1 flex items-center gap-2 px-3.5 rounded-xl bg-[#070d1a] border border-slate-700/80 focus-within:border-emerald-400 transition">
                  <Search className="w-4 h-4 text-emerald-400 shrink-0" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && search.trim()) {
                        e.preventDefault();
                        const exact = products.find((p) => String(p.id) === search.trim());
                        const target = exact || (filteredProducts.length === 1 ? filteredProducts[0] : null);
                        if (target) {
                          addProductToTicket(target);
                          addToast(`Added ${target.name}`, 'success');
                          setSearch('');
                        }
                      }
                    }}
                    placeholder="Scan SKU / #ID + Enter, or search drink, jersey, ball…"
                    className="w-full bg-transparent py-2.5 text-sm outline-none text-white placeholder:text-slate-500"
                  />
                  {search && (
                    <button type="button" onClick={() => setSearch('')} className="text-slate-400 hover:text-white">
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {['All', 'Pitches', ...categories].map((cat) => {
                  const count = cat === 'All'
                    ? products.length
                    : cat === 'Pitches'
                      ? slots.filter((s) => s.available).length
                      : products.filter((p) => p.category === cat).length;
                  const active = activeCat === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setActiveCat(cat)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap flex items-center gap-1.5 transition shrink-0 ${
                        active
                          ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                          : 'bg-[#070d1a] text-slate-300 border border-slate-800 hover:border-emerald-500/40'
                      }`}
                    >
                      <span>{cat}</span>
                      <span className={`px-1.5 py-0.2 rounded-md text-[10px] font-black ${active ? 'bg-slate-950/20 text-slate-950' : 'bg-white/10 text-slate-400'}`}>
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick 9v9 / 11v11 Pitch Slot Bar */}
            {(activeCat === 'All' || activeCat === 'Pitches') && (
              <div className="p-3.5 rounded-2xl bg-[#0d1527] border border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-black uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" /> {t('Quick Pitch Slot')}
                    </span>
                    {pitches.length > 1 ? (
                      <select
                        value={selectedPitchId}
                        onChange={(e) => setSelectedPitchId(e.target.value)}
                        className="rounded-lg bg-[#070d1a] border border-slate-700 px-2.5 py-1 text-xs font-bold text-white"
                      >
                        {pitches.map((pt) => <option key={pt.id} value={pt.id}>{pt.name} ({pt.kind})</option>)}
                      </select>
                    ) : (
                      <span className="text-xs font-bold text-slate-200">{activePitch?.name || 'Sunny Stadium 9v9'}</span>
                    )}
                  </div>
                  <input
                    type="date"
                    value={slotDate}
                    onChange={(e) => setSlotDate(e.target.value)}
                    className="rounded-lg bg-[#070d1a] border border-slate-700 px-2.5 py-1 text-xs font-bold text-slate-200"
                  />
                </div>

                {slots.filter((s) => s.available).length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">No open slots left for {fmtDate(`${slotDate}T00:00:00`)}.</p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2">
                    {slots.filter((s) => s.available).slice(0, activeCat === 'Pitches' ? 15 : 5).map((s) => {
                      const active = selectedSlot?.hour === s.hour;
                      return (
                        <button
                          key={s.hour}
                          type="button"
                          onClick={() => {
                            setSelectedSlot(active ? null : s);
                            if (!active) setSlotHours(s.slotHours || 1);
                          }}
                          className={`p-2.5 rounded-xl border text-left transition active:scale-95 ${
                            active
                              ? 'bg-emerald-500 text-slate-950 border-emerald-300 shadow-lg shadow-emerald-500/25'
                              : 'bg-[#081322] border-emerald-500/25 hover:border-emerald-400 hover:bg-emerald-500/10'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[11px] font-black whitespace-nowrap">
                              {(s.slotHours || 1) > 1 ? `${hourLabel(s.hour)}–${hourLabel(s.hour + s.slotHours)}` : hourLabel(s.hour)}
                            </span>
                            {active && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                          </div>
                          <div className={`text-xs font-black tabular mt-0.5 ${active ? 'text-slate-950' : 'text-emerald-400'}`}>
                            {money(s.priceCents)}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Touch-Friendly POS Product Tiles Grid */}
            {activeCat !== 'Pitches' && (
              <PaginatedSection items={filteredProducts} initialPageSize={12} resetKey={`${activeCat}|${search}`}>
                {(pageProducts) => (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                    {pageProducts.map((p) => {
                      const inTicket = ticketItems.find((i) => i.id === p.id);
                      const hasPhoto = isImageSrc(p.image);
                      const out = p.stock <= 0;
                      const low = p.stock > 0 && p.stock <= 5;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => addProductToTicket(p)}
                          disabled={out}
                          className={`group relative text-left rounded-2xl bg-gradient-to-b from-[#111c33] to-[#0a1222] border overflow-hidden flex flex-col transition-all duration-150 active:scale-[0.96] disabled:opacity-40 shadow-lg ${
                            inTicket
                              ? 'border-emerald-400 ring-2 ring-emerald-400/35 shadow-emerald-500/20'
                              : 'border-white/10 hover:border-emerald-400/60 hover:-translate-y-0.5'
                          }`}
                        >
                          {/* Category Color Top Strip */}
                          <div className={`h-1 w-full bg-gradient-to-r ${catAccent(p.category)}`} />

                          {/* Live In-Ticket Quantity Bubble */}
                          {inTicket && (
                            <span className="absolute top-2.5 left-2.5 z-20 px-2 py-0.5 rounded-full bg-emerald-400 text-slate-950 text-[11px] font-black shadow-lg">
                              ×{inTicket.qty}
                            </span>
                          )}

                          {/* Stock Badge */}
                          <span
                            className={`absolute top-2.5 right-2.5 z-20 px-2 py-0.5 rounded-full text-[10px] font-black backdrop-blur-md border ${
                              out
                                ? 'bg-red-500/25 text-red-200 border-red-400/40'
                                : low
                                  ? 'bg-amber-500/25 text-amber-200 border-amber-400/40'
                                  : 'bg-black/65 text-emerald-300 border-emerald-400/30'
                            }`}
                          >
                            {out ? 'OUT' : `${p.stock} left`}
                          </span>

                          {/* Visual Stage */}
                          <div className="h-32 w-full bg-[#080f1d] grid place-items-center relative overflow-hidden">
                            <div
                              className="absolute inset-0 pointer-events-none opacity-60"
                              style={{ background: 'radial-gradient(circle at 50% 45%, rgba(16,185,129,0.2), transparent 70%)' }}
                            />
                            {hasPhoto ? (
                              <img src={p.image} alt={p.name} className="w-full h-full object-cover group-hover:scale-105 transition duration-300" />
                            ) : (
                              <div className="w-16 h-16 rounded-2xl bg-white/[0.06] border border-white/10 grid place-items-center shadow-inner group-hover:scale-110 transition">
                                <span className="text-4xl select-none">{p.image || '🛍️'}</span>
                              </div>
                            )}
                          </div>

                          {/* Tile Footer */}
                          <div className="p-3 w-full space-y-1 flex-1 flex flex-col justify-between">
                            <div>
                              <div className="font-extrabold text-xs text-white truncate group-hover:text-emerald-300 transition">
                                {p.name}
                              </div>
                              <div className="text-[10px] text-slate-400 truncate">{p.category}</div>
                            </div>
                            <div className="flex items-baseline justify-between pt-1 border-t border-white/5">
                              <span className="font-black text-sm text-emerald-400 tabular">{money(p.priceCents)}</span>
                              <span className="text-[10px] font-bold text-slate-400 tabular">{fmtKhr(p.priceCents)}</span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </PaginatedSection>
            )}
          </div>

          {/* RIGHT: REAL POS CASH REGISTER & CHECKOUT CONSOLE */}
          <aside ref={registerRef} className="lg:col-span-5 2xl:col-span-4 rounded-3xl bg-[#0b1324] border border-slate-700/80 overflow-hidden lg:sticky lg:top-20 shadow-2xl flex flex-col">
            {/* Ticket Top Bar */}
            <div className="p-4 bg-[#0f1a30] border-b border-slate-800 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="font-black text-base sm:text-lg text-white leading-tight whitespace-nowrap">{t('Current Ticket')}</h2>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/35 text-[10px] font-black tabular whitespace-nowrap shrink-0">
                      {totalQtyCount} {totalQtyCount === 1 ? 'item' : 'items'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5 whitespace-nowrap">Order #{String(recentOrders.length + 1001)} · {t(serviceMode === 'Pitch Delivery' ? 'To Pitch' : serviceMode)}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={holdCurrentTicket}
                    disabled={!ticketItems.length && !selectedSlot}
                    className="px-2.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-amber-300 text-[11px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-40 transition"
                    title="Hold / Park ticket"
                  >
                    <PauseCircle className="w-3.5 h-3.5 shrink-0" /> {t('Hold')}
                  </button>
                  <button
                    type="button"
                    onClick={clearTicket}
                    disabled={!ticketItems.length && !selectedSlot}
                    className="px-2.5 py-1.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 text-red-300 text-[11px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-40 transition"
                    title="Clear ticket"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" /> {t('Clear')}
                  </button>
                </div>
              </div>

              {/* Service Mode Tabs (Counter / Pitch Delivery / Pickup) */}
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#070d1a] border border-slate-800">
                {[
                  ['Counter', Store],
                  ['Pitch Delivery', Truck],
                  ['Pickup', Footprints]
                ].map(([mode, Icon]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setServiceMode(mode)}
                    className={`py-1.5 px-2 rounded-lg text-[11px] font-extrabold flex items-center justify-center gap-1 transition ${
                      serviceMode === mode
                        ? 'bg-emerald-500 text-slate-950 shadow'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3 h-3 shrink-0" />
                    <span className="truncate">{t(mode === 'Pitch Delivery' ? 'To Pitch' : mode)}</span>
                  </button>
                ))}
              </div>

              {/* Customer Details Strip */}
              <div className="grid grid-cols-2 gap-2">
                <div className="flex items-center gap-1.5 px-3 rounded-xl bg-[#070d1a] border border-slate-700/80 focus-within:border-emerald-400 focus-within:ring-2 focus-within:ring-emerald-400/25 transition">
                  <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <input
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Customer"
                    className="w-full bg-transparent py-2 text-xs font-bold text-white outline-none"
                  />
                </div>
                <div className="flex items-center gap-1.5 px-3 rounded-xl bg-[#070d1a] border border-slate-700/80 focus-within:border-emerald-400 focus-within:ring-2 focus-within:ring-emerald-400/25 transition">
                  <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <input
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="+855 phone"
                    className="w-full bg-transparent py-2 text-xs text-white outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Scrollable Line Items Area */}
            <div className="p-3.5 max-h-64 min-h-[140px] overflow-y-auto space-y-2 bg-[#080f1d]">
              {selectedSlot && (
                <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/35 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-black text-emerald-300 truncate">🏟️ {activePitch?.name}</div>
                    <div className="text-[11px] text-slate-300">{fmtDate(`${slotDate}T00:00:00`)} · {hourLabel(selectedSlot.hour)}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <select
                      value={slotHours}
                      onChange={(e) => setSlotHours(Number(e.target.value))}
                      className="bg-slate-950 border border-emerald-500/40 rounded-lg px-1.5 py-1 text-xs font-black text-emerald-300"
                    >
                      {[1, 2, 3, 4].map((h) => <option key={h} value={h}>{h}h</option>)}
                    </select>
                    <strong className="tabular font-black text-emerald-400 w-14 text-right">{money(bookingSubtotal)}</strong>
                    <button type="button" onClick={() => setSelectedSlot(null)} className="text-slate-400 hover:text-red-400">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {!ticketItems.length && !selectedSlot ? (
                <div className="py-10 text-center space-y-2">
                  <div className="w-12 h-12 rounded-2xl bg-white/[0.04] border border-white/10 grid place-items-center mx-auto text-slate-500">
                    <ShoppingBag className="w-5 h-5" />
                  </div>
                  <p className="text-xs font-bold text-slate-400">{t('Register Ready')}</p>
                  <p className="text-[11px] text-slate-500">{t('Tap any product or pitch slot on the left to ring up a sale.')}</p>
                </div>
              ) : (
                ticketItems.map((item) => (
                  <div
                    key={item.id}
                    className="p-2.5 rounded-xl bg-[#0e182d] border border-slate-800/90 flex items-center gap-2.5 text-xs"
                  >
                    <div className="w-9 h-9 rounded-lg bg-slate-950 border border-slate-800 grid place-items-center overflow-hidden shrink-0">
                      {isImageSrc(item.image) ? (
                        <img src={item.image} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-lg">{item.image || '🛍️'}</span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-white truncate">{item.name}</div>
                      <div className="flex items-center gap-2 text-[10px] text-slate-400">
                        <span className="tabular">{money(item.priceCents)} each</span>
                        {item.note && <span className="px-1.5 py-0.5 rounded bg-amber-400/15 text-amber-300 font-bold truncate">{item.note}</span>}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const next = item.note ? '' : 'Cold / Priority';
                        setItemNote(item.id, next);
                      }}
                      className={`p-1 rounded-lg border text-[10px] shrink-0 transition ${
                        item.note ? 'bg-amber-400/20 border-amber-400/40 text-amber-300' : 'border-transparent text-slate-500 hover:text-slate-300'
                      }`}
                      title="Toggle quick item note"
                    >
                      <StickyNote className="w-3.5 h-3.5" />
                    </button>
                    <div className="flex items-center gap-1 bg-slate-950 rounded-full p-0.5 border border-slate-700 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateQty(item.id, -1)}
                        className="w-6 h-6 rounded-full bg-slate-800 hover:bg-slate-700 grid place-items-center text-white"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-5 text-center font-black tabular text-white">{item.qty}</span>
                      <button
                        type="button"
                        onClick={() => updateQty(item.id, 1)}
                        className="w-6 h-6 rounded-full bg-emerald-500 hover:bg-emerald-400 grid place-items-center text-slate-950"
                      >
                        <Plus className="w-3 h-3 stroke-[3]" />
                      </button>
                    </div>
                    <div className="text-right w-14 shrink-0">
                      <div className="font-black text-emerald-400 tabular">{money(item.priceCents * item.qty)}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      className="text-slate-500 hover:text-red-400 shrink-0"
                      title="Remove line"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>

            {/* POS Discount, Payment Tender, Numpad & Charge Console */}
            <div className="p-4 bg-[#0d1629] border-t border-slate-800 space-y-3.5">
              {/* Quick Discount Bar */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold text-slate-400 flex items-center gap-1">
                  <Percent className="w-3 h-3 text-amber-400" /> {t('Discount')}
                </span>
                <div className="flex items-center gap-1">
                  {[0, 5, 10, 15, 20].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setDiscountPct(pct)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-black transition ${
                        discountPct === pct
                          ? 'bg-amber-400 text-slate-950 shadow'
                          : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-white'
                      }`}
                    >
                      {pct === 0 ? t('None') : `${pct}%`}
                    </button>
                  ))}
                </div>
              </div>

              {/* Register LCD Total Display (USD + KHR) */}
              <div className="p-3.5 rounded-2xl bg-[#050a14] border border-emerald-500/35 space-y-1">
                <div className="flex justify-between text-[11px] text-slate-400">
                  <span>{t('Subtotal')}</span>
                  <span className="tabular font-bold">{money(rawSubtotal)}</span>
                </div>
                {discountCents > 0 && (
                  <div className="flex justify-between text-[11px] text-amber-300 font-bold">
                    <span>POS Discount ({discountPct}%)</span>
                    <span className="tabular">−{money(discountCents)}</span>
                  </div>
                )}
                <div className="flex items-baseline justify-between pt-1.5 border-t border-white/10">
                  <span className="text-sm font-black uppercase tracking-wider text-slate-200">{t('Total')}</span>
                  <div className="text-right">
                    <div className="text-3xl font-black text-emerald-400 tabular leading-none">{money(grandTotal)}</div>
                    <div className="text-xs font-extrabold text-slate-400 tabular mt-1">{fmtKhr(grandTotal)}</div>
                  </div>
                </div>
              </div>

              {/* Payment Method Selector */}
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  ['Cash', Banknote],
                  ['KHQR', QrCode],
                  ['Card', CreditCard]
                ].map(([m, Icon]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setPayMethod(m);
                      if (m === 'KHQR' && grandTotal > 0) setKhqrZoomOpen(true);
                    }}
                    className={`py-2.5 rounded-xl border text-xs font-black flex items-center justify-center gap-1.5 transition ${
                      payMethod === m
                        ? 'bg-emerald-500 text-slate-950 border-emerald-300 shadow-lg shadow-emerald-500/20'
                        : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <Icon className="w-4 h-4" /> {t(m)}
                  </button>
                ))}
              </div>

              {/* Cash Tender Quick Bills (USD & KHR) + Optional Numpad */}
              {payMethod === 'Cash' && grandTotal > 0 && (
                <div className="p-3 rounded-2xl bg-[#070d1a] border border-slate-800 space-y-2.5">
                  <div className="flex items-center gap-1.5">
                    <div className="flex rounded-xl bg-slate-900 border border-slate-700 p-0.5 shrink-0">
                      {['USD', 'KHR'].map((cur) => (
                        <button
                          key={cur}
                          type="button"
                          onClick={() => { setCashCurrency(cur); setCashTendered(''); }}
                          className={`px-2 py-1 rounded-lg text-[10px] font-black transition ${
                            cashCurrency === cur ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {cur === 'USD' ? '$' : '៛'}
                        </button>
                      ))}
                    </div>
                    <input
                      type="number"
                      step={cashCurrency === 'KHR' ? '1000' : '0.5'}
                      min="0"
                      value={cashTendered}
                      onChange={(e) => setCashTendered(e.target.value)}
                      placeholder={cashCurrency === 'KHR' ? 'Riel received (e.g. 50000)' : `Cash received (min ${money(grandTotal)})`}
                      className="flex-1 min-w-0 rounded-xl bg-slate-900 border border-slate-700 focus:border-emerald-400 px-3 py-2 text-xs font-black text-white outline-none tabular"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNumpad((v) => !v)}
                      className={`p-2 rounded-xl border transition shrink-0 ${
                        showNumpad
                          ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                          : 'bg-slate-900 text-slate-300 border-slate-700 hover:text-white'
                      }`}
                      title="Toggle Touch Numpad"
                    >
                      <Calculator className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Quick Cash Bills */}
                  {cashCurrency === 'USD' ? (
                    <div className="grid grid-cols-5 gap-1">
                      <button
                        type="button"
                        onClick={() => setCashTendered((grandTotal / 100).toFixed(2))}
                        className="py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-[10px] font-black"
                      >
                        Exact
                      </button>
                      {[5, 10, 20, 50].map((bill) => (
                        <button
                          key={bill}
                          type="button"
                          onClick={() => setCashTendered(String(bill))}
                          className="py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-[11px] font-black tabular"
                        >
                          ${bill}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="grid grid-cols-5 gap-1">
                      <button
                        type="button"
                        onClick={() => setCashTendered(String(Math.round((grandTotal / 100) * KHR_RATE)))}
                        className="py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-[10px] font-black"
                      >
                        Exact
                      </button>
                      {[10000, 20000, 40000, 100000].map((riel) => (
                        <button
                          key={riel}
                          type="button"
                          onClick={() => setCashTendered(String(riel))}
                          className="py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-[10px] font-black tabular"
                        >
                          {riel / 1000}k ៛
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Touch Cashier Numpad */}
                  {showNumpad && (
                    <div className="grid grid-cols-3 gap-1.5 pt-1">
                      {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'BACK'].map((k) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => pressNumpad(k)}
                          className="py-2 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-95 border border-slate-700 font-black text-sm text-white grid place-items-center transition"
                        >
                          {k === 'BACK' ? <Delete className="w-4 h-4 text-red-400" /> : k}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Change Due / Remaining Banner */}
                  {changeDue > 0 && (
                    <div className="p-2 rounded-xl bg-amber-400/15 border border-amber-400/40 flex items-center justify-between text-xs font-black text-amber-300">
                      <span>{t('CHANGE DUE')}</span>
                      <span className="tabular">{money(changeDue)} ({fmtKhr(changeDue)})</span>
                    </div>
                  )}
                  {remainingDue > 0 && (
                    <div className="p-2 rounded-xl bg-red-500/15 border border-red-500/40 flex items-center justify-between text-xs font-black text-red-300">
                      <span>{t('STILL OWED')}</span>
                      <span className="tabular">{money(remainingDue)}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Compact KHQR Trigger Pill (Opens Popup Modal) */}
              {payMethod === 'KHQR' && grandTotal > 0 && (
                <button
                  type="button"
                  onClick={() => setKhqrZoomOpen(true)}
                  className="w-full p-3 rounded-2xl bg-gradient-to-r from-[#E1232E]/20 via-[#121d38] to-[#080f1e] hover:brightness-110 border border-[#E1232E]/50 flex items-center justify-between gap-3 transition text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[#E1232E] text-white grid place-items-center shrink-0 shadow">
                      <QrCode className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] font-black uppercase tracking-wider text-rose-300">ABA / BAKONG KHQR</div>
                      <div className="text-xs font-bold text-white truncate">{t('Tap to open Customer QR Popup')}</div>
                    </div>
                  </div>
                  <span className="px-3 py-1.5 rounded-xl bg-[#E1232E] text-white text-[11px] font-black shrink-0 inline-flex items-center gap-1 shadow">
                    <Maximize2 className="w-3.5 h-3.5" /> {t('Show QR')}
                  </span>
                </button>
              )}

              {/* Card Terminal Ready Banner */}
              {payMethod === 'Card' && grandTotal > 0 && (
                <div className="p-3.5 rounded-2xl bg-gradient-to-br from-[#121d38] to-[#080f1e] border border-indigo-400/40 flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-indigo-500/20 border border-indigo-400/40 grid place-items-center shrink-0">
                    <CreditCard className="w-5 h-5 text-indigo-300" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-black uppercase tracking-wider text-indigo-300">POS CARD TERMINAL READY</div>
                    <div className="text-xs font-bold text-white">Tap, Insert, or Swipe Card ({money(grandTotal)})</div>
                    <div className="text-[10px] text-slate-400">Visa · Mastercard · UnionPay · Apple Pay</div>
                  </div>
                </div>
              )}

              {/* Big POS Charge Button */}
              <button
                type="button"
                disabled={busy || (!ticketItems.length && !selectedSlot)}
                onClick={handleCharge}
                className="w-full py-4 rounded-2xl bg-gradient-to-r from-emerald-500 via-emerald-400 to-teal-400 hover:brightness-110 active:scale-[0.99] text-slate-950 font-black text-base shadow-[0_10px_28px_rgba(16,185,129,0.35)] disabled:opacity-35 transition flex items-center justify-center gap-2"
              >
                {busy ? (
                  t('Processing Sale…')
                ) : (
                  <>
                    <span>{t('CHARGE')} {money(grandTotal)}</span>
                    {grandTotal > 0 && <span className="text-xs font-extrabold opacity-80">({fmtKhr(grandTotal)})</span>}
                  </>
                )}
              </button>
            </div>
          </aside>
        </div>

        {/* Mobile / iPad Portrait Floating Ticket Jump Bar */}
        {totalQtyCount > 0 && (
          <div className="lg:hidden fixed bottom-3 inset-x-3 z-40">
            <button
              type="button"
              onClick={() => registerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black text-sm shadow-2xl flex items-center justify-between"
            >
              <span className="flex items-center gap-2">
                <ShoppingBag className="w-4 h-4" />
                {totalQtyCount} item{totalQtyCount === 1 ? '' : 's'} in Ticket
              </span>
              <span className="flex items-center gap-1.5 tabular">
                {money(grandTotal)} <ArrowDown className="w-4 h-4" />
              </span>
            </button>
          </div>
        )}

        {/* Shift Z-Report Modal */}
        {shiftOpen && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm grid place-items-center p-4 animate-backdrop" onClick={() => setShiftOpen(false)}>
            <div className="w-full max-w-md rounded-3xl bg-[#0d172a] border border-emerald-500/40 p-6 space-y-4 shadow-2xl animate-modal-pop" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div>
                  <h2 className="text-lg font-black text-white flex items-center gap-2">
                    <BarChart3 className="w-5 h-5 text-emerald-400" /> Shift Z-Report Summary
                  </h2>
                  <p className="text-xs text-slate-400">Cashier: {me.displayName} · {fmtDate(`${todayIso}T00:00:00`)}</p>
                </div>
                <button type="button" onClick={() => setShiftOpen(false)} className="w-8 h-8 rounded-full bg-slate-800 grid place-items-center"><X className="w-4 h-4" /></button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-2xl bg-[#081020] border border-white/10">
                  <div className="text-[10px] font-bold uppercase text-slate-400">{t('Today Gross Sales')}</div>
                  <div className="text-2xl font-black text-emerald-400 tabular mt-0.5">{money(todayRevenueCents)}</div>
                  <div className="text-[10px] text-slate-400 tabular">{fmtKhr(todayRevenueCents)}</div>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#081020] border border-white/10">
                  <div className="text-[10px] font-bold uppercase text-slate-400">{t('Tickets Closed')}</div>
                  <div className="text-2xl font-black text-white tabular mt-0.5">{todayOrders.length}</div>
                  <div className="text-[10px] text-emerald-300 font-bold">{t('Shift Open')}</div>
                </div>
              </div>

              <div className="space-y-2 p-3.5 rounded-2xl bg-[#081020] border border-white/10 text-xs">
                <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1">Tender Breakdown</div>
                <div className="flex justify-between"><span className="text-slate-300">💵 Cash Drawer</span><strong className="tabular text-emerald-300">{money(shiftCashCents)}</strong></div>
                <div className="flex justify-between"><span className="text-slate-300">📱 ABA / Bakong KHQR</span><strong className="tabular text-sky-300">{money(shiftKhqrCents)}</strong></div>
                <div className="flex justify-between"><span className="text-slate-300">💳 Card Terminal</span><strong className="tabular text-indigo-300">{money(shiftCardCents)}</strong></div>
              </div>

              <button
                type="button"
                onClick={() => printReceipt({
                  title: 'POS SHIFT Z-REPORT',
                  receiptNo: `Z-${todayIso.replace(/-/g, '')}`,
                  dateText: new Date().toLocaleString(),
                  customerName: `Cashier: ${me.displayName}`,
                  paymentMethod: 'All Tenders',
                  status: `${todayOrders.length} TICKETS`,
                  items: [
                    { name: 'Cash Drawer Sales', qty: 1, totalCents: shiftCashCents },
                    { name: 'ABA / Bakong KHQR Sales', qty: 1, totalCents: shiftKhqrCents },
                    { name: 'Card Terminal Sales', qty: 1, totalCents: shiftCardCents }
                  ],
                  subtotalCents: todayRevenueCents,
                  totalCents: todayRevenueCents,
                  paidCents: todayRevenueCents
                })}
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black text-xs flex items-center justify-center gap-2 shadow-lg"
              >
                <Printer className="w-4 h-4" /> Print Shift Z-Report
              </button>
            </div>
          </div>
        )}

        {/* Fullscreen Customer KHQR Scan Standee Modal */}
        {khqrZoomOpen && typeof document !== 'undefined' && createPortal(
          <div
            className="fixed inset-0 z-[9999] bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 animate-backdrop"
            onClick={() => setKhqrZoomOpen(false)}
          >
            <div
              className="w-full max-w-sm sm:max-w-md max-h-[92dvh] overflow-y-auto rounded-3xl bg-white text-slate-950 shadow-2xl border-4 border-[#E1232E] animate-modal-pop"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="bg-[#E1232E] px-5 py-3.5 flex items-center justify-between text-white">
                <div>
                  <div className="font-black text-xl tracking-wider leading-none">KHQR</div>
                  <div className="text-[11px] font-bold opacity-90 mt-0.5">ABA · BAKONG · ALL CAMBODIA BANKS</div>
                </div>
                <button
                  type="button"
                  onClick={() => setKhqrZoomOpen(false)}
                  className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 grid place-items-center transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="px-5 py-3 border-b-2 border-dashed border-slate-200 flex items-end justify-between">
                <div>
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    {bakongInfo?.merchantName || 'Sunny Sport Club · Stadium 9v9'}{bakongInfo?.accountId ? ` · ${bakongInfo.accountId}` : ''}
                  </div>
                  <div className="text-3xl font-black text-slate-950 tabular leading-none mt-1">{money(grandTotal)}</div>
                </div>
                <div className="text-right">
                  <div className="text-base font-black text-[#E1232E] tabular">{fmtKhr(grandTotal)}</div>
                  <div className="text-[11px] font-bold text-slate-500">{customerName}</div>
                </div>
              </div>

              <div className="p-4 sm:p-5 flex flex-col items-center gap-3 bg-white">
                <div className="relative p-2.5 rounded-3xl border-2 border-slate-200 bg-white shadow-md">
                  {!qrImgErr ? (
                    <img
                      src={khqrSrc}
                      alt="Fullscreen KHQR Payment Code"
                      onError={() => setQrImgErr(true)}
                      className="w-52 h-52 sm:w-64 sm:h-64 max-w-full object-contain rounded-2xl"
                    />
                  ) : (
                    <div className="w-52 h-52 sm:w-64 sm:h-64 grid place-items-center bg-slate-50 rounded-2xl">
                      <QrCode className="w-40 h-40 sm:w-48 sm:h-48 text-slate-950" />
                    </div>
                  )}
                  {!customKhqr && (
                    <span className="absolute inset-0 m-auto w-11 h-11 rounded-full bg-[#E1232E] text-white border-4 border-white font-black text-base grid place-items-center shadow-xl pointer-events-none">
                      $
                    </span>
                  )}
                </div>

                <div className="w-full flex items-center justify-between gap-2 text-xs px-1">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold cursor-pointer transition">
                    <Upload className="w-3.5 h-3.5 text-[#E1232E]" /> {customKhqr ? 'Change My KHQR' : 'Upload My KHQR'}
                    <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleUploadKhqr} className="hidden" />
                  </label>
                  {customKhqr ? (
                    <button
                      type="button"
                      onClick={() => {
                        setCustomKhqr('');
                        setQrImgErr(false);
                        try { localStorage.removeItem('sunny_pos_khqr_img'); } catch { /* ignore */ }
                      }}
                      className="text-red-600 hover:underline font-bold"
                    >
                      Reset Auto QR
                    </button>
                  ) : (
                    <span className="text-slate-500 font-semibold">Waiting for scan…</span>
                  )}
                </div>

                <div className="w-full grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setKhqrZoomOpen(false)}
                    className="py-2.5 rounded-2xl bg-slate-200 hover:bg-slate-300 text-slate-800 font-extrabold text-sm transition"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setKhqrZoomOpen(false);
                      await handleCharge();
                    }}
                    className="py-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm shadow-lg transition"
                  >
                    ✓ Paid · Complete Sale
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

        {/* Thermal Paper POS Receipt Popup */}
        {receiptModal && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm grid place-items-center p-4 animate-backdrop" onClick={() => setReceiptModal(null)}>
            <div className="w-full max-w-sm rounded-3xl overflow-hidden bg-[#0d172a] border border-emerald-500/50 shadow-2xl animate-modal-pop" onClick={(e) => e.stopPropagation()}>
              {/* Paid Header Banner */}
              <div className="bg-gradient-to-r from-emerald-500 to-teal-400 p-4 text-slate-950 text-center">
                <CheckCircle2 className="w-10 h-10 mx-auto mb-1" />
                <h2 className="text-lg font-black uppercase tracking-wider">{t('Payment Successful')}</h2>
                <p className="text-xs font-bold opacity-85">Receipt #{receiptModal.id} · {receiptModal.payMethod} · {receiptModal.serviceMode}</p>
              </div>

              {/* Paper Thermal Receipt Body */}
              <div className="p-5 bg-white text-slate-900 font-mono text-xs space-y-3">
                <div className="text-center border-b border-dashed border-slate-300 pb-2.5">
                  <div className="font-black text-sm tracking-tight">SUNNY SPORT CLUB · STADIUM 9V9</div>
                  <div className="text-[10px] text-slate-500">Phnom Penh, Cambodia · +855 16 212 268</div>
                  <div className="text-[10px] text-slate-500 mt-0.5">{new Date(receiptModal.createdAt).toLocaleString()}</div>
                </div>

                <div className="space-y-1 text-[11px] border-b border-dashed border-slate-300 pb-2.5">
                  <div className="flex justify-between"><span className="text-slate-500">Customer:</span><strong>{receiptModal.customer}</strong></div>
                  <div className="flex justify-between"><span className="text-slate-500">Cashier:</span><strong>{receiptModal.cashier}</strong></div>
                  <div className="flex justify-between"><span className="text-slate-500">Payment:</span><strong>{receiptModal.payMethod}</strong></div>
                </div>

                <div className="space-y-1.5 border-b border-dashed border-slate-300 pb-2.5">
                  {receiptModal.booking && (
                    <div className="flex justify-between gap-2">
                      <span>1× {receiptModal.booking.pitchName} ({hourLabel(receiptModal.booking.startHour)}, {receiptModal.booking.hours}h)</span>
                      <strong className="tabular">{money(receiptModal.booking.totalCents)}</strong>
                    </div>
                  )}
                  {receiptModal.items.map((i) => (
                    <div key={i.id} className="flex justify-between gap-2">
                      <span>{i.qty}× {i.name}</span>
                      <strong className="tabular">{money(i.priceCents * i.qty)}</strong>
                    </div>
                  ))}
                </div>

                <div className="space-y-1">
                  {receiptModal.discountCents > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>POS Discount ({receiptModal.discountPct}%)</span>
                      <span className="tabular">−{money(receiptModal.discountCents)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-base font-black pt-1">
                    <span>{t('TOTAL')}</span>
                    <span className="tabular">{money(receiptModal.totalCents)}</span>
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-500">
                    <span>{t('KHR Equivalent')}</span>
                    <span className="tabular font-bold">{fmtKhr(receiptModal.totalCents)}</span>
                  </div>
                  {receiptModal.changeDue > 0 && (
                    <div className="flex justify-between text-xs font-black text-amber-700 pt-1 border-t border-dashed border-slate-300">
                      <span>{t('CHANGE DUE')}</span>
                      <span className="tabular">{money(receiptModal.changeDue)}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="p-4 bg-[#0d172a] flex gap-2">
                <button
                  type="button"
                  onClick={() => printReceipt({
                    title: 'POS SALES RECEIPT',
                    receiptNo: `POS-${receiptModal.id}`,
                    dateText: new Date(receiptModal.createdAt).toLocaleString(),
                    customerName: receiptModal.customer,
                    customerPhone: receiptModal.phone || '',
                    paymentMethod: `${receiptModal.payMethod} (${receiptModal.serviceMode})`,
                    status: 'PAID',
                    items: [
                      ...(receiptModal.booking ? [{
                        name: `${receiptModal.booking.pitchName || 'Sunny Stadium 9v9'}`,
                        sub: `${hourLabel(receiptModal.booking.startHour)} (${receiptModal.booking.hours}h)`,
                        qty: 1,
                        totalCents: receiptModal.booking.totalCents
                      }] : []),
                      ...receiptModal.items.map((i) => ({
                        name: i.name,
                        qty: i.qty,
                        totalCents: i.priceCents * i.qty
                      }))
                    ],
                    subtotalCents: receiptModal.subtotalCents,
                    discountCents: receiptModal.discountCents || 0,
                    totalCents: receiptModal.totalCents,
                    paidCents: receiptModal.totalCents
                  })}
                  className="flex-1 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 font-extrabold text-xs text-white flex items-center justify-center gap-1.5 transition"
                >
                  <Printer className="w-4 h-4 text-emerald-400" /> Print Receipt
                </button>
                <button
                  type="button"
                  onClick={() => setReceiptModal(null)}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs transition"
                >
                  New Sale
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Held / Parked Tickets Modal */}
        {heldOpen && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm grid place-items-center p-4" onClick={() => setHeldOpen(false)}>
            <div className="w-full max-w-md rounded-3xl bg-[#0d172a] border border-amber-400/40 p-6 space-y-4 shadow-2xl max-h-[80vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-black flex items-center gap-2">
                  <PauseCircle className="w-5 h-5 text-amber-400" /> Held Tickets ({heldTickets.length})
                </h2>
                <button type="button" onClick={() => setHeldOpen(false)} className="w-8 h-8 rounded-full bg-slate-800 grid place-items-center"><X className="w-4 h-4" /></button>
              </div>
              <div className="overflow-y-auto space-y-2.5">
                {!heldTickets.length ? (
                  <p className="text-sm text-slate-400 py-6 text-center">No parked tickets. Click <strong>Hold</strong> on the register to save a customer's order while serving someone else.</p>
                ) : heldTickets.map((h) => (
                  <div key={h.id} className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-black text-sm text-white">{h.id} · {h.customerName}</div>
                      <div className="text-xs text-slate-400 truncate">
                        {h.ticketItems.length} product(s){h.selectedSlot ? ' + Pitch slot' : ''} · Parked {h.parkedAt}
                      </div>
                      <div className="text-sm font-black text-emerald-400 tabular mt-0.5">{money(h.totalCents)}</div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => recallTicket(h)}
                        className="px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center gap-1"
                      >
                        <PlayCircle className="w-3.5 h-3.5" /> Recall
                      </button>
                      <button
                        type="button"
                        onClick={() => setHeldTickets((prev) => prev.filter((x) => x.id !== h.id))}
                        className="p-2 rounded-xl bg-red-600/20 text-red-300 hover:bg-red-600 hover:text-white"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Recent POS Transactions Popup */}
        {historyOpen && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm grid place-items-center p-4" onClick={() => setHistoryOpen(false)}>
            <div className="w-full max-w-lg rounded-3xl bg-[#0d172a] border border-slate-700 p-6 space-y-4 shadow-2xl max-h-[80vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-black">{t('Recent POS Sales')}</h2>
                <button type="button" onClick={() => setHistoryOpen(false)} className="w-8 h-8 rounded-full bg-slate-800 grid place-items-center"><X className="w-4 h-4" /></button>
              </div>
              <div className="overflow-y-auto space-y-2.5">
                {!recentOrders.length ? (
                  <p className="text-sm text-slate-400">No recent orders recorded yet.</p>
                ) : recentOrders.slice(0, 20).map((o) => (
                  <div key={o.id} className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-bold text-white">#{o.id} · {o.contactName}</div>
                      <div className="text-slate-400 truncate">{(o.items || []).map((i) => `${i.qty}x ${i.name}`).join(', ')}</div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <div className="font-black text-emerald-400 tabular">{money(o.totalCents)}</div>
                        <span className="text-[10px] uppercase text-slate-400">{o.status}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => printReceipt({
                          title: 'POS ORDER RECEIPT',
                          receiptNo: `ORD-${o.id}`,
                          dateText: fmtDate(o.createdAt),
                          customerName: o.contactName || o.userName || 'Walk-in',
                          customerPhone: o.contactPhone || '',
                          paymentMethod: o.address || 'POS Counter',
                          status: o.status,
                          items: (o.items || []).map((i) => ({ name: i.name, qty: i.qty, totalCents: i.lineTotalCents || i.unitPriceCents * i.qty })),
                          subtotalCents: o.subtotalCents || o.totalCents,
                          discountCents: o.discountCents || 0,
                          totalCents: o.totalCents
                        })}
                        className="p-2 rounded-lg bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 text-slate-300 transition"
                        title="Print Receipt"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminShell>
  );
}
