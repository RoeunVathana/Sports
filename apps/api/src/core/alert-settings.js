import { get, run } from './db.js';

const DEFAULT_FROM = 'Sunny Sport Club <onboarding@resend.dev>';

export function maskSecret(value) {
  const s = String(value || '').trim();
  if (!s) return '';
  if (s.length <= 8) return '••••••••';
  return `${s.slice(0, 4)}••••${s.slice(-4)}`;
}

export async function getRawAlertSettings() {
  let saved = {};
  try {
    const row = await get("SELECT value FROM site_settings WHERE key = 'alert_settings'");
    if (row?.value) saved = JSON.parse(row.value);
  } catch { /* ignore */ }

  return {
    telegramEnabled: saved.telegramEnabled !== undefined ? Boolean(saved.telegramEnabled) : true,
    telegramBotToken: saved.telegramBotToken || process.env.TELEGRAM_BOT_TOKEN || '',
    telegramChatId: saved.telegramChatId || process.env.TELEGRAM_CHAT_ID || '',
    emailEnabled: saved.emailEnabled !== undefined ? Boolean(saved.emailEnabled) : true,
    resendApiKey: saved.resendApiKey || process.env.RESEND_API_KEY || '',
    emailFrom: saved.emailFrom || process.env.OTP_EMAIL_FROM || DEFAULT_FROM,
    alertEmail: saved.alertEmail || process.env.ALERT_EMAIL || ''
  };
}

export async function getPublicAlertSettings() {
  const s = await getRawAlertSettings();
  return {
    telegramEnabled: s.telegramEnabled,
    telegramBotTokenSet: Boolean(s.telegramBotToken),
    telegramBotTokenMasked: maskSecret(s.telegramBotToken),
    telegramChatId: s.telegramChatId,
    emailEnabled: s.emailEnabled,
    resendApiKeySet: Boolean(s.resendApiKey),
    resendApiKeyMasked: maskSecret(s.resendApiKey),
    emailFrom: s.emailFrom,
    alertEmail: s.alertEmail
  };
}

export async function saveAlertSettings(patch, userId) {
  const cur = await getRawAlertSettings();
  const next = {
    telegramEnabled: patch.telegramEnabled !== undefined ? Boolean(patch.telegramEnabled) : cur.telegramEnabled,
    telegramBotToken: patch.telegramBotToken !== undefined && !String(patch.telegramBotToken).includes('••••')
      ? String(patch.telegramBotToken).trim()
      : cur.telegramBotToken,
    telegramChatId: patch.telegramChatId !== undefined ? String(patch.telegramChatId).trim() : cur.telegramChatId,
    emailEnabled: patch.emailEnabled !== undefined ? Boolean(patch.emailEnabled) : cur.emailEnabled,
    resendApiKey: patch.resendApiKey !== undefined && !String(patch.resendApiKey).includes('••••')
      ? String(patch.resendApiKey).trim()
      : cur.resendApiKey,
    emailFrom: patch.emailFrom !== undefined ? (String(patch.emailFrom).trim() || DEFAULT_FROM) : cur.emailFrom,
    alertEmail: patch.alertEmail !== undefined ? String(patch.alertEmail).trim().toLowerCase() : cur.alertEmail
  };

  await run(
    `INSERT INTO site_settings (key, value, updated_by, updated_at)
     VALUES ('alert_settings', ?, ?, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
    JSON.stringify(next),
    userId
  );
  return getPublicAlertSettings();
}

export async function sendEmailMessage({ to, subject, text }) {
  const s = await getRawAlertSettings();
  if (!s.resendApiKey || !to) return { ok: false, reason: 'Email API key or recipient missing.' };
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.resendApiKey}` },
      body: JSON.stringify({ from: s.emailFrom || DEFAULT_FROM, to: [to], subject, text }),
      signal: AbortSignal.timeout(15_000)
    });
    if (!res.ok) {
      const body = (await res.text()).slice(0, 300);
      console.error('[resend]', res.status, body);
      return { ok: false, reason: `Resend error (${res.status}): ${body}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: err?.message || 'Email request failed.' };
  }
}

export async function sendBookingEmailAlert(subject, text) {
  const s = await getRawAlertSettings();
  if (!s.emailEnabled || !s.resendApiKey || !s.alertEmail) return false;
  const out = await sendEmailMessage({ to: s.alertEmail, subject, text });
  return out.ok;
}
