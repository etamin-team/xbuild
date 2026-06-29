import { useState } from 'react';
import { X, AlertTriangle } from 'lucide-react';
import api from '../../../api';
import { TYPE_CONFIG, PRIORITY_CONFIG, STATUS_CONFIG } from '../constants';

export function TaskModal({ task, onClose, onSuccess, clientsApi, tasksApi }) {
  const isEdit = !!task;
  const [form, setForm] = useState({
    clientId:    task?.clientId?._id || task?.clientId || '',
    saleId:      task?.saleId?._id   || task?.saleId   || '',
    type:        task?.type     || 'call',
    title:       task?.title    || '',
    description: task?.description || '',
    dueDate:     task?.dueDate ? new Date(task.dueDate).toISOString().slice(0, 16) : '',
    priority:    task?.priority || 'medium',
    status:      task?.status   || 'pending',
    result:      task?.result   || '',
  });
  const [loading, setLoading]         = useState(false);
  const [err, setErr]                 = useState('');
  const [selectedClient, setSelectedClient] = useState(
    task?.clientId?._id ? task.clientId : null
  );
  const [clientSearch, setClientSearch] = useState('');
  const [clientOptions, setClientOptions] = useState([]);
  const [showDropdown, setShowDropdown]   = useState(false);
  const [searching, setSearching]         = useState(false);

  const searchClients = async (q) => {
    if (q.length < 2) { setClientOptions([]); setShowDropdown(false); return; }
    setSearching(true);
    try {
      const res = await api.get(clientsApi, { params: { search: q, limit: 10 } });
      const results = res.data || [];
      setClientOptions(results);
      setShowDropdown(results.length > 0);
    } finally {
      setSearching(false);
    }
  };

  const selectClient = (c) => {
    setSelectedClient(c);
    setForm(f => ({ ...f, clientId: c._id }));
    setClientSearch('');
    setClientOptions([]);
    setShowDropdown(false);
    setErr('');
  };

  const clearClient = () => {
    setSelectedClient(null);
    setForm(f => ({ ...f, clientId: '' }));
    setClientSearch('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.clientId) return setErr('Мижоз танланг');
    if (!form.title)    return setErr('Вазифа номи киритинг');
    if (!form.dueDate)  return setErr('Сана танланг');
    setLoading(true);
    try {
      if (isEdit) await api.put(`${tasksApi}/${task._id}`, form);
      else        await api.post(tasksApi, form);
      onSuccess();
      onClose();
    } catch (e) {
      setErr(e?.response?.data?.message || 'Хато юз берди');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl max-h-[92vh] overflow-y-auto">

        <div className="sticky top-0 z-10 bg-white rounded-t-3xl px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">{isEdit ? 'Вазифани таҳрирлаш' : 'Янги вазифа'}</h3>
            <p className="text-xs text-slate-400 mt-0.5">{isEdit ? 'Маълумотларни ўзгартиринг' : 'Мижоз учун вазифа қўшинг'}</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 transition">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-6 py-5 space-y-5">

          <div className="relative">
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">
              Мижоз *
            </label>

            {selectedClient ? (
              <div className="flex items-center gap-3 rounded-2xl border-2 border-emerald-300 bg-emerald-50 px-4 py-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-200 flex items-center justify-center shrink-0">
                  <span className="text-sm font-bold text-emerald-700">
                    {(selectedClient.firstName?.[0] || '').toUpperCase()}
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-emerald-800 truncate">
                    {selectedClient.firstName} {selectedClient.lastName}
                  </p>
                  <p className="text-xs text-emerald-600">{selectedClient.phone}</p>
                </div>
                {!isEdit && (
                  <button type="button" onClick={clearClient}
                    className="w-7 h-7 rounded-lg bg-emerald-200 hover:bg-emerald-300 flex items-center justify-center text-emerald-700 transition shrink-0">
                    <X size={13} />
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="relative">
                  <input
                    className={`input pr-10 ${err === 'Мижоз танланг' ? 'border-red-300 bg-red-50 focus:ring-red-200' : ''}`}
                    value={clientSearch}
                    onChange={e => { setClientSearch(e.target.value); searchClients(e.target.value); }}
                    onBlur={() => setTimeout(() => setShowDropdown(false), 150)}
                    onFocus={() => clientOptions.length > 0 && setShowDropdown(true)}
                    placeholder="Исм ёки телефон рақами билан қидиринг..."
                    autoComplete="off"
                  />
                  {searching && (
                    <div className="absolute right-3 top-1/2 -translate-y-1/2">
                      <div className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
                    </div>
                  )}
                </div>
                <p className="mt-1.5 text-xs text-slate-400 flex items-center gap-1">
                  <span className="w-1 h-1 rounded-full bg-amber-400 inline-block" />
                  Рўйхатдан мижозни танланг
                </p>
                {showDropdown && clientOptions.length > 0 && (
                  <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-2xl shadow-2xl z-30 overflow-hidden max-h-56 overflow-y-auto">
                    {clientOptions.map(c => (
                      <button key={c._id} type="button"
                        className="w-full text-left px-4 py-3 hover:bg-blue-50 flex items-center gap-3 border-b border-slate-50 last:border-0 transition"
                        onMouseDown={e => { e.preventDefault(); selectClient(c); }}>
                        <div className="w-8 h-8 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
                          <span className="text-xs font-bold text-slate-500">
                            {(c.firstName?.[0] || '').toUpperCase()}
                          </span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-slate-800 truncate">{c.firstName} {c.lastName}</p>
                          <p className="text-xs text-slate-400">{c.phone}</p>
                        </div>
                        <span className="text-xs text-blue-500 font-medium shrink-0">Танлаш →</span>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Вазифа тури *</label>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {Object.entries(TYPE_CONFIG).map(([k, v]) => {
                const active = form.type === k;
                return (
                  <button key={k} type="button"
                    onClick={() => setForm(f => ({ ...f, type: k }))}
                    className={`flex flex-col items-center gap-1 px-2 py-2.5 rounded-xl border text-xs font-medium transition-all ${
                      active
                        ? `${v.bg} ${v.border} ${v.color} shadow-sm`
                        : 'border-slate-200 text-slate-500 hover:border-slate-300 hover:bg-slate-50'
                    }`}>
                    <v.Icon size={15} />
                    <span className="leading-tight text-center">{v.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">Вазифа номи *</label>
            <input className="input" value={form.title}
              onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
              placeholder="Мижозга қўнғироқ қилиш..." required />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">Тафсилот</label>
            <textarea className="input min-h-18 resize-none" value={form.description}
              onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
              placeholder="Қўшимча маълумот..." rows={2} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">Муддат *</label>
              <input className="input" type="datetime-local"
                value={form.dueDate} onChange={e => setForm(f => ({ ...f, dueDate: e.target.value }))} required />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">Устиворлик</label>
              <div className="flex gap-1.5">
                {Object.entries(PRIORITY_CONFIG).map(([k, v]) => (
                  <button key={k} type="button"
                    onClick={() => setForm(f => ({ ...f, priority: k }))}
                    className={`flex-1 py-2 rounded-xl border text-xs font-semibold transition-all ${
                      form.priority === k ? `${v.bg} ${v.border} ${v.text}` : 'border-slate-200 text-slate-400 hover:bg-slate-50'
                    }`}>
                    {v.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {isEdit && (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">Статус</label>
                <div className="grid grid-cols-2 gap-2">
                  {Object.entries(STATUS_CONFIG).map(([k, v]) => (
                    <button key={k} type="button"
                      onClick={() => setForm(f => ({ ...f, status: k }))}
                      className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition-all ${
                        form.status === k ? `${v.bg} border-current ${v.text}` : 'border-slate-200 text-slate-500 hover:bg-slate-50'
                      }`}>
                      <span className={`w-2 h-2 rounded-full ${v.dot}`} />
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">Натижа / Изоҳ</label>
                <textarea className="input min-h-16 resize-none" value={form.result}
                  onChange={e => setForm(f => ({ ...f, result: e.target.value }))}
                  placeholder="Вазифа натижаси..." rows={2} />
              </div>
            </>
          )}

          {err && (
            <div className="flex items-center gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
              <AlertTriangle size={14} className="shrink-0" />
              {err}
            </div>
          )}

          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose} className="flex-1 btn-secondary">Бекор</button>
            <button type="submit" disabled={loading} className="flex-1 btn-primary">
              {loading ? 'Сақланмоқда...' : isEdit ? 'Сақлаш' : 'Вазифа яратиш'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
