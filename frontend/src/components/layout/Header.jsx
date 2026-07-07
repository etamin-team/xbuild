import { useState, useRef, useEffect } from 'react';
import { Bell, Search, CheckCheck, AlertCircle, Info, CheckCircle, XCircle, Clock } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, NavLink } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { useUIStore } from '../../store/uiStore';
import { getInitials, formatDateTime } from '../../utils/format';
import api from '../../api';

const TYPE_ICON = {
  info:    { Icon: Info,        cls: 'text-blue-500 bg-blue-50'     },
  success: { Icon: CheckCircle, cls: 'text-emerald-500 bg-emerald-50' },
  warning: { Icon: AlertCircle, cls: 'text-amber-500 bg-amber-50'   },
  error:   { Icon: XCircle,     cls: 'text-red-500 bg-red-50'       },
};

export function Header({ title, subtitle, actions }) {
  const { user } = useAuthStore();
  const subscriptionDaysLeft = useAuthStore(s => s.subscriptionDaysLeft());
  const userId = user?._id || 'guest';
  const { toggleSidebar } = useUIStore();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const { data: unreadData } = useQuery({
    queryKey: ['notif-count', userId],
    queryFn: () => api.get('/notifications/unread-count'),
    select: r => r.data,
    refetchInterval: 30_000,
    enabled: !!user?._id,
  });

  const { data: notifications } = useQuery({
    queryKey: ['notif-dropdown', userId],
    queryFn: () => api.get('/notifications?limit=8'),
    select: r => r.data,
    enabled: open && !!user?._id,
  });

  const markAllMut = useMutation({
    mutationFn: () => api.put('/notifications/read-all'),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['notif-count', userId] });
      qc.invalidateQueries({ queryKey: ['notif-dropdown', userId] });
      qc.invalidateQueries({ queryKey: ['notifications', userId] });
    },
  });

  const markOneMut = useMutation({
    mutationFn: id => api.put(`/notifications/${id}/read`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['notif-count', userId] });
      qc.invalidateQueries({ queryKey: ['notif-dropdown', userId] });
      qc.invalidateQueries({ queryKey: ['notifications', userId] });
    },
  });

  const unreadCount = unreadData?.count || 0;

  return (
    <header className="bg-white border-b border-slate-200 px-5 py-3 md:py-0 flex flex-col md:flex-row md:items-center md:justify-between sticky top-0 z-30 min-h-16">
      <div className="flex items-center justify-between md:justify-start gap-4">
        <div className="min-w-0 flex-1">
          {title && <h1 className="text-base md:text-lg font-bold text-slate-900 leading-tight truncate">{title}</h1>}
          {subtitle && <p className="text-[11px] text-slate-400 mt-0.5 truncate">{subtitle}</p>}
        </div>
        {/* Mobile: actions inline with title on narrow screens */}
        <div className="md:hidden shrink-0">{actions}</div>
      </div>

      <div className="flex items-center gap-2 mt-2 md:mt-0">
        {/* Desktop: actions show in the row */}
        <div className="hidden md:block">{actions}</div>
        <div className="hidden md:flex items-center gap-2 bg-slate-100 rounded-lg px-3.5 py-2 w-48">
          <Search size={14} className="text-slate-400 shrink-0" />
          <input placeholder="Қидириш..." className="bg-transparent text-sm text-slate-700 placeholder:text-slate-400 outline-none w-full" />
        </div>

        {subscriptionDaysLeft !== null && subscriptionDaysLeft <= 14 && (
          <button
            onClick={() => navigate('/upgrade')}
            className={`hidden sm:flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-semibold transition-colors ${
              subscriptionDaysLeft === 0
                ? 'bg-red-600 hover:bg-red-700 text-white'
                : subscriptionDaysLeft <= 3
                ? 'bg-red-500 hover:bg-red-600 text-white'
                : subscriptionDaysLeft <= 7
                ? 'bg-orange-500 hover:bg-orange-600 text-white'
                : 'bg-amber-400 hover:bg-amber-500 text-amber-900'
            }`}
          >
            <Clock size={12} />
            {subscriptionDaysLeft === 0 ? 'Муддат тугади!' : `${subscriptionDaysLeft} кун қолди`}
          </button>
        )}

        <div className="relative" ref={ref}>
          <button
            onClick={() => setOpen(v => !v)}
            className="relative p-2 rounded-lg text-slate-500 hover:bg-slate-100 transition-colors"
          >
            <Bell size={18} />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-4.5 h-4.5 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center px-1 leading-none">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          {open && (
            <div className="absolute right-0 top-full mt-2 w-80 bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden z-50">
              <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
                <div>
                  <p className="text-sm font-bold text-slate-900">Хабарномалар</p>
                  {unreadCount > 0 && <p className="text-xs text-slate-400">{unreadCount} та ўқилмаган</p>}
                </div>
                {unreadCount > 0 && (
                  <button
                    onClick={() => markAllMut.mutate()}
                    className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium transition-colors"
                  >
                    <CheckCheck size={13} />
                    Барчасини ўқиш
                  </button>
                )}
              </div>

              <div className="max-h-80 overflow-y-auto">
                {!notifications?.length ? (
                  <div className="py-10 text-center">
                    <Bell size={28} className="mx-auto text-slate-200 mb-2" />
                    <p className="text-sm text-slate-400">Хабарнома йўқ</p>
                  </div>
                ) : (
                  notifications.map(n => {
                    const { Icon, cls } = TYPE_ICON[n.severity] || TYPE_ICON.info;
                    return (
                      <div
                        key={n._id}
                        onClick={() => { if (!n.isRead) markOneMut.mutate(n._id); }}
                        className={`flex gap-3 px-4 py-3 cursor-pointer hover:bg-slate-50 transition-colors border-b border-slate-50 last:border-0 ${!n.isRead ? 'bg-blue-50/50' : ''}`}
                      >
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${cls}`}>
                          <Icon size={14} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className={`text-xs leading-snug ${!n.isRead ? 'font-semibold text-slate-900' : 'text-slate-700'}`}>
                            {n.title}
                          </p>
                          {n.message && (
                            <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">{n.message}</p>
                          )}
                          {Array.isArray(n.data?.changes) && n.data.changes.length > 0 && (
                            <p className="text-[10px] text-slate-300 mt-0.5 line-clamp-2">
                              {n.data.changes.join('; ')}
                            </p>
                          )}
                          {(n.actorUserId || n.warehouseId) && (
                            <p className="text-[10px] text-slate-300 mt-0.5">
                              {n.actorUserId ? `${n.actorUserId.firstName} ${n.actorUserId.lastName}` : 'System'}
                              {n.warehouseId ? ` • ${n.warehouseId.name}` : ''}
                            </p>
                          )}
                          <p className="text-[10px] text-slate-300 mt-0.5">{formatDateTime(n.createdAt)}</p>
                        </div>
                        {!n.isRead && <div className="w-1.5 h-1.5 bg-blue-500 rounded-full shrink-0 mt-1.5" />}
                      </div>
                    );
                  })
                )}
              </div>

              <div className="border-t border-slate-100 px-4 py-2.5">
                <button
                  onClick={() => { setOpen(false); navigate('/notifications'); }}
                  className="w-full text-center text-xs text-blue-600 hover:text-blue-800 font-semibold transition-colors"
                >
                  Барча хабарномаларни кўриш →
                </button>
              </div>
            </div>
          )}
        </div>

        <NavLink to="/profile" className="w-8 h-8 rounded-full overflow-hidden shrink-0 ring-2 ring-slate-200 hover:ring-blue-400 transition-all">
          {user?.avatar
            ? <img src={user.avatar} alt="" className="w-full h-full object-cover" />
            : <div className="w-full h-full bg-blue-600 flex items-center justify-center">
                <span className="text-white text-xs font-bold">{getInitials(user?.firstName, user?.lastName)}</span>
              </div>
          }
        </NavLink>
      </div>
    </header>
  );
}
