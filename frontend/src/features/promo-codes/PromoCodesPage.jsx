import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import {
  Tag, Plus, Trash2, ToggleLeft, ToggleRight,
  ChevronDown, ChevronUp, Home, UserRound,
} from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { PageSkeleton } from '../../components/common/Skeleton';
import { formatCurrency, formatDate } from '../../utils/format';

const schema = z.object({
  code:        z.string().min(2, 'Камида 2 та белги').transform(v => v.toUpperCase().trim()),
  description: z.string().optional(),
  type:        z.enum(['percent', 'fixed']),
  value:       z.preprocess(v => Number(v), z.number().min(0.01, 'Қиймат киритинг')),
  maxUses:     z.preprocess(v => Number(v), z.number().min(1).default(1)),
  validUntil:  z.string().nullable().optional(),
});

const TYPE_LABEL = { percent: '% Чегирма', fixed: 'Сумма чегирма (сўм)' };
const TYPE_COLOR = { percent: '#8B5CF6', fixed: '#10B981' };

/**
 * Shared promo codes UI for CRM and sales-department namespaces.
 * @param {{ apiBase: string, queryKey: string }} props
 */
export function PromoCodesPage({ apiBase, queryKey }) {
  const qc = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [expandedId, setExpandedId] = useState(null);

  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { type: 'percent', maxUses: 1 },
  });

  const { data: promosData, isLoading } = useQuery({
    queryKey: [queryKey],
    queryFn: () => api.get(`${apiBase}?own=1`),
    select: r => r.data,
  });

  const createMut = useMutation({
    mutationFn: d => api.post(apiBase, d),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [queryKey] });
      setShowCreate(false); reset();
      toast.success('Промо-код яратилди!');
    },
    onError: e => toast.error(e?.message || 'Хатолик юз берди'),
  });

  const deleteMut = useMutation({
    mutationFn: id => api.delete(`${apiBase}/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [queryKey] });
      toast.success('Промо-код ўчирилди');
    },
    onError: e => toast.error(e?.message || 'Ўчиришда хато'),
  });

  const toggleMut = useMutation({
    mutationFn: ({ id, isActive }) => api.put(`${apiBase}/${id}`, { isActive }),
    onSuccess: () => qc.invalidateQueries({ queryKey: [queryKey] }),
    onError: e => toast.error(e?.message || 'Хато'),
  });

  const promos = Array.isArray(promosData) ? promosData : (promosData?.data || []);

  return (
    <PageWrapper
      title="Промо-кодлар"
      subtitle="Мижозлар учун чегирма промо-кодларини бошқаринг"
      actions={<Button icon={<Plus size={14} />} onClick={() => setShowCreate(true)}>Янги промо-код</Button>}
    >
      {isLoading ? <PageSkeleton filters={false} body="grid" rows={6} gridCols={3} /> : (
        <>
          {promos.length === 0 ? (
            <div className="card p-16 text-center">
              <Tag size={40} className="mx-auto text-slate-300 mb-3" />
              <p className="text-slate-500 font-medium">Промо-кодлар мавжуд эмас</p>
              <p className="text-xs text-slate-400 mt-1">Мижозларга чегирма бериш учун янги промо-код яратинг</p>
              <Button icon={<Plus size={14} />} className="mt-4 mx-auto" onClick={() => setShowCreate(true)}>
                Биринчи промо-код яратиш
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {promos.map(p => {
                const expired = p.validUntil && new Date(p.validUntil) < new Date();
                const isExpanded = expandedId === p._id;
                const color = TYPE_COLOR[p.type] || '#64748b';

                return (
                  <div key={p._id}
                    className={`bg-white rounded-2xl border shadow-sm p-5 transition-all
                      ${!p.isActive || expired ? 'opacity-60 border-slate-200' : 'border-slate-100 hover:shadow-md'}`}>

                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <div className="w-9 h-9 rounded-xl flex items-center justify-center"
                          style={{ backgroundColor: color + '18' }}>
                          <Tag size={16} style={{ color }} />
                        </div>
                        <div>
                          <p className="font-extrabold text-slate-900 tracking-wider font-mono">{p.code}</p>
                          <p className="text-[11px] text-slate-400">{TYPE_LABEL[p.type]}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button type="button"
                          onClick={() => toggleMut.mutate({ id: p._id, isActive: !p.isActive })}
                          className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 transition-colors"
                          title={p.isActive ? 'Ўчириш' : 'Фаоллаштириш'}>
                          {p.isActive
                            ? <ToggleRight size={16} className="text-emerald-500" />
                            : <ToggleLeft size={16} />}
                        </button>
                        <button type="button"
                          onClick={() => {
                            if (p.usedCount > 0) {
                              toast.error('Ишлатилган промо-кодни ўчириб бўлмайди');
                              return;
                            }
                            deleteMut.mutate(p._id);
                          }}
                          className="p-1.5 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-500 transition-colors"
                          title="Ўчириш">
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-slate-500">Чегирма қиймати</span>
                        <span className="font-bold text-sm" style={{ color }}>
                          {p.type === 'percent' ? `${p.value}%` : formatCurrency(p.value)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-slate-500">Ишлатилган</span>
                        <span className="text-xs font-medium text-slate-700">{p.usedCount} / {p.maxUses}</span>
                      </div>
                      {p.validUntil && (
                        <div className="flex items-center justify-between">
                          <span className="text-xs text-slate-500">Амал муддати</span>
                          <span className={`text-xs font-medium ${expired ? 'text-red-500' : 'text-slate-700'}`}>
                            {formatDate(p.validUntil)}
                            {expired && ' — Муддат тугаган'}
                          </span>
                        </div>
                      )}
                      <div className="flex items-center gap-1.5">
                        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                          p.isActive && !expired
                            ? 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                            : 'bg-slate-100 text-slate-400'
                        }`}>
                          {!p.isActive ? 'Нофаол' : expired ? 'Муддат тугаган' : 'Фаол'}
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 h-1.5 rounded-full bg-slate-100">
                      <div className="h-1.5 rounded-full transition-all"
                        style={{ width: `${Math.min(100, p.maxUses > 0 ? (p.usedCount / p.maxUses) * 100 : 0)}%`, backgroundColor: color }} />
                    </div>

                    {p.description && <p className="mt-2 text-xs text-slate-400 italic">{p.description}</p>}

                    {p.usedBy?.length > 0 && (
                      <div className="mt-3">
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : p._id)}
                          className="w-full flex items-center justify-between text-xs text-slate-500 hover:text-slate-700 pt-2 border-t border-slate-100 transition-colors"
                        >
                          <span className="font-semibold">Фойдаланиш тарихи ({p.usedBy.length} та)</span>
                          {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                        </button>

                        {isExpanded && (
                          <div className="mt-2 space-y-2 max-h-60 overflow-y-auto">
                            {p.usedBy.map((u, idx) => (
                              <div key={idx} className="rounded-xl bg-slate-50 border border-slate-100 p-2.5 text-xs space-y-1">
                                <div className="flex items-center justify-between">
                                  <span className="text-slate-400">{formatDate(u.usedAt)}</span>
                                  {u.appliedByRole && (
                                    <span className="px-1.5 py-0.5 rounded-full bg-blue-50 text-blue-600 font-semibold text-[10px]">
                                      {u.appliedByRole}
                                    </span>
                                  )}
                                </div>
                                {u.apartmentNumber && (
                                  <div className="flex items-center gap-1.5 text-slate-700 font-semibold">
                                    <Home size={11} className="text-slate-400 shrink-0" />
                                    Кв. №{u.apartmentNumber}
                                  </div>
                                )}
                                {u.clientName && (
                                  <div className="flex items-center gap-1.5 text-slate-600">
                                    <UserRound size={11} className="text-slate-400 shrink-0" />
                                    {u.clientName}
                                  </div>
                                )}
                                {u.appliedByName && (
                                  <div className="text-slate-500">Қўллаган: {u.appliedByName}</div>
                                )}
                                {u.discountAmount > 0 && (
                                  <div className="flex items-center justify-between pt-1 border-t border-slate-200">
                                    <span className="text-slate-400">Тежалди</span>
                                    <span className="font-bold text-emerald-600">-{formatCurrency(u.discountAmount)}</span>
                                  </div>
                                )}
                                {u.originalPrice > 0 && (
                                  <div className="flex items-center justify-between">
                                    <span className="text-slate-400">Асосий нарх</span>
                                    <span className="text-slate-500">{formatCurrency(u.originalPrice)}</span>
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      <Modal
        isOpen={showCreate}
        onClose={() => { setShowCreate(false); reset(); }}
        title="Янги промо-код яратиш"
        footer={
          <>
            <Button variant="secondary" onClick={() => { setShowCreate(false); reset(); }}>Бекор</Button>
            <Button loading={isSubmitting} onClick={handleSubmit(d => createMut.mutate(d))}>Яратиш</Button>
          </>
        }
      >
        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2">
            <label className="label">Код *</label>
            <input {...register('code')}
              className={`input uppercase font-mono tracking-widest ${errors.code ? 'border-red-400' : ''}`}
              placeholder="SUMMER2026" />
            {errors.code && <p className="form-error">{errors.code.message}</p>}
          </div>
          <div>
            <label className="label">Тури *</label>
            <select {...register('type')} className="input">
              <option value="percent">Фоиз чегирма (%)</option>
              <option value="fixed">Сумма чегирма (сўм)</option>
            </select>
          </div>
          <div>
            <label className="label">Қиймат *</label>
            <input {...register('value')} type="number" min="0" step="any"
              className={`input ${errors.value ? 'border-red-400' : ''}`} placeholder="10" />
            {errors.value && <p className="form-error">{errors.value.message}</p>}
          </div>
          <div>
            <label className="label">Максимал фойдаланиш</label>
            <input {...register('maxUses')} type="number" min="1" className="input" placeholder="1" />
          </div>
          <div>
            <label className="label">Амал муддати</label>
            <input {...register('validUntil')} type="date" className="input" />
          </div>
          <div className="col-span-2">
            <label className="label">Изоҳ</label>
            <input {...register('description')} className="input" placeholder="Промо-код ҳақида изоҳ..." />
          </div>
          <div className="col-span-2 p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-700">
            <strong>Эслатма:</strong> Сиз яратган промо-кодлар фақат сизнинг компаниянгизда ишлайди.
            Уларни фақат sales менежерлар квартира сотиш/брон жараёнида қўллай олишади.
          </div>
        </div>
      </Modal>
    </PageWrapper>
  );
}
