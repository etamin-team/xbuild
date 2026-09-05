import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  Camera,
  Package,
  CheckCircle2,
  Keyboard,
  Inbox,
  ClipboardPaste,
  ShieldCheck,
  ShieldAlert,
  Ban,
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

async function confirmPendingRecords(pending) {
  const batches = new Set();
  const singles = [];
  for (const r of pending) {
    if (r.batchCode) batches.add(r.batchCode);
    else singles.push(r._id);
  }
  let n = 0;
  for (const batchCode of batches) {
    const res = await api.post('/custody/confirm-batch', { batchCode });
    n += res?.data?.confirmed ?? 0;
  }
  for (const id of singles) {
    await api.post(`/custody/${id}/confirm`);
    n += 1;
  }
  return n;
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
      const blocked = res?.data?.blockedCount || 0;
      const warnings = Array.isArray(res?.data?.qtyWarnings) ? res.data.qtyWarnings.filter(Boolean) : [];
      const msg = res?.message || 'Ўтказилди';
      if (blocked > 0) toast.success(msg, { duration: 5000 });
      else toast.success(msg);
      if (warnings.length) {
        toast(warnings.join('\n'), { duration: 8000, icon: '⚠️' });
      }
      qc.invalidateQueries({ queryKey: ['custody-mine'] });
      setShowConfirm(false);
      setScannedCode(null);
      setScannedFloor(null);
      setManualCode('');
      setTimeout(() => navigate('/usta/materials'), 1200);
    },
    onError: (e) => toast.error(e?.message || 'Хато юз берди'),
  });

  const confirmMut = useMutation({
    mutationFn: (id) => api.post(`/custody/${id}/confirm`),
    onSuccess: (res) => {
      toast.success(res?.message || 'Қабул қилинди');
      qc.invalidateQueries({ queryKey: ['custody-mine'] });
    },
    onError: (e) => toast.error(e?.message || 'Хато юз берди'),
  });

  const confirmAllMut = useMutation({
    mutationFn: (rows) => confirmPendingRecords(rows),
    onSuccess: (n) => {
      toast.success(`${n} та материал қабул қилинди`);
      qc.invalidateQueries({ queryKey: ['custody-mine'] });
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

  const totalQty = materials.reduce((s, m) => s + (m.quantity || 0), 0);
  const pendingConfirm = useMemo(
    () => materials.filter((m) => m.confirmationStatus === 'pending'),
    [materials],
  );
  const transferable = useMemo(
    () => materials.filter((m) => m.confirmationStatus !== 'pending'),
    [materials],
  );

  // Preview which lines will transfer when a floor QR is scanned.
  // Block mismatch is enforced on the server (frontend only has the QR code string).
  const { willTransfer, willBlock } = useMemo(() => {
    if (scannedFloor === null || scannedFloor === undefined) {
      return { willTransfer: transferable, willBlock: pendingConfirm };
    }
    const ok = [];
    const blocked = [...pendingConfirm];
    for (const m of transferable) {
      const intended = (m.transferredToFloor !== null && m.transferredToFloor !== undefined)
        ? Number(m.transferredToFloor)
        : null;
      if (intended !== null && intended !== scannedFloor) blocked.push(m);
      else ok.push(m);
    }
    return { willTransfer: ok, willBlock: blocked };
  }, [transferable, pendingConfirm, scannedFloor]);

  const pendingInModal = useMemo(
    () => willBlock.filter((m) => m.confirmationStatus === 'pending'),
    [willBlock],
  );

  const transferQty = useMemo(
    () => willTransfer.reduce((s, m) => s + (Number(m.quantity) || 0), 0),
    [willTransfer],
  );
  const remainQty = useMemo(
    () => willBlock.reduce((s, m) => s + (Number(m.quantity) || 0), 0),
    [willBlock],
  );
  /** Partial = some lines go to the block, some stay with usta */
  const isPartialTransfer = willTransfer.length > 0 && willBlock.length > 0;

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
        />
      </PageWrapper>
    );
  }

  return (
    <PageWrapper
      title="QR сканерлаш"
      subtitle={`${materials.length} турдаги материал (${totalQty} дона) — блок/қават QR кодини сканерланг`}
    >
      {/* Materials preview */}
      <div className="card p-4 bg-blue-50 border-blue-200 mb-4">
        <p className="text-xs font-semibold text-blue-700 uppercase tracking-wide mb-2">Ҳозир сизда:</p>
        <div className="space-y-1">
          {materials.map((m) => (
            <div key={m._id} className="flex items-center justify-between text-sm gap-2">
              <span className="text-slate-800 font-medium truncate">
                {m.materialSnapshot?.name}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                {m.confirmationStatus === 'pending' && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-semibold">
                    Тасдиқланг
                  </span>
                )}
                {(m.transferredToFloor !== null && m.transferredToFloor !== undefined) && (
                  <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 text-[10px] font-semibold">
                    {m.transferredToFloorLabel || floorLabelUz(m.transferredToFloor)}
                  </span>
                )}
                <span className="font-bold text-blue-700">
                  {m.quantity} {m.materialSnapshot?.unit}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {pendingConfirm.length > 0 && (
        <div className="card p-4 mb-4 bg-amber-50 border-amber-200">
          <div className="flex items-start gap-3 mb-3">
            <ShieldAlert size={18} className="text-amber-600 mt-0.5 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-amber-900">
                {pendingConfirm.length} та материал тасдиқланмаган
              </p>
              <p className="text-xs text-amber-800 mt-0.5">
                Блокка ўтказишдан олдин қабул қилганингизни шу ерда тасдиқланг.
              </p>
            </div>
          </div>
          <div className="space-y-2 mb-3">
            {pendingConfirm.map((m) => (
              <div
                key={m._id}
                className="flex flex-col gap-2 sm:flex-row sm:items-center p-3 rounded-xl bg-white/70 border border-amber-100"
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <Package size={14} className="text-amber-600 shrink-0" />
                  <span className="text-sm font-medium text-slate-800 truncate">
                    {m.materialSnapshot?.name}
                  </span>
                  <span className="text-sm font-bold text-blue-700 shrink-0">
                    {m.quantity} {m.materialSnapshot?.unit}
                  </span>
                </div>
                <Button
                  className="w-full sm:w-auto shrink-0"
                  size="xl"
                  icon={<CheckCircle2 size={20} />}
                  loading={confirmMut.isPending && confirmMut.variables === m._id}
                  disabled={confirmAllMut.isPending}
                  onClick={() => confirmMut.mutate(m._id)}
                >
                  Қабул қилдим
                </Button>
              </div>
            ))}
          </div>
          {pendingConfirm.length > 1 && (
            <Button
              className="w-full"
              size="xl"
              variant="success"
              icon={<CheckCircle2 size={20} />}
              loading={confirmAllMut.isPending}
              disabled={confirmMut.isPending}
              onClick={() => confirmAllMut.mutate(pendingConfirm)}
            >
              Барчасини қабул қилдим
            </Button>
          )}
        </div>
      )}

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
          <div className="text-base">Сканерлаш</div>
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
          QR стикердаги кодни ёзинг ёки буфердан қўйинг. Катта-кичик ҳарф ва «BLK-» префикси автоматик тўғриланади.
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
        title={isPartialTransfer ? 'Қисман ўтказиш' : 'Ўтказишни тасдиқланг'}
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={closeConfirm}>
              Бекор
            </Button>
            <Button
              icon={<CheckCircle2 size={15} />}
              loading={transferMut.isPending}
              disabled={willTransfer.length === 0}
              onClick={() => transferMut.mutate({ code: scannedCode, floor: scannedFloor })}
            >
              {isPartialTransfer
                ? `Қисман ўтказиш (${transferQty})`
                : 'Ҳа, ўтказиш'}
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

        {isPartialTransfer && (
          <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 mb-3">
            <p className="text-sm font-semibold text-indigo-900">
              Қисман ўтказиш
            </p>
            <p className="text-xs text-indigo-800 mt-1 leading-relaxed">
              {transferQty} дона ўтказилади ·{' '}
              <span className="font-semibold">{remainQty} дона сизда қолади</span>
              {' '}(бошқа қават ёки тасдиқланмаган).
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2 text-center">
              <div className="rounded-lg bg-white/70 border border-indigo-100 px-2 py-1.5">
                <p className="text-[10px] uppercase tracking-wide text-indigo-500 font-semibold">Ўтказилади</p>
                <p className="text-base font-bold text-emerald-700">{transferQty}</p>
              </div>
              <div className="rounded-lg bg-white/70 border border-indigo-100 px-2 py-1.5">
                <p className="text-[10px] uppercase tracking-wide text-indigo-500 font-semibold">Қолади</p>
                <p className="text-base font-bold text-amber-700">{remainQty}</p>
              </div>
            </div>
          </div>
        )}

        {willTransfer.length > 0 ? (
          <>
            <p className="text-sm text-slate-600 mb-3">
              {scannedFloor !== null
                ? `Қуйидаги материаллар ${floorLabelUz(scannedFloor)}га ўтказилади:`
                : 'Қуйидаги материаллар блокка ўтказилади:'}
            </p>
            <div className="space-y-2 max-h-48 overflow-y-auto mb-3">
              {willTransfer.map((m) => (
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
          </>
        ) : (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 mb-3 flex items-start gap-2">
            <Ban size={15} className="text-amber-600 mt-0.5 shrink-0" />
            <p className="text-sm text-amber-800">
              {pendingInModal.length > 0
                ? 'Аввал материал қабулини тасдиқланг — кейин ўтказиш мумкин.'
                : 'Бу қаватга мос материал йўқ. Бошқа қаватга мўлжалланган маҳсулотлар ўтказилмайди.'}
            </p>
          </div>
        )}

        {pendingInModal.length > 0 && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 mb-3">
            <p className="text-xs font-semibold text-amber-800 uppercase tracking-wide mb-2">
              Қабул қилиш керак · сизда қолади
            </p>
            <div className="space-y-2 mb-2">
              {pendingInModal.map((m) => (
                <div key={m._id} className="flex items-center justify-between text-sm gap-2">
                  <span className="text-amber-950 truncate">{m.materialSnapshot?.name}</span>
                  <span className="shrink-0 font-bold text-blue-700">
                    {m.quantity} {m.materialSnapshot?.unit}
                  </span>
                </div>
              ))}
            </div>
            <Button
              className="w-full"
              size="xl"
              icon={<CheckCircle2 size={20} />}
              loading={confirmAllMut.isPending}
              onClick={() => confirmAllMut.mutate(pendingInModal)}
            >
              Қабул қилдим
            </Button>
          </div>
        )}

        {willBlock.length > 0 && pendingInModal.length < willBlock.length && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
            <p className="text-xs font-semibold text-rose-700 uppercase tracking-wide mb-2 flex items-center gap-1.5">
              <Ban size={12} />
              Ўтказилмайди · сизда қолади
            </p>
            <div className="space-y-1.5">
              {willBlock
                .filter((m) => m.confirmationStatus !== 'pending')
                .map((m) => (
                  <div key={m._id} className="flex items-center justify-between text-sm gap-2">
                    <div className="min-w-0">
                      <span className="text-rose-900 truncate block">{m.materialSnapshot?.name}</span>
                      <span className="text-[11px] text-rose-600 font-medium">
                        {m.quantity} {m.materialSnapshot?.unit}
                        {' · '}
                        {m.transferredToFloorLabel || floorLabelUz(m.transferredToFloor)}
                      </span>
                    </div>
                    <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-rose-100 text-rose-700">
                      Қолади
                    </span>
                  </div>
                ))}
            </div>
          </div>
        )}
      </Modal>
    </PageWrapper>
  );
}
