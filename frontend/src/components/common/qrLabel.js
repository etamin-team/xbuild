// Shared helpers for rendering / exporting QR labels (used by BlockQrModal & FloorQrModal).

// Clipboard fallback for non-secure contexts (HTTP, where navigator.clipboard is blocked)
export function copyToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text).then(() => true).catch(() => false);
  }
  return new Promise((resolve) => {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      ta.style.top = '0';
      ta.style.left = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      resolve(ok);
    } catch {
      resolve(false);
    }
  });
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

// Truncate `text` with an ellipsis so it fits within `maxWidth` for the current ctx font.
function fitText(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  const ellipsis = '…';
  let trimmed = text;
  while (trimmed.length > 0 && ctx.measureText(trimmed + ellipsis).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return trimmed + ellipsis;
}

// Convert a rendered QRCodeSVG (by element id) into a framed PNG with a title,
// then trigger a download. `title` is drawn above the QR.
export function downloadQrPng(svgId, filename, title) {
  const svgEl = document.getElementById(svgId);
  if (!svgEl) return Promise.resolve(false);

  const qrSize = svgEl.clientWidth || svgEl.viewBox?.baseVal?.width || 220;
  const xml = new XMLSerializer().serializeToString(svgEl);
  const svg64 = btoa(unescape(encodeURIComponent(xml)));
  const dataUrl = `data:image/svg+xml;base64,${svg64}`;

  const scale = 4;
  const outerPad = 56;
  const qrPad = 32;
  const qrBorder = 2;
  const titleSize = 24;
  const titleBlockH = 64;

  const cardWidth = qrSize + qrPad * 2 + qrBorder * 2;
  const cardHeight = titleBlockH + qrSize + qrPad * 2;
  const canvasW = cardWidth + outerPad * 2;
  const canvasH = cardHeight + outerPad * 2;

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = canvasW * scale;
      canvas.height = canvasH * scale;
      const ctx = canvas.getContext('2d');
      ctx.scale(scale, scale);
      ctx.textBaseline = 'top';

      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, canvasW, canvasH);

      const cardX = outerPad;
      const cardY = outerPad;
      const radius = 20;
      ctx.save();
      ctx.shadowColor = 'rgba(15, 23, 42, 0.10)';
      ctx.shadowBlur = 24;
      ctx.shadowOffsetY = 6;
      ctx.fillStyle = '#ffffff';
      roundRect(ctx, cardX, cardY, cardWidth, cardHeight, radius);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = '#0f172a';
      ctx.font = `700 ${titleSize}px Inter, system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      const titleMaxW = cardWidth - 32;
      const fittedTitle = fitText(ctx, title || 'QR', titleMaxW);
      ctx.fillText(fittedTitle, canvasW / 2, cardY + (titleBlockH - titleSize) / 2);

      const qrPlateX = cardX + qrPad + qrBorder;
      const qrPlateY = cardY + titleBlockH + qrPad;
      const qrPlateSize = qrSize + qrBorder * 2;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(qrPlateX - qrBorder, qrPlateY - qrBorder, qrPlateSize, qrPlateSize);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = qrBorder;
      ctx.strokeRect(qrPlateX - qrBorder, qrPlateY - qrBorder, qrPlateSize, qrPlateSize);
      ctx.drawImage(img, qrPlateX, qrPlateY, qrSize, qrSize);

      canvas.toBlob((blob) => {
        if (!blob) return resolve(false);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        resolve(true);
      }, 'image/png');
    };
    img.onerror = () => resolve(false);
    img.src = dataUrl;
  });
}

export function floorLabel(n) {
  if (n === 0) return 'Тех. қават';
  if (n === -1) return 'Подвал';
  if (n <= -2) return n === -2 ? 'Паркинг' : `Паркинг-${Math.abs(n) - 1}`;
  return `${n}-қават`;
}

// Resolve a project's underground layout into podval / parking counts, preferring
// the typed fields and falling back to the legacy basementFloors total.
export function undergroundConfig(project) {
  const podval  = Math.max(0, Math.floor(Number(project?.podvalFloors) || 0));
  const parking = Math.max(0, Math.floor(Number(project?.parkingFloors) || 0));
  if (podval > 0 || parking > 0) return { podval, parking, total: podval + parking };
  const legacy = Math.max(0, Math.floor(Number(project?.basementFloors ?? project?.undergroundFloors) || 0));
  if (legacy <= 0) return { podval: 0, parking: 0, total: 0 };
  return { podval: 1, parking: legacy - 1, total: legacy };
}

// Project-aware floor label: the first `podval` underground levels are Подвал,
// the rest Паркинг. Falls back to the sign-based `floorLabel` when no project.
export function floorLabelFor(project, n) {
  if (n === 0) return 'Тех. қават';
  if (n > 0) return `${n}-қават`;
  if (!project) return floorLabel(n);
  const { podval } = undergroundConfig(project);
  const k = Math.abs(n);
  if (k <= podval) return k === 1 ? 'Подвал' : `Подвал-${k}`;
  const parkIdx = k - podval;
  return parkIdx === 1 ? 'Паркинг' : `Паркинг-${parkIdx}`;
}

/** Real floor numbers for a project: underground (-U … -1) then 1…N. */
export function listProjectFloorNumbers(project) {
  const above = Math.max(0, Math.floor(Number(project?.floors) || 0));
  const { total: under } = undergroundConfig(project);
  const nums = [];
  for (let i = under; i >= 1; i -= 1) nums.push(-i);
  for (let i = 1; i <= above; i += 1) nums.push(i);
  return nums;
}

export function floorKind(project, n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return 'residential';
  if (num === 0) return 'technical';
  if (num > 0) return 'residential';
  const { podval } = undergroundConfig(project || {});
  const k = Math.abs(num);
  if (k <= podval) return 'podval';
  return 'parking';
}

export function isUndergroundFloor(project, n) {
  const kind = floorKind(project, n);
  return kind === 'podval' || kind === 'parking' || kind === 'technical';
}

// Print an HTML document via a hidden iframe instead of window.open, so the
// browser's popup blocker never silences it and no stray tab is left open.
// Returns true if the print was dispatched.
export function printHtmlViaIframe(html) {
  try {
    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
    document.body.appendChild(iframe);

    const cleanup = () => { if (iframe.parentNode) iframe.parentNode.removeChild(iframe); };

    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(html);
    doc.close();

    const cw = iframe.contentWindow;
    cw.onafterprint = cleanup;
    // Give the QR SVG + fonts a moment to lay out before printing.
    setTimeout(() => {
      try {
        cw.focus();
        cw.print();
      } catch {
        cleanup();
      }
      // Fallback cleanup in case onafterprint never fires.
      setTimeout(cleanup, 60000);
    }, 250);
    return true;
  } catch {
    return false;
  }
}
