import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ShoppingBag, Check, Star, Sparkles, ArrowUpRight } from 'lucide-react';
import { money } from '../lib/api.js';
import { isImageSrc } from './ImagePicker.jsx';

const KHR_RATE = 4100;

function categoryTheme(category = '') {
  const c = String(category).toLowerCase();
  if (c.includes('jersey') || c.includes('kit') || c.includes('apparel')) {
    return {
      bar: 'from-emerald-400 via-teal-400 to-cyan-400',
      glow: 'radial-gradient(circle at 50% 45%, rgba(16,185,129,0.32), transparent 68%)',
      orb: 'from-emerald-500/25 via-teal-500/15 to-slate-900/80 border-emerald-400/40 shadow-[0_14px_34px_rgba(16,185,129,0.28)]',
      pill: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35'
    };
  }
  if (c.includes('drink') || c.includes('water') || c.includes('hydrat')) {
    return {
      bar: 'from-sky-400 via-cyan-400 to-blue-500',
      glow: 'radial-gradient(circle at 50% 45%, rgba(56,189,248,0.34), transparent 68%)',
      orb: 'from-sky-500/25 via-cyan-500/15 to-slate-900/80 border-sky-400/40 shadow-[0_14px_34px_rgba(56,189,248,0.28)]',
      pill: 'bg-sky-500/15 text-sky-300 border-sky-400/35'
    };
  }
  if (c.includes('ball') || c.includes('boot') || c.includes('shoe') || c.includes('equip')) {
    return {
      bar: 'from-amber-400 via-orange-400 to-rose-400',
      glow: 'radial-gradient(circle at 50% 45%, rgba(251,191,36,0.3), transparent 68%)',
      orb: 'from-amber-500/25 via-orange-500/15 to-slate-900/80 border-amber-400/40 shadow-[0_14px_34px_rgba(245,158,11,0.26)]',
      pill: 'bg-amber-500/15 text-amber-300 border-amber-400/35'
    };
  }
  return {
    bar: 'from-indigo-400 via-violet-400 to-emerald-400',
    glow: 'radial-gradient(circle at 50% 45%, rgba(129,140,248,0.32), transparent 68%)',
    orb: 'from-indigo-500/25 via-violet-500/15 to-slate-900/80 border-indigo-400/40 shadow-[0_14px_34px_rgba(129,140,248,0.28)]',
    pill: 'bg-indigo-500/15 text-indigo-300 border-indigo-400/35'
  };
}

