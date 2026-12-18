import React, { useEffect, useState } from 'react';
import { Trophy, Calendar, Clock, MapPin, Plus, Pencil, Trash2, X, Star } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { api, fmtDate, isoDate } from '../lib/api.js';
import { isImageSrc } from './ImagePicker.jsx';
import { PaginatedSection } from './Pagination.jsx';

function ClubCrest({ logo }) {
  if (isImageSrc(logo)) {
    return <img src={logo} alt="" className="w-12 h-12 rounded-2xl object-cover border border-white/15 shadow-lg shrink-0" />;
  }
  return (
    <div className="w-12 h-12 rounded-2xl bg-slate-900/90 border border-slate-700/80 grid place-items-center text-2xl shadow-lg shrink-0">
      {logo || '⚽'}
    </div>
  );
}

export function FriendlyResultsSection({ limit = null, adminMode = false }) {
  const { isStaff, addToast, t, confirmDialog } = useApp();
  const canEdit = Boolean(adminMode && isStaff);
  const [results, setResults] = useState([]);
  const [clubTeams, setClubTeams] = useState([]);
  const [filter, setFilter] = useState('ALL');
  const [modal, setModal] = useState(null); // null | { item }
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const [rRes, tRes] = await Promise.all([
        api('/api/v1/friendly-results'),
        api('/api/teams').catch(() => ({ teams: [] }))
      ]);
      setResults(rRes.results || []);
      setClubTeams(tRes.teams || []);
    } catch { /* ignore */ }
  };

  useEffect(() => { load(); }, []);

  const openModal = (item = null) => {
    setForm({
      homeTeam: item?.home_team || '',
      homeLogo: item?.home_logo || '⚡',
      homeScore: item?.home_score ?? 0,
      awayTeam: item?.away_team || '',
      awayLogo: item?.away_logo || '🦁',
      awayScore: item?.away_score ?? 0,
      format: item?.format || '9v9',
      pitchName: item?.pitch_name || 'Sunny Stadium 9v9',
      matchDate: item?.match_date || isoDate(),
      matchTime: item?.match_time || '19:00',
      status: item?.status || 'FT',
      scorers: item?.scorers || '',
      mvp: item?.mvp || ''
    });
    setModal({ item });
  };

  const saveForm = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const body = {
        ...form,
        homeScore: Number(form.homeScore),
        awayScore: Number(form.awayScore)
      };
      if (modal?.item) {
        const res = await api(`/api/v1/admin/friendly-results/${modal.item.id}`, { method: 'PATCH', body });
        setResults((prev) => prev.map((r) => (r.id === modal.item.id ? res.result : r)));
        addToast('Friendly match result updated!', 'success');
      } else {
        const res = await api('/api/v1/admin/friendly-results', { method: 'POST', body });
        setResults((prev) => [res.result, ...prev]);
        addToast('Friendly match result published!', 'success');
      }
      setModal(null);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const removeResult = async (item) => {
    const ok = await confirmDialog({
      title: 'Delete Friendly Result',
      subtitle: 'Remove from public scoreboard',
      message: `Delete "${item.home_team} vs ${item.away_team}"?`,
      confirmText: 'Delete Result'
    });
    if (!ok) return;
    try {
      await api(`/api/v1/admin/friendly-results/${item.id}`, { method: 'DELETE' });
      setResults((prev) => prev.filter((r) => r.id !== item.id));
      addToast('Result deleted.', 'success');
    } catch (err) { addToast(err.message, 'error'); }
  };

  const filtered = results.filter((r) => {
    if (filter === 'ALL') return true;
    if (filter === '9v9' || filter === '11v11') return r.format === filter;
    return r.status === filter;
  });
  const shown = limit ? filtered.slice(0, limit) : filtered;

  return (
    <section className="space-y-5">
      {/* Header Row */}
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            <Trophy className="w-3.5 h-3.5" /> {t('Friendly Matches')}
          </span>
          <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
            {t('Friendly Match Results')} <span className="text-emerald-400">({filtered.length})</span>
          </h2>
          <p className="text-sm sm:text-base text-slate-400">
            {t('Latest 9v9 and 11v11 club friendly scoreboards, live matches, goal scorers, and MVPs.')}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {[
            ['ALL', t('All')],
            ['LIVE', '🔴 LIVE'],
            ['FT', 'Full Time'],
            ['UPCOMING', 'Upcoming'],
            ['9v9', '9v9'],
            ['11v11', '11v11']
          ].map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold transition ${
                filter === id
                  ? 'bg-emerald-500 text-slate-950 shadow-glow'
                  : 'bg-[#0f192d] border border-slate-800 text-slate-300 hover:border-emerald-500/50'
              }`}
            >
              {lbl}
            </button>
          ))}

          {canEdit && (
            <button
              type="button"
              onClick={() => openModal(null)}
              className="px-4 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold flex items-center gap-1.5 shadow transition"
            >
              <Plus className="w-3.5 h-3.5" /> {t('Add Result')}
            </button>
          )}
        </div>
      </div>

      {/* Scoreboard Cards Grid */}
      {!shown.length ? (
        <div className="p-10 rounded-3xl bg-[#0d1629] border border-slate-800 text-center space-y-2">
          <div className="text-4xl">⚽</div>
          <p className="font-bold text-slate-200">No friendly match results for this filter yet.</p>
        </div>
      ) : (
        <PaginatedSection items={shown} initialPageSize={limit || 6} resetKey={filter}>
          {(pageResults) => (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {pageResults.map((r) => {
            const isLive = r.status === 'LIVE';
            const isUpcoming = r.status === 'UPCOMING';
            const homeWin = !isUpcoming && Number(r.home_score) > Number(r.away_score);
            const awayWin = !isUpcoming && Number(r.away_score) > Number(r.home_score);

            return (
              <article
                key={r.id}
                className={`group relative rounded-3xl overflow-hidden bg-gradient-to-b from-[#0e192f] to-[#080f1e] border transition hover:-translate-y-1 shadow-xl flex flex-col ${
                  isLive
                    ? 'border-red-500/50 shadow-[0_0_30px_rgba(239,68,68,0.14)]'
                    : 'border-slate-800/90 hover:border-emerald-500/55'
                }`}
              >
                {/* Top Accent Strip */}
                <div
                  className={`h-1 w-full bg-gradient-to-r ${
                    isLive
                      ? 'from-red-500 via-orange-500 to-red-500'
                      : isUpcoming
                        ? 'from-indigo-500 to-sky-400'
                        : 'from-emerald-500 to-lime-400'
                  }`}
                />

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  {/* Top Meta Row */}
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-black border ${
                          isLive
                            ? 'bg-red-500/20 text-red-300 border-red-500/40'
                            : isUpcoming
                              ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40'
                              : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                        }`}
                      >
                        {isLive && <span className="w-1.5 h-1.5 rounded-full bg-red-400 animate-pulse" />}
                        {r.status === 'FT' ? 'FULL TIME' : r.status}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-white/5 border border-slate-700/80 text-slate-300 font-extrabold uppercase">
                        {r.format}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 text-slate-400 font-semibold">
                      <Calendar className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{fmtDate(`${r.match_date}T00:00:00`)}</span>
                      <span className="text-slate-600">·</span>
                      <Clock className="w-3.5 h-3.5 text-indigo-400" />
                      <span className="tabular">{r.match_time}</span>
                    </div>
                  </div>

                  {/* Center Scoreboard Grid */}
                  <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 py-2">
                    {/* Home */}
                    <div className="min-w-0 flex flex-col items-center text-center gap-2">
                      <ClubCrest logo={r.home_logo} />
                      <div className={`w-full truncate text-sm ${homeWin ? 'font-black text-white' : 'font-bold text-slate-300'}`} title={r.home_team}>
                        {r.home_team}
                      </div>
                      {homeWin && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-300">WIN</span>
                      )}
                    </div>

                    {/* Score Pill */}
                    <div className="px-4 py-2.5 rounded-2xl bg-[#050b16] border border-slate-800 text-center shrink-0">
                      {isUpcoming ? (
                        <div className="text-xl font-black text-indigo-300 tracking-widest whitespace-nowrap">VS</div>
                      ) : (
                        <div className="text-3xl font-black tabular whitespace-nowrap flex items-center gap-2">
                          <span className={homeWin ? 'text-emerald-400' : 'text-white'}>{r.home_score}</span>
                          <span className="text-slate-600 text-xl">:</span>
                          <span className={awayWin ? 'text-emerald-400' : 'text-white'}>{r.away_score}</span>
                        </div>
                      )}
                      <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold mt-0.5">
                        {isUpcoming ? 'Kickoff' : isLive ? 'Live Score' : 'Friendly'}
                      </div>
                    </div>

                    {/* Away */}
                    <div className="min-w-0 flex flex-col items-center text-center gap-2">
                      <ClubCrest logo={r.away_logo} />
                      <div className={`w-full truncate text-sm ${awayWin ? 'font-black text-white' : 'font-bold text-slate-300'}`} title={r.away_team}>
                        {r.away_team}
                      </div>
                      {awayWin && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-300">WIN</span>
                      )}
                    </div>
                  </div>

                  {/* Scorers & Pitch Footer */}
                  <div className="space-y-2 pt-3 border-t border-slate-800/80">
                    {r.scorers && (
                      <p className="text-xs text-slate-300 leading-relaxed line-clamp-2">
                        ⚽ {r.scorers}
                      </p>
                    )}

                    <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
                      <span className="text-slate-400 flex items-center gap-1 truncate">
                        <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> {r.pitch_name}
                      </span>

                      <div className="flex items-center gap-1.5">
                        {r.mvp && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 font-bold text-[11px]">
                            <Star className="w-3 h-3 fill-amber-400" /> MVP: {r.mvp}
                          </span>
                        )}
                        {canEdit && (
                          <>
                            <button
                              type="button"
                              onClick={() => openModal(r)}
                              className="p-1.5 rounded-lg bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 text-slate-300 transition"
                              title="Edit result"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeResult(r)}
                              className="p-1.5 rounded-lg bg-slate-800 hover:bg-red-500 hover:text-white text-red-300 transition"
                              title="Delete result"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
            </div>
          )}
        </PaginatedSection>
      )}

      {/* Admin Add / Edit Friendly Result Modal */}
      {modal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm grid place-items-center p-4" onClick={() => setModal(null)}>
          <form
            onSubmit={saveForm}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl bg-[#0b1325] border border-emerald-500/45 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black">
                {modal.item ? 'Edit Friendly Match Result' : '⚽ Publish Friendly Match Result'}
              </h3>
              <button type="button" onClick={() => setModal(null)} className="w-8 h-8 rounded-full bg-slate-800 grid place-items-center">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-[56px_1fr_72px] gap-2 items-center">
              <input value={form.homeLogo} onChange={(e) => setForm((f) => ({ ...f, homeLogo: e.target.value }))} className="rounded-xl bg-[#131d33] border border-slate-700 py-2 text-center text-lg" placeholder="⚡" />
              <input required value={form.homeTeam} onChange={(e) => setForm((f) => ({ ...f, homeTeam: e.target.value }))} className="rounded-xl bg-[#131d33] border border-slate-700 px-3 py-2 text-sm font-bold" placeholder="Home Team Name" />
              <input type="number" min="0" value={form.homeScore} onChange={(e) => setForm((f) => ({ ...f, homeScore: e.target.value }))} className="rounded-xl bg-[#131d33] border border-slate-700 py-2 text-center font-black text-lg text-emerald-400" />
            </div>

            <div className="grid grid-cols-[56px_1fr_72px] gap-2 items-center">
              <input value={form.awayLogo} onChange={(e) => setForm((f) => ({ ...f, awayLogo: e.target.value }))} className="rounded-xl bg-[#131d33] border border-slate-700 py-2 text-center text-lg" placeholder="🦁" />
              <input required value={form.awayTeam} onChange={(e) => setForm((f) => ({ ...f, awayTeam: e.target.value }))} className="rounded-xl bg-[#131d33] border border-slate-700 px-3 py-2 text-sm font-bold" placeholder="Away Team Name" />
              <input type="number" min="0" value={form.awayScore} onChange={(e) => setForm((f) => ({ ...f, awayScore: e.target.value }))} className="rounded-xl bg-[#131d33] border border-slate-700 py-2 text-center font-black text-lg text-emerald-400" />
            </div>

            {clubTeams.length > 0 && (
              <div className="grid grid-cols-2 gap-2">
                <select
                  defaultValue=""
                  onChange={(e) => {
                    const ct = clubTeams.find((x) => String(x.id) === e.target.value);
                    if (ct) setForm((f) => ({ ...f, homeTeam: ct.name, homeLogo: ct.logo || f.homeLogo }));
                  }}
                  className="rounded-xl bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-slate-300"
                >
                  <option value="">Pick Home Team from club…</option>
                  {clubTeams.map((ct) => <option key={ct.id} value={ct.id}>{ct.name}</option>)}
                </select>
                <select
                  defaultValue=""
                  onChange={(e) => {
                    const ct = clubTeams.find((x) => String(x.id) === e.target.value);
                    if (ct) setForm((f) => ({ ...f, awayTeam: ct.name, awayLogo: ct.logo || f.awayLogo }));
                  }}
                  className="rounded-xl bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-slate-300"
                >
                  <option value="">Pick Away Team from club…</option>
                  {clubTeams.map((ct) => <option key={ct.id} value={ct.id}>{ct.name}</option>)}
                </select>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <select value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))} className="rounded-xl bg-[#131d33] border border-slate-700 px-2.5 py-2 text-xs font-bold">
                <option value="FT">Full Time (FT)</option>
                <option value="LIVE">LIVE</option>
                <option value="UPCOMING">UPCOMING</option>
              </select>
              <select value={form.format} onChange={(e) => setForm((f) => ({ ...f, format: e.target.value }))} className="rounded-xl bg-[#131d33] border border-slate-700 px-2.5 py-2 text-xs font-bold">
                <option value="5v5">5v5</option>
                <option value="7v7">7v7</option>
                <option value="9v9">9v9</option>
                <option value="11v11">11v11</option>
              </select>
              <input type="date" value={form.matchDate} onChange={(e) => setForm((f) => ({ ...f, matchDate: e.target.value }))} className="rounded-xl bg-[#131d33] border border-slate-700 px-2 py-2 text-xs" />
              <input value={form.matchTime} onChange={(e) => setForm((f) => ({ ...f, matchTime: e.target.value }))} placeholder="19:00" className="rounded-xl bg-[#131d33] border border-slate-700 px-2.5 py-2 text-xs" />
            </div>

            <div className="grid sm:grid-cols-2 gap-2">
              <input value={form.pitchName} onChange={(e) => setForm((f) => ({ ...f, pitchName: e.target.value }))} placeholder="Stadium / Pitch name" className="rounded-xl bg-[#131d33] border border-slate-700 px-3 py-2 text-xs" />
              <input value={form.mvp} onChange={(e) => setForm((f) => ({ ...f, mvp: e.target.value }))} placeholder="Man of the Match (MVP)" className="rounded-xl bg-[#131d33] border border-slate-700 px-3 py-2 text-xs" />
            </div>

            <input
              value={form.scorers}
              onChange={(e) => setForm((f) => ({ ...f, scorers: e.target.value }))}
              placeholder="Goal scorers (e.g. Dara 14', Sokha 38' • Visal 52')"
              className="w-full rounded-xl bg-[#131d33] border border-slate-700 px-3 py-2 text-xs"
            />

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModal(null)} className="px-4 py-2 rounded-xl bg-slate-800 text-xs font-bold">Cancel</button>
              <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-black">
                {saving ? 'Saving…' : 'Save Match Result'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
