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

export function Select({ label, error, required, children, className, ...props }) {
  return (
    <div>
      {label && (
        <label className="block text-sm font-medium text-slate-700 mb-1.5">
          {label}{required && <span className="text-red-500 ml-0.5">*</span>}
        </label>
      )}
      <select
        className={cn('input cursor-pointer', error && 'input-error', className)}
        {...props}
      >
        {children}
      </select>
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
