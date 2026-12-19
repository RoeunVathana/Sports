import { all, get, run, tx } from '../db.js';
import {
  ApiError, getPitchBookingTotal, idParam, integer, oneOf, optionalText, requireRole, route, text
} from '../lib.js';
import { CLUB_HOURS, formatHour, minPriceCents, priceForHour, pricingSummary } from '../pricing.js';
import { membershipDiscount, membershipTier } from '../membership.js';
import { sendTelegramAlert } from '../telegram.js';
import { broadcastBookingAlert } from '../booking-events.js';

const pitchOut = (p) => {
  const dayPriceCents = Number(p.day_price_cents ?? p.price_per_hour_cents ?? 1000);
  const eveningPriceCents = Number(p.evening_price_cents ?? 1500);
  const weekendDayPriceCents = Number(p.weekend_day_price_cents ?? 1500);
  const weekendEveningPriceCents = Number(p.weekend_evening_price_cents ?? 2000);
  const eveningStartHour = Number(p.evening_start_hour ?? 17);
  const customHourPrices = p.custom_hour_prices && typeof p.custom_hour_prices === 'object' ? p.custom_hour_prices : {};
  const disabledHours = Array.isArray(p.disabled_hours) ? p.disabled_hours.map(Number) : [];
  const allRates = [
    dayPriceCents, eveningPriceCents, weekendDayPriceCents, weekendEveningPriceCents,
    ...Object.values(customHourPrices).map(Number).filter((n) => Number.isFinite(n) && n > 0)
  ];
  return {
    id: p.id, name: p.name, kind: p.kind, surface: p.surface,
    pricePerHourCents: dayPriceCents,
    dayPriceCents,
    eveningPriceCents,
    weekendDayPriceCents,
    weekendEveningPriceCents,
    eveningStartHour,
    customHourPrices,
    disabledHours,
    openHour: p.open_hour, closeHour: p.close_hour, image: p.image,
    panorama360: p.panorama_360 || '',
    slotHours: Math.max(1, Math.min(3, Number(p.slot_hours) || 1)),
    active: !!p.active,
    fromPriceCents: Math.min(...allRates)
  };
};

const bookingOut = (b) => ({
  id: b.id, pitchId: b.pitch_id, pitchName: b.pitch_name || null, userId: b.user_id,
  userName: b.user_name || null, date: b.date, startHour: b.start_hour, hours: b.hours,
  subtotalCents: b.subtotal_cents || b.total_cents,
  discountCents: b.discount_cents || 0,
  discountPercent: b.discount_percent || 0,
  totalCents: b.total_cents, status: b.status, note: b.note, createdAt: b.created_at
});

function bookingDate(value) {
  const s = text(value, 'Date', { max: 10 });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new ApiError(400, 'Date must look like 2026-12-31.');
  const d = new Date(`${s}T00:00:00`);
  if (Number.isNaN(d.getTime())) throw new ApiError(400, 'Invalid date.');
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (d < today) throw new ApiError(400, 'Choose today or a future date.');
  if (d > new Date(today.getTime() + 60 * 86_400_000)) throw new ApiError(400, 'Bookings open up to 60 days ahead.');
  return s;
}

function safeImageField(value, label, fallback = '', maxLen = 850_000) {
  if (value === undefined) return fallback;
  const img = optionalText(value, label, { max: maxLen });
  if (!img) return '';
  if (img.startsWith('data:')) {
    if (!/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(img)) {
      throw new ApiError(400, 'Upload a JPEG, PNG or WebP image.');
    }
    return img;
  }
  return img.slice(0, 500);
}

function sanitizeCustomPrices(raw, fallback = {}) {
  if (raw === undefined) return fallback && typeof fallback === 'object' ? fallback : {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    const hr = Number(k);
    if (!Number.isInteger(hr) || hr < 0 || hr > 23) continue;
    if (v === '' || v === null || v === undefined) continue;
    const cents = Math.round(Number(v));
    if (Number.isFinite(cents) && cents >= 0 && cents <= 100_000_000) out[String(hr)] = cents;
  }
  return out;
}

