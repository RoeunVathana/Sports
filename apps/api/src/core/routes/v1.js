import crypto from 'node:crypto';
import { all, get, run, tx } from '../db.js';
import {
  ApiError, getPitchBookingTotal, idParam, integer, oneOf, optionalText, requireRole, route, text
} from '../lib.js';
import { membershipDiscount, membershipTier } from '../membership.js';
import { paymentGateway, postDoubleEntry } from '../payment-gateway.js';
import { notifyUser, recordAudit } from '../audit.js';
import { broadcastBookingAlert, streamBookingAlerts } from '../booking-events.js';
import { getPublicAlertSettings, getRawAlertSettings, saveAlertSettings, sendEmailMessage } from '../alert-settings.js';
import { buildKhqrPayload, getBakongSettings, saveBakongSettings } from '../bakong.js';
import { sendTelegramAlert } from '../telegram.js';

const VENUE_STATUSES = ['DRAFT', 'PENDING_REVIEW', 'CHANGES_REQUESTED', 'APPROVED', 'ACTIVE', 'SUSPENDED', 'CLOSED'];
const MATCH_STATUSES = ['DRAFT', 'SCHEDULED', 'CHECK_IN_OPEN', 'CHECKED_IN', 'IN_PROGRESS', 'FINISHED', 'COMPLETED', 'CANCELLED', 'WEATHER_CANCELLED', 'NO_SHOW', 'DISPUTED'];
const DISPUTE_STATUSES = ['OPEN', 'TRIAGED', 'INVESTIGATING', 'WAITING_FOR_CUSTOMER', 'WAITING_FOR_VENUE', 'RESOLVED', 'CLOSED'];
const BLOCK_KINDS = ['MAINTENANCE', 'PRIVATE_EVENT', 'WEATHER'];

function bookingDate(value) {
  const s = text(value, 'Date', { min: 10, max: 10 });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new ApiError(400, 'Date must be YYYY-MM-DD.');
  return s;
}

const genCode = (prefix) => `${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

async function assertSlotFree(t, pitchId, date, startHour, hours, { ignoreHoldId = null, ignoreBookingId = null } = {}) {
  const endHour = startHour + hours;
  await t.run("UPDATE slot_holds SET status = 'EXPIRED' WHERE status = 'HELD' AND expires_at <= now()");

  const pitch = await t.get('SELECT p.*, v.status AS venue_status FROM pitches p LEFT JOIN venues v ON v.id = p.venue_id WHERE p.id = ?', pitchId);
  if (!pitch || !pitch.active) throw new ApiError(404, 'Pitch not found or inactive.');
  if (pitch.venue_status && pitch.venue_status !== 'ACTIVE') {
    throw new ApiError(403, `This venue is currently ${pitch.venue_status.toLowerCase()} and not accepting bookings.`);
  }

  const block = await t.get(
    `SELECT * FROM maintenance_blocks WHERE pitch_id = ? AND date = ? AND start_hour < ? AND end_hour > ? LIMIT 1`,
    pitchId, date, endHour, startHour
  );
  if (block) throw new ApiError(409, `Slot unavailable due to ${block.kind.toLowerCase()}: ${block.reason || 'blocked by venue'}.`);

  const bookingConflict = await t.get(
    `SELECT id FROM bookings WHERE pitch_id = ? AND date = ? AND status != 'cancelled'
      AND start_hour < ? AND start_hour + hours > ? ${ignoreBookingId ? 'AND id != ?' : ''} LIMIT 1`,
    ...(ignoreBookingId ? [pitchId, date, endHour, startHour, ignoreBookingId] : [pitchId, date, endHour, startHour])
  );
  if (bookingConflict) throw new ApiError(409, 'That time slot is already booked. Please choose another slot.');

  const holdConflict = await t.get(
    `SELECT id FROM slot_holds WHERE pitch_id = ? AND date = ? AND status = 'HELD' AND expires_at > now()
      AND start_hour < ? AND start_hour + hours > ? ${ignoreHoldId ? 'AND id != ?' : ''} LIMIT 1`,
    ...(ignoreHoldId ? [pitchId, date, endHour, startHour, ignoreHoldId] : [pitchId, date, endHour, startHour])
  );
  if (holdConflict) throw new ApiError(409, 'Another player is currently holding this slot. Please try again shortly.');

  return pitch;
}

/* ----------------------------- Customer Venues ---------------------------- */

async function listVenues(ctx) {
  const staff = ctx.user && ['staff', 'admin', 'owner', 'dev'].includes(ctx.user.role);
  const showAll = staff && ctx.query.get('all') === '1';
  const venues = await all(`SELECT * FROM venues ${showAll ? '' : "WHERE status = 'ACTIVE'"} ORDER BY id DESC`);
  const pitches = await all('SELECT * FROM pitches WHERE active = 1 ORDER BY id DESC');
  return {
    venues: venues.map((v) => ({
      ...v,
      pitches: pitches.filter((p) => p.venue_id === v.id)
    }))
  };
}

async function getVenue(ctx) {
  const venue = await get('SELECT * FROM venues WHERE id = ?', idParam(ctx.params.id));
  if (!venue) throw new ApiError(404, 'Venue not found.');
  const pitches = await all('SELECT * FROM pitches WHERE venue_id = ? AND active = 1 ORDER BY id DESC', venue.id);
  return { venue: { ...venue, pitches } };
}

/* ------------------------ 10-Min Holds & Bookings ------------------------- */

async function createHold(ctx) {
  const pitchId = integer(ctx.body.pitchId, 'Pitch', { min: 1 });
  const date = bookingDate(ctx.body.date);
  const startHour = integer(ctx.body.startHour, 'Start hour', { min: 0, max: 23 });
  const hours = integer(ctx.body.hours ?? 1, 'Hours', { min: 1, max: 4 });

  const { total: subtotal } = await getPitchBookingTotal(pitchId, date, startHour, hours);
  const discount = membershipDiscount(subtotal, ctx.user.membership_tier);
  const priceCents = subtotal - discount;

  const hold = await tx(async (t) => {
    await t.get('SELECT pg_advisory_xact_lock(?)', pitchId);
    await assertSlotFree(t, pitchId, date, startHour, hours);
    const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();
    return t.get(
      `INSERT INTO slot_holds (pitch_id, user_id, date, start_hour, hours, buffer_minutes, price_cents, status, expires_at)
       VALUES (?, ?, ?, ?, ?, 15, ?, 'HELD', ?) RETURNING *`,
      pitchId, ctx.user.id, date, startHour, hours, priceCents, expiresAt
    );
  });

  ctx.status = 201;
  return { hold };
}

/* ------------------------ Booking Discount Engine ------------------------- */

async function computeBookingPricing({ pitchId, date, startHour, hours, user, couponCode, paymentMode = 'FULL' }) {
  const { pitch, total: subtotalCents } = await getPitchBookingTotal(pitchId, date, startHour, hours);
  const tier = user ? membershipTier(user.membership_tier) : null;
  const memberPercent = tier?.discountPercent || 0;
  const memberDiscountCents = user ? membershipDiscount(subtotalCents, user.membership_tier) : 0;

  // Automatic Multi-Hour Bundle Discount: 2h = 5% off, 3h+ = 10% off
  const multiHourPercent = hours >= 3 ? 10 : hours === 2 ? 5 : 0;
  const afterMember = Math.max(0, subtotalCents - memberDiscountCents);
  const multiHourDiscountCents = Math.round(afterMember * (multiHourPercent / 100));
  const afterBundle = Math.max(0, afterMember - multiHourDiscountCents);

  let coupon = null;
  let couponDiscountCents = 0;
  const rawCode = String(couponCode || '').trim().toUpperCase();
  if (rawCode) {
    const row = await get('SELECT * FROM coupons WHERE UPPER(code) = ?', rawCode);
    if (!row || !row.active) throw new ApiError(404, `Promo code "${rawCode}" is invalid or inactive.`);
    if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) {
      throw new ApiError(400, `Promo code "${rawCode}" has expired.`);
    }
    if (row.used_count >= row.max_uses) {
      throw new ApiError(400, `Promo code "${rawCode}" has reached its redemption limit.`);
    }
    if (hours < row.min_hours) {
      throw new ApiError(400, `Promo code "${rawCode}" requires at least ${row.min_hours} hour(s).`);
    }
    if (subtotalCents < row.min_subtotal_cents) {
      throw new ApiError(400, `Promo code "${rawCode}" requires a minimum subtotal of $${(row.min_subtotal_cents / 100).toFixed(2)}.`);
    }
    coupon = row;
    couponDiscountCents = row.kind === 'FIXED'
      ? Math.min(afterBundle, row.value)
      : Math.min(afterBundle, Math.round(afterBundle * (row.value / 100)));
  }

  const totalDiscountCents = memberDiscountCents + multiHourDiscountCents + couponDiscountCents;
  const totalCents = Math.max(0, subtotalCents - totalDiscountCents);
  const effectiveDiscountPercent = subtotalCents > 0 ? Math.round((totalDiscountCents / subtotalCents) * 100) : 0;
  const amountDueNow = paymentMode === 'DEPOSIT' ? Math.ceil(totalCents * 0.3) : totalCents;
  const balanceDue = Math.max(0, totalCents - amountDueNow);

  return {
    pitch,
    subtotalCents,
    memberPercent,
    memberDiscountCents,
    multiHourPercent,
    multiHourDiscountCents,
    coupon: coupon ? { id: coupon.id, code: coupon.code, title: coupon.title, kind: coupon.kind, value: coupon.value } : null,
    couponDiscountCents,
    totalDiscountCents,
    effectiveDiscountPercent,
    totalCents,
    amountDueNow,
    balanceDue
  };
}

async function quoteBooking(ctx) {
  const pitchId = integer(ctx.body.pitchId, 'Pitch', { min: 1 });
  const date = bookingDate(ctx.body.date);
  const startHour = integer(ctx.body.startHour, 'Start hour', { min: 0, max: 23 });
  const hours = integer(ctx.body.hours ?? 1, 'Hours', { min: 1, max: 4 });
  const paymentMode = oneOf(ctx.body.paymentMode || 'FULL', 'Payment mode', ['FULL', 'DEPOSIT']);
  const couponCode = optionalText(ctx.body.couponCode, 'Coupon code', { max: 40 });
  const quote = await computeBookingPricing({ pitchId, date, startHour, hours, user: ctx.user, couponCode, paymentMode });
  return { quote };
}

async function createBookingV1(ctx) {
  const holdId = ctx.body.holdId ? String(ctx.body.holdId).trim() : null;
  const paymentMode = oneOf(ctx.body.paymentMode || 'FULL', 'Payment mode', ['FULL', 'DEPOSIT']);
  const note = optionalText(ctx.body.note, 'Note', { max: 300 });
  const teamId = ctx.body.teamId ? integer(ctx.body.teamId, 'Team', { min: 1 }) : null;
  const couponCode = optionalText(ctx.body.couponCode, 'Coupon code', { max: 40 });
  const idempotencyKey = optionalText(ctx.body.idempotencyKey, 'Idempotency key', { max: 120 }) || crypto.randomUUID();

  // Idempotent replay check
  const existingPay = await get('SELECT * FROM payments WHERE idempotency_key = ?', idempotencyKey);
  if (existingPay && existingPay.booking_id) {
    const existingBooking = await get('SELECT * FROM bookings WHERE id = ?', existingPay.booking_id);
    return { booking: existingBooking, payment: existingPay, idempotent: true };
  }

  let pitchId, date, startHour, hours;
  if (holdId) {
    const h = await get("SELECT * FROM slot_holds WHERE id = ? AND user_id = ? AND status = 'HELD' AND expires_at > now()", holdId, ctx.user.id);
    if (!h) throw new ApiError(409, 'Slot hold has expired or is invalid. Please select a slot again.');
    pitchId = h.pitch_id;
    date = h.date;
    startHour = h.start_hour;
    hours = h.hours;
  } else {
    pitchId = integer(ctx.body.pitchId, 'Pitch', { min: 1 });
    date = bookingDate(ctx.body.date);
    startHour = integer(ctx.body.startHour, 'Start hour', { min: 0, max: 23 });
    hours = integer(ctx.body.hours ?? 1, 'Hours', { min: 1, max: 4 });
  }

  // Server always computes final price + member, multi-hour, and coupon discounts
  const pricing = await computeBookingPricing({
    pitchId, date, startHour, hours, user: ctx.user, couponCode, paymentMode
  });
  const {
    pitch, subtotalCents: subtotal, totalDiscountCents: discount,
    effectiveDiscountPercent, totalCents: total, amountDueNow, balanceDue,
    coupon, couponDiscountCents
  } = pricing;
  const currency = process.env.CURRENCY || 'USD';

  const gw = await paymentGateway.initiate({ amountCents: amountDueNow, currency, idempotencyKey });

  const result = await tx(async (t) => {
    await t.get('SELECT pg_advisory_xact_lock(?)', pitch.id);
    await assertSlotFree(t, pitch.id, date, startHour, hours, { ignoreHoldId: holdId });

    if (coupon) {
      const consumed = await t.get(
        'UPDATE coupons SET used_count = used_count + 1 WHERE id = ? AND active = true AND used_count < max_uses RETURNING id',
        coupon.id
      );
      if (!consumed) throw new ApiError(409, `Promo code "${coupon.code}" is no longer available.`);
    }

    const bookingCode = genCode('S9V9');
    const booking = await t.get(
      `INSERT INTO bookings (pitch_id, user_id, date, start_hour, hours, total_cents, subtotal_cents, discount_cents, discount_percent, status, note, created_at, booking_code, buffer_minutes, deposit_cents, balance_due_cents, coupon_code, coupon_discount_cents)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?, ?, ?, 15, ?, ?, ?, ?) RETURNING *`,
      pitch.id, ctx.user.id, date, startHour, hours, total, subtotal, discount, effectiveDiscountPercent,
      note, new Date().toISOString(), bookingCode, amountDueNow, balanceDue, coupon?.code || null, couponDiscountCents
    );

    if (holdId) {
      await t.run("UPDATE slot_holds SET status = 'CONVERTED' WHERE id = ?", holdId);
    }

    const payment = await t.get(
      `INSERT INTO payments (booking_id, user_id, provider, gateway_ref, idempotency_key, amount_cents, currency, mode, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
      booking.id, ctx.user.id, gw.provider, gw.gatewayRef, idempotencyKey, amountDueNow, currency, paymentMode, gw.status
    );

    // Double-entry ledger posting
    await postDoubleEntry(t, {
      refType: 'booking_payment',
      refId: payment.id,
      debitAccount: 'gateway_clearing',
      creditAccount: 'venue_booking_revenue',
      amountCents: amountDueNow,
      currency,
      note: `Booking ${bookingCode} (${paymentMode})`
    });

    const inviteCode = genCode('MATCH');
    const match = await t.get(
      `INSERT INTO matches (booking_id, team_id, captain_id, title, date, start_hour, hours, status, invite_code, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'SCHEDULED', ?, ?) RETURNING *`,
      booking.id, teamId, ctx.user.id, note || `${pitch.name} 9v9 Match`, date, startHour, hours, inviteCode, note
    );
    await t.run(
      `INSERT INTO match_rsvps (match_id, user_id, status) VALUES (?, ?, 'ACCEPTED') ON CONFLICT DO NOTHING`,
      match.id, ctx.user.id
    );

    await notifyUser({
      userId: ctx.user.id,
      eventType: 'booking.confirmed',
      dedupeKey: `booking-confirmed-${booking.id}`,
      title: `Booking ${bookingCode} Confirmed`,
      body: `${pitch.name} on ${date} at ${startHour}:00 (${hours}h). Show QR code ${bookingCode} at check-in.`
    }, t);

    await recordAudit({
      actor: ctx.user,
      ip: ctx.ip,
      entityType: 'booking',
      entityId: booking.id,
      action: 'booking.created',
      after: { bookingCode, pitchId: pitch.id, date, startHour, hours, total, paymentMode, amountDueNow }
    }, t);

    return { booking, payment, match, pitchName: pitch.name };
  });

  const customerName = ctx.user.display_name || ctx.user.username || 'Member';
  broadcastBookingAlert({
    ...result.booking,
    pitchName: result.pitchName,
    customerName
  });
  sendTelegramAlert(
    `🏟️ New Stadium Booking #${result.booking.id} (${result.booking.booking_code || ''})\n` +
    `Member: ${customerName}\n` +
    `Pitch: ${result.pitchName}\n` +
    `Date: ${result.booking.date} · ${result.booking.start_hour}:00 (${result.booking.hours}h)\n` +
    `Total: $${(Number(result.booking.total_cents || 0) / 100).toFixed(2)}\n` +
    `Status: ${result.booking.status}`
  ).catch(() => {});

  ctx.status = 201;
  return result;
}

