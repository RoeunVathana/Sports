import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext.jsx';
import { api } from '../lib/api.js';

export function ProfilePage() {
  const { me, setMe, config, logout, isStaff, addToast } = useApp();
  const navigate = useNavigate();
  const [displayName, setDisplayName] = useState(me?.displayName || '');
  const [bio, setBio] = useState(me?.bio || '');
  const [favoriteClub, setFavoriteClub] = useState(me?.favoriteClub || '');

  if (!me) {
    return (
      <div className="max-w-md mx-auto p-8 rounded-3xl bg-[#0f192d] border border-slate-800 text-center space-y-4">
        <div className="text-4xl">🔐</div>
        <h2 className="text-xl font-black">Sign in to manage your profile</h2>
        <div className="flex gap-3 justify-center">
          <Link to="/login" className="px-5 py-2.5 rounded-full bg-emerald-500 text-slate-950 font-extrabold text-sm">Sign in</Link>
          <Link to="/register" className="px-5 py-2.5 rounded-full bg-slate-800 font-bold text-sm">Create account</Link>
        </div>
      </div>
    );
  }

  const save = async (e) => {
    e.preventDefault();
    try {
      const res = await api('/api/me', { method: 'PATCH', body: { displayName, bio, favoriteClub } });
      setMe(res.user);
      addToast('Profile saved', 'success');
    } catch (err) { addToast(err.message, 'error'); }
  };

  return (
    <div className="space-y-6">
      <div className="p-6 rounded-3xl bg-[#0f192d] border border-slate-800 flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 text-slate-950 font-black text-2xl grid place-items-center">
            {(me.displayName || me.username)[0].toUpperCase()}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-2xl font-black">{me.displayName}</h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold uppercase bg-emerald-500/20 text-emerald-300">{me.role}</span>
              {me.membership && <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/20 text-amber-300">{me.membership.name} · {me.membership.discountPercent}% off</span>}
            </div>
            <p className="text-sm text-slate-400">@{me.username}{me.email ? ` · ${me.email}` : ''}</p>
          </div>
        </div>
        <div className="flex gap-2">
          {isStaff && <Link to="/admin" className="px-4 py-2 rounded-full bg-emerald-500 text-slate-950 font-extrabold text-sm">Open Admin Panel</Link>}
          <button onClick={async () => { await logout(); navigate('/'); }} className="px-4 py-2 rounded-full bg-slate-800 hover:bg-slate-700 text-sm font-bold">Sign out</button>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <form onSubmit={save} className="p-6 rounded-2xl bg-[#0f192d] border border-slate-800 space-y-4">
          <h2 className="text-lg font-extrabold">Edit Profile</h2>
          <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Display name" className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2.5 text-sm" />
          <input value={favoriteClub} onChange={(e) => setFavoriteClub(e.target.value)} placeholder="Favorite football club" className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2.5 text-sm" />
          <textarea value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Short bio" className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2.5 text-sm" />
          <button type="submit" className="px-5 py-2.5 rounded-full bg-emerald-500 text-slate-950 font-extrabold text-sm">Save Profile</button>
        </form>

        <div className="p-6 rounded-2xl bg-[#0f192d] border border-slate-800 space-y-3">
          <h2 className="text-lg font-extrabold">Membership Tiers</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(config.membershipTiers || []).map((tier) => (
              <div key={tier.id} className={`p-3.5 rounded-xl border ${me.membership?.id === tier.id ? 'border-emerald-500 bg-emerald-500/10' : 'border-slate-800 bg-slate-900/70'}`}>
                <div className="font-bold text-sm">{tier.name}</div>
                <div className="text-xl font-black text-emerald-400">{tier.discountPercent}%</div>
                <div className="text-[11px] text-slate-400">{tier.memberType}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
