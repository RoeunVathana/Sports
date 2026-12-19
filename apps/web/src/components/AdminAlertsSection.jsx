import React, { useEffect, useState } from 'react';
import { Bell, Mail, Send, CheckCircle2, Save } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { api } from '../lib/api.js';

export function AdminAlertsSection() {
  const { addToast, t } = useApp();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState('');

  const [telegramEnabled, setTelegramEnabled] = useState(true);
  const [telegramBotToken, setTelegramBotToken] = useState('');
  const [telegramBotTokenSet, setTelegramBotTokenSet] = useState(false);
  const [telegramChatId, setTelegramChatId] = useState('');

  const [emailEnabled, setEmailEnabled] = useState(true);
  const [resendApiKey, setResendApiKey] = useState('');
  const [resendApiKeySet, setResendApiKeySet] = useState(false);
  const [emailFrom, setEmailFrom] = useState('Sunny Sport Club <onboarding@resend.dev>');
  const [alertEmail, setAlertEmail] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await api('/api/v1/admin/alerts/settings');
      const s = res.settings || {};
      setTelegramEnabled(Boolean(s.telegramEnabled));
      setTelegramBotToken(s.telegramBotTokenMasked || '');
      setTelegramBotTokenSet(Boolean(s.telegramBotTokenSet));
      setTelegramChatId(s.telegramChatId || '');
      setEmailEnabled(Boolean(s.emailEnabled));
      setResendApiKey(s.resendApiKeyMasked || '');
      setResendApiKeySet(Boolean(s.resendApiKeySet));
      setEmailFrom(s.emailFrom || 'Sunny Sport Club <onboarding@resend.dev>');
      setAlertEmail(s.alertEmail || '');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api('/api/v1/admin/alerts/settings', {
        method: 'PATCH',
        body: {
          telegramEnabled,
          telegramBotToken,
          telegramChatId,
          emailEnabled,
          resendApiKey,
          emailFrom,
          alertEmail
        }
      });
      const s = res.settings || {};
      setTelegramBotToken(s.telegramBotTokenMasked || '');
      setTelegramBotTokenSet(Boolean(s.telegramBotTokenSet));
      setResendApiKey(s.resendApiKeyMasked || '');
      setResendApiKeySet(Boolean(s.resendApiKeySet));
      addToast(t('Alert settings saved!'), 'success');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const sendTest = async (channel) => {
    setTesting(channel);
    try {
      const res = await api('/api/v1/admin/alerts/test', {
        method: 'POST',
        body: { channel, to: channel === 'email' ? alertEmail : undefined }
      });
      addToast(res.message || 'Test alert sent!', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setTesting('');
    }
  };

  if (loading) {
    return <div className="p-8 rounded-3xl bg-[#0d1322] border border-slate-800 text-sm text-slate-400">Loading alert settings…</div>;
  }

  const inputCls = 'w-full rounded-2xl bg-[#070f1e] border border-slate-700/80 px-4 py-3 text-sm text-white placeholder:text-slate-500 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20 transition';
  const labelCls = 'block text-xs font-extrabold uppercase tracking-wider text-slate-400 mb-1.5';

  return (
    <form onSubmit={save} className="space-y-6">
      <div className="p-6 rounded-3xl bg-[#0d1322] border border-emerald-500/30 flex items-center justify-between flex-wrap gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            <Bell className="w-3.5 h-3.5" /> {t('Custom Alert Channels')}
          </span>
          <h1 className="text-2xl sm:text-3xl font-black mt-2">{t('Telegram Bot & Email Alerts')}</h1>
          <p className="text-xs sm:text-sm text-slate-400">
            {t('Customize your Telegram Bot and Resend Email settings for real-life booking alerts and Email OTP.')}
          </p>
        </div>
        <button
          disabled={saving}
          type="submit"
          className="px-6 py-3 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm inline-flex items-center gap-2 shadow-glow transition"
        >
          <Save className="w-4 h-4" /> {saving ? t('Saving…') : t('Save Alert Settings')}
        </button>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        {/* Telegram Bot Card */}
        <div className="p-6 sm:p-7 rounded-3xl bg-[#0d1322] border border-slate-800 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-sky-500/15 border border-sky-400/30 grid place-items-center text-sky-400">
                <Send className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-black">{t('Telegram Bot Alerts')}</h2>
                <div className="text-xs text-slate-400">
                  {telegramBotTokenSet && telegramChatId ? (
                    <span className="text-emerald-400 font-bold inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> {t('Configured')}
                    </span>
                  ) : t('Not configured yet')}
                </div>
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input type="checkbox" checked={telegramEnabled} onChange={(e) => setTelegramEnabled(e.target.checked)} className="w-4 h-4 accent-emerald-500" />
              {t('Enabled')}
            </label>
          </div>

          <div>
            <label className={labelCls}>{t('Telegram Bot Token')}</label>
            <input
              value={telegramBotToken}
              onChange={(e) => setTelegramBotToken(e.target.value)}
              placeholder="123456789:ABCdefGHIjklMNOpqrsTUVwxyz"
              className={`${inputCls} font-mono`}
            />
          </div>

          <div>
            <label className={labelCls}>{t('Telegram Chat ID')}</label>
            <input
              value={telegramChatId}
              onChange={(e) => setTelegramChatId(e.target.value)}
              placeholder="-1001234567890 or 123456789"
              className={`${inputCls} font-mono`}
            />
          </div>

          <button
            type="button"
            disabled={testing === 'telegram'}
            onClick={() => sendTest('telegram')}
            className="w-full py-3 rounded-2xl bg-sky-500/20 hover:bg-sky-500 text-sky-300 hover:text-slate-950 border border-sky-400/40 font-extrabold text-xs inline-flex items-center justify-center gap-2 transition"
          >
            <Send className="w-4 h-4" /> {testing === 'telegram' ? t('Sending…') : t('Send Test Telegram')}
          </button>
        </div>

        {/* Email Alerts & OTP Card */}
        <div className="p-6 sm:p-7 rounded-3xl bg-[#0d1322] border border-slate-800 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 grid place-items-center text-emerald-400">
                <Mail className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-black">{t('Email Alerts & OTP (Resend)')}</h2>
                <div className="text-xs text-slate-400">
                  {resendApiKeySet ? (
                    <span className="text-emerald-400 font-bold inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> {t('Configured')}
                    </span>
                  ) : t('Not configured yet')}
                </div>
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input type="checkbox" checked={emailEnabled} onChange={(e) => setEmailEnabled(e.target.checked)} className="w-4 h-4 accent-emerald-500" />
              {t('Enabled')}
            </label>
          </div>

          <div>
            <label className={labelCls}>{t('Resend API Key')}</label>
            <input
              value={resendApiKey}
              onChange={(e) => setResendApiKey(e.target.value)}
              placeholder="re_xxxxxxxxxxxxxxxxxxxxxxxxx"
              className={`${inputCls} font-mono`}
            />
          </div>

          <div>
            <label className={labelCls}>{t('Sender Email (From)')}</label>
            <input
              value={emailFrom}
              onChange={(e) => setEmailFrom(e.target.value)}
              placeholder="Sunny Sport Club <onboarding@resend.dev>"
              className={inputCls}
            />
          </div>

          <div>
            <label className={labelCls}>{t('Booking Alert Recipient Email (To)')}</label>
            <input
              type="email"
              value={alertEmail}
              onChange={(e) => setAlertEmail(e.target.value)}
              placeholder="owner@sunnysportclub.com"
              className={inputCls}
            />
          </div>

          <button
            type="button"
            disabled={testing === 'email'}
            onClick={() => sendTest('email')}
            className="w-full py-3 rounded-2xl bg-emerald-500/20 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 border border-emerald-400/40 font-extrabold text-xs inline-flex items-center justify-center gap-2 transition"
          >
            <Mail className="w-4 h-4" /> {testing === 'email' ? t('Sending…') : t('Send Test Email')}
          </button>
        </div>
      </div>
    </form>
  );
}
