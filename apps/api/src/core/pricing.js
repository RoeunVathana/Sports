// Club-wide court schedule. Hours are in 24h local time.
export const CLUB_HOURS = { open: 8, close: 21 };

export const COURT_RATES = {
  weekday: { day: 1000, evening: 1500 },   // Mon-Fri: $10 until 17:00, $15 after
  weekend: { day: 1500, evening: 2000 }    // Sat-Sun: $15 until 17:00, $20 after
};

export const EVENING_START = 17;

export function formatHour(hour) {
  return `${hour % 12 || 12}:00 ${hour < 12 || hour === 24 ? 'AM' : 'PM'}`;
}

export const isWeekend = (date) => {
  const day = new Date(`${date}T00:00:00`).getDay();
  return day === 0 || day === 6;
};

export function priceForHour(date, hour, pitch = null) {
  const open = pitch?.open_hour !== undefined ? Number(pitch.open_hour) : CLUB_HOURS.open;
  const close = pitch?.close_hour !== undefined ? Number(pitch.close_hour) : CLUB_HOURS.close;
  if (hour < open || hour >= close) return null;

  const disabled = Array.isArray(pitch?.disabled_hours) ? pitch.disabled_hours.map(Number) : [];
  if (disabled.includes(Number(hour))) return null;

  const customPrices = pitch?.custom_hour_prices && typeof pitch.custom_hour_prices === 'object' ? pitch.custom_hour_prices : null;
  if (customPrices && customPrices[String(hour)] !== undefined && customPrices[String(hour)] !== null && customPrices[String(hour)] !== '') {
    const customCents = Number(customPrices[String(hour)]);
    if (Number.isFinite(customCents) && customCents >= 0) return Math.round(customCents);
  }

  const eveningStart = pitch?.evening_start_hour !== undefined ? Number(pitch.evening_start_hour) : EVENING_START;
  const weekdayDay = pitch?.day_price_cents !== undefined ? Number(pitch.day_price_cents) : COURT_RATES.weekday.day;
  const weekdayEvening = pitch?.evening_price_cents !== undefined ? Number(pitch.evening_price_cents) : COURT_RATES.weekday.evening;
  const weekendDay = pitch?.weekend_day_price_cents !== undefined ? Number(pitch.weekend_day_price_cents) : COURT_RATES.weekend.day;
  const weekendEvening = pitch?.weekend_evening_price_cents !== undefined ? Number(pitch.weekend_evening_price_cents) : COURT_RATES.weekend.evening;
  if (isWeekend(date)) {
    return hour < eveningStart ? weekendDay : weekendEvening;
  }
  return hour < eveningStart ? weekdayDay : weekdayEvening;
}

export function bookingTotal(date, startHour, hours, pitch = null) {
  let total = 0;
  for (let i = 0; i < hours; i++) {
    const price = priceForHour(date, startHour + i, pitch);
    if (price === null) return null;
    total += price;
  }
  return total;
}

export const minPriceCents = Math.min(
  COURT_RATES.weekday.day, COURT_RATES.weekday.evening,
  COURT_RATES.weekend.day, COURT_RATES.weekend.evening
);

export const pricingSummary = () => ({
  ...COURT_RATES,
  openHour: CLUB_HOURS.open,
  closeHour: CLUB_HOURS.close,
  eveningStart: EVENING_START,
  minPriceCents
});
