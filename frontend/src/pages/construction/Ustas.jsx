import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import { Plus, Edit2, Eye, EyeOff, HardHat, Building2, X as XIcon, KeyRound } from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { StatusBadge } from '../../components/common/Badge';
import { EmptyState } from '../../components/common/EmptyState';
import { PageSkeleton } from '../../components/common/Skeleton';
import { getInitials, formatDate } from '../../utils/format';
import { useConfirm } from '../../hooks/useConfirm';
import { useAuthStore } from '../../store/authStore';
import { cn } from '../../utils/cn';

const createSchema = z.object({
  firstName: z.string().min(2, 'Камида 2 та белги'),
  lastName:  z.string().min(2, 'Камида 2 та белги'),
  email:     z.string().email('Нотўғри email'),
  phone:     z.string().optional(),
  password:  z.string().min(6, 'Камида 6 та белги'),
});

const editSchema = z.object({
  firstName: z.string().min(2, 'Камида 2 та белги').optional().or(z.literal('')),
  lastName:  z.string().min(2, 'Камида 2 та белги').optional().or(z.literal('')),
  email:     z.string().email('Нотўғри email').optional().or(z.literal('')),
  phone:     z.string().optional(),
  password:  z.string().min(6, 'Камида 6 та белги').optional().or(z.literal('')),
});

