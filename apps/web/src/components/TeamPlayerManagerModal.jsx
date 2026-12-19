import React, { useEffect, useState } from 'react';
import { X, Shield, UserPlus } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { api } from '../lib/api.js';
import { ImagePicker } from './ImagePicker.jsx';

export function CreateTeamModal({ open, onClose, onSaved }) {
  const { addToast, t } = useApp();
  const [name, setName] = useState('');
  const [city, setCity] = useState('Phnom Penh');
  const [description, setDescription] = useState('');
  const [logo, setLogo] = useState('⚽');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setName('');
      setCity('Phnom Penh');
      setDescription('');
      setLogo('⚽');
    }
  }, [open]);

  if (!open) return null;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api('/api/teams', {
        method: 'POST',
        body: { name: name.trim(), city: city.trim(), description: description.trim(), logo }
      });
      addToast(t('Team created! You are the team captain.'), 'success');
      onSaved?.(res);
      onClose?.();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-md rounded-3xl bg-[#0f192d] border border-emerald-500/35 shadow-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-emerald-400" />
            <h3 className="text-lg font-black">{t('Create Team')}</h3>
          </div>
          <button type="button" onClick={onClose} className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 grid place-items-center text-slate-300">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={submit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">{t('Team Name')}</label>
            <input required minLength={2} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Phnom Penh Tigers FC" className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500" />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">{t('City')}</label>
            <input maxLength={80} value={city} onChange={(e) => setCity(e.target.value)} placeholder="Phnom Penh" className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500" />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">{t('Description')}</label>
            <textarea rows={2} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t('Playstyle, training days, or squad info…')} className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500" />
          </div>
          <ImagePicker label={t('Team Logo')} value={logo} onChange={setLogo} fallback="⚽" aspect="1:1" />
          <div className="flex gap-2 pt-2">
            <button type="button" onClick={onClose} className="flex-1 py-2.5 rounded-full bg-slate-800 hover:bg-slate-700 text-sm font-bold">{t('Cancel')}</button>
            <button disabled={busy} type="submit" className="flex-1 py-2.5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm shadow-glow">
              {busy ? t('Creating…') : t('Create Team')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function AddPlayerModal({ open, onClose, teams = [], defaultTeamId = '', onSaved }) {
  const { addToast, t } = useApp();
  const [teamId, setTeamId] = useState(defaultTeamId || '');
  const [name, setName] = useState('');
  const [position, setPosition] = useState('Forward');
  const [number, setNumber] = useState('9');
  const [nationality, setNationality] = useState('Cambodia');
  const [rating, setRating] = useState('82');
  const [badge, setBadge] = useState('STAR');
  const [photo, setPhoto] = useState('');
  const [bio, setBio] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setTeamId(defaultTeamId ? String(defaultTeamId) : (teams[0]?.id ? String(teams[0].id) : ''));
      setName('');
      setPosition('Forward');
      setNumber('9');
      setNationality('Cambodia');
      setRating('82');
      setBadge('STAR');
      setPhoto('');
      setBio('');
    }
  }, [open, defaultTeamId, teams]);

  if (!open) return null;

  const submit = async (e) => {
    e.preventDefault();
    if (!teamId) {
      addToast(t('Please select a team first.'), 'error');
      return;
    }
    setBusy(true);
    try {
      const res = await api('/api/players', {
        method: 'POST',
        body: {
          teamId: Number(teamId),
          name: name.trim(),
          position,
          number: number === '' ? null : Number(number),
          nationality: nationality.trim(),
          rating: rating === '' ? 80 : Number(rating),
          badge: badge.trim(),
          photo,
          bio: bio.trim()
        }
      });
      addToast(t('Player added to team!'), 'success');
      onSaved?.(res);
      onClose?.();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-lg rounded-3xl bg-[#0f192d] border border-sky-500/35 shadow-2xl p-6 space-y-4 my-auto">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-sky-400" />
            <h3 className="text-lg font-black">{t('Add Player to Team')}</h3>
          </div>
          <button type="button" onClick={onClose} className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 grid place-items-center text-slate-300">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={submit} className="space-y-3">
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">{t('Select Team')}</label>
            <select required value={teamId} onChange={(e) => setTeamId(e.target.value)} className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2.5 text-sm outline-none focus:border-sky-500">
              <option value="">{t('Choose your team…')}</option>
              {teams.map((tm) => (
                <option key={tm.id} value={tm.id}>{tm.name}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">{t('Player Name')}</label>
              <input required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Chan Vathanaka" className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2.5 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">{t('Position')}</label>
              <select value={position} onChange={(e) => setPosition(e.target.value)} className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2.5 text-sm">
                <option value="Goalkeeper">Goalkeeper (GK)</option>
                <option value="Defender">Defender (DEF)</option>
                <option value="Midfielder">Midfielder (MID)</option>
                <option value="Forward">Forward (FWD)</option>
                <option value="Captain">Captain</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">{t('Jersey #')}</label>
              <input type="number" min={0} max={999} value={number} onChange={(e) => setNumber(e.target.value)} className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">{t('Rating')}</label>
              <input type="number" min={1} max={99} value={rating} onChange={(e) => setRating(e.target.value)} className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">{t('Badge')}</label>
              <input maxLength={28} value={badge} onChange={(e) => setBadge(e.target.value)} placeholder="MVP / CAPTAIN" className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">{t('Nationality')}</label>
              <input maxLength={60} value={nationality} onChange={(e) => setNationality(e.target.value)} placeholder="Cambodia" className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">{t('Bio')}</label>
              <input maxLength={300} value={bio} onChange={(e) => setBio(e.target.value)} placeholder={t('Preferred foot / notes')} className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm" />
            </div>
          </div>

          <ImagePicker label={t('Player Photo')} value={photo} onChange={setPhoto} fallback="🧑" aspect="3:4" />

          <div className="flex gap-2 pt-2">
            <button type="button" onClick={onClose} className="flex-1 py-2.5 rounded-full bg-slate-800 hover:bg-slate-700 text-sm font-bold">{t('Cancel')}</button>
            <button disabled={busy} type="submit" className="flex-1 py-2.5 rounded-full bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-sm">
              {busy ? t('Adding…') : t('Add Player')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
