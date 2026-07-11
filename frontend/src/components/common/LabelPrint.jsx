import { useState, useEffect, useCallback } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import toast from 'react-hot-toast';

function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Reusable 40x60mm thermal-label printer.
 *
 * Usage:
 *   const { printLabels, labelPrinterNode } = useLabelPrint();
 *   // render {labelPrinterNode} somewhere in the tree
 *   printLabels([{ qrValue, title, lines: ['SKU: ...', '5 dona'] }])
 *
 * Each label is one 40x60mm page: bold title, centered QR, then small text lines.
 * Printer-agnostic — sends to the default/label printer via the browser.
 */
export function useLabelPrint() {
  const [labels, setLabels] = useState(null);

  const printLabels = useCallback((arr) => {
    const list = Array.isArray(arr) ? arr : [arr];
    const cleaned = list.filter((l) => l && l.qrValue);
    if (cleaned.length === 0) return;
    setLabels(cleaned);
  }, []);

  useEffect(() => {
    if (!labels) return;
    // Wait a tick so the hidden QRCodeSVG nodes are mounted before we read them.
    const t = setTimeout(() => {
      const pages = labels.map((lbl, i) => {
        const svgEl = document.getElementById(`__label_qr_${i}`);
        const svgHtml = svgEl ? svgEl.outerHTML : '';
        const lines = (lbl.lines || [])
          .filter(Boolean)
          .map((l) => `<div class="ln">${escapeHtml(l)}</div>`)
          .join('');
        return `<div class="label">
            <div class="title">${escapeHtml(lbl.title || '')}</div>
            <div class="qr">${svgHtml}</div>
            <div class="code">${escapeHtml(lbl.code || '')}</div>
            ${lines}
          </div>`;
      }).join('');

      const html = `<!doctype html>
        <html><head><meta charset="utf-8"><title>Yorliq</title>
        <style>
          @page { size: 40mm 60mm; margin: 0; }
          * { box-sizing: border-box; }
          html, body { margin: 0; padding: 0; }
          .label {
            width: 40mm; height: 60mm; padding: 2mm;
            display: flex; flex-direction: column; align-items: center; justify-content: flex-start;
            text-align: center; page-break-after: always; overflow: hidden;
            font-family: system-ui, -apple-system, sans-serif; color: #000;
          }
          .label:last-child { page-break-after: auto; }
          .title { font-size: 9pt; font-weight: 700; line-height: 1.1; margin-bottom: 1mm; max-height: 9mm; overflow: hidden; }
          .qr svg { width: 30mm; height: 30mm; display: block; }
          .code { font-family: monospace; font-size: 8pt; font-weight: 700; letter-spacing: 0.5px; margin-top: 1mm; }
          .ln { font-size: 7pt; line-height: 1.25; }
        </style></head>
        <body>${pages}
        <script>
          window.onload = function () {
            setTimeout(function () { window.print(); }, 150);
            window.onafterprint = function () { window.close(); };
          };
        <\/script>
        </body></html>`;

      const w = window.open('', '_blank', 'width=420,height=640');
      if (w) {
        w.document.write(html);
        w.document.close();
      } else {
        toast.error('Chop etish oynasi bloklandi — popup ruxsatini bering');
      }
      setLabels(null);
    }, 60);
    return () => clearTimeout(t);
  }, [labels]);

  const labelPrinterNode = labels ? (
    <div
      aria-hidden
      style={{ position: 'fixed', left: -99999, top: -99999, opacity: 0, pointerEvents: 'none' }}
    >
      {labels.map((lbl, i) => (
        <QRCodeSVG key={i} id={`__label_qr_${i}`} value={lbl.qrValue || ''} size={160} level="M" />
      ))}
    </div>
  ) : null;

  return { printLabels, labelPrinterNode };
}
