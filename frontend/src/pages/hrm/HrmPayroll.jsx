import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Wallet, Check, CreditCard, RefreshCw, CheckSquare,
  ChevronDown, ChevronUp, Settings2, Download,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import api from '../../api';
import { Button } from '../../components/common/Button';
import { StatusBadge } from '../../components/common/Badge';
import { EmptyState } from '../../components/common/EmptyState';
import { LoadingOverlay } from '../../components/common/Spinner';
import { TableCardSkeleton } from '../../components/common/Skeleton';
import { formatCurrency } from '../../utils/format';
import { useNotify } from '../../hooks/useNotify';
import { useAuthStore } from '../../store/authStore';

const STATUS_LABELS = { draft: 'Қоралама', approved: 'Тасдиқланди', paid: 'Тўланди' };
const STATUS_COLORS = { draft: 'gray', approved: 'blue', paid: 'green' };

function getCurrentPeriod() {
  return new Date().toISOString().slice(0, 7);
}

function PayrollRow({ r, canManage, onApprove, onPay }) {
  const [open, setOpen] = useState(false);
  const deductions = (r.items || []).filter(i => i.type === 'deduction');
  const earnings   = (r.items || []).filter(i => i.type === 'earning');
  const totalEarnings   = earnings.reduce((s, i) => s + (i.amount || 0), 0);
  const totalDeductions = deductions.reduce((s, i) => s + (i.amount || 0), 0);

  return (
    <>
      <tr
        className="hover:bg-slate-50 dark:hover:bg-slate-800/30 cursor-pointer"
        onClick={() => setOpen(o => !o)}
      >
        <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
          {r.employeeId?.lastName} {r.employeeId?.firstName}
          {r.employeeId?.employeeCode && (
            <span className="ml-1 text-xs text-slate-400">{r.employeeId.employeeCode}</span>
          )}
        </td>
        <td className="px-4 py-3 text-slate-600 dark:text-slate-400 hidden md:table-cell">
          {r.employeeId?.position || '—'}
        </td>
        <td className="px-4 py-3 text-right text-slate-700 dark:text-slate-300 hidden sm:table-cell">
          {formatCurrency(r.baseSalary)}
        </td>
        <td className="px-4 py-3 text-right hidden lg:table-cell">
          {totalEarnings > 0
            ? <span className="text-green-600 dark:text-green-400 font-medium">+{formatCurrency(totalEarnings)}</span>
            : <span className="text-slate-400">—</span>
          }
        </td>
        <td className="px-4 py-3 text-right hidden lg:table-cell">
          {totalDeductions > 0
            ? <span className="text-red-500 font-medium">−{formatCurrency(totalDeductions)}</span>
            : <span className="text-slate-400">—</span>
          }
        </td>
        <td className="px-4 py-3 text-right text-slate-700 dark:text-slate-300 hidden sm:table-cell">
          {formatCurrency(r.grossSalary)}
        </td>
        <td className="px-4 py-3 text-right font-semibold text-green-600 dark:text-green-400">
          {formatCurrency(r.netSalary)}
        </td>
        <td className="px-4 py-3">
          <StatusBadge color={STATUS_COLORS[r.status]}>{STATUS_LABELS[r.status] || r.status}</StatusBadge>
        </td>
        {canManage && (
          <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
            <div className="flex justify-center gap-2">
              {r.status === 'draft' && (
                <button
                  onClick={() => onApprove(r._id)}
                  className="p-1.5 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded-lg transition-colors"
                  title="Тасдиқлаш"
                >
                  <Check className="w-4 h-4" />
                </button>
              )}
              {r.status === 'approved' && (
                <button
                  onClick={() => onPay(r._id)}
                  className="p-1.5 text-green-600 hover:bg-green-50 dark:hover:bg-green-900/30 rounded-lg transition-colors"
                  title="Тўлов қилинди"
                >
                  <CreditCard className="w-4 h-4" />
                </button>
              )}
            </div>
          </td>
        )}
        <td className="px-3 py-3 text-slate-400">
          {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </td>
      </tr>

      {open && (
        <tr className="bg-blue-50/40 dark:bg-blue-900/10">
          <td colSpan={10} className="px-6 py-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-sm">
              <div>
                <div className="font-semibold text-slate-700 dark:text-slate-300 mb-2">Даромадлар</div>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs border-b border-slate-200 dark:border-slate-700 pb-1 mb-1">
                    <span className="text-slate-500">Асосий маош:</span>
                    <span className="font-medium">{formatCurrency(r.baseSalary)}</span>
                  </div>
                  {earnings.map((item, i) => (
                    <div key={i} className="flex justify-between text-xs">
                      <span className="text-slate-500">{item.label}:</span>
                      <span className="font-medium text-green-600">+{formatCurrency(item.amount)}</span>
                    </div>
                  ))}
                  <div className="flex justify-between text-xs border-t border-slate-200 dark:border-slate-700 pt-1 mt-1 font-semibold">
                    <span>Брутто:</span>
                    <span>{formatCurrency(r.grossSalary)}</span>
                  </div>
                </div>
              </div>

              <div>
                <div className="font-semibold text-slate-700 dark:text-slate-300 mb-2">Ушламалар</div>
                {deductions.length > 0 ? (
                  <div className="space-y-1">
                    {deductions.map((item, i) => (
                      <div key={i} className="flex justify-between text-xs">
                        <span className="text-slate-500">{item.label}:</span>
                        <span className="font-medium text-red-500">−{formatCurrency(item.amount)}</span>
                      </div>
                    ))}
                    <div className="flex justify-between text-xs border-t border-slate-200 dark:border-slate-700 pt-1 mt-1 font-bold">
                      <span className="text-slate-700 dark:text-slate-300">Нетто маош:</span>
                      <span className="text-green-600 dark:text-green-400">{formatCurrency(r.netSalary)}</span>
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-slate-400">Ушламалар йўқ</div>
                )}
                {(r.daysWorked > 0 || r.overtimeHours > 0) && (
                  <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-700 space-y-1 text-xs">
                    {r.daysWorked > 0 && (
                      <div className="flex justify-between">
                        <span className="text-slate-500">Иш кунлари:</span>
                        <span>{r.daysWorked} кун</span>
                      </div>
                    )}
                    {r.daysAbsent > 0 && (
                      <div className="flex justify-between">
                        <span className="text-slate-500">Қолди:</span>
                        <span className="text-red-500">{r.daysAbsent} кун</span>
                      </div>
                    )}
                    {r.overtimeHours > 0 && (
                      <div className="flex justify-between">
                        <span className="text-slate-500">Ортиқча иш:</span>
                        <span className="text-amber-600">{r.overtimeHours} соат</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

function GeneratePanel({ period, onClose, onGenerate, loading }) {
  const [includeTaxes,    setTaxes]    = useState(true);
  const [prorateSalary,   setProrate]  = useState(true);
  const [includeOvertime, setOvertime] = useState(true);

  return (
    <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-5 shadow-lg w-80">
      <div className="flex items-center justify-between mb-4">
        <span className="font-semibold text-slate-800 dark:text-slate-200">Маош яратиш: {period}</span>
        <button onClick={onClose} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 text-lg leading-none">×</button>
      </div>

      <div className="space-y-3 mb-5">
        <label className="flex items-center gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={prorateSalary}
            onChange={e => setProrate(e.target.checked)}
            className="w-4 h-4 accent-blue-600"
          />
          <div>
            <div className="text-sm font-medium text-slate-700 dark:text-slate-300">Давомат бўйича пропорция</div>
            <div className="text-xs text-slate-400">Иш кунлари асосида маошни ҳисоблайди</div>
          </div>
        </label>

        <label className="flex items-center gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={includeOvertime}
            onChange={e => setOvertime(e.target.checked)}
            className="w-4 h-4 accent-blue-600"
          />
          <div>
            <div className="text-sm font-medium text-slate-700 dark:text-slate-300">Ортиқча иш вақти (1.5×)</div>
            <div className="text-xs text-slate-400">Давомат рекорддаги overtime соатлари</div>
          </div>
        </label>

        <label className="flex items-center gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={includeTaxes}
            onChange={e => setTaxes(e.target.checked)}
            className="w-4 h-4 accent-blue-600"
          />
          <div>
            <div className="text-sm font-medium text-slate-700 dark:text-slate-300">Солиқлар (ИНПС 8% + 12%)</div>
            <div className="text-xs text-slate-400">Инсон хуқуқларини ижтимоий таъминот ва даромад солиғи</div>
          </div>
        </label>
      </div>

      <Button
        onClick={() => onGenerate({ includeTaxes, prorateSalary, includeOvertime })}
        loading={loading}
        className="w-full"
        icon={RefreshCw}
      >
        Маош яратиш
      </Button>
    </div>
  );
}

export default function HrmPayroll() {
  const qc     = useQueryClient();
  const notify = useNotify();
  const { hasRole } = useAuthStore();
  const canManage = hasRole('admin', 'super_admin', 'accountant');

  const [period, setPeriod]       = useState(getCurrentPeriod());
  const [statusFilter, setStatus] = useState('');
  const [showGenPanel, setGenPanel] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['hrm-payroll', period, statusFilter],
    queryFn: () => api.get('/hrm/payroll', { params: { period, status: statusFilter, limit: 200 } }),
    select: r => r.data?.data || r.data || [],
  });
  const records = data || [];

  const draftCount    = records.filter(r => r.status === 'draft').length;
  const approvedCount = records.filter(r => r.status === 'approved').length;

  const generateMut = useMutation({
    mutationFn: (opts) => api.post('/hrm/payroll/generate', { period, ...opts }),
    onSuccess: r => {
      qc.invalidateQueries({ queryKey: ['hrm-payroll'] });
      notify.success(r.data?.message || 'Маош яратилди');
      setGenPanel(false);
    },
    onError: e => notify.error(e.response?.data?.message || e.message || 'Хато'),
  });

  const bulkApproveMut = useMutation({
    mutationFn: () => api.post('/hrm/payroll/bulk-approve', { period }),
    onSuccess: r => {
      qc.invalidateQueries({ queryKey: ['hrm-payroll'] });
      notify.success(r.data?.message || 'Тасдиқланди');
    },
    onError: e => notify.error(e.response?.data?.message || e.message || 'Хато'),
  });

  const bulkPayMut = useMutation({
    mutationFn: () => api.post('/hrm/payroll/bulk-pay', { period }),
    onSuccess: r => {
      qc.invalidateQueries({ queryKey: ['hrm-payroll'] });
      notify.success(r.data?.message || 'Тўланди');
    },
    onError: e => notify.error(e.response?.data?.message || e.message || 'Хато'),
  });

  const approveMut = useMutation({
    mutationFn: id => api.post(`/hrm/payroll/${id}/approve`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['hrm-payroll'] }); notify.success('Тасдиқланди'); },
    onError: e => notify.error(e.response?.data?.message || e.message || 'Хато'),
  });

  const payMut = useMutation({
    mutationFn: id => api.post(`/hrm/payroll/${id}/pay`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['hrm-payroll'] }); notify.success('Тўланди'); },
    onError: e => notify.error(e.response?.data?.message || e.message || 'Хато'),
  });

  const totalNet   = records.reduce((s, r) => s + (r.netSalary   || 0), 0);
  const totalGross = records.reduce((s, r) => s + (r.grossSalary || 0), 0);
  const totalDed   = records.reduce((s, r) => s + (r.totalDeductions || 0), 0);

  const exportExcel = async () => {
    try {
      const res = await api.get('/hrm/payroll/export', { params: { period } });
      const rows = res.data?.data || res.data || [];
      const sheetData = rows.map((r, i) => ({
        '№': i + 1,
        'Ходим': `${r.employeeId?.lastName || ''} ${r.employeeId?.firstName || ''}`.trim(),
        'Лавозим': r.employeeId?.position || '',
        'Давр': r.period,
        'Базавий маош': r.baseSalary || 0,
        'Брутто': r.grossSalary || 0,
        'Ушламалар': r.totalDeductions || 0,
        'Нетто маош': r.netSalary || 0,
        'Иш кунлари': r.daysWorked || 0,
        'Ортиқча иш (соат)': r.overtimeHours || 0,
        'Ҳолат': STATUS_LABELS[r.status] || r.status,
      }));
      const ws = XLSX.utils.json_to_sheet(sheetData);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Маош');
      XLSX.writeFile(wb, `payroll_${period}.xlsx`);
    } catch {
      notify.error('Экспорт хатоси');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3 items-center">
        <div className="flex items-center gap-2">
          <label className="text-sm text-slate-600 dark:text-slate-400">Давр:</label>
          <input
            type="month"
            value={period}
            onChange={e => setPeriod(e.target.value)}
            className="px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <select
          value={statusFilter}
          onChange={e => setStatus(e.target.value)}
          className="px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm focus:outline-none"
        >
          <option value="">Барча ҳолатлар</option>
          {Object.entries(STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>

        {records.length > 0 && (
          <Button onClick={exportExcel} size="sm" variant="secondary" icon={<Download size={14} />}>
            Excel
          </Button>
        )}

        {canManage && (
          <div className="flex flex-wrap gap-2 items-center">
            <div className="relative">
              <Button
                onClick={() => setGenPanel(p => !p)}
                size="sm"
                variant="secondary"
                icon={showGenPanel ? Settings2 : RefreshCw}
              >
                Маош яратиш
              </Button>
              {showGenPanel && (
                <div className="absolute top-full left-0 mt-2 z-30">
                  <GeneratePanel
                    period={period}
                    loading={generateMut.isPending}
                    onClose={() => setGenPanel(false)}
                    onGenerate={opts => generateMut.mutate(opts)}
                  />
                </div>
              )}
            </div>

            {draftCount > 0 && (
              <Button
                onClick={() => bulkApproveMut.mutate()}
                loading={bulkApproveMut.isPending}
                size="sm"
                variant="secondary"
                icon={CheckSquare}
              >
                Барчасини тасдиқлаш ({draftCount})
              </Button>
            )}

            {approvedCount > 0 && (
              <Button
                onClick={() => bulkPayMut.mutate()}
                loading={bulkPayMut.isPending}
                size="sm"
                icon={CreditCard}
              >
                Барчасига тўлов ({approvedCount})
              </Button>
            )}
          </div>
        )}
      </div>

      {records.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-4">
            <div className="text-xs text-slate-500 mb-1">Ходимлар</div>
            <div className="text-2xl font-bold text-slate-900 dark:text-slate-100">{records.length}</div>
            <div className="text-xs text-slate-400 mt-1">
              Тасдиқ: {approvedCount} · Тўланди: {records.filter(r => r.status === 'paid').length}
            </div>
          </div>
          <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-4">
            <div className="text-xs text-slate-500 mb-1">Жами брутто</div>
            <div className="text-lg font-bold text-slate-900 dark:text-slate-100">{formatCurrency(totalGross)}</div>
          </div>
          <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-4">
            <div className="text-xs text-slate-500 mb-1">Ушламалар</div>
            <div className="text-lg font-bold text-red-500">−{formatCurrency(totalDed)}</div>
            <div className="text-xs text-slate-400 mt-1">ИНПС + солиқ</div>
          </div>
          <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-4">
            <div className="text-xs text-slate-500 mb-1">Жами нетто</div>
            <div className="text-lg font-bold text-green-600 dark:text-green-400">{formatCurrency(totalNet)}</div>
          </div>
        </div>
      )}

      {isLoading ? <TableCardSkeleton rows={6} cols={6} /> : records.length === 0 ? (
        <EmptyState
          icon={Wallet}
          title="Маош маълумотлари йўқ"
          description={
            canManage
              ? '"Маош яратиш" тугмасини босиб танланган давр учун маош яратинг'
              : 'Танланган давр учун маош маълумотлари йўқ'
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/50">
              <tr>
                <th className="px-4 py-3 text-left font-medium text-slate-500">Ходим</th>
                <th className="px-4 py-3 text-left font-medium text-slate-500 hidden md:table-cell">Лавозим</th>
                <th className="px-4 py-3 text-right font-medium text-slate-500 hidden sm:table-cell">Базавий</th>
                <th className="px-4 py-3 text-right font-medium text-slate-500 hidden lg:table-cell">Даромад+</th>
                <th className="px-4 py-3 text-right font-medium text-slate-500 hidden lg:table-cell">Ушлама−</th>
                <th className="px-4 py-3 text-right font-medium text-slate-500 hidden sm:table-cell">Брутто</th>
                <th className="px-4 py-3 text-right font-medium text-slate-500">Нетто</th>
                <th className="px-4 py-3 text-left font-medium text-slate-500">Ҳолат</th>
                {canManage && <th className="px-4 py-3 text-center font-medium text-slate-500">Амал</th>}
                <th className="px-3 py-3 w-8" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {records.map(r => (
                <PayrollRow
                  key={r._id}
                  r={r}
                  canManage={canManage}
                  onApprove={id => approveMut.mutate(id)}
                  onPay={id => payMut.mutate(id)}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
