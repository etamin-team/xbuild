import { cn } from '../../utils/cn';

export function Input({ label, error, required, className, ...props }) {
  return (
    <div>
      {label && (
        <label className="block text-sm font-medium text-slate-700 mb-1.5">
          {label}{required && <span className="text-red-500 ml-0.5">*</span>}
        </label>
      )}
      <input
        className={cn('input', error && 'input-error', className)}
        {...props}
      />
      {error && <p className="form-error">{error}</p>}
    </div>
  );
}

/**
 * Native select with consistent chevron styling (via select.input CSS).
 * Pass `options={[]}` to show a disabled empty state.
 */
export function Select({
  label,
  error,
  required,
  children,
  className,
  options,
  placeholder = '— Танланг —',
  emptyLabel = 'Рўйхат бўш',
  valueKey = 'value',
  labelKey = 'label',
  ...props
}) {
  const hasOptionsArray = Array.isArray(options);
  const isEmpty = hasOptionsArray && options.length === 0;

  return (
    <div>
      {label && (
        <label className="block text-sm font-medium text-slate-700 mb-1.5">
          {label}{required && <span className="text-red-500 ml-0.5">*</span>}
        </label>
      )}
      <select
        className={cn('input', error && 'input-error', className)}
        disabled={props.disabled || isEmpty}
        {...props}
      >
        {isEmpty ? (
          <option value="">{emptyLabel}</option>
        ) : hasOptionsArray ? (
          <>
            {placeholder != null && (
              <option value="">{placeholder}</option>
            )}
            {options.map((opt) => {
              const val = typeof opt === 'object' ? opt[valueKey] : opt;
              const lab = typeof opt === 'object' ? opt[labelKey] : String(opt);
              return (
                <option key={String(val)} value={val}>
                  {lab}
                </option>
              );
            })}
          </>
        ) : (
          children
        )}
      </select>
      {isEmpty && (
        <p className="mt-1.5 text-xs text-slate-400">Ҳозирча танлаш учун маълумот йўқ</p>
      )}
      {error && <p className="form-error">{error}</p>}
    </div>
  );
}

export function Textarea({ label, error, required, className, ...props }) {
  return (
    <div>
      {label && (
        <label className="block text-sm font-medium text-slate-700 mb-1.5">
          {label}{required && <span className="text-red-500 ml-0.5">*</span>}
        </label>
      )}
      <textarea
        className={cn('input resize-none', error && 'input-error', className)}
        rows={3}
        {...props}
      />
      {error && <p className="form-error">{error}</p>}
    </div>
  );
}
