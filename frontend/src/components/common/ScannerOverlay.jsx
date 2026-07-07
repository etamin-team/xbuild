import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { X, ScanLine, AlertTriangle, Camera } from 'lucide-react';
import { Button } from './Button';

const CLOSE_MS = 200; // matches --duration-scanner-close (slight buffer)

function explainError(err) {
  const msg = String(err?.message || err || '').toLowerCase();
  if (msg.includes('permission') || msg.includes('notallowed')) {
    return 'Камерага рухсат берилмади. Браузер созламаларидан камерани очинг.';
  }
  if (msg.includes('secure') || msg.includes('https') || msg.includes('insecure')) {
    return 'Камера фақат HTTPS орқали ишлайди. Қўлда киритишдан фойдаланинг.';
  }
  if (msg.includes('notfound') || msg.includes('requested device')) {
    return 'Камера топилмади.';
  }
  return 'Камерани ишга тушириб бўлмади. Қўлда киритиш режимини ишлатинг.';
}

/**
 * Full-screen camera scanner with animated open/close.
 *
 * Props:
 *   isOpen       — controlled by parent
 *   onClose      — called when user dismisses (X, backdrop click, or Esc)
 *   onScan       — called with the raw decoded string from the QR
 *   onError      — called with a human-readable error string (toast-friendly)
 *   hint         — optional helper text shown under the title
 *   readerId     — DOM id for the html5-qrcode mount node (default: 'qr-reader-scanner')
 */
export function ScannerOverlay({
  isOpen,
  onClose,
  onScan,
  onError,
  hint = 'QR кодни рамка ичига жойлаштиринг',
  readerId = 'qr-reader-scanner',
}) {
  const html5QrRef = useRef(null);
  const [error, setError] = useState(null);
  const [closing, setClosing] = useState(false);
  // Bumped by the retry button to force the scanner effect to re-run after a failure.
  const [retryKey, setRetryKey] = useState(0);

  // Keep latest callbacks in refs so the scanner effect below only runs on
  // isOpen/closing/readerId/retryKey changes — otherwise the parent's onScan prop
  // (a new function every render) would tear down and restart the camera.
  const onScanRef = useRef(onScan);
  const onErrorRef = useRef(onError);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onScanRef.current = onScan;
    onErrorRef.current = onError;
    onCloseRef.current = onClose;
  }, [onScan, onError, onClose]);

  // Mount the html5-qrcode instance while the overlay is open and not closing.
  useEffect(() => {
    if (!isOpen || closing) return;
    if (html5QrRef.current) return;

    const qr = new Html5Qrcode(readerId);
    html5QrRef.current = qr;

    qr.start(
      { facingMode: 'environment' },
      {
        fps: 15,
        qrbox: { width: 260, height: 260 },
        aspectRatio: 1.0,
        disableFlip: false,
        verbose: false,
        // videoConstraints.facingMode is what actually selects the rear camera
        // on the MediaStream. The first-arg facingMode only influences camera
        // selection; without this, some devices keep the front camera even
        // when the env-facing one exists.
        videoConstraints: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      },
      (decoded) => {
        // Stop the camera immediately on a successful decode, then play the
        // close animation before notifying the parent.
        qr.stop().catch(() => {});
        html5QrRef.current = null;
        if (closing) return;
        setClosing(true);
        setTimeout(() => {
          onScanRef.current?.(decoded);
        }, CLOSE_MS);
      },
      () => {}, // ignore per-frame decode failures
    ).catch((err) => {
      const msg = explainError(err);
      setError(msg);
      html5QrRef.current = null;
      onErrorRef.current?.(msg);
    });

    return () => {
      if (html5QrRef.current) {
        html5QrRef.current.stop().catch(() => {});
        html5QrRef.current = null;
      }
    };
  }, [isOpen, closing, readerId, retryKey]);

  // Esc to close.
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => { if (e.key === 'Escape') handleClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Lock body scroll while open.
  useEffect(() => {
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [isOpen]);

  const handleClose = () => {
    if (closing) return;
    setClosing(true);
    setTimeout(() => {
      onCloseRef.current?.();
      // Reset local state for next open.
      setClosing(false);
      setError(null);
      setRetryKey(0);
    }, CLOSE_MS);
  };

  const handleRetry = () => {
    setError(null);
    setRetryKey((k) => k + 1);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/95">
      {/* Top bar */}
      <div className="absolute top-0 inset-x-0 z-10 flex items-center justify-between p-4 sm:p-5">
        <div className="flex items-center gap-2 text-white">
          <div className="w-9 h-9 rounded-full bg-white/10 backdrop-blur flex items-center justify-center">
            <Camera size={16} />
          </div>
          <span className="text-sm font-semibold tracking-wide">QR сканер</span>
        </div>
        <button
          onClick={handleClose}
          className="w-11 h-11 rounded-full bg-white/10 backdrop-blur text-white hover:bg-white/20 transition-colors flex items-center justify-center"
          aria-label="Ёпиш"
        >
          <X size={20} />
        </button>
      </div>

      {/* Centered viewport */}
      <div className="absolute inset-0 flex flex-col items-center justify-center px-6">
        <div className="mb-5 text-center">
          <h2 className="text-white text-lg font-semibold flex items-center justify-center gap-2">
            <ScanLine size={18} />
            Блок QR кодини сканерланг
          </h2>
          <p className="text-white/60 text-sm mt-1">{hint}</p>
        </div>

        <div
          className={`relative w-full max-w-sm aspect-square rounded-3xl overflow-hidden bg-slate-900 border-2 border-white/15 shadow-2xl t-scanner-frame ${closing ? 'is-closing' : ''}`}
        >
          {/* Camera feed */}
          <div
            id={readerId}
            className="absolute inset-0 [&_video]:w-full [&_video]:h-full [&_video]:object-cover"
          />

          {/* Loading state */}
          {!error && !html5QrRef.current && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-white/60">
              <ScanLine size={42} className="animate-pulse mb-2" />
              <p className="text-xs">Камера ишга туширилмоқда…</p>
            </div>
          )}

          {/* Error state */}
          {error && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-slate-900/95">
              <AlertTriangle size={32} className="text-amber-400 mb-2" />
              <p className="text-sm text-white/80 mb-4 max-w-xs">{error}</p>
              <Button
                variant="secondary"
                size="sm"
                onClick={handleRetry}
              >
                Қайта уриниш
              </Button>
            </div>
          )}

          {/* Frame corners + scan line (only when scanning) */}
          {!error && (
            <>
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                <div className="relative w-60 h-60">
                  <div className="absolute top-0 left-0 w-7 h-7 border-l-2 border-t-2 border-white/80 rounded-tl-lg" />
                  <div className="absolute top-0 right-0 w-7 h-7 border-r-2 border-t-2 border-white/80 rounded-tr-lg" />
                  <div className="absolute bottom-0 left-0 w-7 h-7 border-l-2 border-b-2 border-white/80 rounded-bl-lg" />
                  <div className="absolute bottom-0 right-0 w-7 h-7 border-r-2 border-b-2 border-white/80 rounded-br-lg" />
                  <div className="t-scan-line" />
                </div>
              </div>
            </>
          )}
        </div>

        <p className="mt-5 text-[11px] text-white/50">
          Камерага рухсат берилмаган бўлса, браузер созламаларидан камерани очинг
        </p>
      </div>
    </div>
  );
}
