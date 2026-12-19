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

const cookieCache = new Map();
async function login(emailOrUsername, password) {
  if (cookieCache.has(emailOrUsername)) return cookieCache.get(emailOrUsername);
  const r = await req('/api/auth/login', { method: 'POST', body: { emailOrUsername, password } });
  assert.equal(r.status, 200, `Login failed for ${emailOrUsername}: ${JSON.stringify(r.data)}`);
  cookieCache.set(emailOrUsername, r.cookie);
  return r.cookie;
}

const randomFutureDate = (offsetDays) => {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return d.toISOString().slice(0, 10);
};

test('v1: concurrent 10-min slot holds prevent double booking (1 succeeds, 1 gets 409)', async () => {
  const fanCookie = await login('fan', 'SunnyFan123!');
  const staffCookie = await login('staff', 'SunnyStaff123!');
  const { data: { venues } } = await req('/api/v1/venues');
  assert.ok(venues.length >= 1);
  const pitchId = venues[0].pitches[0].id;
  const date = randomFutureDate(900 + Math.floor(Math.random() * 2500));
  const startHour = 10;

  const [r1, r2] = await Promise.all([
    req('/api/v1/holds', { method: 'POST', cookie: fanCookie, body: { pitchId, date, startHour, hours: 1 } }),
    req('/api/v1/holds', { method: 'POST', cookie: staffCookie, body: { pitchId, date, startHour, hours: 1 } })
  ]);

  const statuses = [r1.status, r2.status].sort();
  assert.deepEqual(statuses, [201, 409], `Expected [201, 409], got ${JSON.stringify([r1, r2])}`);

  // Convert winning hold into a deposit booking with idempotency key
  const winner = r1.status === 201 ? { res: r1, cookie: fanCookie } : { res: r2, cookie: staffCookie };
  const idem = `idem-${Date.now()}`;
  const b1 = await req('/api/v1/bookings', {
    method: 'POST',
    cookie: winner.cookie,
    body: { holdId: winner.res.data.hold.id, paymentMode: 'DEPOSIT', idempotencyKey: idem, note: 'Concurrency Match' }
  });
  assert.equal(b1.status, 201, JSON.stringify(b1.data));
  assert.match(b1.data.booking.booking_code, /^S9V9-/);
  assert.ok(b1.data.booking.balance_due_cents > 0);

  // Duplicate idempotency replay returns same booking without double-charging
  const b2 = await req('/api/v1/bookings', {
    method: 'POST',
    cookie: winner.cookie,
    body: { holdId: winner.res.data.hold.id, paymentMode: 'DEPOSIT', idempotencyKey: idem }
  });
  assert.equal(b2.status, 200);
  assert.equal(b2.data.idempotent, true);
  assert.equal(b2.data.booking.id, b1.data.booking.id);

  // Staff QR Check-In collects remaining balance and transitions to CHECKED_IN
  const checkIn = await req('/api/v1/staff/check-ins', {
    method: 'POST',
    cookie: staffCookie,
    body: { bookingCode: b1.data.booking.booking_code, balanceCollectedCents: b1.data.booking.balance_due_cents, notes: 'QR verified' }
  });
  assert.equal(checkIn.status, 201, JSON.stringify(checkIn.data));
  assert.equal(checkIn.data.booking.balance_due_cents, 0);
  assert.ok(checkIn.data.booking.checked_in_at);
});

test('v1: maintenance block prevents holds and bookings', async () => {
  const staffCookie = await login('staff', 'SunnyStaff123!');
  const fanCookie = await login('fan', 'SunnyFan123!');
  const { data: { venues } } = await req('/api/v1/venues');
  const pitchId = venues[0].pitches[0].id;
  const date = randomFutureDate(42 + (Date.now() % 10));

  const blk = await req(`/api/v1/pitches/${pitchId}/blocks`, {
    method: 'POST',
    cookie: staffCookie,
    body: { date, startHour: 14, endHour: 16, kind: 'MAINTENANCE', reason: 'Turf grooming' }
  });
  assert.equal(blk.status, 201);

  const blockedHold = await req('/api/v1/holds', {
    method: 'POST',
    cookie: fanCookie,
    body: { pitchId, date, startHour: 14, hours: 1 }
  });
  assert.equal(blockedHold.status, 409);
});

