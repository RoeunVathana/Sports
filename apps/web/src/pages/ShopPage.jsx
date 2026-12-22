import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ShoppingBag, Search, Trash2, ArrowLeft, Package, Truck, Store, Printer } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { api, money, fmtDate } from '../lib/api.js';
import { printReceipt } from '../lib/print.js';
import { PaginatedSection } from '../components/Pagination.jsx';
import { ProductCard } from '../components/ProductCard.jsx';
import { BakongPayModal } from '../components/BakongQrCard.jsx';

export function ShopPage() {
  const { me, cart, setCart, addToast, t } = useApp();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const q = params.get('q') || '';
  const category = params.get('category') || '';
  const [search, setSearch] = useState(q);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);

  useEffect(() => {
    const sp = new URLSearchParams();
    if (q) sp.set('q', q);
    if (category) sp.set('category', category);
    api(`/api/products${sp.toString() ? `?${sp}` : ''}`)
      .then((d) => { setProducts(d.products || []); setCategories(d.categories || []); })
      .catch(() => {});
  }, [q, category]);

  const addToCart = async (p) => {
    if (!me) { addToast('Sign in to add gear to your cart.', 'info'); navigate('/login'); return; }
    try {
      const updated = await api('/api/cart', { method: 'POST', body: { productId: p.id, qty: 1 } });
      setCart(updated);
      addToast(`Added ${p.name} to store cart`, 'success');
    } catch (err) { addToast(err.message, 'error'); }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-3xl sm:text-4xl font-black">{t('Sports Shop')}</h1>
          <p className="text-slate-400 text-base">{t('Official kit, match balls, drinks, and 9v9 training equipment.')}</p>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/orders" className="px-4 py-2.5 rounded-full bg-[#0f192d] border border-slate-700 hover:border-emerald-500/50 text-slate-200 font-bold text-sm flex items-center gap-1.5 transition">
            <Package className="w-4 h-4 text-emerald-400" /> Orders
          </Link>
          <Link to={me ? '/cart' : '/login'} className="px-5 py-2.5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm flex items-center gap-2 shadow-glow transition">
            <ShoppingBag className="w-4 h-4" /> {t('Match Bag')} ({cart?.count || 0})
          </Link>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <form
          onSubmit={(e) => { e.preventDefault(); setParams(search.trim() ? { q: search.trim() } : {}); }}
          className="flex-1 flex gap-2"
        >
          <div className="flex-1 flex items-center gap-2 px-4 rounded-full bg-[#0f192d] border border-slate-800 focus-within:border-emerald-500">
            <Search className="w-4 h-4 text-slate-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search jerseys, balls, drinks…" className="w-full bg-transparent py-2.5 text-sm outline-none" />
          </div>
          <button type="submit" className="px-5 py-2 rounded-full bg-emerald-500 text-slate-950 font-extrabold text-sm">{t('Search')}</button>
        </form>
      </div>

      <div className="flex flex-wrap gap-2">
        <button onClick={() => setParams({})} className={`px-4 py-1.5 rounded-full text-xs font-bold ${!category ? 'bg-emerald-500 text-slate-950' : 'bg-[#0f192d] text-slate-300 border border-slate-800'}`}>
          {t('All')}
        </button>
        {categories.map((c) => (
          <button key={c} onClick={() => setParams({ category: c })} className={`px-4 py-1.5 rounded-full text-xs font-bold ${category === c ? 'bg-emerald-500 text-slate-950' : 'bg-[#0f192d] text-slate-300 border border-slate-800'}`}>
            {c}
          </button>
        ))}
      </div>

      <PaginatedSection items={products} initialPageSize={8} resetKey={`${q}|${category}`}>
        {(pageProducts) => (
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-5 gap-5">
            {pageProducts.map((p) => (
              <ProductCard key={p.id} product={p} onAdd={addToCart} t={t} />
            ))}
          </div>
        )}
      </PaginatedSection>
    </div>
  );
}

