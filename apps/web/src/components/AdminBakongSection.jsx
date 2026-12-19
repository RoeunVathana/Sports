import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { QrCode, Save, CheckCircle2, Send } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { api } from '../lib/api.js';
import { ImagePicker } from './ImagePicker.jsx';
import { BakongQrCard } from './BakongQrCard.jsx';

export function AdminBakongSection() {
  const { addToast, t } = useApp();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [enabled, setEnabled] = useState(true);
  const [accountId, setAccountId] = useState('sunnysport@aba');
  const [merchantName, setMerchantName] = useState('SUNNY SPORT CLUB');
  const [merchantCity, setMerchantCity] = useState('Phnom Penh');
  const [bankName, setBankName] = useState('ABA · BAKONG');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [telegramUsername, setTelegramUsername] = useState('sunnysportclub');
  const [bakongUrl, setBakongUrl] = useState('');
  const [khrRate, setKhrRate] = useState(4100);
  const [qrImage, setQrImage] = useState('');

  useEffect(() => {
    api('/api/v1/admin/bakong/settings')
      .then((res) => {
        const s = res.settings || {};
        setEnabled(s.enabled !== false);
        setAccountId(s.accountId || 'sunnysport@aba');
        setMerchantName(s.merchantName || 'SUNNY SPORT CLUB');
        setMerchantCity(s.merchantCity || 'Phnom Penh');
        setBankName(s.bankName || 'ABA · BAKONG');
        setPhoneNumber(s.phoneNumber || '');
        setTelegramUsername(s.telegramUsername ?? 'sunnysportclub');
        setBakongUrl(s.bakongUrl || '');
        setKhrRate(Number(s.khrRate || 4100));
        setQrImage(s.qrImage || '');
      })
      .catch((err) => addToast(err.message, 'error'))
      .finally(() => setLoading(false));
  }, []);

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api('/api/v1/admin/bakong/settings', {
        method: 'PATCH',
        body: {
          enabled,
          accountId: accountId.trim(),
          merchantName: merchantName.trim(),
          merchantCity: merchantCity.trim(),
          bankName: bankName.trim(),
          phoneNumber: phoneNumber.trim(),
          telegramUsername: telegramUsername.trim().replace(/^@+/, ''),
          bakongUrl: bakongUrl.trim(),
          khrRate: Number(khrRate || 4100),
          qrImage
        }
      });
      const s = res.settings || {};
      setAccountId(s.accountId || accountId);
      setMerchantName(s.merchantName || merchantName);
      setQrImage(s.qrImage || '');
      addToast(t('Bakong account saved!'), 'success');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-8 rounded-3xl bg-[#0d1322] border border-slate-800 text-sm text-slate-400">Loading Bakong settings…</div>;
  }

  const inputCls = 'w-full rounded-2xl bg-[#070f1e] border border-slate-700/80 px-4 py-3 text-sm text-white placeholder:text-slate-500 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20 transition';
  const labelCls = 'block text-xs font-extrabold uppercase tracking-wider text-slate-400 mb-1.5';

  return (
    <form onSubmit={save} className="space-y-6">
      <div className="p-6 rounded-3xl bg-[#0d1322] border border-rose-500/35 flex items-center justify-between flex-wrap gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-rose-500/15 text-rose-300 border border-rose-500/30">
            <QrCode className="w-3.5 h-3.5" /> KHQR · Bakong Cambodia
          </span>
          <h1 className="text-2xl sm:text-3xl font-black mt-2">{t('Bakong Payment Account')}</h1>
          <p className="text-xs sm:text-sm text-slate-400">
            {t('Edit your Bakong Account ID, Merchant Name, or upload your bank KHQR image for Stadium Booking, Shop, and POS.')}
          </p>
        </div>
        <button
          disabled={saving}
          type="submit"
          className="px-6 py-3 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm inline-flex items-center gap-2 shadow-glow transition"
        >
          <Save className="w-4 h-4" /> {saving ? t('Saving…') : t('Save Bakong Account')}
        </button>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 p-6 sm:p-8 rounded-3xl bg-[#0d1322] border border-slate-800 space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <span className="text-sm font-black inline-flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" /> {t('Bakong Account Details')}
            </span>
            <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="w-4 h-4 accent-emerald-500" />
              {t('Enabled')}
            </label>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>{t('Bakong Account ID')}</label>
              <input required value={accountId} onChange={(e) => setAccountId(e.target.value)} placeholder="sunnysport@aba" className={`${inputCls} font-mono`} />
            </div>
            <div>
              <label className={labelCls}>{t('Merchant Name')}</label>
              <input required value={merchantName} onChange={(e) => setMerchantName(e.target.value)} placeholder="SUNNY SPORT CLUB" className={inputCls} />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>{t('Bank Label')}</label>
              <input value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder="ABA · BAKONG" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>{t('Merchant City')}</label>
              <input value={merchantCity} onChange={(e) => setMerchantCity(e.target.value)} placeholder="Phnom Penh" className={inputCls} />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>{t('Phone Number')}</label>
              <input value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} placeholder="+855 12 345 678" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>{t('Club Telegram Username')}</label>
              <input value={telegramUsername} onChange={(e) => setTelegramUsername(e.target.value)} placeholder="sunnysportclub" className={inputCls} />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 items-end">
            <div>
              <label className={labelCls}>{t('Exchange Rate (1 USD → KHR)')}</label>
              <input type="number" min={1000} max={20000} value={khrRate} onChange={(e) => setKhrRate(Number(e.target.value))} className={inputCls} />
            </div>
            <Link
              to="/admin/alerts"
              className="py-3 px-4 rounded-2xl bg-sky-500/15 hover:bg-sky-500 text-sky-300 hover:text-slate-950 border border-sky-400/35 font-extrabold text-xs inline-flex items-center justify-center gap-2 transition"
            >
              <Send className="w-4 h-4" /> {t('Configure Telegram Bot Alerts')} →
            </Link>
          </div>

          <div>
            <label className={labelCls}>{t('Bakong Payment URL')}</label>
            <input
              type="url"
              value={bakongUrl}
              onChange={(e) => setBakongUrl(e.target.value)}
              placeholder="https://link.payway.com.kh/... or https://bakong.nbc.gov.kh/..."
              className={`${inputCls} font-mono`}
            />
          </div>

          <ImagePicker
            label={t('Custom KHQR Image (Optional — leave empty to auto-generate EMVCo KHQR)')}
            value={qrImage}
            onChange={setQrImage}
            fallback="📱"
            aspect="1:1"
          />
        </div>

        <div className="lg:col-span-5 p-6 rounded-3xl bg-[#0d1322] border border-slate-800 space-y-4">
          <div className="text-center">
            <h2 className="text-base font-black">{t('Live KHQR Preview')}</h2>
            <p className="text-xs text-slate-400">{t('Sample $25.00 checkout shown to customers')}</p>
          </div>
          <BakongQrCard
            amountCents={2500}
            reference="PREVIEW"
            previewSettings={{ accountId, merchantName, merchantCity, bankName, phoneNumber, telegramUsername, bakongUrl, khrRate, qrImage }}
          />
        </div>
      </div>
    </form>
  );
}
