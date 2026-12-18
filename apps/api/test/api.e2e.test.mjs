import test from 'node:test';
import assert from 'node:assert/strict';

const BASE = process.env.TEST_BASE_URL || 'http://127.0.0.1:3001';

async function req(pathname, { method = 'GET', body, cookie } = {}) {
  const headers = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (cookie) headers.cookie = cookie;
  const res = await fetch(BASE + pathname, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const setCookie = res.headers.getSetCookie?.() ?? [];
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data, cookie: setCookie[0]?.split(';')[0] || null };
}

test('React + Tailwind SPA routes and stadium hero asset return 200 OK', async () => {
  for (const route of ['/', '/dashboard', '/stadium', '/schedule', '/shop', '/admin', '/login']) {
    const r = await req(route);
    assert.equal(r.status, 200, `${route} failed`);
    assert.match(String(r.data), /<div id="root"><\/div>/);
  }
  const img = await fetch(`${BASE}/assets/stadium-hero.jpg`);
  assert.equal(img.status, 200);
});

test('NestJS health, config, pitches, products, players, teams endpoints work', async () => {
  const health = await req('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.ok, true);

  const cfg = await req('/api/config');
  assert.equal(cfg.status, 200);
  assert.equal(typeof cfg.data.googleAuthEnabled, 'boolean');
  assert.ok(Array.isArray(cfg.data.membershipTiers));

  const pitches = await req('/api/pitches');
  assert.equal(pitches.status, 200);
  assert.ok(pitches.data.pitches.length >= 1);

  const products = await req('/api/products');
  assert.equal(products.status, 200);
  assert.ok(Array.isArray(products.data.products));

  const players = await req('/api/players');
  assert.equal(players.status, 200);

  const teams = await req('/api/teams');
  assert.equal(teams.status, 200);
});

test('Stadium hourly slots endpoint returns availability for future date', async () => {
  const { data: { pitches } } = await req('/api/pitches');
  const future = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
  const slots = await req(`/api/pitches/${pitches[0].id}/slots?date=${future}`);
  assert.equal(slots.status, 200);
  assert.ok(Array.isArray(slots.data.slots));
  assert.ok(slots.data.slots.length > 0);
});

test('Auth login, session check, invalid password rejection, and Admin RBAC', async () => {
  const bad = await req('/api/auth/login', {
    method: 'POST',
    body: { emailOrUsername: 'fan', password: 'WrongPassword123!' }
  });
  assert.equal(bad.status, 401);

  const fanLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { emailOrUsername: 'fan', password: 'SunnyFan123!' }
  });
  assert.equal(fanLogin.status, 200);
  assert.ok(fanLogin.cookie);

  const fanMe = await req('/api/auth/me', { cookie: fanLogin.cookie });
  assert.equal(fanMe.status, 200);
  assert.equal(fanMe.data.user.role, 'user');

  const fanAdminDenied = await req('/api/admin/stats', { cookie: fanLogin.cookie });
  assert.equal(fanAdminDenied.status, 403);

  const adminLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { emailOrUsername: 'vothanarern@gmail.com', password: 'Nha@016555637' }
  });
  assert.equal(adminLogin.status, 200);
  assert.ok(adminLogin.cookie);

  const stats = await req('/api/admin/stats', { cookie: adminLogin.cookie });
  assert.equal(stats.status, 200);
  assert.equal(typeof stats.data.stats.users, 'number');

  const users = await req('/api/admin/users', { cookie: adminLogin.cookie });
  assert.equal(users.status, 200);
  assert.ok(users.data.users.length >= 1);
});

test('Sunny AI chat and Clerk auth validation endpoints respond properly', async () => {
  const ai = await req('/api/ai/chat', {
    method: 'POST',
    body: { message: 'How do I book a pitch?', lang: 'en' }
  });
  assert.equal(ai.status, 200);
  assert.ok(ai.data.reply.length > 10);

  const clerkMissing = await req('/api/auth/clerk', { method: 'POST', body: {} });
  assert.equal(clerkMissing.status, 400);
});
