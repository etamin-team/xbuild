const UZ_CYR_MONTHS = [
  'Январ', 'Феврал', 'Март', 'Апрел', 'Май', 'Июн',
  'Июл', 'Август', 'Сентябр', 'Октябр', 'Ноябр', 'Декабр',
];

const UZ_CYR_UNITS = ['', 'бир', 'икки', 'уч', 'тўрт', 'беш', 'олти', 'етти', 'саккиз', 'тўққиз'];
const UZ_CYR_TENS = ['', 'ўн', 'йигирма', 'ўттиз', 'қирқ', 'эллик', 'олтмиш', 'етмиш', 'саксон', 'тўқсон'];

function chunkToUzCyr(n) {
  const parts = [];
  if (n >= 100) {
    const h = Math.floor(n / 100);
    parts.push(`${UZ_CYR_UNITS[h]} юз`);
    n %= 100;
  }
  if (n >= 10) {
    parts.push(UZ_CYR_TENS[Math.floor(n / 10)]);
    n %= 10;
  }
  if (n > 0) parts.push(UZ_CYR_UNITS[n]);
  return parts.join(' ').trim();
}

function numberToUzCyrWords(num) {
  const value = Math.abs(Math.floor(Number(num) || 0));
  if (!value) return 'ноль';
  const segments = [];
  const billions = Math.floor(value / 1_000_000_000);
  const millions = Math.floor((value % 1_000_000_000) / 1_000_000);
  const thousands = Math.floor((value % 1_000_000) / 1_000);
  const remainder = value % 1_000;
  if (billions) segments.push(`${chunkToUzCyr(billions)} миллиард`);
  if (millions) segments.push(`${chunkToUzCyr(millions)} миллион`);
  if (thousands) segments.push(`${chunkToUzCyr(thousands)} минг`);
  if (remainder) segments.push(chunkToUzCyr(remainder));
  const words = segments.join(' ').replace(/\s+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const formatNumber = (value) =>
  new Intl.NumberFormat('ru-RU').format(Math.round(Number(value) || 0)).replace(/ /g, ' ');

const formatAreaCyr = (value) => {
  const n = Number(value || 0);
  if (!n) return '';
  return n.toFixed(2).replace(/\.?0+$/, '').replace('.', ',');
};

const formatDateCyr = (value) => {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()} йил ${d.getDate()} ${UZ_CYR_MONTHS[d.getMonth()]}`;
};

const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

const DEFAULT_SELLER = {
  fullName: 'NAMANGAN ISTIQLOL BOG`I MChJ',
  fullNameCyr: '«NAMANGAN ISTIQLOL BOG`I» МЧЖ',
  role: 'Сотувчи',
  representative: 'Олимов Азизбек Олимжон ўғли',
  representativeShort: 'А.О. Олимов',
  basis: 'Уставига асосан',
  address: 'Наманган шаҳри, А. Навоий кўчаси 63-уй',
  phone: '+99893 947 77 77',
  accountNumber: '2020 8000 9007 6259 9016',
  bankName: '«Ипотека банк АТИБ» Наманган вилоят филиали',
  mfo: '00223',
  inn: '304 831 940',
  oked: '',
  contractPlace: 'Наманган шаҳри',
};

function buildContractHtml({ sale, apartment, client, project, manager, contract }) {
  const seller = { ...DEFAULT_SELLER, ...(contract?.seller || {}) };
  const buyer = {
    fullName: [client?.lastName, client?.firstName, client?.middleName].filter(Boolean).join(' '),
    address: client?.address || '',
    phone: client?.phone || '',
    passportNumber: client?.passportNumber || '',
    passportIssued: client?.passportIssued || '',
    pinfl: client?.pinfl || '',
    ...(contract?.buyer || {}),
  };

  buyer.fullName = (buyer.fullName || '').toUpperCase();

  const contractDate = sale.contractDate || sale.saleDate || new Date();
  const projectName = project?.name || '';
  const apartmentAddress = contract?.apartmentAddress
    || [projectName, project?.address].filter(Boolean).join(', ')
    || '';

  const totalPrice = Number(sale.totalPrice || 0);
  const priceWords = numberToUzCyrWords(totalPrice);
  const priceDigits = formatNumber(totalPrice);
  const totalArea = formatAreaCyr(apartment?.area);
  const livingArea = formatAreaCyr(apartment?.areaLiving || contract?.apartmentAreaLiving);

  const buyerPassportLine = [
    buyer.passportNumber ? buyer.passportNumber : '',
    buyer.passportIssued ? buyer.passportIssued : '',
  ].filter(Boolean).join(', ');

  const snapshot = {
    dealType: sale.dealType || 'purchase',
    contractTitle: 'КЎП ҚАВАТЛИ УЙДА ЖОЙЛАШГАН ХОНАДОН ОЛДИ-СОТДИ ШАРТНОМАСИ',
    contractPlace: contract?.contractPlace || seller.contractPlace || 'Наманган шаҳри',
    apartmentAddress,
    apartmentCadastre: contract?.apartmentCadastre || '',
    apartmentTotalArea: totalArea,
    apartmentLivingArea: livingArea,
    apartmentRoomsText: apartment?.rooms ? String(apartment.rooms) : '',
    apartmentFloorText: apartment?.floor != null ? String(apartment.floor) : '',
    saleDate: contractDate,
    salesManager: {
      id: manager?._id || sale?.salesManagerId || null,
      fullName: manager ? `${manager.firstName || ''} ${manager.lastName || ''}`.trim() : '',
    },
    seller,
    buyer,
  };

  const html = `<!DOCTYPE html>
<html lang="uz">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(snapshot.contractTitle)} №${escapeHtml(sale.contractNumber)}</title>
  <style>
    @page { size: A4; margin: 18mm 16mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: #e9edf3;
      font-family: "Times New Roman", "Liberation Serif", serif;
      color: #1a1a1a;
      font-size: 12pt;
      line-height: 1.5;
    }
    .shell { padding: 24px 16px; }
    .paper-wrap {
      max-width: 1380px;
      margin: 0 auto;
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 22px;
    }
    .paper {
      background: #fff;
      min-height: 297mm;
      padding: 18mm 16mm;
      box-shadow: 0 18px 40px rgba(15, 23, 42, 0.14);
      border-radius: 4px;
    }
    h1, h2, h3, h4, p { margin: 0; }
    .head-title {
      text-align: center;
      font-weight: 700;
      font-size: 13pt;
      letter-spacing: 0.2px;
      line-height: 1.35;
    }
    .head-sub {
      text-align: center;
      font-weight: 700;
      font-size: 13pt;
      margin-top: 4pt;
    }
    .meta-row {
      display: flex;
      justify-content: space-between;
      margin-top: 18pt;
      font-size: 12pt;
    }
    .preamble {
      margin-top: 10pt;
      text-indent: 24pt;
      text-align: justify;
      font-size: 12pt;
    }
    .section-title {
      text-align: center;
      font-weight: 700;
      font-size: 12pt;
      margin: 16pt 0 10pt;
    }
    .clause {
      margin-bottom: 6pt;
      text-align: justify;
      padding-left: 24pt;
      text-indent: -24pt;
    }
    .clause-block {
      margin-bottom: 6pt;
      padding-left: 24pt;
    }
    .clause-block p { margin: 0; }
    .parties {
      margin-top: 10pt;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 18pt;
      font-size: 11pt;
    }
    .party-title {
      text-align: center;
      font-weight: 700;
      margin-bottom: 8pt;
    }
    .party-line { line-height: 1.55; }
    .party-line strong { font-weight: 700; }
    .nowrap { white-space: nowrap; }
    .kv { display: inline; }
    .kv b { font-weight: 700; }
    .signature { display: inline-block; min-width: 140px; border-bottom: 1px solid #1a1a1a; }
    .underline { border-bottom: 1px solid #1a1a1a; padding: 0 4px; }
    @media print {
      body { background: #fff; }
      .shell { padding: 0; }
      .paper-wrap { display: block; gap: 0; max-width: none; }
      .paper {
        box-shadow: none;
        border-radius: 0;
        padding: 0;
        min-height: auto;
        page-break-after: always;
      }
      .paper:last-child { page-break-after: auto; }
    }
    @media (max-width: 1100px) {
      .paper-wrap { grid-template-columns: 1fr; }
      .paper { min-height: auto; padding: 28px 24px; }
    }
  </style>
</head>
<body>
  <div class="shell">
    <div class="paper-wrap">

      <!-- ── PAGE 1 ─────────────────────────────────────────────────── -->
      <section class="paper">
        <h1 class="head-title">КЎП ҚАВАТЛИ УЙДА ЖОЙЛАШГАН ХОНАДОН</h1>
        <h2 class="head-sub">ОЛДИ-СОТДИ ШАРТНОМАСИ №${escapeHtml(sale.contractNumber || '')}</h2>

        <div class="meta-row">
          <span>${escapeHtml(formatDateCyr(contractDate))}</span>
          <span>${escapeHtml(snapshot.contractPlace)}</span>
        </div>

        <p class="preamble">
          <strong>«Сотувчи»</strong> - ${escapeHtml(seller.fullNameCyr || seller.fullName)}
          номидан ${escapeHtml(seller.basis)} ҳаракат қилувчи жамият директори
          ${escapeHtml(seller.representative)} бир томондан ҳамда
          <strong>«Сотиб олувчи»</strong> ${escapeHtml(buyer.address || '_____________')}да
          яшовчи <strong>${escapeHtml(buyer.fullName || '_____________')}</strong>
          ${buyerPassportLine ? `(${escapeHtml(buyerPassportLine)})` : ''}
          иккинчи томондан қуйидагилар тўғрисида ушбу шартномани туздик:
        </p>

        <h3 class="section-title">1. ШАРТНОМА ПРЕДМЕТИ:</h3>

        <p class="clause">
          1.1.&nbsp;&nbsp;Сотувчи ${escapeHtml(snapshot.contractPlace)},
          ${escapeHtml(apartmentAddress || '_____________')} ҳудудида қуриб битказилган,
          ўзига мулк ҳуқуқи асосида тегишли бўлган турар-жой
          (${escapeHtml(apartment?.number || '__')}-хонадонни) подключ ҳолатда сотади,
          Сотиб олувчи эса ушбу турар-жойни хусусий мулк ҳуқуқи асосида сотиб олади.
        </p>

        <div class="clause-block">
          <p>1.2.&nbsp;&nbsp;Турар-жой маълумотлари:</p>
          <p style="padding-left:18pt;">Жойлашган манзил: ${escapeHtml(apartmentAddress || '_____________')}, ${escapeHtml(apartment?.number || '__')}-хона.</p>
          <p style="padding-left:18pt;">Кўп қаватли уйдаги ўрни ${escapeHtml(snapshot.apartmentFloorText || '__')}-қават, хоналар сони ${escapeHtml(snapshot.apartmentRoomsText || '__')},</p>
          <p style="padding-left:18pt;">Умумий фойдаланиш майдони ${escapeHtml(totalArea || '__')} м<sup>2</sup>${livingArea ? `, яшаш майдони ${escapeHtml(livingArea)} м<sup>2</sup>` : ''}.</p>
        </div>

        <p class="clause">
          1.3.&nbsp;&nbsp;Шартнома тузиш жараёнида турар-жой Сотиб олувчи томонидан кўриб чиқилди.
          Келишув шартларига кўра турар-жойнинг қурилиш ҳолати ва келишув шартлари юзасидан
          Сотиб олувчида эътирозлар юзага келмади.
        </p>

        <p class="clause">
          1.4.&nbsp;&nbsp;Шартнома тузилиш санасида Сотувчи турар-жойни ҳеч кимга берилмаганлигини,
          гаровга қўйилмаганлигини, низоли ҳолатда эмаслигини, ижарага ёки ишончли бошқарувга
          берилмаганлигини, юридик шахслар устав капиталига ҳисса сифатида берилмаганлигини,
          учинчи шахсларнинг мулкий ҳуқуқларига алоқадор эмаслигини кафолатлайди.
        </p>

        <p class="clause">
          1.5.&nbsp;&nbsp;Сотувчи шартнома тузиш санасида ушбу турар-жой билан боғлиқ бўлган
          солиқлар ва коммунал тўловлардан қарздорлик мавжуд эмаслигини кафолатлайди.
        </p>

        <h3 class="section-title">2. ШАРТНОМА СУММАСИ ВА ҲИСОБ-КИТОБ ТАРТИБИ</h3>

        <p class="clause">
          2.1.&nbsp;&nbsp;Томонлар келишувига кўра турар-жойнинг олди-сотди баҳоси
          қўшилган қиймат солиғини ўз ичига олган ҳолда
          <strong>${escapeHtml(priceDigits)}</strong> (${escapeHtml(priceWords)}) сўмга келишилди.
          Шартноманинг умумий баҳоси ўзгаришига, оширилиши ёки камайтирилишига йўл қўйилмайди.
        </p>

        <p class="clause">
          2.2.&nbsp;&nbsp;Сотувчининг банк ҳисоб рақамига 2.1-бандда кўрсатилган сумма
          тўлиқ келиб тушган санада Сотиб олувчи ўз мажбуриятларини бажарган деб тан олинади.
        </p>

        <h3 class="section-title">3. МУЛККА БЎЛГАН ҲУҚУҚНИ ЎТКАЗИШ</h3>

        <p class="clause">
          3.1.&nbsp;&nbsp;Ушбу шартнома асосида Сотиб олувчи олаётган турар-жойга мулк ҳуқуқи
          олди-сотди нотариал тартибда расмийлаштирилган санадан Сотиб олувчига ўтади.
        </p>

        <p class="clause">
          3.2.&nbsp;&nbsp;Сотувчи мулкка бўлган ҳуқуқни Сотиб олувчига ўтказиш учун тўлов тўлиқ амалга
          оширилган санадан бошлаб 5 кун ичида зарур бўлган барча ҳужжатларни тақдим қилади ва
          ўзига боғлиқ бўлган ҳаракатларни амалга оширади.
        </p>

        <p class="clause">
          3.3.&nbsp;&nbsp;Шартнома предмети ҳисобланган турар-жойга мулк ҳуқуқи ўзига ўтган санадан
          бошлаб Сотиб олувчи Ўзбекистон Республикаси турар-жойлардан фойдаланиш қонунчилигига мос
          равишда унга эгалик қилиш ва тасарруф этишга ҳақли бўлади. Шунингдек, Сотиб олувчи
          турар-жойни ҳамда ер участкасини сақлаб туриш харажатларини, солиқлар ва бошқа мажбурий
          тўловларни тўлашни ўз зиммасига олади.
        </p>

        <p class="clause">
          3.4.&nbsp;&nbsp;Мулкка бўлган ҳуқуқни давлат рўйхатидан ўтказиш харажатлари
          Сотиб олувчи ҳисобидан амалга оширилади.
        </p>
      </section>

      <!-- ── PAGE 2 ─────────────────────────────────────────────────── -->
      <section class="paper">
        <h3 class="section-title">4. ТУРАР-ЖОЙНИ ТОПШИРИШ-ҚАБУЛ ҚИЛИШ</h3>

        <p class="clause">
          4.1.&nbsp;&nbsp;Сотувчи томонидан шартнома 1-бўлимида кўрсатилган турар-жойни Сотиб олувчига
          топшириш далолатномасига асосан амалга оширилади. Томонлар топшириш-қабул қилиш
          далолатномасига имзо чекканидан сўнг, ушбу шартнома юзасидан иккала томон ҳам ўз
          мажбуриятларини тўлиқ бажарган деб тан олинади.
        </p>

        <p class="clause">
          4.2.&nbsp;&nbsp;Топшириш-қабул қилиш пайтида Сотувчи Сотиб олувчига ушбу турар-жой ва ундан
          фойдаланиш билан боғлиқ бўлган тегишли бўлган барча техник ҳужжатларни топширади.
        </p>

        <p class="clause">
          4.3.&nbsp;&nbsp;Хонадон топширилгандан сўнг ташқи фасад (балкон қисмини) ўзгартиришга
          йўл қўйилмайди.
        </p>

        <h3 class="section-title">5. ФОРС-МАЖОР</h3>

        <p class="clause">
          5.1.&nbsp;&nbsp;Томонларнинг ҳеч бири ушбу шартнома шартларининг енгиб бўлмас кучлар
          (урушлар, табиий офат, қонунчиликнинг ўзгариши) таъсирида бажарилмаслиги юзасидан
          жавобгарликни ўз зиммасига олмайди.
        </p>

        <h3 class="section-title">6. ЯКУНЛОВЧИ ҚОИДАЛАР</h3>

        <p class="clause">
          6.1.&nbsp;&nbsp;Ушбу шартнома юзасидан келиб чиқадиган ҳар қандай низолар ўзаро ҳал
          қилинади. Ўзаро келишувга эришилмаган тақдирда, томонлардан бири ёки ҳар иккиси
          ҳуқуқни муҳофаза қилиш органларига мурожаат қилишга ҳақли.
        </p>

        <p class="clause">
          6.2.&nbsp;&nbsp;Шартнома тенг юридик кучга эга бўлган икки нусхада тузилди.
          Бир нусха Сотувчида, иккинчи нусхаси Сотиб олувчида сақланади.
        </p>

        <h3 class="section-title">7. ТОМОНЛАРНИНГ РЕКВИЗИТЛАРИ</h3>

        <div class="parties">
          <div>
            <div class="party-title">«СОТУВЧИ»</div>
            <div class="party-line"><strong>${escapeHtml(seller.fullNameCyr || seller.fullName)}</strong></div>
            <div class="party-line">${escapeHtml(seller.address || '')}</div>
            <div class="party-line"><b>Х/Р:</b> ${escapeHtml(seller.accountNumber || '')}; <b>МФО:</b> ${escapeHtml(seller.mfo || '')};</div>
            <div class="party-line">${escapeHtml(seller.bankName || '')}</div>
            <div class="party-line"><b>СТИР:</b> ${escapeHtml(seller.inn || '')}</div>
            <div class="party-line"><b>ОКЭД:</b> ${escapeHtml(seller.oked || '________')}</div>
            <div class="party-line"><b>Телефон:</b> ${escapeHtml(seller.phone || '')}</div>
            <div class="party-line" style="margin-top:14pt;">
              <b>Директор:</b> <span class="signature">&nbsp;</span> ${escapeHtml(seller.representativeShort || '')}
            </div>
          </div>

          <div>
            <div class="party-title">«СОТИБ ОЛУВЧИ»</div>
            <div class="party-line"><strong>${escapeHtml(buyer.fullName || '')}</strong></div>
            <div class="party-line"><b>Манзили:</b> ${escapeHtml(buyer.address || '')}</div>
            <div class="party-line"><b>Паспорт серия:</b> ${escapeHtml(buyer.passportNumber || '')}</div>
            <div class="party-line"><b>Берилган жойи:</b> ${escapeHtml(buyer.passportIssued || '')}</div>
            ${buyer.pinfl ? `<div class="party-line"><b>ЖШШИР (ПИНФЛ):</b> ${escapeHtml(buyer.pinfl)}</div>` : ''}
            <div class="party-line"><b>Телефон:</b> ${escapeHtml(buyer.phone || '__________________')}</div>
            <div class="party-line" style="margin-top:14pt;">
              ${escapeHtml(buyerSignatureName(buyer.fullName))} <span class="signature">&nbsp;</span>
            </div>
          </div>
        </div>
      </section>

    </div>
  </div>
</body>
</html>`;

  snapshot.html = html;
  return { html, snapshot };
}

function buyerSignatureName(fullName) {
  if (!fullName) return '';
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return fullName;
  const lastName = capitalise(parts[0]);
  const initials = parts.slice(1, 3).map((p) => `${p.charAt(0).toUpperCase()}.`).join('');
  return `${initials}${lastName}`;
}

function capitalise(word) {
  if (!word) return '';
  const lower = word.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

module.exports = {
  DEFAULT_SELLER,
  buildContractHtml,
  numberToUzCyrWords,
  formatDateCyr,
};
