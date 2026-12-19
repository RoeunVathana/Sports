import { createHash, randomInt } from 'node:crypto';
import { get, run } from './db.js';
import { ApiError, email as parseEmail, rateLimit } from './lib.js';

const TTL_MINUTES = 5;
const MAX_ATTEMPTS = 5;

export function normalizePhone(value) {
  let raw = String(value ?? '').replace(/[\s().-]/g, '');
  if (raw.startsWith('00')) raw = `+${raw.slice(2)}`;
  if (!/^\+[1-9]\d{7,14}$/.test(raw)) {
    throw new ApiError(400, 'Enter a phone number in international format, for example +85512345678.');
  }
  return raw;
}

export function normalizeOtpTarget(value) {
  const raw = String(value ?? '').trim();
  if (!raw) throw new ApiError(400, 'Enter an email address or phone number.');
  if (raw.includes('@')) {
    return { target: parseEmail(raw), channel: 'email' };
  }
  return { target: normalizePhone(raw), channel: 'phone' };
}

const hashCode = (target, purpose, code) =>
  createHash('sha256').update(`${target}:${purpose}:${code}`).digest('hex');

async function sendSms(phone, message) {
  const base = process.env.INFOBIP_BASE_URL;
  const key = process.env.INFOBIP_API_KEY;
  if (!base || !key) return false;
  const sender = process.env.INFOBIP_SENDER || 'SunnyClub';
  const url = `https://${base.replace(/^https?:\/\//, '').replace(/\/+$/, '')}/sms/2/text/advanced`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `App ${key}` },
    body: JSON.stringify({
      messages: [{ destinations: [{ to: phone }], from: sender, text: message }]
    }),
    signal: AbortSignal.timeout(15_000)
  });
  if (!res.ok) {
    console.error('[infobip]', res.status, (await res.text()).slice(0, 300));
    throw new ApiError(502, 'Could not send the SMS. Please try again.');
  }
  return true;
}

async function sendEmailOtp(toEmail, code) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return false;
  const from = process.env.OTP_EMAIL_FROM || 'Sunny Sport Club <onboarding@resend.dev>';
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      from,
      to: [toEmail],
      subject: `Sunny Sport Club OTP: ${code}`,
      text: `Your Sunny Sport Club verification code is ${code}. It expires in ${TTL_MINUTES} minutes.`
    }),
    signal: AbortSignal.timeout(15_000)
  });
  if (!res.ok) {
    console.error('[resend]', res.status, (await res.text()).slice(0, 300));
    throw new ApiError(502, 'Could not send the OTP email. Please try again.');
  }
  return true;
}

export async function requestOtp({ target, phone, purpose, userId = null }) {
  const { target: p, channel } = normalizeOtpTarget(target ?? phone);
  rateLimit(`otp:${p}`, 5, 10 * 60_000);
  const code = String(randomInt(100000, 1000000));
  const now = new Date().toISOString();
  await run('DELETE FROM otp_codes WHERE phone = ? AND purpose = ? AND used_at IS NULL', p, purpose);
  await run(`INSERT INTO otp_codes (phone,purpose,code_hash,user_id,expires_at,created_at)
    VALUES (?,?,?,?,?,?)`, p, purpose, hashCode(p, purpose, code), userId,
  new Date(Date.now() + TTL_MINUTES * 60_000).toISOString(), now);

  const sent = channel === 'email'
    ? await sendEmailOtp(p, code)
    : await sendSms(p, `Sunny Sport Club: your code is ${code}. It expires in ${TTL_MINUTES} minutes.`);
  const testMode = !sent && (process.env.NODE_ENV !== 'production' || process.env.OTP_TEST_MODE === '1');
  const devCode = testMode ? code : null;
  if (devCode) console.log(`[OTP:${channel}] ${p} (${purpose}): ${devCode}`);
  return {
    channel,
    target: p,
    message: sent
      ? `A code has been sent to your ${channel}.`
      : testMode
        ? `${channel === 'email' ? 'Email' : 'SMS'} is not configured - use the test code shown below.`
        : `${channel === 'email' ? 'Email' : 'SMS'} is not configured. Please contact the club.`,
    ...(devCode ? { devCode, testMode: true } : {})
  };
}

export async function verifyOtp({ target, phone, purpose, code }) {
  const { target: p, channel } = normalizeOtpTarget(target ?? phone);
  const value = String(code ?? '').trim();
  if (!/^\d{6}$/.test(value)) throw new ApiError(400, 'Enter the 6-digit code.');
  const row = await get(`SELECT * FROM otp_codes
    WHERE phone = ? AND purpose = ? AND used_at IS NULL ORDER BY id DESC LIMIT 1`, p, purpose);
  if (!row) throw new ApiError(400, 'Request a new code first.');
  if (row.attempts >= MAX_ATTEMPTS) throw new ApiError(429, 'Too many attempts. Request a new code.');
  if (row.expires_at < new Date().toISOString()) throw new ApiError(400, 'This code has expired. Request a new one.');
  if (row.code_hash !== hashCode(p, purpose, value)) {
    await run('UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ?', row.id);
    throw new ApiError(400, 'Incorrect code.');
  }
  const claimed = await get('UPDATE otp_codes SET used_at = ? WHERE id = ? AND used_at IS NULL RETURNING id', new Date().toISOString(), row.id);
  if (!claimed) throw new ApiError(400, 'This code has already been used. Request a new one.');
  return { phone: p, target: p, channel, userId: row.user_id };
}
