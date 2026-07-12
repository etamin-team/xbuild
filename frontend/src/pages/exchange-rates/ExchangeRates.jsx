import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  DollarSign, Plus, Trash2, X, TrendingUp, TrendingDown,
  Minus, ArrowUpRight, ArrowDownRight, Zap,
} from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { PageSkeleton } from '../../components/common/Skeleton';
import { formatDateTime } from '../../utils/format';

function fmtDate(d) {
  if (!d) return '—';
  const dt = new Date(d);
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();
  return `${dd}.${mm}.${yyyy}`;
}

function fmtShortDate(d) {
  if (!d) return '';
  const dt = new Date(d);
  return `${String(dt.getDate()).padStart(2,'0')}.${String(dt.getMonth()+1).padStart(2,'0')}`;
}

const DAYS_UZ = ['Якш', 'Душ', 'Сеш', 'Чор', 'Пай', 'Жум', 'Шан'];

function getDayLabel(dateStr) {
  const d = new Date(dateStr);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  d.setHours(0, 0, 0, 0);
  const diff = Math.round((today - d) / 86400000);
  if (diff === 0) return 'Бугун';
  if (diff === 1) return 'Кеча';
  return DAYS_UZ[new Date(dateStr).getDay()];
}

function buildWeekGrid(rates) {
  const map = {};
  rates.forEach(r => {
    const key = new Date(r.date).toDateString();
    if (!map[key]) map[key] = r;
  });

  const grid = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - i);
    grid.push({ date: d, rate: map[d.toDateString()] || null });
  }
  return grid;
}

