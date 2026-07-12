import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  Camera,
  Package,
  CheckCircle2,
  Keyboard,
  ArrowLeft,
  Inbox,
  ClipboardPaste,
  ShieldCheck,
  ShieldAlert,
} from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { LoadingOverlay } from '../../components/common/Spinner';
import { EmptyState } from '../../components/common/EmptyState';
import { Modal } from '../../components/common/Modal';
import { ScannerOverlay } from '../../components/common/ScannerOverlay';

function normalizeCode(raw) {
  if (!raw) return '';
  // If the input is a deep link like https://.../usta/transfer?code=BLK-XXX
  // (scanned with the phone's native camera app), pull the ?code= value out
  // before normalising. Falls through to plain text for manually-typed codes.
  const urlMatch = String(raw).match(/[?&]code=([^&]+)/);
  if (urlMatch) raw = decodeURIComponent(urlMatch[1]);
  // Strip BLK- prefix (case-insensitive), trim whitespace, uppercase
  return raw.trim().toUpperCase().replace(/^BLK-/, '').replace(/\s+/g, '');
}

// Parse a floor value into an integer (or null). Accepts a bare number.
function toFloor(val) {
  if (val === null || val === undefined || val === '') return null;
  const s = String(val).trim();
  if (!/^-?\d+$/.test(s)) return null;
  const n = parseInt(s, 10);
  return Number.isInteger(n) ? n : null;
}

// Extract an optional floor number from a scanned floor QR (deep link
// contains &floor=N). Bare typed codes never carry a floor.
function extractFloor(raw) {
  if (raw === null || raw === undefined) return null;
  const m = String(raw).match(/[?&]floor=([^&]+)/);
  return m ? toFloor(decodeURIComponent(m[1])) : null;
}

