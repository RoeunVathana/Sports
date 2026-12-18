import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, X, Users, MapPin, UserPlus, LogOut, Pencil, Shield, Flame, MessageCircle } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { api } from '../lib/api.js';
import { ImagePicker, MediaThumb } from '../components/ImagePicker.jsx';
import { PlayerCard3D, PlayerRatingControls } from '../components/PlayerCard3D.jsx';
import { PaginatedSection } from '../components/Pagination.jsx';
import { CommunityFeed, CommunityLiveChat } from '../components/CommunitySocialHub.jsx';

const POSITIONS = ['LW', 'RW', 'ST', 'Forward', 'CM', 'CAM', 'CDM', 'Midfielder', 'CB', 'LB', 'RB', 'Defender', 'GK'];

const ACCENTS = [
  { glow: 'from-emerald-500/40 via-teal-500/20 to-[#0a1120]', ring: 'border-emerald-400/70 shadow-[0_0_26px_rgba(16,185,129,0.35)]', badge: 'text-emerald-300 border-emerald-400/40' },
  { glow: 'from-sky-500/40 via-indigo-500/25 to-[#0a1120]', ring: 'border-sky-400/70 shadow-[0_0_26px_rgba(56,189,248,0.35)]', badge: 'text-sky-300 border-sky-400/40' },
  { glow: 'from-amber-400/35 via-orange-500/20 to-[#0a1120]', ring: 'border-amber-400/70 shadow-[0_0_26px_rgba(251,191,36,0.32)]', badge: 'text-amber-300 border-amber-400/40' },
  { glow: 'from-violet-500/40 via-fuchsia-500/20 to-[#0a1120]', ring: 'border-violet-400/70 shadow-[0_0_26px_rgba(139,92,246,0.35)]', badge: 'text-violet-300 border-violet-400/40' }
];