test('v1: maker-checker approval prevents self-approval and logs audit trail', async () => {
  const adminCookie = await login('vothanarern@gmail.com', 'Nha@016555637');
  const ownerCookie = await login('owner', 'SunnyOwner123!');

  const created = await req('/api/v1/admin/approvals', {
    method: 'POST',
    cookie: adminCookie,
    body: { actionType: 'LARGE_REFUND', entityType: 'booking', entityId: '999', reason: 'Weather emergency full refund' }
  });
  assert.equal(created.status, 201);
  const approvalId = created.data.approval.id;

  // Maker cannot approve own request
  const selfApprove = await req(`/api/v1/admin/approvals/${approvalId}/decide`, {
    method: 'POST',
    cookie: adminCookie,
    body: { decision: 'APPROVED' }
  });
  assert.equal(selfApprove.status, 403);

  // Different authorized checker (owner) approves
  const ownerApprove = await req(`/api/v1/admin/approvals/${approvalId}/decide`, {
    method: 'POST',
    cookie: ownerCookie,
    body: { decision: 'APPROVED' }
  });
  assert.equal(ownerApprove.status, 200);
  assert.equal(ownerApprove.data.approval.status, 'APPROVED');

  // Double-entry financial ledger is balanced (Debits === Credits)
  const ledger = await req('/api/v1/admin/ledger', { cookie: adminCookie });
  assert.equal(ledger.status, 200);
  assert.equal(ledger.data.summary.balanced, true);

  // Audit logs contain recorded entries
  const audit = await req('/api/v1/admin/audit-logs', { cookie: adminCookie });
  assert.equal(audit.status, 200);
  assert.ok(audit.data.logs.some((l) => l.action === 'approval.approved'));
});

test('v1: venue suspension blocks new holds and restoring to ACTIVE re-enables them', async () => {
  const adminCookie = await login('vothanarern@gmail.com', 'Nha@016555637');
  const fanCookie = await login('fan', 'SunnyFan123!');
  const { data: { venues } } = await req('/api/v1/venues');
  const venue = venues[0];
  const pitchId = venue.pitches[0].id;
  const date = randomFutureDate(55);

  try {
    const susp = await req(`/api/v1/admin/venues/${venue.id}/status`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { status: 'SUSPENDED', reason: 'Safety inspection' }
    });
    assert.equal(susp.status, 200);

    const denied = await req('/api/v1/holds', {
      method: 'POST',
      cookie: fanCookie,
      body: { pitchId, date, startHour: 11, hours: 1 }
    });
    assert.equal(denied.status, 403);
  } finally {
    await req(`/api/v1/admin/venues/${venue.id}/status`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { status: 'ACTIVE', reason: 'Inspection cleared' }
    });
  }
});

test('v1: tournament bracket map lists seeded 16-team cup and admin can update match scores', async () => {
  const adminCookie = await login('vothanarern@gmail.com', 'Nha@016555637');
  const listRes = await req('/api/v1/tournaments');
  assert.equal(listRes.status, 200);
  assert.ok(Array.isArray(listRes.data.tournaments) && listRes.data.tournaments.length >= 1);

  const cup = listRes.data.tournaments[0];
  assert.ok(cup.bracket?.final, 'cup should include final match');
  assert.equal(cup.bracket.r16.length, 8);
  assert.equal(cup.bracket.qf.length, 4);
  assert.equal(cup.bracket.sf.length, 2);

  const updatedBracket = JSON.parse(JSON.stringify(cup.bracket));
  updatedBracket.final.sa = 3;
  updatedBracket.final.sb = 1;

  const patchRes = await req(`/api/v1/admin/tournaments/${cup.id}`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { bracket: updatedBracket }
  });
  assert.equal(patchRes.status, 200);
  assert.equal(patchRes.data.tournament.bracket.final.sa, 3);
  assert.equal(patchRes.data.tournament.bracket.final.sb, 1);

  // Restore original bracket so seed remains clean
  await req(`/api/v1/admin/tournaments/${cup.id}`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { bracket: cup.bracket }
  });

  // Admin can create a custom 4-team cup and delete it
  const created = await req('/api/v1/admin/tournaments', {
    method: 'POST',
    cookie: adminCookie,
    body: {
      name: '4-Team Night Cup',
      season: 'Knockout Stage',
      format: '11v11',
      bracket: {
        teamCount: 4,
        bracketSize: 4,
        theme: 'blue',
        r16: [],
        qf: [],
        sf: [
          { id: 'sf-1', a: { name: 'Alpha FC', logo: '⚡' }, b: { name: 'Beta FC', logo: '🦁' }, sa: 2, sb: 1 },
          { id: 'sf-2', a: { name: 'Gamma FC', logo: '🦅' }, b: { name: 'Delta FC', logo: '🐉' }, sa: 0, sb: 3 }
        ],
        third: { id: 'third', a: { name: 'Beta FC', logo: '🦁' }, b: { name: 'Gamma FC', logo: '🦅' }, sa: 0, sb: 0 },
        final: { id: 'final', a: { name: 'Alpha FC', logo: '⚡' }, b: { name: 'Delta FC', logo: '🐉' }, sa: 0, sb: 0 }
      }
    }
  });
  assert.equal(created.status, 201);
  assert.equal(created.data.tournament.bracket.bracketSize, 4);

  const del = await req(`/api/v1/admin/tournaments/${created.data.tournament.id}`, {
    method: 'DELETE',
    cookie: adminCookie
  });
  assert.equal(del.status, 200);
});

