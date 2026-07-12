import { useState, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Plus, Globe, Users, ToggleLeft, ToggleRight, ChevronRight, MessageSquare, Edit2, Eye, EyeOff, Lock } from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { StatusBadge } from '../../components/common/Badge';
import { PageSkeleton } from '../../components/common/Skeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { ModuleBadges } from '../../components/common/ModuleBadges';
import { formatDate } from '../../utils/format';
import { useNotify } from '../../hooks/useNotify';
import { useAuthStore } from '../../store/authStore';

function NoteTooltip({ note, onOpenModal }) {
  const [show, setShow] = useState(false);
  const timerRef = useRef(null);

  const handleMouseEnter = () => {
    clearTimeout(timerRef.current);
    setShow(true);
  };
  const handleMouseLeave = () => {
    timerRef.current = setTimeout(() => setShow(false), 150);
  };

  return (
    <span className="relative inline-flex" onMouseEnter={handleMouseEnter} onMouseLeave={handleMouseLeave}>
      <button
        onClick={onOpenModal}
        className="ml-1.5 p-0.5 rounded text-amber-500 hover:text-amber-600 hover:bg-amber-50 transition-colors"
        title="Изоҳ мавжуд"
      >
        <MessageSquare size={13} fill="currentColor" />
      </button>
      {show && (
        <div className="absolute left-6 top-1/2 -translate-y-1/2 z-50 w-56 bg-slate-900 text-white text-xs rounded-lg shadow-xl p-3 pointer-events-none">
          <p className="font-semibold text-amber-300 mb-1">Изоҳ:</p>
          <p className="leading-relaxed line-clamp-4">{note}</p>
          <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-slate-900" />
        </div>
      )}
    </span>
  );
}

const PLANS = ['trial', 'starter', 'warehouse_pro', 'professional', 'enterprise', 'sales_pro'];
const PLAN_LABELS = {
  trial: 'Trial',
  starter: 'Starter',
  warehouse_pro: 'Ombor',
  professional: 'Professional',
  enterprise: 'Enterprise',
  sales_pro: 'Sales Pro',
};
const ALL_MODULES = ['construction', 'warehouse', 'crm', 'finance', 'equipment', 'hrm', 'ai', 'cash', 'sales_department', 'buxgalteriya'];
const MODULE_LABELS = {
  construction: 'Қурилиш', warehouse: 'Омбор', crm: 'CRM', finance: 'Молия',
  equipment: 'Техника', hrm: 'HRM', ai: 'AI', cash: 'Касса', sales_department: 'Сотув бўлими',
  buxgalteriya: 'Бухгалтерия',
};
const PLAN_MODULES = {
  trial:        ['construction', 'warehouse', 'crm', 'finance', 'buxgalteriya'],
  starter:      ['construction', 'warehouse'],
  warehouse_pro:['warehouse'],
  professional: ['construction', 'warehouse', 'crm', 'finance', 'equipment', 'buxgalteriya'],
  enterprise:   ['construction', 'warehouse', 'crm', 'finance', 'equipment', 'hrm', 'ai', 'cash', 'sales_department', 'buxgalteriya'],
  sales_pro:    ['sales_department', 'cash', 'hrm', 'crm', 'buxgalteriya'],
};

