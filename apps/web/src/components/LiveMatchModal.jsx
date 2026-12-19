import React, { useEffect, useState } from 'react';
import { X, Radio, Save } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { api } from '../lib/api.js';
import { ImagePicker } from './ImagePicker.jsx';

export function LiveMatchModal({ open, liveMatch, teams = [], pitches = [], onClose, onSaved }) {
  const { addToast, t } = useApp();
  const [homeTeamId, setHomeTeamId] = useState('');
  const [homeTeamName, setHomeTeamName] = useState('');
  const [homeTeamLogo, setHomeTeamLogo] = useState('⚽');
  const [awayTeamId, setAwayTeamId] = useState('');
  const [awayTeamName, setAwayTeamName] = useState('');
  const [awayTeamLogo, setAwayTeamLogo] = useState('🛡️');
  const [homeScore, setHomeScore] = useState(0);
  const [awayScore, setAwayScore] = useState(0);
  const [status, setStatus] = useState('LIVE');
  const [pitchName, setPitchName] = useState('Sunny Stadium 9v9');
  const [timeLabel, setTimeLabel] = useState('Playing Now');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setHomeTeamId(liveMatch?.homeTeamId ? String(liveMatch.homeTeamId) : '');
    setHomeTeamName(liveMatch?.homeTeamName || teams[0]?.name || 'Home FC');
    setHomeTeamLogo(liveMatch?.homeTeamLogo || teams[0]?.logo || '⚽');
    setAwayTeamId(liveMatch?.awayTeamId ? String(liveMatch.awayTeamId) : '');
    setAwayTeamName(liveMatch?.awayTeamName || teams[1]?.name || 'Challenger FC');
    setAwayTeamLogo(liveMatch?.awayTeamLogo || teams[1]?.logo || '🛡️');
    setHomeScore(Number(liveMatch?.homeScore ?? 0));
    setAwayScore(Number(liveMatch?.awayScore ?? 0));
    setStatus(liveMatch?.status || 'LIVE');
    setPitchName(liveMatch?.pitchName || pitches[0]?.name || 'Sunny Stadium 9v9');
    setTimeLabel(liveMatch?.timeLabel || 'Playing Now');
  }, [open, liveMatch, teams, pitches]);

  if (!open) return null;

  const pickTeam = (side, idVal) => {
    const found = teams.find((tm) => String(tm.id) === String(idVal));
    if (side === 'home') {
      setHomeTeamId(idVal);
      if (found) {
        setHomeTeamName(found.name);
        setHomeTeamLogo(found.logo || '⚽');
      }
    } else {
      setAwayTeamId(idVal);
      if (found) {
        setAwayTeamName(found.name);
        setAwayTeamLogo(found.logo || '🛡️');
      }
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api('/api/v1/admin/live-match', {
        method: 'PATCH',
        body: {
          homeTeamId: homeTeamId ? Number(homeTeamId) : null,
          homeTeamName: homeTeamName.trim(),
          homeTeamLogo,
          awayTeamId: awayTeamId ? Number(awayTeamId) : null,
          awayTeamName: awayTeamName.trim(),
          awayTeamLogo,
          homeScore: Number(homeScore || 0),
          awayScore: Number(awayScore || 0),
          status,
          pitchName: pitchName.trim(),
          timeLabel: timeLabel.trim()
        }
      });
      addToast(t('Live match updated!'), 'success');
      onSaved?.(res.liveMatch);
      onClose?.();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const inputCls = 'w-full rounded-2xl bg-[#070f1e] border border-slate-700/80 px-4 py-2.5 text-sm text-white placeholder:text-slate-500 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20 transition';
  const labelCls = 'block text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-1.5';

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-2xl rounded-3xl bg-gradient-to-b from-[#101c33] to-[#0a1222] border border-emerald-500/35 shadow-2xl p-6 sm:p-8 space-y-5 my-auto">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Radio className="w-5 h-5 text-red-400 animate-pulse" />
            <h3 className="text-lg font-black">{t('Edit Live Match')}</h3>
          </div>
          <button type="button" onClick={onClose} className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 grid place-items-center text-slate-300">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={submit} className="space-y-5">
          <div className="grid sm:grid-cols-2 gap-4">
            {/* Home Team */}
            <div className="p-4 rounded-2xl bg-[#091224] border border-emerald-500/25 space-y-3">
              <div className="text-xs font-black uppercase text-emerald-300">{t('Home Team')}</div>
              <div>
                <label className={labelCls}>{t('Pick Registered Team')}</label>
                <select value={homeTeamId} onChange={(e) => pickTeam('home', e.target.value)} className={inputCls}>
                  <option value="">{t('Custom Team Name')}</option>
                  {teams.map((tm) => <option key={tm.id} value={tm.id}>{tm.name}</option>)}
                </select>
              </div>
              <div>
                <label className={labelCls}>{t('Team Name')}</label>
                <input required value={homeTeamName} onChange={(e) => setHomeTeamName(e.target.value)} placeholder="e.g. Boeung Ket FC" className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>{t('Score')}</label>
                <input type="number" min={0} max={99} value={homeScore} onChange={(e) => setHomeScore(e.target.value)} className={`${inputCls} font-mono text-lg font-black`} />
              </div>
              <ImagePicker label={t('Team Logo')} value={homeTeamLogo} onChange={setHomeTeamLogo} fallback="⚽" aspect="1:1" />
            </div>

            {/* Away Team */}
            <div className="p-4 rounded-2xl bg-[#091224] border border-indigo-500/25 space-y-3">
              <div className="text-xs font-black uppercase text-indigo-300">{t('Away Team')}</div>
              <div>
                <label className={labelCls}>{t('Pick Registered Team')}</label>
                <select value={awayTeamId} onChange={(e) => pickTeam('away', e.target.value)} className={inputCls}>
                  <option value="">{t('Custom Team Name')}</option>
                  {teams.map((tm) => <option key={tm.id} value={tm.id}>{tm.name}</option>)}
                </select>
              </div>
              <div>
                <label className={labelCls}>{t('Team Name')}</label>
                <input required value={awayTeamName} onChange={(e) => setAwayTeamName(e.target.value)} placeholder="e.g. Visakha FC" className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>{t('Score')}</label>
                <input type="number" min={0} max={99} value={awayScore} onChange={(e) => setAwayScore(e.target.value)} className={`${inputCls} font-mono text-lg font-black`} />
              </div>
              <ImagePicker label={t('Team Logo')} value={awayTeamLogo} onChange={setAwayTeamLogo} fallback="🛡️" aspect="1:1" />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3.5">
            <div>
              <label className={labelCls}>{t('Status')}</label>
              <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputCls}>
                <option value="LIVE">{t('Playing Now')} (LIVE)</option>
                <option value="UPCOMING">{t('Next Match')} (UPCOMING)</option>
                <option value="FT">Full Time (FT)</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>{t('Match Time / Label')}</label>
              <input value={timeLabel} onChange={(e) => setTimeLabel(e.target.value)} placeholder="e.g. Playing Now / 7:00 PM" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>{t('Pitch')}</label>
              <input value={pitchName} onChange={(e) => setPitchName(e.target.value)} placeholder="Sunny Stadium 9v9" className={inputCls} />
            </div>
          </div>

          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose} className="flex-1 py-3 rounded-full bg-slate-800 hover:bg-slate-700 text-sm font-bold">{t('Cancel')}</button>
            <button disabled={busy} type="submit" className="flex-1 py-3 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm inline-flex items-center justify-center gap-2 shadow-glow">
              <Save className="w-4 h-4" /> {busy ? t('Saving…') : t('Save Live Match')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
