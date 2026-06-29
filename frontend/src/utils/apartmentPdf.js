import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';

const fmt = (n) =>
  n != null ? new Intl.NumberFormat('ru-RU').format(Math.round(n)) : '—';

const fmtDate = (d) => {
  if (!d) return '—';
  const dt = new Date(d);
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();
  return `${dd}.${mm}.${yyyy}`;
};

const viewLabel = (v) => {
  if (v === 'street') return 'Кўчага қарайди';
  if (v === 'courtyard') return 'Ҳовлига қарайди';
  if (v === 'both') return 'Ҳар икки томонга қарайди';
  return '—';
};

const roomLabel = (r) => {
  const n = Number(r) || 1;
  return `${n}-ХОНАЛИ`;
};

const getFloorPlanImages = (apt) => {
  const gallery = Array.isArray(apt?.floor_plan_images)
    ? apt.floor_plan_images.filter(Boolean)
    : [];
  if (gallery.length) return gallery.slice(0, 3);
  return apt?.floor_plan_image ? [apt.floor_plan_image] : [];
};

function loadImageSize(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => resolve({ w: 0, h: 0 });
    img.src = src;
  });
}

async function adaptiveImgStyle(src, maxW = 694, maxH = 400) {
  if (!src) return null;
  const { w, h } = await loadImageSize(src);
  if (!w || !h) {
    return `width:100%;max-height:${maxH}px;object-fit:contain;display:block`;
  }
  const ratio = h / w;
  const displayW = Math.min(w, maxW);
  const displayH = Math.min(displayW * ratio, maxH);
  const finalW = displayH === maxH ? maxH / ratio : displayW;
  return `width:${Math.round(finalW)}px;height:${Math.round(displayH)}px;object-fit:contain;display:block;margin:0 auto`;
}

async function renderPage(html, width = 794) {
  const container = document.createElement('div');
  container.style.cssText = `
    position: fixed;
    left: -9999px;
    top: 0;
    width: ${width}px;
    background: #fff;
    font-family: 'Segoe UI', Arial, sans-serif;
    color: #000;
    box-sizing: border-box;
  `;
  container.innerHTML = html;
  document.body.appendChild(container);

  await Promise.all(
    Array.from(container.querySelectorAll('img')).map(
      (img) =>
        new Promise((res) => {
          if (img.complete) res();
          else { img.onload = res; img.onerror = res; }
        })
    )
  );

  const actualHeight = container.scrollHeight;

  try {
    const canvas = await html2canvas(container, {
      scale: 2,
      useCORS: true,
      allowTaint: true,
      backgroundColor: '#ffffff',
      width,
      height: actualHeight,
      windowWidth: width,
      windowHeight: actualHeight,
      logging: false,
    });
    return canvas;
  } finally {
    document.body.removeChild(container);
  }
}