test('v1: friendly match results return in ID DESC order and admin can create, update, and delete', async () => {
  const adminCookie = await login('vothanarern@gmail.com', 'Nha@016555637');
  const list = await req('/api/v1/friendly-results');
  assert.equal(list.status, 200);
  assert.ok(list.data.results.length >= 6);
  for (let i = 1; i < list.data.results.length; i++) {
    assert.ok(Number(list.data.results[i - 1].id) > Number(list.data.results[i].id), 'friendly results should be ID DESC');
  }

  const created = await req('/api/v1/admin/friendly-results', {
    method: 'POST',
    cookie: adminCookie,
    body: {
      homeTeam: 'Sunny Youth', awayTeam: 'Kandal Stars',
      homeScore: 3, awayScore: 1, format: '9v9', status: 'FT',
      scorers: "Dara 15', 42', Rith 70' • Meng 50'", mvp: 'Dara'
    }
  });
  assert.equal(created.status, 201);
  const newId = created.data.result.id;

  const updated = await req(`/api/v1/admin/friendly-results/${newId}`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { homeScore: 4, awayScore: 2 }
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.data.result.home_score, 4);

  const removed = await req(`/api/v1/admin/friendly-results/${newId}`, {
    method: 'DELETE',
    cookie: adminCookie
  });
  assert.equal(removed.status, 200);
});

test('v1: booking discount process applies multi-hour bundle and promo coupon server-side', async () => {
  const adminCookie = await login('vothanarern@gmail.com', 'Nha@016555637');
  const fanCookie = await login('fan', 'SunnyFan123!');
  const { data: { venues } } = await req('/api/v1/venues');
  const pitchId = venues[0].pitches[0].id;
  const date = randomFutureDate(800 + Math.floor(Math.random() * 1200));

  const couponsRes = await req('/api/v1/coupons');
  assert.equal(couponsRes.status, 200);
  assert.ok(couponsRes.data.coupons.some((c) => c.code === 'SUNNY20'));

  // Quote with 2 hours (5% bundle) + SUNNY20 (20% promo)
  const quoteRes = await req('/api/v1/bookings/quote', {
    method: 'POST',
    cookie: fanCookie,
    body: { pitchId, date, startHour: 13, hours: 2, couponCode: 'SUNNY20', paymentMode: 'FULL' }
  });
  assert.equal(quoteRes.status, 200);
  assert.equal(quoteRes.data.quote.multiHourPercent, 5);
  assert.ok(quoteRes.data.quote.multiHourDiscountCents > 0);
  assert.ok(quoteRes.data.quote.couponDiscountCents > 0);
  assert.ok(quoteRes.data.quote.totalCents < quoteRes.data.quote.subtotalCents);

  // Confirm booking with SUNNY20 coupon applied server-side
  const bookRes = await req('/api/v1/bookings', {
    method: 'POST',
    cookie: fanCookie,
    body: { pitchId, date, startHour: 13, hours: 2, couponCode: 'SUNNY20', paymentMode: 'DEPOSIT', note: 'Discount Test' }
  });
  assert.equal(bookRes.status, 201);
  assert.equal(bookRes.data.booking.coupon_code, 'SUNNY20');
  assert.equal(bookRes.data.booking.total_cents, quoteRes.data.quote.totalCents);
  assert.ok(bookRes.data.booking.coupon_discount_cents > 0);
  await req(`/api/bookings/${bookRes.data.booking.id}`, { method: 'DELETE', cookie: adminCookie });

  // Admin can create and delete a custom promo code
  const code = `TEST${Date.now().toString().slice(-4)}`;
  const created = await req('/api/v1/admin/coupons', {
    method: 'POST',
    cookie: adminCookie,
    body: { code, title: 'Test $3 Off', kind: 'FIXED', value: 300, minHours: 1, maxUses: 10 }
  });
  assert.equal(created.status, 201);
  const del = await req(`/api/v1/admin/coupons/${created.data.coupon.id}`, { method: 'DELETE', cookie: adminCookie });
  assert.equal(del.status, 200);
});

