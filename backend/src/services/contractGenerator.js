const PizZip = require('pizzip');
const Docxtemplater = require('docxtemplater');
const libre = require('libreoffice-convert');
const mammoth = require('mammoth');
const { promisify } = require('util');
const { execSync } = require('child_process');
const axios = require('axios');
const { numberToUzCyrWords, formatDateCyr } = require('../utils/contractTemplate');

const libreConvert = promisify(libre.convert);

const PAYMENT_TYPE_LABELS_UZ = {
  cash: 'Naqd',
  installment: 'Muddatli to`lov',
  mortgage: 'Ipoteka',
  mixed: 'Aralash',
};
const PAYMENT_TYPE_LABELS_UZ_CYR = {
  cash: 'Нақд',
  installment: 'Муддатли тўлов',
  mortgage: 'Ипотека',
  mixed: 'Аралаш',
};
const PAYMENT_TYPE_LABELS_RU = {
  cash: 'Наличные',
  installment: 'Рассрочка',
  mortgage: 'Ипотека',
  mixed: 'Смешанный',
};

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

let libreOfficeAvailable = null;

function checkLibreOffice() {
  if (libreOfficeAvailable !== null) return libreOfficeAvailable;

  const envPath = process.env.LIBREOFFICE_PATH;
  if (envPath && fs.existsSync(envPath)) {
    libreOfficeAvailable = true;
    return true;
  }

  const isWin = process.platform === 'win32';
  const lookup = (cmd) => {
    try {
      execSync(`${isWin ? 'where' : 'which'} ${cmd}`, { stdio: 'ignore' });
      return true;
    } catch { return false; }
  };
  if (lookup('soffice') || lookup('libreoffice')) {
    libreOfficeAvailable = true;
    return true;
  }

  if (isWin) {
    const candidates = [
      'C:\\Program Files\\LibreOffice\\program\\soffice.exe',
      'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe',
    ];
    for (const p of candidates) {
      if (fs.existsSync(p)) {

        process.env.LIBREOFFICE_PATH = p;
        libreOfficeAvailable = true;
        return true;
      }
    }
  } else {
    const unixCandidates = ['/usr/bin/soffice', '/usr/bin/libreoffice', '/usr/local/bin/soffice'];
    for (const p of unixCandidates) {
      if (fs.existsSync(p)) {
        libreOfficeAvailable = true;
        return true;
      }
    }
  }

  libreOfficeAvailable = false;
  return false;
}

let wordAvailable = null;
function checkWord() {
  if (wordAvailable !== null) return wordAvailable;
  if (process.platform !== 'win32') {
    wordAvailable = false;
    return false;
  }
  try {

    const result = spawnSync('reg', ['query', 'HKCR\\Word.Application'], {
      stdio: ['ignore', 'pipe', 'ignore'],
      encoding: 'utf8',
      timeout: 3000,
    });
    wordAvailable = result.status === 0;
  } catch {
    wordAvailable = false;
  }
  return wordAvailable;
}