function sanitizeDisabledHours(raw, fallback = []) {
  if (raw === undefined) return Array.isArray(fallback) ? fallback.map(Number) : [];
  if (!Array.isArray(raw)) return [];
  return Array.from(new Set(raw.map(Number).filter((h) => Number.isInteger(h) && h >= 0 && h <= 23))).sort((a, b) => a - b);
}

function pitchValues(body, existing = null) {
  const base = existing ?? {
    name: '', kind: '9v9', surface: 'Natural grass',
    price_per_hour_cents: 1000,
    day_price_cents: 1000,
    evening_price_cents: 1500,
    weekend_day_price_cents: 1500,
    weekend_evening_price_cents: 2000,
    evening_start_hour: 17,
    custom_hour_prices: {},
    disabled_hours: [],
    open_hour: CLUB_HOURS.open, close_hour: CLUB_HOURS.close,
    image: '', panorama_360: '', slot_hours: 1, active: 1
  };
  const openHour = body.openHour !== undefined ? integer(body.openHour, 'Opening hour', { min: 0, max: 23 }) : base.open_hour;
  const closeHour = body.closeHour !== undefined ? integer(body.closeHour, 'Closing hour', { min: 1, max: 24 }) : base.close_hour;
  if (openHour >= closeHour) throw new ApiError(400, 'Closing hour must be after opening hour.');
  const slotHours = body.slotHours !== undefined
    ? integer(body.slotHours, 'Match slot hours', { min: 1, max: 3 })
    : Math.max(1, Math.min(3, Number(base.slot_hours) || 1));
  const dayPriceCents = body.dayPriceCents !== undefined
    ? integer(body.dayPriceCents, 'Day price', { min: 0, max: 100_000_000 })
    : (body.pricePerHourCents !== undefined ? integer(body.pricePerHourCents, 'Price per hour', { min: 0, max: 100_000_000 }) : Number(base.day_price_cents ?? base.price_per_hour_cents ?? 1000));
  const eveningPriceCents = body.eveningPriceCents !== undefined
    ? integer(body.eveningPriceCents, 'Evening price', { min: 0, max: 100_000_000 })
    : Number(base.evening_price_cents ?? 1500);
  const weekendDayPriceCents = body.weekendDayPriceCents !== undefined
    ? integer(body.weekendDayPriceCents, 'Weekend day price', { min: 0, max: 100_000_000 })
    : Number(base.weekend_day_price_cents ?? 1500);
  const weekendEveningPriceCents = body.weekendEveningPriceCents !== undefined
    ? integer(body.weekendEveningPriceCents, 'Weekend evening price', { min: 0, max: 100_000_000 })
    : Number(base.weekend_evening_price_cents ?? 2000);
  const eveningStartHour = body.eveningStartHour !== undefined
    ? integer(body.eveningStartHour, 'Evening start hour', { min: 12, max: 23 })
    : Number(base.evening_start_hour ?? 17);
  const customHourPrices = sanitizeCustomPrices(body.customHourPrices, base.custom_hour_prices);
  const disabledHours = sanitizeDisabledHours(body.disabledHours, base.disabled_hours);
  return {
    name: body.name !== undefined ? text(body.name, 'Pitch name', { max: 80 }) : base.name,
    kind: body.kind !== undefined ? text(body.kind, 'Pitch type', { max: 40 }) : base.kind,
    surface: body.surface !== undefined ? text(body.surface, 'Surface', { max: 40 }) : base.surface,
    pricePerHourCents: dayPriceCents,
    dayPriceCents,
    eveningPriceCents,
    weekendDayPriceCents,
    weekendEveningPriceCents,
    eveningStartHour,
    customHourPrices,
    disabledHours,
    openHour, closeHour,
    image: safeImageField(body.image, 'Image', base.image),
    panorama360: safeImageField(body.panorama360, '360° Panorama', base.panorama_360 || '', 2_600_000),
    slotHours,
    active: body.active !== undefined ? (body.active ? 1 : 0) : base.active
  };
}

async function listPitches(ctx) {
  const staff = ctx.user && ['staff', 'admin', 'owner', 'dev'].includes(ctx.user.role);
  const includeInactive = staff && ctx.query.get('includeInactive') === '1';
  const rows = await all(`SELECT * FROM pitches ${includeInactive ? '' : 'WHERE active = 1'} ORDER BY id DESC`);
  return { pitches: rows.map(pitchOut), pricing: pricingSummary() };
}

