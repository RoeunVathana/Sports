import crypto from 'node:crypto';
import { get, run } from './db.js';
import { ApiError, optionalText } from './lib.js';

const DEFAULT_BAKONG = {
  enabled: true,
  accountId: 'sunnysport@aba',
  merchantName: 'SUNNY SPORT CLUB',
  merchantCity: 'Phnom Penh',
  bankName: 'ABA · BAKONG',
  phoneNumber: '+855 12 345 678',
  telegramUsername: 'sunnysportclub',
  bakongUrl: '',
  khrRate: 4100,
  qrImage: ''
};

function tlv(tag, value) {
  const str = String(value ?? '');
  const len = String(str.length).padStart(2, '0');
  return `${tag}${len}${str}`;
}

function crc16Ccitt(str) {
  let crc = 0xffff;
  for (let i = 0; i < str.length; i += 1) {
    crc ^= str.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j += 1) {
      crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function buildKhqrPayload({
  accountId = DEFAULT_BAKONG.accountId,
  merchantName = DEFAULT_BAKONG.merchantName,
  merchantCity = DEFAULT_BAKONG.merchantCity,
  amountUsd = 0,
  billNumber = ''
}) {
  const cleanAccount = String(accountId || DEFAULT_BAKONG.accountId).trim().slice(0, 32);
  const cleanName = String(merchantName || DEFAULT_BAKONG.merchantName).trim().slice(0, 25);
  const cleanCity = String(merchantCity || DEFAULT_BAKONG.merchantCity).trim().slice(0, 15);
  const amt = Number(amountUsd || 0);
  const hasAmount = Number.isFinite(amt) && amt > 0;

  // EMVCo KHQR format (Tag 29 = Individual Bakong Account)
  const merchantAccountInfo = tlv('29', tlv('00', cleanAccount));
  const additionalData = billNumber ? tlv('62', tlv('01', String(billNumber).slice(0, 25))) : '';

  const body =
    tlv('00', '01') +
    tlv('01', hasAmount ? '12' : '11') +
    merchantAccountInfo +
    tlv('52', '5999') +
    tlv('53', '840') + // 840 = USD
    (hasAmount ? tlv('54', amt.toFixed(2)) : '') +
    tlv('58', 'KH') +
    tlv('59', cleanName) +
    tlv('60', cleanCity) +
    additionalData +
    '6304';

  const crc = crc16Ccitt(body);
  const payload = `${body}${crc}`;
  const md5 = crypto.createHash('md5').update(payload).digest('hex');
  return { payload, md5 };
}

export async function getBakongSettings() {
  let saved = {};
  try {
    const row = await get("SELECT value FROM site_settings WHERE key = 'bakong_settings'");
    if (row?.value) saved = JSON.parse(row.value);
  } catch { /* ignore */ }

  return {
    enabled: saved.enabled !== undefined ? Boolean(saved.enabled) : DEFAULT_BAKONG.enabled,
    accountId: saved.accountId || process.env.BAKONG_ACCOUNT_ID || DEFAULT_BAKONG.accountId,
    merchantName: saved.merchantName || process.env.BAKONG_MERCHANT_NAME || DEFAULT_BAKONG.merchantName,
    merchantCity: saved.merchantCity || DEFAULT_BAKONG.merchantCity,
    bankName: saved.bankName || DEFAULT_BAKONG.bankName,
    phoneNumber: saved.phoneNumber ?? DEFAULT_BAKONG.phoneNumber,
    telegramUsername: saved.telegramUsername ?? DEFAULT_BAKONG.telegramUsername,
    bakongUrl: saved.bakongUrl || process.env.BAKONG_URL || '',
    khrRate: Number(saved.khrRate || DEFAULT_BAKONG.khrRate),
    qrImage: saved.qrImage || ''
  };
}

function safeQrImage(value, fallback = '') {
  if (value === undefined) return fallback;
  const img = optionalText(value, 'Bakong QR Image', { max: 900_000 });
  if (!img) return '';
  if (img.startsWith('data:')) {
    if (!/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(img)) {
      throw new ApiError(400, 'Upload a JPEG, PNG or WebP QR image.');
    }
    return img;
  }
  return img.slice(0, 500);
}

export async function saveBakongSettings(patch, userId) {
  const cur = await getBakongSettings();
  const khrRateRaw = patch.khrRate !== undefined ? Number(patch.khrRate) : cur.khrRate;
  const khrRate = Number.isFinite(khrRateRaw) && khrRateRaw >= 1000 && khrRateRaw <= 20000
    ? Math.round(khrRateRaw)
    : cur.khrRate;

  const next = {
    enabled: patch.enabled !== undefined ? Boolean(patch.enabled) : cur.enabled,
    accountId: patch.accountId !== undefined
      ? (optionalText(patch.accountId, 'Bakong Account ID', { max: 64 }) || DEFAULT_BAKONG.accountId)
      : cur.accountId,
    merchantName: patch.merchantName !== undefined
      ? (optionalText(patch.merchantName, 'Merchant Name', { max: 60 }) || DEFAULT_BAKONG.merchantName)
      : cur.merchantName,
    merchantCity: patch.merchantCity !== undefined
      ? (optionalText(patch.merchantCity, 'Merchant City', { max: 40 }) || DEFAULT_BAKONG.merchantCity)
      : cur.merchantCity,
    bankName: patch.bankName !== undefined
      ? (optionalText(patch.bankName, 'Bank Name', { max: 60 }) || DEFAULT_BAKONG.bankName)
      : cur.bankName,
    phoneNumber: patch.phoneNumber !== undefined
      ? optionalText(patch.phoneNumber, 'Phone Number', { max: 40 })
      : cur.phoneNumber,
    telegramUsername: patch.telegramUsername !== undefined
      ? optionalText(patch.telegramUsername, 'Telegram Username', { max: 60 }).replace(/^@+/, '')
      : cur.telegramUsername,
    bakongUrl: patch.bakongUrl !== undefined
      ? optionalText(patch.bakongUrl, 'Bakong URL', { max: 500 })
      : cur.bakongUrl,
    khrRate,
    qrImage: safeQrImage(patch.qrImage, cur.qrImage)
  };

  await run(
    `INSERT INTO site_settings (key, value, updated_by, updated_at)
     VALUES ('bakong_settings', ?, ?, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
    JSON.stringify(next),
    userId
  );

  return next;
}
