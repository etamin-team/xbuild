import { NavLink } from 'react-router-dom';
import { Package, Wrench, ClipboardList, QrCode, Table2 } from 'lucide-react';
import { cn } from '../../utils/cn';

const TABS = [
  { to: '/work-journal', label: 'Иш %', icon: Table2 },
  { to: '/usta/materials', label: 'Материаллар', icon: Package },
  { to: '/usta/equipment', label: 'Ускуналар', icon: Wrench },
  { to: '/usta/requests', label: 'Заявкалар', icon: ClipboardList },
  { to: '/usta/transfer', label: 'QR', icon: QrCode },
  { to: '/usta/smeta', label: 'Смета', icon: ClipboardList },
];

/** Mobile bottom tabs for usta role — one-thumb access to daily screens. */
export function UstaBottomNav() {
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-sm lg:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      aria-label="Уста меню"
    >
      <div className="mx-auto flex max-w-lg items-stretch justify-around px-1 pt-1 pb-1">
        {TABS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              cn(
                'flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-lg px-1 py-2 text-[11px] font-medium transition-colors',
                isActive
                  ? 'text-blue-700'
                  : 'text-slate-500 hover:text-slate-800',
              )
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={cn(
                    'flex h-8 w-8 items-center justify-center rounded-lg',
                    isActive ? 'bg-blue-50' : '',
                  )}
                >
                  <Icon size={18} strokeWidth={isActive ? 2.25 : 1.75} />
                </span>
                <span className="truncate max-w-full">{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
