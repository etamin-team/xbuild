import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Plus, FileText, Trash2, ExternalLink, AlertTriangle } from 'lucide-react';
import api from '../../api';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { StatusBadge } from '../../components/common/Badge';
import { EmptyState } from '../../components/common/EmptyState';
import { TableCardSkeleton } from '../../components/common/Skeleton';
import { formatDate } from '../../utils/format';
import { useNotify } from '../../hooks/useNotify';
import { useConfirm } from '../../hooks/useConfirm';

const DOC_TYPES = { contract: 'Шартнома', id_card: 'ID карта', diploma: 'Диплом', certificate: 'Сертификат', order: 'Буйруқ', other: 'Бошқа' };
const DOC_COLORS = { contract: 'blue', id_card: 'purple', diploma: 'green', certificate: 'yellow', order: 'orange', other: 'gray' };
const DOC_ICONS = { contract: '📄', id_card: '🪪', diploma: '🎓', certificate: '📜', order: '📋', other: '📎' };

export default function HrmDocuments({ employees = [] }) {
  const qc = useQueryClient();
  const notify = useNotify();
  const confirm = useConfirm();
  const [showModal, setShowModal] = useState(false);
  const [empFilter, setEmpFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['hrm-documents', empFilter, typeFilter],
    queryFn: () => api.get('/hrm/documents', { params: { employeeId: empFilter, type: typeFilter, limit: 200 } }),
    select: r => r.data?.data || r.data || [],
  });
  const docs = data || [];

  const { register, handleSubmit, reset, formState: { isSubmitting } } = useForm();

  const saveMut = useMutation({
    mutationFn: p => api.post('/hrm/documents', p),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['hrm-documents'] }); notify.success('Ҳужжат қўшилди'); setShowModal(false); },
    onError: e => notify.error(e.message || 'Хато'),
  });

  const deleteMut = useMutation({
    mutationFn: id => api.delete('/hrm/documents/' + id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['hrm-documents'] }); notify.success('Ўчирилди'); },
    onError: e => notify.error(e.message || 'Хато'),
  });

  const openCreate = () => {
    reset({ employeeId: '', type: 'contract', title: '', fileUrl: '', expiresAt: '', notes: '' });
    setShowModal(true);
  };

  const isExpiringSoon = date => {
    if (!date) return false;
    const d = new Date(date);
    const now = new Date();
    return (d - now) < 30 * 24 * 60 * 60 * 1000 && d > now;
  };

  const isExpired = date => date && new Date(date) < new Date();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3 items-center">
        <select value={empFilter} onChange={e => setEmpFilter(e.target.value)}
          className="px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm focus:outline-none">
          <option value="">Барча ходимлар</option>
          {employees.map(e => <option key={e._id} value={e._id}>{e.lastName} {e.firstName}</option>)}
        </select>
        <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)}
          className="px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm focus:outline-none">
          <option value="">Барча турлар</option>
          {Object.entries(DOC_TYPES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <Button onClick={openCreate} size="sm" icon={Plus}>Ҳужжат қўшиш</Button>
      </div>

      {isLoading ? <TableCardSkeleton rows={6} cols={6} /> : docs.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="Ҳужжатлар йўқ"
          description="Ходимларнинг шартномалари ва ҳужжатларини сақланг"
          action={<Button icon={<Plus size={15} />} onClick={openCreate}>Ҳужжат қўшиш</Button>}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {docs.map(doc => (
            <div key={doc._id} className={['bg-white dark:bg-slate-800 rounded-xl border p-4 flex flex-col gap-3', isExpired(doc.expiresAt) ? 'border-red-300 dark:border-red-700' : isExpiringSoon(doc.expiresAt) ? 'border-yellow-300 dark:border-yellow-700' : 'border-slate-200 dark:border-slate-700'].join(' ')}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span className="text-2xl">{DOC_ICONS[doc.type] || '📎'}</span>
                  <div>
                    <div className="font-medium text-slate-900 dark:text-slate-100 text-sm">{doc.title}</div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {doc.employeeId?.lastName} {doc.employeeId?.firstName}
                    </div>
                  </div>
                </div>
                <StatusBadge color={DOC_COLORS[doc.type]}>{DOC_TYPES[doc.type]}</StatusBadge>
              </div>

              {doc.expiresAt && (
                <div className={['flex items-center gap-1.5 text-xs', isExpired(doc.expiresAt) ? 'text-red-600 dark:text-red-400' : isExpiringSoon(doc.expiresAt) ? 'text-yellow-600 dark:text-yellow-400' : 'text-slate-500'].join(' ')}>
                  {(isExpired(doc.expiresAt) || isExpiringSoon(doc.expiresAt)) && <AlertTriangle className="w-3.5 h-3.5" />}
                  Амал қилиш муддати: {formatDate(doc.expiresAt)}
                  {isExpired(doc.expiresAt) && ' (муддати ўтди)'}
                  {isExpiringSoon(doc.expiresAt) && ' (муддати яқинлашмоқда)'}
                </div>
              )}

              {doc.notes && <div className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{doc.notes}</div>}

              <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-700">
                <div className="text-xs text-slate-400">{formatDate(doc.createdAt)}</div>
                <div className="flex gap-2">
                  {doc.fileUrl && (
                    <a href={doc.fileUrl} target="_blank" rel="noreferrer"
                      className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded-lg transition-colors">
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}
                  <button
                    onClick={() => confirm({ title: 'Ҳужжатни ўчиришни тасдиқлайсизми?', onConfirm: () => deleteMut.mutate(doc._id) })}
                    className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg transition-colors">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title="Ҳужжат қўшиш">
        <form onSubmit={handleSubmit(d => saveMut.mutate(d))} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Ходим *</label>
            <select {...register('employeeId', { required: true })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none">
              <option value="">Танланг...</option>
              {employees.map(e => <option key={e._id} value={e._id}>{e.lastName} {e.firstName}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Тури</label>
              <select {...register('type')} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none">
                {Object.entries(DOC_TYPES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Муддат</label>
              <input {...register('expiresAt')} type="date" className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none" />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Номи *</label>
            <input {...register('title', { required: true })} placeholder="Меҳнат шартномаси №123" className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Файл URL (линк)</label>
            <input {...register('fileUrl')} type="url" placeholder="https://..." className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Изоҳ</label>
            <textarea {...register('notes')} rows={2} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 focus:outline-none resize-none" />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={() => setShowModal(false)}>Бекор</Button>
            <Button type="submit" loading={isSubmitting || saveMut.isPending}>Сақлаш</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