async function rescheduleBooking(ctx) {
  const id = idParam(ctx.params.id);
  const date = bookingDate(ctx.body.date);
  const startHour = integer(ctx.body.startHour, 'Start hour', { min: 0, max: 23 });
  const hours = integer(ctx.body.hours ?? 1, 'Hours', { min: 1, max: 4 });

  const updated = await tx(async (t) => {
    const existing = await t.get('SELECT * FROM bookings WHERE id = ?', id);
    if (!existing) throw new ApiError(404, 'Booking not found.');
    const staff = ['staff', 'admin', 'owner', 'dev'].includes(ctx.user.role);
    if (existing.user_id !== ctx.user.id && !staff) throw new ApiError(403, 'Not allowed.');
    if (existing.status === 'cancelled' || existing.status === 'completed') {
      throw new ApiError(400, 'Cannot reschedule a cancelled or completed booking.');
    }

    await t.get('SELECT pg_advisory_xact_lock(?)', existing.pitch_id);
    // Reserve / verify new slot BEFORE releasing old slot
    await assertSlotFree(t, existing.pitch_id, date, startHour, hours, { ignoreBookingId: existing.id });

    const next = await t.get(
      'UPDATE bookings SET date = ?, start_hour = ?, hours = ? WHERE id = ? RETURNING *',
      date, startHour, hours, existing.id
    );
    await t.run('UPDATE matches SET date = ?, start_hour = ?, hours = ?, updated_at = now() WHERE booking_id = ?', date, startHour, hours, existing.id);

    await recordAudit({
      actor: ctx.user, ip: ctx.ip, entityType: 'booking', entityId: existing.id, action: 'booking.rescheduled',
      before: { date: existing.date, startHour: existing.start_hour, hours: existing.hours },
      after: { date, startHour, hours }
    }, t);
    return next;
  });

  return { booking: updated };
}

/* ------------------------- Matches & RSVP Lifecycle ----------------------- */

async function listMatches(ctx) {
  const matches = await all(
    `SELECT m.*, b.booking_code, b.total_cents, b.balance_due_cents, b.checked_in_at, p.name AS pitch_name
     FROM matches m
     LEFT JOIN bookings b ON b.id = m.booking_id
     LEFT JOIN pitches p ON p.id = b.pitch_id
     ORDER BY m.id DESC LIMIT 50`
  );
  const rsvps = await all('SELECT * FROM match_rsvps ORDER BY id DESC');
  return {
    matches: matches.map((m) => ({
      ...m,
      rsvps: rsvps.filter((r) => r.match_id === m.id)
    }))
  };
}

async function rsvpMatch(ctx) {
  const matchId = idParam(ctx.params.id);
  const status = oneOf(ctx.body.status, 'RSVP status', ['ACCEPTED', 'DECLINED', 'LATE']);
  const match = await get('SELECT id FROM matches WHERE id = ?', matchId);
  if (!match) throw new ApiError(404, 'Match not found.');

  const row = await get(
    `INSERT INTO match_rsvps (match_id, user_id, status, updated_at)
     VALUES (?, ?, ?, now())
     ON CONFLICT (match_id, user_id) DO UPDATE SET status = EXCLUDED.status, updated_at = now()
     RETURNING *`,
    matchId, ctx.user.id, status
  );
  return { rsvp: row };
}

async function updateMatchStatus(ctx) {
  requireRole(ctx.user, 'staff');
  const matchId = idParam(ctx.params.id);
  const status = oneOf(ctx.body.status, 'Match status', MATCH_STATUSES);
  const prev = await get('SELECT * FROM matches WHERE id = ?', matchId);
  if (!prev) throw new ApiError(404, 'Match not found.');

  const next = await get('UPDATE matches SET status = ?, updated_at = now() WHERE id = ? RETURNING *', status, matchId);
  await recordAudit({
    actor: ctx.user, ip: ctx.ip, entityType: 'match', entityId: matchId, action: 'match.status_changed',
    before: { status: prev.status }, after: { status }
  });
  return { match: next };
}

/* --------------------- Staff Check-In & Maintenance ----------------------- */

async function staffToday(ctx) {
  requireRole(ctx.user, 'staff');
  const date = ctx.query.get('date') || new Date().toISOString().slice(0, 10);
  const [pitches, bookings, blocks, holds] = await Promise.all([
    all('SELECT * FROM pitches WHERE active = 1 ORDER BY id DESC'),
    all(`SELECT b.*, p.name AS pitch_name, u.display_name AS user_name
         FROM bookings b JOIN pitches p ON p.id = b.pitch_id JOIN users u ON u.id = b.user_id
         WHERE b.date = ? ORDER BY b.id DESC`, date),
    all('SELECT * FROM maintenance_blocks WHERE date = ? ORDER BY id DESC', date),
    all("SELECT * FROM slot_holds WHERE date = ? AND status = 'HELD' AND expires_at > now() ORDER BY id DESC", date)
  ]);
  return { date, pitches, bookings, blocks, holds };
}

async function staffCheckIn(ctx) {
  requireRole(ctx.user, 'staff');
  const code = optionalText(ctx.body.bookingCode, 'Booking code', { max: 40 });
  const bookingId = ctx.body.bookingId ? integer(ctx.body.bookingId, 'Booking ID', { min: 1 }) : null;
  const collected = integer(ctx.body.balanceCollectedCents ?? 0, 'Balance collected', { min: 0 });
  const notes = optionalText(ctx.body.notes, 'Notes', { max: 300 });

  const out = await tx(async (t) => {
    const b = code
      ? await t.get('SELECT * FROM bookings WHERE booking_code = ?', code)
      : await t.get('SELECT * FROM bookings WHERE id = ?', bookingId);
    if (!b) throw new ApiError(404, 'Booking not found for that QR / ID.');
    if (b.status === 'cancelled') throw new ApiError(400, 'Cannot check in a cancelled booking.');

    const nextBalance = Math.max(0, (b.balance_due_cents || 0) - collected);
    const updated = await t.get(
      `UPDATE bookings SET status = 'confirmed', balance_due_cents = ?, checked_in_at = now() WHERE id = ? RETURNING *`,
      nextBalance, b.id
    );
    await t.run("UPDATE matches SET status = 'CHECKED_IN', updated_at = now() WHERE booking_id = ?", b.id);

    const checkIn = await t.get(
      `INSERT INTO check_ins (booking_id, staff_id, qr_code, balance_collected_cents, notes)
       VALUES (?, ?, ?, ?, ?) RETURNING *`,
      b.id, ctx.user.id, b.booking_code || `BOOKING-${b.id}`, collected, notes
    );

    if (collected > 0) {
      await postDoubleEntry(t, {
        refType: 'checkin_balance',
        refId: checkIn.id,
        debitAccount: 'venue_cash_drawer',
        creditAccount: 'venue_booking_revenue',
        amountCents: collected,
        note: `Check-in balance for ${b.booking_code || b.id}`
      });
    }

    await recordAudit({
      actor: ctx.user, ip: ctx.ip, entityType: 'booking', entityId: b.id, action: 'checkin.completed',
      before: { status: b.status, balanceDue: b.balance_due_cents },
      after: { status: 'confirmed', checkedIn: true, balanceDue: nextBalance, collected }
    }, t);

    return { booking: updated, checkIn };
  });

  ctx.status = 201;
  return out;
}