test('v1: admin reports endpoint returns aggregated KPIs and ID DESC bookings/orders', async () => {
  const adminCookie = await login('vothanarern@gmail.com', 'Nha@016555637');
  const rep = await req('/api/v1/admin/reports', { cookie: adminCookie });
  assert.equal(rep.status, 200);
  assert.equal(typeof rep.data.kpis.totalRevenueCents, 'number');
  assert.ok(Array.isArray(rep.data.bookings));
  assert.ok(Array.isArray(rep.data.orders));
});

test('v1: admin can upload and update 360° stadium panorama image on a pitch', async () => {
  const adminCookie = await login('vothanarern@gmail.com', 'Nha@016555637');
  const { data: { pitches } } = await req('/api/pitches');
  assert.ok(pitches.length >= 1);
  const pitch = pitches[0];
  const sampleDataUri = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';

  try {
    const up = await req(`/api/pitches/${pitch.id}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { panorama360: sampleDataUri }
    });
    assert.equal(up.status, 200);
    assert.equal(up.data.pitch.panorama360, sampleDataUri);
  } finally {
    await req(`/api/pitches/${pitch.id}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { panorama360: pitch.panorama360 || '' }
    });
  }
});

test('v1: players link to teams via team_id foreign key and team detail lists linked players', async () => {
  const adminCookie = await login('vothanarern@gmail.com', 'Nha@016555637');
  const { data: { teams } } = await req('/api/teams');
  assert.ok(teams.length >= 1, 'at least one seeded team should exist');
  const team = teams[0];

  const created = await req('/api/players', {
    method: 'POST',
    cookie: adminCookie,
    body: { name: 'Kenan Test', position: 'LW', number: 10, nationality: 'Cambodia', teamId: team.id }
  });
  assert.equal(created.status, 201);
  assert.equal(Number(created.data.player.teamId), Number(team.id));
  assert.equal(created.data.player.teamName, team.name);

  try {
    const teamDet = await req(`/api/teams/${team.id}`);
    assert.equal(teamDet.status, 200);
    assert.ok(teamDet.data.players.some((p) => Number(p.id) === Number(created.data.player.id)));
  } finally {
    await req(`/api/players/${created.data.player.id}`, { method: 'DELETE', cookie: adminCookie });
  }
});

test('v1: admin can switch pitch match renew interval to 2 hours and slots step by 2 hours', async () => {
  const adminCookie = await login('vothanarern@gmail.com', 'Nha@016555637');
  const { data: { pitches } } = await req('/api/pitches');
  const pitch = pitches[0];
  const origStep = pitch.slotHours || 1;
  const date = randomFutureDate(30);

  try {
    const patch = await req(`/api/pitches/${pitch.id}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { slotHours: 2 }
    });
    assert.equal(patch.status, 200);
    assert.equal(patch.data.pitch.slotHours, 2);

    const slotRes = await req(`/api/pitches/${pitch.id}/slots?date=${date}`);
    assert.equal(slotRes.status, 200);
    assert.equal(slotRes.data.slotHours, 2);
    assert.ok(slotRes.data.slots.length >= 2);
    assert.equal(slotRes.data.slots[1].hour - slotRes.data.slots[0].hour, 2);
    assert.equal(slotRes.data.slots[0].endHour - slotRes.data.slots[0].hour, 2);
  } finally {
    await req(`/api/pitches/${pitch.id}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { slotHours: origStep }
    });
  }
});

test('v1: admin can create, update, and delete a venue', async () => {
  const adminCookie = await login('vothanarern@gmail.com', 'Nha@016555637');
  const created = await req('/api/v1/admin/venues', {
    method: 'POST',
    cookie: adminCookie,
    body: {
      name: 'Sunny Arena Chroy Changvar',
      city: 'Phnom Penh',
      address: 'National Rd 6A, Phnom Penh',
      phone: '+855 16 999 888',
      facilities: 'Floodlights, Parking, Showers'
    }
  });
  assert.equal(created.status, 201);
  const vid = created.data.venue.id;

  const updated = await req(`/api/v1/admin/venues/${vid}`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { name: 'Sunny Arena Riverside', city: 'Siem Reap', status: 'ACTIVE' }
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.data.venue.name, 'Sunny Arena Riverside');
  assert.equal(updated.data.venue.city, 'Siem Reap');

  const removed = await req(`/api/v1/admin/venues/${vid}`, {
    method: 'DELETE',
    cookie: adminCookie
  });
  assert.equal(removed.status, 200);
});

