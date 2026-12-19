import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Users, MapPin, LogOut, Shield, Flame, MessageCircle, Plus, UserPlus, Image as ImageIcon } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { api } from '../lib/api.js';
import { MediaThumb } from '../components/ImagePicker.jsx';
import { PlayerCard3D } from '../components/PlayerCard3D.jsx';
import { PaginatedSection } from '../components/Pagination.jsx';
import { CommunityFeed, CommunityLiveChat } from '../components/CommunitySocialHub.jsx';
import { CreateTeamModal, AddPlayerModal } from '../components/TeamPlayerManagerModal.jsx';

const ACCENTS = [
  { glow: 'from-emerald-500/40 via-teal-500/20 to-[#0a1120]', ring: 'border-emerald-400/70 shadow-[0_0_26px_rgba(16,185,129,0.35)]', badge: 'text-emerald-300 border-emerald-400/40' },
  { glow: 'from-sky-500/40 via-indigo-500/25 to-[#0a1120]', ring: 'border-sky-400/70 shadow-[0_0_26px_rgba(56,189,248,0.35)]', badge: 'text-sky-300 border-sky-400/40' },
  { glow: 'from-amber-400/35 via-orange-500/20 to-[#0a1120]', ring: 'border-amber-400/70 shadow-[0_0_26px_rgba(251,191,36,0.32)]', badge: 'text-amber-300 border-amber-400/40' },
  { glow: 'from-violet-500/40 via-fuchsia-500/20 to-[#0a1120]', ring: 'border-violet-400/70 shadow-[0_0_26px_rgba(139,92,246,0.35)]', badge: 'text-violet-300 border-violet-400/40' }
];

