import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { X, Loader2, Warehouse } from 'lucide-react';
import api from '../../../api';
import { useApartmentsApi } from '../apiConfig';
import { SumInput } from '../../../components/common/SumInput';

export function AddBasementModal({ projectId, onClose, onSaved }) {
  const cfg = useApartmentsApi();
  const qc = useQueryClient();
  const [form, setForm] = useState({
    units: 10,
    areaPerUnit: 50,
    pricePerSqm: 0,
    startNumber: 'B-01',
  });
  const [saving, setSaving] = useState(false);

  const set = (k) => (e) =>
    setForm((p) => ({ ...p, [k]: e.target.type === 'number' ? Number(e.target.value) || 0 : e.target.value }));

  const totalArea = form.units * form.areaPerUnit;
  const totalPrice = totalArea * form.pricePerSqm;

  const handleSave = async () => {
    if (!form.units || form.units < 1) return toast.error('Подвал сонини киритинг');
    setSaving(true);
    try {
      const res = await api.post(`${cfg.apartmentsApi}/bulk`, {
        projectId,
        floors: 0, entrances: 0, apartmentsPerFloor: 0,
        startingNumber: '', pricePerSqm: 0, defaultArea: 0,
        basementUnits: form.units,
        basementTotalArea: totalArea,
        basementPricePerSqm: form.pricePerSqm,
        basementStartNumber: form.startNumber || 'B-01',
      });
      qc.invalidateQueries({ queryKey: [cfg.queryKeyApartments] });
      toast.success(`${res?.data?.count || form.units} та подвал яратилди`);
      onSaved?.();
      onClose();
    } catch (e) {
      toast.error(e?.message || 'Хато юз берди');
    } finally { setSaving(false); }
  };

  return (
    <div className="fixed inset-0 z-9999 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden">

        <div className="flex items-center justify-between px-6 py-4 bg-amber-600">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
              <Warehouse size={20} className="text-white" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Подвал хоналарини яратиш</h2>
              <p className="text-white/70 text-xs">Янги подвал хоналарини қўшинг</p>
            </div>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-lg bg-white/20 text-white hover:bg-white/30 flex items-center justify-center transition-colors">
            <X size={16} />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4">

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5 block">
                Подвал сони
              </label>
              <input type="number" min="1" max="500" value={form.units}
                onChange={set('units')}
                className="input w-full" placeholder="10" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5 block">
                Бошланғич рақам
              </label>
              <input type="text" value={form.startNumber}
                onChange={set('startNumber')}
                className="input w-full" placeholder="B-01" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5 block">
                Майдон (м² / хона)
              </label>
              <input type="number" min="1" value={form.areaPerUnit}
                onChange={set('areaPerUnit')}
                className="input w-full" placeholder="50" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5 block">
                Нарх (м² учун)
              </label>
              <SumInput
                value={form.pricePerSqm}
                onChange={(raw) => setForm((p) => ({ ...p, pricePerSqm: raw === '' ? 0 : raw }))}
                placeholder="0"
                className="input w-full"
              />
            </div>
          </div>

          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 grid grid-cols-3 gap-3 text-center">
            <div>
              <p className="text-[11px] text-amber-600 font-semibold uppercase tracking-wide">Хоналар</p>
              <p className="text-lg font-bold text-amber-800 mt-0.5">{form.units}</p>
            </div>
            <div>
              <p className="text-[11px] text-amber-600 font-semibold uppercase tracking-wide">Умумий майдон</p>
              <p className="text-lg font-bold text-amber-800 mt-0.5">{totalArea} м²</p>
            </div>
            <div>
              <p className="text-[11px] text-amber-600 font-semibold uppercase tracking-wide">Умумий қиймат</p>
              <p className="text-lg font-bold text-amber-800 mt-0.5">
                {totalPrice > 0 ? new Intl.NumberFormat('uz-UZ', { notation: 'compact', maximumFractionDigits: 1 }).format(totalPrice) : '—'}
              </p>
            </div>
          </div>

          <p className="text-[11px] text-slate-400">
            Подвал хоналари -1 қаватда яратилади ва шахматкада "Подвал қисми" бўлимида кўрсатилади.
          </p>
        </div>

        <div className="px-6 pb-5 flex justify-end gap-3">
          <button onClick={onClose} className="btn-secondary">Бекор қилиш</button>
          <button onClick={handleSave} disabled={saving || !form.units}
            className="btn-primary flex items-center gap-2 bg-amber-600 border-amber-600 hover:bg-amber-700 disabled:opacity-60">
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Warehouse size={14} />}
            Яратиш
          </button>
        </div>

      </div>
    </div>
  );
}

