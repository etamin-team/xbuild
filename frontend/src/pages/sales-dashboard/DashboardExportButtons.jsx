import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import * as XLSX from 'xlsx';
import { Download, FileSpreadsheet, ListChecks, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../api';
import { Button } from '../../components/common/Button';
import { formatCurrency, formatDate } from '../../utils/format';

const PAYMENT_TYPE_LABELS = {
  cash: 'Нақд',
  installment: 'Муддатли',
  mortgage: 'Ипотека',
  mixed: 'Аралаш',
};

const STATUS_LABELS = {
  active: 'Фаол',
  completed: 'Якунланган',
  cancelled: 'Бекор қилинган',
};

const fmtM = (n) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1_000 ? `${(n / 1_000).toFixed(0)}K` : String(n));

function safeFilename(stamp, label) {
  return `${label}_${stamp}.xlsx`.replace(/[\\/:*?"<>|]/g, '_');
}

function autoFitColumns(rows) {
  if (!rows.length) return [];
  return Object.keys(rows[0]).map((key) => {
    const maxLen = Math.max(key.length, ...rows.map((row) => String(row[key] ?? '').length));
    return { wch: Math.min(Math.max(maxLen + 2, 10), 50) };
  });
}

function sheetFromJson(wb, sheetName, rows) {
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = autoFitColumns(rows);
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
}

export function DashboardExportButtons({ apiConfig, dashboardData }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(null); // 'sales' | 'dashboard' | null

  const stamp = new Date().toISOString().slice(0, 16).replace('T', '_').replace(':', '-');

  // ── 1) Export the /sales-department/sales list ─────────────────
  const exportSales = async () => {
    setBusy('sales');
    try {
      const res = await api.get(`${apiConfig.salesApi}?limit=1000`);
      const sales = res?.data || [];
      if (!sales.length) {
        toast.error('Сотувлар топилмади');
        return;
      }

      const rows = sales.map((s) => ({
        'Шартнома':                 s.contractNumber || '',
        'Сана':                     s.createdAt ? formatDate(s.createdAt) : '',
        'Мижоз':                    s.clientId ? `${s.clientId.firstName || ''} ${s.clientId.lastName || ''}`.trim() : (s.clientName || ''),
        'Мижоз телефон':            s.clientId?.phone || s.clientPhone || '',
        'Объект':                   s.apartmentId?.projectId?.name || s.projectName || '',
        'Квартира':                 s.apartmentId?.apartmentNumber || s.apartmentNumber || '',
        'Сотув менежери':           s.salesManagerId ? `${s.salesManagerId.firstName || ''} ${s.salesManagerId.lastName || ''}`.trim() : '',
        'Тўлов тури':               PAYMENT_TYPE_LABELS[s.paymentType] || s.paymentType || '',
        'Умумий нарх':              s.totalPrice || 0,
        'Бошланғич тўлов':          s.initialPayment || 0,
        'Қолган қарз':              s.remainingAmount || 0,
        'Тўланган':                 (s.initialPayment || 0) + (s.paymentSchedule || []).reduce((a, b) => a + (Number(b.paidAmount) || 0), 0),
        'Муддатли ойлар':           s.installmentMonths || '',
        'Ҳолат':                    STATUS_LABELS[s.status] || s.status || '',
        'Изоҳ':                     s.notes || '',
      }));

      const wb = XLSX.utils.book_new();
      sheetFromJson(wb, 'Сотувлар', rows);

      // Optional second sheet with payment schedules
      const scheduleRows = [];
      sales.forEach((s) => {
        (s.paymentSchedule || []).forEach((p) => {
          scheduleRows.push({
            'Шартнома':    s.contractNumber || '',
            'Мижоз':       s.clientId ? `${s.clientId.firstName || ''} ${s.clientId.lastName || ''}`.trim() : '',
            'Ой':          p.month || p.date || '',
            'Сумма':       p.amount || 0,
            'Тўланган':    p.paidAmount || 0,
            'Муддати':     p.dueDate ? formatDate(p.dueDate) : '',
            'Тўланган сана': p.paidAt ? formatDate(p.paidAt) : '',
            'Ҳолат':       p.status || '',
          });
        });
      });
      if (scheduleRows.length) sheetFromJson(wb, 'Тўлов жадвали', scheduleRows);

      XLSX.writeFile(wb, safeFilename(stamp, 'sotuvlar'));
      toast.success(`${rows.length} та сотув экспорт қилинди`);
    } catch (e) {
      toast.error(e?.message || 'Экспортда хато');
    } finally {
      setBusy(null);
    }
  };

  // ── 2) Export the dashboard data as a multi-sheet workbook ───
  const exportDashboard = async () => {
    setBusy('dashboard');
    try {
      // Re-fetch the dashboard data fresh so the export isn't stale
      const [financeRes, projectsRes, sourceRes] = await Promise.all([
        api.get(apiConfig.financeDashboardApi).catch(() => ({ data: null })),
        api.get(`${apiConfig.projectsApi}${apiConfig.projectsFilterParams || '?limit=100'}`).catch(() => ({ data: null })),
        api.get(apiConfig.clientsSourceStatsApi).catch(() => ({ data: null })),
      ]);

      const fin      = financeRes?.data || {};
      const projects = projectsRes?.data || [];
      const src      = sourceRes?.data || {};
      const cashflow = apiConfig.cashflowEmbedded ? (fin.cashflow || []) : (dashboardData?.cashflow || []);
      const apt      = fin.apartmentStats || {};

      const wb = XLSX.utils.book_new();

      // KPI sheet
      const kpiRows = [
        { Кўрсаткич: 'Актив объектлар',            Қиймат: fin.activeProjects ?? 0 },
        { Кўрсаткич: 'Умумий даромад',              Қиймат: fin.totalRevenue ?? 0 },
        { Кўрсаткич: 'Умумий харажат',              Қиймат: fin.totalBudgetActual ?? 0 },
        { Кўрсаткич: 'Соф фойда',                  Қиймат: fin.grossProfit ?? 0 },
        { Кўрсаткич: 'ROI (%)',                    Қиймат: fin.roi ?? 0 },
        { Кўрсаткич: 'Дебиторлик',                 Қиймат: fin.totalDebt ?? 0 },
        { Кўрсаткич: 'Жами квартиралар',           Қиймат: apt.total ?? 0 },
        { Кўрсаткич: 'Сотилган',                   Қиймат: apt.sold ?? 0 },
        { Кўрсаткич: 'Банд (бронь)',               Қиймат: apt.reserved ?? 0 },
        { Кўрсаткич: 'Бўш',                        Қиймат: apt.available ?? 0 },
        { Кўрсаткич: 'Блокланган',                 Қиймат: apt.blocked ?? 0 },
      ];
      sheetFromJson(wb, 'КПИ', kpiRows);

      // Cashflow sheet
      if (cashflow?.length) {
        const cfRows = cashflow.map((c) => ({
          Ой: c.month || c.label || '',
          Даромад: c.income ?? 0,
          Харажат: c.expense ?? 0,
          Сальдо: (c.income ?? 0) - (c.expense ?? 0),
        }));
        sheetFromJson(wb, 'Пул оқими', cfRows);
      }

      // Client source stats
      if (src?.stats?.length) {
        const srcRows = src.stats.map((s) => ({
          Манба:    s.label || s.source || '',
          Жами:     s.total ?? 0,
          Харидор:  s.buyers ?? 0,
          'Конверсия (%)': s.conversion ?? 0,
        }));
        sheetFromJson(wb, 'Мижозлар манбаи', srcRows);
      }

      // Projects
      if (projects.length) {
        const projRows = projects.map((p) => ({
          Объект:         p.name || '',
          Манзил:         p.address || '',
          Ҳолат:          p.status || '',
          'Режа бюджет':  p.budget?.planned ?? 0,
          'Амалий бюджет': p.budget?.actual ?? 0,
          'Фойдаланиш %': p.budget?.planned > 0 ? Math.round((p.budget.actual / p.budget.planned) * 100) : 0,
          Қаватлар:       p.floors || 0,
          Квартиралар:    p.apartments || 0,
          'Бошланиш санаси': p.startDate ? formatDate(p.startDate) : '',
          'Тугаш санаси':   p.endDate ? formatDate(p.endDate) : '',
        }));
        sheetFromJson(wb, 'Объектлар', projRows);
      }

      const sheetCount = wb.SheetNames.length;
      XLSX.writeFile(wb, safeFilename(stamp, 'dashboard'));
      toast.success(`Дашборд экспорт қилинди (${sheetCount} та варақ)`);
    } catch (e) {
      toast.error(e?.message || 'Экспортда хато');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex items-center gap-2">
      <Button
        variant="secondary"
        size="sm"
        icon={busy === 'sales' ? <Loader2 size={14} className="animate-spin" /> : <ListChecks size={14} />}
        onClick={exportSales}
        disabled={busy !== null}
      >
        Сотувлар
      </Button>
      <Button
        size="sm"
        icon={busy === 'dashboard' ? <Loader2 size={14} className="animate-spin" /> : <FileSpreadsheet size={14} />}
        onClick={exportDashboard}
        disabled={busy !== null}
      >
        Дашборд
      </Button>
    </div>
  );
}
