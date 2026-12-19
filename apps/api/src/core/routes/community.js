import { all, get, run, tx } from '../db.js';
import {
  ApiError, idParam, integer, oneOf, optionalText, requireRole, ROLE_RANK, route, text
} from '../lib.js';

const PLAYER_SQL = `SELECT p.*, t.name AS team_name, t.logo AS team_logo, t.city AS team_city
  FROM players p LEFT JOIN teams t ON t.id = p.team_id`;

const playerOut = (p) => ({
  id: p.id, name: p.name, club: p.team_name || p.club,
  teamId: p.team_id || null, teamName: p.team_name || null, teamLogo: p.team_logo || null, teamCity: p.team_city || null,
  position: p.position, nationality: p.nationality,
  number: p.number, photo: p.photo, bio: p.bio,
  rating: Number(p.rating ?? 80),
  badge: p.badge || '',
  mvpCount: Number(p.mvp_count ?? 0),
  goals: Number(p.goals ?? 0),
  assists: Number(p.assists ?? 0),
  matchesPlayed: Number(p.matches_played ?? 0),
  createdAt: p.created_at
});

async function listPlayers(ctx) {
  const q = String(ctx.query.get('q') || '').trim();
  const club = String(ctx.query.get('club') || '').trim();
  const teamIdRaw = String(ctx.query.get('teamId') || '').trim();
  const where = [];
  const args = [];
  if (q) { where.push('(p.name ILIKE ? OR p.club ILIKE ? OR t.name ILIKE ? OR p.position ILIKE ? OR p.nationality ILIKE ?)'); args.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`); }
  if (club) { where.push('(p.club = ? OR t.name = ?)'); args.push(club, club); }
  if (teamIdRaw && /^\d+$/.test(teamIdRaw)) { where.push('p.team_id = ?'); args.push(Number(teamIdRaw)); }
  const rows = await all(`${PLAYER_SQL} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY p.id DESC`, ...args);

  const clubs = [...new Set((await all("SELECT DISTINCT club FROM players WHERE club != '' ORDER BY club")).map((r) => r.club))];
  return { players: rows.map(playerOut), clubs };
}

async function getPlayer(ctx) {
  const p = await get(`${PLAYER_SQL} WHERE p.id = ?`, idParam(ctx.params.id));
  if (!p) throw new ApiError(404, 'Player not found.');
  return { player: playerOut(p) };
}

function safeMedia(value, label, fallback = '') {
  if (value === undefined) return fallback;
  const img = optionalText(value, label, { max: 850_000 });
  if (!img) return '';
  if (img.startsWith('data:')) {
    if (!/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(img)) {
      throw new ApiError(400, 'Upload a JPEG, PNG or WebP image.');
    }
    return img;
  }
  return img.slice(0, 500);
}

function playerValues(body, existing = null) {
  const base = existing ?? {
    name: '', club: '', team_id: null, position: '', nationality: '', number: null, photo: '', bio: '',
    rating: 80, badge: '', mvp_count: 0, goals: 0, assists: 0, matches_played: 0
  };
  const number = body.number === undefined
    ? base.number
    : (body.number === '' || body.number === null ? null : integer(body.number, 'Shirt number', { min: 0, max: 999 }));
  const teamId = body.teamId === undefined
    ? (base.team_id || null)
    : (body.teamId === '' || body.teamId === null ? null : integer(body.teamId, 'Team', { min: 1 }));
  const rating = body.rating === undefined || body.rating === '' || body.rating === null
    ? Number(base.rating ?? 80)
    : integer(body.rating, 'Overall rating', { min: 1, max: 99 });
  const badge = body.badge !== undefined ? optionalText(body.badge, 'Player badge', { max: 28 }) : (base.badge || '');
  const mvpCount = body.mvpCount === undefined || body.mvpCount === '' || body.mvpCount === null
    ? Number(base.mvp_count ?? 0)
    : integer(body.mvpCount, 'MVP count', { min: 0, max: 999 });
  const goals = body.goals === undefined || body.goals === '' || body.goals === null
    ? Number(base.goals ?? 0)
    : integer(body.goals, 'Goals', { min: 0, max: 9999 });
  const assists = body.assists === undefined || body.assists === '' || body.assists === null
    ? Number(base.assists ?? 0)
    : integer(body.assists, 'Assists', { min: 0, max: 9999 });
  const matchesPlayed = body.matchesPlayed === undefined || body.matchesPlayed === '' || body.matchesPlayed === null
    ? Number(base.matches_played ?? 0)
    : integer(body.matchesPlayed, 'Matches played', { min: 0, max: 9999 });
  return {
    name: body.name !== undefined ? text(body.name, 'Player name', { max: 100 }) : base.name,
    club: body.club !== undefined ? optionalText(body.club, 'Club', { max: 100 }) : base.club,
    teamId,
    position: body.position !== undefined ? optionalText(body.position, 'Position', { max: 40 }) : base.position,
    nationality: body.nationality !== undefined ? optionalText(body.nationality, 'Nationality', { max: 60 }) : base.nationality,
    number,
    photo: safeMedia(body.photo, 'Photo', base.photo),
    bio: body.bio !== undefined ? optionalText(body.bio, 'Bio', { max: 1000 }) : base.bio,
    rating,
    badge,
    mvpCount,
    goals,
    assists,
    matchesPlayed
  };
}

async function resolveTeamClub(teamId, fallbackClub) {
  if (!teamId) return { teamId: null, club: fallbackClub };
  const team = await get('SELECT id, name FROM teams WHERE id = ?', teamId);
  if (!team) throw new ApiError(404, 'Selected team not found.');
  return { teamId: team.id, club: team.name };
}

async function assertCanManageTeamPlayer(ctx, teamId) {
  if (ROLE_RANK[ctx.user.role] >= ROLE_RANK.staff) return;
  if (!teamId) throw new ApiError(403, 'Select one of your teams to add a player.');
  const member = await get('SELECT role FROM team_members WHERE team_id = ? AND user_id = ?', teamId, ctx.user.id);
  if (!['leader', 'coach'].includes(member?.role)) {
    throw new ApiError(403, 'Only the team captain, coach, or club staff can manage players on this team.');
  }
}

async function createPlayer(ctx) {
  const v = playerValues(ctx.body);
  await assertCanManageTeamPlayer(ctx, v.teamId);
  const rel = await resolveTeamClub(v.teamId, v.club);
  const created = await get(`INSERT INTO players (name,club,team_id,position,nationality,number,photo,bio,rating,badge,mvp_count,goals,assists,matches_played,created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING id`,
    v.name, rel.club, rel.teamId, v.position, v.nationality, v.number, v.photo, v.bio,
    v.rating, v.badge, v.mvpCount, v.goals, v.assists, v.matchesPlayed, new Date().toISOString());
  const player = await get(`${PLAYER_SQL} WHERE p.id = ?`, created.id);
  ctx.status = 201;
  return { player: playerOut(player) };
}

async function updatePlayer(ctx) {
  const p = await get('SELECT * FROM players WHERE id = ?', idParam(ctx.params.id));
  if (!p) throw new ApiError(404, 'Player not found.');
  const v = playerValues(ctx.body, p);
  await assertCanManageTeamPlayer(ctx, p.team_id || v.teamId);
  if (v.teamId && v.teamId !== p.team_id) await assertCanManageTeamPlayer(ctx, v.teamId);
  const rel = await resolveTeamClub(v.teamId, v.club);
  await run(`UPDATE players SET name=?, club=?, team_id=?, position=?, nationality=?, number=?, photo=?, bio=?, rating=?, badge=?, mvp_count=?, goals=?, assists=?, matches_played=? WHERE id=?`,
    v.name, rel.club, rel.teamId, v.position, v.nationality, v.number, v.photo, v.bio,
    v.rating, v.badge, v.mvpCount, v.goals, v.assists, v.matchesPlayed, p.id);
  const player = await get(`${PLAYER_SQL} WHERE p.id = ?`, p.id);
  return { player: playerOut(player) };
}

async function deletePlayer(ctx) {
  const p = await get('SELECT * FROM players WHERE id = ?', idParam(ctx.params.id));
  if (!p) throw new ApiError(404, 'Player not found.');
  await assertCanManageTeamPlayer(ctx, p.team_id);
  await run('DELETE FROM players WHERE id = ?', p.id);
  return { ok: true };
}

/* ------------------------------- Teams ------------------------------- */

const TEAM_SQL = `SELECT t.*,
  (SELECT COUNT(*) FROM team_members m WHERE m.team_id = t.id) AS member_count,
  (SELECT COUNT(*) FROM team_roster_members r WHERE r.team_id = t.id) AS roster_count,
  (SELECT COUNT(*) FROM players p WHERE p.team_id = t.id) AS player_count,
  (SELECT u.display_name FROM team_members m JOIN users u ON u.id = m.user_id WHERE m.team_id = t.id AND m.role = 'leader' LIMIT 1) AS leader_name,
  (SELECT u.display_name FROM team_members m JOIN users u ON u.id = m.user_id WHERE m.team_id = t.id AND m.role = 'coach' LIMIT 1) AS coach_name
  FROM teams t`;

const teamOut = (t) => ({
  id: t.id, name: t.name, description: t.description, city: t.city, logo: t.logo,
  createdBy: t.created_by, createdAt: t.created_at, memberCount: t.member_count ?? 0,
  rosterCount: t.roster_count ?? 0, playerCount: t.player_count ?? 0,
  leaderName: t.leader_name || null, coachName: t.coach_name || null
});

const ROSTER_ROLES = [
  'Head Coach', 'Assistant Coach', 'Coach', 'Captain', 'Player', 'Goalkeeper',
  'Defender', 'Midfielder', 'Forward', 'Medical Staff', 'Manager', 'Team Manager'
];

const rosterOut = (member, includeContact = true) => ({
  id: member.id, teamId: member.team_id, name: member.name, role: member.role,
  number: member.number, photo: member.photo, createdAt: member.created_at,
  ...(includeContact ? { contact: member.contact } : {})
});

async function requireRosterManager(ctx, teamId) {
  if (!await get('SELECT id FROM teams WHERE id = ?', teamId)) throw new ApiError(404, 'Team not found.');
  if (ROLE_RANK[ctx.user.role] >= ROLE_RANK.staff) return;
  const member = await get('SELECT role FROM team_members WHERE team_id = ? AND user_id = ?', teamId, ctx.user.id);
  if (!['leader', 'coach'].includes(member?.role)) throw new ApiError(403, 'Only the team leader, coach or club staff can manage the roster.');
}

function rosterValues(body, existing = null) {
  const number = body.number === undefined
    ? existing?.number ?? null
    : body.number === '' || body.number === null
      ? null
      : integer(body.number, 'Jersey number', { min: 0, max: 99 });
  return {
    name: text(body.name ?? existing?.name, 'Name', { max: 100 }),
    role: body.role !== undefined ? oneOf(body.role, 'Team role', ROSTER_ROLES) : existing?.role || 'Player',
    number,
    contact: body.contact !== undefined ? optionalText(body.contact, 'Contact', { max: 100 }) : existing?.contact || '',
    photo: body.photo !== undefined ? optionalText(body.photo, 'Photo', { max: 500 }) : existing?.photo || ''
  };
}

async function teamDetail(teamId, userId) {
  const t = await get(`${TEAM_SQL} WHERE t.id = ?`, teamId);
  if (!t) throw new ApiError(404, 'Team not found.');
  const members = (await all(`SELECT m.role, m.joined_at, u.id, u.username, u.display_name, u.avatar
    FROM team_members m JOIN users u ON u.id = m.user_id WHERE m.team_id = ?
    ORDER BY u.id DESC`, teamId))
    .map((m) => ({
      userId: m.id, username: m.username, displayName: m.display_name, avatar: m.avatar,
      role: m.role, joinedAt: m.joined_at
    }));
  const roster = (await all('SELECT * FROM team_roster_members WHERE team_id = ? ORDER BY id DESC', teamId))
    .map((member) => rosterOut(member, false));
  const players = (await all(`${PLAYER_SQL} WHERE p.team_id = ? ORDER BY p.id DESC`, teamId)).map(playerOut);
  const mine = userId ? members.find((m) => m.userId === userId) : null;
  return { team: teamOut(t), members, roster, players, myRole: mine?.role || null };
}

async function getTeamRoster(ctx) {
  const teamId = idParam(ctx.params.id);
  await requireRosterManager(ctx, teamId);
  const roster = (await all('SELECT * FROM team_roster_members WHERE team_id = ? ORDER BY id DESC', teamId))
    .map((member) => rosterOut(member));
  return { roster };
}

async function addRosterMember(ctx) {
  const teamId = idParam(ctx.params.id);
  await requireRosterManager(ctx, teamId);
  const values = rosterValues(ctx.body);
  const member = await get(`INSERT INTO team_roster_members (team_id,name,role,number,contact,photo,created_at)
    VALUES (?,?,?,?,?,?,?) RETURNING *`, teamId, values.name, values.role, values.number, values.contact, values.photo, new Date().toISOString());
  ctx.status = 201;
  return { member: rosterOut(member) };
}

async function updateRosterMember(ctx) {
  const teamId = idParam(ctx.params.id);
  const memberId = idParam(ctx.params.memberId);
  await requireRosterManager(ctx, teamId);
  const existing = await get('SELECT * FROM team_roster_members WHERE id = ? AND team_id = ?', memberId, teamId);
  if (!existing) throw new ApiError(404, 'Roster member not found.');
  const values = rosterValues(ctx.body, existing);
  const member = await get(`UPDATE team_roster_members SET name=?,role=?,number=?,contact=?,photo=?
    WHERE id=? AND team_id=? RETURNING *`, values.name, values.role, values.number, values.contact, values.photo, memberId, teamId);
  return { member: rosterOut(member) };
}

async function deleteRosterMember(ctx) {
  const teamId = idParam(ctx.params.id);
  const memberId = idParam(ctx.params.memberId);
  await requireRosterManager(ctx, teamId);
  const result = await run('DELETE FROM team_roster_members WHERE id = ? AND team_id = ?', memberId, teamId);
  if (!result.rowCount) throw new ApiError(404, 'Roster member not found.');
  return { ok: true };
}

async function listTeams(ctx) {
  const q = String(ctx.query.get('q') || '').trim();
  const rows = q
    ? await all(`${TEAM_SQL} WHERE t.name ILIKE ? OR t.city ILIKE ? OR t.description ILIKE ? ORDER BY t.id DESC`, `%${q}%`, `%${q}%`, `%${q}%`)
    : await all(`${TEAM_SQL} ORDER BY t.id DESC`);
  const mine = ctx.user ? await all(`SELECT t.id, t.name, t.logo, m.role FROM team_members m
    JOIN teams t ON t.id = m.team_id WHERE m.user_id = ? ORDER BY t.id DESC`, ctx.user.id) : [];
  return { teams: rows.map(teamOut), myTeams: mine };
}

async function getTeam(ctx) {
  return teamDetail(idParam(ctx.params.id), ctx.user?.id);
}

async function createTeam(ctx) {
  const name = text(ctx.body.name, 'Team name', { min: 2, max: 60 });
  const description = optionalText(ctx.body.description, 'Description', { max: 500 });
  const city = optionalText(ctx.body.city, 'City', { max: 80 }) || 'Phnom Penh';
  const logo = safeMedia(ctx.body.logo, 'Logo', '⚽') || '⚽';
  if (await get('SELECT 1 FROM teams WHERE LOWER(name) = LOWER(?)', name)) throw new ApiError(409, 'A team with that name already exists.');
  const now = new Date().toISOString();
  const team = await get('INSERT INTO teams (name,description,city,logo,created_by,created_at) VALUES (?,?,?,?,?,?) RETURNING id',
    name, description, city, logo, ctx.user.id, now);
  await run('INSERT INTO team_members (team_id,user_id,role,joined_at) VALUES (?,?,?,?)', team.id, ctx.user.id, 'leader', now);
  ctx.status = 201;
  return teamDetail(team.id, ctx.user.id);
}

async function joinTeam(ctx) {
  const teamId = idParam(ctx.params.id);
  const team = await get('SELECT * FROM teams WHERE id = ?', teamId);
  if (!team) throw new ApiError(404, 'Team not found.');
  const existing = await get('SELECT role FROM team_members WHERE team_id = ? AND user_id = ?', teamId, ctx.user.id);
  if (existing) throw new ApiError(409, 'You are already in this team.');
  const count = (await get('SELECT COUNT(*) AS n FROM team_members WHERE team_id = ?', teamId)).n;
  if (count >= 40) throw new ApiError(400, 'This team is full (40 members).');
  await run('INSERT INTO team_members (team_id,user_id,role,joined_at) VALUES (?,?,?,?)', teamId, ctx.user.id, 'member', new Date().toISOString());
  return teamDetail(teamId, ctx.user.id);
}

async function leaveTeam(ctx) {
  const teamId = idParam(ctx.params.id);
  const mine = await get('SELECT * FROM team_members WHERE team_id = ? AND user_id = ?', teamId, ctx.user.id);
  if (!mine) throw new ApiError(404, 'You are not in this team.');
  const count = (await get('SELECT COUNT(*) AS n FROM team_members WHERE team_id = ?', teamId)).n;
  if (mine.role === 'leader' && count > 1) {
    throw new ApiError(400, 'Transfer the leader role to another member before leaving.');
  }
  await run('DELETE FROM team_members WHERE team_id = ? AND user_id = ?', teamId, ctx.user.id);
  if (count === 1) await run('DELETE FROM teams WHERE id = ?', teamId);
  return { left: true };
}

async function updateTeam(ctx) {
  const teamId = idParam(ctx.params.id);
  const mine = await get('SELECT * FROM team_members WHERE team_id = ? AND user_id = ?', teamId, ctx.user.id);
  if (mine?.role !== 'leader' && ROLE_RANK[ctx.user.role] < ROLE_RANK.staff) throw new ApiError(403, 'Only the team leader or club staff can edit this team.');
  const t = await get('SELECT * FROM teams WHERE id = ?', teamId);
  if (!t) throw new ApiError(404, 'Team not found.');
  const name = ctx.body.name !== undefined ? text(ctx.body.name, 'Team name', { min: 3, max: 60 }) : t.name;
  if (name !== t.name && await get('SELECT 1 FROM teams WHERE name = ?', name)) throw new ApiError(409, 'A team with that name already exists.');
  const description = ctx.body.description !== undefined ? optionalText(ctx.body.description, 'Description', { max: 500 }) : t.description;
  const city = ctx.body.city !== undefined ? optionalText(ctx.body.city, 'City', { max: 80 }) : t.city;
  const logo = safeMedia(ctx.body.logo, 'Logo', t.logo);
  await run('UPDATE teams SET name=?, description=?, city=?, logo=? WHERE id=?', name, description, city, logo, teamId);
  return teamDetail(teamId, ctx.user.id);
}

async function deleteTeam(ctx) {
  const teamId = idParam(ctx.params.id);
  const team = await get('SELECT * FROM teams WHERE id = ?', teamId);
  if (!team) throw new ApiError(404, 'Team not found.');
  const mine = await get('SELECT role FROM team_members WHERE team_id = ? AND user_id = ?', teamId, ctx.user.id);
  if (mine?.role !== 'leader' && ROLE_RANK[ctx.user.role] < ROLE_RANK.admin) throw new ApiError(403, 'Only the team leader or an admin can delete this team.');
  await run('DELETE FROM teams WHERE id = ?', teamId);
  return { ok: true };
}

async function setMemberRole(ctx) {
  const teamId = idParam(ctx.params.id);
  const targetId = idParam(ctx.params.userId);
  const mine = await get('SELECT * FROM team_members WHERE team_id = ? AND user_id = ?', teamId, ctx.user.id);
  if (mine?.role !== 'leader') throw new ApiError(403, 'Only the team leader can change member roles.');
  const target = await get('SELECT * FROM team_members WHERE team_id = ? AND user_id = ?', teamId, targetId);
  if (!target) throw new ApiError(404, 'That user is not in this team.');
  const role = oneOf(ctx.body.role, 'Role', ['member', 'coach', 'leader']);
  if (role === 'leader' && targetId !== ctx.user.id) {
    await tx(async (t) => {
      await t.run("UPDATE team_members SET role = 'member' WHERE team_id = ? AND role = 'leader'", teamId);
      await t.run('UPDATE team_members SET role = ? WHERE team_id = ? AND user_id = ?', role, teamId, targetId);
    });
  } else {
    await run('UPDATE team_members SET role = ? WHERE team_id = ? AND user_id = ?', role, teamId, targetId);
  }
  return teamDetail(teamId, ctx.user.id);
}

async function removeMember(ctx) {
  const teamId = idParam(ctx.params.id);
  const targetId = idParam(ctx.params.userId);
  const mine = await get('SELECT * FROM team_members WHERE team_id = ? AND user_id = ?', teamId, ctx.user.id);
  if (mine?.role !== 'leader') throw new ApiError(403, 'Only the team leader can remove members.');
  if (targetId === ctx.user.id) throw new ApiError(400, 'Use the leave option to leave this team.');
  const target = await get('SELECT * FROM team_members WHERE team_id = ? AND user_id = ?', teamId, targetId);
  if (!target) throw new ApiError(404, 'That user is not in this team.');
  await run('DELETE FROM team_members WHERE team_id = ? AND user_id = ?', teamId, targetId);
  return teamDetail(teamId, ctx.user.id);
}

/* --------------------------- Team requests --------------------------- */

const requestOut = (r) => ({
  id: r.id, userId: r.user_id, userName: r.user_name || null, name: r.name,
  description: r.description, city: r.city, logo: r.logo, status: r.status, note: r.note,
  reviewerName: r.reviewer_name || null, createdAt: r.created_at, reviewedAt: r.reviewed_at
});

const REQUEST_SQL = `SELECT r.*, u.display_name AS user_name, v.display_name AS reviewer_name
  FROM team_requests r JOIN users u ON u.id = r.user_id LEFT JOIN users v ON v.id = r.reviewed_by`;

async function createTeamRequest(ctx) {
  const name = text(ctx.body.name, 'Team name', { min: 3, max: 60 });
  const description = optionalText(ctx.body.description, 'Description', { max: 500 });
  const city = optionalText(ctx.body.city, 'City', { max: 80 });
  const logo = optionalText(ctx.body.logo, 'Logo', { max: 500 }) || '⚽';
  if (await get('SELECT 1 FROM teams WHERE name = ?', name)) throw new ApiError(409, 'A team with that name already exists.');
  if (await get("SELECT 1 FROM team_requests WHERE user_id = ? AND status = 'pending'", ctx.user.id)) {
    throw new ApiError(409, 'You already have a pending team request.');
  }
  const created = await get(`INSERT INTO team_requests (user_id,name,description,city,logo,created_at)
    VALUES (?,?,?,?,?,?) RETURNING id`, ctx.user.id, name, description, city, logo, new Date().toISOString());
  ctx.status = 201;
  return { request: requestOut(await get(`${REQUEST_SQL} WHERE r.id = ?`, created.id)) };
}

async function listTeamRequests(ctx) {
  const staff = ROLE_RANK[ctx.user.role] >= ROLE_RANK.staff;
  const showAll = staff && ctx.query.get('all') === '1';
  const rows = showAll
    ? await all(`${REQUEST_SQL} ORDER BY r.id DESC LIMIT 200`)
    : await all(`${REQUEST_SQL} WHERE r.user_id = ? ORDER BY r.id DESC`, ctx.user.id);
  return { requests: rows.map(requestOut) };
}

async function updateTeamRequest(ctx) {
  requireRole(ctx.user, 'staff');
  const request = await get('SELECT * FROM team_requests WHERE id = ?', idParam(ctx.params.id));
  if (!request) throw new ApiError(404, 'Team request not found.');
  if (request.status !== 'pending') throw new ApiError(400, 'This request has already been reviewed.');
  const status = oneOf(ctx.body.status, 'Status', ['approved', 'rejected']);
  const note = optionalText(ctx.body.note, 'Note', { max: 300 });
  let teamId = null;

  if (status === 'approved') {
    if (await get('SELECT 1 FROM teams WHERE name = ?', request.name)) throw new ApiError(409, 'A team with that name already exists.');
    teamId = await tx(async (t) => {
      const now = new Date().toISOString();
      const team = await t.get(`INSERT INTO teams (name,description,city,logo,created_by,created_at)
        VALUES (?,?,?,?,?,?) RETURNING id`, request.name, request.description, request.city, request.logo || '⚽', request.user_id, now);
      await t.run('INSERT INTO team_members (team_id,user_id,role,joined_at) VALUES (?,?,?,?)', team.id, request.user_id, 'leader', now);
      return team.id;
    });
  }

  await run('UPDATE team_requests SET status = ?, note = ?, reviewed_by = ?, reviewed_at = ? WHERE id = ?',
    status, note, ctx.user.id, new Date().toISOString(), request.id);
  return { request: requestOut(await get(`${REQUEST_SQL} WHERE r.id = ?`, request.id)), teamId };
}

async function cancelTeamRequest(ctx) {
  const request = await get('SELECT * FROM team_requests WHERE id = ? AND user_id = ?', idParam(ctx.params.id), ctx.user.id);
  if (!request) throw new ApiError(404, 'Team request not found.');
  if (request.status !== 'pending') throw new ApiError(400, 'Only pending requests can be cancelled.');
  await run('DELETE FROM team_requests WHERE id = ?', request.id);
  return { ok: true };
}

export const communityRoutes = [
  route('GET', '/api/players', listPlayers),
  route('GET', '/api/players/:id', getPlayer),
  route('POST', '/api/players', createPlayer, 'user'),
  route('PATCH', '/api/players/:id', updatePlayer, 'user'),
  route('DELETE', '/api/players/:id', deletePlayer, 'user'),
  route('GET', '/api/teams', listTeams),
  route('GET', '/api/teams/:id', getTeam),
  route('GET', '/api/teams/:id/roster', getTeamRoster, 'user'),
  route('POST', '/api/teams/:id/roster', addRosterMember, 'user'),
  route('PATCH', '/api/teams/:id/roster/:memberId', updateRosterMember, 'user'),
  route('DELETE', '/api/teams/:id/roster/:memberId', deleteRosterMember, 'user'),
  route('POST', '/api/teams', createTeam, 'user'),
  route('PATCH', '/api/teams/:id', updateTeam, 'user'),
  route('DELETE', '/api/teams/:id', deleteTeam, 'user'),
  route('POST', '/api/teams/:id/join', joinTeam, 'user'),
  route('POST', '/api/teams/:id/leave', leaveTeam, 'user'),
  route('PATCH', '/api/teams/:id/members/:userId', setMemberRole, 'user'),
  route('DELETE', '/api/teams/:id/members/:userId', removeMember, 'user'),
  route('POST', '/api/team-requests', createTeamRequest, 'user'),
  route('GET', '/api/team-requests', listTeamRequests, 'user'),
  route('PATCH', '/api/team-requests/:id', updateTeamRequest, 'staff'),
  route('DELETE', '/api/team-requests/:id', cancelTeamRequest, 'user')
];