async function createPitch(ctx) {
  requireRole(ctx.user, 'staff');
  const v = pitchValues(ctx.body);
  const pitch = await get(`INSERT INTO pitches (name,kind,surface,price_per_hour_cents,day_price_cents,evening_price_cents,weekend_day_price_cents,weekend_evening_price_cents,evening_start_hour,custom_hour_prices,disabled_hours,open_hour,close_hour,image,panorama_360,slot_hours,active)
    VALUES (?,?,?,?,?,?,?,?,?,?::jsonb,?::jsonb,?,?,?,?,?,?) RETURNING *`,
    v.name, v.kind, v.surface, v.pricePerHourCents, v.dayPriceCents, v.eveningPriceCents, v.weekendDayPriceCents, v.weekendEveningPriceCents, v.eveningStartHour, JSON.stringify(v.customHourPrices), JSON.stringify(v.disabledHours), v.openHour, v.closeHour, v.image, v.panorama360, v.slotHours, v.active);
  ctx.status = 201;
  return { pitch: pitchOut(pitch) };
}

async function updatePitch(ctx) {
  requireRole(ctx.user, 'staff');
  const p = await get('SELECT * FROM pitches WHERE id = ?', idParam(ctx.params.id));
  if (!p) throw new ApiError(404, 'Pitch not found.');
  const v = pitchValues(ctx.body, p);
  const pitch = await get(`UPDATE pitches SET name=?, kind=?, surface=?, price_per_hour_cents=?, day_price_cents=?, evening_price_cents=?, weekend_day_price_cents=?, weekend_evening_price_cents=?, evening_start_hour=?, custom_hour_prices=?::jsonb, disabled_hours=?::jsonb, open_hour=?, close_hour=?, image=?, panorama_360=?, slot_hours=?, active=? WHERE id=? RETURNING *`,
    v.name, v.kind, v.surface, v.pricePerHourCents, v.dayPriceCents, v.eveningPriceCents, v.weekendDayPriceCents, v.weekendEveningPriceCents, v.eveningStartHour, JSON.stringify(v.customHourPrices), JSON.stringify(v.disabledHours), v.openHour, v.closeHour, v.image, v.panorama360, v.slotHours, v.active, p.id);
  return { pitch: pitchOut(pitch) };
}

async function deletePitch(ctx) {
  requireRole(ctx.user, 'staff');
  const p = await get('SELECT * FROM pitches WHERE id = ?', idParam(ctx.params.id));
  if (!p) throw new ApiError(404, 'Pitch not found.');
  try {
    await run('DELETE FROM pitches WHERE id = ?', p.id);
  } catch {
    await run('UPDATE pitches SET active = 0 WHERE id = ?', p.id);
  }
  return { ok: true };
}

