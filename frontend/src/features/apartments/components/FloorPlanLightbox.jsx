import { useEffect, useRef, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { X, Images, ChevronLeft, ChevronRight } from 'lucide-react';

export function FloorPlanLightbox({ images, index, onIndexChange, onClose }) {
  const open = index !== null && Array.isArray(images) && images.length > 0;
  const safeIndex = open ? Math.min(Math.max(index, 0), images.length - 1) : 0;
  const total = images?.length || 0;
  const [imgKey, setImgKey] = useState(0);
  const thumbsRef = useRef(null);

  const goPrev = useCallback((e) => {
    e?.stopPropagation?.();
    if (total <= 1) return;
    onIndexChange((safeIndex - 1 + total) % total);
  }, [safeIndex, total, onIndexChange]);

  const goNext = useCallback((e) => {
    e?.stopPropagation?.();
    if (total <= 1) return;
    onIndexChange((safeIndex + 1) % total);
  }, [safeIndex, total, onIndexChange]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); goPrev(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); goNext(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, goPrev, goNext, onClose]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  useEffect(() => {
    if (open) setImgKey((k) => k + 1);
  }, [safeIndex, open]);

  useEffect(() => {
    if (!open || !thumbsRef.current) return;
    const node = thumbsRef.current.querySelector(`[data-thumb="${safeIndex}"]`);
    node?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [safeIndex, open]);

  if (!open) return null;

  const overlay = (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2147483647,
        width: '100vw',
        height: '100vh',
      }}
      className="flex flex-col bg-black/90 backdrop-blur-md animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="flex items-center justify-between px-5 py-4 text-white/90"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2">
          <Images size={16} className="text-white/70" />
          <span className="text-sm font-semibold tracking-wide">Қават режаси</span>
          <span className="ml-2 px-2 py-0.5 rounded-full bg-white/10 text-xs font-medium">
            {safeIndex + 1} / {total}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex items-center justify-center w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 transition-all"
          aria-label="Ёпиш"
        >
          <X size={18} />
        </button>
      </div>

      <div
        className="relative flex-1 flex items-center justify-center px-4 sm:px-12 select-none"
        onClick={onClose}
      >
        {total > 1 && (
          <button
            type="button"
            onClick={goPrev}
            className="absolute left-3 sm:left-6 top-1/2 -translate-y-1/2 flex items-center justify-center w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-white/10 hover:bg-white/20 text-white active:scale-95 transition-all"
            aria-label="Олдинги"
          >
            <ChevronLeft size={22} />
          </button>
        )}

        <img
          key={imgKey}
          src={images[safeIndex]}
          alt={`Floor plan ${safeIndex + 1}`}
          className="max-w-[92vw] max-h-[78vh] object-contain rounded-xl shadow-2xl animate-fade-in"
          onClick={(e) => e.stopPropagation()}
          draggable={false}
        />

        {total > 1 && (
          <button
            type="button"
            onClick={goNext}
            className="absolute right-3 sm:right-6 top-1/2 -translate-y-1/2 flex items-center justify-center w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-white/10 hover:bg-white/20 text-white active:scale-95 transition-all"
            aria-label="Кейинги"
          >
            <ChevronRight size={22} />
          </button>
        )}
      </div>

      {total > 1 && (
        <div
          className="px-4 pb-5 pt-2"
          onClick={(e) => e.stopPropagation()}
        >
          <div
            ref={thumbsRef}
            className="flex items-center gap-2 overflow-x-auto justify-start sm:justify-center pb-1 scrollbar-thin"
          >
            {images.map((img, idx) => (
              <button
                key={`${img}-${idx}`}
                type="button"
                data-thumb={idx}
                onClick={() => onIndexChange(idx)}
                className={`relative shrink-0 overflow-hidden rounded-lg border-2 transition-all ${
                  idx === safeIndex
                    ? 'border-white scale-105 shadow-lg'
                    : 'border-white/20 opacity-60 hover:opacity-100 hover:border-white/50'
                }`}
                aria-label={`Расм ${idx + 1}`}
              >
                <img src={img} alt={`thumb ${idx + 1}`} className="w-16 h-12 sm:w-20 sm:h-14 object-cover" draggable={false} />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  return createPortal(overlay, document.body);
}