async function createMaintenanceBlock(ctx) {
  requireRole(ctx.user, 'staff');
  const pitchId = idParam(ctx.params.id);
  const date = bookingDate(ctx.body.date);
  const startHour = integer(ctx.body.startHour, 'Start hour', { min: 0, max: 23 });
  const endHour = integer(ctx.body.endHour, 'End hour', { min: 1, max: 24 });
  if (endHour <= startHour) throw new ApiError(400, 'End hour must be after start hour.');
  const kind = oneOf(ctx.body.kind || 'MAINTENANCE', 'Block kind', BLOCK_KINDS);
  const reason = optionalText(ctx.body.reason, 'Reason', { max: 200 });

  const pitch = await get('SELECT * FROM pitches WHERE id = ?', pitchId);
  if (!pitch) throw new ApiError(404, 'Pitch not found.');

  const block = await get(
    `INSERT INTO maintenance_blocks (venue_id, pitch_id, date, start_hour, end_hour, kind, reason, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
    pitch.venue_id, pitchId, date, startHour, endHour, kind, reason, ctx.user.id
  );

  await recordAudit({
    actor: ctx.user, ip: ctx.ip, entityType: 'maintenance_block', entityId: block.id, action: 'maintenance.created',
    after: { pitchId, date, startHour, endHour, kind, reason }
  });
  ctx.status = 201;
  return { block };
}

/* ------------------ Admin Metrics, Venues, Disputes, Approvals ------------ */

async function adminDashboardMetrics(ctx) {
  requireRole(ctx.user, 'staff');
  const today = new Date().toISOString().slice(0, 10);
  const [
    venues, activeVenues, suspendedVenues, pendingVenues, activePitches,
    todayBookings, liveMatches, unpaid, pendingRefunds, preparingOrders,
    lowStock, openDisputes, failedPayments, ledgerTotals
  ] = await Promise.all([
    get('SELECT COUNT(*) AS n FROM venues'),
    get("SELECT COUNT(*) AS n FROM venues WHERE status = 'ACTIVE'"),
    get("SELECT COUNT(*) AS n FROM venues WHERE status = 'SUSPENDED'"),
    get("SELECT COUNT(*) AS n FROM venues WHERE status = 'PENDING_REVIEW'"),
    get('SELECT COUNT(*) AS n FROM pitches WHERE active = 1'),
    get("SELECT COUNT(*) AS n FROM bookings WHERE date = ? AND status != 'cancelled'", today),
    get("SELECT COUNT(*) AS n FROM matches WHERE status IN ('CHECKED_IN','IN_PROGRESS')"),
    get("SELECT COALESCE(SUM(balance_due_cents),0) AS n FROM bookings WHERE status != 'cancelled'"),
    get("SELECT COUNT(*) AS n FROM refunds WHERE status = 'PENDING_APPROVAL'"),
    get("SELECT COUNT(*) AS n FROM orders WHERE status IN ('pending','paid')"),
    get('SELECT COUNT(*) AS n FROM products WHERE active = 1 AND stock <= 5'),
    get("SELECT COUNT(*) AS n FROM disputes WHERE status NOT IN ('RESOLVED','CLOSED')"),
    get("SELECT COUNT(*) AS n FROM payments WHERE status = 'FAILED'"),
    get("SELECT COALESCE(SUM(CASE WHEN direction='DEBIT' THEN amount_cents ELSE 0 END),0) AS debits, COALESCE(SUM(CASE WHEN direction='CREDIT' THEN amount_cents ELSE 0 END),0) AS credits FROM ledger_entries")
  ]);

  return {
    metrics: {
      totalVenues: venues.n,
      activeVenues: activeVenues.n,
      suspendedVenues: suspendedVenues.n,
      pendingVenueApprovals: pendingVenues.n,
      activePitches: activePitches.n,
      todayBookings: todayBookings.n,
      liveMatches: liveMatches.n,
      unpaidBalancesCents: unpaid.n,
      pendingRefunds: pendingRefunds.n,
      shopOrdersPreparing: preparingOrders.n,
      lowStockProducts: lowStock.n,
      openDisputes: openDisputes.n,
      failedPayments: failedPayments.n,
      ledgerDebitsCents: ledgerTotals.debits,
      ledgerCreditsCents: ledgerTotals.credits
    }
  };
}

async function createVenue(ctx) {
  requireRole(ctx.user, 'admin');
  const name = text(ctx.body.name, 'Venue name', { min: 2, max: 120 });
  const city = optionalText(ctx.body.city, 'City', { max: 80 }) || 'Phnom Penh';
  const address = optionalText(ctx.body.address, 'Address', { max: 250 });
  const phone = optionalText(ctx.body.phone, 'Phone', { max: 40 }) || '+855 16 212 268';
  const timezone = optionalText(ctx.body.timezone, 'Timezone', { max: 60 }) || 'Asia/Phnom_Penh';
  const currency = optionalText(ctx.body.currency, 'Currency', { max: 10 }) || (process.env.CURRENCY || 'USD');
  const status = oneOf(ctx.body.status || 'ACTIVE', 'Venue status', VENUE_STATUSES);
  const rating = Math.max(1, Math.min(5, Number(ctx.body.rating ?? 4.9) || 4.9));
  const facilities = Array.isArray(ctx.body.facilities)
    ? ctx.body.facilities.map((f) => String(f).trim()).filter(Boolean)
    : String(ctx.body.facilities || '').split(',').map((f) => f.trim()).filter(Boolean);
  const rules = optionalText(ctx.body.rules, 'Rules', { max: 500 });
  const cancellationPolicy = optionalText(ctx.body.cancellationPolicy, 'Cancellation policy', { max: 500 });
  const emergencyContact = optionalText(ctx.body.emergencyContact, 'Emergency contact', { max: 200 });

  const baseSlug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'venue';
  const slug = `${baseSlug}-${Date.now().toString(36).slice(-4)}`;

  const venue = await get(
    `INSERT INTO venues (name, slug, city, address, timezone, currency, phone, status, rating, facilities, rules, cancellation_policy, emergency_contact, owner_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?::jsonb, ?, ?, ?, ?) RETURNING *`,
    name, slug, city, address, timezone, currency, phone, status, rating,
    JSON.stringify(facilities), rules, cancellationPolicy, emergencyContact, ctx.user.id
  );
  await recordAudit({
    actor: ctx.user, ip: ctx.ip, entityType: 'venue', entityId: venue.id, action: 'venue.created',
    after: { name, city, status }
  });
  ctx.status = 201;
  return { venue };
}

async function updateVenue(ctx) {
  requireRole(ctx.user, 'admin');
  const id = idParam(ctx.params.id);
  const prev = await get('SELECT * FROM venues WHERE id = ?', id);
  if (!prev) throw new ApiError(404, 'Venue not found.');

  const name = ctx.body.name !== undefined ? text(ctx.body.name, 'Venue name', { min: 2, max: 120 }) : prev.name;
  const city = ctx.body.city !== undefined ? (optionalText(ctx.body.city, 'City', { max: 80 }) || prev.city) : prev.city;
  const address = ctx.body.address !== undefined ? optionalText(ctx.body.address, 'Address', { max: 250 }) : prev.address;
  const phone = ctx.body.phone !== undefined ? optionalText(ctx.body.phone, 'Phone', { max: 40 }) : prev.phone;
  const timezone = ctx.body.timezone !== undefined ? (optionalText(ctx.body.timezone, 'Timezone', { max: 60 }) || prev.timezone) : prev.timezone;
  const status = ctx.body.status !== undefined ? oneOf(ctx.body.status, 'Venue status', VENUE_STATUSES) : prev.status;
  const rating = ctx.body.rating !== undefined ? Math.max(1, Math.min(5, Number(ctx.body.rating) || 4.9)) : prev.rating;
  const facilities = ctx.body.facilities !== undefined
    ? (Array.isArray(ctx.body.facilities)
        ? ctx.body.facilities.map((f) => String(f).trim()).filter(Boolean)
        : String(ctx.body.facilities || '').split(',').map((f) => f.trim()).filter(Boolean))
    : (prev.facilities || []);
  const rules = ctx.body.rules !== undefined ? optionalText(ctx.body.rules, 'Rules', { max: 500 }) : prev.rules;
  const cancellationPolicy = ctx.body.cancellationPolicy !== undefined ? optionalText(ctx.body.cancellationPolicy, 'Cancellation policy', { max: 500 }) : prev.cancellation_policy;
  const emergencyContact = ctx.body.emergencyContact !== undefined ? optionalText(ctx.body.emergencyContact, 'Emergency contact', { max: 200 }) : prev.emergency_contact;

  const venue = await get(
    `UPDATE venues SET name=?, city=?, address=?, phone=?, timezone=?, status=?, rating=?, facilities=?::jsonb, rules=?, cancellation_policy=?, emergency_contact=?, updated_at=now()
     WHERE id=? RETURNING *`,
    name, city, address, phone, timezone, status, rating, JSON.stringify(facilities), rules, cancellationPolicy, emergencyContact, id
  );
  await recordAudit({
    actor: ctx.user, ip: ctx.ip, entityType: 'venue', entityId: id, action: 'venue.updated',
    before: { name: prev.name, city: prev.city, status: prev.status },
    after: { name, city, status }
  });
  return { venue };
}

async function deleteVenue(ctx) {
  requireRole(ctx.user, 'admin');
  const id = idParam(ctx.params.id);
  const prev = await get('SELECT * FROM venues WHERE id = ?', id);
  if (!prev) throw new ApiError(404, 'Venue not found.');
  await tx(async (t) => {
    await t.run('UPDATE pitches SET venue_id = NULL WHERE venue_id = ?', id);
    await t.run('DELETE FROM venues WHERE id = ?', id);
  });
  await recordAudit({
    actor: ctx.user, ip: ctx.ip, entityType: 'venue', entityId: id, action: 'venue.deleted',
    before: { name: prev.name, city: prev.city }
  });
  return { ok: true };
}

async function updateVenueStatus(ctx) {
  requireRole(ctx.user, 'admin');
  const id = idParam(ctx.params.id);
  const status = oneOf(ctx.body.status, 'Venue status', VENUE_STATUSES);
  const reason = optionalText(ctx.body.reason, 'Reason', { max: 300 });
  const prev = await get('SELECT * FROM venues WHERE id = ?', id);
  if (!prev) throw new ApiError(404, 'Venue not found.');

  const venue = await get('UPDATE venues SET status = ?, updated_at = now() WHERE id = ? RETURNING *', status, id);
  await recordAudit({
    actor: ctx.user, ip: ctx.ip, entityType: 'venue', entityId: id, action: 'venue.status_changed',
    before: { status: prev.status }, after: { status }, reason
  });
  return { venue };
}

async function createDispute(ctx) {
  const category = text(ctx.body.category, 'Category', { max: 60 });
  const summary = text(ctx.body.summary, 'Summary', { min: 5, max: 1000 });
  const bookingId = ctx.body.bookingId ? integer(ctx.body.bookingId, 'Booking ID', { min: 1 }) : null;
  const priority = oneOf(ctx.body.priority || 'MEDIUM', 'Priority', ['LOW', 'MEDIUM', 'HIGH', 'URGENT']);

  const dispute = await get(
    `INSERT INTO disputes (booking_id, user_id, category, priority, summary)
     VALUES (?, ?, ?, ?, ?) RETURNING *`,
    bookingId, ctx.user.id, category, priority, summary
  );
  await recordAudit({
    actor: ctx.user, ip: ctx.ip, entityType: 'dispute', entityId: dispute.id, action: 'dispute.opened',
    after: { category, priority, bookingId }
  });
  ctx.status = 201;
  return { dispute };
}

async function listDisputes(ctx) {
  requireRole(ctx.user, 'staff');
  const disputes = await all(
    `SELECT d.*, u.display_name AS user_name FROM disputes d JOIN users u ON u.id = d.user_id ORDER BY d.id DESC LIMIT 100`
  );
  return { disputes };
}

async function transitionDispute(ctx) {
  requireRole(ctx.user, 'staff');
  const id = idParam(ctx.params.id);
  const status = oneOf(ctx.body.status, 'Dispute status', DISPUTE_STATUSES);
  const resolution = optionalText(ctx.body.resolution, 'Resolution', { max: 1000 });
  const prev = await get('SELECT * FROM disputes WHERE id = ?', id);
  if (!prev) throw new ApiError(404, 'Dispute not found.');

  const dispute = await get(
    'UPDATE disputes SET status = ?, resolution = COALESCE(NULLIF(?, \'\'), resolution), assigned_to = ?, updated_at = now() WHERE id = ? RETURNING *',
    status, resolution, ctx.user.id, id
  );
  await recordAudit({
    actor: ctx.user, ip: ctx.ip, entityType: 'dispute', entityId: id, action: 'dispute.transitioned',
    before: { status: prev.status }, after: { status, resolution }
  });
  return { dispute };
}

async function updateDispute(ctx) {
  requireRole(ctx.user, 'staff');
  const id = idParam(ctx.params.id);
  const prev = await get('SELECT * FROM disputes WHERE id = ?', id);
  if (!prev) throw new ApiError(404, 'Dispute not found.');
  const category = ctx.body.category !== undefined ? text(ctx.body.category, 'Category', { max: 60 }) : prev.category;
  const priority = ctx.body.priority !== undefined ? oneOf(ctx.body.priority, 'Priority', ['LOW', 'NORMAL', 'HIGH', 'URGENT']) : prev.priority;
  const summary = ctx.body.summary !== undefined ? text(ctx.body.summary, 'Summary', { max: 1000 }) : prev.summary;
  const resolution = ctx.body.resolution !== undefined ? optionalText(ctx.body.resolution, 'Resolution', { max: 1000 }) : prev.resolution;
  const status = ctx.body.status !== undefined ? oneOf(ctx.body.status, 'Dispute status', DISPUTE_STATUSES) : prev.status;

  const dispute = await get(
    'UPDATE disputes SET category=?, priority=?, summary=?, resolution=?, status=?, updated_at=now() WHERE id=? RETURNING *',
    category, priority, summary, resolution, status, id
  );
  await recordAudit({ actor: ctx.user, ip: ctx.ip, entityType: 'dispute', entityId: id, action: 'dispute.updated', after: { category, priority, status } });
  return { dispute };
}

async function deleteDispute(ctx) {
  requireRole(ctx.user, 'staff');
  const id = idParam(ctx.params.id);
  const prev = await get('SELECT * FROM disputes WHERE id = ?', id);
  if (!prev) throw new ApiError(404, 'Dispute not found.');
  await run('DELETE FROM disputes WHERE id = ?', id);
  await recordAudit({ actor: ctx.user, ip: ctx.ip, entityType: 'dispute', entityId: id, action: 'dispute.deleted', before: { category: prev.category, summary: prev.summary } });
  return { ok: true };
}

async function deleteMaintenanceBlock(ctx) {
  requireRole(ctx.user, 'staff');
  const id = idParam(ctx.params.id);
  const prev = await get('SELECT * FROM maintenance_blocks WHERE id = ?', id);
  if (!prev) throw new ApiError(404, 'Maintenance block not found.');
  await run('DELETE FROM maintenance_blocks WHERE id = ?', id);
  await recordAudit({ actor: ctx.user, ip: ctx.ip, entityType: 'maintenance_block', entityId: id, action: 'maintenance.deleted', before: { date: prev.date, kind: prev.kind } });
  return { ok: true };
}

async function deleteApproval(ctx) {
  requireRole(ctx.user, 'admin');
  const id = idParam(ctx.params.id);
  const prev = await get('SELECT * FROM approval_requests WHERE id = ?', id);
  if (!prev) throw new ApiError(404, 'Approval request not found.');
  await run('DELETE FROM approval_requests WHERE id = ?', id);
  await recordAudit({ actor: ctx.user, ip: ctx.ip, entityType: 'approval_request', entityId: id, action: 'approval.deleted', before: { actionType: prev.action_type, status: prev.status } });
  return { ok: true };
}

async function createLedgerAdjustment(ctx) {
  requireRole(ctx.user, 'admin');
  const debitAccount = text(ctx.body.debitAccount || 'cash:adjustment', 'Debit account', { max: 80 });
  const creditAccount = text(ctx.body.creditAccount || 'revenue:adjustment', 'Credit account', { max: 80 });
  const amountCents = integer(ctx.body.amountCents, 'Amount', { min: 1, max: 100_000_000 });
  const note = text(ctx.body.note, 'Reason / Note', { min: 2, max: 240 });
  const txGroup = crypto.randomUUID();
  await tx(async (t) => {
    await t.run(
      'INSERT INTO ledger_entries (tx_group, ref_type, ref_id, account, direction, amount_cents, note) VALUES (?, ?, ?, ?, ?, ?, ?)',
      txGroup, 'adjustment', String(ctx.user.id), debitAccount, 'DEBIT', amountCents, note
    );
    await t.run(
      'INSERT INTO ledger_entries (tx_group, ref_type, ref_id, account, direction, amount_cents, note) VALUES (?, ?, ?, ?, ?, ?, ?)',
      txGroup, 'adjustment', String(ctx.user.id), creditAccount, 'CREDIT', amountCents, note
    );
  });
  await recordAudit({ actor: ctx.user, ip: ctx.ip, entityType: 'ledger', entityId: txGroup, action: 'ledger.adjustment', after: { debitAccount, creditAccount, amountCents, note } });
  ctx.status = 201;
  return { ok: true, txGroup };
}

async function listApprovals(ctx) {
  requireRole(ctx.user, 'admin');
  const approvals = await all(
    `SELECT a.*, m.display_name AS maker_name, c.display_name AS checker_name
     FROM approval_requests a
     JOIN users m ON m.id = a.maker_id
     LEFT JOIN users c ON c.id = a.checker_id
     ORDER BY a.id DESC LIMIT 100`
  );
  return { approvals };
}

async function createApproval(ctx) {
  requireRole(ctx.user, 'admin');
  const actionType = text(ctx.body.actionType, 'Action type', { max: 80 });
  const entityType = text(ctx.body.entityType, 'Entity type', { max: 60 });
  const entityId = text(String(ctx.body.entityId ?? ''), 'Entity ID', { max: 80 });
  const reason = text(ctx.body.reason, 'Reason', { min: 3, max: 400 });
  const payload = ctx.body.payload && typeof ctx.body.payload === 'object' ? ctx.body.payload : {};

  const approval = await get(
    `INSERT INTO approval_requests (action_type, entity_type, entity_id, payload, reason, maker_id)
     VALUES (?, ?, ?, ?::jsonb, ?, ?) RETURNING *`,
    actionType, entityType, entityId, JSON.stringify(payload), reason, ctx.user.id
  );
  await recordAudit({
    actor: ctx.user, ip: ctx.ip, entityType: 'approval_request', entityId: approval.id, action: 'approval.requested',
    after: { actionType, entityType, entityId, reason }
  });
  ctx.status = 201;
  return { approval };
}

async function decideApproval(ctx) {
  requireRole(ctx.user, 'admin');
  const id = idParam(ctx.params.id);
  const decision = oneOf(ctx.body.decision, 'Decision', ['APPROVED', 'REJECTED']);

  const reqRow = await get('SELECT * FROM approval_requests WHERE id = ?', id);
  if (!reqRow) throw new ApiError(404, 'Approval request not found.');
  if (reqRow.status !== 'PENDING') throw new ApiError(400, 'Approval request already decided.');
  if (Number(reqRow.maker_id) === Number(ctx.user.id)) {
    throw new ApiError(403, 'Maker-checker policy: you cannot approve or reject your own request.');
  }

  const approval = await get(
    'UPDATE approval_requests SET status = ?, checker_id = ?, decided_at = now() WHERE id = ? RETURNING *',
    decision, ctx.user.id, id
  );
  await recordAudit({
    actor: ctx.user, ip: ctx.ip, entityType: 'approval_request', entityId: id, action: `approval.${decision.toLowerCase()}`,
    before: { status: 'PENDING' }, after: { status: decision, checkerId: ctx.user.id }
  });
  return { approval };
}

async function listLedger(ctx) {
  requireRole(ctx.user, 'admin');
  const [entries, summary] = await Promise.all([
    all('SELECT * FROM ledger_entries ORDER BY id DESC LIMIT 100'),
    get("SELECT COALESCE(SUM(CASE WHEN direction='DEBIT' THEN amount_cents ELSE 0 END),0) AS debits, COALESCE(SUM(CASE WHEN direction='CREDIT' THEN amount_cents ELSE 0 END),0) AS credits FROM ledger_entries")
  ]);
  const grossCents = summary.credits;
  const commissionCents = Math.round(grossCents * 0.1);
  return {
    entries,
    summary: {
      totalDebitsCents: summary.debits,
      totalCreditsCents: summary.credits,
      balanced: summary.debits === summary.credits,
      platformCommissionCents: commissionCents,
      netVenuePayoutCents: Math.max(0, grossCents - commissionCents)
    }
  };
}

async function listAuditLogs(ctx) {
  requireRole(ctx.user, 'admin');
  const logs = await all(
    `SELECT a.*, u.display_name AS actor_name FROM audit_events a LEFT JOIN users u ON u.id = a.actor_id ORDER BY a.id DESC LIMIT 100`
  );
  return { logs };
}

async function listNotifications(ctx) {
  const notifications = await all(
    'SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 30',
    ctx.user.id
  );
  return { notifications };
}

async function listTournaments() {
  const tournaments = await all('SELECT * FROM tournaments ORDER BY id DESC');
  return { tournaments };
}

async function createTournament(ctx) {
  requireRole(ctx.user, 'staff');
  const name = text(ctx.body.name, 'Tournament name', { max: 100 });
  const season = optionalText(ctx.body.season, 'Season', { max: 40 }) || 'Knockout Stage';
  const format = optionalText(ctx.body.format, 'Format', { max: 40 }) || '9v9';
  const bracket = ctx.body.bracket;
  if (!bracket || typeof bracket !== 'object') throw new ApiError(400, 'Bracket payload is required.');
  const tournament = await get(
    `INSERT INTO tournaments (name, season, format, status, bracket) VALUES (?, ?, ?, 'ACTIVE', ?::jsonb) RETURNING *`,
    name, season, format, JSON.stringify(bracket)
  );
  await recordAudit({ actor: ctx.user, ip: ctx.ip, entityType: 'tournament', entityId: tournament.id, action: 'tournament.created', after: { name, format } });
  ctx.status = 201;
  return { tournament };
}

async function updateTournament(ctx) {
  requireRole(ctx.user, 'staff');
  const id = idParam(ctx.params.id);
  const existing = await get('SELECT * FROM tournaments WHERE id = ?', id);
  if (!existing) throw new ApiError(404, 'Tournament not found.');
  const name = ctx.body.name !== undefined ? text(ctx.body.name, 'Tournament name', { max: 100 }) : existing.name;
  const season = ctx.body.season !== undefined ? optionalText(ctx.body.season, 'Season', { max: 40 }) : existing.season;
  const format = ctx.body.format !== undefined ? (optionalText(ctx.body.format, 'Format', { max: 40 }) || existing.format) : existing.format;
  const bracket = ctx.body.bracket && typeof ctx.body.bracket === 'object' ? ctx.body.bracket : existing.bracket;

  const tournament = await get(
    'UPDATE tournaments SET name = ?, season = ?, format = ?, bracket = ?::jsonb, updated_at = now() WHERE id = ? RETURNING *',
    name, season, format, JSON.stringify(bracket), id
  );
  await recordAudit({ actor: ctx.user, ip: ctx.ip, entityType: 'tournament', entityId: id, action: 'tournament.updated', after: { name, format } });
  return { tournament };
}

async function deleteTournament(ctx) {
  requireRole(ctx.user, 'staff');
  const id = idParam(ctx.params.id);
  const existing = await get('SELECT * FROM tournaments WHERE id = ?', id);
  if (!existing) throw new ApiError(404, 'Tournament not found.');
  await run('DELETE FROM tournaments WHERE id = ?', id);
  await recordAudit({ actor: ctx.user, ip: ctx.ip, entityType: 'tournament', entityId: id, action: 'tournament.deleted', before: { name: existing.name, format: existing.format } });
  return { ok: true };
}

/* ------------------------ Friendly Match Results -------------------------- */

async function listFriendlyResults() {
  const results = await all('SELECT * FROM friendly_results ORDER BY id DESC LIMIT 100');
  return { results };
}

async function createFriendlyResult(ctx) {
  requireRole(ctx.user, 'staff');
  const homeTeam = text(ctx.body.homeTeam, 'Home team', { max: 80 });
  const awayTeam = text(ctx.body.awayTeam, 'Away team', { max: 80 });
  const homeLogo = optionalText(ctx.body.homeLogo, 'Home logo', { max: 500 }) || '⚡';
  const awayLogo = optionalText(ctx.body.awayLogo, 'Away logo', { max: 500 }) || '🦁';
  const homeScore = integer(ctx.body.homeScore ?? 0, 'Home score', { min: 0, max: 99 });
  const awayScore = integer(ctx.body.awayScore ?? 0, 'Away score', { min: 0, max: 99 });
  const format = oneOf(ctx.body.format || '9v9', 'Format', ['5v5', '7v7', '9v9', '11v11']);
  const pitchName = optionalText(ctx.body.pitchName, 'Pitch name', { max: 80 }) || 'Sunny Stadium 9v9';
  const matchDate = optionalText(ctx.body.matchDate, 'Match date', { max: 20 }) || new Date().toISOString().slice(0, 10);
  const matchTime = optionalText(ctx.body.matchTime, 'Match time', { max: 20 }) || '19:00';
  const status = oneOf(ctx.body.status || 'FT', 'Status', ['FT', 'LIVE', 'UPCOMING']);
  const scorers = optionalText(ctx.body.scorers, 'Scorers', { max: 300 });
  const mvp = optionalText(ctx.body.mvp, 'MVP', { max: 80 });

  const result = await get(
    `INSERT INTO friendly_results (home_team, home_logo, home_score, away_team, away_logo, away_score, format, pitch_name, match_date, match_time, status, scorers, mvp)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
    homeTeam, homeLogo, homeScore, awayTeam, awayLogo, awayScore, format, pitchName, matchDate, matchTime, status, scorers, mvp
  );
  await recordAudit({ actor: ctx.user, ip: ctx.ip, entityType: 'friendly_result', entityId: result.id, action: 'friendly.created', after: { homeTeam, awayTeam, homeScore, awayScore, status } });
  ctx.status = 201;
  return { result };
}

