import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { cn } from '../../utils/cn';

/**
 * Searchable combobox — replaces <select> for any list that can grow long
 * (ustas, materials, warehouses, equipment, etc.).
 *
 * The menu is portaled to document.body so it stays an opaque layer above
 * tables and other page content (no see-through rows).
 *
 * Props:
 *   value, onChange   — controlled selection (string id)
 *   options           — array of items
 *   optionId          — (item) => string id  (default: item._id)
 *   optionLabel       — (item) => string     (required)
 *   optionSubLabel    — (item) => string     (optional, shown as secondary line)
 *   optionSearchText  — (item) => string     (optional, extra text used only for filtering)
 *   onQueryChange     — (query) => void      (optional, for server-side search)
 *   filterLocal       — if false, skip client filter (server already filtered)
 *   placeholder       — shown when nothing is selected
 *   searchPlaceholder — shown in the dropdown search input
 *   emptyMessage      — shown when no options match
 *   error             — error string (renders form-error)
 *   disabled, required
 *   className         — extra classes for the outer wrapper
 */
export function Combobox({
  value,
  onChange,
  options = [],
  optionId = (o) => o._id,
  optionLabel = (o) => o?.name ?? String(o ?? ''),
  optionSubLabel,
  optionSearchText,
  onQueryChange,
  filterLocal = true,
  placeholder = '— Танланг —',
  searchPlaceholder = 'Қидириш...',
  emptyMessage = 'Ҳеч нарса топилмади',
  error,
  disabled = false,
  required = false,
  className,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlighted, setHighlighted] = useState(0);
  const triggerRef = useRef(null);
  const dropdownRef = useRef(null);
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0, width: 0, openUp: false });
  const searchRef = useRef(null);
  const listRef = useRef(null);
  const reactId = useId();
  const listboxId = `combobox-${reactId}`;

  const filtered = useMemo(() => {
    if (!filterLocal) return options;
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => {
      const label = (optionLabel(opt) || '').toLowerCase();
      const sub = optionSubLabel ? (optionSubLabel(opt) || '').toLowerCase() : '';
      const extra = optionSearchText ? (optionSearchText(opt) || '').toLowerCase() : '';
      return label.includes(q) || sub.includes(q) || extra.includes(q);
    });
  }, [options, query, optionLabel, optionSubLabel, optionSearchText, filterLocal]);

  const selected = options.find((opt) => String(optionId(opt)) === String(value));
  const displayValue = selected ? optionLabel(selected) : '';

  const setQueryAndNotify = (next) => {
    setQuery(next);
    onQueryChange?.(next);
  };

  const openDropdown = () => {
    if (disabled) return;
    placeMenu();
    setOpen(true);
    setQueryAndNotify('');
    setHighlighted(0);
  };

  const closeDropdown = () => {
    if (!open) return;
    setOpen(false);
  };

  const selectOption = (opt) => {
    onChange?.(String(optionId(opt)));
    closeDropdown();
    requestAnimationFrame(() => triggerRef.current?.focus());
  };

  const clearSelection = (e) => {
    e.stopPropagation();
    onChange?.('');
  };

  const placeMenu = () => {
    const el = triggerRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const width = Math.min(Math.max(r.width, 320), window.innerWidth - 16);
    const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8));
    const gap = 6;
    const spaceBelow = window.innerHeight - r.bottom - 8;
    const openUp = spaceBelow < 220 && r.top > spaceBelow;
    const top = openUp ? r.top - gap : r.bottom + gap;
    setMenuPos({ top, left, width, openUp });
  };

  useLayoutEffect(() => {
    if (!open) return;
    placeMenu();
    const on = () => placeMenu();
    window.addEventListener('resize', on);
    window.addEventListener('scroll', on, true);
    return () => {
      window.removeEventListener('resize', on);
      window.removeEventListener('scroll', on, true);
    };
  }, [open, filtered.length, query]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (
        triggerRef.current?.contains(e.target) ||
        dropdownRef.current?.contains(e.target)
      ) return;
      closeDropdown();
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (open) {
      const t = setTimeout(() => searchRef.current?.focus(), 30);
      return () => clearTimeout(t);
    }
  }, [open]);

  useEffect(() => {
    setHighlighted(0);
  }, [query]);

  useEffect(() => {
    if (!listRef.current || !open) return;
    const item = listRef.current.children[highlighted];
    if (item) item.scrollIntoView({ block: 'nearest' });
  }, [highlighted, open]);

  const onTriggerKey = (e) => {
    if (disabled) return;
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
      e.preventDefault();
      open ? closeDropdown() : openDropdown();
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      closeDropdown();
    }
  };

  const onSearchKey = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlighted((i) => Math.min(i + 1, filtered.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlighted((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const opt = filtered[highlighted];
      if (opt) selectOption(opt);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeDropdown();
      triggerRef.current?.focus();
    } else if (e.key === 'Tab') {
      closeDropdown();
    }
  };

  const dropdown = open && menuPos.width > 0 ? (
    <div
      ref={dropdownRef}
      id={listboxId}
      role="listbox"
      style={{
        position: 'fixed',
        top: menuPos.top,
        left: menuPos.left,
        width: menuPos.width,
        transform: menuPos.openUp ? 'translateY(-100%)' : undefined,
        zIndex: 9999,
        backgroundColor: '#ffffff',
        opacity: 1,
        isolation: 'isolate',
      }}
      className="rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden"
    >
      <div className="p-2 border-b border-slate-100 bg-white">
        <div className="relative">
          <Search
            size={14}
            className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
          />
          <input
            ref={searchRef}
            type="text"
            value={query}
            onChange={(e) => setQueryAndNotify(e.target.value)}
            onKeyDown={onSearchKey}
            placeholder={searchPlaceholder}
            className="w-full pl-8 pr-3 py-1.5 text-sm rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent placeholder:text-slate-400"
          />
        </div>
      </div>

      <ul ref={listRef} className="max-h-64 overflow-y-auto py-1 bg-white">
        {filtered.length === 0 ? (
          <li className="flex flex-col items-center justify-center gap-2.5 px-4 py-10 text-center bg-white">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-50 ring-1 ring-slate-200">
              <Search size={18} className="text-slate-300" strokeWidth={1.75} />
            </div>
            <div>
              <p className="text-sm font-medium text-slate-600">{emptyMessage}</p>
              <p className="mt-1 text-xs text-slate-400">
                {options.length === 0
                  ? 'Рўйхат ҳозирча бўш'
                  : 'Қидирувни ўзгартириб кўринг'}
              </p>
            </div>
          </li>
        ) : (
          filtered.map((opt, idx) => {
            const id = optionId(opt);
            const isSelected = String(id) === String(value);
            const isHighlighted = idx === highlighted;
            return (
              <li
                key={id}
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setHighlighted(idx)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => selectOption(opt)}
                className={cn(
                  'px-3 py-2 text-sm cursor-pointer flex items-center justify-between gap-2',
                  isHighlighted ? 'bg-blue-50' : 'bg-white',
                  isSelected && 'font-semibold',
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className={cn('truncate', isSelected ? 'text-blue-700' : 'text-slate-800')}>
                    {optionLabel(opt)}
                  </div>
                  {optionSubLabel && (
                    <div className="text-xs text-slate-400 truncate">
                      {optionSubLabel(opt)}
                    </div>
                  )}
                </div>
                {isSelected && <Check size={14} className="text-blue-600 shrink-0" />}
              </li>
            );
          })
        )}
      </ul>

      {filtered.length > 0 && (
        <div className="px-3 py-1.5 border-t border-slate-100 text-[11px] text-slate-400 bg-slate-50 flex items-center justify-between">
          <span>{filtered.length} та</span>
        </div>
      )}
    </div>
  ) : null;

  return (
    <div className={cn('relative', className)}>
      <button
        ref={triggerRef}
        type="button"
        onClick={open ? closeDropdown : openDropdown}
        onKeyDown={onTriggerKey}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        className={cn(
          'input flex items-center justify-between gap-2 text-left cursor-pointer bg-white',
          'disabled:opacity-50 disabled:cursor-not-allowed',
          !displayValue && 'text-slate-400',
          error && 'border-red-400',
          open && 'ring-2 ring-blue-500 border-transparent',
        )}
      >
        <span className="truncate flex-1">
          {displayValue || placeholder}
          {required && !displayValue && <span className="text-red-500 ml-0.5">*</span>}
        </span>
        <div className="flex items-center gap-0.5 shrink-0">
          {displayValue && !disabled && (
            <span
              role="button"
              tabIndex={-1}
              aria-label="Тозалаш"
              onClick={clearSelection}
              className="p-0.5 rounded text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <X size={14} />
            </span>
          )}
          <ChevronDown
            size={14}
            className={cn('text-slate-400 transition-transform duration-150', open && 'rotate-180')}
          />
        </div>
      </button>

      {typeof document !== 'undefined' && dropdown ? createPortal(dropdown, document.body) : null}

      {error && <p className="form-error">{error}</p>}
    </div>
  );
}