export function CartPage() {
  const { me, cart, setCart, addToast, t } = useApp();
  const navigate = useNavigate();
  const [fulfillment, setFulfillment] = useState('pickup');
  const [payMethod, setPayMethod] = useState('bakong'); // 'bakong' | 'cash'
  const [qrModalOpen, setQrModalOpen] = useState(false); // 'pickup' | 'delivery'
  const [contactName, setContactName] = useState(me?.displayName || '');
  const [contactPhone, setContactPhone] = useState(me?.phone || '');
  const [address, setAddress] = useState('Pickup at Sunny Stadium 9v9 Reception');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [recommended, setRecommended] = useState([]);

  useEffect(() => {
    api('/api/products')
      .then((d) => setRecommended((d.products || []).slice(0, 4)))
      .catch(() => {});
  }, []);

  const updateQty = async (productId, qty) => {
    try {
      const updated = await api(`/api/cart/${productId}`, { method: 'PATCH', body: { qty } });
      setCart(updated);
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const quickAdd = async (product) => {
    try {
      const updated = await api('/api/cart', { method: 'POST', body: { productId: product.id, qty: 1 } });
      setCart(updated);
      addToast(`Added ${product.name}`, 'success');
    } catch (err) { addToast(err.message, 'error'); }
  };

  const submitOrder = async () => {
    setBusy(true);
    try {
      const res = await api('/api/orders', { method: 'POST', body: { contactName, contactPhone, address, note } });
      setQrModalOpen(false);
      setCart({ items: [], count: 0, subtotalCents: 0, discountCents: 0, totalCents: 0 });
      addToast(`Store Order #${res.order.id} placed!`, 'success');
      navigate('/orders');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const checkout = async (e) => {
    e.preventDefault();
    if (payMethod === 'bakong') {
      setQrModalOpen(true);
      return;
    }
    await submitOrder();
  };

  if (!me) {
    return (
      <div className="max-w-lg mx-auto p-10 rounded-3xl bg-[#0d1629] border border-slate-800 text-center space-y-4 my-10">
        <div className="text-5xl">🛍️</div>
        <h1 className="text-2xl font-black">{t('Store Cart')}</h1>
        <p className="text-slate-400 text-sm">Sign in to manage your store items and complete checkout.</p>
        <Link to="/login" className="inline-block px-6 py-2.5 rounded-full bg-emerald-500 text-slate-950 font-extrabold text-sm">
          {t('Sign in')}
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Store Cart Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="space-y-1">
          <Link to="/shop" className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400 hover:underline">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Sports Store
          </Link>
          <div className="flex items-center gap-3">
            <h1 className="text-3xl sm:text-4xl font-black">{t('Match Bag')}</h1>
            <span className="px-3 py-1 rounded-full text-xs font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/35">
              {cart?.count || 0} items
            </span>
          </div>
        </div>
        <Link to="/orders" className="px-4 py-2 rounded-full bg-[#0f192d] border border-slate-700 hover:border-emerald-500/50 text-sm font-bold flex items-center gap-2">
          <Package className="w-4 h-4 text-emerald-400" /> My Store Orders
        </Link>
      </div>

      {!cart?.items?.length ? (
        <div className="p-12 rounded-3xl bg-[#0d1629] border border-slate-800 text-center space-y-4">
          <div className="text-5xl">🛍️</div>
          <h2 className="text-2xl font-black">{t('Your match bag is empty')}</h2>
          <p className="text-slate-400 text-sm max-w-md mx-auto">
            Browse jerseys, match balls, drinks, and training gear in the Sunny Sport Club Store.
          </p>
          <Link to="/shop" className="inline-block px-6 py-3 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm shadow-glow">
            {t('Browse Sports Shop')}
          </Link>
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Left: Store Cart Items */}
          <div className="lg:col-span-7 xl:col-span-8 space-y-3">
            {cart.items.map((item) => (
              <div
                key={item.productId}
                className="p-4 rounded-2xl bg-[#0d1629] border border-slate-800 hover:border-emerald-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-20 h-20 rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden grid place-items-center shrink-0">
                    {item.image && (item.image.startsWith('http') || item.image.startsWith('data:') || item.image.startsWith('/'))
                      ? <img src={item.image} alt={item.name} className="w-full h-full object-cover" />
                      : <span className="text-3xl">{item.image || '🛍️'}</span>}
                  </div>
                  <div className="min-w-0 space-y-1">
                    <h3 className="font-extrabold text-base text-white truncate">{item.name}</h3>
                    <div className="text-xs text-slate-400 tabular">{money(item.priceCents)} each</div>
                    <div className="text-xs text-emerald-400 font-semibold">In stock · Ready for pickup or pitch delivery</div>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                  <div className="flex items-center gap-2 bg-slate-950 rounded-full px-2.5 py-1.5 border border-slate-700">
                    <button
                      type="button"
                      onClick={() => updateQty(item.productId, item.qty - 1)}
                      className="w-7 h-7 rounded-full bg-slate-800 hover:bg-slate-700 font-black text-sm"
                    >
                      −
                    </button>
                    <span className="w-6 text-center text-sm font-black tabular">{item.qty}</span>
                    <button
                      type="button"
                      onClick={() => updateQty(item.productId, item.qty + 1)}
                      className="w-7 h-7 rounded-full bg-slate-800 hover:bg-slate-700 font-black text-sm"
                    >
                      +
                    </button>
                  </div>

                  <div className="text-right min-w-[78px]">
                    <div className="font-black text-lg text-emerald-400 tabular">{money(item.lineTotalCents)}</div>
                  </div>

                  <button
                    type="button"
                    onClick={() => updateQty(item.productId, 0)}
                    className="p-2 rounded-xl bg-red-500/10 hover:bg-red-500 text-red-300 hover:text-white border border-red-500/25 transition"
                    title="Remove item"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Right: Store Checkout Summary */}
          <form
            onSubmit={checkout}
            className="lg:col-span-5 xl:col-span-4 p-6 rounded-3xl bg-[#0d1629] border border-emerald-500/35 shadow-2xl space-y-4 lg:sticky lg:top-20"
          >
            <h2 className="text-xl font-black">{t('Store Checkout')}</h2>

            {/* Fulfillment Mode Toggle */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => { setFulfillment('pickup'); setAddress('Pickup at Sunny Stadium 9v9 Reception'); }}
                className={`py-2.5 px-3 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-1.5 transition ${
                  fulfillment === 'pickup'
                    ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                    : 'bg-slate-900 border-slate-700 text-slate-300'
                }`}
              >
                <Store className="w-4 h-4" /> Stadium Pickup
              </button>
              <button
                type="button"
                onClick={() => { setFulfillment('delivery'); if (address.startsWith('Pickup')) setAddress(''); }}
                className={`py-2.5 px-3 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-1.5 transition ${
                  fulfillment === 'delivery'
                    ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                    : 'bg-slate-900 border-slate-700 text-slate-300'
                }`}
              >
                <Truck className="w-4 h-4" /> Delivery
              </button>
            </div>

            <div className="space-y-2.5">
              <input
                required
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Contact name"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
              />
              <input
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="Phone (+855…)"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
              />
              <textarea
                required
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder={fulfillment === 'pickup' ? 'Pickup at Sunny Stadium 9v9 Reception' : 'Delivery address or Pitch name'}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
              />
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Order note (jersey size, cold drinks, etc.)"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
              />
            </div>

            <div className="pt-3 border-t border-slate-800 space-y-2 text-sm">
              <div className="flex justify-between text-slate-400">
                <span>Subtotal ({cart.count} items)</span>
                <span className="tabular font-bold text-slate-200">{money(cart.subtotalCents)}</span>
              </div>
              {cart.discountCents > 0 && (
                <div className="flex justify-between text-emerald-400">
                  <span>Member discount ({cart.discountPercent}%)</span>
                  <span className="tabular font-bold">−{money(cart.discountCents)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-400">
                <span>{fulfillment === 'pickup' ? 'Stadium Pickup' : 'Pitch Delivery'}</span>
                <span className="text-emerald-400 font-bold">Free</span>
              </div>
              <div className="pt-2 border-t border-slate-800 flex justify-between text-xl font-black text-emerald-400">
                <span>{t('Total')}</span>
                <span className="tabular">{money(cart.totalCents)}</span>
              </div>
            </div>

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
                  {t('Cash on Pickup')}
                </button>
              </div>
              {payMethod === 'bakong' && (
                <button
                  type="button"
                  onClick={() => setQrModalOpen(true)}
                  className="w-full py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/40 text-rose-200 font-extrabold text-xs transition"
                >
                  📱 {t('Show Bakong KHQR')} · {money(cart.totalCents)}
                </button>
              )}
            </div>

            <button
              disabled={busy}
              type="submit"
              className="w-full py-3.5 rounded-full bg-gradient-to-r from-emerald-500 to-emerald-600 hover:brightness-110 text-slate-950 font-black text-sm shadow-glow transition disabled:opacity-50"
            >
              {busy ? 'Placing store order…' : payMethod === 'bakong' ? `${t('Pay with Bakong KHQR')} · ${money(cart.totalCents)}` : `Place Store Order · ${money(cart.totalCents)}`}
            </button>
          </form>
        </div>

        <BakongPayModal
          open={qrModalOpen}
          amountCents={cart.totalCents}
          reference="SHOP"
          busy={busy}
          confirmLabel={`${t('Confirm & Place Order')} · ${money(cart.totalCents)}`}
          onClose={() => setQrModalOpen(false)}
          onConfirm={submitOrder}
        />
      )}

      {/* Quick Add More Store Gear */}
      {recommended.length > 0 && (
        <section className="space-y-3 pt-4 border-t border-slate-800/80">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-extrabold">{t('Add More From Store')}</h2>
            <Link to="/shop" className="text-xs font-bold text-emerald-400 hover:underline">View full store →</Link>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {recommended.map((p) => (
              <div key={p.id} className="p-3.5 rounded-2xl bg-[#0d1629] border border-slate-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 rounded-xl bg-slate-900 grid place-items-center overflow-hidden shrink-0">
                    {p.image && (p.image.startsWith('http') || p.image.startsWith('data:') || p.image.startsWith('/'))
                      ? <img src={p.image} alt="" className="w-full h-full object-cover" />
                      : <span className="text-2xl">{p.image || '🛍️'}</span>}
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-sm truncate">{p.name}</div>
                    <div className="text-xs font-black text-emerald-400 tabular">{money(p.priceCents)}</div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!p.stock}
                  onClick={() => quickAdd(p)}
                  className="px-3 py-1.5 rounded-full bg-emerald-500/15 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 border border-emerald-500/35 text-xs font-extrabold transition shrink-0"
                >
                  {t('+ Add')}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export function OrdersPage() {
  const { me } = useApp();
  const [orders, setOrders] = useState([]);
  useEffect(() => {
    if (me) api('/api/orders').then((d) => setOrders(d.orders || [])).catch(() => {});
  }, [me]);

  if (!me) return <div className="p-8 rounded-2xl bg-[#0f192d] text-center"><Link to="/login" className="px-5 py-2 rounded-full bg-emerald-500 text-slate-950 font-bold">Sign in to view orders</Link></div>;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-3xl font-black">{t('My Store Orders')}</h1>
        <Link to="/shop" className="px-4 py-2 rounded-full bg-emerald-500 text-slate-950 font-extrabold text-xs">Back to Store</Link>
      </div>
      {!orders.length ? <p className="text-slate-400">No orders yet.</p> : (
        <PaginatedSection items={orders} initialPageSize={6}>
          {(pageOrders) => (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {pageOrders.map((o) => (
            <div key={o.id} className="p-4 rounded-2xl bg-[#0d1629] border border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <div className="font-extrabold">Order #{o.id}</div>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold capitalize bg-emerald-500/20 text-emerald-300">{o.status}</span>
              </div>
              <div className="text-xs text-slate-400">{fmtDate(o.createdAt)} · {o.items.map((i) => `${i.qty}x ${i.name}`).join(', ')}</div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-800">
                <div className="text-base font-black text-emerald-400 tabular">{money(o.totalCents)}</div>
                <button
                  type="button"
                  onClick={() => printReceipt({
                    title: 'STORE ORDER RECEIPT',
                    receiptNo: `ORD-${o.id}`,
                    dateText: fmtDate(o.createdAt),
                    customerName: o.contactName || me.displayName,
                    customerPhone: o.contactPhone || '',
                    paymentMethod: o.address || 'Stadium Pickup',
                    status: o.status,
                    items: (o.items || []).map((i) => ({ name: i.name, qty: i.qty, totalCents: i.lineTotalCents || i.unitPriceCents * i.qty })),
                    subtotalCents: o.subtotalCents || o.totalCents,
                    discountCents: o.discountCents || 0,
                    totalCents: o.totalCents,
                    note: o.note || ''
                  })}
                  className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-emerald-500 hover:text-slate-950 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition"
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
    </div>
  );
}