async function updateFriendlyResult(ctx) {
  requireRole(ctx.user, 'staff');
  const id = idParam(ctx.params.id);
  const prev = await get('SELECT * FROM friendly_results WHERE id = ?', id);
  if (!prev) throw new ApiError(404, 'Friendly match result not found.');

  const homeTeam = ctx.body.homeTeam !== undefined ? text(ctx.body.homeTeam, 'Home team', { max: 80 }) : prev.home_team;
  const awayTeam = ctx.body.awayTeam !== undefined ? text(ctx.body.awayTeam, 'Away team', { max: 80 }) : prev.away_team;
  const homeLogo = ctx.body.homeLogo !== undefined ? (optionalText(ctx.body.homeLogo, 'Home logo', { max: 500 }) || '⚡') : prev.home_logo;
  const awayLogo = ctx.body.awayLogo !== undefined ? (optionalText(ctx.body.awayLogo, 'Away logo', { max: 500 }) || '🦁') : prev.away_logo;
  const homeScore = ctx.body.homeScore !== undefined ? integer(ctx.body.homeScore, 'Home score', { min: 0, max: 99 }) : prev.home_score;
  const awayScore = ctx.body.awayScore !== undefined ? integer(ctx.body.awayScore, 'Away score', { min: 0, max: 99 }) : prev.away_score;
  const format = ctx.body.format !== undefined ? oneOf(ctx.body.format, 'Format', ['5v5', '7v7', '9v9', '11v11']) : prev.format;
  const pitchName = ctx.body.pitchName !== undefined ? (optionalText(ctx.body.pitchName, 'Pitch name', { max: 80 }) || prev.pitch_name) : prev.pitch_name;
  const matchDate = ctx.body.matchDate !== undefined ? (optionalText(ctx.body.matchDate, 'Match date', { max: 20 }) || prev.match_date) : prev.match_date;
  const matchTime = ctx.body.matchTime !== undefined ? (optionalText(ctx.body.matchTime, 'Match time', { max: 20 }) || prev.match_time) : prev.match_time;
  const status = ctx.body.status !== undefined ? oneOf(ctx.body.status, 'Status', ['FT', 'LIVE', 'UPCOMING']) : prev.status;
  const scorers = ctx.body.scorers !== undefined ? optionalText(ctx.body.scorers, 'Scorers', { max: 300 }) : prev.scorers;
  const mvp = ctx.body.mvp !== undefined ? optionalText(ctx.body.mvp, 'MVP', { max: 80 }) : prev.mvp;

  const result = await get(
    `UPDATE friendly_results SET home_team=?, home_logo=?, home_score=?, away_team=?, away_logo=?, away_score=?, format=?, pitch_name=?, match_date=?, match_time=?, status=?, scorers=?, mvp=?
     WHERE id=? RETURNING *`,
    homeTeam, homeLogo, homeScore, awayTeam, awayLogo, awayScore, format, pitchName, matchDate, matchTime, status, scorers, mvp, id
  );
  await recordAudit({ actor: ctx.user, ip: ctx.ip, entityType: 'friendly_result', entityId: id, action: 'friendly.updated', after: { homeTeam, awayTeam, homeScore, awayScore, status } });
  return { result };
}