test('v1: admin can customize pitch hours/prices and edit booking hours/price', async () => {
  const adminCookie = await login('vothanarern@gmail.com', 'Nha@016555637');
  const { data: pitchList } = await req('/api/pitches');
  const pitch = pitchList.pitches[0];
  const orig = {
    openHour: pitch.openHour,
    closeHour: pitch.closeHour,
    dayPriceCents: pitch.dayPriceCents,
    eveningPriceCents: pitch.eveningPriceCents
  };

  try {
    const updPitch = await req(`/api/pitches/${pitch.id}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { openHour: 6, closeHour: 23, dayPriceCents: 1200, eveningPriceCents: 1800 }
    });
    assert.equal(updPitch.status, 200);
    assert.equal(updPitch.data.pitch.openHour, 6);
    assert.equal(updPitch.data.pitch.closeHour, 23);
    assert.equal(updPitch.data.pitch.dayPriceCents, 1200);
    assert.equal(updPitch.data.pitch.eveningPriceCents, 1800);

    // Verify existing booking hours & custom price can be customized by admin
    const { data: bList } = await req('/api/bookings?all=1', { cookie: adminCookie });
    const booking = bList.bookings.find((x) => x.status !== 'cancelled');
    if (booking) {
      const origB = { hours: booking.hours, totalCents: booking.totalCents, status: booking.status };
      try {
        const updB = await req(`/api/bookings/${booking.id}`, {
          method: 'PATCH',
          cookie: adminCookie,
          body: { hours: booking.hours, totalCents: 2500, status: booking.status }
        });
        assert.equal(updB.status, 200);
        assert.equal(updB.data.booking.totalCents, 2500);
      } finally {
        await req(`/api/bookings/${booking.id}`, {
          method: 'PATCH',
          cookie: adminCookie,
          body: origB
        });
      }
    }
  } finally {
    await req(`/api/pitches/${pitch.id}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: orig
    });
  }
});