export function ProductCard({ product, onAdd, t = (s) => s, linkToShop = false }) {
  const [justAdded, setJustAdded] = useState(false);
  const theme = categoryTheme(product.category);
  const hasPhoto = isImageSrc(product.image);
  const stock = Number(product.stock ?? 0);
  const outOfStock = stock <= 0;
  const lowStock = stock > 0 && stock <= 5;
  const rating = (4.6 + ((Number(product.id) || 1) % 4) * 0.1).toFixed(1);
  const khrPrice = Math.round(((Number(product.priceCents) || 0) / 100) * KHR_RATE);
  const stockPct = Math.min(100, Math.max(8, Math.round((stock / 30) * 100)));

  const handleAdd = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!onAdd || outOfStock) return;
    await onAdd(product);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1100);
  };

  return (
    <div className="group relative rounded-3xl bg-gradient-to-b from-[#111c33] via-[#0c1426] to-[#080e1c] border border-white/10 hover:border-emerald-400/55 overflow-hidden flex flex-col transition-all duration-300 hover:-translate-y-1.5 shadow-[0_14px_34px_rgba(0,0,0,0.45)] hover:shadow-[0_22px_48px_rgba(16,185,129,0.2)]">
      {/* Top Category Accent Hairline */}
      <div className={`h-1 w-full bg-gradient-to-r ${theme.bar}`} />

      {/* Studio Visual Stage */}
      <div className="relative h-52 overflow-hidden flex items-center justify-center bg-[#091122]">
        {/* Ambient Studio Spotlight + Subtle Grid */}
        <div className="absolute inset-0 pointer-events-none" style={{ background: theme.glow }} />
        <div
          className="absolute inset-0 opacity-[0.07] pointer-events-none"
          style={{
            backgroundImage: 'radial-gradient(rgba(255,255,255,0.9) 1px, transparent 1px)',
            backgroundSize: '18px 18px'
          }}
        />

        {hasPhoto ? (
          <>
            <img
              src={product.image}
              alt={product.name}
              className="w-full h-full object-cover object-center group-hover:scale-110 transition-transform duration-500 ease-out"
            />
            <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#0c1426] via-[#0c1426]/65 to-transparent pointer-events-none" />
          </>
        ) : (
          <div className="relative flex flex-col items-center justify-center">
            {/* Glowing 3D Studio Podium Orb for Icon/Emoji Products */}
            <div
              className={`w-24 h-24 rounded-3xl bg-gradient-to-br ${theme.orb} border backdrop-blur-md grid place-items-center transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3`}
            >
              <span className="text-5xl drop-shadow-[0_8px_14px_rgba(0,0,0,0.55)] select-none">
                {product.image || '⚽'}
              </span>
            </div>
            {/* Soft Studio Floor Shadow */}
            <div className="w-20 h-2.5 mt-3 rounded-full bg-black/60 blur-md group-hover:scale-110 transition" />
          </div>
        )}

        {/* Top-Left Status Badge */}
        <span
          className={`absolute top-3 left-3 z-10 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider backdrop-blur-md border shadow ${
            outOfStock
              ? 'bg-red-500/25 text-red-200 border-red-400/45'
              : lowStock
                ? 'bg-amber-500/25 text-amber-200 border-amber-400/45'
                : 'bg-black/60 text-emerald-300 border-emerald-400/40'
          }`}
        >
          {!outOfStock && !lowStock && <Sparkles className="w-3 h-3" />}
          {outOfStock ? t('Out of Stock') : lowStock ? t('Low Stock') : Number(product.id) % 2 ? t('Best Seller') : t('Popular')}
        </span>

        {/* Top-Right Rating Pill */}
        <span className="absolute top-3 right-3 z-10 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black bg-black/65 backdrop-blur-md border border-amber-400/30 text-amber-300 shadow">
          <Star className="w-3 h-3 fill-amber-300" /> {rating}
        </span>

        {/* Bottom-Left Category Tag */}
        <span className={`absolute bottom-2.5 left-3 z-10 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold backdrop-blur-md border ${theme.pill}`}>
          {product.category || 'Sports Gear'}
        </span>
      </div>

      {/* Product Details Body */}
      <div className="p-4 pt-3.5 flex-1 flex flex-col gap-3">
        <div className="space-y-1">
          <h3 className="font-black text-base text-white group-hover:text-emerald-300 transition truncate" title={product.name}>
            {product.name}
          </h3>
          <p className="text-xs text-slate-400 line-clamp-2 min-h-[2rem] leading-relaxed">
            {product.description || 'Official Stadium 9v9 pro matchday gear & hydration.'}
          </p>
        </div>

        {/* Price + KHR Dual Display */}
        <div className="flex items-end justify-between gap-2 pt-1 border-t border-white/10">
          <div>
            <div className="text-xl font-black text-emerald-400 tabular leading-none">
              {money(product.priceCents)}
            </div>
            <div className="text-[10px] font-bold text-slate-400 tabular mt-1">
              ≈ {khrPrice.toLocaleString()} ៛ KHR
            </div>
          </div>

          <div className="text-right">
            <div className={`inline-flex items-center gap-1.5 text-[11px] font-extrabold ${outOfStock ? 'text-red-400' : lowStock ? 'text-amber-300' : 'text-emerald-300'}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${outOfStock ? 'bg-red-400' : lowStock ? 'bg-amber-400 animate-pulse' : 'bg-emerald-400'}`} />
              {outOfStock ? t('Sold out') : `${stock} ${t('left')}`}
            </div>
            {!outOfStock && (
              <div className="w-20 h-1.5 rounded-full bg-slate-800 overflow-hidden mt-1 ml-auto">
                <div
                  className={`h-full rounded-full ${lowStock ? 'bg-amber-400' : 'bg-gradient-to-r from-emerald-500 to-teal-300'}`}
                  style={{ width: `${stockPct}%` }}
                />
              </div>
            )}
          </div>
        </div>

        {/* Action Button Row */}
        <div className="mt-auto pt-1 flex items-center gap-2">
          {onAdd ? (
            <button
              type="button"
              disabled={outOfStock}
              onClick={handleAdd}
              className={`flex-1 py-2.5 px-3.5 rounded-2xl text-xs font-black flex items-center justify-center gap-1.5 transition shadow-lg disabled:opacity-40 ${
                justAdded
                  ? 'bg-emerald-400 text-slate-950'
                  : 'bg-gradient-to-r from-emerald-500 to-teal-400 hover:brightness-110 text-slate-950'
              }`}
            >
              {justAdded ? (
                <><Check className="w-4 h-4 stroke-[3]" /> {t('Added!')}</>
              ) : (
                <><ShoppingBag className="w-3.5 h-3.5" /> {outOfStock ? t('Out of Stock') : t('+ Add')}</>
              )}
            </button>
          ) : null}

          {linkToShop && (
            <Link
              to="/shop"
              className={`${onAdd ? 'px-3' : 'flex-1'} py-2.5 rounded-2xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-slate-200 hover:text-white text-xs font-extrabold flex items-center justify-center gap-1 transition`}
              title="Open in Sports Shop"
            >
              {onAdd ? <ArrowUpRight className="w-4 h-4" /> : <>{t('Shop Now')} <ArrowUpRight className="w-3.5 h-3.5" /></>}
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