async function deleteFriendlyResult(ctx) {
  requireRole(ctx.user, 'staff');
  const id = idParam(ctx.params.id);
  const prev = await get('SELECT * FROM friendly_results WHERE id = ?', id);
  if (!prev) throw new ApiError(404, 'Friendly match result not found.');
  await run('DELETE FROM friendly_results WHERE id = ?', id);
  await recordAudit({ actor: ctx.user, ip: ctx.ip, entityType: 'friendly_result', entityId: id, action: 'friendly.deleted', before: { homeTeam: prev.home_team, awayTeam: prev.away_team } });
  return { ok: true };
}

/* ------------------------ Booking Promo Coupons --------------------------- */

async function listPublicCoupons() {
  const coupons = await all(
    `SELECT id, code, title, kind, value, min_hours, min_subtotal_cents, max_uses, used_count, expires_at
     FROM coupons WHERE active = true AND used_count < max_uses AND (expires_at IS NULL OR expires_at > now())
     ORDER BY id DESC`
  );
  return { coupons };
}

async function listAdminCoupons(ctx) {
  requireRole(ctx.user, 'staff');
  const coupons = await all('SELECT * FROM coupons ORDER BY id DESC');
  return { coupons };
}

async function createAdminCoupon(ctx) {
  requireRole(ctx.user, 'staff');
  const code = text(ctx.body.code, 'Promo code', { min: 3, max: 32 }).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (code.length < 3) throw new ApiError(400, 'Promo code must be at least 3 letters/numbers.');
  const title = text(ctx.body.title, 'Title', { max: 120 });
  const kind = oneOf(ctx.body.kind || 'PERCENT', 'Discount type', ['PERCENT', 'FIXED']);
  const value = integer(ctx.body.value, 'Discount value', { min: 1, max: kind === 'PERCENT' ? 80 : 100_000 });
  const minHours = integer(ctx.body.minHours ?? 1, 'Min hours', { min: 1, max: 4 });
  const minSubtotalCents = integer(ctx.body.minSubtotalCents ?? 0, 'Min subtotal', { min: 0, max: 100_000_000 });
  const maxUses = integer(ctx.body.maxUses ?? 500, 'Max uses', { min: 1, max: 1_000_000 });
  const expiresAt = ctx.body.expiresAt ? new Date(ctx.body.expiresAt).toISOString() : null;

  if (await get('SELECT 1 FROM coupons WHERE UPPER(code) = ?', code)) {
    throw new ApiError(409, `Promo code "${code}" already exists.`);
  }
  const coupon = await get(
    `INSERT INTO coupons (code, title, kind, value, min_hours, min_subtotal_cents, max_uses, expires_at, active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, true) RETURNING *`,
    code, title, kind, value, minHours, minSubtotalCents, maxUses, expiresAt
  );
  await recordAudit({ actor: ctx.user, ip: ctx.ip, entityType: 'coupon', entityId: coupon.id, action: 'coupon.created', after: { code, kind, value } });
  ctx.status = 201;
  return { coupon };
}

async function updateAdminCoupon(ctx) {
  requireRole(ctx.user, 'staff');
  const id = idParam(ctx.params.id);
  const prev = await get('SELECT * FROM coupons WHERE id = ?', id);
  if (!prev) throw new ApiError(404, 'Promo code not found.');
  const title = ctx.body.title !== undefined ? text(ctx.body.title, 'Title', { max: 120 }) : prev.title;
  const kind = ctx.body.kind !== undefined ? oneOf(ctx.body.kind, 'Discount type', ['PERCENT', 'FIXED']) : prev.kind;
  const value = ctx.body.value !== undefined ? integer(ctx.body.value, 'Discount value', { min: 1, max: kind === 'PERCENT' ? 80 : 100_000 }) : prev.value;
  const minHours = ctx.body.minHours !== undefined ? integer(ctx.body.minHours, 'Min hours', { min: 1, max: 4 }) : prev.min_hours;
  const maxUses = ctx.body.maxUses !== undefined ? integer(ctx.body.maxUses, 'Max uses', { min: 1, max: 1_000_000 }) : prev.max_uses;
  const active = ctx.body.active !== undefined ? Boolean(ctx.body.active) : prev.active;

  const coupon = await get(
    'UPDATE coupons SET title=?, kind=?, value=?, min_hours=?, max_uses=?, active=? WHERE id=? RETURNING *',
    title, kind, value, minHours, maxUses, active, id
  );
  await recordAudit({ actor: ctx.user, ip: ctx.ip, entityType: 'coupon', entityId: id, action: 'coupon.updated', after: { title, kind, value, active } });
  return { coupon };
}

async function deleteAdminCoupon(ctx) {
  requireRole(ctx.user, 'staff');
  const id = idParam(ctx.params.id);
  const prev = await get('SELECT * FROM coupons WHERE id = ?', id);
  if (!prev) throw new ApiError(404, 'Promo code not found.');
  await run('DELETE FROM coupons WHERE id = ?', id);
  await recordAudit({ actor: ctx.user, ip: ctx.ip, entityType: 'coupon', entityId: id, action: 'coupon.deleted', before: { code: prev.code } });
  return { ok: true };
}

/* ------------------------ Admin Reports & Export -------------------------- */

async function getAdminReports(ctx) {
  requireRole(ctx.user, 'staff');
  const from = String(ctx.query.get('from') || '').trim();
  const to = String(ctx.query.get('to') || '').trim();

  const bWhere = [];
  const bArgs = [];
  if (/^\d{4}-\d{2}-\d{2}$/.test(from)) { bWhere.push('b.date >= ?'); bArgs.push(from); }
  if (/^\d{4}-\d{2}-\d{2}$/.test(to)) { bWhere.push('b.date <= ?'); bArgs.push(to); }

  const oWhere = [];
  const oArgs = [];
  if (/^\d{4}-\d{2}-\d{2}$/.test(from)) { oWhere.push('substring(o.created_at, 1, 10) >= ?'); oArgs.push(from); }
  if (/^\d{4}-\d{2}-\d{2}$/.test(to)) { oWhere.push('substring(o.created_at, 1, 10) <= ?'); oArgs.push(to); }

  const [bookings, orders, ledger] = await Promise.all([
    all(
      `SELECT b.*, p.name AS pitch_name, u.display_name AS user_name
       FROM bookings b
       JOIN pitches p ON p.id = b.pitch_id
       JOIN users u ON u.id = b.user_id
       ${bWhere.length ? 'WHERE ' + bWhere.join(' AND ') : ''}
       ORDER BY b.id DESC LIMIT 300`,
      ...bArgs
    ),
    all(
      `SELECT o.*, u.display_name AS user_name
       FROM orders o
       JOIN users u ON u.id = o.user_id
       ${oWhere.length ? 'WHERE ' + oWhere.join(' AND ') : ''}
       ORDER BY o.id DESC LIMIT 300`,
      ...oArgs
    ),
    all('SELECT * FROM ledger_entries ORDER BY id DESC LIMIT 200')
  ]);

  const activeBookings = bookings.filter((b) => b.status !== 'cancelled');
  const activeOrders = orders.filter((o) => o.status !== 'cancelled');
  const bookingRevenueCents = activeBookings.reduce((s, b) => s + Number(b.total_cents || 0), 0);
  const shopRevenueCents = activeOrders.reduce((s, o) => s + Number(o.total_cents || 0), 0);
  const totalDiscountsCents = activeBookings.reduce((s, b) => s + Number(b.discount_cents || 0), 0)
    + activeOrders.reduce((s, o) => s + Number(o.discount_cents || 0), 0);
  const unpaidBalanceCents = activeBookings.reduce((s, b) => s + Number(b.balance_due_cents || 0), 0);
  const totalRevenueCents = bookingRevenueCents + shopRevenueCents;
  const platformCommissionCents = Math.round(totalRevenueCents * 0.1);
  const netVenuePayoutCents = Math.max(0, totalRevenueCents - platformCommissionCents);

  await recordAudit({
    actor: ctx.user,
    ip: ctx.ip,
    entityType: 'report',
    entityId: 'summary',
    action: 'report.generated',
    after: { from: from || 'ALL', to: to || 'ALL', bookings: bookings.length, orders: orders.length }
  });

  return {
    period: { from: from || null, to: to || null },
    kpis: {
      totalRevenueCents,
      bookingRevenueCents,
      shopRevenueCents,
      totalDiscountsCents,
      unpaidBalanceCents,
      platformCommissionCents,
      netVenuePayoutCents,
      totalBookings: bookings.length,
      confirmedBookings: bookings.filter((b) => b.status === 'confirmed').length,
      cancelledBookings: bookings.filter((b) => b.status === 'cancelled').length,
      totalOrders: orders.length
    },
    bookings,
    orders,
    ledger
  };
}

/* --------------------- Community Feed & Match Finder Chat ----------------- */

const POST_KINDS = ['FIND_MATCH', 'FIND_PLAYERS', 'GENERAL', 'RECAP'];
const CHAT_CHANNELS = ['find-match', 'find-players', 'general'];

function safePostImage(value, fallback = '') {
  if (value === undefined) return fallback;
  const img = optionalText(value, 'Image', { max: 850_000 });
  if (!img) return '';
  if (img.startsWith('data:')) {
    if (!/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(img)) {
      throw new ApiError(400, 'Upload a JPEG, PNG or WebP image.');
    }
    return img;
  }
  return img.slice(0, 500);
}