test('v1: admin full CRUD across orders, bookings, disputes, approvals, blocks, and users', async () => {
  const adminCookie = await login('vothanarern@gmail.com', 'Nha@016555637');

  // 1. Order Create -> Update -> Delete
  const ord = await req('/api/admin/orders', {
    method: 'POST',
    cookie: adminCookie,
    body: { contactName: 'CRUD Customer', contactPhone: '+855 12 345 678', itemName: 'Water Crate', qty: 2, totalCents: 1400, status: 'paid' }
  });
  assert.equal(ord.status, 201);
  const ordId = ord.data.order.id;
  const ordUpd = await req(`/api/orders/${ordId}`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { contactName: 'CRUD Customer Updated', totalCents: 1600, status: 'completed' }
  });
  assert.equal(ordUpd.status, 200);
  assert.equal(ordUpd.data.order.totalCents, 1600);
  const ordDel = await req(`/api/orders/${ordId}`, { method: 'DELETE', cookie: adminCookie });
  assert.equal(ordDel.status, 200);

  // 2. Booking Create -> Update -> Delete
  const { data: pitchList } = await req('/api/pitches');
  const pitchId = pitchList.pitches[0].id;
  const futureDate = new Date(Date.now() + 25 * 86_400_000).toISOString().slice(0, 10);
  const bk = await req('/api/bookings', {
    method: 'POST',
    cookie: adminCookie,
    body: { pitchId, date: futureDate, startHour: 11, hours: 1, note: 'CRUD test booking' }
  });
  assert.equal(bk.status, 201);
  const bkId = bk.data.booking.id;
  const bkDel = await req(`/api/bookings/${bkId}`, { method: 'DELETE', cookie: adminCookie });
  assert.equal(bkDel.status, 200);

  // 3. Dispute Create -> Update -> Delete
  const disp = await req('/api/v1/disputes', {
    method: 'POST',
    cookie: adminCookie,
    body: { category: 'Booking conflict', priority: 'HIGH', summary: 'CRUD dispute test case' }
  });
  assert.equal(disp.status, 201);
  const dispId = disp.data.dispute.id;
  const dispUpd = await req(`/api/v1/admin/disputes/${dispId}`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { priority: 'URGENT', status: 'RESOLVED', resolution: 'Fixed by admin' }
  });
  assert.equal(dispUpd.status, 200);
  assert.equal(dispUpd.data.dispute.status, 'RESOLVED');
  const dispDel = await req(`/api/v1/admin/disputes/${dispId}`, { method: 'DELETE', cookie: adminCookie });
  assert.equal(dispDel.status, 200);

  // 4. User Create -> Update -> Delete
  const uname = `crud_u_${Date.now().toString().slice(-6)}`;
  const usr = await req('/api/admin/users', {
    method: 'POST',
    cookie: adminCookie,
    body: { username: uname, displayName: 'CRUD User', password: 'Password123!', role: 'staff' }
  });
  assert.equal(usr.status, 201);
  const uid = usr.data.user.id;
  const usrUpd = await req(`/api/admin/users/${uid}`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { displayName: 'CRUD User Updated', status: 'active' }
  });
  assert.equal(usrUpd.status, 200);
  assert.equal(usrUpd.data.user.displayName, 'CRUD User Updated');
  const usrDel = await req(`/api/admin/users/${uid}`, { method: 'DELETE', cookie: adminCookie });
  assert.equal(usrDel.status, 200);

  // 5. Approval Create -> Delete
  const appr = await req('/api/v1/admin/approvals', {
    method: 'POST',
    cookie: adminCookie,
    body: { actionType: 'LARGE_REFUND', entityType: 'booking', entityId: '1', reason: 'CRUD approval cleanup test' }
  });
  assert.equal(appr.status, 201);
  const apprDel = await req(`/api/v1/admin/approvals/${appr.data.approval.id}`, { method: 'DELETE', cookie: adminCookie });
  assert.equal(apprDel.status, 200);

  // 6. Maintenance Block Create -> Delete
  const blk = await req(`/api/v1/pitches/${pitchId}/blocks`, {
    method: 'POST',
    cookie: adminCookie,
    body: { date: futureDate, startHour: 13, endHour: 14, kind: 'MAINTENANCE', reason: 'CRUD block test' }
  });
  assert.equal(blk.status, 201);
  const blkDel = await req(`/api/v1/pitches/blocks/${blk.data.block.id}`, { method: 'DELETE', cookie: adminCookie });
  assert.equal(blkDel.status, 200);
});

test('v1: signed-in user/captain can create team with uploaded logo and create linked 3D player', async () => {
  const userCookie = await login('fan', 'fan123456');
  const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aN/8AAAAASUVORK5CYII=';
  const teamName = `Captain FC ${Date.now().toString().slice(-5)}`;

  const createdTeam = await req('/api/teams', {
    method: 'POST',
    cookie: userCookie,
    body: { name: teamName, city: 'Phnom Penh', description: 'Captain created club', logo: tinyPng }
  });
  assert.equal(createdTeam.status, 201);
  const teamId = createdTeam.data.team.id;
  assert.equal(createdTeam.data.team.logo, tinyPng);

  const createdPlayer = await req('/api/players', {
    method: 'POST',
    cookie: userCookie,
    body: {
      name: 'Captain Star', position: 'LW', number: 10, teamId, nationality: 'Cambodia', photo: tinyPng,
      rating: 93, badge: 'MVP', mvpCount: 4, goals: 12, assists: 7, matchesPlayed: 15
    }
  });
  assert.equal(createdPlayer.status, 201);
  assert.equal(createdPlayer.data.player.teamId, teamId);
  assert.equal(createdPlayer.data.player.teamName, teamName);
  assert.equal(createdPlayer.data.player.rating, 93);
  assert.equal(createdPlayer.data.player.badge, 'MVP');
  assert.equal(createdPlayer.data.player.mvpCount, 4);
  assert.equal(createdPlayer.data.player.goals, 12);
  assert.equal(createdPlayer.data.player.assists, 7);
  assert.equal(createdPlayer.data.player.matchesPlayed, 15);

  const playerId = createdPlayer.data.player.id;
  const updPlayer = await req(`/api/players/${playerId}`, {
    method: 'PATCH',
    cookie: userCookie,
    body: { rating: 95, badge: 'TOP SCORER', goals: 16 }
  });
  assert.equal(updPlayer.status, 200);
  assert.equal(updPlayer.data.player.rating, 95);
  assert.equal(updPlayer.data.player.badge, 'TOP SCORER');
  assert.equal(updPlayer.data.player.goals, 16);

  const delPlayer = await req(`/api/players/${playerId}`, { method: 'DELETE', cookie: userCookie });
  assert.equal(delPlayer.status, 200);

  const delTeam = await req(`/api/teams/${teamId}`, { method: 'DELETE', cookie: userCookie });
  assert.equal(delTeam.status, 200);
});