async function pitchSlots(ctx) {
  const pitch = await get('SELECT * FROM pitches WHERE id = ? AND active = 1', idParam(ctx.params.id));
  if (!pitch) throw new ApiError(404, 'Pitch not found.');
  const staff = ctx.user && ['staff', 'admin', 'owner', 'dev'].includes(ctx.user.role);
  const includeAdmin = staff && ctx.query.get('includeAdmin') === '1';
  const date = bookingDate(ctx.query.get('date') || new Date().toISOString().slice(0, 10));
  const [booked, holds, blocks] = await Promise.all([
    all(
      `SELECT b.id, b.start_hour, b.hours, b.status, u.display_name AS user_name
       FROM bookings b LEFT JOIN users u ON u.id = b.user_id
       WHERE b.pitch_id = ? AND b.date = ? AND b.status != 'cancelled'`,
      pitch.id, date
    ),
    all("SELECT start_hour, hours FROM slot_holds WHERE pitch_id = ? AND date = ? AND status = 'HELD' AND expires_at > now()", pitch.id, date).catch(() => []),
    all('SELECT id, start_hour, end_hour, kind, reason FROM maintenance_blocks WHERE pitch_id = ? AND date = ?', pitch.id, date).catch(() => [])
  ]);
  const open = Number(pitch.open_hour ?? CLUB_HOURS.open);
  const close = Number(pitch.close_hour ?? CLUB_HOURS.close);
  const step = Math.max(1, Math.min(3, Number(pitch.slot_hours) || 1));
  const disabledSet = new Set(Array.isArray(pitch.disabled_hours) ? pitch.disabled_hours.map(Number) : []);
  const customPrices = pitch.custom_hour_prices && typeof pitch.custom_hour_prices === 'object' ? pitch.custom_hour_prices : {};
  const slots = [];
  const tier = ctx.user ? membershipTier(ctx.user.membership_tier) : null;

  for (let hour = open; hour + step <= close; hour += step) {
    const endHour = hour + step;
    let isDisabled = false;
    for (let h = hour; h < endHour; h++) {
      if (disabledSet.has(h)) isDisabled = true;
    }
    if (isDisabled && !includeAdmin) continue;

    const bookingMatch = booked.find((b) => b.start_hour < endHour && b.start_hour + b.hours > hour);
    const hasHold = holds.some((h) => h.start_hour < endHour && h.start_hour + h.hours > hour);
    const blockMatch = blocks.find((bl) => bl.start_hour < endHour && bl.end_hour > hour);
    const available = !isDisabled && !bookingMatch && !hasHold && !blockMatch;

    let subtotalCents = 0;
    const basePitchForPrice = { ...pitch, disabled_hours: [] };
    for (let h = hour; h < endHour; h++) subtotalCents += priceForHour(date, h, basePitchForPrice) ?? 1000;
    const discountCents = tier ? membershipDiscount(subtotalCents, tier.id) : 0;

    const reason = isDisabled ? 'disabled' : bookingMatch ? 'booked' : blockMatch ? 'blocked' : hasHold ? 'held' : 'open';
    slots.push({
      hour,
      endHour,
      slotHours: step,
      label: `${formatHour(hour)} - ${formatHour(endHour)}`,
      available,
      reason,
      priceCents: subtotalCents - discountCents,
      subtotalCents,
      discountPercent: tier?.discountPercent || 0,
      ...(includeAdmin ? {
        disabled: isDisabled,
        customPriceCents: customPrices[String(hour)] !== undefined ? Number(customPrices[String(hour)]) : null,
        blockId: blockMatch?.id || null,
        blockKind: blockMatch?.kind || null,
        blockReason: blockMatch?.reason || '',
        bookingId: bookingMatch?.id || null,
        bookingUser: bookingMatch?.user_name || null
      } : {})
    });
  }
  return { date, slotHours: step, pitch: pitchOut(pitch), slots };
}

