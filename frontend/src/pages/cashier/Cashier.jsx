import { useState, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Wallet, Plus, TrendingUp, TrendingDown, ArrowUpCircle, ArrowDownCircle,
  Search, X, ChevronLeft, ChevronRight, Receipt, Settings,
  ChevronDown, Check, Paperclip, FileText, Calendar,
} from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { PageSkeleton } from '../../components/common/Skeleton';
import { LoadingOverlay } from '../../components/common/Spinner';
import { formatCurrency, formatDate } from '../../utils/format';

const CATEGORY_LABELS = {
  client_payment:  'Мижоз тўлови',
  initial_payment: 'Бошланғич тўлов',
  installment:     'Бўлиб тўлов',
  mortgage:        'Ипотека',
  supplier_refund: 'Таъминотчидан қайтарув',
  other_income:    'Бошқа даромад',
  salary:          'Маош',
  materials:       'Материаллар',
  advertising:     'Реклама',
  rent:            'Ижара',
  utilities:       'Коммунал',
  tax:             'Солиқ',
  other:           'Бошқа',
};

const INCOME_CATS  = ['client_payment', 'initial_payment', 'installment', 'mortgage', 'supplier_refund', 'other_income'];
const EXPENSE_CATS = ['salary', 'materials', 'advertising', 'rent', 'utilities', 'tax', 'other'];