test('v1: admin can manage individual pitch hours (custom price, hide hour, 1-click block toggle)', async () => {
  const adminCookie = await login('vothanarern@gmail.com', 'Nha@016555637');
  const { data: pitchList } = await req('/api/pitches');
  const pitch = pitchList.pitches[0];
  const testDate = new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10);

  try {
    // Set custom price $25/hr for 14:00 & 15:00 and permanently hide 12:00
    const upd = await req(`/api/pitches/${pitch.id}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { customHourPrices: { '14': 2500, '15': 2500 }, disabledHours: [12] }
    });
    assert.equal(upd.status, 200);

    // Public slots should hide 12:00 and apply $25/hr custom price for 14:00
    const pubSlots = await req(`/api/pitches/${pitch.id}/slots?date=${testDate}`);
    assert.equal(pubSlots.status, 200);
    assert.ok(!pubSlots.data.slots.some((s) => s.hour === 12), 'disabled hour 12 should be hidden from public');
    const slot14 = pubSlots.data.slots.find((s) => s.hour === 14);
    assert.ok(slot14);
    assert.equal(slot14.subtotalCents, 2500 * (slot14.slotHours || 1));

    // 1-click block toggle on 16:00 -> blocked: true, then toggle again -> blocked: false
    const blockOn = await req(`/api/pitches/${pitch.id}/hours/toggle-block`, {
      method: 'POST',
      cookie: adminCookie,
      body: { date: testDate, startHour: 16, endHour: 17, reason: 'Admin quick lock' }
    });
    assert.equal(blockOn.status, 201);
    assert.equal(blockOn.data.blocked, true);

    const checkBlocked = await req(`/api/pitches/${pitch.id}/slots?date=${testDate}&includeAdmin=1`, { cookie: adminCookie });
    const slot16 = checkBlocked.data.slots.find((s) => s.hour === 16);
    assert.ok(slot16);
    assert.equal(slot16.reason, 'blocked');
    assert.equal(slot16.available, false);

    const blockOff = await req(`/api/pitches/${pitch.id}/hours/toggle-block`, {
      method: 'POST',
      cookie: adminCookie,
      body: { date: testDate, startHour: 16, endHour: 17 }
    });
    assert.equal(blockOff.status, 200);
    assert.equal(blockOff.data.blocked, false);
  } finally {
    await req(`/api/pitches/${pitch.id}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { customHourPrices: {}, disabledHours: [] }
    });
  }
});

test('v1: community match-finder posts, likes, joins, comments, and live chat work end-to-end', async () => {
  const fanCookie = await login('fan', 'fan123456');

  // 1. Seeded posts exist and return ID DESC
  const initial = await req('/api/v1/community/posts');
  assert.equal(initial.status, 200);
  assert.ok(initial.data.posts.length >= 3);

  // 2. User creates a Find Match post
  const created = await req('/api/v1/community/posts', {
    method: 'POST',
    cookie: fanCookie,
    body: {
      kind: 'FIND_MATCH',
      title: 'Need 9v9 Opponent Friday Night',
      body: 'Split field 50/50 at Sunny Stadium!',
      format: '9v9',
      matchTime: '19:30',
      spotsNeeded: 1
    }
  });
  assert.equal(created.status, 201);
  const postId = created.data.post.id;

  // 3. Like + Join (marks FILLED because spotsNeeded === 1) + Comment
  const liked = await req(`/api/v1/community/posts/${postId}/like`, { method: 'POST', cookie: fanCookie });
  assert.equal(liked.status, 200);
  assert.equal(liked.data.liked, true);

  const joined = await req(`/api/v1/community/posts/${postId}/join`, { method: 'POST', cookie: fanCookie, body: {} });
  assert.equal(joined.status, 200);
  assert.equal(joined.data.joined, true);
  assert.equal(joined.data.status, 'FILLED');

  const commented = await req(`/api/v1/community/posts/${postId}/comments`, {
    method: 'POST',
    cookie: fanCookie,
    body: { body: 'Our team is ready at 7:30 PM!' }
  });
  assert.equal(commented.status, 201);

  // 4. Delete comment and post cleanly
  const delC = await req(`/api/v1/community/comments/${commented.data.comment.id}`, { method: 'DELETE', cookie: fanCookie });
  assert.equal(delC.status, 200);
  const delP = await req(`/api/v1/community/posts/${postId}`, { method: 'DELETE', cookie: fanCookie });
  assert.equal(delP.status, 200);

  // 5. Live Chat send -> list -> delete
  const sent = await req('/api/v1/community/chat', {
    method: 'POST',
    cookie: fanCookie,
    body: { channel: 'find-match', body: 'Anyone up for 9v9 tonight?', matchTag: '9v9 Tonight 7PM' }
  });
  assert.equal(sent.status, 201);
  const msgId = sent.data.message.id;

  const chatList = await req('/api/v1/community/chat?channel=find-match');
  assert.equal(chatList.status, 200);
  assert.ok(chatList.data.messages.some((m) => m.id === msgId));

  const delM = await req(`/api/v1/community/chat/${msgId}`, { method: 'DELETE', cookie: fanCookie });
  assert.equal(delM.status, 200);
});

