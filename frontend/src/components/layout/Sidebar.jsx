import { useState, useEffect, useCallback, memo } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Building2, Warehouse,
  BarChart3, Settings, ChevronRight, LogOut,
  ShoppingCart, Globe, X, UserCog, Wallet, HardHat, ArrowRightLeft,
} from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { useUIStore } from '../../store/uiStore';
import { disconnectSocket } from '../../socket';
import { getInitials } from '../../utils/format';
import { cn } from '../../utils/cn';
import { STANDALONE as STANDALONE_ROUTES, GROUPS as GROUP_ROUTES } from '../../config/navigation';

const GROUP_ICONS = {
  construction: Building2,
  warehouse: Warehouse,
  crm: ShoppingCart,
  sales_department: ShoppingCart,
  cash: Wallet,
  hrm: UserCog,
  finance: BarChart3,
  system: Settings,
  superadmin: Globe,
  usta: HardHat,
  ombor: ArrowRightLeft,
};

const STANDALONE = STANDALONE_ROUTES.map((item) => ({
  ...item,
  icon: LayoutDashboard,
}));

const GROUPS = GROUP_ROUTES.map((group) => ({
  ...group,
  icon: GROUP_ICONS[group.id] || Settings,
}));

function Tip({ label, children }) {
  return (
    <div className="relative group/tip">
      {children}
      <div className="pointer-events-none absolute left-full top-1/2 -translate-y-1/2 ml-3 z-[70]
                      opacity-0 group-hover/tip:opacity-100 transition-opacity duration-150 delay-75">
        <span className="block bg-slate-800 border border-slate-700 text-slate-100 text-xs font-medium
                         px-2.5 py-1.5 rounded-lg whitespace-nowrap shadow-xl">
          {label}
        </span>
        <span className="absolute right-full top-1/2 -translate-y-1/2
                         border-[5px] border-transparent border-r-slate-800" />
      </div>
    </div>
  );
}

