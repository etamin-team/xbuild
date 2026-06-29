import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  FileText, Upload, Trash2, Pencil, CheckCircle2, Download, Globe2, Plus,
} from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { EmptyState } from '../../components/common/EmptyState';
import api from '../../api';
import { TemplateConstructor } from './TemplateConstructor';
import { UploadTemplateModal } from './UploadTemplateModal';

const PAYMENT_TYPE_LABELS = {
  cash: 'Нақд',
  installment: 'Муддатли тўлов',
  mortgage: 'Ипотека',
  mixed: 'Аралаш',
};

export default function ContractTemplates() {
  const { user } = useAuthStore();
  const isAdmin = user?.role === 'admin' || user?.role === 'super_admin';
  const qc = useQueryClient();

  const [editingId, setEditingId] = useState(null);
  const [uploadOpen, setUploadOpen] = useState(false);

  const { data: templates = [], isLoading } = useQuery({
    queryKey: ['contract-templates'],
    queryFn: () => api.get('/sales-department/contracts/templates'),
    select: (r) => r?.data || [],
  });

  const removeMut = useMutation({
    mutationFn: (id) => api.delete(`/sales-department/contracts/templates/${id}`),
    onSuccess: () => {
      toast.success('Шаблон ўчирилди');
      qc.invalidateQueries({ queryKey: ['contract-templates'] });
    },
    onError: (e) => toast.error(e?.message || 'Хато'),
  });

  const toggleActiveMut = useMutation({
    mutationFn: ({ id, isActive }) => api.put(`/sales-department/contracts/templates/${id}`, { isActive }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['contract-templates'] }),
  });

  const editing = templates.find((t) => t._id === editingId) || null;

  return (
    <PageWrapper
      title="Шартнома шаблонлари"
      subtitle="DOCX шаблонларни юкланг ва визуал конструкторда placeholder'ларни жойлаштиринг"
      actions={
        isAdmin && (
          <Button icon={Plus} onClick={() => setUploadOpen(true)}>
            Янги шаблон
          </Button>
        )
      }
    >
      {isLoading ? (
        <div className="card p-6">
          <p className="text-sm text-slate-400">Юкланмоқда...</p>
        </div>
      ) : !templates.length ? (
        <div className="card">
          <EmptyState
            icon={FileText}
            title="Ҳозирча шаблонлар йўқ"
            description="DOCX файлни юкланг ва конструкторда placeholder'ларни жойлаштиринг — қолгани автоматик."
            action={
              isAdmin && (
                <Button icon={Upload} onClick={() => setUploadOpen(true)}>
                  Биринчи шаблонни юклаш
                </Button>
              )
            }
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {templates.map((t) => (
            <div
              key={t._id}
              className={`card p-5 flex flex-col gap-3 transition-opacity ${t.isActive ? '' : 'opacity-60'}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-semibold text-slate-900 text-sm truncate">{t.name}</p>
                    {t.isGlobal && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded-full">
                        <Globe2 size={10} /> ГЛОБАЛ
                      </span>
                    )}
                    {!t.isActive && (
                      <span className="text-[10px] font-medium bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded-full">
                        Нофаол
                      </span>
                    )}
                  </div>
                  {t.description && (
                    <p className="text-xs text-slate-500 mt-1 line-clamp-2">{t.description}</p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(t.paymentTypes || []).map((pt) => (
                  <span
                    key={pt}
                    className="text-[10px] font-medium bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded-full"
                  >
                    {PAYMENT_TYPE_LABELS[pt] || pt}
                  </span>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-500">
                <div className="bg-slate-50 rounded-lg px-2.5 py-1.5">
                  <p className="text-slate-400">Placeholder'лар</p>
                  <p className="font-bold text-slate-700 text-sm">{(t.placeholders || []).length}</p>
                </div>
                <div className="bg-slate-50 rounded-lg px-2.5 py-1.5">
                  <p className="text-slate-400">Mapping'лар</p>
                  <p className="font-bold text-slate-700 text-sm">{(t.mappings || []).length}</p>
                </div>
              </div>

              {t.createdBy && (
                <p className="text-[10px] text-slate-400 truncate">
                  Юклаган: {`${t.createdBy.firstName || ''} ${t.createdBy.lastName || ''}`.trim()}
                  {t.createdAt && ` • ${new Date(t.createdAt).toLocaleDateString('uz-UZ')}`}
                </p>
              )}

              <div className="mt-auto pt-3 border-t border-slate-100 flex items-center gap-2">
                {isAdmin && (
                  <Button
                    variant="primary"
                    size="sm"
                    icon={Pencil}
                    onClick={() => setEditingId(t._id)}
                    className="flex-1"
                  >
                    Конструктор
                  </Button>
                )}
                {t.fileUrl && (
                  <a
                    href={t.fileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="DOCX-ни юклаб олиш"
                    className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                  >
                    <Download size={14} />
                  </a>
                )}
                {isAdmin && (
                  <>
                    <button
                      onClick={() => toggleActiveMut.mutate({ id: t._id, isActive: !t.isActive })}
                      className={`p-2 rounded-lg border ${t.isActive ? 'border-amber-200 text-amber-600 hover:bg-amber-50' : 'border-emerald-200 text-emerald-600 hover:bg-emerald-50'}`}
                      title={t.isActive ? 'Нофаол қилиш' : 'Фаоллаштириш'}
                    >
                      <CheckCircle2 size={14} />
                    </button>
                    <button
                      onClick={() => {
                        if (window.confirm(`"${t.name}" шаблонини ўчиришни тасдиқлайсизми?`)) {
                          removeMut.mutate(t._id);
                        }
                      }}
                      className="p-2 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                      title="Ўчириш"
                    >
                      <Trash2 size={14} />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {uploadOpen && (
        <UploadTemplateModal
          onClose={() => setUploadOpen(false)}
          onUploaded={(tpl) => {
            setUploadOpen(false);
            setEditingId(tpl._id);
          }}
        />
      )}

      {editing && (
        <TemplateConstructor
          template={editing}
          onClose={() => setEditingId(null)}
        />
      )}
    </PageWrapper>
  );
}