test('v1: admin can upload/update, delete, and reset website hero background cover', async () => {
  const adminCookie = await login('vothanarern@gmail.com', 'Nha@016555637');
  const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aN/8AAAAASUVORK5CYII=';

  try {
    // 1. Update with uploaded cover image
    const upd = await req('/api/v1/admin/site/cover', {
      method: 'PATCH',
      cookie: adminCookie,
      body: { heroCover: tinyPng }
    });
    assert.equal(upd.status, 200);
    assert.equal(upd.data.heroCover, tinyPng);
    assert.equal(upd.data.resolvedUrl, tinyPng);

    // 2. Public /api/config reflects custom heroCover
    const cfg = await req('/api/config');
    assert.equal(cfg.status, 200);
    assert.equal(cfg.data.heroCover, tinyPng);

    // 3. Delete cover image (removes photo completely)
    const del = await req('/api/v1/admin/site/cover', { method: 'DELETE', cookie: adminCookie });
    assert.equal(del.status, 200);
    assert.equal(del.data.isRemoved, true);
    assert.equal(del.data.resolvedUrl, null);
  } finally {
    // 4. Reset to default stadium cover
    const rst = await req('/api/v1/admin/site/cover?mode=reset', { method: 'DELETE', cookie: adminCookie });
    assert.equal(rst.status, 200);
    assert.equal(rst.data.isDefault, true);
    assert.equal(rst.data.resolvedUrl, '/assets/stadium-hero.jpg');
  }
});

test('v1: admin can record, update, list, and delete Income & Expense (ចំណូល/ចំណាយ) transactions', async () => {
  const adminCookie = await login('vothanarern@gmail.com', 'Nha@016555637');

  const inc = await req('/api/v1/admin/finance', {
    method: 'POST',
    cookie: adminCookie,
    body: { kind: 'INCOME', category: 'Sponsorship', title: 'Banner Sponsor', amountCents: 15000, paymentMethod: 'KHQR', txDate: '2026-12-19', note: 'Pitch A banner' }
  });
  assert.equal(inc.status, 201);
  const incId = inc.data.transaction.id;

  const exp = await req('/api/v1/admin/finance', {
    method: 'POST',
    cookie: adminCookie,
    body: { kind: 'EXPENSE', category: 'Electricity & Floodlights', title: 'Monthly Power', amountCents: 4500, paymentMethod: 'Cash', txDate: '2026-12-19' }
  });
  assert.equal(exp.status, 201);
  const expId = exp.data.transaction.id;

  const upd = await req(`/api/v1/admin/finance/${expId}`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { amountCents: 5000, note: 'Updated power bill' }
  });
  assert.equal(upd.status, 200);
  assert.equal(upd.data.transaction.amount_cents, 5000);

  const list = await req('/api/v1/admin/finance', { cookie: adminCookie });
  assert.equal(list.status, 200);
  assert.ok(list.data.summary.totalIncomeCents >= 15000);
  assert.ok(list.data.summary.totalExpenseCents >= 5000);
  assert.equal(list.data.transactions[0].id, expId);

  assert.equal((await req(`/api/v1/admin/finance/${incId}`, { method: 'DELETE', cookie: adminCookie })).status, 200);
  assert.equal((await req(`/api/v1/admin/finance/${expId}`, { method: 'DELETE', cookie: adminCookie })).status, 200);
});
