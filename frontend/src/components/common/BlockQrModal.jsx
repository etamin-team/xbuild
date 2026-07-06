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

// Convert the rendered QRCodeSVG to a PNG and trigger a download
function downloadQrPng(svgId, filename) {
  const svgEl = document.getElementById(svgId);
  if (!svgEl) return Promise.resolve(false);

  const width  = svgEl.clientWidth  || svgEl.viewBox?.baseVal?.width  || 220;
  const height = svgEl.clientHeight || svgEl.viewBox?.baseVal?.height || 220;
  const xml = new XMLSerializer().serializeToString(svgEl);
  const svg64 = btoa(unescape(encodeURIComponent(xml)));
  const dataUrl = `data:image/svg+xml;base64,${svg64}`;

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = 3; // higher res for print/scan clarity
      const canvas = document.createElement('canvas');
      canvas.width  = width  * scale;
      canvas.height = height * scale;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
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
          <div class="hint">Уста бу QR кодни сканерлаб материалларни блокка ўтказади</div>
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
    const ok = await downloadQrPng('block-qr-svg', `${(block.name || 'block').replace(/[^\w\-]+/g, '_')}-QR.png`);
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
              value={code}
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
