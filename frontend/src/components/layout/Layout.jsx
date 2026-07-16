import { Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import { Menu } from 'lucide-react';
import { Sidebar } from './Sidebar';
import { UstaBottomNav } from './UstaBottomNav';
import { TrialBanner } from '../common/TrialBanner';
import { RouteAccess } from '../auth/RouteAccess';
import { PageContentSkeleton } from '../common/Skeleton';
import { useAuthStore } from '../../store/authStore';
import { useUIStore } from '../../store/uiStore';
import { cn } from '../../utils/cn';

export function Layout() {
  const { sidebarCollapsed, toggleMobileSidebar } = useUIStore();
  const isUsta = useAuthStore((s) => s.user?.role === 'usta');

  return (
    <div className="flex min-h-screen overflow-hidden bg-slate-50">
      <Sidebar />

      <div
        className={cn(
          'ml-0 flex flex-1 flex-col overflow-hidden',
          sidebarCollapsed ? 'lg:ml-[70px]' : 'lg:ml-[250px]',
        )}
      >
        <div className="flex h-14 shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-4 shadow-sm lg:hidden">
          <button
            onClick={toggleMobileSidebar}
            className="rounded-lg p-2 -ml-1 text-slate-600 transition-colors hover:bg-slate-100 active:bg-slate-200"
            aria-label="Меню"
          >
            <Menu size={20} />
          </button>
          <span className="text-sm font-semibold text-slate-800">Build ERP</span>
        </div>

        <TrialBanner />
        <main
          className={cn(
            'flex-1 overflow-y-auto',
            isUsta && 'pb-[calc(4.25rem+env(safe-area-inset-bottom,0px))] lg:pb-0',
          )}
        >
          <Suspense fallback={<div className="p-5"><PageContentSkeleton /></div>}>
            <RouteAccess>
              <Outlet />
            </RouteAccess>
          </Suspense>
        </main>
        {isUsta && <UstaBottomNav />}
      </div>
    </div>
  );
}