function BlocksMultiSelect({ blocks, selectedIds, onChange }) {
  const toggle = (id) => {
    onChange(selectedIds.includes(id) ? selectedIds.filter((x) => x !== id) : [...selectedIds, id]);
  };
  if (!blocks.length) {
    return (
      <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-700">
        Ҳозирча блоклар йўқ. Объектларда комплексга блок қўшинг ёки алоҳида объект яратинг.
      </div>
    );
  }
  return (
    <div className="border border-slate-200 rounded-xl overflow-hidden">
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap gap-1.5 p-2.5 bg-slate-50 border-b border-slate-200">
          {selectedIds.map((id) => {
            const b = blocks.find((x) => x._id === id);
            if (!b) return null;
            return (
              <span key={id} className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-indigo-100 text-indigo-800 text-xs font-medium">
                <Building2 size={11} />
                {b.name || b.blockName}
                <button type="button" onClick={() => toggle(id)} className="ml-0.5 hover:text-indigo-900">
                  <XIcon size={11} />
                </button>
              </span>
            );
          })}
        </div>
      )}
      <div className="max-h-44 overflow-y-auto divide-y divide-slate-100">
        {blocks.map((b) => {
          const active = selectedIds.includes(b._id);
          return (
            <button
              key={b._id}
              type="button"
              onClick={() => toggle(b._id)}
              className={cn(
                'w-full flex items-center gap-2.5 px-3 py-2 text-left text-sm transition-colors',
                active ? 'bg-blue-50' : 'hover:bg-slate-50',
              )}
            >
              <div className={cn(
                'w-4 h-4 rounded border flex items-center justify-center shrink-0',
                active ? 'bg-blue-600 border-blue-600' : 'border-slate-300',
              )}>
                {active && (
                  <svg viewBox="0 0 12 12" className="w-3 h-3 text-white" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M2 6.5L5 9.5L10 3" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </div>
              <span className="flex-1 truncate text-slate-800">{b.name || b.blockName}</span>
              {b.qrCode && <span className="text-[10px] font-mono text-slate-400">{b.qrCode}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function Ustas() {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const currentUser = useAuthStore(s => s.user);
  const isAdmin = currentUser?.role === 'admin' || currentUser?.role === 'super_admin';

  const [showCreate, setShowCreate] = useState(false);
  const [createBlockIds, setCreateBlockIds] = useState([]);

  const [editUser, setEditUser] = useState(null);
  const [editBlockIds, setEditBlockIds] = useState([]);
  const [showEditPass, setShowEditPass] = useState(false);
  const [showEditPassText, setShowEditPassText] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['ustas'],
    queryFn: () => api.get('/users?onlyUstas=true&limit=200'),
    select: r => r.data?.data || r.data || [],
  });

  const { data: blocks = [] } = useQuery({
    queryKey: ['projects', 'blocks-list'],
    queryFn: () => api.get('/projects?blocks=true&limit=500'),
    select: (r) => r?.data?.data || r?.data || [],
    enabled: showCreate || !!editUser,
  });

  const createForm = useForm({ resolver: zodResolver(createSchema) });
  const editForm   = useForm({ resolver: zodResolver(editSchema) });

  const createMut = useMutation({
    mutationFn: d => api.post('/users', { ...d, role: 'usta', assignedBlocks: createBlockIds }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ustas'] });
      qc.invalidateQueries({ queryKey: ['work-journal'] });
      toast.success('Уста яратилди');
      setShowCreate(false);
      createForm.reset();
      setCreateBlockIds([]);
    },
    onError: e => toast.error(e?.message || 'Хато'),
  });

  const editMut = useMutation({
    mutationFn: ({ id, data }) => api.put(`/users/${id}`, { ...data, assignedBlocks: editBlockIds }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ustas'] });
      qc.invalidateQueries({ queryKey: ['work-journal'] });
      toast.success('Маълумотлар янгиланди');
      closeEdit();
    },
    onError: e => toast.error(e?.message || 'Хато'),
  });

  const toggleActiveMut = useMutation({
    mutationFn: ({ id, isActive }) => api.put(`/users/${id}`, { isActive }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ustas'] });
      qc.invalidateQueries({ queryKey: ['work-journal'] });
    },
  });

  const openEdit = (u) => {
    setEditUser(u);
    setEditBlockIds((u.assignedBlocks || []).map((b) => (b._id || b)));
    setShowEditPass(false);
    setShowEditPassText(false);
    editForm.reset({
      firstName: u.firstName || '',
      lastName:  u.lastName  || '',
      email:     u.email     || '',
      phone:     u.phone     || '',
      password:  '',
    });
  };

  const closeEdit = () => {
    setEditUser(null);
    setEditBlockIds([]);
    setShowEditPass(false);
    setShowEditPassText(false);
  };

  const onEditSubmit = (d) => {
    const payload = {};
    if (d.firstName) payload.firstName = d.firstName;
    if (d.lastName)  payload.lastName  = d.lastName;
    if (d.email)     payload.email     = d.email;
    if (d.phone !== undefined) payload.phone = d.phone;
    if (d.password && d.password.trim()) payload.password = d.password.trim();
    if (!editBlockIds.length) { toast.error('Устага камида 1 та блок бириктиринг'); return; }
    editMut.mutate({ id: editUser._id, data: payload });
  };

  return (
    <PageWrapper
      title="Усталар"
      subtitle="Қурилиш жамоаси — блокларга бириктирилган усталар"
      actions={
        <Button icon={<Plus size={15} />} onClick={() => setShowCreate(true)}>
          Уста қўшиш
        </Button>
      }
    >
      {!isAdmin && (
        <div className="card p-3 mb-4 bg-amber-50 border-amber-200 text-xs text-amber-800">
          <strong>Эслатма:</strong> Сиз фақат <code className="px-1 py-0.5 bg-amber-100 rounded font-mono">usta</code> ролидаги фойдаланувчиларни яратиш/таҳрирлаш мумкинсиз.
        </div>
      )}

      {isLoading ? <PageSkeleton filters={false} body="table" rows={6} cols={7} /> : !(data || []).length ? (
        <EmptyState
          icon={HardHat}
          title="Усталар йўқ"
          description="Биринчи устани қўшинг"
        />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>{['Уста', 'Email', 'Телефон', 'Блоклар', 'Ҳолат', 'Қўшилган', 'Амаллар'].map(h => <th key={h}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {(data || []).map(u => {
                const isOwn = currentUser?._id === u._id;
                return (
                  <tr key={u._id}>
                    <td>
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 bg-amber-100 rounded-full flex items-center justify-center shrink-0">
                          <span className="text-amber-700 text-xs font-bold">{getInitials(u.firstName, u.lastName)}</span>
                        </div>
                        <div>
                          <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                            {u.firstName} {u.lastName}
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 text-[9px] font-bold uppercase">
                              <HardHat size={9} className="mr-0.5" />usta
                            </span>
                          </p>
                          {isOwn && <span className="text-[10px] text-blue-500 font-medium">Сиз</span>}
                        </div>
                      </div>
                    </td>
                    <td className="text-slate-500 text-sm">{u.email}</td>
                    <td className="text-slate-400 text-xs">{u.phone || '—'}</td>
                    <td>
                      {u.assignedBlocks?.length ? (
                        <div className="flex flex-wrap gap-1">
                          {u.assignedBlocks.slice(0, 2).map((b) => (
                            <span key={b._id || b} className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-medium">
                              <Building2 size={9} />
                              {b.name || b.blockName || '—'}
                            </span>
                          ))}
                          {u.assignedBlocks.length > 2 && (
                            <span className="text-[10px] text-slate-400">+{u.assignedBlocks.length - 2}</span>
                          )}
                        </div>
                      ) : <span className="text-slate-300 text-xs">—</span>}
                    </td>
                    <td><StatusBadge status={u.isActive ? 'active' : 'inactive'} /></td>
                    <td className="text-slate-400 text-xs">{formatDate(u.createdAt)}</td>
                    <td>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => openEdit(u)}
                          className="p-1.5 rounded-lg text-slate-400 hover:bg-blue-50 hover:text-blue-600 transition-colors"
                          title="Таҳрирлаш"
                        >
                          <Edit2 size={14} />
                        </button>
                        {!isOwn && (
                          u.isActive ? (
                            <button
                              onClick={async () => {
                                const ok = await confirm({ title: 'Деактивлаш', message: `${u.firstName} ${u.lastName} кира олмайди.`, confirmText: 'Деактивлаш', variant: 'warning' });
                                if (ok) toggleActiveMut.mutate({ id: u._id, isActive: false });
                              }}
                              className="text-xs text-red-500 hover:text-red-700 font-medium px-1"
                            >
                              Деактивлаш
                            </button>
                          ) : (
                            <button
                              onClick={async () => {
                                const ok = await confirm({ title: 'Фаоллаштириш', message: `${u.firstName} ${u.lastName} қайта фаол қилинади.`, confirmText: 'Фаоллаштириш', variant: 'success' });
                                if (ok) toggleActiveMut.mutate({ id: u._id, isActive: true });
                              }}
                              className="text-xs text-emerald-600 hover:text-emerald-800 font-medium px-1"
                            >
                              Фаоллаштириш
                            </button>
                          )
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal isOpen={showCreate} onClose={() => { setShowCreate(false); createForm.reset(); setCreateBlockIds([]); }}
        title="Янги уста"
        footer={<>
          <Button variant="secondary" onClick={() => { setShowCreate(false); createForm.reset(); setCreateBlockIds([]); }}>Бекор</Button>
          <Button loading={createMut.isPending} onClick={createForm.handleSubmit(d => {
            if (!createBlockIds.length) { toast.error('Устага камида 1 та блок бириктиринг'); return; }
            createMut.mutate(d);
          })}>Яратиш</Button>
        </>}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="label">Исм *</label>
            <input {...createForm.register('firstName')} className={`input ${createForm.formState.errors.firstName ? 'border-red-400' : ''}`} placeholder="Алишер" />
            {createForm.formState.errors.firstName && <p className="form-error">{createForm.formState.errors.firstName.message}</p>}
          </div>
          <div>
            <label className="label">Фамилия *</label>
            <input {...createForm.register('lastName')} className={`input ${createForm.formState.errors.lastName ? 'border-red-400' : ''}`} placeholder="Каримов" />
            {createForm.formState.errors.lastName && <p className="form-error">{createForm.formState.errors.lastName.message}</p>}
          </div>
          <div className="sm:col-span-2">
            <label className="label">Email *</label>
            <input {...createForm.register('email')} type="email" className={`input ${createForm.formState.errors.email ? 'border-red-400' : ''}`} placeholder="usta@company.com" />
            {createForm.formState.errors.email && <p className="form-error">{createForm.formState.errors.email.message}</p>}
          </div>
          <div className="sm:col-span-2">
            <label className="label">Телефон</label>
            <input {...createForm.register('phone')} className="input" placeholder="+998901234567" />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Парол *</label>
            <input {...createForm.register('password')} type="password" className={`input ${createForm.formState.errors.password ? 'border-red-400' : ''}`} placeholder="Камида 6 та белги" />
            {createForm.formState.errors.password && <p className="form-error">{createForm.formState.errors.password.message}</p>}
          </div>
          <div className="sm:col-span-2">
            <label className="label">Иш блоклари</label>
              <p className="text-[11px] text-slate-400 mb-2">Уста ишлайдиган блокларни танланг (шарт — камида 1 та)</p>
            <BlocksMultiSelect
              blocks={blocks}
              selectedIds={createBlockIds}
              onChange={setCreateBlockIds}
            />
          </div>
        </div>
      </Modal>

      {editUser && (
        <Modal isOpen={!!editUser} onClose={closeEdit}
          title={`Таҳрирлаш: ${editUser.firstName} ${editUser.lastName}`}
          footer={<>
            <Button variant="secondary" onClick={closeEdit}>Бекор</Button>
            <Button loading={editMut.isPending} onClick={editForm.handleSubmit(onEditSubmit)}>Сақлаш</Button>
          </>}
        >
          <div className="space-y-5">
            <div>
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-3">Шахсий маълумотлар</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="label">Исм</label>
                  <input {...editForm.register('firstName')} className={`input ${editForm.formState.errors.firstName ? 'border-red-400' : ''}`} />
                  {editForm.formState.errors.firstName && <p className="form-error">{editForm.formState.errors.firstName.message}</p>}
                </div>
                <div>
                  <label className="label">Фамилия</label>
                  <input {...editForm.register('lastName')} className={`input ${editForm.formState.errors.lastName ? 'border-red-400' : ''}`} />
                  {editForm.formState.errors.lastName && <p className="form-error">{editForm.formState.errors.lastName.message}</p>}
                </div>
                <div>
                  <label className="label">Email</label>
                  <input {...editForm.register('email')} type="email" className={`input ${editForm.formState.errors.email ? 'border-red-400' : ''}`} />
                  {editForm.formState.errors.email && <p className="form-error">{editForm.formState.errors.email.message}</p>}
                </div>
                <div>
                  <label className="label">Телефон</label>
                  <input {...editForm.register('phone')} className="input" placeholder="+998901234567" />
                </div>
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <button type="button"
                onClick={() => { setShowEditPass(p => !p); setShowEditPassText(false); }}
                className="w-full flex items-center justify-between px-4 py-3 bg-slate-50 hover:bg-slate-100 transition-colors text-left"
              >
                <div className="flex items-center gap-2">
                  <KeyRound size={14} className="text-slate-500" />
                  <span className="text-sm font-semibold text-slate-700">Паролни ўзгартириш</span>
                  <span className="text-xs text-slate-400">(ихтиёрий)</span>
                </div>
                <span className="text-xs text-slate-400">{showEditPass ? '▲' : '▼'}</span>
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
                        {...editForm.register('password')}
                        type={showEditPassText ? 'text' : 'password'}
                        className={`input pr-10 ${editForm.formState.errors.password ? 'border-red-400' : ''}`}
                        placeholder="Янги паролни киритинг..."
                        autoComplete="new-password"
                      />
                      <button type="button"
                        onClick={() => setShowEditPassText(p => !p)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        {showEditPassText ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>
                    {editForm.formState.errors.password && <p className="form-error">{editForm.formState.errors.password.message}</p>}
                  </div>
                </div>
              )}
            </div>

            <div>
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-3">Иш блоклари</p>
              <BlocksMultiSelect
                blocks={blocks}
                selectedIds={editBlockIds}
                onChange={setEditBlockIds}
              />
            </div>
          </div>
        </Modal>
      )}
    </PageWrapper>
  );
}