export function CommunityPage() {
  const { me, isStaff, addToast, confirmDialog, heroCoverUrl } = useApp();
  const navigate = useNavigate();
  const [players, setPlayers] = useState([]);
  const [teams, setTeams] = useState([]);
  const [myTeams, setMyTeams] = useState([]);
  const [selectedTeamId, setSelectedTeamId] = useState('all');
  const [activeTab, setActiveTab] = useState('feed'); // 'feed' | 'chat' | 'squads'
  const [modal, setModal] = useState(null); // null | { type: 'team' | 'player', item }
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const [p, t] = await Promise.all([
      api('/api/players').catch(() => ({ players: [] })),
      api('/api/teams').catch(() => ({ teams: [], myTeams: [] }))
    ]);
    setPlayers(p.players || []);
    setTeams(t.teams || []);
    setMyTeams(t.myTeams || []);
  };

  useEffect(() => { load(); }, [me?.id]);

  const myRoleFor = (teamId) => myTeams.find((m) => Number(m.id) === Number(teamId))?.role || null;
  const canManageTeam = (teamId) => {
    if (!me) return false;
    if (isStaff) return true;
    return ['leader', 'coach'].includes(myRoleFor(teamId));
  };
  const manageableTeams = teams.filter((t) => canManageTeam(t.id));

  const openCreateTeam = (team = null) => {
    if (!me) {
      addToast('Please sign in to create a football team.', 'info');
      navigate('/login');
      return;
    }
    setForm({
      name: team?.name || '',
      city: team?.city || 'Phnom Penh',
      description: team?.description || '',
      logo: team?.logo || '🛡️'
    });
    setModal({ type: 'team', item: team });
  };

  const openCreatePlayer = (player = null, presetTeam = null) => {
    if (!me) {
      addToast('Please sign in to create a 3D player card.', 'info');
      navigate('/login');
      return;
    }
    if (!isStaff && manageableTeams.length === 0) {
      addToast('Create your own team first so you can add 3D players to your squad!', 'info');
      openCreateTeam(null);
      return;
    }
    const targetTeam = presetTeam
      || (player?.teamId ? teams.find((t) => Number(t.id) === Number(player.teamId)) : null)
      || (selectedTeamId !== 'all' && canManageTeam(selectedTeamId) ? teams.find((t) => String(t.id) === selectedTeamId) : null)
      || manageableTeams[0]
      || null;

    setForm({
      name: player?.name || '',
      position: player?.position || 'LW',
      number: player?.number ?? '10',
      teamId: targetTeam ? String(targetTeam.id) : '',
      club: targetTeam?.name || player?.club || 'Sunny FC',
      teamLogo: targetTeam?.logo || player?.teamLogo || '🛡️',
      nationality: player?.nationality || 'Cambodia',
      bio: player?.bio || '',
      photo: player?.photo || '⚽',
      rating: player?.rating ?? 85,
      badge: player?.badge || '',
      mvpCount: player?.mvpCount ?? 0,
      goals: player?.goals ?? 0,
      assists: player?.assists ?? 0,
      matchesPlayed: player?.matchesPlayed ?? 0
    });
    setModal({ type: 'player', item: player });
  };

  const saveModal = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (modal.type === 'team') {
        if (modal.item) {
          await api(`/api/teams/${modal.item.id}`, { method: 'PATCH', body: form });
          addToast(`Updated team "${form.name}"!`, 'success');
        } else {
          const res = await api('/api/teams', { method: 'POST', body: form });
          addToast(`Team "${res.team.name}" created! Now you can add 3D players to your squad.`, 'success');
          setSelectedTeamId(String(res.team.id));
        }
      } else if (modal.type === 'player') {
        const body = {
          name: form.name,
          position: form.position,
          number: form.number === '' ? null : Number(form.number),
          teamId: form.teamId ? Number(form.teamId) : null,
          club: form.club,
          nationality: form.nationality,
          bio: form.bio,
          photo: form.photo,
          rating: Number(form.rating ?? 80),
          badge: form.badge || '',
          mvpCount: Number(form.mvpCount ?? 0),
          goals: Number(form.goals ?? 0),
          assists: Number(form.assists ?? 0),
          matchesPlayed: Number(form.matchesPlayed ?? 0)
        };
        if (modal.item) {
          await api(`/api/players/${modal.item.id}`, { method: 'PATCH', body });
          addToast(`Updated player "${form.name}"!`, 'success');
        } else {
          await api('/api/players', { method: 'POST', body });
          addToast(`Created 3D player card for "${form.name}"!`, 'success');
        }
      }
      setModal(null);
      await load();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleJoinLeave = async (team) => {
    if (!me) {
      addToast('Sign in to join a team.', 'info');
      navigate('/login');
      return;
    }
    const role = myRoleFor(team.id);
    try {
      if (role) {
        await api(`/api/teams/${team.id}/leave`, { method: 'POST' });
        addToast(`Left ${team.name}.`, 'info');
      } else {
        await api(`/api/teams/${team.id}/join`, { method: 'POST' });
        addToast(`Joined ${team.name}!`, 'success');
      }
      await load();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleDeletePlayer = async (player) => {
    const ok = await confirmDialog({
      title: 'Delete 3D Player Card',
      subtitle: player.teamName || player.club,
      message: `Remove "${player.name}" from the squad?`,
      confirmText: 'Delete Player'
    });
    if (!ok) return;
    try {
      await api(`/api/players/${player.id}`, { method: 'DELETE' });
      addToast(`Removed ${player.name}.`, 'success');
      await load();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const visiblePlayers = selectedTeamId === 'all'
    ? players
    : players.filter((p) => String(p.teamId || '') === selectedTeamId);

  const activeTeam = teams.find((t) => String(t.id) === selectedTeamId);

  return (
    <div className="space-y-10">
      {/* Header + Create Team & Create Player CTAs */}
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            <Shield className="w-3.5 h-3.5" /> Stadium 9v9 · Official Squads & Pro Cards
          </span>
          <h1 className="text-3xl sm:text-4xl font-black mt-2">Club Community & Team Hub</h1>
          <p className="text-slate-400 text-base">
            Create your football club, recruit members, and build 3D holographic player cards for your squad.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => openCreateTeam(null)}
            className="px-5 py-2.5 rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 hover:brightness-110 text-slate-950 font-black text-sm flex items-center gap-1.5 shadow-glow transition"
          >
            <Plus className="w-4 h-4" /> Create Team
          </button>
          <button
            type="button"
            onClick={() => openCreatePlayer(null)}
            className="px-5 py-2.5 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-sm flex items-center gap-1.5 shadow-lg transition"
          >
            <UserPlus className="w-4 h-4" /> Create 3D Player
          </button>
        </div>
      </div>

      {/* Community Mode Tabs: Match Finder Feed · Live Club Chat · Teams & 3D Players */}
      <div className="flex items-center gap-2 flex-wrap p-1.5 rounded-2xl bg-[#0b1325] border border-slate-800 w-fit">
        {[
          ['feed', 'Match Finder Feed', Flame],
          ['chat', 'Live Match Chat', MessageCircle],
          ['squads', `Teams (${teams.length}) & 3D Players (${players.length})`, Shield]
        ].map(([id, lbl, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 transition ${
              activeTab === id
                ? 'bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 shadow-glow'
                : 'text-slate-300 hover:text-white hover:bg-white/5'
            }`}
          >
            <Icon className="w-4 h-4" /> {lbl}
          </button>
        ))}
      </div>

      {activeTab === 'feed' && <CommunityFeed teams={teams} />}
      {activeTab === 'chat' && <CommunityLiveChat />}

      {/* Pro Football Club Cards Grid */}
      {activeTab === 'squads' && (<>
      <section className="space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="text-xl font-black">Registered Teams <span className="text-emerald-400">({teams.length})</span></h2>
          {selectedTeamId !== 'all' && (
            <button
              type="button"
              onClick={() => setSelectedTeamId('all')}
              className="px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-emerald-500 hover:text-slate-950 text-xs font-extrabold transition"
            >
              Show All Players ({players.length})
            </button>
          )}
        </div>

        <PaginatedSection items={teams} initialPageSize={8}>
          {(pageTeams) => (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
              {pageTeams.map((team, idx) => {
            const active = selectedTeamId === String(team.id);
            const squadCount = players.filter((p) => Number(p.teamId) === Number(team.id)).length;
            const role = myRoleFor(team.id);
            const canEdit = canManageTeam(team.id);
            const ac = ACCENTS[idx % ACCENTS.length];

            return (
              <div
                key={team.id}
                className={`group relative rounded-3xl bg-[#0a1120] border overflow-hidden transition-all duration-300 shadow-[0_18px_45px_rgba(0,0,0,0.45)] hover:-translate-y-1 flex flex-col justify-between ${
                  active ? 'border-emerald-400 ring-2 ring-emerald-400/30' : 'border-white/10 hover:border-emerald-400/55'
                }`}
              >
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedTeamId(active ? 'all' : String(team.id))}
                  onKeyDown={(e) => e.key === 'Enter' && setSelectedTeamId(active ? 'all' : String(team.id))}
                  className="cursor-pointer"
                >
                  <div className="relative h-28 overflow-hidden">
                    {heroCoverUrl && (
                      <img
                        src={heroCoverUrl}
                        alt=""
                        className="absolute inset-0 w-full h-full object-cover opacity-35 group-hover:scale-105 transition duration-500 pointer-events-none"
                      />
                    )}
                    <div className={`absolute inset-0 bg-gradient-to-b ${ac.glow}`} />
                    <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#0a1120] to-transparent" />
                    <div className="relative z-10 px-4 pt-3.5 flex items-center justify-between">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black bg-black/55 backdrop-blur-md border ${ac.badge}`}>
                        <MapPin className="w-3 h-3" /> {team.city || 'Phnom Penh'}
                      </span>
                      {role && (
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-emerald-500/25 text-emerald-300 border border-emerald-400/40 backdrop-blur-md">
                          {role === 'leader' ? '👑 Captain' : role}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="relative z-20 px-5 -mt-11 flex flex-col items-center text-center">
                    <div className={`w-20 h-20 rounded-3xl bg-[#0d172a] border-2 ${ac.ring} grid place-items-center overflow-hidden text-4xl group-hover:scale-105 transition duration-300`}>
                      <MediaThumb value={team.logo} fallback="🛡️" className="w-full h-full object-cover" />
                    </div>

                    <h3 className="mt-3 font-black text-lg text-white tracking-tight truncate max-w-full">{team.name}</h3>
                    {team.leaderName && (
                      <span className="mt-1 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400/12 border border-amber-400/25 text-[11px] font-bold text-amber-300">
                        👑 {team.leaderName}
                      </span>
                    )}
                    <p className="mt-2 text-xs text-slate-400 line-clamp-2 min-h-[2rem]">
                      {team.description || 'Official Sunny Sport Club 9v9 football squad.'}
                    </p>

                    <div className="mt-3.5 w-full grid grid-cols-2 divide-x divide-white/10 rounded-2xl bg-white/[0.03] border border-white/10 py-2">
                      <div>
                        <div className="text-lg font-black text-emerald-400 tabular leading-none">{squadCount}</div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mt-1">3D Players</div>
                      </div>
                      <div>
                        <div className="text-lg font-black text-sky-300 tabular leading-none">{team.memberCount ?? 0}</div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mt-1">Members</div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card Actions */}
                <div className="p-4 pt-3.5 space-y-2">
                  {canEdit ? (
                    <div className="grid grid-cols-[1fr_auto] gap-2">
                      <button
                        type="button"
                        onClick={() => openCreatePlayer(null, team)}
                        className="py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:brightness-110 text-slate-950 text-xs font-black flex items-center justify-center gap-1 transition"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add 3D Player
                      </button>
                      <button
                        type="button"
                        onClick={() => openCreateTeam(team)}
                        className="px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-indigo-600 border border-white/10 text-slate-200 hover:text-white text-xs font-bold transition"
                        title="Edit team"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleJoinLeave(team)}
                      className={`w-full py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition ${
                        role
                          ? 'bg-slate-800 hover:bg-red-600/30 text-slate-300 hover:text-red-200 border border-slate-700'
                          : 'bg-emerald-500/15 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 border border-emerald-500/35'
                      }`}
                    >
                      {role ? <><LogOut className="w-3.5 h-3.5" /> Leave Team</> : <><Users className="w-3.5 h-3.5" /> Join Squad</>}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
            </div>
          )}
        </PaginatedSection>
      </section>

      {/* 3D Holographic Player Cards Showcase */}
      <section className="space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h2 className="text-xl sm:text-2xl font-black">
              {activeTeam ? `${activeTeam.name} · 3D Squad Cards` : 'Featured 3D Player Cards'}{' '}
              <span className="text-emerald-400">({visiblePlayers.length})</span>
            </h2>
            <p className="text-xs text-slate-400">Move cursor or touch any card for 3D holographic tilt</p>
          </div>
          {activeTeam && canManageTeam(activeTeam.id) && (
            <button
              type="button"
              onClick={() => openCreatePlayer(null, activeTeam)}
              className="px-4 py-2 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black flex items-center gap-1.5 shadow transition"
            >
              <Plus className="w-3.5 h-3.5" /> Add Player to {activeTeam.name}
            </button>
          )}
        </div>

        {!visiblePlayers.length ? (
          <div className="p-10 rounded-3xl bg-[#0d1629] border border-slate-800 text-center space-y-3">
            <div className="text-4xl">⚽</div>
            <p className="font-bold text-slate-200">
              {activeTeam ? `No 3D players assigned to ${activeTeam.name} yet.` : 'No players added yet.'}
            </p>
            {me && (!activeTeam || canManageTeam(activeTeam.id)) && (
              <button
                type="button"
                onClick={() => openCreatePlayer(null, activeTeam || null)}
                className="px-5 py-2 rounded-full bg-emerald-500 text-slate-950 text-xs font-black inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" /> Create First 3D Player
              </button>
            )}
          </div>
        ) : (
          <PaginatedSection items={visiblePlayers} initialPageSize={8} resetKey={selectedTeamId}>
            {(pagePlayers) => (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {pagePlayers.map((p) => {
                  const editable = canManageTeam(p.teamId);
                  return (
                    <PlayerCard3D
                      key={p.id}
                      player={p}
                      onEdit={editable ? () => openCreatePlayer(p) : undefined}
                      onDelete={editable ? () => handleDeletePlayer(p) : undefined}
                    />
                  );
                })}
              </div>
            )}
          </PaginatedSection>
        )}
      </section>
      </>)}

      {/* Create / Edit Team & 3D Player Modal */}
      {modal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm grid place-items-center p-4" onClick={() => setModal(null)}>
          <form
            onSubmit={saveModal}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl bg-[#0d172a] border border-emerald-500/40 p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-black">
                {modal.type === 'team'
                  ? (modal.item ? 'Edit Football Team' : '🛡️ Create Football Team')
                  : (modal.item ? 'Edit 3D Player Card' : '⚡ Create 3D Player Card')}
              </h2>
              <button type="button" onClick={() => setModal(null)} className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 grid place-items-center">
                <X className="w-4 h-4" />
              </button>
            </div>

            {modal.type === 'team' ? (
              <div className="space-y-3 text-sm">
                <input
                  required
                  minLength={2}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Team name (e.g. Angkor FC)"
                  className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2.5 font-bold"
                />
                <input
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  placeholder="City (e.g. Phnom Penh)"
                  className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2.5"
                />
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Team bio, play style, match days…"
                  className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2.5"
                />
                <ImagePicker label="Club Crest / Logo (Upload or Emoji)" value={form.logo} onChange={(v) => setForm({ ...form, logo: v })} fallback="🛡️" />
              </div>
            ) : (
              <div className="space-y-3.5 text-sm">
                <div className="grid sm:grid-cols-2 gap-3">
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Player name (e.g. Chan Vathanaka)"
                    className="rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2 font-bold"
                  />
                  <select
                    required={!isStaff}
                    value={form.teamId || ''}
                    onChange={(e) => {
                      const tid = e.target.value;
                      const found = teams.find((tm) => String(tm.id) === tid);
                      setForm({
                        ...form,
                        teamId: tid,
                        club: found ? found.name : form.club,
                        teamLogo: found ? found.logo : ''
                      });
                    }}
                    className="rounded-xl bg-slate-900 border border-emerald-500/40 px-3 py-2 font-bold text-emerald-300"
                  >
                    <option value="">Select Team…</option>
                    {manageableTeams.map((tm) => (
                      <option key={tm.id} value={tm.id}>{tm.name} ({tm.city || 'Club'})</option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <select value={form.position} onChange={(e) => setForm({ ...form, position: e.target.value })} className="rounded-xl bg-slate-900 border border-slate-700 px-2.5 py-2 font-bold">
                    {POSITIONS.map((pos) => <option key={pos} value={pos}>{pos}</option>)}
                  </select>
                  <input type="number" min="0" max="99" value={form.number} onChange={(e) => setForm({ ...form, number: e.target.value })} placeholder="Jersey #" className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 font-black" />
                  <input value={form.nationality} onChange={(e) => setForm({ ...form, nationality: e.target.value })} placeholder="Nationality" className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-2" />
                </div>

                <ImagePicker label="Player Portrait Photo" value={form.photo} onChange={(v) => setForm({ ...form, photo: v })} fallback="⚽" />

                <PlayerRatingControls form={form} setForm={setForm} />

                <div className="pt-1">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-300 text-center mb-2">
                    Live 3D Holographic Card Preview
                  </div>
                  <PlayerCard3D
                    compact
                    player={{
                      name: form.name || 'Player Name',
                      position: form.position || 'LW',
                      number: form.number || '10',
                      club: form.club || 'Sunny FC',
                      teamName: teams.find((tm) => String(tm.id) === String(form.teamId))?.name || form.club || 'Sunny FC',
                      teamLogo: teams.find((tm) => String(tm.id) === String(form.teamId))?.logo || form.teamLogo || '🛡️',
                      nationality: form.nationality || 'Cambodia',
                      photo: form.photo,
                      rating: form.rating,
                      badge: form.badge,
                      mvpCount: form.mvpCount,
                      goals: form.goals,
                      assists: form.assists,
                      matchesPlayed: form.matchesPlayed
                    }}
                  />
                </div>
              </div>
            )}

            <button disabled={saving} type="submit" className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black shadow-lg">
              {saving ? 'Saving…' : (modal.item ? 'Save Changes' : modal.type === 'team' ? 'Create Team' : 'Create 3D Player Card')}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
