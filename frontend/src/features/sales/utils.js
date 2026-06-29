import { formatDate } from '../../utils/format';

export function toWholeAmount(value) {
  return Math.round(Number(value || 0));
}

export function getContractHtml(sale) {
  return sale?.contractSnapshot?.html || sale?.documents?.find((doc) => doc.type === 'contract')?.content || '';
}

export function downloadContractDoc(sale) {
  const html = getContractHtml(sale);
  if (!html) return;
  const blob = new Blob([html], { type: 'application/msword' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${sale?.contractNumber || 'contract'}.doc`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function fmtNum(n) {
  return new Intl.NumberFormat('uz-UZ').format(Math.round(Number(n || 0)));
}
export function paymentStatusLabel(s) {
  if (s === 'paid') return 'Тўланган';
  if (s === 'partial') return 'Қисман';
  if (s === 'overdue') return 'Муддати ўтган';
  return 'Тўланмаган';
}

export function getExportMeta(sale) {
  const projectName = sale?.projectId?.name || sale?.apartmentId?.projectId?.name || '—';
  const clientName  = `${sale?.clientId?.firstName || ''} ${sale?.clientId?.lastName || ''}`.trim() || '—';
  const aptNum      = sale?.apartmentId?.number || '—';
  const floor       = sale?.apartmentId?.floor || '—';
  const area        = sale?.apartmentId?.area ? `${sale.apartmentId.area} м²` : '—';
  const contract    = sale?.contractNumber || '—';
  const totalPrice  = `${fmtNum(sale?.totalPrice)} so'm`;
  const initPay     = `${fmtNum(sale?.initialPayment)} so'm`;
  const months      = sale?.installmentMonths || '—';
  const dateStr     = formatDate(sale?.contractDate || sale?.createdAt);
  return { projectName, clientName, aptNum, floor, area, contract, totalPrice, initPay, months, dateStr };
}

export function exportScheduleXlsx(sale) {
  const meta = getExportMeta(sale);
  const schedule = sale?.paymentSchedule || [];

  const totalAll     = schedule.reduce((s, x) => s + Math.round(Number(x.amount || 0)), 0);
  const totalPrinAll = schedule.reduce((s, x) => s + Math.round(Number(x.principalAmount || 0)), 0);
  const totalPaidAll = schedule.reduce((s, x) => {
    const p = Math.round(Number(x.paidAmount || 0)); const r = Math.round(Number(x.reserveApplied || 0)); const t = Math.round(Number(x.amount || 0));
    return s + Math.min(p, t) + r;
  }, 0);

  const css = `
    body { font-family: Arial, sans-serif; font-size: 10pt; }
    .title { background:#0F172A; color:#fff; font-size:14pt; font-weight:bold; padding:10px 16px; }
    .subtitle { background:#1E3A5F; color:#94A3B8; font-size:9pt; padding:5px 16px; }
    .info-bar { background:#F1F5F9; padding:8px 16px; }
    .info-bar table { width:100%; border-collapse:collapse; }
    .info-bar td { padding:3px 12px 3px 0; font-size:9pt; }
    .info-bar .lbl { color:#64748B; font-size:8pt; display:block; }
    .info-bar .val { font-weight:bold; color:#0F172A; }
    .main-table { width:100%; border-collapse:collapse; margin-top:4px; }
    .main-table th { background:#0F172A; color:#fff; font-size:9.5pt; font-weight:bold; text-align:center; padding:7px 8px; border:1px solid #1E293B; }
    .main-table td { font-size:9.5pt; padding:5px 8px; border:1px solid #CBD5E1; }
    .main-table tr:nth-child(even) td { background:#F8FAFC; }
    .num { text-align:center; font-weight:bold; }
    .date { text-align:center; }
    .money { text-align:right; }
    .status { text-align:center; font-weight:bold; color:#fff; border-radius:4px; }
    .s-paid    { background:#15803D; }
    .s-partial { background:#B45309; }
    .s-unpaid  { background:#475569; }
    .total-row td { background:#0F172A; color:#fff; font-weight:bold; font-size:10pt; border:1px solid #1E293B; }
    .footer { color:#94A3B8; font-size:7.5pt; text-align:right; padding:6px 0 2px; }
  `;

  const rows = schedule.map((item, idx) => {
    const p = Math.round(Number(item.paidAmount || 0));
    const r = Math.round(Number(item.reserveApplied || 0));
    const t = Math.round(Number(item.amount || 0));
    const pr = Math.round(Number(item.principalAmount || 0));
    const cov = Math.min(p, t) + r;
    const full = cov >= t && t > 0;
    const part = cov > 0 && cov < t;
    const sCls = full ? 's-paid' : part ? 's-partial' : 's-unpaid';
    const sLbl = full ? 'Тўланган' : part ? 'Қисман' : 'Тўланмаган';
    const rowBg = full ? '#F0FDF4' : part ? '#FFFBEB' : '#FFFFFF';
    return `<tr style="background:${rowBg}">
      <td class="num">${idx + 1}</td>
      <td class="date">${formatDate(item.dueDate)}</td>
      <td class="money">${fmtNum(t)} so'm</td>
      <td class="money">${fmtNum(pr)} so'm</td>
      <td class="money">${fmtNum(cov)} so'm</td>
      <td class="status ${sCls}">${sLbl}</td>
    </tr>`;
  }).join('');

  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="UTF-8"><style>${css}</style></head>
<body>
  <div class="title">ТЎЛОВ ЖАДВАЛИ &nbsp;—&nbsp; ${meta.projectName}</div>
  <div class="subtitle">Шартнома: ${meta.contract} &nbsp;•&nbsp; Квартира ${meta.aptNum} &nbsp;•&nbsp; ${meta.floor}-қават &nbsp;•&nbsp; ${meta.area} &nbsp;•&nbsp; ${meta.dateStr}</div>
  <div class="info-bar"><table><tr>
    <td><span class="lbl">Мижоз</span><span class="val">${meta.clientName}</span></td>
    <td><span class="lbl">Жами нарх</span><span class="val">${meta.totalPrice}</span></td>
    <td><span class="lbl">Бошланғич тўлов</span><span class="val">${meta.initPay}</span></td>
    <td><span class="lbl">Ойлар сони</span><span class="val">${meta.months}</span></td>
  </tr></table></div>
  <table class="main-table">
    <thead><tr>
      <th style="width:40px">#</th>
      <th>Тўлов санаси</th>
      <th>Жами тўлов</th>
      <th>Асосий сумма</th>
      <th>Тўланган</th>
      <th>Ҳолат</th>
    </tr></thead>
    <tbody>${rows}</tbody>
    <tfoot><tr class="total-row">
      <td class="num">—</td>
      <td class="date">ЖАМИ</td>
      <td class="money">${fmtNum(totalAll)} so'm</td>
      <td class="money">${fmtNum(totalPrinAll)} so'm</td>
      <td class="money">${fmtNum(totalPaidAll)} so'm</td>
      <td></td>
    </tr></tfoot>
  </table>
  <div class="footer">Ҳужжат санаси: ${formatDate(new Date())} &nbsp;•&nbsp; Build ERP тизими</div>
</body></html>`;

  const blob = new Blob(['\uFEFF' + html], { type: 'application/vnd.ms-excel;charset=utf-8' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href = url;
  a.download = `tolov-jadvali-${sale?.contractNumber || 'export'}.xls`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function exportSchedulePdf(sale) {
  const { default: jsPDF } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');

  function bufToBase64(buf) {
    const bytes = new Uint8Array(buf);
    let result = '';
    for (let i = 0; i < bytes.length; i += 4096) {
      result += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + 4096, bytes.length)));
    }
    return btoa(result);
  }
  let fontLoaded = false;
  try {
    const [r1, r2] = await Promise.all([fetch('/fonts/Arial.ttf'), fetch('/fonts/Arial-Bold.ttf')]);
    if (r1.ok && r2.ok) {
      const [b1, b2] = await Promise.all([r1.arrayBuffer(), r2.arrayBuffer()]);
      const jsPDFInstance = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      jsPDFInstance.addFileToVFS('Arial.ttf', bufToBase64(b1));
      jsPDFInstance.addFont('Arial.ttf', 'Arial', 'normal');
      jsPDFInstance.addFileToVFS('Arial-Bold.ttf', bufToBase64(b2));
      jsPDFInstance.addFont('Arial-Bold.ttf', 'Arial', 'bold');
      fontLoaded = true;
      return buildPdf(jsPDFInstance, autoTable, sale, 'Arial', fontLoaded);
    }
  } catch {  }
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  return buildPdf(doc, autoTable, sale, 'helvetica', false);
}

export function buildPdf(doc, autoTable, sale, fontFamily, hasCyrillic) {
  const meta = getExportMeta(sale);

  const pageW = doc.internal.pageSize.getWidth();
  const ML = 12, MR = 12;

  const setF = (style = 'normal', size = 10) => {
    doc.setFont(fontFamily, style);
    doc.setFontSize(size);
  };

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageW, 32, 'F');

  doc.setFillColor(99, 102, 241);
  doc.rect(0, 0, pageW, 2, 'F');

  setF('bold', 15);
  doc.setTextColor(255, 255, 255);
  doc.text('ТЎЛОВ ЖАДВАЛИ', ML, 14);

  const projLabel = meta.projectName !== '—' ? meta.projectName : '';
  if (projLabel) {
    setF('normal', 10);
    doc.setTextColor(148, 163, 184);
    const projW = doc.getTextWidth(projLabel);
    doc.text(projLabel, pageW - MR - projW, 14);
  }

  setF('normal', 8.5);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `Шартнома: ${meta.contract}   •   Квартира ${meta.aptNum}   •   ${meta.floor}-қават   •   ${meta.area}   •   ${meta.dateStr}`,
    ML, 24,
  );

  doc.setFillColor(241, 245, 249);
  doc.rect(0, 32, pageW, 22, 'F');
  doc.setFillColor(226, 232, 240);
  doc.rect(0, 53.5, pageW, 0.5, 'F');

  const infoCols = [
    { label: 'Мижоз',            value: meta.clientName  },
    { label: 'Жами нарх',        value: meta.totalPrice  },
    { label: 'Бошланғич тўлов',  value: meta.initPay     },
    { label: 'Ойлар сони',       value: String(meta.months) },
  ];
  const colW = (pageW - ML - MR) / infoCols.length;
  infoCols.forEach(({ label, value }, i) => {
    const x = ML + i * colW;
    setF('normal', 7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(label, x, 40);
    setF('bold', 9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(value, x, 49);
  });

  const schedule = sale?.paymentSchedule || [];

  const totalAll     = schedule.reduce((s, x) => s + Math.round(Number(x.amount || 0)), 0);
  const totalPrinAll = schedule.reduce((s, x) => s + Math.round(Number(x.principalAmount || 0)), 0);
  const totalPaidAll = schedule.reduce((s, x) => {
    const p = Math.round(Number(x.paidAmount || 0));
    const r = Math.round(Number(x.reserveApplied || 0));
    const t = Math.round(Number(x.amount || 0));
    return s + Math.min(p, t) + r;
  }, 0);

  const rows = schedule.map((item, idx) => {
    const paidAmt    = Math.round(Number(item.paidAmount || 0));
    const reserveAmt = Math.round(Number(item.reserveApplied || 0));
    const totalAmt   = Math.round(Number(item.amount || 0));
    const principal  = Math.round(Number(item.principalAmount || 0));
    const coverage   = Math.min(paidAmt, totalAmt) + reserveAmt;
    const isFullPaid = coverage >= totalAmt && totalAmt > 0;
    const isPartial  = coverage > 0 && coverage < totalAmt;
    const status     = isFullPaid ? 'Тўланган' : isPartial ? 'Қисман' : 'Тўланмаган';
    return [
      String(idx + 1),
      formatDate(item.dueDate),
      `${fmtNum(totalAmt)} so'm`,
      `${fmtNum(principal)} so'm`,
      `${fmtNum(coverage)} so'm`,
      status,
    ];
  });

  rows.push(['ЖАМИ', '', `${fmtNum(totalAll)} so'm`, `${fmtNum(totalPrinAll)} so'm`, `${fmtNum(totalPaidAll)} so'm`, '']);

  autoTable(doc, {
    startY: 56,
    head: [['#', 'Тўлов санаси', 'Жами тўлов', 'Асосий сумма', 'Тўланган', 'Ҳолат']],
    body: rows,
    theme: 'plain',
    styles: {
      font: fontFamily,
      fontSize: 9,
      cellPadding: { top: 4, bottom: 4, left: 5, right: 5 },
      valign: 'middle',
      lineColor: [226, 232, 240],
      lineWidth: 0.3,
      textColor: [15, 23, 42],
    },
    headStyles: {
      font: fontFamily,
      fontStyle: 'bold',
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      halign: 'center',
      fontSize: 8.5,
      cellPadding: { top: 5, bottom: 5, left: 5, right: 5 },
    },
    tableWidth: pageW - ML - MR,
    columnStyles: {
      0: { halign: 'center', cellWidth: 22,  fontStyle: 'bold', overflow: 'hidden' },
      1: { halign: 'center', cellWidth: 30 },
      2: { halign: 'right',  cellWidth: 'auto' },
      3: { halign: 'right',  cellWidth: 'auto' },
      4: { halign: 'right',  cellWidth: 'auto' },
      5: { halign: 'center', cellWidth: 48 },
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    didParseCell(data) {
      const isLastRow = data.row.index === rows.length - 1;
      if (data.section === 'body' && isLastRow) {
        data.cell.styles.fillColor  = [15, 23, 42];
        data.cell.styles.textColor  = [255, 255, 255];
        data.cell.styles.fontStyle  = 'bold';
        data.cell.styles.fontSize   = 9.5;
        return;
      }
      if (data.section === 'body') {
        const item = schedule[data.row.index];
        if (!item) return;
        const paidAmt    = Math.round(Number(item.paidAmount || 0));
        const reserveAmt = Math.round(Number(item.reserveApplied || 0));
        const totalAmt   = Math.round(Number(item.amount || 0));
        const coverage   = Math.min(paidAmt, totalAmt) + reserveAmt;
        const isFullPaid = coverage >= totalAmt && totalAmt > 0;
        const isPartial  = coverage > 0 && coverage < totalAmt;

        if (data.column.index === 5) {
          if (isFullPaid)  { data.cell.styles.fillColor = [21, 128, 61];   data.cell.styles.textColor = [255,255,255]; data.cell.styles.fontStyle = 'bold'; }
          else if (isPartial){ data.cell.styles.fillColor = [180, 83, 9];  data.cell.styles.textColor = [255,255,255]; data.cell.styles.fontStyle = 'bold'; }
          else             { data.cell.styles.fillColor = [71, 85, 105];   data.cell.styles.textColor = [255,255,255]; data.cell.styles.fontStyle = 'bold'; }
        } else {
          if (isFullPaid)    data.cell.styles.fillColor = [240, 253, 244];
          else if (isPartial) data.cell.styles.fillColor = [255, 251, 235];
          else               data.cell.styles.fillColor = [255, 255, 255];
        }
      }
    },
    margin: { left: ML, right: MR },
  });

  const finalY = doc.lastAutoTable.finalY;
  doc.setFillColor(226, 232, 240);
  doc.rect(ML, finalY + 3, pageW - ML - MR, 0.3, 'F');

  setF('normal', 7);
  doc.setTextColor(148, 163, 184);
  doc.text(`Ҳужжат санаси: ${formatDate(new Date())}`, ML, finalY + 9);
  const brand = 'Build ERP tizimi';
  doc.text(brand, pageW - MR - doc.getTextWidth(brand), finalY + 9);

  doc.save(`tolov-jadvali-${sale?.contractNumber || 'export'}.pdf`);
}