async function hydratePosts(rows, viewerId = null) {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const placeholders = ids.map(() => '?').join(',');
  const [likes, joins, comments] = await Promise.all([
    all(`SELECT post_id, user_id FROM community_post_likes WHERE post_id IN (${placeholders})`, ...ids),
    all(
      `SELECT j.post_id, j.user_id, j.note, j.created_at, u.display_name, u.username
       FROM community_post_joins j JOIN users u ON u.id = j.user_id
       WHERE j.post_id IN (${placeholders}) ORDER BY j.created_at ASC`,
      ...ids
    ),
    all(
      `SELECT c.id, c.post_id, c.user_id, c.body, c.created_at, u.display_name, u.username, u.role
       FROM community_post_comments c JOIN users u ON u.id = c.user_id
       WHERE c.post_id IN (${placeholders}) ORDER BY c.id ASC`,
      ...ids
    )
  ]);

  return rows.map((p) => {
    const pLikes = likes.filter((l) => Number(l.post_id) === Number(p.id));
    const pJoins = joins.filter((j) => Number(j.post_id) === Number(p.id));
    const pComments = comments.filter((c) => Number(c.post_id) === Number(p.id));
    return {
      id: p.id,
      userId: p.user_id,
      authorName: p.author_name,
      authorUsername: p.author_username,
      authorRole: p.author_role,
      teamId: p.team_id || null,
      teamName: p.team_name || null,
      teamLogo: p.team_logo || null,
      kind: p.kind,
      title: p.title,
      body: p.body,
      image: p.image || '',
      format: p.format,
      matchDate: p.match_date,
      matchTime: p.match_time,
      location: p.location,
      skillLevel: p.skill_level,
      spotsNeeded: p.spots_needed,
      status: p.status,
      createdAt: p.created_at,
      likeCount: pLikes.length,
      likedByMe: viewerId ? pLikes.some((l) => Number(l.user_id) === Number(viewerId)) : false,
      joins: pJoins.map((j) => ({
        userId: j.user_id,
        displayName: j.display_name,
        username: j.username,
        note: j.note,
        createdAt: j.created_at
      })),
      joinedByMe: viewerId ? pJoins.some((j) => Number(j.user_id) === Number(viewerId)) : false,
      comments: pComments.map((c) => ({
        id: c.id,
        userId: c.user_id,
        authorName: c.display_name,
        authorUsername: c.username,
        authorRole: c.role,
        body: c.body,
        createdAt: c.created_at
      }))
    };
  });
}

async function listCommunityPosts(ctx) {
  const kind = String(ctx.query.get('kind') || '').trim().toUpperCase();
  const q = String(ctx.query.get('q') || '').trim();
  const where = [];
  const args = [];
  if (POST_KINDS.includes(kind)) { where.push('p.kind = ?'); args.push(kind); }
  if (q) {
    where.push('(p.title ILIKE ? OR p.body ILIKE ? OR p.location ILIKE ? OR u.display_name ILIKE ?)');
    args.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
  }
  const rows = await all(
    `SELECT p.*, u.display_name AS author_name, u.username AS author_username, u.role AS author_role,
            t.name AS team_name, t.logo AS team_logo
     FROM community_posts p
     JOIN users u ON u.id = p.user_id
     LEFT JOIN teams t ON t.id = p.team_id
     ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
     ORDER BY p.id DESC LIMIT 120`,
    ...args
  );
  return { posts: await hydratePosts(rows, ctx.user?.id) };
}