export default function Tenants() {
  const qc = useQueryClient();
  const notify = useNotify();
  const user = useAuthStore(s => s.user);
  const canEdit = user?.role === 'super_admin' || user?.role === 'admin';

  const [showModal, setShowModal] = useState(false);
  const [editTenant, setEditTenant] = useState(null);
  const [showEditPass, setShowEditPass] = useState(false);
  const [showPassText, setShowPassText] = useState(false);
  const [detail, setDetail] = useState(null);
  const [search, setSearch] = useState('');
  const [noteModal, setNoteModal] = useState(null);

  const { data, isLoading } = useQuery({
    queryKey: ['tenants', search],
    queryFn: () => api.get(`/tenants?search=${search}&limit=100`),
    select: r => r.data,
  });

  const { data: detailData } = useQuery({
    queryKey: ['tenant-detail', detail],
    queryFn: () => api.get(`/tenants/${detail}`),
    select: r => r.data,
    enabled: !!detail,
  });

  const { register, handleSubmit, reset, watch, setValue, formState: { isSubmitting, errors } } = useForm({
    defaultValues: {
      subscription: { plan: 'professional', modules: ['construction', 'warehouse', 'crm', 'finance', 'equipment', 'buxgalteriya'] },
    },
  });

  const editForm = useForm({ defaultValues: { subscription: { modules: [] } } });

  const createMut = useMutation({
    mutationFn: d => api.post('/tenants', d),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tenants'] });
      notify.success('Компания яратилди');
      setShowModal(false);
      reset();
    },
    onError: e => notify.error(e.message),
  });

  const editMut = useMutation({
    mutationFn: ({ id, data }) => api.put(`/tenants/${id}`, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tenants'] });
      qc.invalidateQueries({ queryKey: ['tenant-detail', editTenant?._id] });
      notify.success('Компания маълумотлари янгиланди');
      setEditTenant(null);
      setShowEditPass(false);
    },
    onError: e => notify.error(e.message),
  });

  const toggleMut = useMutation({
    mutationFn: id => api.put(`/tenants/${id}/toggle`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['tenants'] }); notify.info('Ҳолат ўзгарди'); },
    onError: e => notify.error(e.message),
  });

  const openEdit = (tenant) => {
    setEditTenant(tenant);
    setShowEditPass(false);
    setShowPassText(false);
    editForm.reset({
      name: tenant.name,
      phone: tenant.phone || '',
      address: tenant.address || '',
      subscription: {
        plan: tenant.subscription?.plan || 'professional',
        modules: tenant.subscription?.modules || [],
      },
      adminPassword: '',
    });
  };

  const editModules = editForm.watch('subscription.modules') || [];
  const toggleEditModule = (mod) => {
    editForm.setValue('subscription.modules',
      editModules.includes(mod) ? editModules.filter(m => m !== mod) : [...editModules, mod]
    );
  };

  const onEditSubmit = (d) => {
    const payload = {
      name: d.name,
      phone: d.phone,
      address: d.address,
      subscription: { plan: d.subscription.plan, modules: d.subscription.modules },
    };
    if (d.adminPassword && d.adminPassword.trim()) {
      payload.adminPassword = d.adminPassword.trim();
    }
    editMut.mutate({ id: editTenant._id, data: payload });
  };

  const selectedModules = watch('subscription.modules') || [];

  const toggleModule = (mod) => {
    const current = selectedModules;
    setValue('subscription.modules', current.includes(mod) ? current.filter(m => m !== mod) : [...current, mod]);
  };

  const onSubmit = (d) => {
    if (!selectedModules.length) return;

    const payload = {
      name: d.name,
      slug: d.name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, ''),
      phone: d.phone,
      address: d.address,
      industry: 'construction',
      subscription: {
        plan: d.subscription?.plan || 'professional',
        modules: selectedModules,
        status: 'active',
        limits: { projects: 9999, users: 9999, warehouses: 9999, skus: 9999 },
      },
      notes: d.notes,
      adminFirstName: d.adminFirstName,
      adminLastName: d.adminLastName,
      adminEmail: d.adminEmail,
      adminPassword: d.adminPassword,
    };
    createMut.mutate(payload);
  };

  const closeModal = () => {
    setShowModal(false);
    reset({
      name: '',
      phone: '',
      address: '',
      adminFirstName: '',
      adminLastName: '',
      adminEmail: '',
      adminPassword: '',
      notes: '',
      subscription: { plan: 'professional', modules: ['construction', 'warehouse', 'crm', 'finance', 'equipment', 'buxgalteriya'] },
    });
  };

  return (
    <PageWrapper title="Компаниялар" subtitle="Тизимдаги барча компаниялар ва тенантлар"
      actions={<Button icon={<Plus size={15} />} onClick={() => setShowModal(true)}>Компания Қўшиш</Button>}
    >
      <div className="flex gap-3 mb-4">
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Номи ёки email..." className="input max-w-xs" autoComplete="off" />
      </div>

      {isLoading ? <PageSkeleton filters body="table" rows={6} cols={8} /> : !data?.length ? (
        <EmptyState icon={Globe} title="Компаниялар топилмади" />
      ) : (
        <div className="flex gap-4">
          <div className="table-wrap flex-1">
            <table className="table">
              <thead><tr>{['Компания','Email','Тариф','Модуллар','Фойдаланувчилар','Ҳолат','Қўшилган',''].map(h => <th key={h}>{h}</th>)}</tr></thead>
              <tbody>
                {data.map(t => (
                  <tr key={t._id} className={detail === t._id ? 'bg-blue-50' : ''}>
                    <td>
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 bg-indigo-100 rounded-lg flex items-center justify-center shrink-0">
                          <Globe size={15} className="text-indigo-600" />
                        </div>
                        <div>
                          <p className="font-semibold text-slate-900">{t.name}</p>
                          <p className="text-xs text-slate-400">{t.phone || '—'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="text-sm text-slate-500">{t.email}</td>
                    <td><span className="badge badge-purple">{PLAN_LABELS[t.subscription?.plan] || t.subscription?.plan}</span></td>
                    <td>
                      <ModuleBadges
                        modules={t.subscription?.modules}
                        max={3}
                        chipClassName="text-[10px] py-0"
                        className="max-w-[200px]"
                      />
                    </td>
                    <td>
                      <div className="flex items-center gap-1.5 text-slate-600">
                        <Users size={13} />
                        <span className="text-sm font-medium">{t.userCount || 0}</span>
                      </div>
                    </td>
                    <td>
                      <div className="flex items-center gap-0.5">
                        <StatusBadge status={t.isActive ? 'active' : 'inactive'} />
                        {t.notes && (
                          <NoteTooltip note={t.notes} onOpenModal={() => setNoteModal(t)} />
                        )}
                      </div>
                    </td>
                    <td className="text-slate-400 text-xs">{formatDate(t.createdAt)}</td>
                    <td>
                      <div className="flex items-center gap-1.5">
                        {canEdit && (
                          <button
                            onClick={() => openEdit(t)}
                            className="p-1.5 rounded-lg text-slate-400 hover:bg-blue-50 hover:text-blue-600 transition-colors"
                            title="Таҳрирлаш"
                          >
                            <Edit2 size={14} />
                          </button>
                        )}
                        <button
                          onClick={() => toggleMut.mutate(t._id)}
                          className={`p-1 rounded transition-colors ${t.isActive ? 'text-emerald-500 hover:text-red-500' : 'text-slate-400 hover:text-emerald-500'}`}
                          title={t.isActive ? 'Deaktivlash' : 'Aktivlash'}
                        >
                          {t.isActive ? <ToggleRight size={18} /> : <ToggleLeft size={18} />}
                        </button>
                        <button
                          onClick={() => setDetail(detail === t._id ? null : t._id)}
                          className="p-1 text-slate-400 hover:text-blue-600 transition-colors"
                          title="Batafsil"
                        >
                          <ChevronRight size={16} className={`transition-transform ${detail === t._id ? 'rotate-90' : ''}`} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {detail && detailData && (
            <div className="card p-5 w-72 shrink-0 self-start">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-slate-900 text-sm">{detailData.name}</h3>
                <button onClick={() => setDetail(null)} className="text-slate-400 hover:text-slate-600 text-lg leading-none">&times;</button>
              </div>
              <p className="text-xs text-slate-500 mb-3 font-semibold uppercase tracking-wide">Фойдаланувчилар ({detailData.users?.length || 0})</p>
              <div className="space-y-2">
                {(detailData.users || []).map(u => (
                  <div key={u._id} className="flex items-center gap-2.5 p-2 bg-slate-50 rounded-lg">
                    <div className="w-7 h-7 bg-blue-100 rounded-full flex items-center justify-center shrink-0">
                      <span className="text-blue-700 text-[10px] font-bold">{(u.firstName?.[0] || '') + (u.lastName?.[0] || '')}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-slate-800 truncate">{u.firstName} {u.lastName}</p>
                      <p className="text-[10px] text-slate-400 truncate">{u.email}</p>
                    </div>
                    <span className="badge badge-purple text-[9px] py-0">{u.role}</span>
                  </div>
                ))}
                {!detailData.users?.length && <p className="text-xs text-slate-400 text-center py-3">Фойдаланувчилар йўқ</p>}
              </div>
            </div>
          )}
        </div>
      )}

      <Modal isOpen={!!noteModal} onClose={() => setNoteModal(null)} title="Изоҳ / Коментария"
        footer={<Button variant="secondary" onClick={() => setNoteModal(null)}>Ёпиш</Button>}
      >
        {noteModal && (
          <div className="space-y-4">
            <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl">
              <div className="w-10 h-10 bg-indigo-100 rounded-lg flex items-center justify-center shrink-0">
                <Globe size={16} className="text-indigo-600" />
              </div>
              <div>
                <p className="font-bold text-slate-900">{noteModal.name}</p>
                <p className="text-xs text-slate-400">{noteModal.email}</p>
              </div>
            </div>
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl">
              <div className="flex items-center gap-2 mb-2">
                <MessageSquare size={14} className="text-amber-500" fill="currentColor" />
                <span className="text-xs font-bold text-amber-700 uppercase tracking-wide">Изоҳ</span>
              </div>
              <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">{noteModal.notes}</p>
            </div>
            <div className="flex gap-4 text-xs text-slate-400">
              <span>Қўшилган: <strong className="text-slate-600">{formatDate(noteModal.createdAt)}</strong></span>
              <span>Тариф: <strong className="text-slate-600">{PLAN_LABELS[noteModal.subscription?.plan] || noteModal.subscription?.plan}</strong></span>
            </div>
          </div>
        )}
      </Modal>

      {editTenant && (
        <Modal
          isOpen={!!editTenant}
          onClose={() => { setEditTenant(null); setShowEditPass(false); setShowPassText(false); }}
          title={`Таҳрирлаш: ${editTenant.name}`}
          footer={<>
            <Button variant="secondary" onClick={() => { setEditTenant(null); setShowEditPass(false); setShowPassText(false); }}>Бекор</Button>
            <Button loading={editMut.isPending} onClick={editForm.handleSubmit(onEditSubmit)}>Сақлаш</Button>
          </>}
        >
          <div className="space-y-5">
            <div>
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-3">Компания маълумотлари</p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Компания номи</label>
                  <input {...editForm.register('name')} className="input" placeholder="ABC Qurilish" />
                </div>
                <div>
                  <label className="label">Телефон</label>
                  <input {...editForm.register('phone')} className="input" placeholder="+998901234567" />
                </div>
                <div className="col-span-2">
                  <label className="label">Манзил</label>
                  <input {...editForm.register('address')} className="input" placeholder="Toshkent, Yunusobod" />
                </div>
              </div>
            </div>

            <div>
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-3">Обуна & Модуллар</p>
              <div className="mb-3">
                <label className="label">Тариф режими</label>
                <select {...editForm.register('subscription.plan', {
                  onChange: (e) => {
                    const mods = PLAN_MODULES[e.target.value];
                    if (mods) editForm.setValue('subscription.modules', mods);
                  },
                })} className="input">
                  {PLANS.map(p => <option key={p} value={p}>{PLAN_LABELS[p]}</option>)}
                </select>
              </div>
              <label className="label">Модуллар (рухсат этилган)</label>
              <p className="mb-2 text-[11px] text-slate-400">
                CRM ва Сотув бўлими алоҳида — CRM ўчирилса ҳам Сотув бўлими ёниқ қолса, сотув менюси кўринади.
              </p>
              <div className="flex flex-wrap gap-2">
                {ALL_MODULES.map(mod => (
                  <button
                    key={mod}
                    type="button"
                    onClick={() => toggleEditModule(mod)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                      editModules.includes(mod)
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-blue-300'
                    }`}
                  >
                    {MODULE_LABELS[mod]}
                  </button>
                ))}
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <button
                type="button"
                onClick={() => setShowEditPass(p => !p)}
                className="w-full flex items-center justify-between px-4 py-3 bg-slate-50 hover:bg-slate-100 transition-colors text-left"
              >
                <div className="flex items-center gap-2">
                  <Lock size={14} className="text-slate-500" />
                  <span className="text-sm font-semibold text-slate-700">Админ паролини ўзгартириш</span>
                  <span className="text-xs text-slate-400">(ихтиёрий)</span>
                </div>
                <span className="text-xs text-slate-400">{showEditPass ? 'Ёпиш ▲' : 'Очиш ▼'}</span>
              </button>

              {showEditPass && (
                <div className="px-4 py-4 space-y-3">
                  <div className="flex items-start gap-2 p-3 bg-amber-50 border border-amber-200 rounded-lg">
                    <span className="text-amber-500 text-sm mt-0.5">⚠</span>
                    <p className="text-xs text-amber-700">
                      Агар парол киритилмаса — эски парол сақланиб қолади. Камида 6 та белги.
                    </p>
                  </div>
                  <div>
                    <label className="label">Янги парол</label>
                    <div className="relative">
                      <input
                        {...editForm.register('adminPassword')}
                        type={showPassText ? 'text' : 'password'}
                        className="input pr-10"
                        placeholder="Янги паролни киритинг..."
                        autoComplete="new-password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassText(p => !p)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        {showPassText ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </Modal>
      )}

      <Modal isOpen={showModal} onClose={closeModal} title="Янги Компания Қўшиш"
        footer={<>
          <Button variant="secondary" onClick={closeModal}>Бекор</Button>
          <Button loading={isSubmitting} onClick={handleSubmit(onSubmit)}>Яратиш</Button>
        </>}
      >
        <div className="space-y-5">
          <div>
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-3">Компания маълумотлари</p>
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3">
                <div><label className="label">Компания номи *</label><input {...register('name', { required: 'Компания номини киритинг', minLength: { value: 3, message: 'Номи камида 3 та белгидан иборат бўлсин' } })} autoComplete="off" className={`input ${errors.name ? 'border-red-400' : ''}`} placeholder="ABC Qurilish MChJ" />{errors.name && <p className="form-error">{errors.name.message}</p>}</div>
                <div><label className="label">Телефон</label><input {...register('phone', { pattern: { value: /^\+?\d{9,15}$/, message: "Telefon raqamni to'g'ri formatda kiriting" } })} autoComplete="off" className={`input ${errors.phone ? 'border-red-400' : ''}`} placeholder="+998901234567" />{errors.phone && <p className="form-error">{errors.phone.message}</p>}</div>
              </div>
              <div><label className="label">Манзил</label><input {...register('address')} autoComplete="off" className="input" placeholder="Toshkent, Yunusobod" /></div>
            </div>
          </div>

          <div>
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-3">Обуна & Модуллар</p>
            <div className="mb-3">
              <label className="label">Тариф режаси</label>
              <select 
                {...register('subscription.plan', {
                  onChange: (e) => {
                    const plan = e.target.value;
                    if (PLAN_MODULES[plan]) {
                      setValue('subscription.modules', PLAN_MODULES[plan]);
                    }
                  }
                })} 
                className="input"
              >
                {PLANS.map(p => <option key={p} value={p}>{PLAN_LABELS[p]}</option>)}
              </select>
            </div>
            <label className="label">Модуллар</label>
            <div className="flex flex-wrap gap-2">
              {ALL_MODULES.map(mod => (
                <button
                  key={mod}
                  type="button"
                  onClick={() => toggleModule(mod)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                    selectedModules.includes(mod)
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-blue-300'
                  }`}
                >
                  {MODULE_LABELS[mod]}
                </button>
              ))}
            </div>
            {!selectedModules.length && <p className="form-error">Камида битта модул танлансин</p>}
          </div>

          <div>
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-3">Бош администратор</p>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label">Исм *</label><input {...register('adminFirstName', { required: 'Admin ismini kiriting', minLength: { value: 2, message: 'Ism kamida 2 ta belgidan iborat bo\'lsin' } })} autoComplete="off" className={`input ${errors.adminFirstName ? 'border-red-400' : ''}`} placeholder="Admin" />{errors.adminFirstName && <p className="form-error">{errors.adminFirstName.message}</p>}</div>
              <div><label className="label">Фамилия</label><input {...register('adminLastName')} autoComplete="off" className="input" placeholder="Adminov" /></div>
              <div><label className="label">Email *</label><input {...register('adminEmail', { required: 'Admin email kiriting', pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: "To'g'ri email kiriting" } })} type="email" autoComplete="new-password" className={`input ${errors.adminEmail ? 'border-red-400' : ''}`} placeholder="admin@company.com" />{errors.adminEmail && <p className="form-error">{errors.adminEmail.message}</p>}</div>
              <div><label className="label">Парол *</label><input {...register('adminPassword', { required: 'Admin parolini kiriting', minLength: { value: 8, message: 'Parol kamida 8 ta belgidan iborat bo\'lsin' } })} type="password" autoComplete="new-password" className={`input ${errors.adminPassword ? 'border-red-400' : ''}`} placeholder="••••••••" />{errors.adminPassword && <p className="form-error">{errors.adminPassword.message}</p>}</div>
            </div>
          </div>

          <div>
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-3">Қўшимча маълумот</p>
            <div className="flex flex-col gap-3">
              <div>
                <label className="label">Изоҳ / Коментария</label>
                <textarea {...register('notes')} className="input" rows="3" placeholder="Компания ҳақида қўшимча изоҳ ёки эслатмалар..."></textarea>
              </div>
            </div>
          </div>
        </div>
      </Modal>
    </PageWrapper>
  );
}