export function CommunityPage() {
  const { me, isStaff, addToast, heroCoverUrl, t } = useApp();
  const navigate = useNavigate();
  const [players, setPlayers] = useState([]);
  const [teams, setTeams] = useState([]);
  const [myTeams, setMyTeams] = useState([]);
  const [selectedTeamId, setSelectedTeamId] = useState('all');
  const [activeTab, setActiveTab] = useState('feed'); // 'feed' | 'chat' | 'squads'
  const [createTeamOpen, setCreateTeamOpen] = useState(false);
  const [editingTeam, setEditingTeam] = useState(null);
  const [addPlayerTeamId, setAddPlayerTeamId] = useState(null);

  const load = async () => {
    const [pRes, tRes] = await Promise.all([
      api('/api/players').catch(() => ({ players: [] })),
      api('/api/teams').catch(() => ({ teams: [], myTeams: [] }))
    ]);
    setPlayers(pRes.players || []);
    setTeams(tRes.teams || []);
    setMyTeams(tRes.myTeams || []);
  };

  useEffect(() => {
    load();
  }, [me]);

  const myRoleFor = (teamId) => myTeams.find((m) => Number(m.id) === Number(teamId))?.role || null;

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

  const visiblePlayers = selectedTeamId === 'all'
    ? players
    : players.filter((p) => String(p.teamId || '') === selectedTeamId);

  const activeTeam = teams.find((t) => String(t.id) === selectedTeamId);
  const manageableTeams = isStaff
    ? teams
    : teams.filter((tm) => ['leader', 'coach'].includes(myRoleFor(tm.id)));

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            <Shield className="w-3.5 h-3.5" /> Stadium 9v9 · Community &amp; Official Squads
          </span>
          <h1 className="text-3xl sm:text-4xl font-black mt-2">{t('Club Community & Match Finder')}</h1>
          <p className="text-slate-400 text-base">
            {t('Post match challenges, chat live to find opponents or players, and explore official club teams & 3D player cards.')}
          </p>
        </div>
      </div>

      {/* Community Mode Tabs: Match Finder Feed · Live Club Chat · Teams & 3D Players */}
      <div className="flex items-center gap-2 flex-wrap p-1.5 rounded-2xl bg-[#0b1325] border border-slate-800 w-full sm:w-fit">
        {[
          ['feed', t('Match Finder Feed'), Flame],
          ['chat', t('Live Match Chat'), MessageCircle],
          ['squads', `${t('Teams')} (${teams.length}) & ${t('Players')} (${players.length})`, Shield]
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

      {/* View-Only Teams & 3D Holographic Player Cards Showcase */}
      {activeTab === 'squads' && (
        <>
          <section className="space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h2 className="text-xl font-black">
                {t('Registered Teams')} <span className="text-emerald-400">({teams.length})</span>
              </h2>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    if (!me) { addToast(t('Sign in to create a team.'), 'info'); navigate('/login'); return; }
                    setCreateTeamOpen(true);
                  }}
                  className="px-3.5 py-1.5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 shadow-glow transition"
                >
                  <Plus className="w-3.5 h-3.5" /> {t('Create Team')}
                </button>
                {me && manageableTeams.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setAddPlayerTeamId(String(manageableTeams[0].id))}
                    className="px-3.5 py-1.5 rounded-full bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 transition"
                  >
                    <UserPlus className="w-3.5 h-3.5" /> {t('Add Player')}
                  </button>
                )}
                {selectedTeamId !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setSelectedTeamId('all')}
                    className="px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-emerald-500 hover:text-slate-950 text-xs font-extrabold transition"
                  >
                    {t('Show All Players')} ({players.length})
                  </button>
                )}
              </div>
            </div>

            <PaginatedSection items={teams} initialPageSize={8}>
              {(pageTeams) => (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                  {pageTeams.map((team, idx) => {
                    const active = selectedTeamId === String(team.id);
                    const squadCount = players.filter((p) => Number(p.teamId) === Number(team.id)).length;
                    const role = myRoleFor(team.id);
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

                        {/* Squad Actions */}
                        <div className="p-4 pt-3.5 flex gap-2 flex-wrap">
                          {(role === 'leader' || isStaff) && (
                            <button
                              type="button"
                              onClick={() => setEditingTeam(team)}
                              className="px-3 py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1 bg-amber-500/15 hover:bg-amber-400 text-amber-300 hover:text-slate-950 border border-amber-400/35 transition"
                              title={t('Edit Team & Image')}
                            >
                              <ImageIcon className="w-3.5 h-3.5" /> {t('Edit Image')}
                            </button>
                          )}
                          {(['leader', 'coach'].includes(role) || isStaff) && (
                            <button
                              type="button"
                              onClick={() => setAddPlayerTeamId(String(team.id))}
                              className="px-3 py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1 bg-sky-500/20 hover:bg-sky-500 text-sky-300 hover:text-slate-950 border border-sky-500/35 transition"
                            >
                              <UserPlus className="w-3.5 h-3.5" /> {t('Add Player')}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleJoinLeave(team)}
                            className={`flex-1 py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition ${
                              role
                                ? 'bg-slate-800 hover:bg-red-600/30 text-slate-300 hover:text-red-200 border border-slate-700'
                                : 'bg-emerald-500/15 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 border border-emerald-500/35'
                            }`}
                          >
                            {role ? <><LogOut className="w-3.5 h-3.5" /> {t('Leave Team')}</> : <><Users className="w-3.5 h-3.5" /> {t('Join Squad')}</>}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </PaginatedSection>
          </section>

          {/* View-Only 3D Holographic Player Cards Showcase */}
          <section className="space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h2 className="text-xl sm:text-2xl font-black">
                  {activeTeam ? `${activeTeam.name} · 3D Squad Cards` : t('Featured 3D Player Cards')}{' '}
                  <span className="text-emerald-400">({visiblePlayers.length})</span>
                </h2>
                <p className="text-xs text-slate-400">Move cursor or touch any card for 3D holographic tilt · View-only official roster</p>
              </div>
            </div>

            {!visiblePlayers.length ? (
              <div className="p-10 rounded-3xl bg-[#0d1629] border border-slate-800 text-center space-y-2">
                <div className="text-4xl">⚽</div>
                <p className="font-bold text-slate-200">
                  {activeTeam ? `No 3D players assigned to ${activeTeam.name} yet.` : 'No players added yet.'}
                </p>
              </div>
            ) : (
              <PaginatedSection items={visiblePlayers} initialPageSize={8} resetKey={selectedTeamId}>
                {(pagePlayers) => (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                    {pagePlayers.map((p) => (
                      <PlayerCard3D key={p.id} player={p} />
                    ))}
                  </div>
                )}
              </PaginatedSection>
            )}
          </section>
        </>
      )}

      <CreateTeamModal open={createTeamOpen || Boolean(editingTeam)} team={editingTeam} onClose={() => { setCreateTeamOpen(false); setEditingTeam(null); }} onSaved={load} />
      <AddPlayerModal open={Boolean(addPlayerTeamId)} defaultTeamId={addPlayerTeamId} teams={manageableTeams} onClose={() => setAddPlayerTeamId(null)} onSaved={load} />
    </div>
  );
}
