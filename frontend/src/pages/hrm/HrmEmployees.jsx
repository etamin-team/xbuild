import { useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import {
  File,
  FileArchive,
  FileImage,
  FileSpreadsheet,
  FileText,
  Loader2,
  Paperclip,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  Upload,
  User,
  X,
  Briefcase,
  Building2,
  PlusCircle,
  MinusCircle,
} from 'lucide-react';
import api from '../../api';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { Badge } from '../../components/common/Badge';
import { EmptyState } from '../../components/common/EmptyState';
import { TableCardSkeleton } from '../../components/common/Skeleton';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { formatCurrency } from '../../utils/format';
import { useNotify } from '../../hooks/useNotify';
import { useConfirm } from '../../hooks/useConfirm';
import { SumInput } from '../../components/common/SumInput';

const CONTRACT_LABELS = { full_time: 'Штат', part_time: 'Ярим штат', contract: 'Шартнома', intern: 'Стажёр' };
const STATUS_LABELS = { active: 'Фаол', on_leave: 'Таътилда', terminated: 'Ишдан кетган', probation: 'Синов' };
const STATUS_COLORS = { active: 'green', on_leave: 'yellow', terminated: 'red', probation: 'blue' };
const FILE_TYPE_LABELS = {
  photo: 'Фото',
  passport: 'Паспорт',
  contract: 'Шартнома',
  diploma: 'Диплом',
  certificate: 'Сертификат',
  resume: 'Резюме',
  other: 'Бошқа',
};

function getFileIcon(file) {
  const mime = (file?.mimeType || '').toLowerCase();
  const name = (file?.name || '').toLowerCase();

  if (mime.startsWith('image/') || /\.(png|jpg|jpeg|webp|gif|bmp|svg)$/.test(name)) return FileImage;
  if (mime.includes('sheet') || /\.(xls|xlsx|csv)$/.test(name)) return FileSpreadsheet;
  if (mime.includes('pdf') || mime.includes('word') || /\.(pdf|doc|docx|txt|rtf)$/.test(name)) return FileText;
  if (mime.includes('zip') || /\.(zip|rar|7z|tar|gz)$/.test(name)) return FileArchive;
  return File;
}

export default function HrmEmployeesPage() {
  const qc = useQueryClient();
  const notify = useNotify();
  const confirm = useConfirm();
  const avatarInputRef = useRef(null);
  const fileInputRef = useRef(null);

  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [showSecondPhone, setShowSecondPhone] = useState(false);
  const [employeeFiles, setEmployeeFiles] = useState([]);
  const [fileCategory, setFileCategory] = useState('other');
  const [fileUploading, setFileUploading] = useState(false);
  const [bonusTiers, setBonusTiers] = useState([]);

  const { data: depts = [] } = useQuery({
    queryKey: ['hrm-departments'],
    queryFn: () => api.get('/hrm/departments'),
    select: r => r.data || [],
  });

  const { data: empData, isLoading } = useQuery({
    queryKey: ['hrm-employees', search, deptFilter],
    queryFn: () => api.get('/hrm/employees', { params: { search, departmentId: deptFilter, limit: 200 } }),
    select: r => r.data || [],
  });
  const employees = empData || [];

  const { register, handleSubmit, reset, watch, setValue, formState: { errors, isSubmitting } } = useForm();
  const hasDepartments = depts.length > 0;

  const saveMut = useMutation({
    mutationFn: p => editing ? api.put('/hrm/employees/' + editing._id, p) : api.post('/hrm/employees', p),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hrm-employees'] });
      qc.invalidateQueries({ queryKey: ['hrm-stats'] });
      notify.success(editing ? 'Янгиланди' : 'Ходим қўшилди');
      setShowModal(false);
    },
    onError: e => notify.error(e.message || 'Хато'),
  });

  const terminateMut = useMutation({
    mutationFn: id => api.delete('/hrm/employees/' + id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hrm-employees'] });
      notify.success('Ходим ишдан чиқарилди');
    },
    onError: e => notify.error(e.message || 'Хато'),
  });

  const uploadToStorage = async (file, folder) => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('folder', folder);
    const res = await api.post('/storage/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
    return res?.data || {};
  };

  const onAvatarChoose = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarUploading(true);
    try {
      const folder = editing?._id ? `hrm/employees/${editing._id}/avatar` : 'hrm/employees/new/avatar';
      const uploaded = await uploadToStorage(file, folder);
      if (!uploaded.url) throw new Error('URL топилмади');
      setAvatarUrl(uploaded.url);
      notify.success('Аватар юкланди');
    } catch (err) {
      notify.error(err.message || 'Файл юкланмади');
    } finally {
      setAvatarUploading(false);
      e.target.value = '';
    }
  };

  const onFileChoose = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileUploading(true);
    try {
      const folder = editing?._id ? `hrm/employees/${editing._id}/files` : 'hrm/employees/new/files';
      const uploaded = await uploadToStorage(file, folder);
      if (!uploaded.url) throw new Error('URL топилмади');
      setEmployeeFiles(prev => [
        ...prev,
        {
          name: uploaded.originalName || file.name,
          url: uploaded.url,
          mimeType: uploaded.mimeType || file.type,
          size: uploaded.size || file.size,
          category: fileCategory,
          uploadedAt: new Date().toISOString(),
        },
      ]);
      notify.success('Файл қўшилди');
    } catch (err) {
      notify.error(err.message || 'Файл юкланмади');
    } finally {
      setFileUploading(false);
      e.target.value = '';
    }
  };

  const removeFile = (idx) => setEmployeeFiles(prev => prev.filter((_, i) => i !== idx));

  const openCreate = () => {
    setEditing(null);
    setAvatarUrl('');
    setEmployeeFiles([]);
    setShowSecondPhone(false);
    setBonusTiers([]);
    reset({
      firstName: '',
      lastName: '',
      middleName: '',
      phone: '',
      phoneSecondary: '',
      email: '',
      position: '',
      contractType: 'full_time',
      baseSalary: '',
      salaryType: 'fixed',
      commissionPercent: '',
      kpiPlan: '',
      kpiType: 'sales',
      bonusAt70: '',
      bonusAt100: '',
      hireDate: '',
      departmentId: '',
      status: 'active',
      address: '',
    });
    setShowModal(true);
  };

  const openEdit = (emp) => {
    setEditing(emp);
    setAvatarUrl(emp.photo || '');
    setEmployeeFiles(Array.isArray(emp.employeeFiles) ? emp.employeeFiles : []);
    setShowSecondPhone(Boolean(emp.phoneSecondary));
    setBonusTiers(Array.isArray(emp.bonusTiers) && emp.bonusTiers.length > 0 ? emp.bonusTiers.map(t => ({ minPercent: t.minPercent, bonusAmount: t.bonusAmount })) : []);
    reset({
      firstName: emp.firstName,
      lastName: emp.lastName,
      middleName: emp.middleName || '',
      phone: emp.phone || '',
      phoneSecondary: emp.phoneSecondary || '',
      email: emp.email || '',
      position: emp.position || '',
      contractType: emp.contractType || 'full_time',
      baseSalary: emp.baseSalary || '',
      salaryType: emp.salaryType || 'fixed',
      commissionPercent: emp.commissionPercent || '',
      kpiPlan: emp.kpiPlan || '',
      kpiType: emp.kpiType || 'sales',
      bonusAt70: emp.bonusAt70 || '',
      bonusAt100: emp.bonusAt100 || '',
      hireDate: emp.hireDate ? emp.hireDate.slice(0, 10) : '',
      departmentId: emp.departmentId?._id || emp.departmentId || '',
      status: emp.status || 'active',
      address: emp.address || '',
    });
    setShowModal(true);
  };

  return (
    <PageWrapper title="Ходимлар" actions={<Button icon={<Plus size={15} />} onClick={openCreate}>Ходим қўшиш</Button>}>
      <div className="flex flex-wrap gap-3 mb-4">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Ходим қидириш..."
            className="w-full pl-9 pr-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <select
          value={deptFilter}
          onChange={e => setDeptFilter(e.target.value)}
          className="px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm focus:outline-none"
        >
          <option value="">Барча бўлимлар</option>
          {depts.map(d => <option key={d._id} value={d._id}>{d.name}</option>)}
        </select>
      </div>

      {isLoading ? <TableCardSkeleton rows={6} cols={6} /> : employees.length === 0 ? (
        <EmptyState icon={User} title="Ходимлар йўқ" description="Биринчи ходимни қўшинг" action={<Button icon={<Plus size={15} />} onClick={openCreate}>Ходим қўшиш</Button>} />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/50">
              <tr>
                <th className="px-4 py-3 text-left font-medium text-slate-500">Ходим</th>
                <th className="px-4 py-3 text-left font-medium text-slate-500">Лавозим</th>
                <th className="px-4 py-3 text-left font-medium text-slate-500">Бўлим</th>
                <th className="px-4 py-3 text-left font-medium text-slate-500">Шартнома</th>
                <th className="px-4 py-3 text-right font-medium text-slate-500">Maosh</th>
                <th className="px-4 py-3 text-left font-medium text-slate-500">Holat</th>
                <th className="px-4 py-3 text-center font-medium text-slate-500">Amallar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {employees.map(emp => (
                <tr key={emp._id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full overflow-hidden bg-blue-100 dark:bg-blue-900/40 flex items-center justify-center text-blue-700 dark:text-blue-400 font-semibold text-sm">
                        {emp.photo
                          ? <img src={emp.photo} alt="" className="w-full h-full object-cover" />
                          : <span>{emp.firstName?.[0]}{emp.lastName?.[0]}</span>}
                      </div>
                      <div>
                        <div className="font-medium text-slate-900 dark:text-slate-100">{emp.lastName} {emp.firstName}</div>
                        <div className="text-xs text-slate-400 flex items-center gap-2 flex-wrap">
                          <span>{emp.employeeCode}</span>
                          {emp.phone && <span>? {emp.phone}</span>}
                          {emp.phoneSecondary && <span>? {emp.phoneSecondary}</span>}
                          {!!emp.employeeFiles?.length && (
                            <span className="inline-flex items-center gap-1 text-blue-500"><Paperclip size={12} />{emp.employeeFiles.length}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{emp.position || '-'}</td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{emp.departmentId?.name || '-'}</td>
                  <td className="px-4 py-3 text-slate-500">{CONTRACT_LABELS[emp.contractType] || emp.contractType}</td>
                  <td className="px-4 py-3 text-right font-medium text-slate-900 dark:text-slate-100">
                    <div>{emp.salaryType === 'percent' ? '—' : formatCurrency(emp.baseSalary)}</div>
                    {emp.commissionPercent > 0 && <div className="text-xs text-green-600 dark:text-green-400">+{emp.commissionPercent}% комиссия</div>}
                  </td>
                  <td className="px-4 py-3"><Badge variant={STATUS_COLORS[emp.status]}>{STATUS_LABELS[emp.status] || emp.status}</Badge></td>
                  <td className="px-4 py-3">
                    <div className="flex justify-center gap-2">
                      <button onClick={() => openEdit(emp)} className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded-lg transition-colors"><Pencil className="w-4 h-4" /></button>
                      {emp.status !== 'terminated' && (
                        <button
                          onClick={() => confirm({ title: 'Ходимни ишдан чиқаришни тасдиқлайсизми?', onConfirm: () => terminateMut.mutate(emp._id) })}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title={editing ? 'Ходимни таҳрирлаш' : 'Янги ходим'} size="lg">
        <form
          onSubmit={handleSubmit((d) => {
            saveMut.mutate({
              ...d,
              photo: avatarUrl || '',
              employeeFiles,
              phoneSecondary: showSecondPhone ? d.phoneSecondary : '',
              bonusTiers: bonusTiers.filter(t => t.minPercent > 0).map(t => ({
                minPercent: Number(t.minPercent),
                bonusAmount: Number(t.bonusAmount) || 0,
              })),
            });
          })}
          className="space-y-4"
        >
          <div className="flex items-center gap-3 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40">
            <button
              type="button"
              onClick={() => !avatarUploading && avatarInputRef.current?.click()}
              className="group relative w-16 h-16 rounded-full overflow-hidden bg-blue-100 dark:bg-blue-900/40 flex items-center justify-center text-blue-700 dark:text-blue-300 font-semibold text-xl ring-2 ring-transparent hover:ring-blue-300 transition-all"
            >
              {avatarUrl
                ? <img src={avatarUrl} alt="" className="w-full h-full object-cover" />
                : <span>{(editing?.firstName?.[0] || 'U')}{(editing?.lastName?.[0] || 'S')}</span>}

              {avatarUploading ? (
                <div className="absolute inset-0 bg-black/45 flex items-center justify-center">
                  <Loader2 size={22} className="animate-spin text-white" />
                </div>
              ) : (
                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/15 transition-colors" />
              )}
            </button>

            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Аватар юклаш</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Аватарни ўзгартириш учун доирага босинг
              </p>
              {avatarUrl && (
                <button
                  type="button"
                  onClick={() => setAvatarUrl('')}
                  className="mt-2 text-xs text-red-500 hover:text-red-600 px-2 py-1 rounded-md hover:bg-red-50"
                >
                  Ўчириш
                </button>
              )}
              <input ref={avatarInputRef} type="file" accept="image/*" className="hidden" onChange={onAvatarChoose} />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Familiya *</label>
              <input {...register('lastName', { required: 'Majburiy' })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500" />
              {errors.lastName && <p className="text-red-500 text-xs mt-1">{errors.lastName.message}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Ism *</label>
              <input {...register('firstName', { required: 'Majburiy' })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500" />
              {errors.firstName && <p className="text-red-500 text-xs mt-1">{errors.firstName.message}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Otasining ismi</label>
              <input {...register('middleName')} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Telefon</label>
              <input {...register('phone')} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500" />
              {!showSecondPhone && (
                <button
                  type="button"
                  onClick={() => setShowSecondPhone(true)}
                  className="mt-2 inline-flex items-center gap-1 text-xs text-blue-600 hover:text-blue-700 font-medium"
                >
                  <Phone size={12} /> Қўшимча телефон қўшиш
                </button>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Email</label>
              <input {...register('email')} type="email" className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
          </div>

          {showSecondPhone && (
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Qo'shimcha telefon</label>
              <div className="flex items-center gap-2">
                <input {...register('phoneSecondary')} className="flex-1 px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500" />
                <button type="button" onClick={() => setShowSecondPhone(false)} className="p-2 text-slate-400 hover:text-red-500 rounded-lg hover:bg-red-50"><X size={16} /></button>
              </div>
            </div>
          )}

          <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 bg-slate-50/70 dark:bg-slate-800/40 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 flex items-center justify-center">
                  <Briefcase size={14} />
                </div>
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">Иш жойи маълумотлари</p>
              </div>
              <span className="text-[11px] px-2 py-1 rounded-full bg-white/90 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-slate-500">
                Бўлимлар: {hasDepartments ? depts.length : 0}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Lavozim</label>
                <input
                  {...register('position')}
                  placeholder="Масалан: HR Manager"
                  className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="mb-1 flex items-center gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">
                  <Building2 size={14} className="text-blue-500" />
                  Bo'lim
                </label>
                <select
                  {...register('departmentId')}
                  disabled={!hasDepartments}
                  className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">{hasDepartments ? 'Танланмаган' : 'Бўлимлар мавжуд эмас'}</option>
                  {depts.map(d => <option key={d._id} value={d._id}>{d.name}</option>)}
                </select>
                <p className="mt-1 text-[11px] text-slate-500">
                  Бўлим танлаш ихтиёрий, лекин ҳисоботлар учун тавсия этилади.
                </p>
              </div>
            </div>

            {!hasDepartments && (
              <div className="text-xs rounded-lg border border-amber-200 bg-amber-50 text-amber-700 px-3 py-2">
                Аввал бўлим қўшинг, сўнг ходимни керакли бўлимга бириктиринг.
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Shartnoma turi</label>
              <select {...register('contractType')} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500">
                {Object.entries(CONTRACT_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Ishga kirgan sana</label>
              <input {...register('hireDate')} type="date" className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Maosh turi</label>
              <select {...register('salaryType')} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500">
                <option value="fixed">Фиксирлangan (оклад)</option>
                <option value="percent">Фоиз (комиссия)</option>
                <option value="mixed">Аралаш (оклад + фоиз)</option>
              </select>
            </div>
          </div>

          <div className="rounded-xl border border-green-200 dark:border-green-800/50 p-3 bg-green-50/50 dark:bg-green-900/10 space-y-3">
            <p className="text-sm font-semibold text-green-800 dark:text-green-300">💰 Маош созлашлари</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {watch('salaryType') !== 'percent' && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Базавий маош (сўм)</label>
                  <SumInput
                    value={watch('baseSalary') ?? ''}
                    onChange={(raw) => setValue('baseSalary', raw === '' ? '' : raw)}
                    placeholder="0"
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              )}
              {(watch('salaryType') === 'percent' || watch('salaryType') === 'mixed') && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Комиссия % (сотишдан)</label>
                  <input
                    {...register('commissionPercent')}
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    placeholder="Масалан: 1.5"
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <p className="text-xs text-slate-400 mt-1">Сотиш суммасидан фоиз (CRM дан автоматик олинади)</p>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">KPI Режа (ойлик, сўм)</label>
                <SumInput
                  value={watch('kpiPlan') ?? ''}
                  onChange={(raw) => setValue('kpiPlan', raw === '' ? '' : raw)}
                  placeholder="Масалан: 100 000 000"
                  className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">KPI тури</label>
                <select {...register('kpiType')} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500">
                  <option value="sales">Сотиш бўйича</option>
                  <option value="activity">Фаоллик бўйича</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Бонус 70–100% KPI (сўм)</label>
                <SumInput
                  value={watch('bonusAt70') ?? ''}
                  onChange={(raw) => setValue('bonusAt70', raw === '' ? '' : raw)}
                  placeholder="0"
                  className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Бонус 100%+ KPI (сўм)</label>
                <SumInput
                  value={watch('bonusAt100') ?? ''}
                  onChange={(raw) => setValue('bonusAt100', raw === '' ? '' : raw)}
                  placeholder="0"
                  className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
            <p className="text-xs text-slate-400">
              KPI режа 0 да катта бўлса, маош яратиш пайтида бонус автоматик ҳисобланади.
            </p>

            <div className="border-t border-green-200 dark:border-green-800/40 pt-3 mt-1">
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Кўп босқичли бонус (bonusAt70/100 ни алмаштиради)
                </p>
                <button
                  type="button"
                  onClick={() => setBonusTiers(prev => [...prev, { minPercent: '', bonusAmount: '' }])}
                  className="inline-flex items-center gap-1 text-xs text-blue-600 hover:text-blue-700 font-medium"
                >
                  <PlusCircle size={13} /> Босқич қўшиш
                </button>
              </div>
              {bonusTiers.length === 0 ? (
                <p className="text-xs text-slate-400 italic">Босқичлар йўқ — юқоридаги bonusAt70/100 ишлайди</p>
              ) : (
                <div className="space-y-2">
                  {bonusTiers.map((tier, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <div className="flex-1 flex items-center gap-1">
                        <span className="text-xs text-slate-400 whitespace-nowrap">≥</span>
                        <input
                          type="number"
                          min="0"
                          max="200"
                          value={tier.minPercent}
                          onChange={e => setBonusTiers(prev => prev.map((t, i) => i === idx ? { ...t, minPercent: e.target.value } : t))}
                          placeholder="70"
                          className="w-16 px-2 py-1.5 border border-slate-300 dark:border-slate-600 rounded-lg text-xs bg-white dark:bg-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500 text-center"
                        />
                        <span className="text-xs text-slate-400">%</span>
                      </div>
                      <span className="text-slate-300">→</span>
                      <div className="flex-1">
                        <SumInput
                          value={tier.bonusAmount ?? ''}
                          onChange={v => setBonusTiers(prev => prev.map((t, i) => i === idx ? { ...t, bonusAmount: v } : t))}
                          placeholder="500 000"
                          className="w-full px-2 py-1.5 border border-slate-300 dark:border-slate-600 rounded-lg text-xs bg-white dark:bg-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                        />
                      </div>
                      <span className="text-xs text-slate-400">сўм</span>
                      <button
                        type="button"
                        onClick={() => setBonusTiers(prev => prev.filter((_, i) => i !== idx))}
                        className="p-1 text-red-400 hover:text-red-600 rounded"
                      >
                        <MinusCircle size={14} />
                      </button>
                    </div>
                  ))}
                  <p className="text-xs text-slate-400">Катта фоиздан кичигига қараб текширилади</p>
                </div>
              )}
            </div>
          </div>

          {editing && (
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Holat</label>
              <select {...register('status')} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500">
                {Object.entries(STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Manzil</label>
            <input {...register('address')} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 bg-slate-50/70 dark:bg-slate-800/40">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Шахсий папка (файллар)</p>
              <div className="flex items-center gap-2">
                <select value={fileCategory} onChange={(e) => setFileCategory(e.target.value)} className="px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800">
                  {Object.entries(FILE_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  icon={Upload}
                  onClick={() => fileInputRef.current?.click()}
                  loading={fileUploading}
                >
                  Файл қўшиш
                </Button>
                <input ref={fileInputRef} type="file" className="hidden" onChange={onFileChoose} />
              </div>
            </div>

            {!employeeFiles.length ? (
              <p className="text-xs text-slate-500">Файллар ҳали қўшилмаган</p>
            ) : (
              <div className="space-y-2 max-h-44 overflow-auto pr-1">
                {employeeFiles.map((f, idx) => {
                  const Icon = getFileIcon(f);
                  return (
                    <div key={`${f.url}-${idx}`} className="flex items-center gap-3 p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                      <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-900/30 flex items-center justify-center">
                        <Icon size={16} className="text-blue-600 dark:text-blue-400" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">{f.name}</p>
                        <div className="text-[11px] text-slate-500 flex items-center gap-2">
                          <span>{FILE_TYPE_LABELS[f.category] || 'Boshqa'}</span>
                          {f.size ? <span>? {(f.size / 1024).toFixed(1)} KB</span> : null}
                        </div>
                      </div>
                      <a href={f.url} target="_blank" rel="noreferrer" className="text-xs text-blue-600 hover:text-blue-700 px-2 py-1 rounded-md hover:bg-blue-50">Ochish</a>
                      <button type="button" onClick={() => removeFile(idx)} className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-md">
                        <Trash2 size={14} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={() => setShowModal(false)}>Бекор</Button>
            <Button type="submit" loading={isSubmitting || saveMut.isPending}>Сақлаш</Button>
          </div>
        </form>
      </Modal>
    </PageWrapper>
  );
}

