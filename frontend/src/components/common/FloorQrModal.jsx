import { QRCodeSVG } from 'qrcode.react';
import { Printer, Copy, Check, RefreshCw, Download } from 'lucide-react';
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Modal } from './Modal';
import { Button } from './Button';
import api from '../../api';
import { copyToClipboard, downloadQrPng, floorLabelFor, printHtmlViaIframe } from './qrLabel';

// QR code for a single floor (qavat) of a project/block. Mirrors BlockQrModal:
// the QR encodes a deep link to /usta/transfer with the project code + floor,
// so an usta scanning it transfers their materials to that exact floor.
export function FloorQrModal({ project, floor, isOpen, onClose, onGenerated }) {
  const [copied, setCopied] = useState(false);
  const [localCode, setLocalCode] = useState(project?.qrCode);

  if (project?.qrCode && project.qrCode !== localCode) {
    setLocalCode(project.qrCode);
  }

  const generateMut = useMutation({
    mutationFn: () => api.post(`/projects/${project._id}/qr-code`),
    onSuccess: (res) => {
      toast.success(res?.message || 'QR код яратилди');
      const fresh = res?.data?.qrCode;
      if (fresh) setLocalCode(fresh);
      onGenerated?.();
    },
    onError: (e) => toast.error(e?.message || 'Хато'),
  });

  if (!project || floor === null || floor === undefined) return null;

  const code = localCode;
  const flLabel = floorLabelFor(project, floor);
  const svgId = `floor-qr-svg-${floor}`;
  const transferUrl = code
    ? `${window.location.origin}/usta/transfer?code=${encodeURIComponent(code)}&floor=${floor}`
    : '';

  const handlePrint = () => {
    const svgEl = document.getElementById(svgId);
    const svgHtml = svgEl ? svgEl.outerHTML : '';
    const printHtml = `
      <!doctype html>
      <html><head><title>${project.name} - ${flLabel} - QR</title>
      <style>
        @page { margin: 0; }
        body { margin: 0; padding: 24px; font-family: system-ui, -apple-system, sans-serif; text-align: center; }
        .wrap { display: inline-block; padding: 24px; border: 3px solid #000; border-radius: 16px; }
        h1 { margin: 0 0 4px; font-size: 22px; }
        h2 { margin: 0 0 16px; font-size: 16px; color: #333; font-weight: 700; }
        .qr { background: white; padding: 16px; display: inline-block; }
        .qr svg { width: 240px; height: 240px; }
        .code { margin-top: 16px; font-family: monospace; font-size: 18px; font-weight: 700; letter-spacing: 1px; }
        .hint { margin-top: 8px; font-size: 12px; color: #777; }
      </style></head>
      <body>
        <div class="wrap">
          <h1>${project.name || 'Объект'}</h1>
          <h2>${flLabel}</h2>
          <div class="qr">${svgHtml}</div>
          <div class="code">${code} · ${flLabel}</div>
          <div class="hint">Уста телефон камераси билан сканерлаб материалларни шу қаватга ўтказади</div>
        </div>
      </body></html>`;
    if (!printHtmlViaIframe(printHtml)) toast.error('Чоп этишда хато');
  };

  const copy = async () => {
    const ok = await copyToClipboard(code);
    if (ok) {
      setCopied(true);
      toast.success('QR код нусхаланди');
      setTimeout(() => setCopied(false), 1500);
    } else {
      toast.error(`Нусхалаш мумкин эмас. Қўлда олинг: ${code}`, { duration: 6000 });
    }
  };

  const download = async () => {
    const safe = `${(project.name || 'obyekt').replace(/[^\w\-]+/g, '_')}-${flLabel}`;
    const ok = await downloadQrPng(svgId, `${safe}-QR.png`, `${project.name} — ${flLabel}`);
    if (ok) toast.success('PNG юклаб олинди');
    else toast.error('PNG яратиб бўлмади');
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`QR код: ${project.name} — ${flLabel}`} size="sm">
      <div className="text-center space-y-4">
        <div className="inline-block p-5 bg-white border-2 border-slate-900 rounded-2xl">
          {code ? (
            <QRCodeSVG
              id={svgId}
              value={transferUrl}
              size={220}
              level="M"
              includeMargin={false}
            />
          ) : (
            <div className="w-55 h-55 flex flex-col items-center justify-center bg-slate-50 text-slate-500 text-sm gap-3 px-4 text-center">
              <span>Ушбу объект учун QR код яратилмаган</span>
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
              {code} · {flLabel}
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
          Бу QR кодни чоп этиб ёки PNG сифатида сақлаб, {flLabel} кириш жойига ёпиштиринг. Уста телефон орқали сканерлаб материалларни шу қаватга ўтказади.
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
