import { Loader2 } from 'lucide-react';
import { cn } from '../../utils/cn';

export function Spinner({ size = 'md', className }) {
  const px = { sm: 14, md: 22, lg: 32 };
  return <Loader2 size={px[size]} className={cn('animate-spin text-blue-600', className)} />;
}

export function PageLoader() {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-slate-50">
      <div className="w-14 h-14 bg-blue-700 rounded-2xl flex items-center justify-center shadow-lg mb-4">
        <Spinner size="md" className="text-white" />
      </div>
      <p className="text-sm text-slate-500 font-medium">Yuklanmoqda...</p>
    </div>
  );
}

export function LoadingOverlay({ text = 'Yuklanmoqda...' }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 gap-3">
      <Spinner size="lg" />
      <p className="text-sm text-slate-400">{text}</p>
    </div>
  );
}

export function TableSkeleton({ rows = 5, cols = 5 }) {
  return (
    <tbody>
      {Array.from({ length: rows }).map((_, r) => (
        <tr key={r}>
          {Array.from({ length: cols }).map((_, c) => (
            <td key={c} className="px-4 py-3">
              <div className="h-4 bg-slate-100 rounded animate-pulse" style={{ width: `${60 + Math.random() * 40}%` }} />
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  );
}
