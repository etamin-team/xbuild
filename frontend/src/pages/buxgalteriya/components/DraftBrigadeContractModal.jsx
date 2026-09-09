import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Modal } from '../../../components/common/Modal';
import { Button } from '../../../components/common/Button';
import { floorLabel } from '../../../components/common/qrLabel';
import api from '../../../api';

const ZONE_LABEL = {
  ichki: 'Ички',
  tashqi: 'Ташқи',
  koridor: 'Коридор',
};

export function DraftBrigadeContractModal({ isOpen, onClose, onSave, isSaving, initial }) {
  const [projectId, setProjectId] = useState('');
  const [workTypeId, setWorkTypeId] = useState('');
  const [apartmentId, setApartmentId] = useState('');
  const [corridorFloor, setCorridorFloor] = useState('');
  const [draftQty, setDraftQty] = useState('100');
  const [ustaId, setUstaId] = useState('');
  const [error, setError] = useState('');

  const { data: options } = useQuery({
    queryKey: ['brigade-contract-options'],
    queryFn: () => api.get('/buxgalteriya/brigade-contracts/options'),
    select: (r) => r.data,
    enabled: isOpen,
  });

  const { data: works } = useQuery({
    queryKey: ['brigade-contract-works', projectId],
    queryFn: () => api.get('/buxgalteriya/brigade-contracts/works', { params: { projectId } }),
    select: (r) => r.data,
    enabled: isOpen && Boolean(projectId),
  });

  useEffect(() => {
    if (!isOpen) return;
    setProjectId(initial?.projectId ? String(initial.projectId) : '');
    setWorkTypeId(initial?.workTypeId ? String(initial.workTypeId) : '');
    setApartmentId(initial?.apartmentId ? String(initial.apartmentId) : '');
    setCorridorFloor(initial?.corridorFloor != null ? String(initial.corridorFloor) : '');
    setDraftQty(initial?.draftQty != null ? String(initial.draftQty) : '100');
    setUstaId(initial?.ustaId ? String(initial.ustaId) : '');
    setError('');
  }, [isOpen, initial]);

  const workTypes = works?.workTypes || [];
  const apartments = works?.apartments || [];
  const floors = works?.floors || [];
  const ustas = useMemo(() => {
    const list = [...(works?.ustas || [])];
    if (initial?.ustaId && !list.some((u) => String(u._id) === String(initial.ustaId))) {
      list.unshift({
        _id: initial.ustaId,
        name: initial.ustaName || 'Уста',
      });
    }
    return list;
  }, [works?.ustas, initial?.ustaId, initial?.ustaName]);
  const selectedType = workTypes.find((t) => String(t._id) === String(workTypeId));
  const isCorridor = selectedType?.zone === 'koridor';
  const unit = selectedType?.unit || 'м²';

  const typesByZone = useMemo(() => {
    const groups = { ichki: [], tashqi: [], koridor: [] };
    workTypes.forEach((t) => {
      (groups[t.zone] || groups.ichki).push(t);
    });
    return groups;
  }, [workTypes]);

  const isEdit = Boolean(initial?._id);

  const handleSubmit = () => {
    if (isEdit) {
      const qty = Number(draftQty);
      if (!Number.isFinite(qty) || qty <= 0) return setError('Ҳажм 0 дан катта бўлиши керак');
      setError('');
      onSave({ draftQty: qty, unit: initial?.unit || unit, ustaId: ustaId || undefined });
      return;
    }
    if (!projectId) return setError('Блокни танланг');
    if (!workTypeId) return setError('Иш турини танланг');
    if (!ustaId) return setError('Устани танланг');
    if (isCorridor && corridorFloor === '') return setError('Қаватни танланг');
    if (!isCorridor && !apartmentId) return setError('Хонадонни танланг');
    const qty = Number(draftQty);
    if (!Number.isFinite(qty) || qty <= 0) return setError('Ҳажм 0 дан катта бўлиши керак');
    setError('');
    onSave({
      projectId,
      workTypeId,
      apartmentId: isCorridor ? undefined : apartmentId,
      corridorFloor: isCorridor ? Number(corridorFloor) : undefined,
      draftQty: qty,
      unit,
      ustaId,
    });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? 'Черновик ҳажм' : 'Черновик шартнома'}
      footer={(
        <>
          <Button type="button" variant="secondary" onClick={onClose}>Бекор</Button>
          <Button type="button" onClick={handleSubmit} loading={isSaving}>Сақлаш</Button>
        </>
      )}
    >
      <p className="mb-4 text-sm text-slate-600">
        Иш бошлашдан олдин келишилган ҳажм. Қаттиқ рақам кейин наряддан келади.
      </p>
      <div className="space-y-3">
        {isEdit ? (
          <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
            {initial?.projectName} · {initial?.apartmentNumber || '—'} · {initial?.workName}
          </p>
        ) : (
          <>
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold text-slate-600">Блок</span>
          <select className="input" value={projectId} onChange={(e) => { setProjectId(e.target.value); setApartmentId(''); setWorkTypeId(''); }}>
            <option value="">Танланг</option>
            {(options?.projects || []).map((p) => (
              <option key={p._id} value={p._id}>{p.name}</option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold text-slate-600">Иш тури</span>
          <select className="input" value={workTypeId} onChange={(e) => setWorkTypeId(e.target.value)} disabled={!projectId}>
            <option value="">Танланг</option>
            {['ichki', 'tashqi', 'koridor'].map((zone) => (
              typesByZone[zone].length ? (
                <optgroup key={zone} label={ZONE_LABEL[zone]}>
                  {typesByZone[zone].map((t) => (
                    <option key={t._id} value={t._id}>{t.groupName ? `${t.groupName} · ${t.name}` : t.name}</option>
                  ))}
                </optgroup>
              ) : null
            ))}
          </select>
        </label>

        {isCorridor ? (
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-600">Қават (коридор)</span>
            <select className="input" value={corridorFloor} onChange={(e) => setCorridorFloor(e.target.value)}>
              <option value="">Танланг</option>
              {floors.map((f) => (
                <option key={f} value={f}>{floorLabel(f)}</option>
              ))}
            </select>
          </label>
        ) : (
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-600">Хонадон</span>
            <select className="input" value={apartmentId} onChange={(e) => setApartmentId(e.target.value)} disabled={!projectId}>
              <option value="">Танланг</option>
              {apartments.map((a) => (
                <option key={a._id} value={a._id}>{a.number} · {floorLabel(a.floor)}</option>
              ))}
            </select>
          </label>
        )}
          </>
        )}

        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold text-slate-600">Уста</span>
          <select
            className="input"
            value={ustaId}
            onChange={(e) => setUstaId(e.target.value)}
            disabled={!isEdit && !projectId}
          >
            <option value="">Танланг</option>
            {ustas.map((u) => (
              <option key={u._id} value={u._id}>{u.name || `${u.firstName || ''} ${u.lastName || ''}`.trim()}</option>
            ))}
          </select>
          <span className="mt-1 block text-[11px] text-slate-400">
            Шартномадан кейин бу устани иш жараёнида қаватга бириктириш мумкин
          </span>
        </label>

        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold text-slate-600">Черновик ҳажм ({unit})</span>
          <input
            className="input"
            type="number"
            min="0"
            step="any"
            value={draftQty}
            onChange={(e) => setDraftQty(e.target.value)}
          />
        </label>

        {error && <p className="text-sm font-medium text-rose-600">{error}</p>}
      </div>
    </Modal>
  );
}
