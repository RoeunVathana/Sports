import { requireRole } from './lib.js';
import { sendBookingEmailAlert } from './alert-settings.js';

const bookingSubscribers = new Set();

export function broadcastBookingAlert(booking) {
  if (!booking) return;
  const payload = {
    id: booking.id,
    bookingCode: booking.bookingCode || booking.booking_code || `BK-${booking.id}`,
    pitchId: booking.pitchId ?? booking.pitch_id,
    pitchName: booking.pitchName || booking.pitch_name || 'Sunny Stadium 9v9',
    customerName: booking.userName || booking.user_name || booking.customerName || 'Member',
    date: booking.date,
    startHour: booking.startHour ?? booking.start_hour,
    hours: booking.hours,
    totalCents: Number(booking.totalCents ?? booking.total_cents ?? 0),
    status: booking.status || 'pending',
    createdAt: booking.createdAt || booking.created_at || new Date().toISOString()
  };
  const totalUsd = (payload.totalCents / 100).toFixed(2);
  sendBookingEmailAlert(
    `New Booking #${payload.id} · ${payload.pitchName}`,
    `Member: ${payload.customerName}\nPitch: ${payload.pitchName}\nDate: ${payload.date}\nHour: ${payload.startHour}:00 (${payload.hours}h)\nTotal: $${totalUsd}\nStatus: ${payload.status}`
  ).catch(() => {});

  if (!bookingSubscribers.size) return;
  const frame = `event: booking\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of bookingSubscribers) {
    try { res.write(frame); } catch { /* closed */ }
  }
}

export async function streamBookingAlerts(ctx) {
  requireRole(ctx.user, 'staff');
  const { res, req } = ctx;
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no'
  });
  res.flushHeaders?.();
  bookingSubscribers.add(res);
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, listeners: bookingSubscribers.size })}\n\n`);

  const heartbeat = setInterval(() => {
    try { res.write(': ping\n\n'); } catch { /* ignore */ }
  }, 25_000);

  req.on('close', () => {
    clearInterval(heartbeat);
    bookingSubscribers.delete(res);
  });
}