function RateStrip({ rates }) {
  const grid = buildWeekGrid(rates);

  let lastRate = null;
  const enriched = grid.map(slot => {
    const diff = slot.rate && lastRate ? slot.rate.usdToUzs - lastRate.usdToUzs : null;
    if (slot.rate) lastRate = slot.rate;
    return { ...slot, diff };
  });

  return (
    <div className="grid grid-cols-7 gap-2">
      {enriched.map(({ date, rate, diff }, i) => {
        const isToday = i === 6;
        const isEmpty = !rate;
        const isUp   = diff !== null && diff > 0;
        const isDown = diff !== null && diff < 0;

        return (
          <div
            key={i}
            className={`relative flex flex-col items-center rounded-2xl py-4 px-2 transition-all ${
              isToday && !isEmpty
                ? 'bg-linear-to-b from-blue-600 to-blue-700 shadow-lg shadow-blue-200'
                : isEmpty
                  ? 'bg-slate-50 border border-dashed border-slate-200'
                  : 'bg-white border border-slate-200 hover:border-blue-200 hover:shadow-sm'
            }`}
          >
            {isToday && !isEmpty && (
              <span className="absolute -top-3 left-1/2 -translate-x-1/2 bg-emerald-500 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full shadow whitespace-nowrap">
                Жорий
              </span>
            )}

            <p className={`text-[11px] font-bold uppercase tracking-wide leading-tight ${
              isToday && !isEmpty ? 'text-blue-200' : 'text-slate-400'
            }`}>
              {getDayLabel(date.toISOString())}
            </p>

            <p className={`text-[11px] mt-0.5 mb-3 ${
              isToday && !isEmpty ? 'text-blue-300' : 'text-slate-300'
            }`}>
              {fmtShortDate(date.toISOString())}
            </p>

            {isEmpty ? (
              <div className="flex flex-col items-center gap-1 py-1">
                <div className="w-8 h-1 bg-slate-200 rounded-full" />
                <div className="w-5 h-1 bg-slate-100 rounded-full" />
              </div>
            ) : (
              <>
                <p className={`text-sm font-extrabold leading-tight text-center ${
                  isToday ? 'text-white' : 'text-slate-800'
                }`}>
                  {rate.usdToUzs.toLocaleString()}
                </p>
                <p className={`text-[10px] mt-0.5 ${isToday ? 'text-blue-300' : 'text-slate-400'}`}>
                  сўм
                </p>

                <div className={`mt-2.5 flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-bold min-h-5.5 ${
                  diff === null
                    ? ''
                    : isUp
                      ? isToday ? 'bg-red-400/25 text-red-200' : 'bg-red-50 text-red-500'
                      : isDown
                        ? isToday ? 'bg-emerald-400/25 text-emerald-200' : 'bg-emerald-50 text-emerald-600'
                        : isToday ? 'bg-blue-400/25 text-blue-200' : 'bg-slate-100 text-slate-400'
                }`}>
                  {diff === null
                    ? <span className="text-[10px] opacity-30">—</span>
                    : isUp
                      ? <><ArrowUpRight size={11} />+{diff}</>
                      : isDown
                        ? <><ArrowDownRight size={11} />{diff}</>
                        : <><Minus size={10} />0</>
                  }
                </div>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

function RateModal({ onClose, onSuccess, currentRate }) {
  const [form, setForm] = useState({
    usdToUzs: '',
    date: new Date().toISOString().slice(0, 10),
    note: '',
  });
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.usdToUzs || +form.usdToUzs <= 0) return setErr('Курс нотўғри киритилди');
    setLoading(true);
    try {
      await api.post('/exchange-rates', { ...form, usdToUzs: +form.usdToUzs });
      onSuccess();
      onClose();
    } catch (e) {
      setErr(e?.response?.data?.message || 'Хато юз берди');
    } finally {
      setLoading(false);
    }
  };

  const diff = currentRate && form.usdToUzs ? +form.usdToUzs - currentRate : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div>
            <h3 className="text-base font-bold text-slate-800">Валюта курсини белгилаш</h3>
            {currentRate && (
              <p className="text-xs text-slate-400 mt-0.5">
                Жорий курс: <span className="font-semibold text-slate-600">{currentRate.toLocaleString()} сўм</span>
              </p>
            )}
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-6 py-5 space-y-4">
          <div>
            <label className="label">1 USD = ? сўм</label>
            <input
              className="input text-2xl font-extrabold"
              type="number" min="0" step="any"
              value={form.usdToUzs}
              onChange={e => setForm(f => ({ ...f, usdToUzs: e.target.value }))}
              required placeholder="12700" autoFocus
            />
            {diff !== null && (
              <div className={`mt-2 flex items-center gap-1.5 text-sm font-semibold ${
                diff > 0 ? 'text-red-500' : diff < 0 ? 'text-emerald-600' : 'text-slate-400'
              }`}>
                {diff > 0
                  ? <><ArrowUpRight size={15} /> Кеча курсига нисбатан +{diff.toLocaleString()} сўм ошди</>
                  : diff < 0
                    ? <><ArrowDownRight size={15} /> Кеча курсига нисбатан {diff.toLocaleString()} сўм камайди</>
                    : <><Minus size={15} /> Ўзгаришсиз</>
                }
              </div>
            )}
          </div>

          <div>
            <label className="label">Сана</label>
            <input className="input" type="date"
              value={form.date}
              onChange={e => setForm(f => ({ ...f, date: e.target.value }))}
              required
            />
          </div>

          <div>
            <label className="label">Изоҳ (ихтиёрий)</label>
            <input className="input" value={form.note}
              onChange={e => setForm(f => ({ ...f, note: e.target.value }))}
              placeholder="ЎзМаркази курси, банк курси..."
            />
          </div>

          {err && <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{err}</p>}

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="flex-1 btn-secondary">Бекор</button>
            <button type="submit" disabled={loading} className="flex-1 btn-primary">
              {loading ? 'Сақланмоқда...' : 'Сақлаш'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function ExchangeRates() {
  const qc = useQueryClient();
  const [showModal, setShowModal] = useState(false);

  const { data: current } = useQuery({
    queryKey: ['exchange-rate-current'],
    queryFn: () => api.get('/exchange-rates/current'),
    select: r => r.data,
  });

  const { data: rates = [], isLoading } = useQuery({
    queryKey: ['exchange-rates'],
    queryFn: () => api.get('/exchange-rates', { params: { limit: 60 } }),
    select: r => r.data,
  });

  const deleteMut = useMutation({
    mutationFn: (id) => api.delete(`/exchange-rates/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['exchange-rates'] });
      qc.invalidateQueries({ queryKey: ['exchange-rate-current'] });
    },
  });

  const onSuccess = () => {
    qc.invalidateQueries({ queryKey: ['exchange-rates'] });
    qc.invalidateQueries({ queryKey: ['exchange-rate-current'] });
  };

  const week = rates.slice(0, 7);
  const weekDiff = week.length >= 2 ? week[0].usdToUzs - week[week.length - 1].usdToUzs : 0;
  const weekUp = weekDiff > 0;

  return (
    <PageWrapper
      title="Валюта Курслари"
      subtitle="USD / UZS курсини бошқариш"
      actions={
        <button onClick={() => setShowModal(true)} className="btn-primary flex items-center gap-2">
          <Plus size={16} /> Курс белгилаш
        </button>
      }
    >

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 items-start">

        <div className="bg-linear-to-br from-blue-600 to-indigo-700 rounded-2xl p-5 text-white shadow-lg shadow-blue-200">
          <div className="flex items-center justify-between mb-5">
            <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center">
              <DollarSign size={20} className="text-white" />
            </div>
            {current?.source === 'default' ? (
              <span className="text-[11px] bg-amber-400/20 text-amber-200 border border-amber-300/30 rounded-full px-2.5 py-1 font-semibold">
                Стандарт
              </span>
            ) : (
              <span className="text-[11px] bg-emerald-400/20 text-emerald-200 border border-emerald-300/30 rounded-full px-2.5 py-1 font-semibold flex items-center gap-1">
                <Zap size={10} /> Жорий
              </span>
            )}
          </div>

          <p className="text-xs font-semibold text-blue-200 uppercase tracking-wider mb-1">1 USD =</p>
          <p className="text-4xl font-extrabold leading-none tracking-tight">
            {current?.usdToUzs?.toLocaleString() || '12 700'}
          </p>
          <p className="text-blue-300 text-sm mt-1 mb-5">сўм</p>

          <div className="pt-4 border-t border-white/15 flex items-center justify-between gap-2">
            <p className="text-xs text-blue-300">
              {current?.date && current?.source !== 'default'
                ? fmtDate(current.date)
                : 'Курс белгиланмаган'}
            </p>
            {weekDiff !== 0 && (
              <span className={`flex items-center gap-0.5 text-xs font-bold rounded-full px-2 py-1 whitespace-nowrap ${
                weekUp ? 'bg-red-500/20 text-red-200' : 'bg-emerald-400/20 text-emerald-200'
              }`}>
                {weekUp ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                {weekUp ? '+' : ''}{weekDiff.toLocaleString()} / 7к
              </span>
            )}
          </div>
        </div>

        <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-800">Сўнгги 7 кун</h3>
              <p className="text-xs text-slate-400 mt-0.5">Кунлик курс динамикаси</p>
            </div>
            {weekDiff !== 0 && week.length >= 2 && (
              <div className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-xl ${
                weekUp
                  ? 'bg-red-50 text-red-600 border border-red-100'
                  : 'bg-emerald-50 text-emerald-700 border border-emerald-100'
              }`}>
                {weekUp ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
                Ҳафтада {weekUp ? 'ошди' : 'камайди'}: {Math.abs(weekDiff).toLocaleString()} сўм
              </div>
            )}
          </div>
          <RateStrip rates={rates} />
        </div>
      </div>

      <div className="table-wrap">
        <div className="card-header">
          <h3 className="text-sm font-semibold text-slate-800">Курслар тарихи</h3>
          <span className="text-xs text-slate-400">{rates.length} та ёзув</span>
        </div>

        {isLoading ? (
          <PageSkeleton stats={2} filters={false} body="table" rows={6} cols={7} />
        ) : rates.length === 0 ? (
          <div className="text-center py-16 text-slate-400">
            <DollarSign size={40} className="mx-auto mb-3 opacity-30" />
            <p className="text-sm font-medium">Курслар белгиланмаган</p>
            <p className="text-xs mt-1">"Курс белгилаш" тугмасини босинг</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Сана</th>
                  <th className="text-right">1 USD = сўм</th>
                  <th>Ўзгариш</th>
                  <th>Манба</th>
                  <th>Изоҳ</th>
                  <th>Ким белгилади</th>
                  <th>Вақт</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rates.map((r, i) => {
                  const prev = rates[i + 1];
                  const diff = prev ? r.usdToUzs - prev.usdToUzs : null;
                  const isLatest = i === 0;
                  return (
                    <tr key={r._id} className={isLatest ? 'bg-blue-50/50' : ''}>
                      <td>
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-slate-800">{fmtDate(r.date)}</span>
                          {isLatest && (
                            <span className="text-[10px] font-bold bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded-full">
                              Жорий
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="text-right">
                        <span className={`text-base font-extrabold ${isLatest ? 'text-blue-700' : 'text-slate-800'}`}>
                          {r.usdToUzs.toLocaleString()}
                        </span>
                      </td>
                      <td>
                        {diff === null ? (
                          <span className="text-xs text-slate-300">—</span>
                        ) : diff === 0 ? (
                          <span className="inline-flex items-center gap-0.5 text-xs text-slate-400">
                            <Minus size={12} /> 0
                          </span>
                        ) : (
                          <span className={`inline-flex items-center gap-0.5 text-xs font-bold px-2 py-0.5 rounded-full ${
                            diff > 0 ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-700'
                          }`}>
                            {diff > 0
                              ? <><ArrowUpRight size={12} />+{diff.toLocaleString()}</>
                              : <><ArrowDownRight size={12} />{diff.toLocaleString()}</>}
                          </span>
                        )}
                      </td>
                      <td>
                        <span className={`badge ${r.source === 'manual' ? 'badge-blue' : 'badge-green'}`}>
                          {r.source === 'manual' ? 'Қўлда' : 'API'}
                        </span>
                      </td>
                      <td className="text-xs text-slate-500 max-w-32 truncate">{r.note || '—'}</td>
                      <td className="text-xs text-slate-600">
                        {r.setBy ? `${r.setBy.firstName} ${r.setBy.lastName}` : '—'}
                      </td>
                      <td className="text-xs text-slate-400">{formatDateTime(r.createdAt)}</td>
                      <td>
                        <button
                          onClick={() => deleteMut.mutate(r._id)}
                          disabled={deleteMut.isPending}
                          className="text-slate-300 hover:text-red-500 transition-colors p-1.5 rounded-lg hover:bg-red-50"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showModal && (
        <RateModal
          onClose={() => setShowModal(false)}
          onSuccess={onSuccess}
          currentRate={current?.usdToUzs}
        />
      )}
    </PageWrapper>
  );
}
