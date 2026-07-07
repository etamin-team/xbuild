import { QRCodeSVG } from 'qrcode.react';
import { Printer, X, Copy, Check, RefreshCw, Download } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Modal } from './Modal';
import { Button } from './Button';
import api from '../../api';

// Clipboard fallback for non-secure contexts (HTTP, where navigator.clipboard is blocked)
function copyToClipboard(text) {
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

// Convert the rendered QRCodeSVG to a PNG with margin + title + code and trigger a download
function downloadQrPng(svgId, filename, block) {
  const svgEl = document.getElementById(svgId);
  if (!svgEl) return Promise.resolve(false);

  const qrSize = svgEl.clientWidth || svgEl.viewBox?.baseVal?.width || 220;
  const xml = new XMLSerializer().serializeToString(svgEl);
  const svg64 = btoa(unescape(encodeURIComponent(xml)));
  const dataUrl = `data:image/svg+xml;base64,${svg64}`;

  // Layout in design pixels (scaled by `scale` at the end for crisp output)
  const scale = 4;
  const outerPad = 56;   // outer margin around the card
  const qrPad = 32;      // padding around the QR so it never touches the border
  const qrBorder = 2;    // border line width around the QR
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
      canvas.width  = canvasW * scale;
      canvas.height = canvasH * scale;
      const ctx = canvas.getContext('2d');
      ctx.scale(scale, scale);
      ctx.textBaseline = 'top';

      // Page background (subtle slate, like the modal/page)
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, canvasW, canvasH);

      // White card with soft rounded shadow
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

      // Title (block name) — ellipsised to fit the card width
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 ${titleSize}px Inter, system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      const titleMaxW = cardWidth - 32;
      const title = fitText(ctx, block?.name || 'Блок', titleMaxW);
      ctx.fillText(title, canvasW / 2, cardY + (titleBlockH - titleSize) / 2);

      // QR plate: white square with a dark border, then the QR centered inside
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

export function BlockQrModal({ block, isOpen, onClose }) {
  const qc = useQueryClient();
  const [copied, setCopied] = useState(false);
  const [localCode, setLocalCode] = useState(block?.qrCode);

  // Re-sync if parent's block prop refreshes (e.g. after refetch)
  if (block?.qrCode && block.qrCode !== localCode) {
    setLocalCode(block.qrCode);
  }

  const generateMut = useMutation({
    mutationFn: () => api.post(`/projects/${block._id}/qr-code`),
    onSuccess: (res) => {
      toast.success(res?.message || 'QR код яратилди');
      const fresh = res?.data?.qrCode;
      if (fresh) setLocalCode(fresh);
      qc.invalidateQueries({ queryKey: ['project', block._id] });
    },
    onError: (e) => toast.error(e?.message || 'Хато'),
  });

  if (!block) return null;
  const code = localCode;
  // Deep link — when scanned with any phone camera, opens the app's
  // /usta/transfer page with the block code pre-filled. Works for both
  // logged-in and (after auth redirect) freshly-logged-in ustа.
  const transferUrl = code
    ? `${window.location.origin}/usta/transfer?code=${encodeURIComponent(code)}`
    : '';

  const handlePrint = () => {
    const svgEl = document.getElementById('block-qr-svg');
    const svgHtml = svgEl ? svgEl.outerHTML : '';
    const safeName = (block.name || 'block').replace(/[^\w\-]+/g, '_');
    const printHtml = `
      <!doctype html>
      <html><head><title>${block.name} - QR</title>
      <style>
        @page { margin: 0; }
        body { margin: 0; padding: 24px; font-family: system-ui, -apple-system, sans-serif; text-align: center; }
        .wrap { display: inline-block; padding: 24px; border: 3px solid #000; border-radius: 16px; }
        h1 { margin: 0 0 8px; font-size: 22px; }
        h2 { margin: 0 0 16px; font-size: 14px; color: #555; font-weight: 500; }
        .qr { background: white; padding: 16px; display: inline-block; }
        .qr svg { width: 240px; height: 240px; }
        .code { margin-top: 16px; font-family: monospace; font-size: 18px; font-weight: 700; letter-spacing: 1px; }
        .hint { margin-top: 8px; font-size: 12px; color: #777; }
      </style></head>
      <body>
        <div class="wrap">
          <h1>${block.name || 'Блок'}</h1>
          <h2>${block.address || ''}</h2>
          <div class="qr">${svgHtml}</div>
          <div class="code">${code}</div>
          <div class="hint">Уста телефон камераси билан сканерлаб материалларни блокка ўтказади</div>
        </div>
        <script>window.onload = () => setTimeout(() => window.print(), 250);</script>
      </body></html>`;
    const w = window.open('', '_blank');
    if (w) {
      w.document.write(printHtml);
      w.document.close();
    } else {
      toast.error('Рушноат берилмади — поп-ап блокланган');
    }
  };

  const copy = async () => {
    const ok = await copyToClipboard(code);
    if (ok) {
      setCopied(true);
      toast.success('QR код нусхаланди');
      setTimeout(() => setCopied(false), 1500);
    } else {
      toast.error(`Нусхалаш мумкин эмас. Қўлда олиб олинг: ${code}`, { duration: 6000 });
    }
  };

  const download = async () => {
    const ok = await downloadQrPng('block-qr-svg', `${(block.name || 'block').replace(/[^\w\-]+/g, '_')}-QR.png`, block);
    if (ok) toast.success('PNG юклаб олинди');
    else    toast.error('PNG яратиб бўлмади');
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`QR код: ${block.name}`} size="sm">
      <div className="text-center space-y-4">
        <div className="inline-block p-5 bg-white border-2 border-slate-900 rounded-2xl">
          {code ? (
            <QRCodeSVG
              id="block-qr-svg"
              value={transferUrl}
              size={220}
              level="M"
              includeMargin={false}
            />
          ) : (
            <div className="w-55 h-55 flex flex-col items-center justify-center bg-slate-50 text-slate-500 text-sm gap-3 px-4 text-center">
              <span>Ушбу блок учун QR код яратилмаган</span>
              <Button
                size="sm"
                variant="primary"
                icon={<RefreshCw size={13} />}
                loading={generateMut.isPending}
                onClick={() => generateMut.mutate()}
              >
                QR код яратиш
              </Button>
            </div>
          )}
        </div>

        {code && (
          <div className="flex items-center justify-center gap-2">
            <code className="px-3 py-1.5 rounded-lg bg-slate-100 font-mono font-bold text-slate-800 text-sm">
              {code}
            </code>
            <button
              onClick={copy}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
              title="Нусхалаш"
            >
              {copied ? <Check size={15} className="text-emerald-600" /> : <Copy size={15} />}
            </button>
          </div>
        )}

        <p className="text-xs text-slate-500 max-w-xs mx-auto">
          Бу QR кодни чоп этиб ёки PNG сифатида сақлаб, блок кириш жойига ёпиштиринг. Уста телефон орқали сканерлайди.
        </p>

        <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            Ёпиш
          </Button>
          {code && (
            <>
              <Button variant="secondary" className="flex-1" icon={<Download size={14} />} onClick={download}>
                PNG
              </Button>
              <Button className="flex-1" icon={<Printer size={14} />} onClick={handlePrint}>
                Чоп этиш
              </Button>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