const SidebarContent = memo(function SidebarContent({ collapsed, onClose, pathname, open, onToggle }) {
  const { user, tenant, logout, hasRole, hasModule } = useAuthStore();
  const { toggleSidebar } = useUIStore();
  const navigate = useNavigate();

  const handleLogout = () => { disconnectSocket(); logout(); navigate('/login'); };

  const childVisible = (c) => {
    if (c.roles?.length && !hasRole(...c.roles)) return false;
    if (c.module && !hasModule(c.module)) return false;
    return true;
  };
  const visibleChildren = (g) => g.children.filter(childVisible);
  const visibleGroups = GROUPS.filter(g => visibleChildren(g).length > 0);

  const linkCls = ({ isActive }) =>
    cn(
      'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors duration-150 select-none w-full',
      isActive
        ? 'bg-blue-600 text-white shadow-sm shadow-blue-200'
        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100',
    );

  return (
    <div className="flex flex-col h-full">

      <div className={cn(
        'flex items-center shrink-0 border-b border-slate-100',
        collapsed ? 'flex-col gap-2 px-2 py-3' : 'flex-row gap-3 px-4 py-3.75',
      )}>
        <div className={cn(
          'flex items-center justify-center rounded-xl shrink-0 overflow-hidden',
          tenant?.logo
            ? 'bg-white border border-slate-200 shadow-sm'
            : 'bg-linear-to-br from-blue-500 to-blue-700 shadow-md shadow-blue-200',
          collapsed ? 'w-10 h-10' : 'w-9 h-9',
        )}>
          {tenant?.logo
            ? <img src={tenant.logo} alt="logo" className="w-full h-full object-contain" />
            : <Building2 size={collapsed ? 20 : 18} className="text-white" />
          }
        </div>

        {!collapsed && (
          <div className="flex-1 min-w-0">
            <p className="text-slate-900 text-sm font-bold leading-tight tracking-tight truncate">
              {tenant?.name || 'Build ERP'}
            </p>
            <p className="text-slate-400 text-[11px] capitalize tracking-wide mt-0.5 truncate">
              {tenant?.subscription?.plan || 'Enterprise'}
            </p>
          </div>
        )}

        {onClose ? (
          <button onClick={onClose}
            className={cn('text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors p-1.5',
              collapsed ? '' : 'ml-auto shrink-0')}>
            <X size={16} />
          </button>
        ) : (
          <button onClick={toggleSidebar}
            className={cn('text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors p-1.5',
              collapsed ? '' : 'ml-auto shrink-0')}>
            <ChevronRight size={15}
              className={cn('transition-transform duration-300', !collapsed && 'rotate-180')} />
          </button>
        )}
      </div>

      <nav className={cn(
        `flex-1 min-h-0 ${collapsed ? '' : 'overflow-y-auto'} py-2.5 space-y-px [&::-webkit-scrollbar]:w-0`,
        collapsed ? 'px-2' : 'px-2.5',
      )}>
        {STANDALONE.filter(childVisible).map(item => {
          const Icon = item.icon;
          return collapsed ? (
            <Tip key={item.to} label={item.label}>
              <NavLink to={item.to} className={({ isActive }) => cn(
                'flex items-center justify-center w-10 h-10 mx-auto rounded-xl transition-colors duration-150',
                isActive
                  ? 'bg-blue-600 text-white shadow-sm shadow-blue-200'
                  : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100',
              )}>
                <Icon size={19} />
              </NavLink>
            </Tip>
          ) : (
            <NavLink key={item.to} to={item.to} className={linkCls}>
              <Icon size={17} className="shrink-0" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          );
        })}

        <div className="h-px bg-slate-100 my-1.5 mx-1" />

        {visibleGroups.map(group => {
          const Icon = group.icon;
          const children = visibleChildren(group);
          const isOpen = open.has(group.id);
          const hasActive = children.some(c => pathname.startsWith(c.to));

          if (group.disabled) {
            if (collapsed) {
              return (
                <Tip key={group.id} label={`${group.label} — скоро`}>
                  <div className="flex items-center justify-center w-10 h-10 mx-auto rounded-xl opacity-35 cursor-not-allowed text-slate-400">
                    <Icon size={19} />
                  </div>
                </Tip>
              );
            }
            return (
              <div key={group.id}
                className="flex items-center gap-3 w-full px-3 py-2.5 rounded-xl text-sm font-medium select-none opacity-40 cursor-not-allowed"
                title="Скоро доступно"
              >
                <Icon size={17} className="shrink-0 text-slate-400" />
                <span className="flex-1 text-left truncate text-slate-400">{group.label}</span>
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-600 leading-none whitespace-nowrap">
                  Тез орада
                </span>
              </div>
            );
          }

          if (collapsed) {
            return (
              <Tip key={group.id} label={group.label}>
                <button
                  onClick={toggleSidebar}
                  className={cn(
                    'flex items-center justify-center w-10 h-10 mx-auto rounded-xl transition-colors duration-150',
                    hasActive
                      ? 'bg-blue-50 text-blue-600'
                      : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100',
                  )}
                >
                  <Icon size={19} />
                </button>
              </Tip>
            );
          }

          return (
            <div key={group.id}>
              <button
                onClick={() => onToggle(group.id)}
                className={cn(
                  'flex items-center gap-3 w-full px-3 py-2.5 rounded-xl text-sm font-medium transition-colors duration-150 select-none',
                  hasActive && !isOpen
                    ? 'text-blue-600 bg-blue-50'
                    : hasActive
                      ? 'text-slate-700 bg-slate-100/80'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100',
                )}
              >
                <Icon size={17} className="shrink-0" />
                <span className="flex-1 text-left truncate">{group.label}</span>
                <ChevronRight
                  size={14}
                  className={cn('shrink-0 text-slate-400 transition-transform duration-200', isOpen && 'rotate-90')}
                />
              </button>

              <div className={cn(
                'overflow-hidden transition-[max-height,opacity] duration-200 ease-in-out',
                isOpen ? 'max-h-200 opacity-100' : 'max-h-0 opacity-0',
              )}>
                <div className="mt-0.5 mb-1 ml-5">
                  {children.map((child, idx) => {
                    const isLast = idx === children.length - 1;
                    return (
                      <div key={child.to} className="relative pl-4">
                        <div
                          className="absolute left-0 top-0 w-px pointer-events-none"
                          style={{ height: isLast ? '50%' : '100%', background: 'rgba(148,163,184,0.35)' }}
                        />
                        <div
                          className="absolute left-0 h-px w-4 pointer-events-none"
                          style={{ top: '50%', background: 'rgba(148,163,184,0.35)' }}
                        />
                        <NavLink
                          to={child.to}
                          className={({ isActive }) => cn(
                            'flex items-center px-3 py-2 rounded-lg text-[13px] font-medium transition-colors duration-150',
                            isActive
                              ? 'text-blue-600 bg-blue-50'
                              : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100',
                          )}
                        >
                          {child.label}
                        </NavLink>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })}
      </nav>

      <div className={cn(
        'border-t border-slate-100 shrink-0',
        collapsed ? 'p-2 flex flex-col items-center gap-2' : 'p-3',
      )}>
        {collapsed ? (
          <>
            <Tip label={`${user?.firstName ?? ''} ${user?.lastName ?? ''}`}>
              <NavLink to="/profile" className="block w-9 h-9 rounded-full overflow-hidden shadow-sm shrink-0">
                {user?.avatar
                  ? <img src={user.avatar} alt="" className="w-full h-full object-cover" />
                  : <div className="w-full h-full bg-linear-to-br from-blue-500 to-blue-700 flex items-center justify-center">
                    <span className="text-white text-xs font-bold">{getInitials(user?.firstName, user?.lastName)}</span>
                  </div>
                }
              </NavLink>
            </Tip>
            <Tip label="Чиқиш">
              <button onClick={handleLogout}
                className="w-9 h-9 flex items-center justify-center text-slate-400 hover:text-red-500
                           hover:bg-red-50 rounded-xl transition-colors">
                <LogOut size={16} />
              </button>
            </Tip>
          </>
        ) : (
          <div className="flex items-center gap-2.5 px-1">
            <NavLink to="/profile" className="w-8 h-8 rounded-full overflow-hidden shrink-0 shadow-sm">
              {user?.avatar
                ? <img src={user.avatar} alt="" className="w-full h-full object-cover" />
                : <div className="w-full h-full bg-linear-to-br from-blue-500 to-blue-700 flex items-center justify-center">
                  <span className="text-white text-xs font-bold">{getInitials(user?.firstName, user?.lastName)}</span>
                </div>
              }
            </NavLink>
            <div className="flex-1 min-w-0">
              <p className="text-slate-800 text-xs font-semibold truncate leading-tight">
                {user?.firstName} {user?.lastName}
              </p>
              <p className="text-slate-400 text-[10px] capitalize truncate mt-0.5">
                {user?.role?.replace(/_/g, ' ')}
              </p>
            </div>
            <button onClick={handleLogout}
              className="text-slate-400 hover:text-red-500 hover:bg-red-50 p-1.5 rounded-lg transition-colors shrink-0"
              title="Чиқиш">
              <LogOut size={14} />
            </button>
          </div>
        )}
      </div>

    </div>
  );
});

export function Sidebar() {
  const { sidebarCollapsed, mobileSidebarOpen, closeMobileSidebar } = useUIStore();
  const location = useLocation();

  const [ready, setReady] = useState(false);
  useEffect(() => { setReady(true); }, []);

  const [open, setOpen] = useState(() => {
    const s = new Set();
    GROUPS.forEach(g => {
      if (g.children.some(c => location.pathname.startsWith(c.to))) s.add(g.id);
    });
    return s;
  });

  const toggleGroup = useCallback((id) => {
    setOpen(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }, []);

  useEffect(() => {
    if (mobileSidebarOpen) closeMobileSidebar();

    setOpen(prev => {
      const activeGroup = GROUPS.find(g => g.children.some(c => location.pathname.startsWith(c.to)));
      if (!activeGroup || prev.has(activeGroup.id)) return prev;
      const next = new Set(prev);
      next.add(activeGroup.id);
      return next;
    });
  }, [location.pathname]);

  return (
    <>
      <div
        onClick={closeMobileSidebar}
        aria-hidden="true"
        className={cn(
          'fixed inset-0 bg-black/40 backdrop-blur-[2px] z-30 lg:hidden transition-opacity duration-300',
          mobileSidebarOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none',
        )}
      />

      <aside className={cn(
        'hidden lg:flex fixed left-0 top-0 h-full flex-col z-40',
        'bg-white border-r border-slate-200',
        ready && 'transition-[width] duration-300 ease-in-out',
        sidebarCollapsed ? 'w-17.5' : 'w-62.5',
      )}>
        <SidebarContent
          collapsed={sidebarCollapsed}
          pathname={location.pathname}
          open={open}
          onToggle={toggleGroup}
        />
      </aside>

      <aside className={cn(
        'lg:hidden fixed left-0 top-0 h-full flex flex-col z-40',
        'w-65 bg-white border-r border-slate-200 shadow-xl',
        'transition-transform duration-300 ease-in-out',
        mobileSidebarOpen ? 'translate-x-0' : '-translate-x-full',
      )}>
        <SidebarContent
          collapsed={false}
          onClose={closeMobileSidebar}
          pathname={location.pathname}
          open={open}
          onToggle={toggleGroup}
        />
      </aside>
    </>
  );
}
