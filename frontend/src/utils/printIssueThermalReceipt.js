import { formatDateTime, formatNumber } from './format';
import { printHtmlViaIframe } from '../components/common/qrLabel';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Thermal / check-style print for material issue batches (80mm roll, not A4).
 * Doc shape: { batchCode, issuedAt, items[{name,quantity,unit,floorLabel}], usta, warehouse, block, issuedBy }
 */
export function printIssueThermalReceipt(doc, { companyName } = {}) {
  if (!doc?.batchCode) return false;

  const company = companyName || 'XBuild';
  const ustaTxt = doc.usta
    ? `${doc.usta.firstName || ''} ${doc.usta.lastName || ''}`.trim()
    : (doc.ustaName || '—');
  const whTxt = doc.warehouse?.name || doc.warehouseName || '—';
  const blockTxt = doc.block
    ? (doc.block.name || doc.block.blockName || doc.block.code || '')
    : (doc.blockName || '');
  const issuerTxt = doc.issuedBy
    ? `${doc.issuedBy.firstName || ''} ${doc.issuedBy.lastName || ''}`.trim()
    : (doc.issuerName || '—');
  const url = `${window.location.origin}/custody/batch/${doc.batchCode}`;
  const items = doc.items || [];
  const itemBlocks = items.map((it, i) => `
    <div class="item">
      <div class="item-top">
        <span class="idx">${i + 1}.</span>
        <span class="iname">${escapeHtml(it.name || '—')}</span>
      </div>
      <div class="item-bot">
        <span>${escapeHtml(it.floorLabel || '—')}</span>
        <span class="qty">${formatNumber(it.quantity)} ${escapeHtml(it.unit || '')}</span>
      </div>
    </div>
  `).join('');

  const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8" />
<title>Квитанция — ${escapeHtml(doc.batchCode)}</title>
<style>
  @page { size: 80mm auto; margin: 2mm; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 80mm;
    margin: 0 auto;
    background: #fff;
    color: #000;
    font-family: "Courier New", Courier, ui-monospace, monospace;
    font-size: 12px;
    line-height: 1.35;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .ticket {
    width: 76mm;
    margin: 0 auto;
    padding: 2mm 2mm 4mm;
  }
  .center { text-align: center; }
  .brand {
    font-size: 15px;
    font-weight: 900;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  .doc-title {
    font-size: 11px;
    font-weight: 800;
    margin-top: 2px;
    letter-spacing: 0.08em;
  }
  .muted { color: #333; font-size: 10px; }
  .dash {
    border: none;
    border-top: 1px dashed #000;
    margin: 7px 0;
  }
  .dbl {
    border: none;
    border-top: 2px solid #000;
    margin: 6px 0;
  }
  .meta div { margin: 1px 0; word-break: break-word; }
  .meta b { font-weight: 800; }
  .item { padding: 4px 0; border-bottom: 1px dotted #999; }
  .item:last-child { border-bottom: none; }
  .item-top { display: flex; gap: 4px; font-weight: 700; }
  .idx { flex: 0 0 auto; color: #444; }
  .iname { flex: 1; word-break: break-word; }
  .item-bot {
    display: flex;
    justify-content: space-between;
    gap: 6px;
    margin-top: 1px;
    padding-left: 14px;
    font-size: 11px;
  }
  .qty { font-weight: 900; white-space: nowrap; }
  .total {
    font-size: 12px;
    font-weight: 900;
    text-align: right;
    margin: 4px 0;
  }
  .qr {
    display: block;
    margin: 6px auto 3px;
    width: 132px;
    height: 132px;
  }
  .code {
    font-size: 11px;
    font-weight: 900;
    letter-spacing: 0.03em;
    word-break: break-all;
  }
  .hint {
    font-size: 9px;
    color: #333;
    margin-top: 3px;
    line-height: 1.4;
  }
  .sign {
    margin-top: 10px;
  }
  .sign .row {
    margin-top: 12px;
    border-top: 1px solid #000;
    padding-top: 3px;
    text-align: center;
    font-size: 10px;
  }
  .thanks {
    margin-top: 8px;
    font-size: 10px;
    font-weight: 700;
  }
  @media print {
    html, body { width: 80mm; }
    .ticket { width: 76mm; }
  }
</style></head><body>
<div class="ticket">
  <div class="center">
    <div class="brand">${escapeHtml(company)}</div>
    <div class="doc-title">ЧИҚАРИШ КВИТАНЦИЯСИ</div>
    <div class="muted">${escapeHtml(formatDateTime(doc.issuedAt || new Date()))}</div>
  </div>

  <hr class="dbl" />

  <div class="meta">
    <div><b>ПАРТИЯ</b><br/>${escapeHtml(doc.batchCode)}</div>
    <div><b>УСТА</b><br/>${escapeHtml(ustaTxt || '—')}</div>
    <div><b>ОМБОР</b><br/>${escapeHtml(whTxt || '—')}</div>
    ${blockTxt ? `<div><b>БЛОК</b><br/>${escapeHtml(blockTxt)}</div>` : ''}
    <div><b>БЕРГАН</b><br/>${escapeHtml(issuerTxt || '—')}</div>
  </div>

  <hr class="dash" />
  <div class="center muted" style="font-weight:800;letter-spacing:.06em">МАТЕРИАЛЛАР</div>
  <hr class="dash" />

  ${itemBlocks || '<div class="center muted">—</div>'}

  <hr class="dash" />
  <div class="total">ЖАМИ: ${items.length} тур</div>
  <hr class="dbl" />

  <div class="center">
    <img class="qr" id="receipt-qr" alt="QR" width="132" height="132" />
    <div class="code">${escapeHtml(doc.batchCode)}</div>
    <p class="hint">QR сканерланг — партия таркиби.<br/>Узун лента квитанция (80мм).</p>
  </div>

  <div class="sign">
    <div class="row">Омборчи имзоси</div>
    <div class="row">Уста имзоси</div>
  </div>

  <div class="center thanks">*** РАҲМАТ ***</div>
</div>
<script src="https://cdn.jsdelivr.net/npm/qrcode@1.5.3/build/qrcode.min.js"><\/script>
<script>
  (function(){
    var url = ${JSON.stringify(url)};
    function goPrint(){ setTimeout(function(){ window.print(); }, 280); }
    function draw(){
      if (window.QRCode && QRCode.toDataURL) {
        QRCode.toDataURL(url, { width: 132, margin: 1, errorCorrectionLevel: 'M' }, function(err, dataUrl) {
          if (!err) {
            var el = document.getElementById('receipt-qr');
            if (el) el.src = dataUrl;
          }
          goPrint();
        });
      } else {
        goPrint();
      }
    }
    if (document.readyState === 'complete') draw();
    else window.addEventListener('load', draw);
  })();
<\/script>
</body></html>`;

  return printHtmlViaIframe(html);
}