async function page1Html({ apt, project, tenant, sale }) {
  const managerName =
    sale?.salesManagerId
      ? `${sale.salesManagerId.firstName || ''} ${sale.salesManagerId.lastName || ''}`.trim()
      : tenant?.name || '—';
  const managerPhone = tenant?.phone || '—';
  const keyDate = fmtDate(project?.endDate);
  const printDate = fmtDate(new Date());
  const blockName = project?.blockName || apt.entrance || 'A';
  const logoUrl = tenant?.logo || '';
  const projectImages = (project?.images || []).filter(Boolean);
  const singlePhoto = projectImages.length === 1;
  const mainImage = projectImages[0] || '';
  const extraImages = projectImages.slice(1, 4);

  const infoRows = [
    ['Квартира рақами:', apt.number || '—', 'Калит топшириш санаси:', keyDate],
    ['Блок:', blockName, 'Чоп этилган сана:', printDate],
    ['Уй:', apt.entrance || 1, 'Менежерингиз:', managerName],
    ['Қават:', apt.floor || '—', 'Менежер телефони:', managerPhone],
    ['Майдон (м²):', apt.area ? `${apt.area}` : '—', '', ''],
    ['Хоналар сони:', apt.rooms || 1, '', ''],
  ];

  const rowsHtml = infoRows
    .map(
      ([l1, v1, l2, v2]) => `
    <tr>
      <td style="padding:4px 8px;color:#555;font-size:13px;white-space:nowrap">${l1}</td>
      <td style="padding:4px 8px;font-weight:600;font-size:13px;border-bottom:1px dotted #ccc;min-width:80px">${v1}</td>
      <td style="padding:4px 8px;color:#555;font-size:13px;white-space:nowrap;padding-left:30px">${l2}</td>
      <td style="padding:4px 8px;font-weight:600;font-size:13px;border-bottom:1px dotted #ccc;min-width:120px">${v2}</td>
    </tr>`
    )
    .join('');

  const mainImgStyle = mainImage
    ? await adaptiveImgStyle(mainImage, 694, singlePhoto ? 620 : 360)
    : null;

  const extraCount = extraImages.length;
  const extraCellW = extraCount === 1 ? 694 : extraCount === 2 ? 340 : 220;
  const extraCellH = extraCount === 1 ? 300 : extraCount === 2 ? 240 : 200;

  const extraImgStyles = await Promise.all(
    extraImages.map((img) => adaptiveImgStyle(img, extraCellW, extraCellH))
  );

  const extraImgsHtml =
    extraImages.length > 0
      ? `<div style="display:flex;gap:8px;margin-top:10px;justify-content:center;flex-wrap:wrap">
          ${extraImages
            .map(
              (img, i) =>
                `<img src="${img}" style="${extraImgStyles[i]};border-radius:6px" crossorigin="anonymous"/>`
            )
            .join('')}
         </div>`
      : '';

  return `
    <div style="padding:40px 50px;background:#fff;font-family:'Segoe UI',Arial,sans-serif">
      <!-- Logo -->
      <div style="text-align:center;margin-bottom:20px">
        ${
          logoUrl
            ? `<img src="${logoUrl}" style="max-height:70px;max-width:200px;object-fit:contain;display:inline-block" crossorigin="anonymous"/>`
            : `<div style="font-size:22px;font-weight:900;letter-spacing:3px;color:#1a1a1a">${tenant?.name || 'AFSONA'}</div>`
        }
      </div>

      <!-- Title -->
      <div style="font-size:17px;font-weight:700;margin-bottom:16px;text-align:center">Квартира ҳақида маълумот:</div>

      <!-- Info table -->
      <table style="border-collapse:collapse;width:100%;margin-bottom:20px">
        <tbody>${rowsHtml}</tbody>
      </table>

      <!-- Wish -->
      <div style="font-size:16px;font-weight:700;font-style:italic;text-align:center;margin-bottom:6px">
        Сизга муваффақиятли харид тилаймиз!
      </div>
      <div style="font-size:13px;text-align:center;color:#555;margin-bottom:16px">Лойиҳа ҳақида:</div>

      <!-- Main project image — полная высота, адаптивно -->
      ${
        mainImgStyle
          ? `<img src="${mainImage}" style="${mainImgStyle};border-radius:8px;margin-bottom:8px" crossorigin="anonymous"/>`
          : `<div style="width:100%;height:180px;background:#f0f4f8;border-radius:8px;display:flex;align-items:center;justify-content:center;color:#aaa;font-size:14px;margin-bottom:8px">Расм мавжуд эмас</div>`
      }
      ${extraImgsHtml}

      <!-- Footer -->
      <div style="padding-top:24px;text-align:right;font-size:10px;color:#999">
        
      </div>
    </div>`;
}

