// Branded high-contrast print & CSV export engine for Sunny Sport Club · Stadium 9v9
const KHR_RATE = 4100;

function esc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtUsd(cents) {
  return `$${(Number(cents || 0) / 100).toFixed(2)}`;
}

function fmtKhr(cents) {
  const riel = Math.round((Number(cents || 0) / 100) * KHR_RATE);
  return `${riel.toLocaleString('en-US')} ៛`;
}

function openPrintWindow(title, htmlBody, pageCss = '') {
  const win = window.open('', '_blank', 'width=920,height=780');
  if (!win) {
    // Fallback: hidden iframe print if browser blocked popup
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>${pageCss}</style></head><body>${htmlBody}</body></html>`);
    doc.close();
    setTimeout(() => {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
      setTimeout(() => iframe.remove(), 1500);
    }, 250);
    return;
  }

  win.document.open();
  win.document.write(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${esc(title)}</title>
    <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Khmer:wght@400;600;700&family=Plus+Jakarta+Sans:wght@500;700;800&display=swap" rel="stylesheet" />
    <style>${pageCss}</style>
  </head>
  <body>
    <div class="no-print toolbar">
      <button onclick="window.print()" class="btn-print">🖨️ Print / Save PDF</button>
      <button onclick="window.close()" class="btn-close">Close</button>
    </div>
    ${htmlBody}
    <script>setTimeout(function(){ window.focus(); window.print(); }, 350);</script>
  </body>
</html>`);
  win.document.close();
}