function CreateRegisterModal({ onClose, onSuccess }) {
  const [form, setForm] = useState({ name: '', branch: '', description: '', currencies: ['UZS'] });
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');

  const toggleCurrency = (cur) => {
    setForm(f => ({
      ...f,
      currencies: f.currencies.includes(cur)
        ? f.currencies.filter(c => c !== cur)
        : [...f.currencies, cur],
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return setErr('Касса номини киритинг');
    if (form.currencies.length === 0) return setErr('Камида битта валюта танланг');
    setLoading(true);
    try {
      await api.post('/cash-registers', form);
      onSuccess();
      onClose();
    } catch (e) {
      setErr(e?.response?.data?.message || 'Хато юз берди');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-md sm:rounded-2xl rounded-t-2xl shadow-2xl">

        <div className="px-5 pt-5 pb-4 bg-gradient-to-br from-blue-50 to-indigo-50 sm:rounded-t-2xl rounded-t-2xl">
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 bg-blue-100 rounded-xl flex items-center justify-center">
              <Wallet size={20} className="text-blue-600" />
            </div>
            <button onClick={onClose} className="text-slate-400 hover:text-slate-600 p-2 rounded-xl hover:bg-white/60">
              <X size={18} />
            </button>
          </div>
          <h3 className="text-lg font-bold text-blue-900">Янги касса яратиш</h3>
          <p className="text-sm text-blue-600 mt-0.5">Молиявий операциялар учун касса</p>
        </div>

        <form onSubmit={handleSubmit} className="px-5 py-4 space-y-4">
          <div>
            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">
              Касса номи <span className="text-red-500">*</span>
            </label>
            <input
              className="input text-sm font-medium"
              value={form.name}
              onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              placeholder="Масалан: Асосий касса, Офис кассаси"
              autoFocus
              required
            />
          </div>

          <div>
            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">
              Филиал / Жой (ихтиёрий)
            </label>
            <input
              className="input text-sm"
              value={form.branch}
              onChange={e => setForm(f => ({ ...f, branch: e.target.value }))}
              placeholder="Масалан: Тошкент, 1-бино"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 block">
              Валюталар
            </label>
            <div className="flex gap-2">
              {['UZS', 'USD'].map(cur => (
                <button key={cur} type="button"
                  onClick={() => toggleCurrency(cur)}
                  className={`flex-1 py-2.5 rounded-xl text-sm font-bold border-2 transition-all ${
                    form.currencies.includes(cur)
                      ? cur === 'UZS'
                        ? 'border-blue-500 bg-blue-50 text-blue-700'
                        : 'border-emerald-500 bg-emerald-50 text-emerald-700'
                      : 'border-slate-200 text-slate-400 hover:border-slate-300'
                  }`}>
                  {cur === 'UZS' ? '🇺🇿 UZS' : '🇺🇸 USD'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">
              Изоҳ (ихтиёрий)
            </label>
            <input
              className="input text-sm"
              value={form.description}
              onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
              placeholder="Қисқача тавсиф"
            />
          </div>

          {err && (
            <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-xl px-3 py-2.5">
              <X size={14} className="text-red-500 shrink-0" />
              <p className="text-sm text-red-700">{err}</p>
            </div>
          )}

          <div className="flex gap-2 pt-1 pb-2">
            <button type="button" onClick={onClose} className="flex-1 btn-secondary">Бекор</button>
            <button type="submit" disabled={loading}
              className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm py-2.5 rounded-xl transition-all disabled:opacity-60">
              {loading ? 'Яратилмоқда...' : 'Касса яратиш'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function RegisterDropdown({ registers, value, onChange }) {
  const [open, setOpen] = useState(false);
  const selected = registers.find(r => r._id === value);
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center gap-3 px-3.5 py-3 bg-white border-2 border-slate-200 rounded-xl hover:border-blue-300 focus:border-blue-400 transition-all text-left"
      >
        <div className="w-8 h-8 bg-blue-50 rounded-lg flex items-center justify-center shrink-0">
          <Wallet size={14} className="text-blue-600" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-slate-800 truncate leading-tight">
            {selected?.name || 'Касса танланг'}
          </p>
          {selected && (
            <p className="text-xs text-slate-400 mt-0.5 truncate">
              {new Intl.NumberFormat('uz-UZ').format(Math.round(selected.balanceUZS))} сўм
              {selected.branch ? ` · ${selected.branch}` : ''}
            </p>
          )}
        </div>
        <ChevronDown
          size={16}
          className={`text-slate-400 transition-transform duration-200 shrink-0 ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <div className="absolute top-full left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-2xl z-30 overflow-hidden">
          {registers.map(r => (
            <button
              key={r._id}
              type="button"
              onClick={() => { onChange(r._id); setOpen(false); }}
              className={`w-full flex items-center gap-3 px-3.5 py-3 transition-colors ${
                value === r._id ? 'bg-blue-50' : 'hover:bg-slate-50'
              }`}
            >
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                value === r._id ? 'bg-blue-100' : 'bg-slate-100'
              }`}>
                <Wallet size={14} className={value === r._id ? 'text-blue-600' : 'text-slate-500'} />
              </div>
              <div className="flex-1 min-w-0 text-left">
                <p className={`text-sm font-semibold truncate leading-tight ${
                  value === r._id ? 'text-blue-800' : 'text-slate-800'
                }`}>{r.name}</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  {new Intl.NumberFormat('uz-UZ').format(Math.round(r.balanceUZS))} сўм
                  {r.branch ? ` · ${r.branch}` : ''}
                </p>
              </div>
              {value === r._id && <Check size={15} className="text-blue-600 shrink-0" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function FilePreview({ file, onRemove }) {
  const isImage = file.type.startsWith('image/');
  const url = URL.createObjectURL(file);
  return (
    <div className="relative flex items-center gap-2.5 bg-slate-50 border border-slate-200 rounded-xl p-2.5 group">
      {isImage ? (
        <img
          src={url}
          alt={file.name}
          className="w-10 h-10 rounded-lg object-cover shrink-0 border border-slate-200"
        />
      ) : (
        <div className="w-10 h-10 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0">
          <FileText size={18} className="text-blue-500" />
        </div>
      )}
      <div className="flex-1 min-w-0">
        <p className="text-xs font-semibold text-slate-700 truncate leading-tight">{file.name}</p>
        <p className="text-[11px] text-slate-400 mt-0.5">
          {file.size < 1024 * 1024
            ? `${(file.size / 1024).toFixed(0)} KB`
            : `${(file.size / 1024 / 1024).toFixed(1)} MB`}
        </p>
      </div>
      <button
        type="button"
        onClick={onRemove}
        className="w-6 h-6 rounded-full bg-red-100 hover:bg-red-200 flex items-center justify-center shrink-0 transition-colors"
      >
        <X size={12} className="text-red-600" />
      </button>
    </div>
  );
}

function TransactionModal({ registers, onClose, onSuccess }) {
  const fileInputRef = useRef(null);
  const [form, setForm] = useState({
    cashRegisterId: registers[0]?._id || '',
    type: 'cash_in',
    category: 'client_payment',
    amount: '',
    currency: 'UZS',
    exchangeRate: '',
    description: '',
    receiptNumber: '',
    date: new Date().toISOString().slice(0, 10),
  });
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');

  const { data: currentRate, isLoading: rateLoading } = useQuery({
    queryKey: ['exchange-rate-current'],
    queryFn: () => api.get('/exchange-rates/current'),
    select: r => r.data?.usdToUzs || 12700,
    staleTime: 5 * 60 * 1000,
  });

  const cats = form.type === 'cash_in' ? INCOME_CATS : EXPENSE_CATS;

  const set = (k, v) => setForm(f => ({
    ...f, [k]: v,
    ...(k === 'type' ? { category: v === 'cash_in' ? 'client_payment' : 'salary' } : {}),
  }));

  const handleFiles = (e) => {
    const picked = Array.from(e.target.files || []);
    setFiles(prev => {
      const combined = [...prev, ...picked];
      return combined.slice(0, 2);
    });
    e.target.value = '';
  };

  const removeFile = (idx) => setFiles(f => f.filter((_, i) => i !== idx));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErr('');
    if (!form.amount || +form.amount <= 0) return setErr('Сумма киритинг');
    setLoading(true);
    try {
      await api.post('/cash-transactions', {
        ...form,
        amount: +form.amount,
        exchangeRate: form.exchangeRate ? +form.exchangeRate : undefined,
      });
      onSuccess();
      onClose();
    } catch (e) {
      setErr(e?.response?.data?.message || 'Хато юз берди');
    } finally {
      setLoading(false);
    }
  };

  const isIn = form.type === 'cash_in';
  const accent = isIn ? 'emerald' : 'red';

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-lg sm:rounded-2xl rounded-t-2xl shadow-2xl max-h-[96vh] flex flex-col">

        <div className={`px-5 pt-5 pb-4 rounded-t-2xl ${isIn ? 'bg-gradient-to-br from-emerald-500 to-emerald-700' : 'bg-gradient-to-br from-red-500 to-red-700'}`}>
          <div className="flex items-start justify-between mb-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
                {isIn
                  ? <ArrowUpCircle size={20} className="text-white" />
                  : <ArrowDownCircle size={20} className="text-white" />}
              </div>
              <div>
                <p className="text-[11px] font-semibold text-white/70 uppercase tracking-wider">Янги операция</p>
                <h3 className="text-lg font-extrabold text-white leading-tight">
                  {isIn ? 'Кирим' : 'Чиқим'}
                </h3>
              </div>
            </div>
            <button
              onClick={onClose}
              className="text-white/60 hover:text-white p-2 rounded-xl hover:bg-white/20 transition-all"
            >
              <X size={18} />
            </button>
          </div>
          <div className="flex gap-2 bg-black/15 rounded-xl p-1">
            {[['cash_in', 'Кирим'], ['cash_out', 'Чиқим']].map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => set('type', val)}
                className={`flex-1 py-2 rounded-lg text-sm font-bold transition-all ${
                  form.type === val
                    ? 'bg-white text-slate-800 shadow-sm'
                    : 'text-white/80 hover:text-white hover:bg-white/10'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 py-4 space-y-4">

          <div className={`rounded-2xl border-2 p-4 ${isIn ? 'border-emerald-200 bg-emerald-50/50' : 'border-red-200 bg-red-50/50'}`}>
            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest mb-2 block">
              Сумма <span className="text-red-500">*</span>
            </label>
            <div className="flex items-center gap-3">
              <input
                className="flex-1 text-3xl font-extrabold bg-transparent outline-none text-slate-900 placeholder:text-slate-200 min-w-0"
                type="number"
                min="0"
                step="any"
                value={form.amount}
                onChange={e => set('amount', e.target.value)}
                required
                placeholder="0"
                autoFocus
              />
              <div className="flex gap-1 bg-white border border-slate-200 rounded-xl p-1 shrink-0">
                {['UZS', 'USD'].map(cur => (
                  <button
                    key={cur}
                    type="button"
                    onClick={() => set('currency', cur)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      form.currency === cur
                        ? cur === 'UZS'
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'bg-emerald-600 text-white shadow-sm'
                        : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    {cur}
                  </button>
                ))}
              </div>
            </div>
            {form.currency === 'USD' && (
              <div className="mt-3 pt-3 border-t border-dashed border-slate-200">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Валюта курси
                  </label>
                  {currentRate && (
                    <span className="text-[11px] text-slate-400">
                      Бугунги: <span className="font-bold text-slate-600">{Number(currentRate).toLocaleString()} сўм</span>
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm text-slate-400 shrink-0">1 USD =</span>
                  <input
                    className="flex-1 input text-sm"
                    type="number"
                    min="0"
                    step="any"
                    value={form.exchangeRate}
                    onChange={e => set('exchangeRate', e.target.value)}
                    placeholder={rateLoading ? 'Юкланмоқда...' : `${currentRate?.toLocaleString() || 12700} (автоматик)`}
                  />
                  <span className="text-sm text-slate-400 shrink-0">сўм</span>
                </div>
                {!form.exchangeRate && currentRate && (
                  <button
                    type="button"
                    onClick={() => set('exchangeRate', currentRate)}
                    className="mt-1.5 text-[11px] text-blue-500 hover:text-blue-700 font-semibold"
                  >
                    → {Number(currentRate).toLocaleString()} сўм курсини ишлатиш
                  </button>
                )}
              </div>
            )}
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest mb-2.5 block">Категория</label>
            <div className="flex flex-wrap gap-2">
              {cats.map(c => (
                <button
                  key={c}
                  type="button"
                  onClick={() => set('category', c)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all border-2 ${
                    form.category === c
                      ? isIn
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm shadow-emerald-200'
                        : 'bg-red-600 text-white border-red-600 shadow-sm shadow-red-200'
                      : 'border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50 bg-white'
                  }`}
                >
                  {CATEGORY_LABELS[c]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest mb-2 block">
              Касса <span className="text-red-500">*</span>
            </label>
            <RegisterDropdown
              registers={registers}
              value={form.cashRegisterId}
              onChange={v => set('cashRegisterId', v)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest mb-2 block">Сана</label>
              <input
                className="input text-sm"
                type="date"
                value={form.date}
                onChange={e => set('date', e.target.value)}
                required
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest mb-2 block">
                Квитанция №
              </label>
              <input
                className="input text-sm"
                value={form.receiptNumber}
                onChange={e => set('receiptNumber', e.target.value)}
                placeholder="Ихтиёрий"
              />
            </div>
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest mb-2 block">Изоҳ</label>
            <textarea
              className="input text-sm resize-none"
              rows={2}
              value={form.description}
              onChange={e => set('description', e.target.value)}
              placeholder="Операция тавсифи (ихтиёрий)"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest">
                Чек / Ҳужжат
              </label>
              <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                files.length >= 2
                  ? 'bg-orange-100 text-orange-600'
                  : 'bg-slate-100 text-slate-500'
              }`}>
                {files.length}/2
              </span>
            </div>

            {files.length > 0 && (
              <div className="space-y-2 mb-2.5">
                {files.map((f, i) => (
                  <FilePreview key={i} file={f} onRemove={() => removeFile(i)} />
                ))}
              </div>
            )}

            {files.length < 2 && (
              <>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 border-2 border-dashed border-slate-300 hover:border-blue-400 hover:bg-blue-50/40 rounded-xl transition-all group"
                >
                  <Paperclip size={15} className="text-slate-400 group-hover:text-blue-500 transition-colors" />
                  <span className="text-sm text-slate-500 group-hover:text-blue-600 font-medium transition-colors">
                    Файл бириктириш
                    <span className="text-slate-400 font-normal"> (расм ёки PDF)</span>
                  </span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,.pdf"
                  multiple
                  className="hidden"
                  onChange={handleFiles}
                />
              </>
            )}
          </div>

          {err && (
            <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-xl px-3 py-2.5">
              <X size={14} className="text-red-500 shrink-0" />
              <p className="text-sm text-red-700">{err}</p>
            </div>
          )}
        </form>

        <div className="px-5 py-4 border-t border-slate-100 flex gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 btn-secondary"
          >
            Бекор
          </button>
          <button
            onClick={handleSubmit}
            disabled={loading}
            className={`flex-1 flex items-center justify-center gap-2 font-bold text-sm py-2.5 rounded-xl text-white transition-all disabled:opacity-60 shadow-lg ${
              isIn
                ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-200'
                : 'bg-red-600 hover:bg-red-700 shadow-red-200'
            }`}
          >
            {loading ? (
              <>
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Сақланмоқда...
              </>
            ) : (
              <>
                {isIn ? <ArrowUpCircle size={16} /> : <ArrowDownCircle size={16} />}
                {isIn ? 'Кирим қайд этиш' : 'Чиқим қайд этиш'}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

function RegisterTab({ register, selected, onClick }) {
  return (
    <button onClick={onClick}
      className={`shrink-0 flex flex-col items-start px-4 py-3 rounded-xl border-2 transition-all min-w-36 ${
        selected
          ? 'border-blue-500 bg-blue-50 shadow-sm shadow-blue-100'
          : 'border-slate-200 bg-white hover:border-slate-300'
      }`}>
      <div className="flex items-center gap-1.5 mb-1.5">
        <Wallet size={13} className={selected ? 'text-blue-600' : 'text-slate-400'} />
        <span className={`text-xs font-semibold truncate max-w-28 ${selected ? 'text-blue-700' : 'text-slate-600'}`}>
          {register.name}
        </span>
      </div>
      <p className={`text-base font-extrabold leading-none ${selected ? 'text-blue-800' : 'text-slate-800'}`}>
        {formatCurrency(register.balanceUZS, 'UZS').replace(' so\'m', '')}
        <span className="text-[10px] font-medium text-slate-400 ml-1">сўм</span>
      </p>
      {(register.balanceUSD || 0) !== 0 && (
        <p className="text-xs text-blue-500 font-semibold mt-0.5">${register.balanceUSD?.toLocaleString()}</p>
      )}
    </button>
  );
}

function TxRow({ tx }) {
  const isIn = tx.type === 'cash_in';
  return (
    <div className={`flex items-center gap-3 px-4 py-3.5 hover:bg-slate-50 transition-colors border-b border-slate-100 last:border-0`}>
      <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
        isIn ? 'bg-emerald-100' : 'bg-red-100'
      }`}>
        {isIn
          ? <ArrowUpCircle size={17} className="text-emerald-600" />
          : <ArrowDownCircle size={17} className="text-red-500" />}
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm font-semibold text-slate-800 leading-tight">
            {CATEGORY_LABELS[tx.category] || tx.category}
          </span>
          {tx.clientId && (
            <span className="text-xs text-slate-500 truncate">
              · {tx.clientId.firstName} {tx.clientId.lastName}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 mt-0.5 flex-wrap">
          <span className="text-xs text-slate-400">{formatDate(tx.date)}</span>
          {tx.cashRegisterId?.name && (
            <span className="text-xs text-slate-400">· {tx.cashRegisterId.name}</span>
          )}
          {tx.description && (
            <span className="text-xs text-slate-400 truncate max-w-40">· {tx.description}</span>
          )}
          {tx.receiptNumber && (
            <span className="text-[11px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded-md font-mono">
              #{tx.receiptNumber}
            </span>
          )}
        </div>
      </div>

      <div className="text-right shrink-0">
        <p className={`text-base font-extrabold leading-tight ${isIn ? 'text-emerald-700' : 'text-red-600'}`}>
          {isIn ? '+' : '−'}
          {tx.currency === 'USD'
            ? `$${tx.amount.toLocaleString()}`
            : new Intl.NumberFormat('uz-UZ').format(Math.round(tx.amount))}
          {tx.currency === 'UZS' && <span className="text-[11px] font-medium ml-0.5 text-slate-400">сўм</span>}
        </p>
        {tx.currency === 'USD' && (
          <p className="text-[11px] text-slate-400 mt-0.5">
            ≈ {new Intl.NumberFormat('uz-UZ').format(Math.round(tx.amountUZS))} сўм
          </p>
        )}
        {tx.createdBy && (
          <p className="text-[11px] text-slate-400 mt-0.5">
            {tx.createdBy.firstName} {tx.createdBy.lastName}
          </p>
        )}
      </div>
    </div>
  );
}

export default function Cashier() {
  const qc = useQueryClient();
  const [showModal, setShowModal] = useState(false);
  const [showCreateRegister, setShowCreateRegister] = useState(false);
  const [selectedRegister, setSelectedRegister] = useState(null);
  const [typeFilter, setTypeFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [pendingFrom, setPendingFrom] = useState('');
  const [pendingTo,   setPendingTo]   = useState('');
  const [dateFrom,    setDateFrom]    = useState('');
  const [dateTo,      setDateTo]      = useState('');

  const hasDateFilter = !!(dateFrom || dateTo);

  const handleDateSearch = () => {
    setDateFrom(pendingFrom);
    setDateTo(pendingTo);
    setPage(1);
  };

  const handleDateReset = () => {
    setPendingFrom('');
    setPendingTo('');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  };

  const { data: registers = [], isLoading: regLoading } = useQuery({
    queryKey: ['cash-registers'],
    queryFn: () => api.get('/cash-registers'),
    select: r => r.data,
  });

  const { data: summary } = useQuery({
    queryKey: ['cash-summary', selectedRegister],
    queryFn: () => api.get('/cash-transactions/summary', {
      params: { cashRegisterId: selectedRegister || undefined },
    }),
    select: r => r.data,
  });

  const { data: txData, isLoading: txLoading } = useQuery({
    queryKey: ['cash-transactions', page, typeFilter, selectedRegister, search, dateFrom, dateTo],
    queryFn: () => api.get('/cash-transactions', {
      params: {
        page, limit: 25,
        type:           typeFilter       || undefined,
        cashRegisterId: selectedRegister || undefined,
        search:         search           || undefined,
        dateFrom:       dateFrom         || undefined,
        dateTo:         dateTo           || undefined,
      },
    }),
    select: r => r,
    keepPreviousData: true,
  });

  const transactions = txData?.data || [];
  const pagination   = txData?.pagination || {};

  const onSuccess = () => {
    qc.invalidateQueries({ queryKey: ['cash-registers'] });
    qc.invalidateQueries({ queryKey: ['cash-transactions'] });
    qc.invalidateQueries({ queryKey: ['cash-summary'] });
  };

  if (regLoading) return <PageWrapper title="Касса"><PageSkeleton stats={4} filters body="table" rows={8} cols={6} /></PageWrapper>;

  if (registers.length === 0) return (
    <PageWrapper title="Касса" subtitle="Молиявий операциялар бошқаруви">
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <div className="w-20 h-20 bg-blue-100 rounded-3xl flex items-center justify-center mx-auto mb-5 shadow-lg shadow-blue-100">
          <Wallet size={36} className="text-blue-600" />
        </div>
        <h2 className="text-xl font-extrabold text-slate-800 mb-2">Касса яратилмаган</h2>
        <p className="text-sm text-slate-500 max-w-xs mb-6">
          Молиявий операцияларни бошлаш учун аввал камида битта касса яратинг
        </p>
        <button
          onClick={() => setShowCreateRegister(true)}
          className="btn-primary flex items-center gap-2 px-6 py-3 text-sm">
          <Plus size={18} /> Биринчи кассани яратиш
        </button>
      </div>
      {showCreateRegister && (
        <CreateRegisterModal
          onClose={() => setShowCreateRegister(false)}
          onSuccess={() => qc.invalidateQueries({ queryKey: ['cash-registers'] })}
        />
      )}
    </PageWrapper>
  );

  const totalBalance = (summary?.registers || []).reduce((s, r) => s + r.balanceUZS, 0);

  return (
    <PageWrapper title="Касса" subtitle="Молиявий операциялар бошқаруви"
      actions={
        <div className="flex gap-2">
          <button onClick={() => setShowCreateRegister(true)}
            className="btn-secondary flex items-center gap-2 text-sm">
            <Settings size={15} /> Касса яратиш
          </button>
          <button onClick={() => setShowModal(true)}
            className="btn-primary flex items-center gap-2 text-sm">
            <Plus size={15} /> Операция
          </button>
        </div>
      }>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="lg:col-span-1 bg-gradient-to-br from-blue-600 to-blue-700 rounded-2xl p-5 text-white shadow-lg shadow-blue-200">
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-100 mb-1">Жами Баланс</p>
          <p className="text-2xl font-extrabold leading-tight">
            {new Intl.NumberFormat('uz-UZ').format(Math.round(totalBalance))}
            <span className="text-sm font-medium text-blue-200 ml-1.5">сўм</span>
          </p>
          <p className="text-xs text-blue-200 mt-1.5 flex items-center gap-1">
            <Wallet size={11} />
            {registers.length} та касса
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Кирим</p>
            <div className="w-8 h-8 bg-emerald-100 rounded-lg flex items-center justify-center">
              <TrendingUp size={15} className="text-emerald-600" />
            </div>
          </div>
          <p className="text-xl font-extrabold text-slate-900 leading-tight">
            {new Intl.NumberFormat('uz-UZ').format(Math.round(summary?.totalIn || 0))}
            <span className="text-xs font-medium text-slate-400 ml-1">сўм</span>
          </p>
          <p className="text-xs text-emerald-600 font-medium mt-1">{summary?.countIn || 0} та операция</p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Чиқим</p>
            <div className="w-8 h-8 bg-red-100 rounded-lg flex items-center justify-center">
              <TrendingDown size={15} className="text-red-500" />
            </div>
          </div>
          <p className="text-xl font-extrabold text-slate-900 leading-tight">
            {new Intl.NumberFormat('uz-UZ').format(Math.round(summary?.totalOut || 0))}
            <span className="text-xs font-medium text-slate-400 ml-1">сўм</span>
          </p>
          <p className="text-xs text-red-500 font-medium mt-1">{summary?.countOut || 0} та операция</p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Операциялар</p>
            <div className="w-8 h-8 bg-slate-100 rounded-lg flex items-center justify-center">
              <Receipt size={15} className="text-slate-500" />
            </div>
          </div>
          <p className="text-xl font-extrabold text-slate-900 leading-tight">
            {(summary?.countIn || 0) + (summary?.countOut || 0)}
            <span className="text-xs font-medium text-slate-400 ml-1">та</span>
          </p>
          <p className="text-xs text-slate-500 mt-1">Жами амалиётлар</p>
        </div>
      </div>

      {registers.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2.5">Кассалар</p>
          <div className="flex gap-2.5 overflow-x-auto pb-1 [&::-webkit-scrollbar]:hidden">
            <RegisterTab
              register={{
                name: 'Барчаси',
                balanceUZS: totalBalance,
                balanceUSD: (summary?.registers || []).reduce((s, r) => s + (r.balanceUSD || 0), 0),
              }}
              selected={!selectedRegister}
              onClick={() => { setSelectedRegister(null); setPage(1); }}
            />
            {registers.map(r => (
              <RegisterTab key={r._id} register={r}
                selected={selectedRegister === r._id}
                onClick={() => { setSelectedRegister(r._id); setPage(1); }} />
            ))}
          </div>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">

        <div className="flex flex-col gap-2.5 px-4 py-3.5 border-b border-slate-100">

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-slate-800 shrink-0">Операциялар тарихи</h3>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  className="pl-8 pr-8 py-1.5 text-sm border border-slate-200 rounded-lg outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-100 w-36 transition-all"
                  placeholder="Қидириш..."
                  value={search}
                  onChange={e => { setSearch(e.target.value); setPage(1); }}
                />
                {search && (
                  <button onClick={() => { setSearch(''); setPage(1); }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                    <X size={12} />
                  </button>
                )}
              </div>

              <div className="flex gap-1 bg-slate-100 rounded-lg p-0.5">
                {[['', 'Барчаси'], ['cash_in', 'Кирим'], ['cash_out', 'Чиқим']].map(([val, label]) => (
                  <button key={val}
                    onClick={() => { setTypeFilter(val); setPage(1); }}
                    className={`px-3 py-1 rounded-md text-xs font-semibold transition-all ${
                      typeFilter === val
                        ? val === 'cash_in'
                          ? 'bg-emerald-500 text-white shadow-sm'
                          : val === 'cash_out'
                            ? 'bg-red-500 text-white shadow-sm'
                            : 'bg-white text-slate-700 shadow-sm'
                        : 'text-slate-500 hover:text-slate-700'
                    }`}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 text-xs text-slate-500 shrink-0">
              <Calendar size={13} className="text-slate-400" />
              <span>Сана:</span>
            </div>
            <input
              type="date"
              value={pendingFrom}
              onChange={e => setPendingFrom(e.target.value)}
              className="py-1.5 px-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-100 transition-all w-36"
            />
            <span className="text-slate-400 text-xs font-medium">—</span>
            <input
              type="date"
              value={pendingTo}
              onChange={e => setPendingTo(e.target.value)}
              className="py-1.5 px-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-100 transition-all w-36"
            />
            <button
              onClick={handleDateSearch}
              disabled={!pendingFrom && !pendingTo}
              className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-sm font-semibold transition-all ${
                (pendingFrom || pendingTo)
                  ? 'bg-red-500 hover:bg-red-600 active:bg-red-700 text-white shadow-sm shadow-red-200'
                  : 'bg-slate-100 text-slate-400 cursor-not-allowed'
              }`}
            >
              <Search size={13} />
              Қидириш
            </button>
            {hasDateFilter && (
              <button
                onClick={handleDateReset}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-sm font-semibold bg-slate-100 hover:bg-slate-200 text-slate-600 transition-all"
              >
                <X size={13} />
                Тозалаш
              </button>
            )}
            {hasDateFilter && (
              <span className="text-xs text-slate-400 italic">
                {dateFrom && dateTo
                  ? `${dateFrom} — ${dateTo}`
                  : dateFrom ? `${dateFrom} дан` : `${dateTo} гача`}
              </span>
            )}
          </div>
        </div>

        {txLoading ? (
          <div className="flex items-center justify-center py-16">
            <LoadingOverlay />
          </div>
        ) : transactions.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-slate-400">
            <div className="w-14 h-14 bg-slate-100 rounded-2xl flex items-center justify-center mb-3">
              <Wallet size={26} className="opacity-40" />
            </div>
            <p className="text-sm font-medium text-slate-500">Операциялар топилмади</p>
            <p className="text-xs text-slate-400 mt-1">Янги операция қўшиш учун + тугмасини босинг</p>
            <button onClick={() => setShowModal(true)}
              className="mt-4 btn-primary text-sm flex items-center gap-1.5">
              <Plus size={14} /> Операция қўшиш
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {transactions.map(tx => <TxRow key={tx._id} tx={tx} />)}
          </div>
        )}

        {pagination.pages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 bg-slate-50/50">
            <p className="text-xs text-slate-500">
              {pagination.total} та операция · {page}-бет
            </p>
            <div className="flex items-center gap-1">
              <button disabled={page <= 1} onClick={() => setPage(p => p - 1)}
                className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                <ChevronLeft size={14} />
              </button>
              <span className="px-3 text-xs font-medium text-slate-600">{page} / {pagination.pages}</span>
              <button disabled={page >= pagination.pages} onClick={() => setPage(p => p + 1)}
                className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {showModal && registers.length > 0 && (
        <TransactionModal
          registers={registers}
          onClose={() => setShowModal(false)}
          onSuccess={onSuccess}
        />
      )}

      {showModal && registers.length === 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl p-8 text-center shadow-2xl max-w-sm w-full">
            <div className="w-16 h-16 bg-blue-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <Wallet size={30} className="text-blue-600" />
            </div>
            <h3 className="text-base font-bold text-slate-800 mb-1.5">Касса мавжуд эмас</h3>
            <p className="text-sm text-slate-500 mb-5">Операция қўшиш учун аввал касса яратинг</p>
            <div className="flex flex-col gap-2">
              <button
                onClick={() => { setShowModal(false); setShowCreateRegister(true); }}
                className="btn-primary w-full flex items-center justify-center gap-2">
                <Plus size={16} /> Касса яратиш
              </button>
              <button onClick={() => setShowModal(false)} className="btn-secondary w-full">Бекор</button>
            </div>
          </div>
        </div>
      )}

      {showCreateRegister && (
        <CreateRegisterModal
          onClose={() => setShowCreateRegister(false)}
          onSuccess={() => {
            qc.invalidateQueries({ queryKey: ['cash-registers'] });
            qc.invalidateQueries({ queryKey: ['cash-summary'] });
          }}
        />
      )}
    </PageWrapper>
  );
}
