import { getRawAlertSettings } from './alert-settings.js';

export function telegramConfigured() {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID);
}

export async function sendTelegramAlert(message) {
  const s = await getRawAlertSettings();
  if (!s.telegramEnabled || !s.telegramBotToken || !s.telegramChatId) return false;

  try {
    const response = await fetch(`https://api.telegram.org/bot${s.telegramBotToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: s.telegramChatId, text: message }),
      signal: AbortSignal.timeout(5_000)
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.ok) {
      console.error('[telegram] send failed with status', response.status);
      return false;
    }
    return true;
  } catch (error) {
    console.error('[telegram] send failed', error?.name || 'request error');
    return false;
  }
}