export function printReceipt({
  title = 'OFFICIAL RECEIPT',
  receiptNo = '',
  dateText = new Date().toLocaleString(),
  customerName = 'Walk-in Customer',
  customerPhone = '',
  paymentMethod = 'KHQR / Cash',
  status = 'PAID',
  bookingCode = '',
  items = [], // [{ name, qty, unitCents, totalCents }]
  subtotalCents = 0,
  discountCents = 0,
  discountLabel = 'Discount',
  totalCents = 0,
  paidCents = null,
  balanceCents = 0,
  note = ''
}) {
  const paid = paidCents !== null ? paidCents : totalCents;
  const css = `
    * { box-sizing: border-box; }
    body { margin: 0; padding: 24px; background: #f1f5f9; font-family: 'Plus Jakarta Sans', 'Noto Sans Khmer', sans-serif; color: #0f172a; }
    .toolbar { max-width: 420px; margin: 0 auto 14px; display: flex; justify-content: flex-end; gap: 8px; }
    .btn-print { background: #059669; color: #fff; border: 0; border-radius: 999px; padding: 8px 16px; font-weight: 800; cursor: pointer; }
    .btn-close { background: #e2e8f0; color: #0f172a; border: 0; border-radius: 999px; padding: 8px 14px; font-weight: 700; cursor: pointer; }
    .paper { max-width: 420px; margin: 0 auto; background: #fff; border: 1px solid #cbd5e1; border-radius: 16px; padding: 24px; box-shadow: 0 12px 30px rgba(15,23,42,0.08); }
    .brand { text-align: center; border-bottom: 2px dashed #cbd5e1; padding-bottom: 14px; margin-bottom: 14px; }
    .brand h1 { margin: 0; font-size: 20px; font-weight: 800; letter-spacing: -0.3px; }
    .brand .sub { font-size: 11px; color: #475569; margin-top: 3px; }
    .badge { display: inline-block; margin-top: 8px; padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 800; background: #d1fae5; color: #065f46; }
    .meta { font-size: 12px; display: grid; gap: 5px; margin-bottom: 14px; }
    .row { display: flex; justify-content: space-between; gap: 10px; }
    .muted { color: #64748b; }
    table { width: 100%; border-collapse: collapse; margin: 12px 0; font-size: 12px; }
    th { text-align: left; border-bottom: 1px solid #cbd5e1; padding: 6px 0; color: #475569; font-size: 11px; text-transform: uppercase; }
    td { padding: 7px 0; border-bottom: 1px dotted #e2e8f0; }
    .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .totals { border-top: 2px dashed #cbd5e1; padding-top: 10px; display: grid; gap: 5px; font-size: 13px; }
    .grand { font-size: 17px; font-weight: 800; color: #059669; padding-top: 4px; }
    .qr-box { margin-top: 14px; padding: 10px; border: 1px solid #cbd5e1; border-radius: 10px; text-align: center; background: #f8fafc; }
    .qr-code { font-family: monospace; font-size: 18px; font-weight: 800; letter-spacing: 2px; }
    .foot { text-align: center; margin-top: 16px; padding-top: 12px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #64748b; }
    @media print {
      body { background: #fff; padding: 0; }
      .no-print { display: none !important; }
      .paper { box-shadow: none; border: 0; max-width: 100%; padding: 8px; }
    }
  `;

  const rowsHtml = items.map((it) => `
    <tr>
      <td><strong>${esc(it.name)}</strong>${it.sub ? `<div class="muted" style="font-size:11px">${esc(it.sub)}</div>` : ''}</td>
      <td class="num">${esc(it.qty)}</td>
      <td class="num">${fmtUsd(it.totalCents)}</td>
    </tr>
  `).join('');

  const body = `
    <div class="paper">
      <div class="brand">
        <h1>SUNNY SPORT CLUB</h1>
        <div class="sub">Stadium 9v9 · Street 271, Sen Sok, Phnom Penh</div>
        <div class="sub">Tel: +855 16 212 268 · Asia/Phnom_Penh</div>
        <span class="badge">${esc(title)} · ${esc(String(status).toUpperCase())}</span>
      </div>

      <div class="meta">
        <div class="row"><span class="muted">Receipt #</span><strong>${esc(receiptNo)}</strong></div>
        <div class="row"><span class="muted">Date / Time</span><span>${esc(dateText)}</span></div>
        <div class="row"><span class="muted">Customer</span><strong>${esc(customerName)}</strong></div>
        ${customerPhone ? `<div class="row"><span class="muted">Phone</span><span>${esc(customerPhone)}</span></div>` : ''}
        <div class="row"><span class="muted">Payment</span><strong>${esc(paymentMethod)}</strong></div>
      </div>

      <table>
        <thead>
          <tr><th>Description</th><th class="num">Qty</th><th class="num">Amount</th></tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>

      <div class="totals">
        <div class="row"><span class="muted">Subtotal</span><span class="num">${fmtUsd(subtotalCents || totalCents)}</span></div>
        ${discountCents > 0 ? `<div class="row" style="color:#059669"><span>${esc(discountLabel)}</span><strong class="num">−${fmtUsd(discountCents)}</strong></div>` : ''}
        <div class="row grand"><span>TOTAL (USD)</span><span class="num">${fmtUsd(totalCents)}</span></div>
        <div class="row"><span class="muted">TOTAL (KHR ~4,100)</span><strong class="num">${fmtKhr(totalCents)}</strong></div>
        <div class="row"><span class="muted">Amount Paid</span><strong class="num">${fmtUsd(paid)}</strong></div>
        ${balanceCents > 0 ? `<div class="row" style="color:#b45309"><span>Balance Due at Check-In</span><strong class="num">${fmtUsd(balanceCents)}</strong></div>` : ''}
      </div>

      ${bookingCode ? `
        <div class="qr-box">
          <div class="muted" style="font-size:10px;text-transform:uppercase;font-weight:700">Check-In Verification Code</div>
          <div class="qr-code">${esc(bookingCode)}</div>
        </div>
      ` : ''}

      ${note ? `<div style="margin-top:10px;font-size:11px;color:#475569"><strong>Note:</strong> ${esc(note)}</div>` : ''}

      <div class="foot">
        Thank you for playing at Sunny Sport Club · Stadium 9v9!<br />
        សូមអរគុណដែលបានប្រើប្រាស់សេវាកម្មរបស់យើង!
      </div>
    </div>
  `;

  openPrintWindow(`${title} ${receiptNo}`, body, css);
}