async function createCommunityPost(ctx) {
  const kind = oneOf(ctx.body.kind || 'FIND_MATCH', 'Post type', POST_KINDS);
  const title = text(ctx.body.title, 'Title', { min: 2, max: 140 });
  const body = optionalText(ctx.body.body, 'Message', { max: 1500 });
  const image = safePostImage(ctx.body.image, '');
  const teamId = ctx.body.teamId ? integer(ctx.body.teamId, 'Team', { min: 1 }) : null;
  const format = optionalText(ctx.body.format, 'Format', { max: 30 }) || '9v9';
  const matchDate = optionalText(ctx.body.matchDate, 'Match date', { max: 20 });
  const matchTime = optionalText(ctx.body.matchTime, 'Match time', { max: 20 });
  const location = optionalText(ctx.body.location, 'Location', { max: 120 }) || 'Sunny Stadium 9v9 · Phnom Penh';
  const skillLevel = optionalText(ctx.body.skillLevel, 'Skill level', { max: 30 }) || 'Friendly';
  const spotsNeeded = integer(ctx.body.spotsNeeded ?? 1, 'Spots needed', { min: 1, max: 30 });

  const inserted = await get(
    `INSERT INTO community_posts (user_id, team_id, kind, title, body, image, format, match_date, match_time, location, skill_level, spots_needed)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
    ctx.user.id, teamId, kind, title, body, image, format, matchDate, matchTime, location, skillLevel, spotsNeeded
  );
  const row = await get(
    `SELECT p.*, u.display_name AS author_name, u.username AS author_username, u.role AS author_role,
            t.name AS team_name, t.logo AS team_logo
     FROM community_posts p
     JOIN users u ON u.id = p.user_id
     LEFT JOIN teams t ON t.id = p.team_id
     WHERE p.id = ?`,
    inserted.id
  );
  const [post] = await hydratePosts([row], ctx.user.id);
  ctx.status = 201;
  return { post };
}

async function updateCommunityPost(ctx) {
  const id = idParam(ctx.params.id);
  const existing = await get('SELECT * FROM community_posts WHERE id = ?', id);
  if (!existing) throw new ApiError(404, 'Post not found.');
  const isStaff = ['staff', 'admin', 'owner', 'dev'].includes(ctx.user.role);
  if (Number(existing.user_id) !== Number(ctx.user.id) && !isStaff) {
    throw new ApiError(403, 'You can only edit your own post.');
  }
  const kind = ctx.body.kind !== undefined ? oneOf(ctx.body.kind, 'Post type', POST_KINDS) : existing.kind;
  const title = ctx.body.title !== undefined ? text(ctx.body.title, 'Title', { min: 2, max: 140 }) : existing.title;
  const body = ctx.body.body !== undefined ? optionalText(ctx.body.body, 'Message', { max: 1500 }) : existing.body;
  const image = safePostImage(ctx.body.image, existing.image);
  const format = ctx.body.format !== undefined ? (optionalText(ctx.body.format, 'Format', { max: 30 }) || existing.format) : existing.format;
  const matchDate = ctx.body.matchDate !== undefined ? optionalText(ctx.body.matchDate, 'Match date', { max: 20 }) : existing.match_date;
  const matchTime = ctx.body.matchTime !== undefined ? optionalText(ctx.body.matchTime, 'Match time', { max: 20 }) : existing.match_time;
  const location = ctx.body.location !== undefined ? optionalText(ctx.body.location, 'Location', { max: 120 }) : existing.location;
  const skillLevel = ctx.body.skillLevel !== undefined ? optionalText(ctx.body.skillLevel, 'Skill level', { max: 30 }) : existing.skill_level;
  const spotsNeeded = ctx.body.spotsNeeded !== undefined ? integer(ctx.body.spotsNeeded, 'Spots needed', { min: 1, max: 30 }) : existing.spots_needed;
  const status = ctx.body.status !== undefined ? oneOf(ctx.body.status, 'Status', ['OPEN', 'FILLED']) : existing.status;

  await run(
    `UPDATE community_posts SET kind=?, title=?, body=?, image=?, format=?, match_date=?, match_time=?, location=?, skill_level=?, spots_needed=?, status=? WHERE id=?`,
    kind, title, body, image, format, matchDate, matchTime, location, skillLevel, spotsNeeded, status, id
  );
  const row = await get(
    `SELECT p.*, u.display_name AS author_name, u.username AS author_username, u.role AS author_role,
            t.name AS team_name, t.logo AS team_logo
     FROM community_posts p
     JOIN users u ON u.id = p.user_id
     LEFT JOIN teams t ON t.id = p.team_id
     WHERE p.id = ?`,
    id
  );
  const [post] = await hydratePosts([row], ctx.user.id);
  return { post };
}

async function deleteCommunityPost(ctx) {
  const id = idParam(ctx.params.id);
  const existing = await get('SELECT * FROM community_posts WHERE id = ?', id);
  if (!existing) throw new ApiError(404, 'Post not found.');
  const isStaff = ['staff', 'admin', 'owner', 'dev'].includes(ctx.user.role);
  if (Number(existing.user_id) !== Number(ctx.user.id) && !isStaff) {
    throw new ApiError(403, 'You can only delete your own post.');
  }
  await run('DELETE FROM community_posts WHERE id = ?', id);
  return { ok: true };
}

async function toggleCommunityPostLike(ctx) {
  const postId = idParam(ctx.params.id);
  if (!await get('SELECT id FROM community_posts WHERE id = ?', postId)) throw new ApiError(404, 'Post not found.');
  const exists = await get('SELECT 1 FROM community_post_likes WHERE post_id = ? AND user_id = ?', postId, ctx.user.id);
  if (exists) {
    await run('DELETE FROM community_post_likes WHERE post_id = ? AND user_id = ?', postId, ctx.user.id);
  } else {
    await run('INSERT INTO community_post_likes (post_id, user_id) VALUES (?, ?) ON CONFLICT DO NOTHING', postId, ctx.user.id);
  }
  const { n } = await get('SELECT COUNT(*)::int AS n FROM community_post_likes WHERE post_id = ?', postId);
  return { liked: !exists, likeCount: n };
}

async function toggleCommunityPostJoin(ctx) {
  const postId = idParam(ctx.params.id);
  const post = await get('SELECT * FROM community_posts WHERE id = ?', postId);
  if (!post) throw new ApiError(404, 'Post not found.');
  const note = optionalText(ctx.body?.note, 'Note', { max: 120 });
  const exists = await get('SELECT 1 FROM community_post_joins WHERE post_id = ? AND user_id = ?', postId, ctx.user.id);
  if (exists) {
    await run('DELETE FROM community_post_joins WHERE post_id = ? AND user_id = ?', postId, ctx.user.id);
  } else {
    await run('INSERT INTO community_post_joins (post_id, user_id, note) VALUES (?, ?, ?) ON CONFLICT DO NOTHING', postId, ctx.user.id, note);
  }
  const { n } = await get('SELECT COUNT(*)::int AS n FROM community_post_joins WHERE post_id = ?', postId);
  const nextStatus = n >= Number(post.spots_needed || 1) ? 'FILLED' : 'OPEN';
  await run('UPDATE community_posts SET status = ? WHERE id = ?', nextStatus, postId);
  return { joined: !exists, joinCount: n, status: nextStatus };
}

async function addCommunityPostComment(ctx) {
  const postId = idParam(ctx.params.id);
  if (!await get('SELECT id FROM community_posts WHERE id = ?', postId)) throw new ApiError(404, 'Post not found.');
  const body = text(ctx.body.body, 'Comment', { min: 1, max: 600 });
  const created = await get(
    'INSERT INTO community_post_comments (post_id, user_id, body) VALUES (?, ?, ?) RETURNING *',
    postId, ctx.user.id, body
  );
  ctx.status = 201;
  return {
    comment: {
      id: created.id,
      userId: ctx.user.id,
      authorName: ctx.user.display_name,
      authorUsername: ctx.user.username,
      authorRole: ctx.user.role,
      body: created.body,
      createdAt: created.created_at
    }
  };
}

async function deleteCommunityComment(ctx) {
  const id = idParam(ctx.params.id);
  const existing = await get('SELECT * FROM community_post_comments WHERE id = ?', id);
  if (!existing) throw new ApiError(404, 'Comment not found.');
  const isStaff = ['staff', 'admin', 'owner', 'dev'].includes(ctx.user.role);
  if (Number(existing.user_id) !== Number(ctx.user.id) && !isStaff) {
    throw new ApiError(403, 'You can only delete your own comment.');
  }
  await run('DELETE FROM community_post_comments WHERE id = ?', id);
  return { ok: true };
}

const chatSubscribers = new Map(); // channel -> Set<Response>

function broadcastChat(channel, eventName, payload) {
  const subs = chatSubscribers.get(channel);
  if (!subs?.size) return;
  const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of subs) {
    try { res.write(frame); } catch { /* closed */ }
  }
}

async function streamCommunityChat(ctx) {
  const channel = oneOf(ctx.query.get('channel') || 'find-match', 'Channel', CHAT_CHANNELS);
  const { res, req } = ctx;
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no'
  });
  res.flushHeaders?.();

  let subs = chatSubscribers.get(channel);
  if (!subs) {
    subs = new Set();
    chatSubscribers.set(channel, subs);
  }
  subs.add(res);

  res.write(`event: connected\ndata: ${JSON.stringify({ channel, onlineCount: subs.size })}\n\n`);
  broadcastChat(channel, 'presence', { onlineCount: subs.size });

  const heartbeat = setInterval(() => {
    try { res.write(': ping\n\n'); } catch { /* ignore */ }
  }, 25_000);

  req.on('close', () => {
    clearInterval(heartbeat);
    subs.delete(res);
    broadcastChat(channel, 'presence', { onlineCount: subs.size });
  });
}

async function listCommunityChat(ctx) {
  const channel = oneOf(ctx.query.get('channel') || 'find-match', 'Channel', CHAT_CHANNELS);
  const rows = await all(
    `SELECT m.id, m.channel, m.user_id, m.body, m.match_tag, m.created_at,
            u.display_name AS author_name, u.username AS author_username, u.role AS author_role
     FROM community_chat_messages m
     JOIN users u ON u.id = m.user_id
     WHERE m.channel = ?
     ORDER BY m.id DESC LIMIT 80`,
    channel
  );
  return {
    channel,
    messages: rows.reverse().map((m) => ({
      id: m.id,
      channel: m.channel,
      userId: m.user_id,
      authorName: m.author_name,
      authorUsername: m.author_username,
      authorRole: m.author_role,
      body: m.body,
      matchTag: m.match_tag || '',
      createdAt: m.created_at
    }))
  };
}

async function sendCommunityChat(ctx) {
  const channel = oneOf(ctx.body.channel || 'find-match', 'Channel', CHAT_CHANNELS);
  const body = text(ctx.body.body, 'Message', { min: 1, max: 600 });
  const matchTag = optionalText(ctx.body.matchTag, 'Match tag', { max: 60 });
  const created = await get(
    'INSERT INTO community_chat_messages (channel, user_id, body, match_tag) VALUES (?, ?, ?, ?) RETURNING *',
    channel, ctx.user.id, body, matchTag
  );
  const message = {
    id: created.id,
    channel: created.channel,
    userId: ctx.user.id,
    authorName: ctx.user.display_name,
    authorUsername: ctx.user.username,
    authorRole: ctx.user.role,
    body: created.body,
    matchTag: created.match_tag || '',
    createdAt: created.created_at
  };
  broadcastChat(channel, 'message', { message });
  ctx.status = 201;
  return { message };
}

async function deleteCommunityChat(ctx) {
  const id = idParam(ctx.params.id);
  const existing = await get('SELECT * FROM community_chat_messages WHERE id = ?', id);
  if (!existing) throw new ApiError(404, 'Message not found.');
  const isStaff = ['staff', 'admin', 'owner', 'dev'].includes(ctx.user.role);
  if (Number(existing.user_id) !== Number(ctx.user.id) && !isStaff) {
    throw new ApiError(403, 'You can only delete your own message.');
  }
  await run('DELETE FROM community_chat_messages WHERE id = ?', id);
  broadcastChat(existing.channel, 'delete', { id });
  return { ok: true };
}

/* --------------------- Site Hero Background Cover ------------------------- */

const DEFAULT_HERO_COVER = '/assets/stadium-hero.jpg';

function coverResponse(rawVal) {
  const val = String(rawVal || '');
  const isRemoved = val === 'NONE';
  const isDefault = !val;
  return {
    heroCover: val,
    resolvedUrl: isRemoved ? null : (val || DEFAULT_HERO_COVER),
    defaultCover: DEFAULT_HERO_COVER,
    isDefault,
    isRemoved
  };
}

function safeCoverImage(val) {
  const s = optionalText(val, 'Hero cover image', { max: 2_600_000 });
  if (!s || s === 'NONE') return s;
  if (s.startsWith('data:')) {
    if (!/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(s)) {
      throw new ApiError(400, 'Upload a JPG, PNG, or WebP image for the hero background cover.');
    }
    return s;
  }
  if (/^https?:\/\//i.test(s) || s.startsWith('/')) return s.slice(0, 500);
  throw new ApiError(400, 'Provide a valid uploaded image or URL.');
}

async function getSiteCover() {
  const row = await get("SELECT value FROM site_settings WHERE key = 'hero_cover'");
  return coverResponse(row?.value || '');
}

async function updateSiteCover(ctx) {
  requireRole(ctx.user, 'staff');
  const nextVal = safeCoverImage(ctx.body.heroCover ?? ctx.body.image ?? '');
  await run(
    `INSERT INTO site_settings (key, value, updated_by, updated_at)
     VALUES ('hero_cover', ?, ?, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
    nextVal, ctx.user.id
  );
  await recordAudit({
    actor: ctx.user,
    ip: ctx.ip,
    entityType: 'site_setting',
    entityId: 'hero_cover',
    action: 'site_cover.updated',
    after: { mode: nextVal === 'NONE' ? 'removed' : nextVal ? 'custom' : 'default' }
  });
  return coverResponse(nextVal);
}

async function deleteSiteCover(ctx) {
  requireRole(ctx.user, 'staff');
  const mode = String(ctx.query.get('mode') || 'remove').toLowerCase();
  const nextVal = mode === 'reset' ? '' : 'NONE';
  await run(
    `INSERT INTO site_settings (key, value, updated_by, updated_at)
     VALUES ('hero_cover', ?, ?, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
    nextVal, ctx.user.id
  );
  await recordAudit({
    actor: ctx.user,
    ip: ctx.ip,
    entityType: 'site_setting',
    entityId: 'hero_cover',
    action: mode === 'reset' ? 'site_cover.reset' : 'site_cover.deleted',
    after: { mode: nextVal === 'NONE' ? 'removed' : 'default' }
  });
  return coverResponse(nextVal);
}

/* --------------------- Income & Expenses (ចំណូល និង ចំណាយ) ---------------- */

async function listFinanceTransactions(ctx) {
  requireRole(ctx.user, 'staff');
  const kind = String(ctx.query.get('kind') || '').toUpperCase();
  const where = ['INCOME', 'EXPENSE'].includes(kind) ? 'WHERE f.kind = ?' : '';
  const args = ['INCOME', 'EXPENSE'].includes(kind) ? [kind] : [];
  const transactions = await all(
    `SELECT f.*, u.display_name AS created_by_name
     FROM finance_transactions f
     LEFT JOIN users u ON u.id = f.created_by
     ${where}
     ORDER BY f.id DESC LIMIT 300`,
    ...args
  );

  const [manualAgg, bookingAgg, orderAgg] = await Promise.all([
    get(`SELECT
      COALESCE(SUM(CASE WHEN kind = 'INCOME' THEN amount_cents ELSE 0 END), 0) AS manual_income_cents,
      COALESCE(SUM(CASE WHEN kind = 'EXPENSE' THEN amount_cents ELSE 0 END), 0) AS total_expense_cents
      FROM finance_transactions`),
    get(`SELECT COALESCE(SUM(total_cents), 0) AS total_cents FROM bookings WHERE status IN ('confirmed','completed','checked_in')`),
    get(`SELECT COALESCE(SUM(total_cents), 0) AS total_cents FROM orders WHERE status != 'cancelled'`)
  ]);

  const manualIncomeCents = Number(manualAgg?.manual_income_cents || 0);
  const bookingIncomeCents = Number(bookingAgg?.total_cents || 0);
  const orderIncomeCents = Number(orderAgg?.total_cents || 0);
  const totalIncomeCents = manualIncomeCents + bookingIncomeCents + orderIncomeCents;
  const totalExpenseCents = Number(manualAgg?.total_expense_cents || 0);
  const netProfitCents = totalIncomeCents - totalExpenseCents;

  return {
    transactions,
    summary: {
      manualIncomeCents,
      bookingIncomeCents,
      orderIncomeCents,
      totalIncomeCents,
      totalExpenseCents,
      netProfitCents
    }
  };
}

async function createFinanceTransaction(ctx) {
  requireRole(ctx.user, 'staff');
  const kind = oneOf(ctx.body.kind || 'EXPENSE', 'Type', ['INCOME', 'EXPENSE']);
  const title = text(ctx.body.title, 'Title', { max: 140 });
  const category = optionalText(ctx.body.category, 'Category', { max: 60 }) || (kind === 'INCOME' ? 'Other Income' : 'Operations');
  const amountCents = integer(ctx.body.amountCents, 'Amount (cents)', { min: 1, max: 100_000_000 });
  const paymentMethod = oneOf(ctx.body.paymentMethod || 'Cash', 'Payment method', ['Cash', 'KHQR', 'Bank Transfer', 'Card']);
  const txDate = optionalText(ctx.body.txDate, 'Date', { max: 20 }) || new Date().toISOString().slice(0, 10);
  const note = optionalText(ctx.body.note, 'Note', { max: 500 });

  const row = await get(
    `INSERT INTO finance_transactions (kind, category, title, amount_cents, payment_method, tx_date, note, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
    kind, category, title, amountCents, paymentMethod, txDate, note, ctx.user.id
  );
  await recordAudit({
    actor: ctx.user,
    ip: ctx.ip,
    entityType: 'finance_transaction',
    entityId: row.id,
    action: `finance.${kind.toLowerCase()}.created`,
    after: { title, category, amountCents, paymentMethod, txDate }
  });
  ctx.status = 201;
  return { transaction: row };
}

async function updateFinanceTransaction(ctx) {
  requireRole(ctx.user, 'staff');
  const id = idParam(ctx.params.id);
  const prev = await get('SELECT * FROM finance_transactions WHERE id = ?', id);
  if (!prev) throw new ApiError(404, 'Transaction not found.');

  const kind = ctx.body.kind !== undefined ? oneOf(ctx.body.kind, 'Type', ['INCOME', 'EXPENSE']) : prev.kind;
  const title = ctx.body.title !== undefined ? text(ctx.body.title, 'Title', { max: 140 }) : prev.title;
  const category = ctx.body.category !== undefined ? (optionalText(ctx.body.category, 'Category', { max: 60 }) || prev.category) : prev.category;
  const amountCents = ctx.body.amountCents !== undefined ? integer(ctx.body.amountCents, 'Amount (cents)', { min: 1, max: 100_000_000 }) : prev.amount_cents;
  const paymentMethod = ctx.body.paymentMethod !== undefined ? oneOf(ctx.body.paymentMethod, 'Payment method', ['Cash', 'KHQR', 'Bank Transfer', 'Card']) : prev.payment_method;
  const txDate = ctx.body.txDate !== undefined ? (optionalText(ctx.body.txDate, 'Date', { max: 20 }) || prev.tx_date) : prev.tx_date;
  const note = ctx.body.note !== undefined ? optionalText(ctx.body.note, 'Note', { max: 500 }) : prev.note;

  const row = await get(
    `UPDATE finance_transactions SET kind=?, category=?, title=?, amount_cents=?, payment_method=?, tx_date=?, note=?
     WHERE id=? RETURNING *`,
    kind, category, title, amountCents, paymentMethod, txDate, note, id
  );
  await recordAudit({
    actor: ctx.user,
    ip: ctx.ip,
    entityType: 'finance_transaction',
    entityId: id,
    action: 'finance.updated',
    before: { kind: prev.kind, title: prev.title, amountCents: prev.amount_cents },
    after: { kind, title, amountCents }
  });
  return { transaction: row };
}

async function deleteFinanceTransaction(ctx) {
  requireRole(ctx.user, 'staff');
  const id = idParam(ctx.params.id);
  const prev = await get('SELECT * FROM finance_transactions WHERE id = ?', id);
  if (!prev) throw new ApiError(404, 'Transaction not found.');
  await run('DELETE FROM finance_transactions WHERE id = ?', id);
  await recordAudit({
    actor: ctx.user,
    ip: ctx.ip,
    entityType: 'finance_transaction',
    entityId: id,
    action: 'finance.deleted',
    before: { kind: prev.kind, title: prev.title, amountCents: prev.amount_cents }
  });
  return { ok: true };
}

async function getAdminAlertSettings(ctx) {
  requireRole(ctx.user, 'admin');
  const settings = await getPublicAlertSettings();
  return { settings };
}

async function updateAdminAlertSettings(ctx) {
  requireRole(ctx.user, 'admin');
  const settings = await saveAlertSettings(ctx.body || {}, ctx.user.id);
  await recordAudit({
    actor: ctx.user,
    ip: ctx.ip,
    entityType: 'site_settings',
    entityId: 'alert_settings',
    action: 'alerts.settings.updated',
    after: { telegramEnabled: settings.telegramEnabled, emailEnabled: settings.emailEnabled, alertEmail: settings.alertEmail }
  });
  return { settings };
}

async function testAdminAlert(ctx) {
  requireRole(ctx.user, 'admin');
  const channel = oneOf(ctx.body.channel, 'Channel', ['telegram', 'email']);
  const s = await getRawAlertSettings();
  if (channel === 'telegram') {
    if (!s.telegramBotToken || !s.telegramChatId) {
      throw new ApiError(400, 'Enter your Telegram Bot Token and Chat ID first.');
    }
    const ok = await sendTelegramAlert(`✅ Sunny Sport Club: Test Telegram alert sent by ${ctx.user.display_name || ctx.user.username}!`);
    if (!ok) throw new ApiError(502, 'Telegram test failed. Check your Bot Token and Chat ID.');
    return { ok: true, message: 'Test Telegram alert sent!' };
  }
  const to = String(ctx.body.to || s.alertEmail || ctx.user.email || '').trim();
  if (!s.resendApiKey) throw new ApiError(400, 'Enter your Resend API Key first.');
  if (!to) throw new ApiError(400, 'Enter an Alert Recipient Email first.');
  const res = await sendEmailMessage({
    to,
    subject: 'Sunny Sport Club · Test Email Alert',
    text: `Hello ${ctx.user.display_name || 'Admin'},\n\nYour Sunny Sport Club email alerts and OTP delivery are working!`
  });
  if (!res.ok) throw new ApiError(502, res.reason || 'Email test failed.');
  return { ok: true, message: `Test email sent to ${to}!` };
}

async function getBakongConfig() {
  const settings = await getBakongSettings();
  return { bakong: settings };
}

async function generateBakongQr(ctx) {
  const settings = await getBakongSettings();
  const amountCents = Math.max(0, Math.round(Number(ctx.body?.amountCents ?? 0)));
  const amountUsd = Number((amountCents / 100).toFixed(2));
  const amountKhr = Math.round(amountUsd * (settings.khrRate || 4100));
  const reference = optionalText(ctx.body?.reference, 'Reference', { max: 32 });
  const { payload, md5 } = buildKhqrPayload({
    accountId: settings.accountId,
    merchantName: settings.merchantName,
    merchantCity: settings.merchantCity,
    amountUsd,
    billNumber: reference
  });
  return {
    bakong: settings,
    payload,
    md5,
    amountCents,
    amountUsd,
    amountKhr,
    reference
  };
}

async function getAdminBakongSettings(ctx) {
  requireRole(ctx.user, 'admin');
  return { settings: await getBakongSettings() };
}

async function updateAdminBakongSettings(ctx) {
  requireRole(ctx.user, 'admin');
  const settings = await saveBakongSettings(ctx.body || {}, ctx.user.id);
  await recordAudit({
    actor: ctx.user,
    ip: ctx.ip,
    entityType: 'site_settings',
    entityId: 'bakong_settings',
    action: 'bakong.settings.updated',
    after: {
      enabled: settings.enabled,
      accountId: settings.accountId,
      merchantName: settings.merchantName,
      bankName: settings.bankName,
      khrRate: settings.khrRate,
      hasQrImage: Boolean(settings.qrImage)
    }
  });
  return { settings };
}

async function getLiveMatch() {
  try {
    const row = await get("SELECT value FROM site_settings WHERE key = 'live_match'");
    if (row?.value) {
      const parsed = JSON.parse(row.value);
      if (parsed && (parsed.homeTeamName || parsed.awayTeamName)) {
        return { liveMatch: parsed };
      }
    }
  } catch { /* ignore */ }

  // Fallback to latest friendly result or registered teams
  const fr = await get('SELECT * FROM friendly_results ORDER BY id DESC LIMIT 1');
  if (fr) {
    return {
      liveMatch: {
        homeTeamId: fr.home_team_id || null,
        homeTeamName: fr.home_team_name || 'Home Team',
        homeTeamLogo: fr.home_team_logo || '⚽',
        awayTeamId: fr.away_team_id || null,
        awayTeamName: fr.away_team_name || 'Away Team',
        awayTeamLogo: fr.away_team_logo || '🛡️',
        homeScore: Number(fr.home_score ?? 0),
        awayScore: Number(fr.away_score ?? 0),
        status: 'LIVE',
        pitchName: fr.pitch_name || 'Sunny Stadium 9v9',
        timeLabel: fr.match_time || 'Playing Now'
      }
    };
  }

  const teams = await all('SELECT id, name, logo FROM teams ORDER BY id DESC LIMIT 2');
  return {
    liveMatch: {
      homeTeamId: teams[0]?.id || null,
      homeTeamName: teams[0]?.name || 'Home FC',
      homeTeamLogo: teams[0]?.logo || '⚽',
      awayTeamId: teams[1]?.id || null,
      awayTeamName: teams[1]?.name || 'Challenger FC',
      awayTeamLogo: teams[1]?.logo || '🛡️',
      homeScore: 0,
      awayScore: 0,
      status: 'LIVE',
      pitchName: 'Sunny Stadium 9v9',
      timeLabel: 'Playing Now'
    }
  };
}

async function updateLiveMatch(ctx) {
  requireRole(ctx.user, 'staff');
  const b = ctx.body || {};
  const homeTeamId = b.homeTeamId ? integer(b.homeTeamId, 'Home team', { min: 1 }) : null;
  const awayTeamId = b.awayTeamId ? integer(b.awayTeamId, 'Away team', { min: 1 }) : null;
  const homeTeam = homeTeamId ? await get('SELECT id, name, logo FROM teams WHERE id = ?', homeTeamId) : null;
  const awayTeam = awayTeamId ? await get('SELECT id, name, logo FROM teams WHERE id = ?', awayTeamId) : null;

  const liveMatch = {
    homeTeamId: homeTeam?.id || null,
    homeTeamName: optionalText(b.homeTeamName, 'Home team name', { max: 60 }) || homeTeam?.name || 'Home FC',
    homeTeamLogo: optionalText(b.homeTeamLogo, 'Home team logo', { max: 500_000 }) || homeTeam?.logo || '⚽',
    awayTeamId: awayTeam?.id || null,
    awayTeamName: optionalText(b.awayTeamName, 'Away team name', { max: 60 }) || awayTeam?.name || 'Away FC',
    awayTeamLogo: optionalText(b.awayTeamLogo, 'Away team logo', { max: 500_000 }) || awayTeam?.logo || '🛡️',
    homeScore: integer(b.homeScore ?? 0, 'Home score', { min: 0, max: 99 }),
    awayScore: integer(b.awayScore ?? 0, 'Away score', { min: 0, max: 99 }),
    status: oneOf(b.status || 'LIVE', 'Match status', ['LIVE', 'UPCOMING', 'FT']),
    pitchName: optionalText(b.pitchName, 'Pitch name', { max: 80 }) || 'Sunny Stadium 9v9',
    timeLabel: optionalText(b.timeLabel, 'Time / Minute', { max: 40 }) || 'Playing Now'
  };

  await run(
    `INSERT INTO site_settings (key, value, updated_by, updated_at)
     VALUES ('live_match', ?, ?, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
    JSON.stringify(liveMatch),
    ctx.user.id
  );
  await recordAudit({
    actor: ctx.user,
    ip: ctx.ip,
    entityType: 'site_settings',
    entityId: 'live_match',
    action: 'live_match.updated',
    after: { homeTeamName: liveMatch.homeTeamName, awayTeamName: liveMatch.awayTeamName, homeScore: liveMatch.homeScore, awayScore: liveMatch.awayScore, status: liveMatch.status }
  });
  return { liveMatch };
}

export const v1Routes = [
  route('GET', '/api/v1/venues', listVenues),
  route('GET', '/api/v1/venues/:id', getVenue),
  route('POST', '/api/v1/holds', createHold, 'user'),
  route('POST', '/api/v1/bookings/quote', quoteBooking),
  route('POST', '/api/v1/bookings', createBookingV1, 'user'),
  route('POST', '/api/v1/bookings/:id/reschedule', rescheduleBooking, 'user'),
  route('GET', '/api/v1/matches', listMatches),
  route('POST', '/api/v1/matches/:id/rsvp', rsvpMatch, 'user'),
  route('PATCH', '/api/v1/matches/:id/status', updateMatchStatus, 'staff'),
  route('GET', '/api/v1/staff/today', staffToday, 'staff'),
  route('POST', '/api/v1/staff/check-ins', staffCheckIn, 'staff'),
  route('POST', '/api/v1/pitches/:id/blocks', createMaintenanceBlock, 'staff'),
  route('DELETE', '/api/v1/pitches/blocks/:id', deleteMaintenanceBlock, 'staff'),
  route('GET', '/api/v1/notifications', listNotifications, 'user'),
  route('POST', '/api/v1/disputes', createDispute, 'user'),
  route('GET', '/api/v1/admin/dashboard/metrics', adminDashboardMetrics, 'staff'),
  route('GET', '/api/v1/admin/venues', listVenues, 'staff'),
  route('POST', '/api/v1/admin/venues', createVenue, 'admin'),
  route('PATCH', '/api/v1/admin/venues/:id', updateVenue, 'admin'),
  route('DELETE', '/api/v1/admin/venues/:id', deleteVenue, 'admin'),
  route('PATCH', '/api/v1/admin/venues/:id/status', updateVenueStatus, 'admin'),
  route('GET', '/api/v1/admin/disputes', listDisputes, 'staff'),
  route('PATCH', '/api/v1/admin/disputes/:id', updateDispute, 'staff'),
  route('DELETE', '/api/v1/admin/disputes/:id', deleteDispute, 'staff'),
  route('POST', '/api/v1/admin/disputes/:id/transition', transitionDispute, 'staff'),
  route('GET', '/api/v1/admin/approvals', listApprovals, 'admin'),
  route('POST', '/api/v1/admin/approvals', createApproval, 'admin'),
  route('POST', '/api/v1/admin/approvals/:id/decide', decideApproval, 'admin'),
  route('DELETE', '/api/v1/admin/approvals/:id', deleteApproval, 'admin'),
  route('GET', '/api/v1/admin/ledger', listLedger, 'admin'),
  route('POST', '/api/v1/admin/ledger', createLedgerAdjustment, 'admin'),
  route('GET', '/api/v1/admin/audit-logs', listAuditLogs, 'admin'),
  route('GET', '/api/v1/tournaments', listTournaments),
  route('POST', '/api/v1/admin/tournaments', createTournament, 'staff'),
  route('PATCH', '/api/v1/admin/tournaments/:id', updateTournament, 'staff'),
  route('DELETE', '/api/v1/admin/tournaments/:id', deleteTournament, 'staff'),
  route('GET', '/api/v1/friendly-results', listFriendlyResults),
  route('POST', '/api/v1/admin/friendly-results', createFriendlyResult, 'staff'),
  route('PATCH', '/api/v1/admin/friendly-results/:id', updateFriendlyResult, 'staff'),
  route('DELETE', '/api/v1/admin/friendly-results/:id', deleteFriendlyResult, 'staff'),
  route('GET', '/api/v1/coupons', listPublicCoupons),
  route('GET', '/api/v1/admin/coupons', listAdminCoupons, 'staff'),
  route('POST', '/api/v1/admin/coupons', createAdminCoupon, 'staff'),
  route('PATCH', '/api/v1/admin/coupons/:id', updateAdminCoupon, 'staff'),
  route('DELETE', '/api/v1/admin/coupons/:id', deleteAdminCoupon, 'staff'),
  route('GET', '/api/v1/admin/reports', getAdminReports, 'staff'),
  route('GET', '/api/v1/admin/bookings/stream', streamBookingAlerts, 'staff'),
  route('GET', '/api/v1/admin/alerts/settings', getAdminAlertSettings, 'admin'),
  route('PATCH', '/api/v1/admin/alerts/settings', updateAdminAlertSettings, 'admin'),
  route('POST', '/api/v1/admin/alerts/test', testAdminAlert, 'admin'),
  route('GET', '/api/v1/bakong/config', getBakongConfig),
  route('POST', '/api/v1/bakong/qr', generateBakongQr),
  route('GET', '/api/v1/admin/bakong/settings', getAdminBakongSettings, 'admin'),
  route('PATCH', '/api/v1/admin/bakong/settings', updateAdminBakongSettings, 'admin'),
  route('GET', '/api/v1/live-match', getLiveMatch),
  route('PATCH', '/api/v1/admin/live-match', updateLiveMatch, 'staff'),
  route('GET', '/api/v1/community/posts', listCommunityPosts),
  route('POST', '/api/v1/community/posts', createCommunityPost, 'user'),
  route('PATCH', '/api/v1/community/posts/:id', updateCommunityPost, 'user'),
  route('DELETE', '/api/v1/community/posts/:id', deleteCommunityPost, 'user'),
  route('POST', '/api/v1/community/posts/:id/like', toggleCommunityPostLike, 'user'),
  route('POST', '/api/v1/community/posts/:id/join', toggleCommunityPostJoin, 'user'),
  route('POST', '/api/v1/community/posts/:id/comments', addCommunityPostComment, 'user'),
  route('DELETE', '/api/v1/community/comments/:id', deleteCommunityComment, 'user'),
  route('GET', '/api/v1/community/chat', listCommunityChat),
  route('GET', '/api/v1/community/chat/stream', streamCommunityChat),
  route('POST', '/api/v1/community/chat', sendCommunityChat, 'user'),
  route('DELETE', '/api/v1/community/chat/:id', deleteCommunityChat, 'user'),
  route('GET', '/api/v1/site/cover', getSiteCover),
  route('PATCH', '/api/v1/admin/site/cover', updateSiteCover, 'staff'),
  route('DELETE', '/api/v1/admin/site/cover', deleteSiteCover, 'staff'),
  route('GET', '/api/v1/admin/finance', listFinanceTransactions, 'staff'),
  route('POST', '/api/v1/admin/finance', createFinanceTransaction, 'staff'),
  route('PATCH', '/api/v1/admin/finance/:id', updateFinanceTransaction, 'staff'),
  route('DELETE', '/api/v1/admin/finance/:id', deleteFinanceTransaction, 'staff')
];
