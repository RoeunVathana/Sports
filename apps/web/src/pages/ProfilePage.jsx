import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, Mail, Phone, Shield, UserPlus, Plus, Trash2, Image as ImageIcon, LogOut } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { api } from '../lib/api.js';
import { ImagePicker, MediaThumb } from '../components/ImagePicker.jsx';
import { CreateTeamModal, AddPlayerModal } from '../components/TeamPlayerManagerModal.jsx';
import { OtpPinInput } from '../components/OtpPinInput.jsx';

export function ProfilePage() {
  const { me, setMe, config, logout, isStaff, addToast, t } = useApp();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState(me?.displayName || '');
  const [bio, setBio] = useState(me?.bio || '');
  const [favoriteClub, setFavoriteClub] = useState(me?.favoriteClub || '');
  const [avatar, setAvatar] = useState(me?.avatar || '');
  const [telegram, setTelegram] = useState(me?.telegram || '');
  const [facebook, setFacebook] = useState(me?.facebook || '');
  const [saving, setSaving] = useState(false);

  // Email & Phone OTP verification state
  const [otpChannel, setOtpChannel] = useState('phone'); // 'phone' | 'email'
  const [phone, setPhone] = useState(me?.phone || '');
  const [emailInput, setEmailInput] = useState(me?.email || '');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [devCode, setDevCode] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);

  // My Teams & Players
  const [myTeams, setMyTeams] = useState([]);
  const [allTeams, setAllTeams] = useState([]);
  const [players, setPlayers] = useState([]);
  const [createTeamOpen, setCreateTeamOpen] = useState(false);
  const [editingTeam, setEditingTeam] = useState(null);
  const [addPlayerTeamId, setAddPlayerTeamId] = useState(null);

  useEffect(() => {
    if (!me) return;
    setDisplayName(me.displayName || '');
    setBio(me.bio || '');
    setFavoriteClub(me.favoriteClub || '');
    setAvatar(me.avatar || '');
    setTelegram(me.telegram || '');
    setFacebook(me.facebook || '');
    setPhone(me.phone || '');
    setEmailInput(me.email || '');
  }, [me]);

  const loadSquads = async () => {
    if (!me) return;
    const [tRes, pRes] = await Promise.all([
      api('/api/teams').catch(() => ({ teams: [], myTeams: [] })),
      api('/api/players').catch(() => ({ players: [] }))
    ]);
    setAllTeams(tRes.teams || []);
    setMyTeams(tRes.myTeams || []);
    setPlayers(pRes.players || []);
  };

  useEffect(() => {
    loadSquads();
  }, [me]);

  if (!me) {
    return (
      <div className="max-w-md mx-auto p-8 rounded-3xl bg-[#0f192d] border border-slate-800 text-center space-y-4">
        <div className="text-4xl">🔐</div>
        <h2 className="text-xl font-black">{t('Sign in to manage your profile')}</h2>
        <div className="flex gap-3 justify-center">
          <Link to="/login" className="px-5 py-2.5 rounded-full bg-emerald-500 text-slate-950 font-extrabold text-sm">{t('Sign in')}</Link>
          <Link to="/register" className="px-5 py-2.5 rounded-full bg-slate-800 font-bold text-sm">{t('Create account')}</Link>
        </div>
      </div>
    );
  }

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api('/api/me', {
        method: 'PATCH',
        body: { displayName, bio, favoriteClub, avatar, telegram, facebook }
      });
      setMe(res.user);
      addToast(t('Profile saved'), 'success');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const sendOtp = async () => {
    setOtpBusy(true);
    try {
      if (otpChannel === 'email') {
        const mail = emailInput.trim();
        const res = await api('/api/auth/email/request', { method: 'POST', body: { email: mail } });
        setOtpSent(true);
        setDevCode(res.devCode || '');
        addToast(res.message || 'OTP sent!', 'success');
      } else {
        const raw = phone.trim();
        const formatted = raw.startsWith('+') ? raw : `+${raw}`;
        const res = await api('/api/auth/phone/request', { method: 'POST', body: { phone: formatted } });
        setPhone(formatted);
        setOtpSent(true);
        setDevCode(res.devCode || '');
        addToast(res.message || 'OTP sent!', 'success');
      }
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setOtpBusy(false);
    }
  };

  const verifyOtp = async (e) => {
    e.preventDefault();
    setOtpBusy(true);
    try {
      const res = otpChannel === 'email'
        ? await api('/api/auth/email/verify', { method: 'POST', body: { email: emailInput.trim(), code: otpCode } })
        : await api('/api/auth/phone/verify', {
            method: 'POST',
            body: { phone: phone.trim().startsWith('+') ? phone.trim() : `+${phone.trim()}`, code: otpCode }
          });
      setMe(res.user);
      setOtpSent(false);
      setOtpCode('');
      setDevCode('');
      addToast(otpChannel === 'email' ? t('Email verified!') : t('Phone verified!'), 'success');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setOtpBusy(false);
    }
  };

  const manageableTeams = isStaff
    ? allTeams
    : allTeams.filter((tm) => myTeams.some((m) => Number(m.id) === Number(tm.id) && ['leader', 'coach'].includes(m.role)));

  const removePlayer = async (player) => {
    try {
      await api(`/api/players/${player.id}`, { method: 'DELETE' });
      addToast(`${player.name} removed.`, 'info');
      await loadSquads();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <div className="p-5 sm:p-6 rounded-3xl bg-[#0f192d] border border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3.5 sm:gap-4 min-w-0 flex-1">
          {me.avatar ? (
            <img src={me.avatar} alt="" className="w-14 h-14 sm:w-16 sm:h-16 rounded-full object-cover border-2 border-emerald-400/60 shrink-0" />
          ) : (
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 text-slate-950 font-black text-2xl grid place-items-center shrink-0">
              {(me.displayName || me.username)[0].toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-black truncate max-w-full">{me.displayName}</h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold uppercase bg-emerald-500/20 text-emerald-300 shrink-0">{me.role}</span>
              {me.phoneVerifiedAt && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-sky-500/20 text-sky-300 inline-flex items-center gap-1 shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" /> {t('Phone Verified')}
                </span>
              )}
              {me.membership && <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/20 text-amber-300 shrink-0">{me.membership.name} · {me.membership.discountPercent}% off</span>}
            </div>
            <p className="text-xs sm:text-sm text-slate-400 truncate mt-0.5">@{me.username}{me.email ? ` · ${me.email}` : ''}{me.phone ? ` · ${me.phone}` : ''}</p>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 shrink-0">
          {isStaff && <Link to="/admin" className="px-4 py-2 rounded-full bg-emerald-500 text-slate-950 font-extrabold text-sm whitespace-nowrap">{t('Open Admin Panel')}</Link>}
          <button
            type="button"
            onClick={async () => { await logout(); navigate('/'); }}
            title={t('Sign out')}
            aria-label={t('Sign out')}
            className="w-10 h-10 rounded-full bg-slate-800 hover:bg-red-500/20 hover:text-red-300 border border-slate-700/80 grid place-items-center transition shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Edit Profile & Phone OTP Verification */}
      <div className="grid md:grid-cols-2 gap-6">
        <form onSubmit={save} className="p-6 sm:p-8 rounded-3xl bg-gradient-to-b from-[#101c33] to-[#0b1426] border border-slate-800/90 shadow-xl space-y-5">
          <h2 className="text-xl font-black">{t('Edit Profile')}</h2>
          <div>
            <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">{t('Display name')}</label>
            <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder={t('Display name')} className="w-full rounded-2xl bg-[#091224] border border-slate-700/80 px-4 py-3 text-sm text-white placeholder:text-slate-500 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20 transition" />
          </div>
          <div>
            <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">{t('Favorite football club')}</label>
            <input value={favoriteClub} onChange={(e) => setFavoriteClub(e.target.value)} placeholder={t('Favorite football club')} className="w-full rounded-2xl bg-[#091224] border border-slate-700/80 px-4 py-3 text-sm text-white placeholder:text-slate-500 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20 transition" />
          </div>
          <div className="grid sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">Telegram</label>
              <input value={telegram} onChange={(e) => setTelegram(e.target.value)} placeholder="@username" className="w-full rounded-2xl bg-[#091224] border border-slate-700/80 px-4 py-3 text-sm text-white placeholder:text-slate-500 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20 transition" />
            </div>
            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">Facebook</label>
              <input value={facebook} onChange={(e) => setFacebook(e.target.value)} placeholder="Facebook name or link" className="w-full rounded-2xl bg-[#091224] border border-slate-700/80 px-4 py-3 text-sm text-white placeholder:text-slate-500 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20 transition" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">{t('Short bio')}</label>
            <textarea rows={3} value={bio} onChange={(e) => setBio(e.target.value)} placeholder={t('Short bio')} className="w-full rounded-2xl bg-[#091224] border border-slate-700/80 px-4 py-3 text-sm text-white placeholder:text-slate-500 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20 transition" />
          </div>
          <ImagePicker label={t('Profile Photo')} value={avatar} onChange={setAvatar} fallback="🧑" aspect="1:1" />
          <button disabled={saving} type="submit" className="w-full sm:w-auto px-6 py-3 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm shadow-glow transition">
            {saving ? t('Saving…') : t('Save Profile')}
          </button>
        </form>

        <div className="space-y-6">
          {/* Email & Phone Send OTP Card */}
          <form onSubmit={verifyOtp} className="p-6 sm:p-8 rounded-3xl bg-gradient-to-b from-[#101c33] to-[#0b1426] border border-slate-800/90 shadow-xl space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                {otpChannel === 'email' ? <Mail className="w-4 h-4 text-sky-400" /> : <Phone className="w-4 h-4 text-sky-400" />}
                <h2 className="text-lg font-extrabold">{t('Email & Phone OTP Verification')}</h2>
              </div>
              {otpChannel === 'phone' && me.phoneVerifiedAt && (
                <span className="text-xs font-bold text-emerald-400 inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> {t('Verified')}
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl bg-[#091224] border border-slate-800">
              <button
                type="button"
                onClick={() => { setOtpChannel('phone'); setOtpSent(false); setDevCode(''); setOtpCode(''); }}
                className={`py-2 rounded-xl text-xs font-extrabold transition ${otpChannel === 'phone' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'}`}
              >
                {t('Phone')}
              </button>
              <button
                type="button"
                onClick={() => { setOtpChannel('email'); setOtpSent(false); setDevCode(''); setOtpCode(''); }}
                className={`py-2 rounded-xl text-xs font-extrabold transition ${otpChannel === 'email' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'}`}
              >
                {t('Email')}
              </button>
            </div>
            <p className="text-xs text-slate-400">
              {otpChannel === 'email'
                ? t('Enter your email address and click Send OTP to verify or update your email.')
                : t('Enter your phone number in international format (e.g. +85512345678) and click Send OTP.')}
            </p>
            <div className="flex gap-2.5">
              {otpChannel === 'email' ? (
                <input type="email" value={emailInput} onChange={(e) => setEmailInput(e.target.value)} placeholder="you@example.com" className="flex-1 rounded-2xl bg-[#091224] border border-slate-700/80 px-4 py-3 text-sm text-white placeholder:text-slate-500 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-500/20 transition" />
              ) : (
                <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+85512345678" className="flex-1 rounded-2xl bg-[#091224] border border-slate-700/80 px-4 py-3 text-sm text-white placeholder:text-slate-500 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-500/20 transition" />
              )}
              <button
                type="button"
                disabled={otpBusy || !(otpChannel === 'email' ? emailInput.trim() : phone.trim())}
                onClick={sendOtp}
                className="px-4 py-3 rounded-2xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-xs whitespace-nowrap disabled:opacity-50 transition"
              >
                {otpBusy ? t('Sending…') : otpSent ? t('Resend OTP') : t('Send OTP')}
              </button>
            </div>
            {devCode && (
              <div className="px-4 py-3 rounded-2xl bg-amber-500/12 border border-amber-400/35 flex items-center justify-between gap-3">
                <div className="text-xs text-amber-200 font-bold">
                  {t('Test OTP Code')}: <span className="font-mono text-sm text-white ml-1.5 tracking-wider">{devCode}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setOtpCode(devCode)}
                  className="px-3 py-1 rounded-full bg-amber-400/20 hover:bg-amber-400 text-amber-200 hover:text-slate-950 text-[11px] font-extrabold transition"
                >
                  Fill
                </button>
              </div>
            )}
            {(otpSent || otpCode) && (
              <div className="p-4 rounded-2xl bg-[#091326] border border-emerald-500/35 space-y-3">
                <label className="block text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">6-Digit OTP Code</label>
                <OtpPinInput value={otpCode} onChange={setOtpCode} />
                <button disabled={otpBusy || otpCode.length < 6} type="submit" className="w-full py-3 rounded-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-extrabold text-xs transition">
                  {t('Verify OTP')}
                </button>
              </div>
            )}
          </form>

          {/* Membership Tiers */}
          <div className="p-6 rounded-2xl bg-[#0f192d] border border-slate-800 space-y-3">
            <h2 className="text-lg font-extrabold">{t('Membership Tiers')}</h2>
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

      {/* My Teams & Players Management */}
      <div className="p-6 rounded-3xl bg-[#0f192d] border border-slate-800 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-xl font-black flex items-center gap-2">
              <Shield className="w-5 h-5 text-emerald-400" /> {t('My Teams & Players')}
            </h2>
            <p className="text-xs text-slate-400">{t('Create your own team and add players to your squad.')}</p>
          </div>
          <div className="flex gap-2 flex-wrap">
            <button type="button" onClick={() => setCreateTeamOpen(true)} className="px-4 py-2 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs inline-flex items-center gap-1.5 shadow-glow">
              <Plus className="w-4 h-4" /> {t('Create Team')}
            </button>
            {manageableTeams.length > 0 && (
              <button type="button" onClick={() => setAddPlayerTeamId(String(manageableTeams[0].id))} className="px-4 py-2 rounded-full bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-xs inline-flex items-center gap-1.5">
                <UserPlus className="w-4 h-4" /> {t('Add Player')}
              </button>
            )}
          </div>
        </div>

        {manageableTeams.length === 0 ? (
          <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 text-center text-sm text-slate-400">
            {t('You have not created a team yet. Click "Create Team" to build your squad and add players.')}
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {manageableTeams.map((tm) => {
              const teamPlayers = players.filter((p) => Number(p.teamId) === Number(tm.id));
              return (
                <div key={tm.id} className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <MediaThumb value={tm.logo} fallback="⚽" className="w-11 h-11 rounded-xl object-cover shrink-0" />
                      <div className="min-w-0">
                        <div className="font-black text-base truncate">{tm.name}</div>
                        <div className="text-xs text-slate-400">{tm.city || 'Phnom Penh'} · {teamPlayers.length} {t('Players')}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button type="button" onClick={() => setEditingTeam(tm)} className="px-3 py-1.5 rounded-full bg-amber-500/15 hover:bg-amber-400 text-amber-300 hover:text-slate-950 text-xs font-extrabold inline-flex items-center gap-1 transition">
                        <ImageIcon className="w-3.5 h-3.5" /> {t('Edit Image')}
                      </button>
                      <button type="button" onClick={() => setAddPlayerTeamId(String(tm.id))} className="px-3 py-1.5 rounded-full bg-sky-500/20 hover:bg-sky-500 text-sky-300 hover:text-slate-950 text-xs font-extrabold inline-flex items-center gap-1 transition">
                        <UserPlus className="w-3.5 h-3.5" /> {t('Add Player')}
                      </button>
                    </div>
                  </div>
                  {teamPlayers.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-slate-800">
                      {teamPlayers.map((pl) => (
                        <div key={pl.id} className="flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded-xl bg-slate-950/60">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono font-bold text-emerald-400">#{pl.number ?? '-'}</span>
                            <span className="font-bold text-white truncate">{pl.name}</span>
                            <span className="text-slate-400">{pl.position}</span>
                          </div>
                          <button type="button" onClick={() => removePlayer(pl)} className="text-slate-500 hover:text-red-400 p-1" title="Remove">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <CreateTeamModal open={createTeamOpen || Boolean(editingTeam)} team={editingTeam} onClose={() => { setCreateTeamOpen(false); setEditingTeam(null); }} onSaved={loadSquads} />
      <AddPlayerModal open={Boolean(addPlayerTeamId)} defaultTeamId={addPlayerTeamId} teams={manageableTeams} onClose={() => setAddPlayerTeamId(null)} onSaved={loadSquads} />
    </div>
  );
}