function escapePsSingle(s) {

  return String(s).replace(/'/g, "''");
}

async function convertToPdfViaWord(docxBuffer) {
  if (process.platform !== 'win32' || !checkWord()) {
    return { buffer: null, error: 'Microsoft Word topilmadi' };
  }

  const tmpDir = os.tmpdir();
  const id = crypto.randomBytes(8).toString('hex');
  const docxPath = path.join(tmpDir, `xb-tpl-${id}.docx`);
  const pdfPath = path.join(tmpDir, `xb-tpl-${id}.pdf`);

  try {
    fs.writeFileSync(docxPath, docxBuffer);

    const script = `
$ErrorActionPreference = 'Stop'
$word = $null
try {
  $word = New-Object -ComObject Word.Application
  $word.Visible = $false
  $word.DisplayAlerts = 0
  $word.AutomationSecurity = 3
  $doc = $word.Documents.Open('${escapePsSingle(docxPath)}', $false, $true, $false)
  try {
    $doc.SaveAs2('${escapePsSingle(pdfPath)}', 17)
  } finally {
    $doc.Close($false)
  }
} finally {
  if ($word -ne $null) {
    $word.Quit()
    [System.Runtime.InteropServices.Marshal]::ReleaseComObject($word) | Out-Null
  }
  [System.GC]::Collect()
  [System.GC]::WaitForPendingFinalizers()
}
`;

    const proc = spawnSync(
      'powershell',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
      { encoding: 'utf8', timeout: 60_000 },
    );

    if (proc.status !== 0) {
      const err = (proc.stderr || proc.stdout || '').trim() || `exit ${proc.status}`;
      return { buffer: null, error: `Word: ${err.slice(0, 400)}` };
    }
    if (!fs.existsSync(pdfPath)) {
      return { buffer: null, error: 'Word: PDF файл яратилмади' };
    }

    return { buffer: fs.readFileSync(pdfPath), error: null };
  } catch (e) {
    return { buffer: null, error: e?.message || 'Word conversion error' };
  } finally {
    try { fs.unlinkSync(docxPath); } catch {  }
    try { fs.unlinkSync(pdfPath); } catch {  }
  }
}

function formatNumber(value) {
  return new Intl.NumberFormat('ru-RU').format(Math.round(Number(value) || 0)).replace(/ /g, ' ');
}
function formatCurrency(value) {
  return `${formatNumber(value)} so'm`;
}
function formatCurrencyCyr(value) {
  return `${formatNumber(value)} сўм`;
}
function formatDate(value) {
  if (!value) return '';
  const d = new Date(value);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString('uz-UZ', { day: '2-digit', month: 'long', year: 'numeric' });
}
function formatDateShort(value) {
  if (!value) return '';
  const d = new Date(value);
  if (isNaN(d.getTime())) return '';
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
}

function formatAreaCyr(value) {
  const n = Number(value || 0);
  if (!n) return '';
  return n.toFixed(2).replace(/\.?0+$/, '').replace('.', ',');
}

function buildInitialsName(lastName, firstName, middleName) {
  const ln = (lastName || '').trim();
  if (!ln) return '';
  const init = (s) => (s ? `${s.trim().charAt(0).toUpperCase()}.` : '');
  const lower = ln.toLowerCase();
  const lastTitle = lower.charAt(0).toUpperCase() + lower.slice(1);
  return `${init(firstName)}${init(middleName)}${lastTitle}`.trim();
}

function buildContractFields({ sale, client, apartment, project, manager, mixedPayment }) {
  const fullName = [client?.lastName, client?.firstName, client?.middleName].filter(Boolean).join(' ').trim();
  const fullNameUpper = fullName.toUpperCase();
  const managerFullName = manager
    ? [manager.lastName, manager.firstName, manager.middleName].filter(Boolean).join(' ').trim()
    : '';
  const buyerSignatureName = buildInitialsName(client?.lastName, client?.firstName, client?.middleName);

  const totalPrice = Number(sale?.totalPrice || 0);
  const initialPayment = Number(sale?.initialPayment || 0);
  const remainingAmount = Math.max(0, totalPrice - initialPayment);
  const months = Number(sale?.installmentMonths || 0);
  const monthly = Number(sale?.installmentAmount || 0)
    || (months > 0 ? Math.round(remainingAmount / months) : 0);

  const cashPart = Number(mixedPayment?.cashAmount || 0);
  const mortgagePart = Number(mixedPayment?.mortgageAmount || 0);

  const contractDate = sale?.contractDate || sale?.saleDate || sale?.createdAt;
  const totalPriceWords = numberToUzCyrWords(totalPrice);
  const initialPaymentWords = numberToUzCyrWords(initialPayment);
  const remainingAmountWords = numberToUzCyrWords(remainingAmount);
  const monthlyWords = numberToUzCyrWords(monthly);

  const apartmentTotalAreaCyr = formatAreaCyr(apartment?.area);
  const apartmentLivingAreaCyr = formatAreaCyr(apartment?.areaLiving);
  const apartmentAddress = [project?.name, project?.address].filter(Boolean).join(', ');

  const buyerLocative = client?.address
    ? `${client.address}да яшовчи ${fullNameUpper}`
    : fullNameUpper;
  const buyerPassportLine = [
    client?.passportNumber || '',
    client?.passportIssued || '',
  ].filter(Boolean).join(', ');

  const map = {

    client_name:            fullName,
    client_name_upper:      fullNameUpper,
    client_full_name:       fullName,
    client_signature_name:  buyerSignatureName,
    client_first_name:      client?.firstName  || '',
    client_last_name:       client?.lastName   || '',
    client_middle_name:     client?.middleName || '',
    client_phone:           client?.phone      || '',
    client_phone2:          client?.phone2     || '',
    client_address:         client?.address    || '',
    client_locative:        buyerLocative,
    client_email:           client?.email      || '',
    client_passport:        client?.passportNumber || '',
    client_passport_series: client?.passportNumber || '',
    passport:               client?.passportNumber || '',
    client_passport_issued: client?.passportIssued  || '',
    client_passport_line:   buyerPassportLine,
    client_pinfl:           client?.pinfl       || '',
    client_birth_date:      formatDate(client?.birthDate),
    client_birth_date_cyr:  formatDateCyr(client?.birthDate),
    client_company:         client?.companyName || '',
    client_inn:             client?.inn         || '',

    phone: client?.phone || '',

    apartment_number:        apartment?.number     || '',
    apartment_floor:         apartment?.floor    != null ? String(apartment.floor)    : '',
    apartment_entrance:      apartment?.entrance != null ? String(apartment.entrance) : '',
    apartment_rooms:         apartment?.rooms    != null ? String(apartment.rooms)    : '',
    apartment_area:          apartment?.area     != null ? String(apartment.area)     : '',
    apartment_area_cyr:      apartmentTotalAreaCyr,
    apartment_area_total_cyr: apartmentTotalAreaCyr,
    apartment_area_living:   apartment?.areaLiving != null ? String(apartment.areaLiving) : '',
    apartment_area_living_cyr: apartmentLivingAreaCyr,
    apartment_address:       apartmentAddress,
    apartment_price_per_sqm: formatNumber(apartment?.pricePerSqm),
    apartment_view:          apartment?.view || '',
    apartment_type:          apartment?.type || '',

    project_name:    project?.name    || '',
    project_address: project?.address || '',

    contract_number:     sale?.contractNumber || '',
    contract_date:       formatDate(contractDate),
    contract_date_short: formatDateShort(contractDate),
    contract_date_cyr:   formatDateCyr(contractDate),
    contract_year:       contractDate ? String(new Date(contractDate).getFullYear()) : '',
    contract_place:      'Наманган шаҳри',
    sale_date:           formatDate(sale?.saleDate || sale?.createdAt),
    sale_date_cyr:       formatDateCyr(sale?.saleDate || sale?.createdAt),
    deal_type:           sale?.dealType === 'reservation' ? 'Bron'  : 'Sotib olish',
    deal_type_cyr:       sale?.dealType === 'reservation' ? 'Брон'  : 'Сотиб олиш',

    payment_type:        PAYMENT_TYPE_LABELS_UZ[sale?.paymentType] || sale?.paymentType || '',
    payment_type_uz:     PAYMENT_TYPE_LABELS_UZ[sale?.paymentType] || '',
    payment_type_cyr:    PAYMENT_TYPE_LABELS_UZ_CYR[sale?.paymentType] || '',
    payment_type_ru:     PAYMENT_TYPE_LABELS_RU[sale?.paymentType] || '',

    price:                  formatCurrency(totalPrice),
    price_cyr:              formatCurrencyCyr(totalPrice),
    price_number:           formatNumber(totalPrice),
    price_words:            totalPriceWords,
    price_words_full:       `${totalPriceWords} сўм`,
    price_combined:         `${formatNumber(totalPrice)} (${totalPriceWords}) сўм`,
    price_raw:              String(totalPrice),

    initial_payment:        formatCurrency(initialPayment),
    initial_payment_cyr:    formatCurrencyCyr(initialPayment),
    initial_payment_number: formatNumber(initialPayment),
    initial_payment_words:  initialPaymentWords,

    remaining_amount:        formatCurrency(remainingAmount),
    remaining_amount_cyr:    formatCurrencyCyr(remainingAmount),
    remaining_amount_number: formatNumber(remainingAmount),
    remaining_amount_words:  remainingAmountWords,

    installment_months:  String(months || 0),
    installment_period:  months ? `${months} oy`  : '',
    installment_period_cyr: months ? `${months} ой` : '',

    monthly_payment:        formatCurrency(monthly),
    monthly_payment_cyr:    formatCurrencyCyr(monthly),
    monthly_payment_number: formatNumber(monthly),
    monthly_payment_words:  monthlyWords,

    interest_rate:        sale?.interestRate != null ? String(sale.interestRate) : '0',

    mixed_cash:            formatCurrency(cashPart),
    mixed_cash_cyr:        formatCurrencyCyr(cashPart),
    mixed_cash_number:     formatNumber(cashPart),
    mixed_cash_words:      numberToUzCyrWords(cashPart),
    mixed_mortgage:        formatCurrency(mortgagePart),
    mixed_mortgage_cyr:    formatCurrencyCyr(mortgagePart),
    mixed_mortgage_number: formatNumber(mortgagePart),
    mixed_mortgage_words:  numberToUzCyrWords(mortgagePart),
    mixed_remainder:       formatCurrency(Math.max(0, totalPrice - cashPart - mortgagePart)),
    mixed_remainder_cyr:   formatCurrencyCyr(Math.max(0, totalPrice - cashPart - mortgagePart)),

    manager:           managerFullName,
    manager_name:      managerFullName,
    manager_phone:     manager?.phone || '',
    manager_email:     manager?.email || '',

    generated_at:       formatDate(new Date()),
    generated_at_cyr:   formatDateCyr(new Date()),
    generated_at_short: formatDateShort(new Date()),
    today_cyr:          formatDateCyr(new Date()),
  };

  for (const k of Object.keys(map)) {
    if (map[k] == null) map[k] = '';
    else map[k] = String(map[k]);
  }

  return map;
}

function extractPlaceholders(docxBuffer) {
  try {
    const zip = new PizZip(docxBuffer);
    const doc = new Docxtemplater(zip, { paragraphLoop: true, linebreaks: true });
    const tags = doc.getFullText().match(/\{\{?([a-zA-Z0-9_]+)\}?\}/g) || [];
    return [...new Set(tags.map(t => t.replace(/[{}]/g, '')))];
  } catch {
    return [];
  }
}

function renderDocx(templateBuffer, fields) {
  const zip = new PizZip(templateBuffer);

  const doc = new Docxtemplater(zip, {
    paragraphLoop: true,
    linebreaks: true,
    delimiters: { start: '{{', end: '}}' },
    nullGetter: () => '',
  });

  try {
    doc.render(fields);
    return doc.getZip().generate({ type: 'nodebuffer', compression: 'DEFLATE' });
  } catch (errDouble) {

    const zip2 = new PizZip(templateBuffer);
    const doc2 = new Docxtemplater(zip2, {
      paragraphLoop: true,
      linebreaks: true,
      delimiters: { start: '{', end: '}' },
      nullGetter: () => '',
    });
    doc2.render(fields);
    return doc2.getZip().generate({ type: 'nodebuffer', compression: 'DEFLATE' });
  }
}

async function convertToPdf(docxBuffer) {

  if (checkLibreOffice()) {
    try {
      const buffer = await libreConvert(docxBuffer, '.pdf', undefined);
      return { buffer, error: null };
    } catch (e) {

      console.warn('[contractGenerator] LibreOffice convert failed:', e?.message);
    }
  }

  if (checkWord()) {
    const result = await convertToPdfViaWord(docxBuffer);
    if (result.buffer) return result;
    if (!checkLibreOffice()) return result;
  }

  if (!checkLibreOffice() && !checkWord()) {
    return {
      buffer: null,
      error: 'LibreOffice ёки Microsoft Word топилмади — PDF яратиб бўлмайди.',
    };
  }
  return { buffer: null, error: 'PDF конвертация хатоси' };
}

async function downloadBuffer(url) {
  const response = await axios.get(url, { responseType: 'arraybuffer', timeout: 30000 });
  return Buffer.from(response.data);
}

async function docxToHtml(buffer) {
  const result = await mammoth.convertToHtml(
    { buffer },
    {
      includeDefaultStyleMap: true,
      styleMap: [
        "p[style-name='Title'] => h1.doc-title",
        "p[style-name='Heading 1'] => h2",
        "p[style-name='Heading 2'] => h3",
      ],
    },
  );

  let html = result.value || '';
  try {
    const sectionMap = buildSectionColumnMap(buffer);
    if (sectionMap.some(c => c > 1)) {
      html = wrapColumnRanges(html, sectionMap);
    }
  } catch (e) {

    console.warn('[contractGenerator] column detection failed:', e?.message);
  }

  return { html, messages: result.messages || [] };
}

function buildSectionColumnMap(buffer) {
  const zip = new PizZip(buffer);
  const xmlFile = zip.file('word/document.xml');
  if (!xmlFile) return [];
  const xml = xmlFile.asText();

  const bodyMatch = xml.match(/<w:body\b[\s\S]*?<\/w:body>/);
  if (!bodyMatch) return [];
  const body = bodyMatch[0];

  const blockRegex = /<w:(p|tbl)\b(?:\s[^>]*)?(?:\/>|>[\s\S]*?<\/w:\1>)/g;
  const blocks = [];
  let m;
  while ((m = blockRegex.exec(body)) !== null) {
    blocks.push({ pos: m.index, length: m[0].length });
  }

  const sectPrRegex = /<w:sectPr\b[\s\S]*?<\/w:sectPr>/g;
  const sectPrs = [];
  while ((m = sectPrRegex.exec(body)) !== null) {
    sectPrs.push({ pos: m.index, cols: parseColumnsFromSectPr(m[0]) });
  }

  if (sectPrs.length === 0) {
    return blocks.map(() => 1);
  }

  return blocks.map((block) => {

    const owner = sectPrs.find((sp) => sp.pos >= block.pos);
    return owner ? owner.cols : sectPrs[sectPrs.length - 1].cols;
  });
}

function parseColumnsFromSectPr(sectPrStr) {

  const colsMatch = sectPrStr.match(/<w:cols\b([^>]*?)\/?>/);
  if (!colsMatch) return 1;
  const numMatch = colsMatch[1].match(/w:num\s*=\s*"(\d+)"/);
  return numMatch ? Math.max(1, parseInt(numMatch[1], 10)) : 1;
}

function wrapColumnRanges(html, sectionMap) {
  if (!sectionMap.length) return html;

  const blockRegex = /<(p|h[1-6]|table|ul|ol|blockquote|pre|div)\b([^>]*)>([\s\S]*?)<\/\1>/g;
  const blocks = [];
  let m;
  while ((m = blockRegex.exec(html)) !== null) {
    blocks.push({ start: m.index, end: m.index + m[0].length });
  }
  if (!blocks.length) return html;

  const groups = [];
  let curStart = 0;
  let curCols = sectionMap[0] || 1;
  for (let i = 1; i < blocks.length; i++) {
    const cols = sectionMap[i] || 1;
    if (cols !== curCols) {
      groups.push({ startIdx: curStart, endIdx: i - 1, cols: curCols });
      curStart = i;
      curCols = cols;
    }
  }
  groups.push({ startIdx: curStart, endIdx: blocks.length - 1, cols: curCols });

  let out = '';
  let cursor = 0;
  for (const g of groups) {
    const groupStart = blocks[g.startIdx].start;
    const groupEnd = blocks[g.endIdx].end;

    if (cursor < groupStart) {
      out += html.slice(cursor, groupStart);
    }

    const groupContent = html.slice(groupStart, groupEnd);
    if (g.cols > 1) {
      out += `<div class="docx-cols docx-cols-${g.cols}">${groupContent}</div>`;
    } else {
      out += groupContent;
    }

    cursor = groupEnd;
  }
  if (cursor < html.length) {
    out += html.slice(cursor);
  }

  return out;
}

function applyMappingsToDocx(buffer, mappings) {
  if (!Array.isArray(mappings) || !mappings.length) return buffer;

  const zip = new PizZip(buffer);
  const targetFiles = [
    'word/document.xml',
    ...Object.keys(zip.files).filter(n => /^word\/(header|footer)\d*\.xml$/.test(n)),
  ];

  for (const fileName of targetFiles) {
    const file = zip.file(fileName);
    if (!file) continue;
    let xml = file.asText();
    xml = applyMappingsToXml(xml, mappings);
    zip.file(fileName, xml);
  }

  return zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' });
}

function applyMappingsToXml(xml, mappings) {
  const cleaned = (mappings || []).filter(
    m => m && typeof m.search === 'string' && m.search.length > 0 && typeof m.placeholder === 'string',
  );

  const searchCounts = new Map();
  for (const m of cleaned) {
    searchCounts.set(m.search, (searchCounts.get(m.search) || 0) + 1);
  }

  let current = xml;
  for (const { search, placeholder } of cleaned) {
    const token = `{{${placeholder}}}`;
    const isUnique = searchCounts.get(search) === 1;

    if (isUnique) {

      let safety = 500;
      while (safety-- > 0) {
        const next = replaceFirstAcrossRuns(current, search, token);
        if (next == null) break;
        current = next;
      }
    } else {

      const next = replaceFirstAcrossRuns(current, search, token);
      if (next != null) current = next;
    }
  }
  return current;
}

function replaceFirstAcrossRuns(xml, search, replacement) {
  const tRegex = /<w:t(\s[^>]*)?>([\s\S]*?)<\/w:t>/g;
  const nodes = [];
  let flat = '';
  let m;
  while ((m = tRegex.exec(xml)) !== null) {
    const body = m[2];

    const decoded = decodeXml(body);
    nodes.push({
      matchStart: m.index,
      matchEnd: m.index + m[0].length,
      flatStart: flat.length,
      flatEnd: flat.length + decoded.length,
      attrs: m[1] || '',
      body,
      decoded,
    });
    flat += decoded;
  }

  if (!flat) return null;

  let idx = flat.indexOf(search);
  let matchLen = search.length;
  if (idx === -1) {

    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    const wsClass = '[\\s\\u00A0\\u2007\\u202F\\u200B]+';
    const pattern = escaped.replace(/\s+/g, wsClass);
    const re = new RegExp(pattern);
    const flexMatch = flat.match(re);
    if (!flexMatch) return null;
    idx = flexMatch.index;
    matchLen = flexMatch[0].length;
  }

  const endIdx = idx + matchLen;

  const firstNode = nodes.find(n => n.flatStart <= idx && idx < n.flatEnd);
  const lastNode = [...nodes].reverse().find(n => n.flatStart < endIdx && endIdx <= n.flatEnd);
  if (!firstNode || !lastNode) return null;

  const prefix = xml.slice(0, firstNode.matchStart);
  const suffix = xml.slice(lastNode.matchEnd);

  const firstPrefixText = firstNode.decoded.slice(0, idx - firstNode.flatStart);
  const lastSuffixText = lastNode.decoded.slice(endIdx - lastNode.flatStart);

  const firstAttrs = ensurePreserveSpace(firstNode.attrs);
  const newFirst = `<w:t${firstAttrs}>${encodeXml(firstPrefixText + replacement)}</w:t>`;

  const firstIdx = nodes.indexOf(firstNode);
  const lastIdx = nodes.indexOf(lastNode);

  let middle = newFirst;

  if (lastIdx > firstIdx) {
    const between = xml.slice(firstNode.matchEnd, lastNode.matchStart);

    const cleaned = between.replace(/<w:t(\s[^>]*)?>[\s\S]*?<\/w:t>/g,
      (_full, attrs) => `<w:t${attrs || ''}></w:t>`);
    middle += cleaned;

    const lastAttrs = ensurePreserveSpace(lastNode.attrs);
    middle += `<w:t${lastAttrs}>${encodeXml(lastSuffixText)}</w:t>`;
  } else {

    middle = `<w:t${firstAttrs}>${encodeXml(firstPrefixText + replacement + lastSuffixText)}</w:t>`;
  }

  return prefix + middle + suffix;
}

function decodeXml(s) {
  return String(s)
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")

    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(parseInt(n, 10)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, '&');
}

function encodeXml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function ensurePreserveSpace(attrs) {
  if (/xml:space\s*=\s*"preserve"/i.test(attrs || '')) return attrs || '';
  return `${attrs || ''} xml:space="preserve"`;
}

module.exports = {
  buildContractFields,
  extractPlaceholders,
  renderDocx,
  convertToPdf,
  downloadBuffer,
  checkLibreOffice,
  checkWord,
  docxToHtml,
  applyMappingsToDocx,
};
