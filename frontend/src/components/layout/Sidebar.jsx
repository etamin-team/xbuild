import { useState, useEffect, useCallback, memo } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Building2, Warehouse,
  BarChart3, Settings, ChevronRight, LogOut,
  ShoppingCart, Globe, X, UserCog, Wallet, HardHat, Calculator,
  PanelLeftClose, PanelLeftOpen,
} from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { useUIStore } from '../../store/uiStore';
import { disconnectSocket } from '../../socket';
import { getInitials } from '../../utils/format';
import { cn } from '../../utils/cn';
import { STANDALONE as STANDALONE_ROUTES, GROUPS as GROUP_ROUTES } from '../../config/navigation';
import { formatPlan } from '../../constants/plans';

const GROUP_ICONS = {
  construction: Building2,
  warehouse: Warehouse,
  crm: ShoppingCart,
  sales_department: ShoppingCart,
  cash: Wallet,
  hrm: UserCog,
  finance: BarChart3,
  buxgalteriya: Calculator,
  system: Settings,
  superadmin: Globe,
  usta: HardHat,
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
      <div
        role="tooltip"
        className="pointer-events-none absolute left-full top-1/2 z-[70] ml-2.5 -translate-y-1/2 translate-x-1 scale-[0.98]
                   opacity-0 transition-[opacity,transform] duration-150 ease-out delay-75
                   group-hover/tip:translate-x-0 group-hover/tip:scale-100 group-hover/tip:opacity-100
                   motion-reduce:transition-none"
      >
        <span className="block whitespace-nowrap rounded-md border border-slate-200 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white shadow-lg">
          {label}
        </span>
        <span className="absolute right-full top-1/2 -translate-y-1/2 border-[4px] border-transparent border-r-slate-900" />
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
      'flex h-10 w-full items-center rounded-lg text-sm font-medium select-none transition-colors duration-150',
      collapsed ? 'justify-center gap-0 px-0' : 'gap-3 px-3',
      isActive
        ? 'bg-blue-50 text-blue-700'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
    );

  return (
    <div className="flex flex-col h-full">

      <div className={cn(
        'flex h-16 shrink-0 items-center border-b border-slate-100 transition-[gap,padding] duration-[var(--duration-sidebar)] ease-[var(--ease-smooth-out)] motion-reduce:transition-none',
        collapsed ? 'justify-center px-1' : 'gap-3 px-4',
      )}>
        {onClose ? (
          <>
            <div className={cn(
              'flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg',
              tenant?.logo
                ? 'border border-slate-200 bg-white shadow-sm'
                : 'bg-blue-700 shadow-sm shadow-blue-200',
            )}>
              {tenant?.logo
                ? <img src={tenant.logo} alt={tenant?.name || 'Company logo'} className="h-full w-full object-contain" />
                : <Building2 size={18} className="text-white" />
              }
            </div>
            <div className="min-w-0 flex-1 overflow-hidden">
              <p className="truncate text-sm font-bold leading-tight tracking-tight text-slate-900">
                {tenant?.name || 'Build ERP'}
              </p>
              <p className="mt-0.5 truncate text-[11px] tracking-wide text-slate-400">
                {formatPlan(tenant?.subscription?.plan)}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть меню"
              className="ml-auto flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-700"
            >
              <X size={17} />
            </button>
          </>
        ) : collapsed ? (
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label="Развернуть меню"
            className={cn(
              'group/toggle relative flex shrink-0 items-center justify-center overflow-hidden rounded-lg',
              'transition-[width,height,box-shadow] duration-[var(--duration-sidebar)] ease-[var(--ease-smooth-out)] motion-reduce:transition-none',
              tenant?.logo
                ? 'border border-slate-200 bg-white shadow-sm hover:shadow-md'
                : 'bg-blue-700 shadow-sm shadow-blue-200 hover:shadow-md hover:brightness-110',
              'h-7 w-7',
            )}
          >
            {tenant?.logo
              ? <img src={tenant.logo} alt={tenant?.name || 'Company logo'} className="h-full w-full object-contain" />
              : <Building2 size={14} className="text-white" />
            }
            <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-slate-900/85 opacity-0 group-hover/toggle:opacity-100 transition-opacity duration-200 ease-[var(--ease-smooth-out)]">
              <PanelLeftOpen size={12} className="text-white" />
            </div>
          </button>
        ) : (
          <>
            <div className={cn(
              'flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg',
              tenant?.logo
                ? 'border border-slate-200 bg-white shadow-sm'
                : 'bg-blue-700 shadow-sm shadow-blue-200',
            )}>
              {tenant?.logo
                ? <img src={tenant.logo} alt={tenant?.name || 'Company logo'} className="h-full w-full object-contain" />
                : <Building2 size={18} className="text-white" />
              }
            </div>
            <div className="min-w-0 flex-1 overflow-hidden">
              <p className="truncate text-sm font-bold leading-tight tracking-tight text-slate-900">
                {tenant?.name || 'Build ERP'}
              </p>
              <p className="mt-0.5 truncate text-[11px] tracking-wide text-slate-400">
                {formatPlan(tenant?.subscription?.plan)}
              </p>
            </div>
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label="Свернуть меню"
              className="ml-auto flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-[color,background-color] duration-[var(--duration-sidebar-content)] ease-[var(--ease-smooth-out)] hover:bg-blue-50/60 hover:text-blue-600 motion-reduce:transition-none"
            >
              <PanelLeftClose size={16} />
            </button>
          </>
        )}
      </div>

      <nav
        aria-label="Основная навигация"
        className="flex-1 min-h-0 overflow-y-auto py-3 space-y-1 px-2 [&::-webkit-scrollbar]:w-0"
      >
        {STANDALONE.filter(childVisible).map(item => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              aria-label={collapsed ? item.label : undefined}
              className={({ isActive }) => linkCls({ isActive })}
            >
              <Icon size={18} className="shrink-0" />
              <span className={cn(
                'min-w-0 overflow-hidden whitespace-nowrap transition-[max-width,opacity,transform] duration-[var(--duration-sidebar-content)] ease-[var(--ease-smooth-out)] motion-reduce:transition-none',
                collapsed
                  ? 'pointer-events-none max-w-0 -translate-x-2 opacity-0'
                  : 'max-w-[11rem] translate-x-0 opacity-100 delay-75',
              )}>
                {item.label}
              </span>
            </NavLink>
          );
        })}

        <div className="h-px bg-slate-100 my-1.5 mx-1" />

        {visibleGroups.map(group => {
          const Icon = group.icon;
          const children = visibleChildren(group);
          const isOpen = open.has(group.id);
          const hasActive = children.some(c => pathname.startsWith(c.to));
          const childrenId = `sidebar-group-${group.id}`;

          return (
            <div key={group.id}>
              {group.disabled ? (
                <div
                  aria-disabled="true"
                  aria-label={`${group.label} — скоро`}
                  title="Скоро доступно"
                  className={cn(
                    'flex h-10 w-full items-center rounded-lg text-sm font-medium select-none opacity-40',
                    collapsed ? 'justify-center gap-0 px-0' : 'gap-3 px-3',
                  )}
                >
                  <Icon size={18} className="shrink-0 text-slate-400" />
                  <span className={cn(
                    'min-w-0 flex-1 overflow-hidden whitespace-nowrap text-left text-slate-400 transition-[max-width,opacity,transform] duration-[var(--duration-sidebar-content)] ease-[var(--ease-smooth-out)] motion-reduce:transition-none',
                    collapsed
                      ? 'max-w-0 -translate-x-2 opacity-0'
                      : 'max-w-[11rem] translate-x-0 opacity-100 delay-75',
                  )}>
                    {group.label}
                  </span>
                  <span className={cn(
                    'whitespace-nowrap rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-amber-600 transition-[opacity,transform] duration-[var(--duration-sidebar-content)] ease-[var(--ease-smooth-out)] motion-reduce:transition-none',
                    collapsed
                      ? 'scale-90 opacity-0'
                      : 'scale-100 opacity-100 delay-100',
                  )}>
                    Тез орада
                  </span>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => collapsed ? toggleSidebar() : onToggle(group.id)}
                    aria-label={collapsed ? group.label : undefined}
                    aria-expanded={collapsed ? undefined : isOpen}
                    aria-controls={childrenId}
                    className={cn(
                      'flex h-10 w-full items-center rounded-lg text-sm font-medium select-none transition-colors duration-150 motion-reduce:transition-none',
                      collapsed ? 'justify-center gap-0 px-0' : 'gap-3 px-3',
                      hasActive && !isOpen
                        ? 'bg-blue-50 text-blue-700'
                        : hasActive
                          ? 'bg-slate-100 text-slate-700'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                    )}
                  >
                    <Icon size={18} className="shrink-0" />
                    <span className={cn(
                      'min-w-0 flex-1 overflow-hidden whitespace-nowrap text-left transition-[max-width,opacity,transform] duration-[var(--duration-sidebar-content)] ease-[var(--ease-smooth-out)] motion-reduce:transition-none',
                      collapsed
                        ? 'pointer-events-none max-w-0 -translate-x-2 opacity-0'
                        : 'max-w-[11rem] translate-x-0 opacity-100 delay-75',
                    )}>
                      {group.label}
                    </span>
                    <ChevronRight
                      size={15}
                      className={cn(
                        'shrink-0 text-slate-400 transition-[opacity,transform] duration-[var(--duration-sidebar-content)] ease-[var(--ease-smooth-out)] motion-reduce:transition-none',
                        isOpen && 'rotate-90',
                        collapsed && 'pointer-events-none max-w-0 opacity-0',
                      )}
                    />
                  </button>

                  <div
                    id={childrenId}
                    aria-hidden={collapsed || !isOpen}
                    inert={collapsed || !isOpen}
                    className={cn(
                      'grid overflow-hidden transition-[grid-template-rows,opacity] duration-[var(--duration-sidebar-content)] ease-[var(--ease-smooth-out)] motion-reduce:transition-none',
                      collapsed || !isOpen
                        ? '[grid-template-rows:0fr] pointer-events-none opacity-0'
                        : '[grid-template-rows:1fr] opacity-100',
                    )}
                  >
                    <div className="min-h-0 overflow-hidden">
                      <div className={cn(
                        'mt-1 mb-1 ml-5 border-l border-slate-200 pl-2 transition-transform duration-[var(--duration-sidebar-content)] ease-[var(--ease-smooth-out)] motion-reduce:transition-none',
                        !isOpen && '-translate-y-1',
                      )}>
                        {children.map(child => (
                          <NavLink
                            key={child.to}
                            to={child.to}
                            className={({ isActive }) => cn(
                              'flex min-h-9 items-center rounded-md px-3 py-2 text-[13px] font-medium transition-colors duration-150 motion-reduce:transition-none',
                              isActive
                                ? 'bg-blue-50 text-blue-700'
                                : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800',
                            )}
                          >
                            <span className="truncate">{child.label}</span>
                          </NavLink>
                        ))}
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          );
        })}
      </nav>

      <div className="shrink-0 border-t border-slate-100 px-1.5 py-2">
        <div className={cn('flex items-center', collapsed ? 'justify-center' : 'gap-2.5 px-1')}>
          <Tip label={collapsed ? `${user?.firstName ?? ''} ${user?.lastName ?? ''} · Чиқиш учун профилга киринг` : `${user?.firstName ?? ''} ${user?.lastName ?? ''}`}>
            <NavLink
              to="/profile"
              aria-label="Профиль"
              className={cn(
                'block shrink-0 overflow-hidden rounded-full shadow-sm transition-[width,height,box-shadow] duration-[var(--duration-sidebar-content)] ease-[var(--ease-smooth-out)] motion-reduce:transition-none',
                collapsed ? 'h-8 w-8 hover:ring-2 hover:ring-blue-300' : 'h-8 w-8',
              )}
            >
              {user?.avatar
                ? <img src={user.avatar} alt="" className="h-full w-full object-cover" />
                : <div className="flex h-full w-full items-center justify-center bg-blue-700">
                  <span className="text-xs font-bold text-white">{getInitials(user?.firstName, user?.lastName)}</span>
                </div>
              }
            </NavLink>
          </Tip>

          <div className={cn(
            'min-w-0 flex-1 overflow-hidden transition-[max-width,opacity,transform] duration-[var(--duration-sidebar-content)] ease-[var(--ease-smooth-out)] motion-reduce:transition-none',
            collapsed
              ? 'pointer-events-none max-w-0 -translate-x-2 opacity-0'
              : 'max-w-[11rem] translate-x-0 opacity-100',
          )}>
            <p className="truncate text-xs font-semibold leading-tight text-slate-800">
              {user?.firstName} {user?.lastName}
            </p>
            <p className="mt-0.5 truncate text-[10px] capitalize text-slate-400">
              {user?.role?.replace(/_/g, ' ')}
            </p>
          </div>

          {!collapsed && (
            <Tip label="Чиқиш">
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Чиқиш"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-[color,background-color] duration-150 ease-[var(--ease-smooth-out)] hover:bg-red-50 hover:text-red-500 motion-reduce:transition-none"
              >
                <LogOut size={15} />
              </button>
            </Tip>
          )}
        </div>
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
          'fixed inset-0 bg-black/40 backdrop-blur-[2px] z-30 lg:hidden transition-opacity duration-[var(--duration-sidebar)] ease-[var(--ease-smooth-out)]',
          mobileSidebarOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none',
        )}
      />

      <aside className={cn(
        'hidden lg:flex fixed left-0 top-0 h-full flex-col z-40',
        'bg-white border-r border-slate-200',
        ready && 'transition-[width] duration-[var(--duration-sidebar)] ease-[var(--ease-smooth-out)] motion-reduce:transition-none',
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
        'transition-transform duration-[var(--duration-sidebar)] ease-[var(--ease-smooth-out)] motion-reduce:transition-none',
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
