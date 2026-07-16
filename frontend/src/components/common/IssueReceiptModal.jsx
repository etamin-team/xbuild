import { useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, Printer, ReceiptText } from 'lucide-react';
import toast from 'react-hot-toast';
import { QRCodeSVG } from 'qrcode.react';
import api from '../../api';
import { formatDateTime, formatNumber } from '../../utils/format';
import { Modal } from './Modal';
import { Button } from './Button';
import { printHtmlViaIframe } from './qrLabel';

const fullName = (user) => user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() : '—';

function fallbackReceipt(record) {
  const snapshot = record?.materialSnapshot || record?.equipmentSnapshot || {};
  return {
    batchCode: record?.batchCode || '—',
    issuedAt: record?.issuedAt,
    usta: record?.issuedTo,
    issuedBy: record?.issuedBy,
    warehouse: record?.warehouseId,
    block: record?.transferredToBlock,
    items: [{
      _id: record?._id,
      name: snapshot.name || '—',
      quantity: record?.quantity,
      unit: snapshot.unit || '',
      floorLabel: record?.transferredToFloorLabel,
    }],
  };
}

function receiptPrintHtml(receipt, content) {
  return `<!doctype html><html><head><meta charset="utf-8"><title>Чиқариш квитанцияси</title><style>
    @page { size: A5 portrait; margin: 12mm; }
    * { box-sizing: border-box; } body { margin: 0; font-family: Arial, sans-serif; color: #0f172a; }
    [data-issue-receipt] { width: 100%; max-width: 520px; margin: auto; border: 1px solid #cbd5e1; border-radius: 16px; padding: 24px; }
    [data-receipt-heading] { display: flex; justify-content: space-between; gap: 16px; border-bottom: 1px solid #e2e8f0; padding-bottom: 16px; }
    [data-receipt-title] { font-size: 18px; font-weight: 700; } [data-receipt-code] { font: 700 12px monospace; text-align: right; }
    [data-receipt-meta] { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; padding: 16px 0; }
    [data-receipt-label] { color: #64748b; font-size: 10px; text-transform: uppercase; } [data-receipt-value] { font-size: 13px; font-weight: 600; margin-top: 3px; }
    [data-receipt-items] { border-top: 1px solid #e2e8f0; } [data-receipt-item] { display: flex; justify-content: space-between; gap: 12px; padding: 10px 0; border-bottom: 1px solid #e2e8f0; font-size: 13px; }
    [data-receipt-quantity] { white-space: nowrap; font-weight: 700; } [data-receipt-footer] { padding-top: 16px; text-align: center; color: #64748b; font-size: 11px; }
  </style></head><body>${content}</body></html>`;
}

