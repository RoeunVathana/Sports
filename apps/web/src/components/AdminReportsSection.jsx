import React, { useEffect, useState } from 'react';
import { Printer, Download, Calendar, FileText, TrendingUp } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { api, money, fmtDate, hourLabel, isoDate } from '../lib/api.js';
import { printReceipt, printReport, downloadCsv } from '../lib/print.js';
import { PaginatedSection } from './Pagination.jsx';

export function AdminReportsSection() {
  const { me, addToast, t } = useApp();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState('bookings'); // 'bookings' | 'orders' | 'ledger'

  const load = async (f = from, tDate = to) => {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      if (f) sp.set('from', f);
      if (tDate) sp.set('to', tDate);
      const res = await api(`/api/v1/admin/reports${sp.toString() ? `?${sp}` : ''}`);
      setReport(res);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load('', ''); }, []);

  const applyPreset = (preset) => {
    const today = isoDate();
    if (preset === 'all') { setFrom(''); setTo(''); load('', ''); return; }
    if (preset === 'today') { setFrom(today); setTo(today); load(today, today); return; }
    if (preset === '7d') {
      const f = isoDate(new Date(Date.now() - 6 * 86_400_000));
      setFrom(f); setTo(today); load(f, today); return;
    }
    if (preset === 'month') {
      const now = new Date();
      const f = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
      setFrom(f); setTo(today); load(f, today);
    }
  };

  const periodLabel = from || to ? `${from || 'Start'} → ${to || 'Today'}` : 'All Time';

  const bookingCols = [
    { key: 'id', label: 'ID' },
    { key: 'code', label: 'Code' },
    { key: 'pitch', label: 'Pitch' },
    { key: 'customer', label: 'Customer' },
    { key: 'schedule', label: 'Date & Time' },
    { key: 'status', label: 'Status' },
    { key: 'discount', label: 'Discount', align: 'right' },
    { key: 'total', label: 'Total', align: 'right' }
  ];

  const bookingRows = (report?.bookings || []).map((b) => ({
    id: `#${b.id}`,
    code: b.booking_code || `BK-${b.id}`,
    pitch: b.pitch_name || 'Sunny Stadium 9v9',
    customer: b.user_name || 'Member',
    schedule: `${b.date} · ${hourLabel(b.start_hour)} (${b.hours}h)`,
    status: String(b.status || '').toUpperCase(),
    discount: b.discount_cents > 0 ? `-${money(b.discount_cents)}${b.coupon_code ? ` (${b.coupon_code})` : ''}` : '$0.00',
    total: money(b.total_cents)
  }));

  const orderCols = [
    { key: 'id', label: 'Order #' },
    { key: 'customer', label: 'Customer' },
    { key: 'date', label: 'Date' },
    { key: 'address', label: 'Fulfillment' },
    { key: 'status', label: 'Status' },
    { key: 'total', label: 'Total', align: 'right' }
  ];

  const orderRows = (report?.orders || []).map((o) => ({
    id: `#${o.id}`,
    customer: o.contact_name || o.user_name || 'Customer',
    date: fmtDate(o.created_at),
    address: o.address || 'Pickup',
    status: String(o.status || '').toUpperCase(),
    total: money(o.total_cents)
  }));

  const kpiList = report ? [
    { label: t('Total Gross Revenue'), value: money(report.kpis.totalRevenueCents), sub: `${Math.round((report.kpis.totalRevenueCents / 100) * 4100).toLocaleString()} ៛` },
    { label: t('Pitch Bookings Revenue'), value: money(report.kpis.bookingRevenueCents), sub: `${report.kpis.totalBookings} ${t('Bookings')}` },
    { label: t('Sports Shop Revenue'), value: money(report.kpis.shopRevenueCents), sub: `${report.kpis.totalOrders} ${t('Shop Orders')}` },
    { label: t('Net Venue Payout (90%)'), value: money(report.kpis.netVenuePayoutCents), sub: `${t('Discounts')}: ${money(report.kpis.totalDiscountsCents)}` }
  ] : [];

  const handlePrintFullReport = () => {
    if (!report) return;
    printReport({
      title: 'Executive Operations & Finance Report',
      subtitle: 'Sunny Sport Club · Stadium 9v9 Management System',
      period: periodLabel,
      generatedBy: me?.displayName || 'Admin',
      kpis: kpiList,
      sections: [
        { title: 'Pitch Bookings Summary', columns: bookingCols, rows: bookingRows },
        { title: 'Sports Shop & POS Orders', columns: orderCols, rows: orderRows }
      ]
    });
  };

  return (
    <div className="space-y-5">
      {/* Header & Print / Export Controls */}
      <div className="p-5 rounded-3xl bg-[#0d1322] border border-emerald-500/30 space-y-4">
        <div className="flex items-start justify-between flex-wrap gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              <TrendingUp className="w-3.5 h-3.5" /> {t('Printable Reports & Receipts')}
            </span>
            <h1 className="text-2xl sm:text-3xl font-black mt-2">{t('Admin Reports & Print Center')}</h1>
            <p className="text-xs sm:text-sm text-slate-400">
              {t('Filter by date, print A4 executive PDF reports, export Khmer-safe Excel CSVs, or reprint any customer receipt.')}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handlePrintFullReport}
              className="px-4 py-2.5 rounded-full bg-gradient-to-r from-emerald-500 to-emerald-600 hover:brightness-110 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-glow transition"
            >
              <Printer className="w-4 h-4" /> {t('Print Executive Report (PDF)')}
            </button>
            <button
              type="button"
              onClick={() => downloadCsv(`sunny-bookings-${isoDate()}.csv`, bookingCols, bookingRows)}
              className="px-4 py-2.5 rounded-full bg-indigo-600/25 hover:bg-indigo-600 text-indigo-200 hover:text-white border border-indigo-500/40 font-extrabold text-xs flex items-center gap-1.5 transition"
            >
              <Download className="w-4 h-4" /> {t('Bookings CSV')}
            </button>
            <button
              type="button"
              onClick={() => downloadCsv(`sunny-orders-${isoDate()}.csv`, orderCols, orderRows)}
              className="px-4 py-2.5 rounded-full bg-amber-500/15 hover:bg-amber-400 text-amber-200 hover:text-slate-950 border border-amber-500/40 font-extrabold text-xs flex items-center gap-1.5 transition"
            >
              <Download className="w-4 h-4" /> {t('Orders CSV')}
            </button>
          </div>
        </div>

        {/* Date Filter Bar */}
        <div className="flex items-center justify-between flex-wrap gap-3 pt-3 border-t border-slate-800/90">
          <div className="flex items-center gap-1.5 flex-wrap">
            {[['all', t('All Time')], ['today', t('Today')], ['7d', t('Last 7 Days')], ['month', t('This Month')]].map(([id, lbl]) => (
              <button
                key={id}
                type="button"
                onClick={() => applyPreset(id)}
                className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-emerald-500/20 border border-slate-700 hover:border-emerald-400/50 text-xs font-bold text-slate-200 transition"
              >
                {lbl}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => { e.preventDefault(); load(from, to); }}
            className="flex items-center gap-2 flex-wrap text-xs"
          >
            <Calendar className="w-4 h-4 text-emerald-400" />
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="rounded-xl bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs" />
            <span className="text-slate-500">{t('to')}</span>
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="rounded-xl bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs" />
            <button type="submit" className="px-3.5 py-1.5 rounded-xl bg-emerald-500 text-slate-950 font-black">{t('Apply')}</button>
          </form>
        </div>
      </div>

      {/* KPI Cards */}
      {loading || !report ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse">
          {[1, 2, 3, 4].map((i) => <div key={i} className="h-24 rounded-2xl bg-[#0d1322]" />)}
        </div>
      ) : (
        <>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {kpiList.map((k) => (
              <div key={k.label} className="p-4 rounded-2xl bg-[#0d1322] border border-slate-800 space-y-1">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{k.label}</div>
                <div className="text-2xl font-black text-emerald-400 tabular">{k.value}</div>
                <div className="text-xs text-slate-300 font-semibold">{k.sub}</div>
              </div>
            ))}
          </div>

          {/* Interactive Data Tabs + Individual Print Receipt Buttons */}
          <div className="rounded-3xl bg-[#0d1322] border border-slate-800 overflow-hidden">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-2">
                {[
                  ['bookings', `${t('Bookings')} (${report.bookings.length})`],
                  ['orders', `${t('Shop Orders')} (${report.orders.length})`],
                  ['ledger', `${t('Ledger')} (${report.ledger.length})`]
                ].map(([id, lbl]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setView(id)}
                    className={`px-4 py-1.5 rounded-xl text-xs font-extrabold transition ${
                      view === id ? 'bg-indigo-600 text-white' : 'bg-slate-900 text-slate-400 hover:text-white'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => printReport({
                  title: view === 'bookings' ? 'Stadium Bookings Report' : view === 'orders' ? 'Sports Shop Sales Report' : 'Double-Entry Ledger Report',
                  period: periodLabel,
                  generatedBy: me?.displayName || 'Admin',
                  kpis: kpiList,
                  sections: view === 'bookings'
                    ? [{ title: 'Bookings', columns: bookingCols, rows: bookingRows }]
                    : view === 'orders'
                      ? [{ title: 'Shop Orders', columns: orderCols, rows: orderRows }]
                      : [{
                          title: 'Ledger Entries',
                          columns: [
                            { key: 'id', label: 'ID' },
                            { key: 'account', label: 'Account' },
                            { key: 'direction', label: 'Type' },
                            { key: 'amount', label: 'Amount', align: 'right' },
                            { key: 'note', label: 'Note' }
                          ],
                          rows: report.ledger.map((l) => ({
                            id: `#${l.id}`, account: l.account, direction: l.direction, amount: money(l.amount_cents), note: l.note || ''
                          }))
                        }]
                })}
                className="px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-emerald-500 hover:text-slate-950 text-xs font-extrabold flex items-center gap-1.5 transition"
              >
                <FileText className="w-3.5 h-3.5" /> Print This Table
              </button>
            </div>

            <div className="p-4">
              {view === 'bookings' && (
                <PaginatedSection items={report.bookings} initialPageSize={9} resetKey={`bookings|${from}|${to}`}>
                  {(pageBookings) => (
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                      {pageBookings.map((b) => (
                    <div key={b.id} className="p-4 rounded-2xl bg-[#131b2e] border border-slate-800 hover:border-emerald-500/50 transition flex flex-col justify-between gap-3 text-xs">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-black text-amber-300">{b.booking_code || `#${b.id}`}</span>
                          <span className="font-black text-emerald-400 text-base tabular">{money(b.total_cents)}</span>
                        </div>
                        <div className="font-extrabold text-sm text-white truncate">{b.pitch_name}</div>
                        <div className="text-slate-300">Member: <strong>{b.user_name}</strong></div>
                        <div className="text-slate-400">
                          {b.date} · {hourLabel(b.start_hour)} ({b.hours}h)
                          {b.discount_cents > 0 && <span className="text-emerald-400 font-bold ml-1.5">Saved {money(b.discount_cents)}</span>}
                        </div>
                      </div>
                      <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-2">
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-white/5 text-slate-300">{b.status}</span>
                        <button
                          type="button"
                          onClick={() => printReceipt({
                            title: 'STADIUM BOOKING RECEIPT',
                            receiptNo: b.booking_code || `BK-${b.id}`,
                            dateText: fmtDate(b.created_at),
                            customerName: b.user_name || 'Customer',
                            paymentMethod: 'KHQR / Club Payment',
                            status: b.status,
                            bookingCode: b.booking_code || '',
                            items: [{
                              name: `${b.pitch_name || 'Sunny Stadium 9v9'} (${b.hours}h)`,
                              sub: `${b.date} · ${hourLabel(b.start_hour)} – ${hourLabel(b.start_hour + b.hours)}`,
                              qty: b.hours,
                              totalCents: b.subtotal_cents || b.total_cents
                            }],
                            subtotalCents: b.subtotal_cents || b.total_cents,
                            discountCents: b.discount_cents || 0,
                            discountLabel: b.coupon_code ? `Discount (${b.coupon_code})` : 'Booking Discount',
                            totalCents: b.total_cents,
                            paidCents: b.deposit_cents || b.total_cents,
                            balanceCents: b.balance_due_cents || 0,
                            note: b.note || ''
                          })}
                          className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 font-bold flex items-center gap-1 transition"
                        >
                          <Printer className="w-3.5 h-3.5" /> Receipt
                        </button>
                      </div>
                    </div>
                  ))}
                    </div>
                  )}
                </PaginatedSection>
              )}

              {view === 'orders' && (
                <PaginatedSection items={report.orders} initialPageSize={9} resetKey={`orders|${from}|${to}`}>
                  {(pageOrders) => (
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                      {pageOrders.map((o) => (
                    <div key={o.id} className="p-4 rounded-2xl bg-[#131b2e] border border-slate-800 hover:border-emerald-500/50 transition flex flex-col justify-between gap-3 text-xs">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-black text-slate-400">Order #{o.id}</span>
                          <span className="font-black text-emerald-400 text-base tabular">{money(o.total_cents)}</span>
                        </div>
                        <div className="font-extrabold text-sm text-white truncate">{o.contact_name || o.user_name}</div>
                        <div className="text-slate-400">{fmtDate(o.created_at)} · {o.address || 'Stadium Pickup'}</div>
                      </div>
                      <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-2">
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-white/5 text-slate-300">{o.status}</span>
                        <button
                          type="button"
                          onClick={() => printReceipt({
                            title: 'STORE ORDER RECEIPT',
                            receiptNo: `ORD-${o.id}`,
                            dateText: fmtDate(o.created_at),
                            customerName: o.contact_name || o.user_name || 'Customer',
                            customerPhone: o.contact_phone || '',
                            paymentMethod: o.address || 'POS / Store',
                            status: o.status,
                            items: [{ name: `Store Order #${o.id}`, sub: o.note || 'Sports Shop Items', qty: 1, totalCents: o.subtotal_cents || o.total_cents }],
                            subtotalCents: o.subtotal_cents || o.total_cents,
                            discountCents: o.discount_cents || 0,
                            totalCents: o.total_cents
                          })}
                          className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 font-bold flex items-center gap-1 transition"
                        >
                          <Printer className="w-3.5 h-3.5" /> Receipt
                        </button>
                      </div>
                    </div>
                  ))}
                    </div>
                  )}
                </PaginatedSection>
              )}

              {view === 'ledger' && (
                <PaginatedSection items={report.ledger} initialPageSize={12} resetKey={`ledger|${from}|${to}`}>
                  {(pageLedger) => (
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                      {pageLedger.map((l) => (
                    <div key={l.id} className="p-4 rounded-2xl bg-[#131b2e] border border-slate-800 hover:border-indigo-500/40 transition space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-slate-500">#{l.id}</span>
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${l.direction === 'DEBIT' ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/20 text-emerald-300'}`}>{l.direction}</span>
                      </div>
                      <div className="font-mono text-slate-200 truncate">{l.account}</div>
                      <div className="flex items-center justify-between pt-2 border-t border-slate-800">
                        <span className="text-slate-400 truncate max-w-[62%]">{l.note || 'Entry'}</span>
                        <strong className="tabular font-black text-sm text-white">{money(l.amount_cents)}</strong>
                      </div>
                    </div>
                  ))}
                    </div>
                  )}
                </PaginatedSection>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
