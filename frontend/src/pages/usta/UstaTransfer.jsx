import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Html5Qrcode } from 'html5-qrcode';
import { ScanLine, Package, CheckCircle2, X, AlertTriangle, Keyboard, ArrowLeft, Inbox, ClipboardPaste, ChevronDown, ChevronUp, ShieldCheck, ShieldAlert } from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { LoadingOverlay } from '../../components/common/Spinner';
import { EmptyState } from '../../components/common/EmptyState';

function normalizeCode(raw) {
  if (!raw) return '';
  // Strip BLK- prefix (case-insensitive), trim whitespace, uppercase
  return raw.trim().toUpperCase().replace(/^BLK-/, '').replace(/\s+/g, '');
}

function isHttps() {
  if (typeof window === 'undefined') return false;
  // localhost is treated as secure context for camera
  if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') return true;
  return window.location.protocol === 'https:';
}

export default function UstaTransfer() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const https = isHttps();

  // Materials only — equipment doesn't transfer via scan
  const { data: materials = [], isLoading } = useQuery({
    queryKey: ['custody-mine', 'material'],
    queryFn: () => api.get('/custody/mine?itemType=material'),
    select: (r) => r?.data || [],
  });

  const [scannedCode, setScannedCode] = useState(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [showCamera, setShowCamera] = useState(https); // only expand camera if HTTPS
  const [scannerError, setScannerError] = useState(null);
  const html5QrRef = useRef(null);

  const startScanner = async () => {
    if (html5QrRef.current) return;
    setScannerError(null);

    const qr = new Html5Qrcode('qr-reader');
    html5QrRef.current = qr;
    try {
      await qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (decoded) => {
          qr.stop().catch(() => {});
          html5QrRef.current = null;
          setScannedCode(normalizeCode(decoded));
          setShowConfirm(true);
        },
        () => {}, // ignore per-frame decode failures
      );
    } catch (err) {
      const msg = String(err?.message || err || '').toLowerCase();
      let explain = 'Камерани ишга тушириб бўлмади. Қўлда киритиш режимини ишлатинг.';
      if (msg.includes('permission') || msg.includes('notallowed')) {
        explain = 'Камерага рухсат берилмади. Браузер созламаларидан камерани очинг.';
      } else if (msg.includes('secure') || msg.includes('https') || msg.includes('insecure')) {
        explain = 'Камера фақат HTTPS орқали ишлайди. Сайтни HTTPS орқали очинг ёки қўлда киритишни ишлатинг.';
      } else if (msg.includes('notfound') || msg.includes('requested device')) {
        explain = 'Камера топилмади.';
      }
      setScannerError(explain);
      html5QrRef.current = null;
    }
  };

  const stopScanner = () => {
    if (html5QrRef.current) {
      html5QrRef.current.stop().catch(() => {});
      html5QrRef.current = null;
    }
  };

  useEffect(() => {
    if (showCamera && materials.length > 0 && !scannedCode) {
      startScanner();
    }
    return stopScanner;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showCamera, materials.length, scannedCode]);

  // Cleanup on unmount
  useEffect(() => stopScanner, []);

  const transferMut = useMutation({
    mutationFn: (blockCode) => api.post('/custody/transfer-to-block', { blockCode: `BLK-${blockCode}` }),
    onSuccess: (res) => {
      toast.success(res?.message || 'Ўтказилди');
      qc.invalidateQueries({ queryKey: ['custody-mine'] });
      setShowConfirm(false);
      setScannedCode(null);
      setManualCode('');
      setTimeout(() => navigate('/usta/materials'), 1200);
    },
    onError: (e) => toast.error(e?.message || 'Хато юз берди'),
  });

  const submitManual = (e) => {
    e?.preventDefault?.();
    const code = normalizeCode(manualCode);
    if (!code) return;
    setScannedCode(code);
    setShowConfirm(true);
  };

  const pasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setManualCode(text);
        toast.success('Буфердан олинди');
      }
    } catch {
      toast.error('Буферга кириш имконсиз');
    }
  };

  const closeConfirm = () => {
    setShowConfirm(false);
    setScannedCode(null);
    setManualCode('');
  };

  if (isLoading) {
    return (
      <PageWrapper title="QR сканерлаш" subtitle="Камера билан блок QR кодини сканерланг">
        <LoadingOverlay />
      </PageWrapper>
    );
  }

  if (materials.length === 0) {
    return (
      <PageWrapper title="QR сканерлаш">
        <EmptyState
          icon={Inbox}
          title="Сизда материал йўқ"
          description="Аввал омборчидан материал олинг, сўнг блок QR кодини сканерланг"
          action={
            <Button variant="secondary" onClick={() => navigate('/usta/materials')}>
              <ArrowLeft size={14} className="mr-1.5" />Менинг материалларим
            </Button>
          }
        />
      </PageWrapper>
    );
  }

  const totalQty = materials.reduce((s, m) => s + (m.quantity || 0), 0);

  return (
    <PageWrapper
      title="QR сканерлаш"
      subtitle={`${materials.length} турдаги материал (${totalQty} дона) — блокка ўтказиш учун QR кодни киритинг`}
    >
      {/* Materials preview */}
      <div className="card p-4 bg-blue-50 border-blue-200 mb-4">
        <p className="text-xs font-semibold text-blue-700 uppercase tracking-wide mb-2">Ҳозир сизда:</p>
        <div className="space-y-1">
          {materials.map((m) => (
            <div key={m._id} className="flex items-center justify-between text-sm">
              <span className="text-slate-800 font-medium truncate">
                {m.materialSnapshot?.name}
              </span>
              <span className="font-bold text-blue-700 shrink-0 ml-2">
                {m.quantity} {m.materialSnapshot?.unit}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* HTTPS / camera status banner */}
      <div className={`card p-3 mb-4 flex items-start gap-2.5 ${
        https ? 'bg-emerald-50 border-emerald-200' : 'bg-amber-50 border-amber-200'
      }`}>
        {https ? (
          <ShieldCheck size={16} className="text-emerald-600 mt-0.5 shrink-0" />
        ) : (
          <ShieldAlert size={16} className="text-amber-600 mt-0.5 shrink-0" />
        )}
        <div className="text-xs leading-relaxed">
          {https ? (
            <p className="text-emerald-800">
              <strong>HTTPS.</strong> Камера ишлаши мумкин. Пастдаги тугма орқали очинг.
            </p>
          ) : (
            <p className="text-amber-800">
              <strong>Камера фақат HTTPS орқали ишлайди.</strong> Қўлда киритишдан фойдаланинг —
              QR стенкердаги кодни (масалан: <code className="px-1 py-0.5 bg-amber-100 rounded font-mono font-bold">BLK-A3F9K2X1</code>) ёзиб ўтинг.
            </p>
          )}
        </div>
      </div>

      {/* Manual code entry — primary path */}
      <form onSubmit={submitManual} className="card p-5 mb-4">
        <label className="label flex items-center gap-2">
          <Keyboard size={14} className="text-slate-500" />
          Блок QR коди
        </label>
        <div className="flex gap-2">
          <input
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder="BLK-XXXXXXXX ёки фақат код"
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck="false"
            inputMode="text"
            className="input flex-1 font-mono text-base uppercase tracking-wider"
            style={{ textTransform: 'uppercase' }}
          />
          <button
            type="button"
            onClick={pasteFromClipboard}
            className="px-3 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
            title="Буфердан олиш"
          >
            <ClipboardPaste size={16} />
          </button>
          <Button type="submit" disabled={!normalizeCode(manualCode)}>
            Давом
          </Button>
        </div>
        <p className="text-[11px] text-slate-400 mt-2">
          QR стенкердаги кодни ёзинг ёки буфердан қўйинг. Катта-кичик ҳарф ва «BLK-» префикси автоматик тўғриланади.
        </p>
      </form>

      {/* Camera — secondary, optional */}
      {https && (
        <div className="card overflow-hidden">
          <button
            type="button"
            onClick={() => setShowCamera((v) => !v)}
            className="w-full px-4 py-3 flex items-center justify-between text-left bg-slate-50 hover:bg-slate-100 transition-colors"
          >
            <span className="flex items-center gap-2 text-sm font-semibold text-slate-700">
              <ScanLine size={15} className="text-slate-500" />
              Камера билан сканерлаш
            </span>
            {showCamera ? <ChevronUp size={15} className="text-slate-400" /> : <ChevronDown size={15} className="text-slate-400" />}
          </button>

          {showCamera && (
            <>
              <div className="relative bg-slate-900 aspect-square w-full max-w-md mx-auto">
                <div id="qr-reader" className="absolute inset-0 [&_video]:w-full [&_video]:h-full [&_video]:object-cover" />
                {!html5QrRef.current && !scannerError && (
                  <div className="absolute inset-0 flex items-center justify-center text-white/60">
                    <ScanLine size={48} className="animate-pulse" />
                  </div>
                )}
                {scannerError && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-slate-900/80">
                    <AlertTriangle size={32} className="text-amber-400 mb-2" />
                    <p className="text-sm text-white/80 mb-4 max-w-xs">{scannerError}</p>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => { setScannerError(null); startScanner(); }}
                    >
                      Қайта уриниш
                    </Button>
                  </div>
                )}
                <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                  <div className="w-60 h-60 border-2 border-white/70 rounded-2xl" />
                </div>
              </div>
              <div className="px-4 py-2 border-t border-slate-100 text-center">
                <p className="text-[11px] text-slate-400">QR кодни рамка ичига жойлаштиринг</p>
              </div>
            </>
          )}
        </div>
      )}

      {/* Confirm modal */}
      {showConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Ўтказишни тасдиқланг</h3>
              <button onClick={closeConfirm} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100">
                <X size={16} />
              </button>
            </div>
            <div className="px-6 py-5">
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 mb-4">
                <p className="text-xs text-emerald-700 font-semibold uppercase tracking-wide mb-1">Блок</p>
                <p className="font-mono font-bold text-emerald-900">BLK-{scannedCode}</p>
              </div>
              <p className="text-sm text-slate-600 mb-3">
                Қуйидаги материаллар блокка ўтказилади:
              </p>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {materials.map((m) => (
                  <div key={m._id} className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
                    <div className="flex items-center gap-2 min-w-0">
                      <Package size={14} className="text-slate-400 shrink-0" />
                      <span className="text-sm font-medium text-slate-800 truncate">
                        {m.materialSnapshot?.name}
                      </span>
                    </div>
                    <span className="font-bold text-blue-700 text-sm shrink-0 ml-2">
                      {m.quantity} {m.materialSnapshot?.unit}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/50 flex gap-2">
              <Button variant="secondary" className="flex-1" onClick={closeConfirm}>
                Бекор
              </Button>
              <Button
                className="flex-1"
                icon={<CheckCircle2 size={15} />}
                loading={transferMut.isPending}
                onClick={() => transferMut.mutate(scannedCode)}
              >
                Ҳа, ўтказиш
              </Button>
            </div>
          </div>
        </div>
      )}
    </PageWrapper>
  );
}
