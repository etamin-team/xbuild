import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import {
  Plus, Calendar, Clock, CheckCircle2, XCircle,
  Pencil, Trash2, ChevronLeft, ChevronRight,
  Users, LayoutGrid, List,
} from 'lucide-react';
import api from '../../api';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { Badge } from '../../components/common/Badge';
import { EmptyState } from '../../components/common/EmptyState';
import { TableCardSkeleton } from '../../components/common/Skeleton';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { useNotify } from '../../hooks/useNotify';
import { useConfirm } from '../../hooks/useConfirm';

const MONTHS = [
  'Январ', 'Феврал', 'Март', 'Апрел', 'Май', 'Июн',
  'Июл', 'Август', 'Сентябр', 'Октябр', 'Ноябр', 'Декабр',
];
const WEEK_DAYS = ['Дш', 'Сш', 'Чш', 'Пш', 'Жм', 'Шб', 'Як'];

const STATUS_LABELS = {
  present: 'Келди', absent: 'Келмади', half_day: 'Ярим кун',
  holiday: 'Байрам', leave: 'Таътил', remote: 'Масофадан',
};
const STATUS_COLORS = {
  present: 'green', absent: 'red', half_day: 'yellow',
  holiday: 'gray',  leave: 'blue', remote: 'purple',
};

const CELL_BG = {
  present:  'bg-green-500',
  absent:   'bg-red-400',
  half_day: 'bg-yellow-400',
  holiday:  'bg-slate-400',
  leave:    'bg-blue-400',
  remote:   'bg-purple-400',
};
const CELL_TEXT = {
  present:  'text-green-700 dark:text-green-300 bg-green-50 dark:bg-green-900/30',
  absent:   'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-900/30',
  half_day: 'text-yellow-700 dark:text-yellow-300 bg-yellow-50 dark:bg-yellow-900/30',
  holiday:  'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-700/50',
  leave:    'text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-900/30',
  remote:   'text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-900/30',
};