export function IssueReceiptModal({ isOpen, onClose, batchCode, record }) {
  const paperRef = useRef(null);
  const { data: batch, isLoading } = useQuery({
    queryKey: ['custody-batch-receipt', batchCode],
    queryFn: () => api.get(`/custody/batch/${encodeURIComponent(batchCode)}`),
    select: (response) => response?.data || null,
    enabled: Boolean(isOpen && batchCode),
    retry: false,
  });
  const receipt = batch || fallbackReceipt(record);
  const receiptUrl = batchCode ? `${window.location.origin}/custody/batch/${batchCode}` : '';

  const downloadImage = () => {
    try {
      const scale = 2;
      const width = 600;
      const rowHeight = 62;
      const height = 340 + Math.max(1, receipt.items?.length || 0) * rowHeight;
      const canvas = document.createElement('canvas');
      canvas.width = width * scale;
      canvas.height = height * scale;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas is unavailable');
      ctx.scale(scale, scale);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.strokeRect(16, 16, width - 32, height - 32);

      const text = (value, x, y, font, color = '#0f172a', align = 'left') => {
        ctx.font = font;
        ctx.fillStyle = color;
        ctx.textAlign = align;
        ctx.fillText(String(value || '—'), x, y);
      };
      const line = (y) => {
        ctx.strokeStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.moveTo(40, y);
        ctx.lineTo(width - 40, y);
        ctx.stroke();
      };

      text('ЧИҚАРИШ КВИТАНЦИЯСИ', 40, 58, '700 20px Arial');
      text(formatDateTime(receipt.issuedAt), 40, 84, '14px Arial', '#64748b');
      text('ПАРТИЯ', width - 40, 58, '700 11px Arial', '#64748b', 'right');
      text(receipt.batchCode, width - 40, 80, '700 13px monospace', '#0f172a', 'right');
      line(105);

      const details = [
        ['Уста', fullName(receipt.usta)],
        ['Омборчи', fullName(receipt.issuedBy)],
        ['Омбор', receipt.warehouse?.name || '—'],
        ['Блок', receipt.block?.name || receipt.block?.blockName || '—'],
      ];
      details.forEach(([label, value], index) => {
        const column = index % 2;
        const row = Math.floor(index / 2);
        const x = column ? 320 : 40;
        const y = 132 + row * 48;
        text(label.toUpperCase(), x, y, '700 10px Arial', '#64748b');
        text(value, x, y + 20, '700 14px Arial');
      });
      line(230);

      let y = 260;
      (receipt.items || []).forEach((item) => {
        text(item.name, 40, y, '700 15px Arial');
        if (item.floorLabel) text(item.floorLabel, 40, y + 20, '12px Arial', '#64748b');
        text(`${formatNumber(item.quantity)} ${item.unit || ''}`, width - 40, y + 12, '700 15px Arial', '#1d4ed8', 'right');
        line(y + 35);
        y += rowHeight;
      });
      text(`Жами: ${(receipt.items || []).length} тур позиция`, width / 2, height - 38, '13px Arial', '#64748b', 'center');

      canvas.toBlob((blob) => {
        if (!blob) return toast.error('Расмни юклаб бўлмади');
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `chiqarish-kvitansiyasi-${receipt.batchCode || 'record'}.png`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }, 'image/png');
    } catch {
      toast.error('Расмни юклаб бўлмади');
    }
  };

  const printReceipt = () => {
    if (!paperRef.current) return;
    printHtmlViaIframe(receiptPrintHtml(receipt, paperRef.current.outerHTML));
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Чиқариш квитанцияси"
      size="sm"
      footer={(
        <>
          <Button variant="secondary" onClick={onClose}>Ёпиш</Button>
          <Button variant="secondary" icon={<Download size={14} />} onClick={downloadImage}>Расм юклаш</Button>
          <Button icon={<Printer size={14} />} onClick={printReceipt}>Чоп этиш</Button>
        </>
      )}
    >
      <div ref={paperRef} data-issue-receipt className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div data-receipt-heading className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <div className="w-9 h-9 rounded-lg bg-slate-900 text-white flex items-center justify-center mb-2"><ReceiptText size={18} /></div>
            <p data-receipt-title className="text-base font-bold text-slate-900">Чиқариш квитанцияси</p>
            <p className="text-xs text-slate-500 mt-1">{formatDateTime(receipt.issuedAt)}</p>
          </div>
          <div data-receipt-code className="text-right">
            <p className="text-[10px] text-slate-400 uppercase tracking-wide">Партия</p>
            <p className="font-mono text-xs font-bold text-slate-800 mt-1">{receipt.batchCode}</p>
          </div>
        </div>

        <div data-receipt-meta className="grid grid-cols-2 gap-3 py-4">
          <div><p data-receipt-label className="text-[10px] uppercase text-slate-400">Уста</p><p data-receipt-value className="text-sm font-semibold mt-1">{fullName(receipt.usta)}</p></div>
          <div><p data-receipt-label className="text-[10px] uppercase text-slate-400">Омборчи</p><p data-receipt-value className="text-sm font-semibold mt-1">{fullName(receipt.issuedBy)}</p></div>
          <div><p data-receipt-label className="text-[10px] uppercase text-slate-400">Омбор</p><p data-receipt-value className="text-sm font-semibold mt-1">{receipt.warehouse?.name || '—'}</p></div>
          <div><p data-receipt-label className="text-[10px] uppercase text-slate-400">Блок</p><p data-receipt-value className="text-sm font-semibold mt-1">{receipt.block?.name || receipt.block?.blockName || '—'}</p></div>
        </div>

        <div data-receipt-items className="border-y border-slate-100">
          {(receipt.items || []).map((item, index) => (
            <div key={item._id || `${item.name}-${index}`} data-receipt-item className="flex items-center justify-between gap-3 py-3 border-b border-slate-100 last:border-0">
              <div className="min-w-0"><p className="text-sm font-medium text-slate-900">{item.name}</p>{item.floorLabel && <p className="text-xs text-slate-500 mt-0.5">{item.floorLabel}</p>}</div>
              <p data-receipt-quantity className="text-sm font-bold text-blue-700">{formatNumber(item.quantity)} {item.unit || ''}</p>
            </div>
          ))}
        </div>

        <div data-receipt-footer className="pt-4 flex flex-col items-center text-center">
          {receiptUrl && <QRCodeSVG value={receiptUrl} size={84} level="M" />}
          <p className="text-[11px] text-slate-500 mt-2">Жами: {(receipt.items || []).length} тур позиция</p>
        </div>
      </div>
      {isLoading && <p className="text-xs text-slate-400 text-center mt-3">Квитанция маълумотлари янгиланмоқда…</p>}
    </Modal>
  );
}