export const MONTH_NAMES_UZ = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];

export function paymentMethodLabel(m) {
  if (m === 'cash') return 'Нақд пул';
  if (m === 'bank_transfer') return 'Банк ўтказмаси';
  if (m === 'card') return 'Пластик карта';
  return '—';
}

export function printPaymentReceipt(sale, item, index) {
  const clientName  = `${sale?.clientId?.firstName || ''} ${sale?.clientId?.lastName || ''}`.trim() || '—';
  const orgName     = sale?.contractSnapshot?.seller?.fullName || sale?.projectId?.name || 'Build ERP';
  const projectName = sale?.projectId?.name || sale?.apartmentId?.projectId?.name || '—';
  const apt         = sale?.apartmentId;
  const aptNumber   = apt?.number || '—';
  const floor       = apt?.floor ? `${apt.floor}-қават` : '—';
  const block       = apt?.block || apt?.entrance || '—';
  const address     = sale?.contractSnapshot?.apartmentAddress || `${projectName}, кв. ${aptNumber}`;
  const contractNum = sale?.contractNumber || '—';
  const paidDate    = item.paidDate ? formatDate(item.paidDate) : formatDate(new Date());
  const dueD        = new Date(item.dueDate);
  const payMonth    = `${MONTH_NAMES_UZ[dueD.getMonth()]} ${dueD.getFullYear()}`;
  const docNumber   = `${contractNum}-${String(index + 1).padStart(2, '0')}`;
  const paidAmt     = fmtNum(item.paidAmount || 0);
  const pmLabel     = paymentMethodLabel(item.paymentMethod);

  const schedule    = sale?.paymentSchedule || [];
  const totalPaidSched = schedule.reduce((s, x) => {
    const p = Math.round(Number(x.paidAmount || 0));
    const r = Math.round(Number(x.reserveApplied || 0));
    const t = Math.round(Number(x.amount || 0));
    return s + Math.min(p, t) + r;
  }, 0);
  const remainingDebt   = Math.max(0, (sale?.totalPrice || 0) - (sale?.initialPayment || 0) - totalPaidSched);
  const remainingMonths = schedule.filter((_, i) => i > index && schedule[i].status !== 'paid').length;

  const bankRows = item.paymentMethod === 'bank_transfer' && (item.bankName || item.bankAccount)
    ? `<tr><td class="lbl">Банк номи</td><td class="val">${item.bankName || '—'}</td></tr>
       <tr><td class="lbl">Банк ҳисоб рақами</td><td class="val">${item.bankAccount || '—'}</td></tr>`
    : '';

  const futureRows = schedule
    .filter((_, i) => i > index && schedule[i].status !== 'paid')
    .slice(0, 5)
    .map((s, i) => {
      const d = new Date(s.dueDate);
      return `<tr><td>${MONTH_NAMES_UZ[d.getMonth()]} ${d.getFullYear()}</td><td style="text-align:right">${fmtNum(s.amount)} so'm</td><td style="text-align:center;color:#64748b">${s.status === 'paid' ? 'Тўланган' : 'Кутилмоқда'}</td></tr>`;
    }).join('');

  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8">
<title>Квитанция ${docNumber}</title>
<style>
* { margin:0;padding:0;box-sizing:border-box; }
body { font-family:Arial,sans-serif;font-size:11pt;color:#1e293b;background:white; }
.page { max-width:190mm;margin:0 auto;padding:14mm 12mm; }
.header { text-align:center;padding-bottom:12px;border-bottom:2px solid #0f172a;margin-bottom:14px; }
.org { font-size:15pt;font-weight:bold;color:#0f172a;letter-spacing:.5px; }
.title { font-size:12pt;font-weight:bold;color:#334155;margin-top:5px; }
.docnum { font-size:9pt;color:#64748b;margin-top:3px; }
table.info { width:100%;border-collapse:collapse;margin-bottom:14px; }
table.info td { padding:6px 8px;vertical-align:top; }
table.info tr { border-bottom:1px solid #e2e8f0; }
table.info tr:last-child { border-bottom:none; }
.lbl { width:42%;color:#64748b;font-size:10pt; }
.val { font-weight:600;color:#0f172a;font-size:10pt; }
.amount-box { background:#f0fdf4;border:1.5px solid #86efac;border-radius:8px;padding:12px 16px;text-align:center;margin-bottom:14px; }
.amt-lbl { font-size:9pt;color:#16a34a;text-transform:uppercase;letter-spacing:.08em; }
.amt-val { font-size:20pt;font-weight:bold;color:#15803d;margin-top:3px; }
.debt-row { display:flex;justify-content:space-between;background:#fff7ed;border:1.5px solid #fdba74;border-radius:8px;padding:10px 14px;margin-bottom:14px; }
.debt-lbl { font-size:9pt;color:#92400e; }
.debt-val { font-size:12pt;font-weight:bold;color:#c2410c;margin-top:2px; }
.section-title { font-size:8.5pt;font-weight:bold;color:#475569;text-transform:uppercase;letter-spacing:.1em;margin-bottom:6px; }
table.future { width:100%;border-collapse:collapse;font-size:9pt; }
table.future th { background:#f1f5f9;padding:5px 8px;text-align:left;color:#64748b;font-size:8pt; }
table.future td { padding:5px 8px;border-bottom:1px solid #f1f5f9; }
.footer { border-top:1px solid #e2e8f0;padding-top:10px;margin-top:12px; }
.footer-txt { font-size:8pt;color:#94a3b8;line-height:1.6; }
.stamp-area { margin-top:20px;display:flex;justify-content:space-between; }
.stamp-col { text-align:center;font-size:9pt;color:#475569; }
.stamp-line { border-top:1px solid #94a3b8;width:120px;margin:28px auto 4px; }
@media print { body{print-color-adjust:exact;-webkit-print-color-adjust:exact;} }
</style></head><body><div class="page">
  <div class="header">
    <div class="org">${orgName}</div>
    <div class="title">ТЎЛОВ КВИТАНЦИЯСИ</div>
    <div class="docnum">Ҳужжат №: ${docNumber} &nbsp;•&nbsp; Сана: ${paidDate}</div>
  </div>
  <table class="info">
    <tr><td class="lbl">Тўловчи (ФИО)</td><td class="val">${clientName}</td></tr>
    <tr><td class="lbl">Лойиҳа</td><td class="val">${projectName}</td></tr>
    <tr><td class="lbl">Объект манзили</td><td class="val">${address}</td></tr>
    <tr><td class="lbl">Блок / Подъезд</td><td class="val">${block}</td></tr>
    <tr><td class="lbl">Қават</td><td class="val">${floor}</td></tr>
    <tr><td class="lbl">Квартира №</td><td class="val">${aptNumber}</td></tr>
    <tr><td class="lbl">Тўлов ойи учун</td><td class="val">${payMonth} (${index + 1}-ой)</td></tr>
    <tr><td class="lbl">Тўлов санаси</td><td class="val">${paidDate}</td></tr>
    <tr><td class="lbl">Тўлов тури</td><td class="val">${pmLabel}</td></tr>
    ${bankRows}
    <tr><td class="lbl">Шартнома №</td><td class="val">${contractNum}</td></tr>
  </table>
  <div class="amount-box">
    <div class="amt-lbl">Тўланган сумма</div>
    <div class="amt-val">${paidAmt} so'm</div>
  </div>
  <div class="debt-row">
    <div><div class="debt-lbl">Қолган умумий қарз</div><div class="debt-val">${fmtNum(remainingDebt)} so'm</div></div>
    <div style="text-align:right"><div class="debt-lbl">Қолган тўлов ойлари</div><div class="debt-val" style="color:#b45309">${remainingMonths} ой</div></div>
  </div>
  ${futureRows ? `<div class="section-title">Келгуси тўловлар</div>
  <table class="future"><thead><tr><th>Ой</th><th style="text-align:right">Сумма</th><th style="text-align:center">Ҳолат</th></tr></thead>
  <tbody>${futureRows}</tbody></table>` : ''}
  <div class="footer">
    <div class="footer-txt">
      Жами нарх: ${fmtNum(sale?.totalPrice || 0)} so'm &nbsp;•&nbsp; Бошланғич тўлов: ${fmtNum(sale?.initialPayment || 0)} so'm<br>
      Ушбу квитанция Build ERP тизимида автоматик яратилган расмий ҳужжат ҳисобланади.
    </div>
    <div class="stamp-area">
      <div class="stamp-col"><div class="stamp-line"></div>Тўловчи имзоси</div>
      <div class="stamp-col"><div class="stamp-line"></div>Масъул шахс имзоси</div>
    </div>
  </div>
</div><script>window.onload=function(){window.print();}</script></body></html>`;

  const win = window.open('', '_blank', 'width=820,height=940');
  if (win) { win.document.write(html); win.document.close(); }
}