function floorLabelUz(n) {
  if (n === 0) return 'Тех. қават';
  if (n === -1) return 'Подвал';
  if (n <= -2) return n === -2 ? 'Паркинг' : `Паркинг-${Math.abs(n) - 1}`;
  return `${n}-қават`;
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

  const [searchParams, setSearchParams] = useSearchParams();
  const urlCode = searchParams.get('code') || '';
  const urlFloor = searchParams.get('floor');

  const [scannedCode, setScannedCode] = useState(null);
  const [scannedFloor, setScannedFloor] = useState(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const [showScanner, setShowScanner] = useState(false);
  const [manualCode, setManualCode] = useState(urlCode);

  const transferMut = useMutation({
    mutationFn: ({ code, floor }) => api.post('/custody/transfer-to-block', { blockCode: `BLK-${code}`, floor }),
    onSuccess: (res) => {
      toast.success(res?.message || 'Ўтказилди');
      qc.invalidateQueries({ queryKey: ['custody-mine'] });
      setShowConfirm(false);
      setScannedCode(null);
      setScannedFloor(null);
      setManualCode('');
      setTimeout(() => navigate('/usta/materials'), 1200);
    },
    onError: (e) => toast.error(e?.message || 'Хато юз берди'),
  });

  // Scanner decoded a QR — close the overlay (with its own animation), then open the confirm modal.
  const handleScan = (rawCode) => {
    const code = normalizeCode(rawCode);
    if (!code) {
      toast.error('QR код ўқилмади');
      return;
    }
    setShowScanner(false);
    setScannedCode(code);
    setScannedFloor(extractFloor(rawCode));
    setShowConfirm(true);
  };

  const handleScanError = (msg) => {
    // The overlay already shows the error inline; toast is a backup signal.
    toast.error(msg, { duration: 4000 });
  };

  const submitManual = (e) => {
    e?.preventDefault?.();
    const code = normalizeCode(manualCode);
    if (!code) return;
    setScannedCode(code);
    setScannedFloor(extractFloor(manualCode));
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
    setScannedFloor(null);
    setManualCode('');
    // Drop the deep-link ?code= once the user has acted on it, so refresh
    // doesn't keep reopening the confirm modal.
    if (urlCode) setSearchParams({}, { replace: true });
  };

  // Deep link from a phone camera scan: if we landed with ?code=XXX and
  // the user has materials in custody, jump straight to the confirm modal.
  useEffect(() => {
    if (!urlCode) return;
    if (isLoading) return;
    if (materials.length === 0) return;       // wait — empty-state UI is friendlier
    if (scannedCode || showConfirm) return;   // already handled this code
    const code = normalizeCode(urlCode);
    if (!code) return;
    setScannedCode(code);
    setScannedFloor(toFloor(urlFloor));
    setShowConfirm(true);
  }, [urlCode, urlFloor, isLoading, materials.length, scannedCode, showConfirm]);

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

      {/* Primary action: open full-screen scanner */}
      <button
        type="button"
        onClick={() => setShowScanner(true)}
        disabled={!https}
        className="w-full flex items-center justify-center gap-3 px-6 py-5 rounded-2xl bg-gradient-to-b from-blue-600 to-blue-700 text-white text-base font-semibold shadow-lg shadow-blue-700/20 hover:from-blue-700 hover:to-blue-800 active:scale-[0.99] transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none disabled:active:scale-100"
      >
        <div className="w-10 h-10 rounded-full bg-white/15 flex items-center justify-center">
          <Camera size={20} />
        </div>
        <div className="text-left">
          <div className="text-base">Skanerlаш</div>
          <div className="text-[11px] font-normal text-blue-100">
            {https ? 'Камера орқали QR кодни ўқиш' : 'Камера учун HTTPS керак'}
          </div>
        </div>
      </button>

      {/* HTTPS status row — only when there's a problem worth flagging */}
      {!https && (
        <div className="mt-3 card p-3 flex items-start gap-2.5 bg-amber-50 border-amber-200">
          <ShieldAlert size={16} className="text-amber-600 mt-0.5 shrink-0" />
          <p className="text-xs leading-relaxed text-amber-800">
            <strong>Камера фақат HTTPS орқали ишлайди.</strong> Пастда қўлда киритиш орқали давом этинг.
          </p>
        </div>
      )}
      {https && (
        <div className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
          <ShieldCheck size={12} className="text-emerald-500" />
          <span>HTTPS — камера тайёр</span>
        </div>
      )}

      {/* Manual code entry — fallback path */}
      <form onSubmit={submitManual} className="card p-5 mt-4">
        <label className="label flex items-center gap-2">
          <Keyboard size={14} className="text-slate-500" />
          Блок QR коди
        </label>
        <div className="flex flex-col xs:flex-row gap-2">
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

      {/* Full-screen scanner overlay */}
      <ScannerOverlay
        isOpen={showScanner}
        onClose={() => setShowScanner(false)}
        onScan={handleScan}
        onError={handleScanError}
      />

      {/* Confirm transfer modal (animated via common/Modal) */}
      <Modal
        isOpen={showConfirm}
        onClose={closeConfirm}
        title="Ўтказишни тасдиқланг"
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={closeConfirm}>
              Бекор
            </Button>
            <Button
              icon={<CheckCircle2 size={15} />}
              loading={transferMut.isPending}
              onClick={() => transferMut.mutate({ code: scannedCode, floor: scannedFloor })}
            >
              Ҳа, ўтказиш
            </Button>
          </>
        }
      >
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 mb-4">
          <p className="text-xs text-emerald-700 font-semibold uppercase tracking-wide mb-1">
            {scannedFloor !== null ? 'Блок · Қават' : 'Блок'}
          </p>
          <p className="font-mono font-bold text-emerald-900">
            BLK-{scannedCode}
            {scannedFloor !== null && (
              <span className="ml-2 px-2 py-0.5 rounded-md bg-emerald-600 text-white text-xs align-middle">
                {floorLabelUz(scannedFloor)}
              </span>
            )}
          </p>
        </div>
        <p className="text-sm text-slate-600 mb-3">
          {scannedFloor !== null
            ? `Қуйидаги материаллар ${floorLabelUz(scannedFloor)}га ўтказилади:`
            : 'Қуйидаги материаллар блокка ўтказилади:'}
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
      </Modal>
    </PageWrapper>
  );
}