export function printReport({
  title = 'Management Report',
  subtitle = 'Sunny Sport Club · Stadium 9v9',
  period = 'All Time',
  generatedBy = 'Admin',
  kpis = [], // [{ label, value, sub }]
  sections = [] // [{ title, columns: [{ key, label, align }], rows: [...] }]
}) {
  const css = `
    * { box-sizing: border-box; }
    body { margin: 0; padding: 28px; background: #f1f5f9; font-family: 'Plus Jakarta Sans', 'Noto Sans Khmer', sans-serif; color: #0f172a; }
    .toolbar { max-width: 1020px; margin: 0 auto 14px; display: flex; justify-content: flex-end; gap: 8px; }
    .btn-print { background: #059669; color: #fff; border: 0; border-radius: 999px; padding: 9px 18px; font-weight: 800; cursor: pointer; }
    .btn-close { background: #e2e8f0; color: #0f172a; border: 0; border-radius: 999px; padding: 9px 14px; font-weight: 700; cursor: pointer; }
    .sheet { max-width: 1020px; margin: 0 auto; background: #fff; border: 1px solid #cbd5e1; border-radius: 16px; padding: 32px; box-shadow: 0 12px 35px rgba(15,23,42,0.08); }
    .hdr { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #059669; padding-bottom: 16px; margin-bottom: 22px; gap: 16px; }
    .hdr h1 { margin: 0; font-size: 24px; font-weight: 800; }
    .hdr .sub { font-size: 12px; color: #475569; margin-top: 4px; }
    .hdr-right { text-align: right; font-size: 12px; color: #475569; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 24px; }
    .kpi { border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px 14px; background: #f8fafc; }
    .kpi .lbl { font-size: 11px; color: #64748b; font-weight: 700; text-transform: uppercase; }
    .kpi .val { font-size: 20px; font-weight: 800; color: #0f172a; margin-top: 4px; font-variant-numeric: tabular-nums; }
    .kpi .sub { font-size: 11px; color: #059669; font-weight: 700; margin-top: 2px; }
    h2 { font-size: 15px; font-weight: 800; margin: 22px 0 8px; padding-bottom: 6px; border-bottom: 1px solid #e2e8f0; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th { text-align: left; background: #f1f5f9; color: #334155; padding: 8px 10px; font-size: 11px; text-transform: uppercase; border-bottom: 1px solid #cbd5e1; }
    td { padding: 8px 10px; border-bottom: 1px solid #e2e8f0; }
    tr:nth-child(even) td { background: #f8fafc; }
    .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .sigs { display: grid; grid-template-columns: 1fr 1fr; gap: 48px; margin-top: 40px; padding-top: 16px; }
    .sig { border-top: 1px solid #94a3b8; padding-top: 6px; font-size: 12px; color: #475569; text-align: center; }
    @media print {
      @page { size: A4; margin: 12mm; }
      body { background: #fff; padding: 0; }
      .no-print { display: none !important; }
      .sheet { box-shadow: none; border: 0; padding: 0; max-width: 100%; }
    }
  `;

  const kpiHtml = kpis.length ? `
    <div class="kpis">
      ${kpis.map((k) => `
        <div class="kpi">
          <div class="lbl">${esc(k.label)}</div>
          <div class="val">${esc(k.value)}</div>
          ${k.sub ? `<div class="sub">${esc(k.sub)}</div>` : ''}
        </div>
      `).join('')}
    </div>
  ` : '';

  const sectionsHtml = sections.map((sec) => `
    <h2>${esc(sec.title)} (${sec.rows.length})</h2>
    <table>
      <thead>
        <tr>${sec.columns.map((c) => `<th class="${c.align === 'right' ? 'num' : ''}">${esc(c.label)}</th>`).join('')}</tr>
      </thead>
      <tbody>
        ${sec.rows.length ? sec.rows.map((r) => `
          <tr>${sec.columns.map((c) => `<td class="${c.align === 'right' ? 'num' : ''}">${esc(r[c.key] ?? '')}</td>`).join('')}</tr>
        `).join('') : `<tr><td colspan="${sec.columns.length}" style="text-align:center;color:#64748b;padding:16px">No records in selected period.</td></tr>`}
      </tbody>
    </table>
  `).join('');

  const body = `
    <div class="sheet">
      <div class="hdr">
        <div>
          <h1>${esc(title)}</h1>
          <div class="sub">${esc(subtitle)} · Street 271, Sen Sok, Phnom Penh</div>
        </div>
        <div class="hdr-right">
          <div><strong>Period:</strong> ${esc(period)}</div>
          <div><strong>Generated:</strong> ${esc(new Date().toLocaleString())}</div>
          <div><strong>Prepared By:</strong> ${esc(generatedBy)}</div>
        </div>
      </div>
      ${kpiHtml}
      ${sectionsHtml}
      <div class="sigs">
        <div class="sig">Prepared By (${esc(generatedBy)})</div>
        <div class="sig">Approved By (Club Manager / Finance)</div>
      </div>
    </div>
  `;

  openPrintWindow(title, body, css);
}

export function downloadCsv(filename, columns, rows) {
  const csvEsc = (v) => {
    const s = String(v ?? '');
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = columns.map((c) => csvEsc(c.label)).join(',');
  const lines = rows.map((r) => columns.map((c) => csvEsc(r[c.key])).join(','));
  // UTF-8 BOM so Khmer characters render properly in Excel
  const blob = new Blob(['\uFEFF' + [header, ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