async function togglePitchHourBlock(ctx) {
  requireRole(ctx.user, 'staff');
  const pitch = await get('SELECT * FROM pitches WHERE id = ?', idParam(ctx.params.id));
  if (!pitch) throw new ApiError(404, 'Pitch not found.');
  const date = bookingDate(ctx.body.date);
  const startHour = integer(ctx.body.startHour, 'Start hour', { min: 0, max: 23 });
  const endHour = integer(ctx.body.endHour ?? startHour + 1, 'End hour', { min: 1, max: 24 });
  if (endHour <= startHour) throw new ApiError(400, 'End hour must be after start hour.');
  const kind = oneOf(ctx.body.kind || 'MAINTENANCE', 'Kind', ['MAINTENANCE', 'PRIVATE_EVENT', 'WEATHER']);
  const reason = optionalText(ctx.body.reason, 'Reason', { max: 200 }) || 'Closed by Admin';

  const existing = await all(
    'SELECT id FROM maintenance_blocks WHERE pitch_id = ? AND date = ? AND start_hour < ? AND end_hour > ?',
    pitch.id, date, endHour, startHour
  );
  if (existing.length > 0) {
    for (const row of existing) await run('DELETE FROM maintenance_blocks WHERE id = ?', row.id);
    return { blocked: false, removedCount: existing.length };
  }
  const block = await get(
    `INSERT INTO maintenance_blocks (venue_id, pitch_id, date, start_hour, end_hour, kind, reason, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
    pitch.venue_id || null, pitch.id, date, startHour, endHour, kind, reason, ctx.user.id
  );
  ctx.status = 201;
  return { blocked: true, block };
}

async function createBooking(ctx) {
  const pitchId = integer(ctx.body.pitchId, 'Pitch', { min: 1 });
  const date = bookingDate(ctx.body.date);
  const startHour = integer(ctx.body.startHour, 'Start hour', { min: 0, max: 23 });
  const hours = integer(ctx.body.hours ?? 1, 'Hours', { min: 1, max: 4 });
  const note = optionalText(ctx.body.note, 'Note', { max: 300 });
  const { pitch, total: subtotal } = await getPitchBookingTotal(pitchId, date, startHour, hours);
  const tier = membershipTier(ctx.user.membership_tier);
  const discount = membershipDiscount(subtotal, ctx.user.membership_tier);
  const discountPercent = tier?.discountPercent || 0;
  const total = subtotal - discount;

  const booking = await tx(async (t) => {
    await t.get('SELECT pg_advisory_xact_lock(?)', pitch.id);
    const conflict = await t.get(`SELECT 1 FROM bookings WHERE pitch_id = ? AND date = ? AND status != 'cancelled'
      AND start_hour < ? AND start_hour + hours > ?`, pitch.id, date, startHour + hours, startHour);
    if (conflict) throw new ApiError(409, 'That time is already booked. Please pick another slot.');

    return t.get(`INSERT INTO bookings (pitch_id,user_id,date,start_hour,hours,total_cents,subtotal_cents,discount_cents,discount_percent,status,note,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?) RETURNING *`, pitch.id, ctx.user.id, date, startHour, hours, total, subtotal, discount, discountPercent, 'pending', note, new Date().toISOString());
  });
  ctx.status = 201;
  const row = await get(`SELECT b.*, p.name AS pitch_name, u.display_name AS user_name FROM bookings b
    JOIN pitches p ON p.id = b.pitch_id JOIN users u ON u.id = b.user_id WHERE b.id = ?`, booking.id);
  await sendTelegramAlert(`New booking #${row.id}\nMember: ${row.user_name}\nPitch: ${row.pitch_name}\nDate: ${row.date}\nTime: ${formatHour(row.start_hour)} - ${formatHour(row.start_hour + row.hours)}\nMember discount: ${row.discount_percent}%\nTotal: ${(row.total_cents / 100).toFixed(2)} ${process.env.CURRENCY || 'USD'}\nStatus: ${row.status}`);
  broadcastBookingAlert(row);
  return { booking: bookingOut(row) };
}

async function listBookings(ctx) {
  const staff = ['staff', 'admin', 'owner', 'dev'].includes(ctx.user.role);
  const allBookings = staff && ctx.query.get('all') === '1';
  const rows = allBookings
    ? await all(`SELECT b.*, p.name AS pitch_name, u.display_name AS user_name FROM bookings b
        JOIN pitches p ON p.id = b.pitch_id JOIN users u ON u.id = b.user_id ORDER BY b.id DESC LIMIT 300`)
    : await all(`SELECT b.*, p.name AS pitch_name, u.display_name AS user_name FROM bookings b
        JOIN pitches p ON p.id = b.pitch_id JOIN users u ON u.id = b.user_id WHERE b.user_id = ? ORDER BY b.id DESC`, ctx.user.id);
  return { bookings: rows.map(bookingOut) };
}

async function updateBooking(ctx) {
  const b = await get('SELECT * FROM bookings WHERE id = ?', idParam(ctx.params.id));
  if (!b) throw new ApiError(404, 'Booking not found.');
  const staff = ['staff', 'admin', 'owner', 'dev'].includes(ctx.user.role);
  const status = ctx.body.status !== undefined
    ? oneOf(ctx.body.status, 'Status', ['pending', 'confirmed', 'cancelled', 'completed'])
    : b.status;

  if (staff) {
    if (b.status === 'cancelled' && status !== 'cancelled') throw new ApiError(400, 'Cancelled bookings cannot be reopened.');
    const nextDate = ctx.body.date !== undefined ? text(ctx.body.date, 'Date', { max: 10 }) : b.date;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) throw new ApiError(400, 'Date must look like 2026-12-31.');
    const nextStart = ctx.body.startHour !== undefined ? integer(ctx.body.startHour, 'Start hour', { min: 0, max: 23 }) : b.start_hour;
    const nextHours = ctx.body.hours !== undefined ? integer(ctx.body.hours, 'Hours', { min: 1, max: 8 }) : b.hours;
    if (nextStart + nextHours > 24) throw new ApiError(400, 'Match end time cannot exceed 24:00.');
    const nextNote = ctx.body.note !== undefined ? optionalText(ctx.body.note, 'Note', { max: 300 }) : b.note;

    const slotChanged = nextDate !== b.date || nextStart !== b.start_hour || nextHours !== b.hours;
    if (slotChanged && status !== 'cancelled') {
      const conflict = await get(
        `SELECT id FROM bookings WHERE pitch_id = ? AND date = ? AND id != ? AND status != 'cancelled'
         AND start_hour < ? AND start_hour + hours > ?`,
        b.pitch_id, nextDate, b.id, nextStart + nextHours, nextStart
      );
      if (conflict) throw new ApiError(409, 'Another booking already uses those hours on this pitch.');
    }

    let nextTotalCents = b.total_cents;
    let nextSubtotalCents = b.subtotal_cents || b.total_cents;
    if (ctx.body.totalCents !== undefined) {
      nextTotalCents = integer(ctx.body.totalCents, 'Total price', { min: 0, max: 100_000_000 });
      nextSubtotalCents = nextTotalCents;
    } else if (slotChanged) {
      const pitch = await get('SELECT * FROM pitches WHERE id = ?', b.pitch_id);
      let calc = 0;
      for (let h = nextStart; h < nextStart + nextHours; h++) {
        calc += priceForHour(nextDate, h, pitch) ?? Number(pitch?.day_price_cents ?? 1000);
      }
      nextSubtotalCents = calc;
      nextTotalCents = Math.max(0, calc - Math.round(calc * ((b.discount_percent || 0) / 100)));
    }
    const nextBalance = Math.max(0, nextTotalCents - Number(b.deposit_cents || 0));

    await run(
      `UPDATE bookings SET date = ?, start_hour = ?, hours = ?, subtotal_cents = ?, total_cents = ?, balance_due_cents = ?, note = ?, status = ? WHERE id = ?`,
      nextDate, nextStart, nextHours, nextSubtotalCents, nextTotalCents, nextBalance, nextNote, status, b.id
    );
  } else {
    if (b.user_id !== ctx.user.id) throw new ApiError(403, 'You cannot change this booking.');
    if (status !== 'cancelled') throw new ApiError(403, 'You can only cancel your own booking.');
    if (b.status === 'completed') throw new ApiError(400, 'Completed bookings cannot be cancelled.');
    await run("UPDATE bookings SET status = 'cancelled' WHERE id = ?", b.id);
  }
  const row = await get(`SELECT b.*, p.name AS pitch_name, u.display_name AS user_name FROM bookings b
    JOIN pitches p ON p.id = b.pitch_id JOIN users u ON u.id = b.user_id WHERE b.id = ?`, b.id);
  if (b.status !== row.status) await sendTelegramAlert(`Booking #${row.id} for ${row.user_name} changed to ${row.status}.`);
  return { booking: bookingOut(row) };
}

async function deleteBooking(ctx) {
  requireRole(ctx.user, 'staff');
  const b = await get('SELECT * FROM bookings WHERE id = ?', idParam(ctx.params.id));
  if (!b) throw new ApiError(404, 'Booking not found.');
  await run('DELETE FROM bookings WHERE id = ?', b.id);
  return { ok: true };
}

export const stadiumRoutes = [
  route('GET', '/api/pitches', listPitches),
  route('POST', '/api/pitches', createPitch, 'staff'),
  route('PATCH', '/api/pitches/:id', updatePitch, 'staff'),
  route('DELETE', '/api/pitches/:id', deletePitch, 'staff'),
  route('GET', '/api/pitches/:id/slots', pitchSlots),
  route('POST', '/api/pitches/:id/hours/toggle-block', togglePitchHourBlock, 'staff'),
  route('POST', '/api/bookings', createBooking, 'user'),
  route('GET', '/api/bookings', listBookings, 'user'),
  route('PATCH', '/api/bookings/:id', updateBooking, 'user'),
  route('DELETE', '/api/bookings/:id', deleteBooking, 'staff')
];
