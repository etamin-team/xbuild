import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import { Building2, ImagePlus, X } from 'lucide-react';
import api from '../../api';
import { Modal } from '../../components/common/Modal';
import { Button } from '../../components/common/Button';
import { optNum } from './projectFormSchema';

const schema = z.object({
  name:    z.string().min(3, 'Камида 3 та белги киритинг'),
  address: z.string().min(3, 'Манзилни киритинг'),
  totalArea: optNum(0),
  livingArea: optNum(0),
});

function toDefaults(cx) {
  if (!cx) return { name: '', address: '', totalArea: '', livingArea: '' };
  return {
    name: cx.name || '',
    address: cx.address || '',
    totalArea: cx.totalArea || '',
    livingArea: cx.livingArea || '',
  };
}

export function ComplexFormModal({ apiConfig, isOpen, onClose, complex = null, onSuccess }) {
  const isEdit = !!complex;
  const qc = useQueryClient();
  const fileRef = useRef(null);

  const [coverImage, setCoverImage] = useState(null);
  const [uploading, setUploading]   = useState(false);

  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema),
    defaultValues: toDefaults(complex),
  });

  useEffect(() => {
    if (isOpen) {
      reset(toDefaults(complex));
      setCoverImage(
        complex?.images?.[0] ? { url: complex.images[0], preview: complex.images[0] } : null
      );
    }
  }, [isOpen, complex]);

  const uploadCover = async (file) => {
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('folder', 'projects/covers');
      const res = await api.post('/storage/upload', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      if (res?.data?.url) {
        setCoverImage({ url: res.data.url, preview: URL.createObjectURL(file) });
      }
    } catch { toast.error('Расм юклашда хато'); }
    setUploading(false);
  };

  const { projectsApi } = apiConfig;
  const createMut = useMutation({ mutationFn: (d) => api.post(projectsApi, d) });
  const updateMut = useMutation({ mutationFn: (d) => api.put(`${projectsApi}/${complex?._id}`, d) });

  const onSubmit = handleSubmit(async (data) => {
    const payload = {
      ...data,
      isComplex: true,
      images: coverImage?.url ? [coverImage.url] : [],
    };
    if (!isEdit) payload.status = 'planned';

    const action = isEdit ? updateMut.mutateAsync(payload) : createMut.mutateAsync(payload);
    await toast.promise(action, {
      loading: isEdit ? 'Сақланмоқда...' : 'Яратилмоқда...',
      success: isEdit ? 'Мажмуа янгиланди' : 'Мажмуа яратилди',
      error: (e) => e?.message || 'Хато юз берди',
    });

    qc.invalidateQueries({ queryKey: ['projects-grouped'] });
    qc.invalidateQueries({ queryKey: ['projects'] });
    qc.invalidateQueries({ queryKey: ['projects-complexes'] });
    onSuccess?.();
    onClose();
  });

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? 'Мажмуани таҳрирлаш' : 'Янги мажмуа яратиш'}
      size="md"
      footer={(
        <>
          <Button variant="secondary" onClick={onClose}>Бекор</Button>
          <Button loading={isSubmitting || uploading} onClick={onSubmit}>
            {isEdit ? 'Сақлаш' : 'Мажмуа яратиш'}
          </Button>
        </>
      )}
    >
      <div className="space-y-4">

        <div>
          <input
            ref={fileRef} type="file" accept="image/*" className="hidden"
            onChange={(e) => uploadCover(e.target.files?.[0])}
          />
          {coverImage ? (
            <div className="relative rounded-2xl overflow-hidden h-44 bg-slate-100 group">
              <img src={coverImage.preview} alt="cover" className="w-full h-full object-cover" />
              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/90 text-sm font-semibold text-slate-800 hover:bg-white transition-colors"
                >
                  <ImagePlus size={15} /> Алмаштириш
                </button>
                <button
                  type="button"
                  onClick={() => setCoverImage(null)}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-500/90 text-sm font-semibold text-white hover:bg-red-500 transition-colors"
                >
                  <X size={15} /> Ўчириш
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="w-full h-44 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 hover:border-indigo-300 hover:bg-indigo-50/40 transition-all flex flex-col items-center justify-center gap-2 group"
            >
              {uploading ? (
                <div className="w-8 h-8 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin" />
              ) : (
                <>
                  <div className="w-12 h-12 rounded-2xl bg-slate-100 group-hover:bg-indigo-100 flex items-center justify-center transition-colors">
                    <ImagePlus size={22} className="text-slate-400 group-hover:text-indigo-500" />
                  </div>
                  <div className="text-center">
                    <p className="text-sm font-semibold text-slate-500 group-hover:text-indigo-600 transition-colors">
                      Мажмуа расми қўшиш
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">JPG, PNG · Мажмуа обложкаси</p>
                  </div>
                </>
              )}
            </button>
          )}
        </div>

        <div>
          <label className="label">Мажмуа номи *</label>
          <input
            {...register('name')}
            placeholder="Янги Ҳаёт ТЖМ"
            className={`input ${errors.name ? 'border-red-400' : ''}`}
            autoFocus
          />
          {errors.name && <p className="form-error">{errors.name.message}</p>}
        </div>

        <div>
          <label className="label">Манзил *</label>
          <input
            {...register('address')}
            placeholder="Тошкент, Чилонзор тумани"
            className={`input ${errors.address ? 'border-red-400' : ''}`}
          />
          {errors.address && <p className="form-error">{errors.address.message}</p>}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="label">Брутто майдон (м²)</label>
            <input {...register('totalArea', { valueAsNumber: true })} type="number" min="0" placeholder="5000" className="input" />
            <p className="text-[11px] text-slate-400 mt-1">Жами қурилиш майдони</p>
          </div>
          <div>
            <label className="label">Яшаш майдон (сотиладиган, м²)</label>
            <input {...register('livingArea', { valueAsNumber: true })} type="number" min="0" placeholder="3000" className="input" />
            <p className="text-[11px] text-slate-400 mt-1">Таннарх / 1 м² фақат шу майдонга бўлинади</p>
          </div>
        </div>

      </div>
    </Modal>
  );
}
