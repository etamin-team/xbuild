import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Upload } from 'lucide-react';
import { Modal } from '../../components/common/Modal';
import { Button } from '../../components/common/Button';
import { useAuthStore } from '../../store/authStore';
import api from '../../api';

const PAYMENT_TYPE_OPTIONS = [
  { id: 'cash', label: 'Нақд' },
  { id: 'installment', label: 'Муддатли тўлов' },
  { id: 'mortgage', label: 'Ипотека' },
  { id: 'mixed', label: 'Аралаш' },
];

export function UploadTemplateModal({ onClose, onUploaded }) {
  const { user } = useAuthStore();
  const isSuper = user?.role === 'super_admin';
  const qc = useQueryClient();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [paymentTypes, setPaymentTypes] = useState(['installment', 'mortgage', 'mixed']);
  const [file, setFile] = useState(null);
  const [isGlobal, setIsGlobal] = useState(isSuper);
  const [uploading, setUploading] = useState(false);

  const togglePT = (id) => {
    setPaymentTypes((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const submit = async () => {
    if (!file) return toast.error('DOCX файлни танланг');
    if (!paymentTypes.length) return toast.error('Камида битта тўлов турини танланг');

    const fd = new FormData();
    fd.append('file', file);
    fd.append('name', name || file.name.replace(/\.docx$/i, ''));
    fd.append('description', description);
    fd.append('paymentTypes', JSON.stringify(paymentTypes));
    fd.append('isGlobal', String(!!isGlobal));

    setUploading(true);
    try {
      const res = await api.post('/sales-department/contracts/templates', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success('Шаблон юкланди');
      qc.invalidateQueries({ queryKey: ['contract-templates'] });
      onUploaded?.(res.data);
    } catch (e) {
      toast.error(e?.message || 'Юклашда хато');
    } finally {
      setUploading(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Янги DOCX шаблон юклаш"
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={uploading}>
            Бекор қилиш
          </Button>
          <Button onClick={submit} loading={uploading} icon={Upload}>
            Юклаш
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <label className="label">Шаблон номи *</label>
          <input
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Масалан: Муддатли тўлов шартномаси"
          />
        </div>

        <div>
          <label className="label">DOCX файл *</label>
          <input
            type="file"
            accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            className="input file:mr-3 file:py-1 file:px-3 file:rounded-lg file:border-0 file:bg-blue-50 file:text-blue-700 file:font-medium"
          />
          <p className="text-[11px] text-slate-400 mt-1">
            Макс. 10 МБ. Юклангандан сўнг шаблон конструкторида placeholder'ларни жойлаштирасиз.
          </p>
        </div>

        <div>
          <label className="label">Қисқа изоҳ</label>
          <input
            className="input"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Қандай ҳолатларда қўлланилади"
          />
        </div>

        <div>
          <label className="label">Қайси тўлов турлари учун</label>
          <div className="flex flex-wrap gap-2 mt-1">
            {PAYMENT_TYPE_OPTIONS.map((opt) => {
              const active = paymentTypes.includes(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => togglePT(opt.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
                    active
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-slate-600 border-slate-300 hover:border-slate-400'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {isSuper && (
          <label className="flex items-start gap-3 p-3 rounded-xl border border-amber-200 bg-amber-50 cursor-pointer">
            <input
              type="checkbox"
              checked={isGlobal}
              onChange={(e) => setIsGlobal(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-amber-600"
            />
            <div className="flex-1">
              <p className="text-sm font-semibold text-amber-900">Глобал шаблон</p>
              <p className="text-xs text-amber-700">
                Барча тенантлар учун кўринади. Super-admin сифатида тавсия этилади.
              </p>
            </div>
          </label>
        )}
      </div>
    </Modal>
  );
}
