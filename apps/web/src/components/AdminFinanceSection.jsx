import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  TrendingUp, TrendingDown, Wallet, Plus, Pencil, Trash2, Search, Printer, X, Calendar
} from 'lucide-react';
import { api, money, isoDate } from '../lib/api.js';
import { printReport } from '../lib/print.js';
import { useApp } from '../context/AppContext.jsx';
import { PaginatedSection } from './Pagination.jsx';

const KHR_RATE = 4100;
const fmtKhr = (cents) => `${Math.round(((Number(cents) || 0) / 100) * KHR_RATE).toLocaleString()} ៛`;

const INCOME_CATEGORIES = [
  'Pitch Rental',
  'Shop & Drinks',
  'Tournament Fee',
  'Sponsorship',
  'Equipment Rental',
  'VIP Membership',
  'Other Income'
];

const EXPENSE_CATEGORIES = [
  'Staff Salary',
  'Electricity & Floodlights',
  'Turf Maintenance',
  'Drinks & Water Restock',
  'Equipment Purchase',
  'Rent & Utilities',
  'Marketing & Prizes',
  'Other Expense'
];

export function AdminFinanceSection() {
  const { addToast, confirmDialog, t } = useApp();
  const [transactions, setTransactions] = useState([]);
  const [summary, setSummary] = useState({
    manualIncomeCents: 0,
    bookingIncomeCents: 0,
    orderIncomeCents: 0,
    totalIncomeCents: 0,
    totalExpenseCents: 0,
    netProfitCents: 0
  });
  const [loading, setLoading] = useState(true);
  const [filterKind, setFilterKind] = useState('ALL'); // 'ALL' | 'INCOME' | 'EXPENSE'
  const [q, setQ] = useState('');
  const [modal, setModal] = useState(null); // null | { item }
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api('/api/v1/admin/finance');
      setTransactions(res.transactions || []);
      if (res.summary) setSummary(res.summary);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const openModal = (kind = 'EXPENSE', item = null) => {
    const k = item?.kind || kind;
    setForm({
      kind: k,
      title: item?.title || '',
      category: item?.category || (k === 'INCOME' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0]),
      amount: item ? (Number(item.amount_cents || 0) / 100).toFixed(2) : '',
      paymentMethod: item?.payment_method || 'Cash',
      txDate: item?.tx_date || isoDate(),
      note: item?.note || ''
    });
    setModal({ item });
  };

  const saveTx = async (e) => {
    e.preventDefault();
    const amountCents = Math.round(Number(form.amount || 0) * 100);
    if (amountCents <= 0) {
      addToast('Enter a valid amount greater than $0.', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        kind: form.kind,
        title: form.title,
        category: form.category,
        amountCents,
        paymentMethod: form.paymentMethod,
        txDate: form.txDate,
        note: form.note
      };
      if (modal?.item) {
        await api(`/api/v1/admin/finance/${modal.item.id}`, { method: 'PATCH', body: payload });
        addToast('Transaction updated!', 'success');
      } else {
        await api('/api/v1/admin/finance', { method: 'POST', body: payload });
        addToast(`${form.kind === 'INCOME' ? 'Income' : 'Expense'} recorded!`, 'success');
      }
      setModal(null);
      await load();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const removeTx = async (tx) => {
    const ok = await confirmDialog({
      title: 'Delete Transaction',
      subtitle: `${tx.kind} · ${tx.category}`,
      message: `Delete "${tx.title}" (${money(tx.amount_cents)})?`,
      confirmText: 'Delete'
    });
    if (!ok) return;
    try {
      await api(`/api/v1/admin/finance/${tx.id}`, { method: 'DELETE' });
      addToast('Transaction deleted.', 'success');
      await load();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const filtered = transactions.filter((tx) => {
    if (filterKind !== 'ALL' && tx.kind !== filterKind) return false;
    if (q.trim()) {
      const needle = q.trim().toLowerCase();
      return `${tx.title} ${tx.category} ${tx.payment_method} ${tx.note} ${tx.tx_date}`.toLowerCase().includes(needle);
    }
    return true;
  });

  const handlePrint = () => {
    printReport({
      title: 'SUNNY SPORT CLUB · INCOME & EXPENSES REPORT (ចំណូល និង ចំណាយ)',
      subtitle: `Generated ${new Date().toLocaleString()} · ${filtered.length} entries`,
      kpis: [
        { label: 'TOTAL INCOME (ចំណូលសរុប)', value: money(summary.totalIncomeCents) },
        { label: 'TOTAL EXPENSES (ចំណាយសរុប)', value: money(summary.totalExpenseCents) },
        { label: 'NET PROFIT (ប្រាក់ចំណេញសុទ្ធ)', value: money(summary.netProfitCents) }
      ],
      columns: ['ID', 'Date', 'Type', 'Title', 'Category', 'Method', 'Amount'],
      rows: filtered.map((tx) => [
        `#${tx.id}`,
        tx.tx_date,
        tx.kind,
        tx.title,
        tx.category,
        tx.payment_method,
        `${tx.kind === 'INCOME' ? '+' : '-'}${money(tx.amount_cents)}`
      ])
    });
  };

  return (
    <div className="space-y-5">
      {/* Header + Quick Add Income / Expense Buttons */}
      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            <Wallet className="w-3.5 h-3.5" /> {t('Financial Cashbook')}
          </span>
          <h2 className="text-2xl sm:text-3xl font-black text-white mt-1.5">
            {t('Income & Expense')} · ចំណូល និង ចំណាយ
          </h2>
          <p className="text-xs sm:text-sm text-slate-400">
            {t('Track stadium revenue, shop sales, extra income, staff salaries, electricity, and turf expenses in USD & KHR.')}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => openModal('INCOME')}
            className="px-4 py-2.5 rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 hover:brightness-110 text-slate-950 font-black text-xs inline-flex items-center gap-1.5 shadow-glow transition"
          >
            <Plus className="w-4 h-4 stroke-[3]" /> {t('Add Income')}
          </button>
          <button
            type="button"
            onClick={() => openModal('EXPENSE')}
            className="px-4 py-2.5 rounded-full bg-gradient-to-r from-rose-500 to-orange-500 hover:brightness-110 text-white font-black text-xs inline-flex items-center gap-1.5 shadow-lg transition"
          >
            <Plus className="w-4 h-4 stroke-[3]" /> {t('Add Expense')}
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="px-4 py-2.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-slate-100 font-bold text-xs inline-flex items-center gap-1.5 transition"
          >
            <Printer className="w-4 h-4 text-sky-400" /> {t('Print Report')}
          </button>
        </div>
      </div>

      {/* 4 Financial KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="relative overflow-hidden p-4 rounded-3xl bg-gradient-to-b from-[#0f1d32] to-[#091020] border border-emerald-500/30 shadow-card">
          <div className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-emerald-400 to-teal-400" />
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-slate-300">{t('Total Income · ចំណូលសរុប')}</span>
            <TrendingUp className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-emerald-400 tabular mt-2">{money(summary.totalIncomeCents)}</div>
          <div className="text-[11px] text-slate-400 mt-1 tabular">
            {fmtKhr(summary.totalIncomeCents)} · Auto ({money(summary.bookingIncomeCents + summary.orderIncomeCents)}) + Manual ({money(summary.manualIncomeCents)})
          </div>
        </div>

        <div className="relative overflow-hidden p-4 rounded-3xl bg-gradient-to-b from-[#1f1325] to-[#0c0d19] border border-rose-500/30 shadow-card">
          <div className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-rose-500 to-orange-400" />
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-slate-300">{t('Total Expenses · ចំណាយសរុប')}</span>
            <TrendingDown className="w-4 h-4 text-rose-400" />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-rose-400 tabular mt-2">{money(summary.totalExpenseCents)}</div>
          <div className="text-[11px] text-slate-400 mt-1 tabular">
            {fmtKhr(summary.totalExpenseCents)} · Logged club expenses
          </div>
        </div>

        <div className="relative overflow-hidden p-4 rounded-3xl bg-gradient-to-b from-[#101a33] to-[#090f1d] border border-indigo-400/35 shadow-card">
          <div className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-indigo-400 to-sky-400" />
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-slate-300">{t('Net Profit · ចំណេញសុទ្ធ')}</span>
            <Wallet className="w-4 h-4 text-sky-400" />
          </div>
          <div className={`text-2xl sm:text-3xl font-black tabular mt-2 ${summary.netProfitCents >= 0 ? 'text-sky-300' : 'text-rose-400'}`}>
            {money(summary.netProfitCents)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 tabular">
            {fmtKhr(summary.netProfitCents)} · Income − Expenses
          </div>
        </div>

        <div className="relative overflow-hidden p-4 rounded-3xl bg-gradient-to-b from-[#121a2d] to-[#090f1d] border border-white/10 shadow-card">
          <div className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-amber-400 to-emerald-400" />
          <div className="text-xs font-extrabold text-slate-300">{t('Auto Club Revenue Breakdown')}</div>
          <div className="mt-2.5 space-y-1.5 text-xs">
            <div className="flex justify-between"><span className="text-slate-400">🏟️ {t('Pitch Bookings')}</span><strong className="text-emerald-300 tabular">{money(summary.bookingIncomeCents)}</strong></div>
            <div className="flex justify-between"><span className="text-slate-400">🛍️ {t('Shop & POS Orders')}</span><strong className="text-sky-300 tabular">{money(summary.orderIncomeCents)}</strong></div>
            <div className="flex justify-between"><span className="text-slate-400">➕ {t('Extra Income Entries')}</span><strong className="text-amber-300 tabular">{money(summary.manualIncomeCents)}</strong></div>
          </div>
        </div>
      </div>

      {/* Filter Pills + Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-2xl bg-[#0d1527] border border-slate-800">
        <div className="flex items-center gap-1.5 flex-wrap">
          {[
            ['ALL', `All (${transactions.length})`],
            ['INCOME', `Income · ចំណូល (${transactions.filter((x) => x.kind === 'INCOME').length})`],
            ['EXPENSE', `Expense · ចំណាយ (${transactions.filter((x) => x.kind === 'EXPENSE').length})`]
          ].map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilterKind(k)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-black transition ${
                filterKind === k
                  ? 'bg-emerald-500 text-slate-950 shadow'
                  : 'bg-slate-900 text-slate-300 border border-slate-800 hover:border-emerald-500/40'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search title, category, note…"
            className="w-full pl-9 pr-3.5 py-2 rounded-full bg-slate-950 border border-slate-800 text-xs text-white outline-none focus:border-emerald-400"
          />
        </div>
      </div>

      {/* Transactions Card Grid (ID DESC) */}
      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 animate-pulse">
          {[1, 2, 3].map((i) => <div key={i} className="h-36 rounded-3xl bg-[#0d1527]" />)}
        </div>
      ) : !filtered.length ? (
        <div className="p-10 rounded-3xl bg-[#0d1527] border border-slate-800 text-center space-y-3">
          <div className="text-4xl">📒</div>
          <p className="font-bold text-slate-200">No income or expense entries yet.</p>
          <p className="text-xs text-slate-400">Click <strong>+ ចំណូល (Add Income)</strong> or <strong>+ ចំណាយ (Add Expense)</strong> to start tracking cashflow.</p>
        </div>
      ) : (
        <PaginatedSection items={filtered} initialPageSize={9} resetKey={`${filterKind}|${q}`}>
          {(pageItems) => (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {pageItems.map((tx) => {
                const isInc = tx.kind === 'INCOME';
                return (
                  <div
                    key={tx.id}
                    className={`rounded-3xl bg-gradient-to-b from-[#111c33] to-[#0a1222] border overflow-hidden p-4 flex flex-col justify-between gap-3 transition hover:-translate-y-0.5 shadow-lg ${
                      isInc ? 'border-emerald-500/30 hover:border-emerald-400/60' : 'border-rose-500/30 hover:border-rose-400/60'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                          isInc
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                            : 'bg-rose-500/20 text-rose-300 border border-rose-400/40'
                        }`}>
                          {isInc ? 'ចំណូល · INCOME' : 'ចំណាយ · EXPENSE'}
                        </span>
                        <span className="text-[11px] text-slate-400 flex items-center gap-1 tabular">
                          <Calendar className="w-3 h-3" /> {tx.tx_date}
                        </span>
                      </div>

                      <div>
                        <h3 className="font-black text-base text-white truncate">{tx.title}</h3>
                        <div className="text-xs text-slate-400 mt-0.5">{tx.category} · {tx.payment_method}</div>
                      </div>

                      {tx.note && (
                        <p className="text-xs text-slate-300 bg-black/30 rounded-xl px-3 py-2 border border-white/5 line-clamp-2">
                          {tx.note}
                        </p>
                      )}
                    </div>

                    <div className="pt-2.5 border-t border-white/10 flex items-center justify-between gap-2">
                      <div>
                        <div className={`text-xl font-black tabular leading-none ${isInc ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {isInc ? '+' : '−'}{money(tx.amount_cents)}
                        </div>
                        <div className="text-[10px] text-slate-400 tabular mt-0.5">{fmtKhr(tx.amount_cents)}</div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openModal(tx.kind, tx)}
                          className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-indigo-600 text-slate-200 hover:text-white text-xs font-bold inline-flex items-center gap-1 transition"
                        >
                          <Pencil className="w-3 h-3" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => removeTx(tx)}
                          className="p-2 rounded-xl bg-red-600/20 hover:bg-red-600 text-red-300 hover:text-white border border-red-500/30 transition"
                          title="Delete entry"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </PaginatedSection>
      )}

      {/* Create / Edit Income or Expense Modal */}
      {modal && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 animate-backdrop"
          onClick={() => setModal(null)}
        >
          <form
            onSubmit={saveTx}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-3xl bg-[#0d172a] border border-emerald-500/40 p-5 sm:p-6 space-y-4 shadow-2xl animate-modal-pop"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-white">
                {modal.item ? 'Edit Entry' : (form.kind === 'INCOME' ? '➕ Record Income (ចំណូល)' : '➖ Record Expense (ចំណាយ)')}
              </h3>
              <button type="button" onClick={() => setModal(null)} className="w-8 h-8 rounded-full bg-slate-800 grid place-items-center text-slate-300">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Kind Switch */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-950 border border-slate-800">
              {[
                ['INCOME', 'ចំណូល (Income)'],
                ['EXPENSE', 'ចំណាយ (Expense)']
              ].map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setForm({
                    ...form,
                    kind: k,
                    category: k === 'INCOME' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0]
                  })}
                  className={`py-2 rounded-xl text-xs font-black transition ${
                    form.kind === k
                      ? (k === 'INCOME' ? 'bg-emerald-500 text-slate-950' : 'bg-rose-500 text-white')
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <div className="space-y-3 text-sm">
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder={form.kind === 'INCOME' ? 'e.g. Tournament Sponsor / Extra Pitch' : 'e.g. Floodlight Electric Bill / Ice'}
                className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2.5 font-bold text-white"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-2.5 font-bold text-white"
                >
                  {(form.kind === 'INCOME' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <select
                  value={form.paymentMethod}
                  onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
                  className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-2.5 font-bold text-white"
                >
                  {['Cash', 'KHQR', 'Bank Transfer', 'Card'].map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-bold text-emerald-300 block mb-1">Amount ($ USD)</label>
                  <input
                    required
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                    placeholder="25.00"
                    className="w-full rounded-xl bg-slate-900 border border-emerald-500/40 px-3 py-2 font-black text-emerald-400 tabular"
                  />
                  <div className="text-[10px] text-slate-400 mt-1 tabular">
                    ≈ {Math.round(Number(form.amount || 0) * KHR_RATE).toLocaleString()} ៛ KHR
                  </div>
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-400 block mb-1">Date</label>
                  <input
                    required
                    type="date"
                    value={form.txDate}
                    onChange={(e) => setForm({ ...form, txDate: e.target.value })}
                    className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 font-bold text-white"
                  />
                </div>
              </div>

              <textarea
                rows={2}
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
                placeholder="Optional note or receipt reference…"
                className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2 text-xs text-white"
              />
            </div>

            <button
              disabled={saving}
              type="submit"
              className={`w-full py-3 rounded-2xl font-black text-sm shadow-lg transition ${
                form.kind === 'INCOME'
                  ? 'bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950'
                  : 'bg-gradient-to-r from-rose-500 to-orange-500 text-white'
              }`}
            >
              {saving ? 'Saving…' : (modal.item ? 'Save Changes' : (form.kind === 'INCOME' ? 'Save Income' : 'Save Expense'))}
            </button>
          </form>
        </div>,
        document.body
      )}
    </div>
  );
}