async function page2Html({ apt, project, tenant }) {
  const totalApts = project?.apartments || '—';
  const year = project?.endDate ? new Date(project.endDate).getFullYear() : '—';
  const areaMin = 35;
  const areaMax = project?.totalArea ? Math.round(project.totalArea / (project.apartments || 1)) : 78;

  const features = [
    `${areaMin} м² дан ${areaMax} м² гача бўлган квартиралар`,
    `Умумий квартиралар сони: ${totalApts}`,
    `Топшириш муддати: ${year} йил`,
    `Марказлаштирилган иситиш тизимига уланган`,
    `Юқори сифатли қурилиш материалларидан фойдаланилган`,
    `Бино мустаҳкам пишиқ ғиштдан қурилган`,
  ];

  if (project?.description) {
    const lines = project.description.split(/\n|\./).filter(s => s.trim().length > 5).slice(0, 3);
    lines.forEach(l => features.push(l.trim()));
  }

  const projectImages = (project?.images || []).filter(Boolean);
  const galleryImgs = projectImages.length > 1 ? projectImages.slice(1) : projectImages;

  const featuresHtml = features
    .map(
      (f) => `
    <div style="display:flex;align-items:flex-start;gap:10px;margin-bottom:10px">
      <span style="color:#22c55e;font-size:16px;font-weight:900;line-height:1.4">✓</span>
      <span style="font-size:13px;line-height:1.6">${f}</span>
    </div>`
    )
    .join('');

  const locationInfo = project?.address
    ? `<div style="margin-top:16px;padding:12px 16px;background:#f8fafc;border-radius:8px;border:1px solid #e2e8f0">
        <div style="font-size:11px;font-weight:700;color:#64748b;margin-bottom:6px;text-transform:uppercase;letter-spacing:1px">ИНФРАТУЗИЛМА</div>
        <div style="font-size:13px;color:#374151">${project.address}</div>
      </div>`
    : '';

  const galleryCount = galleryImgs.length;
  const singleGallery = galleryCount === 1;
  const doubleGallery = galleryCount === 2;

  const galleryCellW = singleGallery ? 694 : doubleGallery ? 340 : 340;
  const galleryCellH = singleGallery ? 620 : doubleGallery ? 460 : 300;

  const galleryStyles = await Promise.all(
    galleryImgs.map((img) => adaptiveImgStyle(img, galleryCellW, galleryCellH))
  );

  const galleryHtml = galleryImgs.length > 0
    ? `<div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin-top:12px">
        ${galleryImgs.map((img, i) =>
          `<img src="${img}" style="${galleryStyles[i]};border-radius:8px" crossorigin="anonymous"/>`
        ).join('')}
       </div>`
    : '';

  return `
    <div style="padding:40px 50px;background:#fff;font-family:'Segoe UI',Arial,sans-serif">
      <!-- Title -->
      <div style="font-size:18px;font-weight:700;text-align:center;margin-bottom:24px">
        Лойиҳанинг ўзига хос жиҳатлари
      </div>

      <!-- Features list -->
      <div style="margin-bottom:20px">${featuresHtml}</div>

      ${locationInfo}

      <!-- Галерея проекта — каждое фото полностью -->
      ${galleryHtml ? `<div style="margin-top:20px">${galleryHtml}</div>` : ''}

      <!-- Footer -->
      <div style="padding-top:20px;text-align:right;font-size:10px;color:#999">
        
      </div>
    </div>`;
}

