import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, Trash2, Printer, CreditCard, Banknote, QrCode, Receipt, X, CheckCircle2, Clock } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { api, money, hourLabel, isoDate, fmtDate } from '../lib/api.js';
import { printReceipt } from '../lib/print.js';
import { AdminShell } from '../components/AdminShell.jsx';
import { PaginatedSection } from '../components/Pagination.jsx';

export function DashboardPage() {
  const { me, isStaff, addToast, t } = useApp();
  const navigate = useNavigate();

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [pitches, setPitches] = useState([]);
  const [slots, setSlots] = useState([]);
  const [recentOrders, setRecentOrders] = useState([]);

  // POS Filters & Ticket State
  const [activeCat, setActiveCat] = useState('All');
  const [search, setSearch] = useState('');
  const [ticketItems, setTicketItems] = useState([]);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [slotHours, setSlotHours] = useState(1);
  const [customerName, setCustomerName] = useState('Walk-in Customer');
  const [customerPhone, setCustomerPhone] = useState('');
  const [payMethod, setPayMethod] = useState('Cash');
  const [cashTendered, setCashTendered] = useState('');
  const [busy, setBusy] = useState(false);

  // Popups
  const [receiptModal, setReceiptModal] = useState(null);
  const [historyOpen, setHistoryOpen] = useState(false);

  const today = isoDate();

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

    if (pitchList[0]) {
      const sRes = await api(`/api/pitches/${pitchList[0].id}/slots?date=${today}`).catch(() => ({ slots: [] }));
      setSlots(sRes.slots || []);
    }
  };

  useEffect(() => {
    loadData();
    if (me?.displayName) setCustomerName(me.displayName);
  }, [me]);

  const addProductToTicket = (p) => {
    if (p.stock <= 0) { addToast(`${p.name} is out of stock.`, 'error'); return; }
    setTicketItems((prev) => {
      const idx = prev.findIndex((i) => i.id === p.id);
      if (idx >= 0) {
        const nextQty = Math.min(p.stock, prev[idx].qty + 1);
        return prev.map((i, k) => (k === idx ? { ...i, qty: nextQty } : i));
      }
      return [...prev, { id: p.id, name: p.name, priceCents: p.priceCents, qty: 1, stock: p.stock }];
    });
  };

  const updateQty = (id, delta) => {
    setTicketItems((prev) =>
      prev
        .map((i) => (i.id === id ? { ...i, qty: Math.min(i.stock, i.qty + delta) } : i))
        .filter((i) => i.qty > 0)
    );
  };

  const clearTicket = () => {
    setTicketItems([]);
    setSelectedSlot(null);
    setCashTendered('');
  };

  const itemsSubtotal = ticketItems.reduce((sum, i) => sum + i.priceCents * i.qty, 0);
  const bookingSubtotal = selectedSlot
    ? Math.round((selectedSlot.priceCents / (selectedSlot.slotHours || 1)) * slotHours)
    : 0;
  const grandTotal = itemsSubtotal + bookingSubtotal;
  const tenderedCents = Math.round((Number(cashTendered) || 0) * 100);
  const changeDue = payMethod === 'Cash' && tenderedCents > grandTotal ? tenderedCents - grandTotal : 0;

  const filteredProducts = products.filter((p) => {
    if (activeCat !== 'All' && activeCat !== 'Pitches' && p.category !== activeCat) return false;
    if (search.trim() && !p.name.toLowerCase().includes(search.trim().toLowerCase())) return false;
    return true;
  });

  const handleCharge = async () => {
    if (!me) { addToast('Please sign in to process POS sales.', 'info'); navigate('/login'); return; }
    if (!ticketItems.length && !selectedSlot) { addToast('Add a product or pitch slot first.', 'info'); return; }
    setBusy(true);
    try {
      let createdOrder = null;
      let createdBooking = null;

      if (ticketItems.length) {
        await api('/api/cart', { method: 'DELETE' }).catch(() => {});
        for (const item of ticketItems) {
          await api('/api/cart', { method: 'POST', body: { productId: item.id, qty: item.qty } });
        }
        const oRes = await api('/api/orders', {
          method: 'POST',
          body: {
            contactName: customerName.trim() || me.displayName,
            contactPhone: customerPhone.trim() || me.phone || '',
            address: `POS Counter · ${payMethod}`,
            note: `POS Sale (${payMethod})`
          }
        });
        createdOrder = oRes.order;
      }

      if (selectedSlot && pitches[0]) {
        const bRes = await api('/api/bookings', {
          method: 'POST',
          body: {
            pitchId: pitches[0].id,
            date: today,
            startHour: selectedSlot.hour,
            hours: slotHours,
            note: `POS Ticket · ${customerName.trim() || me.displayName} (${payMethod})`
          }
        });
        createdBooking = bRes.booking;
      }

      setReceiptModal({
        id: createdOrder?.id || createdBooking?.id || Date.now(),
        customer: customerName.trim() || me.displayName,
        payMethod,
        items: ticketItems,
        booking: createdBooking || (selectedSlot ? { pitchName: pitches[0]?.name, startHour: selectedSlot.hour, hours: slotHours, totalCents: bookingSubtotal } : null),
        totalCents: grandTotal,
        changeDue,
        createdAt: new Date().toISOString()
      });

      addToast('POS Sale completed!', 'success');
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
      {/* POS Top Bar */}
      <div className="flex items-center justify-between flex-wrap gap-3 p-4 rounded-2xl bg-[#0f192d] border border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 grid place-items-center font-black">
            POS
          </div>
          <div>
            <h1 className="text-2xl font-black leading-tight">{t('Stadium 9v9 · POS Register')}</h1>
            <p className="text-xs text-slate-400">Tap products or 9v9 pitch slots to build a ticket and charge.</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setHistoryOpen(true)}
            className="px-4 py-2 rounded-full bg-white/5 hover:bg-white/10 border border-slate-700 text-xs font-bold flex items-center gap-1.5"
          >
            <Receipt className="w-4 h-4 text-emerald-400" /> {t('Recent Sales')} ({recentOrders.length})
          </button>
          <Link to="/stadium" className="px-4 py-2 rounded-full bg-white/5 hover:bg-white/10 border border-slate-700 text-xs font-bold">
            {t('Full Calendar')}
          </Link>
        </div>
      </div>

      {/* Main Split POS Layout */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Left: Product & Pitch Catalog */}
        <div className="lg:col-span-8 space-y-4">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="flex-1 flex items-center gap-2 px-4 rounded-xl bg-[#0f192d] border border-slate-800 focus-within:border-emerald-500">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search item, SKU, drink, jersey…"
                className="w-full bg-transparent py-2.5 text-sm outline-none"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {['All', 'Pitches', ...categories].map((cat) => (
                <button
                  key={cat}
                  onClick={() => setActiveCat(cat)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                    activeCat === cat ? 'bg-emerald-500 text-slate-950 font-extrabold' : 'bg-[#0f192d] text-slate-300 border border-slate-800'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Quick 9v9 Pitch Slots Strip */}
          {(activeCat === 'All' || activeCat === 'Pitches') && slots.length > 0 && (
            <div className="p-4 rounded-2xl bg-[#0f192d] border border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" /> Today · {pitches[0]?.name || 'Sunny Stadium 9v9'}
                </span>
                <span className="text-xs text-slate-400">{fmtDate(`${today}T00:00:00`)}</span>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {slots.filter((s) => s.available).slice(0, 6).map((s) => {
                  const active = selectedSlot?.hour === s.hour;
                  return (
                    <button
                      key={s.hour}
                      onClick={() => {
                        setSelectedSlot(active ? null : s);
                        if (!active) setSlotHours(s.slotHours || 1);
                      }}
                      className={`p-2 rounded-xl border text-center transition ${
                        active ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-black' : 'bg-emerald-500/10 border-emerald-500/30 hover:bg-emerald-500/20'
                      }`}
                    >
                      <div className="text-xs font-bold whitespace-nowrap">
                        {(s.slotHours || 1) > 1 ? `${hourLabel(s.hour)}–${hourLabel(s.hour + s.slotHours)}` : hourLabel(s.hour)}
                      </div>
                      <div className={`text-[11px] tabular ${active ? 'text-slate-950' : 'text-emerald-400'}`}>{money(s.priceCents)}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* POS Product Tiles Grid */}
          {activeCat !== 'Pitches' && (
            <PaginatedSection items={filteredProducts} initialPageSize={8} resetKey={`${activeCat}|${search}`}>
              {(pageProducts) => (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {pageProducts.map((p) => (
                <button
                  key={p.id}
                  onClick={() => addProductToTicket(p)}
                  disabled={p.stock <= 0}
                  className="text-left rounded-2xl bg-[#0f192d] hover:bg-[#14213b] border border-slate-800 hover:border-emerald-500/60 overflow-hidden flex flex-col transition active:scale-[0.98] disabled:opacity-45"
                >
                  <div className="h-28 w-full bg-slate-900 grid place-items-center relative overflow-hidden">
                    <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-bold bg-black/70 text-emerald-300">
                      {p.stock} left
                    </span>
                    {p.image && (p.image.startsWith('http') || p.image.startsWith('data:') || p.image.startsWith('/'))
                      ? <img src={p.image} alt={p.name} className="w-full h-full object-cover" />
                      : <span className="text-4xl">{p.image || '🛍️'}</span>}
                  </div>
                  <div className="p-3 w-full space-y-1">
                    <div className="font-bold text-xs truncate">{p.name}</div>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-slate-400">{p.category}</span>
                      <span className="font-black text-sm text-emerald-400 tabular">{money(p.priceCents)}</span>
                    </div>
                  </div>
                </button>
              ))}
                </div>
              )}
            </PaginatedSection>
          )}
        </div>

        {/* Right: Sticky POS Ticket / Checkout Register */}
        <aside className="lg:col-span-4 rounded-2xl bg-[#0f192d] border border-slate-700/80 p-4 space-y-4 lg:sticky lg:top-20 shadow-card">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h2 className="font-black text-xl">{t('Current Ticket')}</h2>
              <span className="text-xs text-slate-400">{ticketItems.length + (selectedSlot ? 1 : 0)} line(s)</span>
            </div>
            <button onClick={clearTicket} className="text-xs font-bold text-red-400 hover:underline flex items-center gap-1">
              <Trash2 className="w-3.5 h-3.5" /> {t('Clear')}
            </button>
          </div>

          {/* Customer Info */}
          <div className="grid grid-cols-2 gap-2">
            <input
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Customer name"
              className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs outline-none focus:border-emerald-500"
            />
            <input
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="Phone (optional)"
              className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs outline-none focus:border-emerald-500"
            />
          </div>

          {/* Ticket Line Items */}
          <div className="max-h-60 overflow-y-auto space-y-2">
            {selectedSlot && (
              <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-bold text-emerald-300">🏟️ {pitches[0]?.name}</div>
                  <div className="text-slate-400">{hourLabel(selectedSlot.hour)} · {slotHours}h</div>
                </div>
                <div className="flex items-center gap-1.5">
                  <select value={slotHours} onChange={(e) => setSlotHours(Number(e.target.value))} className="bg-slate-900 border border-slate-700 rounded-lg px-1.5 py-1 text-xs">
                    {[1, 2, 3, 4].map((h) => <option key={h} value={h}>{h}h</option>)}
                  </select>
                  <strong className="tabular text-emerald-400">{money(bookingSubtotal)}</strong>
                </div>
              </div>
            )}

            {!ticketItems.length && !selectedSlot && (
              <div className="py-8 text-center text-xs text-slate-500">Tap any product or pitch slot on the left to start a sale.</div>
            )}

            {ticketItems.map((item) => (
              <div key={item.id} className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0 flex-1">
                  <div className="font-bold truncate">{item.name}</div>
                  <div className="text-slate-400 tabular">{money(item.priceCents)}</div>
                </div>
                <div className="flex items-center gap-1 bg-slate-800 rounded-full px-1.5 py-0.5">
                  <button onClick={() => updateQty(item.id, -1)} className="w-5 h-5 rounded-full bg-slate-700 font-bold">−</button>
                  <span className="w-5 text-center font-bold">{item.qty}</span>
                  <button onClick={() => updateQty(item.id, 1)} className="w-5 h-5 rounded-full bg-slate-700 font-bold">+</button>
                </div>
                <strong className="tabular text-emerald-400 w-14 text-right">{money(item.priceCents * item.qty)}</strong>
              </div>
            ))}
          </div>

          {/* Payment Method */}
          <div className="space-y-2 border-t border-slate-800 pt-3">
            <div className="text-xs font-bold text-slate-400">{t('Payment Method')}</div>
            <div className="grid grid-cols-3 gap-1.5">
              {[['Cash', Banknote], ['KHQR', QrCode], ['Card', CreditCard]].map(([m, Icon]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPayMethod(m)}
                  className={`py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1 ${
                    payMethod === m ? 'bg-emerald-500 text-slate-950 border-emerald-400' : 'bg-slate-900 border-slate-700 text-slate-300'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" /> {m}
                </button>
              ))}
            </div>
            {payMethod === 'Cash' && grandTotal > 0 && (
              <div className="flex items-center justify-between gap-2 pt-1">
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={cashTendered}
                  onChange={(e) => setCashTendered(e.target.value)}
                  placeholder="Cash received ($)"
                  className="flex-1 rounded-xl bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs outline-none"
                />
                {changeDue > 0 && <span className="text-xs font-bold text-amber-300 tabular">Change: {money(changeDue)}</span>}
              </div>
            )}
          </div>

          {/* Totals & Charge */}
          <div className="border-t border-slate-800 pt-3 space-y-1.5 text-sm">
            <div className="flex justify-between text-slate-400 text-sm"><span>{t('Shop items')}</span><span className="tabular">{money(itemsSubtotal)}</span></div>
            <div className="flex justify-between text-slate-400 text-sm"><span>{t('Pitch booking')}</span><span className="tabular">{money(bookingSubtotal)}</span></div>
            <div className="flex justify-between text-2xl font-black text-emerald-400 pt-1">
              <span>{t('Total')}</span>
              <span className="tabular">{money(grandTotal)}</span>
            </div>
          </div>

          <button
            disabled={busy || (!ticketItems.length && !selectedSlot)}
            onClick={handleCharge}
            className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-emerald-600 text-slate-950 font-black text-sm shadow-glow disabled:opacity-40 transition"
          >
            {busy ? 'Processing…' : `Charge ${money(grandTotal)}`}
          </button>
        </aside>
      </div>

      {/* POS Receipt Popup */}
      {receiptModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm grid place-items-center p-4" onClick={() => setReceiptModal(null)}>
          <div className="w-full max-w-sm rounded-3xl bg-[#0d172a] border border-emerald-500/50 p-6 space-y-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="text-center space-y-1">
              <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
              <h2 className="text-xl font-black">Payment Complete</h2>
              <p className="text-xs text-slate-400">Receipt #{receiptModal.id} · {receiptModal.payMethod}</p>
            </div>
            <div className="border-y border-slate-800 py-3 space-y-1.5 text-xs">
              <div className="flex justify-between text-slate-400"><span>Customer</span><strong className="text-slate-200">{receiptModal.customer}</strong></div>
              {receiptModal.booking && (
                <div className="flex justify-between"><span>🏟️ {receiptModal.booking.pitchName} ({hourLabel(receiptModal.booking.startHour)})</span><strong className="tabular">{money(receiptModal.booking.totalCents)}</strong></div>
              )}
              {receiptModal.items.map((i) => (
                <div key={i.id} className="flex justify-between"><span>{i.qty}× {i.name}</span><strong className="tabular">{money(i.priceCents * i.qty)}</strong></div>
              ))}
            </div>
            <div className="flex justify-between text-lg font-black text-emerald-400">
              <span>Total Paid</span>
              <span className="tabular">{money(receiptModal.totalCents)}</span>
            </div>
            {receiptModal.changeDue > 0 && (
              <div className="flex justify-between text-xs font-bold text-amber-300">
                <span>Change Due</span>
                <span className="tabular">{money(receiptModal.changeDue)}</span>
              </div>
            )}
            <div className="flex gap-2 pt-1">
              <button
                onClick={() => printReceipt({
                  title: 'POS SALES RECEIPT',
                  receiptNo: `POS-${receiptModal.id}`,
                  dateText: new Date(receiptModal.createdAt).toLocaleString(),
                  customerName: receiptModal.customer,
                  paymentMethod: receiptModal.payMethod,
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
                  subtotalCents: receiptModal.totalCents,
                  totalCents: receiptModal.totalCents,
                  paidCents: receiptModal.totalCents
                })}
                className="flex-1 py-2.5 rounded-full bg-white/10 hover:bg-white/15 font-bold text-xs flex items-center justify-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" /> Print Receipt
              </button>
              <button onClick={() => setReceiptModal(null)} className="flex-1 py-2.5 rounded-full bg-emerald-500 text-slate-950 font-extrabold text-xs">
                New Sale
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Recent POS Transactions Popup */}
      {historyOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm grid place-items-center p-4" onClick={() => setHistoryOpen(false)}>
          <div className="w-full max-w-lg rounded-3xl bg-[#0d172a] border border-slate-700 p-6 space-y-4 shadow-2xl max-h-[80vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-black">Recent POS Sales</h2>
              <button onClick={() => setHistoryOpen(false)} className="w-8 h-8 rounded-full bg-slate-800 grid place-items-center"><X className="w-4 h-4" /></button>
            </div>
            <div className="overflow-y-auto space-y-2.5">
              {!recentOrders.length ? (
                <p className="text-sm text-slate-400">No recent orders recorded yet.</p>
              ) : recentOrders.slice(0, 15).map((o) => (
                <div key={o.id} className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-bold">#{o.id} · {o.contactName}</div>
                    <div className="text-slate-400">{o.items.map((i) => `${i.qty}x ${i.name}`).join(', ')}</div>
                  </div>
                  <div className="flex items-center gap-3">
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