function parseMonth(m) {
  const [y, mo] = m.split('-').map(Number);
  return { year: y, month: mo };
}
function prevMonth(m) {
  const { year, month } = parseMonth(m);
  const d = new Date(year, month - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function nextMonth(m) {
  const { year, month } = parseMonth(m);
  const d = new Date(year, month, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function monthLabel(m) {
  const { year, month } = parseMonth(m);
  return `${MONTHS[month - 1]} ${year}`;
}
function daysInMonth(y, m) {
  return new Date(y, m, 0).getDate();
}
function firstDayOffset(y, m) {
  const d = new Date(y, m - 1, 1).getDay();
  return d === 0 ? 6 : d - 1;
}
function toISO(y, m, d) {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
function isWeekend(y, mo, d) {
  const day = new Date(y, mo - 1, d).getDay();
  return day === 0 || day === 6;
}
function formatTime(t) { return t || '—'; }

function CalendarGrid({ month, records, onDayClick, onEdit, onDelete }) {
  const { year, month: mo } = parseMonth(month);
  const totalDays  = daysInMonth(year, mo);
  const offset     = firstDayOffset(year, mo);
  const today      = new Date().toISOString().slice(0, 10);

  const byDate = useMemo(() => {
    const m = {};
    records.forEach(r => {
      const key = new Date(r.date).toISOString().slice(0, 10);
      if (!m[key]) m[key] = [];
      m[key].push(r);
    });
    return m;
  }, [records]);

  const cells = [];
  for (let i = 0; i < offset; i++) cells.push(null);
  for (let d = 1; d <= totalDays; d++) cells.push(d);

  return (
    <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
      <div className="grid grid-cols-7 border-b border-slate-100 dark:border-slate-700">
        {WEEK_DAYS.map((wd, i) => (
          <div
            key={wd}
            className={`py-2.5 text-center text-xs font-semibold tracking-wide
              ${i >= 5 ? 'text-red-400' : 'text-slate-400 dark:text-slate-500'}`}
          >
            {wd}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7">
        {cells.map((day, idx) => {
          if (!day) {
            return (
              <div key={`e-${idx}`}
                className="min-h-20 border-b border-r border-slate-50 dark:border-slate-700/50 bg-slate-50/40 dark:bg-slate-900/20" />
            );
          }
          const dateStr = toISO(year, mo, day);
          const dayRecords = byDate[dateStr] || [];
          const weekend = isWeekend(year, mo, day);
          const isToday = dateStr === today;

          return (
            <div
              key={day}
              onClick={() => onDayClick(dateStr)}
              className={`min-h-20 border-b border-r border-slate-100 dark:border-slate-700/50
                p-1.5 cursor-pointer transition-colors group
                ${weekend ? 'bg-slate-50/60 dark:bg-slate-900/30' : 'hover:bg-blue-50/40 dark:hover:bg-blue-900/10'}`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className={`w-6 h-6 flex items-center justify-center rounded-full text-xs font-semibold
                  ${isToday
                    ? 'bg-blue-600 text-white'
                    : weekend
                    ? 'text-red-400'
                    : 'text-slate-600 dark:text-slate-400'
                  }`}>
                  {day}
                </span>
                {dayRecords.length > 0 && (
                  <span className="opacity-0 group-hover:opacity-100 transition-opacity">
                    <Plus className="w-3 h-3 text-slate-400" />
                  </span>
                )}
              </div>

              <div className="space-y-0.5">
                {dayRecords.slice(0, 3).map(r => (
                  <div
                    key={r._id}
                    onClick={e => { e.stopPropagation(); onEdit(r); }}
                    className={`flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium
                      leading-tight truncate cursor-pointer ${CELL_TEXT[r.status]}`}
                    title={`${r.employeeId?.lastName} ${r.employeeId?.firstName} — ${STATUS_LABELS[r.status]}`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${CELL_BG[r.status]}`} />
                    <span className="truncate">
                      {r.employeeId?.lastName} {r.employeeId?.firstName?.[0]}.
                    </span>
                  </div>
                ))}
                {dayRecords.length > 3 && (
                  <div className="text-[10px] text-slate-400 pl-1">+{dayRecords.length - 3} та</div>
                )}
                {dayRecords.length === 0 && !weekend && (
                  <div className="opacity-0 group-hover:opacity-100 text-[10px] text-slate-300 dark:text-slate-600 pl-1">
                    Қўшиш
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-3 px-4 py-3 border-t border-slate-100 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/20">
        {Object.entries(STATUS_LABELS).map(([k, v]) => (
          <div key={k} className="flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-full ${CELL_BG[k]}`} />
            <span className="text-xs text-slate-500 dark:text-slate-400">{v}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function HrmAttendancePage({ employees: propEmployees = [] }) {
  const qc      = useQueryClient();
  const notify  = useNotify();
  const confirm = useConfirm();

  const [view,          setView]          = useState('calendar');
  const [showModal,     setShowModal]     = useState(false);
  const [editingRecord, setEditingRecord] = useState(null);
  const [prefillDate,   setPrefillDate]   = useState('');
  const [month,         setMonth]         = useState(new Date().toISOString().slice(0, 7));
  const [empFilter,     setEmpFilter]     = useState('');
  const [statusFilter,  setStatusFilter]  = useState('');

  const { data: employees = [] } = useQuery({
    queryKey: ['hrm-employees', '', ''],
    queryFn:  () => api.get('/hrm/employees', { params: { limit: 500, status: 'active' } }),
    select:   r => r.data?.data || r.data || [],
    initialData: propEmployees.length ? undefined : undefined,
  });

  const { data: summary = [] } = useQuery({
    queryKey: ['hrm-attendance-summary', month],
    queryFn:  () => api.get('/hrm/attendance/summary', { params: { month } }),
    select:   r => r.data?.data || r.data || [],
  });

  const { data: allRecords = [], isLoading } = useQuery({
    queryKey: ['hrm-attendance', month, empFilter],
    queryFn:  () => api.get('/hrm/attendance', {
      params: { month, employeeId: empFilter || undefined, limit: 1000 },
    }),
    select: r => r.data?.data || r.data || [],
  });

  const records = statusFilter
    ? allRecords.filter(r => r.status === statusFilter)
    : allRecords;

  const totals = summary.reduce(
    (acc, s) => ({
      present:    acc.present    + (s.present    || 0),
      absent:     acc.absent     + (s.absent     || 0),
      leave:      acc.leave      + (s.leave      || 0),
      halfDay:    acc.halfDay    + (s.halfDay     || 0),
      totalHours: acc.totalHours + (s.totalHours || 0),
      overtime:   acc.overtime   + (s.overtime   || 0),
    }),
    { present: 0, absent: 0, leave: 0, halfDay: 0, totalHours: 0, overtime: 0 }
  );

  const { register, handleSubmit, reset, formState: { isSubmitting } } = useForm();

  const saveMut = useMutation({
    mutationFn: p => editingRecord
      ? api.put('/hrm/attendance/' + editingRecord._id, p)
      : api.post('/hrm/attendance', p),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hrm-attendance'] });
      qc.invalidateQueries({ queryKey: ['hrm-attendance-summary'] });
      notify.success(editingRecord ? 'Янгиланди' : 'Давомат қўшилди');
      setShowModal(false);
    },
    onError: e => notify.error(e.message || 'Хато'),
  });

  const deleteMut = useMutation({
    mutationFn: id => api.delete('/hrm/attendance/' + id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hrm-attendance'] });
      qc.invalidateQueries({ queryKey: ['hrm-attendance-summary'] });
      notify.success('Ўчирилди');
    },
    onError: e => notify.error(e.message || 'Хато'),
  });

  const openCreate = (date = '') => {
    setEditingRecord(null);
    setPrefillDate(date);
    reset({
      employeeId: empFilter || '',
      date: date || new Date().toISOString().slice(0, 10),
      checkIn: '09:00', checkOut: '18:00',
      hoursWorked: 8, status: 'present', overtime: 0, note: '',
    });
    setShowModal(true);
  };

  const openEdit = r => {
    setEditingRecord(r);
    reset({
      employeeId:  r.employeeId?._id || r.employeeId,
      date:        new Date(r.date).toISOString().slice(0, 10),
      checkIn:     r.checkIn     || '',
      checkOut:    r.checkOut    || '',
      hoursWorked: r.hoursWorked || 0,
      status:      r.status,
      overtime:    r.overtime    || 0,
      note:        r.note        || '',
    });
    setShowModal(true);
  };

  const handleDelete = async id => {
    const ok = await confirm('Ушбу давомат ёзувини ўчиришни хоҳлайсизми?');
    if (ok) deleteMut.mutate(id);
  };

  const isFuture = month > new Date().toISOString().slice(0, 7);

  const statsCards = [
    { label: 'Келди',       value: totals.present,                         icon: CheckCircle2, color: 'text-green-600',  bg: 'bg-green-50  dark:bg-green-900/20'  },
    { label: 'Келмади',     value: totals.absent,                          icon: XCircle,      color: 'text-red-600',    bg: 'bg-red-50    dark:bg-red-900/20'    },
    { label: 'Таътил',      value: totals.leave,                           icon: Calendar,     color: 'text-blue-600',   bg: 'bg-blue-50   dark:bg-blue-900/20'   },
    { label: 'Ярим кун',    value: totals.halfDay,                         icon: Clock,        color: 'text-yellow-600', bg: 'bg-yellow-50 dark:bg-yellow-900/20' },
    { label: 'Жами соат',   value: Math.round(totals.totalHours),          icon: Clock,        color: 'text-purple-600', bg: 'bg-purple-50 dark:bg-purple-900/20' },
    { label: 'Қўшимча ч.', value: Math.round(totals.overtime * 10) / 10, icon: Clock,        color: 'text-orange-600', bg: 'bg-orange-50 dark:bg-orange-900/20' },
  ];

  return (
    <PageWrapper
      title="Давомат"
      actions={<Button icon={<Plus size={15} />} onClick={() => openCreate()}>Қўшиш</Button>}
    >
      <div className="grid grid-cols-3 lg:grid-cols-6 gap-3 mb-5">
        {statsCards.map(({ label, value, icon: Icon, color, bg }) => (
          <div key={label} className={`${bg} rounded-xl p-3 flex flex-col gap-1`}>
            <Icon className={`w-4 h-4 ${color}`} />
            <div className={`text-xl font-bold ${color}`}>{value}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{label}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-3 mb-4 items-center">

        <div className="flex items-center gap-0.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-sm overflow-hidden">
          <button
            onClick={() => setMonth(prevMonth(month))}
            className="px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
          >
            <ChevronLeft className="w-4 h-4 text-slate-500" />
          </button>
          <span className="px-4 py-2 text-sm font-semibold text-slate-800 dark:text-slate-100 min-w-40 text-center border-x border-slate-100 dark:border-slate-700">
            {monthLabel(month)}
          </span>
          <button
            onClick={() => setMonth(nextMonth(month))}
            disabled={isFuture}
            className="px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors disabled:opacity-30"
          >
            <ChevronRight className="w-4 h-4 text-slate-500" />
          </button>
        </div>

        <select
          value={empFilter}
          onChange={e => setEmpFilter(e.target.value)}
          className="px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-sm"
        >
          <option value="">Барча ходимлар</option>
          {employees.map(e => (
            <option key={e._id} value={e._id}>{e.lastName} {e.firstName}</option>
          ))}
        </select>

        {view === 'table' && (
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            className="px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-sm"
          >
            <option value="">Барча ҳолатлар</option>
            {Object.entries(STATUS_LABELS).map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
        )}

        <span className="text-sm text-slate-400 flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5" /> {allRecords.length} та ёзув
        </span>

        <div className="ml-auto flex items-center bg-slate-100 dark:bg-slate-700/60 rounded-xl p-1 gap-1">
          <button
            onClick={() => setView('calendar')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all
              ${view === 'calendar'
                ? 'bg-white dark:bg-slate-800 text-blue-600 shadow-sm'
                : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
          >
            <LayoutGrid className="w-3.5 h-3.5" /> Календарь
          </button>
          <button
            onClick={() => setView('table')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all
              ${view === 'table'
                ? 'bg-white dark:bg-slate-800 text-blue-600 shadow-sm'
                : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
          >
            <List className="w-3.5 h-3.5" /> Рўйхат
          </button>
        </div>
      </div>

      {isLoading ? (
        <TableCardSkeleton rows={6} cols={6} />
      ) : view === 'calendar' ? (
        allRecords.length === 0 && !isLoading ? (
          <CalendarGrid
            month={month}
            records={[]}
            onDayClick={date => openCreate(date)}
            onEdit={openEdit}
            onDelete={handleDelete}
          />
        ) : (
          <CalendarGrid
            month={month}
            records={allRecords}
            onDayClick={date => openCreate(date)}
            onEdit={openEdit}
            onDelete={handleDelete}
          />
        )
      ) : records.length === 0 ? (
        <EmptyState
          icon={Calendar}
          title="Давомат маълумотлари йўқ"
          description="Танланган ой учун давомат қўшинг"
          action={<Button icon={<Plus size={15} />} onClick={() => openCreate()}>Қўшиш</Button>}
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/60">
              <tr>
                <th className="px-4 py-3 text-left font-medium text-slate-500">Ходим</th>
                <th className="px-4 py-3 text-left font-medium text-slate-500">Сана</th>
                <th className="px-4 py-3 text-center font-medium text-slate-500">Кириш</th>
                <th className="px-4 py-3 text-center font-medium text-slate-500">Чиқиш</th>
                <th className="px-4 py-3 text-center font-medium text-slate-500">Соат</th>
                <th className="px-4 py-3 text-center font-medium text-slate-500">Қўшимча</th>
                <th className="px-4 py-3 text-left font-medium text-slate-500">Ҳолат</th>
                <th className="px-4 py-3 text-left font-medium text-slate-500 hidden md:table-cell">Изоҳ</th>
                <th className="px-4 py-3 text-center font-medium text-slate-500">Амал</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {records.map(r => {
                const dateObj = new Date(r.date);
                const dayLabel = `${dateObj.getDate()} ${MONTHS[dateObj.getMonth()]}`;
                const dow = WEEK_DAYS[(dateObj.getDay() + 6) % 7];
                return (
                  <tr key={r._id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors">
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                      {r.employeeId?.lastName} {r.employeeId?.firstName}
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-sm text-slate-700 dark:text-slate-300">{dayLabel}</div>
                      <div className="text-xs text-slate-400">{dow}</div>
                    </td>
                    <td className="px-4 py-3 text-center text-slate-600 dark:text-slate-400 font-mono text-sm">
                      {formatTime(r.checkIn)}
                    </td>
                    <td className="px-4 py-3 text-center text-slate-600 dark:text-slate-400 font-mono text-sm">
                      {formatTime(r.checkOut)}
                    </td>
                    <td className="px-4 py-3 text-center font-semibold text-slate-700 dark:text-slate-300">
                      {r.hoursWorked || 0}
                    </td>
                    <td className="px-4 py-3 text-center text-orange-500 font-medium">
                      {r.overtime ? `+${r.overtime}` : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={STATUS_COLORS[r.status]}>
                        {STATUS_LABELS[r.status] || r.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-slate-400 text-xs max-w-30 truncate hidden md:table-cell">
                      {r.note || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-center gap-1">
                        <button
                          onClick={() => openEdit(r)}
                          className="p-1.5 text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded-lg transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(r._id)}
                          className="p-1.5 text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={editingRecord ? 'Давоматни таҳрирлаш' : 'Давомат қўшиш'}
      >
        <form onSubmit={handleSubmit(d => saveMut.mutate(d))} className="space-y-4">
          {!editingRecord && (
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Ходим *
              </label>
              <select
                {...register('employeeId', { required: true })}
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-xl text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Танланг...</option>
                {employees.map(e => (
                  <option key={e._id} value={e._id}>{e.lastName} {e.firstName}</option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Сана *
              </label>
              <input
                {...register('date', { required: true })}
                type="date"
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-xl text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Ҳолат
              </label>
              <select
                {...register('status')}
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-xl text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {Object.entries(STATUS_LABELS).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Кириш вақти
              </label>
              <input
                {...register('checkIn')}
                type="time"
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-xl text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Чиқиш вақти
              </label>
              <input
                {...register('checkOut')}
                type="time"
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-xl text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Ишлаган соатлар
              </label>
              <input
                {...register('hoursWorked')}
                type="number" min="0" max="24" step="0.5"
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-xl text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Қўшимча иш (соат)
              </label>
              <input
                {...register('overtime')}
                type="number" min="0" step="0.5"
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-xl text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Изоҳ
            </label>
            <input
              {...register('note')}
              type="text"
              placeholder="Ихтиёрий изоҳ..."
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-xl text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={() => setShowModal(false)}>
              Бекор
            </Button>
            <Button type="submit" loading={isSubmitting || saveMut.isPending}>
              Сақлаш
            </Button>
          </div>
        </form>
      </Modal>
    </PageWrapper>
  );
}