async function page3Html({ apt, project, tenant }) {
  const floorPlanImages = getFloorPlanImages(apt);
  const allPlans = floorPlanImages;

  const detailRows = [
    ['Манзил:', project?.address || '—', '#dc2626'],
    ['Нарх:', apt.totalPrice ? `${fmt(apt.totalPrice)} сўм` : '—', '#ea580c'],
    ['Майдон:', apt.area ? `${apt.area} м²` : '—', '#000'],
    ['Деразадан кўриниш:', viewLabel(apt.view), '#000'],
  ];

  const detailsHtml = detailRows
    .map(
      ([label, value, color]) => `
    <div style="display:flex;gap:0;margin-bottom:10px;align-items:baseline">
      <span style="font-size:13px;color:#374151;min-width:140px">${label}</span>
      <span style="font-size:13px;font-weight:500;color:${color}">${value}</span>
    </div>`
    )
    .join('');

  const plansCount = allPlans.length;
  const singlePlan = plansCount === 1;
  const doublePlan = plansCount === 2;

  const mainPlanW = singlePlan ? 694 : doublePlan ? 340 : 694;
  const mainPlanH = singlePlan ? 720 : doublePlan ? 500 : 500;
  const extraPlanW = doublePlan ? 340 : 220;
  const extraPlanH = doublePlan ? 500 : 220;

  const planStyles = await Promise.all(
    allPlans.map((img, i) =>
      adaptiveImgStyle(img, i === 0 ? mainPlanW : extraPlanW, i === 0 ? mainPlanH : extraPlanH)
    )
  );

  const mainPlanHtml = allPlans[0]
    ? doublePlan
      ? `<div style="display:flex;gap:10px;justify-content:center;margin-bottom:12px;flex-wrap:wrap">
          ${allPlans.map((img, i) =>
            `<img src="${img}" style="${planStyles[i]};border:1px solid #e5e7eb;border-radius:8px;background:#f9fafb" crossorigin="anonymous"/>`
          ).join('')}
         </div>`
      : `<div style="text-align:center;margin-bottom:12px">
          <img src="${allPlans[0]}" style="${planStyles[0]};border:1px solid #e5e7eb;border-radius:8px;background:#f9fafb" crossorigin="anonymous"/>
         </div>`
    : `<div style="height:200px;background:#f8fafc;border-radius:8px;border:1px dashed #cbd5e1;display:flex;align-items:center;justify-content:center;color:#94a3b8;font-size:13px;margin-bottom:12px">
        Режа расми мавжуд эмас
       </div>`;

  const extraPlansHtml = !doublePlan && allPlans.length > 1
    ? `<div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:8px">
        ${allPlans.slice(1).map((img, i) =>
          `<img src="${img}" style="${planStyles[i + 1]};border:1px solid #e5e7eb;border-radius:6px;background:#f9fafb" crossorigin="anonymous"/>`
        ).join('')}
       </div>`
    : '';

  return `
    <div style="padding:40px 50px;background:#fff;font-family:'Segoe UI',Arial,sans-serif">
      <!-- Title -->
      <div style="font-size:18px;font-weight:700;text-align:center;margin-bottom:6px">Сизнинг Квартирангиз</div>
      <div style="font-size:15px;font-weight:700;text-align:center;margin-bottom:20px;text-transform:uppercase;letter-spacing:0.5px">
        ${roomLabel(apt.rooms)} КВАРТИРА №${apt.number || '—'}
      </div>

      <!-- Details -->
      <div style="margin-bottom:20px">${detailsHtml}</div>

      <!-- Floor plan — полная высота, адаптивно -->
      ${mainPlanHtml}
      ${extraPlansHtml}

      <!-- Footer -->
      <div style="padding-top:24px;text-align:right;font-size:10px;color:#999">
        
      </div>
    </div>`;
}

function page4Html({ apt, tenant }) {
  const lines = Array.from({ length: 22 })
    .map(() => `<div style="border-bottom:1px solid #e2e8f0;margin-bottom:26px;height:1px"></div>`)
    .join('');

  return `
    <div style="padding:40px 50px;min-height:1083px;background:#fff;font-family:'Segoe UI',Arial,sans-serif;display:flex;flex-direction:column">
      <div style="font-size:15px;font-weight:700;margin-bottom:30px">Қайдлар:</div>
      <div style="flex:1">${lines}</div>
      <div style="padding-top:10px;text-align:right;font-size:10px;color:#999">
        
      </div>
    </div>`;
}

export async function downloadApartmentPdf({ apt, project, tenant, sale }) {
  const PAGE_W = 794;
  const A4_W_MM = 210;
  const A4_H_MM = 297;
  const PX_PER_MM = PAGE_W / A4_W_MM;

  const htmlPages = await Promise.all([
    page1Html({ apt, project, tenant, sale }),
    page2Html({ apt, project, tenant }),
    page3Html({ apt, project, tenant }),
    page4Html({ apt, tenant }),
  ]);

  const canvases = [];
  for (const html of htmlPages) {
    const canvas = await renderPage(html, PAGE_W);
    canvases.push(canvas);
  }

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  canvases.forEach((canvas, idx) => {
    if (idx > 0) doc.addPage();

    const imgData = canvas.toDataURL('image/jpeg', 0.92);
    const contentH_mm = canvas.height / (PX_PER_MM * 2);

    if (contentH_mm <= A4_H_MM) {
      doc.addImage(imgData, 'JPEG', 0, 0, A4_W_MM, contentH_mm);
    } else {
      let yOffset = 0;
      while (yOffset < contentH_mm) {
        if (yOffset > 0) doc.addPage();
        doc.addImage(
          imgData, 'JPEG',
          0, -yOffset,
          A4_W_MM, contentH_mm,
        );
        yOffset += A4_H_MM;
      }
    }
  });

  const fileName = `kvartira-${apt.number || 'pdf'}.pdf`;
  doc.save(fileName);
}
