import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { X, Camera, FileText, Ruler, DoorOpen, DollarSign, Save, Home, Images, Plus, Wind, ArrowUpRight, ArrowDownLeft } from 'lucide-react';
import api from '../../../api';
import { useApartmentsApi } from '../apiConfig';
import { SumInput } from '../../../components/common/SumInput';
import { STATUS_SOLID, STATUS_LABEL, ROOM_OPTS } from '../constants';
import { getFloorPlanImages } from '../utils';

export function ApartmentEditModal({ apt, onClose, onSaved }) {
  const cfg = useApartmentsApi();
  const fileInputRef = useRef(null);
  const qc = useQueryClient();
  const initialFloorPlanImages = getFloorPlanImages(apt).map((url, idx) => ({
    url,
    name: `Floor plan ${idx + 1}`,
  }));

  const [form, setForm] = useState({
    status: apt.status || 'available',
    rooms: apt.rooms || 1,
    area: apt.area || 50,
    pricePerSqm: apt.pricePerSqm || 0,
    hasBalcony: apt.hasBalcony || false,
    balconyView: apt.balconyView || null,
    view: apt.view || 'street',
    notes: apt.notes || '',
  });
  const [floorPlanImages, setFloorPlanImages] = useState(initialFloorPlanImages);
  const [isUploading, setIsUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const totalPrice = (form.area || 0) * (form.pricePerSqm || 0);
  const set = (k) => (e) =>
    setForm((p) => ({ ...p, [k]: e.target.type === 'number' ? Number(e.target.value) || 0 : e.target.value }));

  const uploadImages = async (files) => {
    if (!files?.length) return;
    const remaining = MAX_FLOOR_PLAN_IMAGES - floorPlanImages.length;
    if (remaining <= 0) {
      toast.error(`Максимум ${MAX_FLOOR_PLAN_IMAGES} та расм`);
      return;
    }

    const toUpload = Array.from(files).slice(0, remaining);
    setIsUploading(true);
    for (let i = 0; i < toUpload.length; i++) {
      const file = toUpload[i];
      try {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('folder', 'apartments/floor-plans');
        const res = await api.post('/storage/upload', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
        if (res?.data?.url) {
          setFloorPlanImages((prev) => [...prev, {
            url: res.data.url,
            key: res.data.key,
            name: file.name,
            preview: URL.createObjectURL(file),
          }]);
        }
      } catch {
        toast.error(`${file.name || 'Расм'} юклашда хато`);
      }
    }
    setIsUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeFloorPlan = (idx) => setFloorPlanImages((prev) => prev.filter((_, i) => i !== idx));

  const handleSave = async () => {
    const floorPlanUrls = floorPlanImages.map((img) => img.url).filter(Boolean).slice(0, MAX_FLOOR_PLAN_IMAGES);
    const payload = {
      ...form,
      totalPrice,
      floor_plan_images: floorPlanUrls,
      floor_plan_image: floorPlanUrls[0] || '',
    };
    setIsSaving(true);
    try {
      await api.put(`${cfg.apartmentsApi}/${apt._id}`, payload);
      qc.invalidateQueries({ queryKey: [cfg.queryKeyApartments] });
      toast.success(`Квартира №${apt.number} янгиланди`);
      onSaved?.({ ...apt, ...payload });
      onClose();
    } catch (e) {
      toast.error(e?.message || 'Хато юз берди');
    } finally { setIsSaving(false); }
  };

  return (
    <div className="fixed inset-0 z-9999 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">

        <div className={`flex items-center justify-between px-6 py-4 shrink-0 ${STATUS_SOLID[form.status] || 'bg-slate-600'}`}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
              <span className="text-white font-bold text-sm">{apt.number}</span>
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Квартира №{apt.number} — Таҳрирлаш</h2>
              <p className="text-white/70 text-xs">{apt.floor}-қават • {apt.entrance}-подъезд</p>
            </div>
          </div>
          <button onClick={onClose} className="flex items-center justify-center w-8 h-8 rounded-lg bg-white/20 text-white hover:bg-white/30 transition-colors">
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">

          <div>
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1.5">
              <Home size={12} />Ҳолат
            </label>
            <div className="grid grid-cols-4 gap-2">
              {Object.entries(STATUS_LABEL).map(([k, v]) => (
                <button key={k} type="button" onClick={() => setForm((p) => ({ ...p, status: k }))}
                  className={`py-2.5 rounded-xl text-xs font-semibold border-2 transition-all ${form.status === k
                    ? k === 'available' ? 'border-emerald-500 bg-emerald-500 text-white shadow-md shadow-emerald-200'
                      : k === 'reserved' ? 'border-amber-500 bg-amber-500 text-white shadow-md shadow-amber-200'
                        : k === 'sold' ? 'border-blue-500 bg-blue-500 text-white shadow-md shadow-blue-200'
                          : 'border-red-500 bg-red-500 text-white shadow-md shadow-red-200'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1.5">
              <DoorOpen size={12} />Хоналар сони
            </label>
            <div className="grid grid-cols-4 gap-2">
              {ROOM_OPTS.map((r) => (
                <button key={r.v} type="button" onClick={() => setForm((p) => ({ ...p, rooms: r.v }))}
                  className={`py-2.5 rounded-xl text-xs font-semibold border-2 transition-all ${form.rooms === r.v
                    ? 'border-blue-500 bg-blue-500 text-white shadow-md shadow-blue-200'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-blue-200 hover:bg-blue-50'
                    }`}
                >
                  {r.l}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1.5">
              <Wind size={12} />Балкон
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setForm((p) => ({ ...p, hasBalcony: true }))}
                className={`py-2.5 rounded-xl text-xs font-semibold border-2 flex items-center justify-center gap-2 transition-all ${
                  form.hasBalcony
                    ? 'border-cyan-500 bg-cyan-500 text-white shadow-md shadow-cyan-200'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-cyan-200 hover:bg-cyan-50'
                }`}>
                <Wind size={12} className={form.hasBalcony ? 'text-white' : 'text-cyan-500'} />
                Балкон бор
              </button>
              <button type="button" onClick={() => setForm((p) => ({ ...p, hasBalcony: false, balconyView: null }))}
                className={`py-2.5 rounded-xl text-xs font-semibold border-2 transition-all ${
                  !form.hasBalcony
                    ? 'border-slate-500 bg-slate-500 text-white shadow-md shadow-slate-200'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                }`}>
                Балкон йўқ
              </button>
            </div>

            {form.hasBalcony && (
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setForm((p) => ({ ...p, balconyView: p.balconyView === 'outside' ? null : 'outside' }))}
                  className={`py-2 rounded-xl text-xs font-semibold border-2 flex items-center justify-center gap-1.5 transition-all ${
                    form.balconyView === 'outside'
                      ? 'border-sky-500 bg-sky-500 text-white shadow-md shadow-sky-200'
                      : 'border-slate-200 bg-white text-slate-500 hover:border-sky-200 hover:bg-sky-50 hover:text-sky-700'
                  }`}>
                  <ArrowUpRight size={13} className={form.balconyView === 'outside' ? 'text-white' : 'text-sky-400'} />
                  Ташқарига қараган
                </button>
                <button type="button" onClick={() => setForm((p) => ({ ...p, balconyView: p.balconyView === 'inside' ? null : 'inside' }))}
                  className={`py-2 rounded-xl text-xs font-semibold border-2 flex items-center justify-center gap-1.5 transition-all ${
                    form.balconyView === 'inside'
                      ? 'border-emerald-500 bg-emerald-500 text-white shadow-md shadow-emerald-200'
                      : 'border-slate-200 bg-white text-slate-500 hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-700'
                  }`}>
                  <ArrowDownLeft size={13} className={form.balconyView === 'inside' ? 'text-white' : 'text-emerald-400'} />
                  Ичкарига қараган
                </button>
              </div>
            )}
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1.5">
              <ArrowUpRight size={12} />Кўриниш йўналиши
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { v: 'street',    label: 'Ташқари',    sub: 'Кўча томон',   icon: <ArrowUpRight size={14} />,  on: 'border-rose-500   bg-rose-500   text-white shadow-md shadow-rose-200',   off: 'border-slate-200 bg-white text-slate-600 hover:border-rose-200   hover:bg-rose-50   hover:text-rose-700' },
                { v: 'courtyard', label: 'Ичкари',     sub: 'Ҳовли томон',  icon: <ArrowDownLeft size={14} />, on: 'border-purple-500 bg-purple-500 text-white shadow-md shadow-purple-200', off: 'border-slate-200 bg-white text-slate-600 hover:border-purple-200 hover:bg-purple-50 hover:text-purple-700' },
                { v: 'both',      label: 'Икки томон', sub: 'Ташқари + ичкари', icon: <span className="flex"><ArrowUpRight size={11} /><ArrowDownLeft size={11} /></span>, on: 'border-slate-700 bg-slate-700 text-white shadow-md shadow-slate-300', off: 'border-slate-200 bg-white text-slate-600 hover:border-slate-400 hover:bg-slate-100' },
              ].map(({ v, label, sub, icon, on, off }) => (
                <button key={v} type="button" onClick={() => setForm((p) => ({ ...p, view: v }))}
                  className={`py-3 rounded-xl text-xs font-semibold border-2 flex flex-col items-center justify-center gap-1 transition-all ${form.view === v ? on : off}`}>
                  <span className={form.view === v ? 'text-white' : ''}>{icon}</span>
                  <span className="font-bold">{label}</span>
                  <span className={`text-[9px] font-normal opacity-75`}>{sub}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1.5">
              <Ruler size={12} />Майдон ва нарх
            </label>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Майдон (м²)</label>
                <input type="number" min="1" step="0.5" value={form.area} onChange={set('area')} className="input" placeholder="65" />
              </div>
              <div>
                <label className="label">1 м² нархи (сўм)</label>
                <SumInput
                  value={form.pricePerSqm}
                  onChange={(raw) => setForm((p) => ({ ...p, pricePerSqm: raw === '' ? 0 : raw }))}
                  placeholder="8 000 000"
                  className="input"
                />
              </div>
            </div>
            <div className={`mt-3 p-3.5 rounded-xl border ${totalPrice > 0 ? 'bg-emerald-50 border-emerald-200' : 'bg-slate-50 border-slate-200'}`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                  <DollarSign size={13} className={totalPrice > 0 ? 'text-emerald-600' : 'text-slate-400'} />
                  Жами нарх
                </span>
                <span className={`text-sm font-bold ${totalPrice > 0 ? 'text-emerald-700' : 'text-slate-400'}`}>
                  {totalPrice > 0 ? new Intl.NumberFormat('uz-UZ').format(totalPrice) + ' so\'m' : '—'}
                </span>
              </div>
              {totalPrice > 0 && (
                <p className="text-[11px] text-emerald-600 mt-1">
                  {form.area}м² × {new Intl.NumberFormat('uz-UZ').format(form.pricePerSqm)} сўм
                </p>
              )}
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1.5">
              <FileText size={12} />Изоҳ
            </label>
            <textarea value={form.notes} onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
              placeholder="Квартира ҳақида қўшимча маълумот..." rows={3} className="input resize-none" />
          </div>

          <div>
            <div className="flex items-center justify-between mb-2 gap-2">
              <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide flex items-center gap-1.5">
                <Images size={12} />Расм / Floor plan
              </label>
              <span className="text-[11px] text-slate-400">{floorPlanImages.length}/{MAX_FLOOR_PLAN_IMAGES}</span>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/jpg"
              multiple
              className="hidden"
              onChange={(e) => uploadImages(e.target.files)}
            />

            <div className="rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 p-3">
              {floorPlanImages.length === 0 && !isUploading ? (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full h-28 rounded-xl border border-slate-200 bg-white flex flex-col items-center justify-center gap-2 text-slate-400 hover:border-blue-300 hover:text-blue-500 transition-colors"
                >
                  <Camera size={22} />
                  <span className="text-xs font-medium">Расм юклаш</span>
                </button>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  {floorPlanImages.map((img, idx) => (
                    <div key={`${img.url}-${idx}`} className="relative rounded-lg overflow-hidden border border-slate-200 bg-white group">
                      <img src={img.preview || img.url} alt={`floor-plan-${idx + 1}`} className="w-full h-24 object-cover" />
                      <button
                        type="button"
                        onClick={() => removeFloorPlan(idx)}
                        className="absolute top-1 right-1 w-6 h-6 rounded-full bg-white/95 text-red-500 flex items-center justify-center shadow opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ))}
                  {floorPlanImages.length < MAX_FLOOR_PLAN_IMAGES && (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isUploading}
                      className="h-24 rounded-lg border-2 border-dashed border-slate-200 bg-white text-slate-400 hover:border-blue-300 hover:text-blue-500 transition-colors flex flex-col items-center justify-center gap-1 disabled:opacity-60"
                    >
                      {isUploading
                        ? <div className="w-5 h-5 rounded-full border-2 border-blue-400 border-t-transparent animate-spin" />
                        : <><Plus size={18} /><span className="text-[10px] font-semibold">Қўшиш</span></>}
                    </button>
                  )}
                </div>
              )}
              {isUploading && (
                <p className="text-[11px] text-blue-500 mt-2">Расм юкланмоқда...</p>
              )}
            </div>
          </div>
        </div>

        <div className="shrink-0 px-6 py-4 border-t border-slate-100 bg-slate-50/80 flex items-center justify-between">
          <button onClick={onClose} className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-100 transition-colors">
            Бекор
          </button>
          <button onClick={handleSave} disabled={isSaving}
            className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 transition-colors shadow-md shadow-blue-200">
            {isSaving ? <div className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" /> : <Save size={15} />}
            Сақлаш
          </button>
        </div>
      </div>
    </div>
  );
}


