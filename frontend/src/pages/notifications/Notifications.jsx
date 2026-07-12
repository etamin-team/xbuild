import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck, AlertCircle, Info, CheckCircle, XCircle } from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { EmptyState } from '../../components/common/EmptyState';
import { PageSkeleton } from '../../components/common/Skeleton';
import { formatDateTime } from '../../utils/format';
import { useNotify } from '../../hooks/useNotify';
import { useAuthStore } from '../../store/authStore';

const SEVERITY_ICON = {
  info: { Icon: Info, cls: 'text-blue-500 bg-blue-50' },
  success: { Icon: CheckCircle, cls: 'text-emerald-500 bg-emerald-50' },
  warning: { Icon: AlertCircle, cls: 'text-amber-500 bg-amber-50' },
  error: { Icon: XCircle, cls: 'text-red-500 bg-red-50' },
};

export default function Notifications() {
  const qc = useQueryClient();
  const notify = useNotify();
  const userId = useAuthStore((s) => s.user?._id || 'guest');

  const { data, isLoading } = useQuery({
    queryKey: ['notifications', userId],
    queryFn: () => api.get('/notifications?limit=50'),
    select: (r) => r.data,
    enabled: userId !== 'guest',
  });

  const markAllMut = useMutation({
    mutationFn: () => api.put('/notifications/read-all'),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['notifications', userId] });
      qc.invalidateQueries({ queryKey: ['notif-count', userId] });
      qc.invalidateQueries({ queryKey: ['notif-dropdown', userId] });
      notify.success('Барча хабарномалар ўқилди');
    },
  });

  const markOneMut = useMutation({
    mutationFn: (id) => api.put(`/notifications/${id}/read`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['notifications', userId] });
      qc.invalidateQueries({ queryKey: ['notif-count', userId] });
      qc.invalidateQueries({ queryKey: ['notif-dropdown', userId] });
    },
  });

  const unread = (data || []).filter((item) => !item.isRead).length;

  return (
    <PageWrapper
      title="Билдиришномалар"
      subtitle="Фойдаланувчига тегишли янги ва ўқилган хабарлар"
      actions={unread > 0 ? (
        <Button variant="secondary" icon={<CheckCheck size={15} />} onClick={() => markAllMut.mutate()}>
          Барчасини ўқиш
        </Button>
      ) : null}
    >
      {isLoading ? (
        <PageSkeleton filters={false} body="list" rows={6} />
      ) : !data?.length ? (
        <EmptyState
          icon={Bell}
          title="Билдиришномалар йўқ"
          description="Янги хабарлар бу ерда кўринади"
        />
      ) : (
        <div className="card divide-y divide-slate-100">
          {data.map((item) => {
            const { Icon, cls } = SEVERITY_ICON[item.severity] || SEVERITY_ICON.info;
            return (
              <div
                key={item._id}
                onClick={() => !item.isRead && markOneMut.mutate(item._id)}
                className={`flex gap-4 p-4 transition-colors cursor-pointer hover:bg-slate-50 ${!item.isRead ? 'bg-blue-50/40' : ''}`}
              >
                <div className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${cls}`}>
                  <Icon size={16} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className={`text-sm ${!item.isRead ? 'font-semibold text-slate-900' : 'text-slate-700'}`}>{item.title}</p>
                  {item.message && <p className="text-xs text-slate-500 mt-0.5 whitespace-pre-wrap">{item.message}</p>}
                  {Array.isArray(item.data?.changes) && item.data.changes.length > 0 && (
                    <div className="mt-2 space-y-1">
                      {item.data.changes.map((change, index) => (
                        <p key={`${item._id}-${index}`} className="text-[11px] text-slate-600 bg-slate-50 rounded-md px-2 py-1">
                          {change}
                        </p>
                      ))}
                    </div>
                  )}
                  {(item.actorUserId || item.warehouseId) && (
                    <p className="text-[11px] text-slate-400 mt-1">
                      {item.actorUserId ? `${item.actorUserId.firstName} ${item.actorUserId.lastName}` : 'System'}
                      {item.warehouseId ? ` • ${item.warehouseId.name}` : ''}
                    </p>
                  )}
                  <p className="text-xs text-slate-400 mt-1">{formatDateTime(item.createdAt)}</p>
                </div>
                {!item.isRead && <div className="w-2 h-2 bg-blue-500 rounded-full shrink-0 mt-1.5" />}
              </div>
            );
          })}
        </div>
      )}
    </PageWrapper>
  );
}
