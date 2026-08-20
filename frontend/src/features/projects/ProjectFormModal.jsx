import { useRef, useState, useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import {
  Building2, MapPin, ImagePlus, X, Navigation2, CheckCircle2,
  Images, Plus, Home, Layers, ChevronDown, ChevronUp,
} from 'lucide-react';
import api from '../../api';
import { Modal } from '../../components/common/Modal';
import { Button } from '../../components/common/Button';
import { MapPickerModal } from '../../components/common/MapPickerModal';
import { SumInput } from '../../components/common/SumInput';
import { omitEmptyObjectIds } from '../../utils/objectIds';
import { MAX_FLOOR_PLANS, projectFormSchema, projectToDefaults } from './projectFormSchema';

export function ProjectFormModal({ apiConfig, isOpen, onClose, project = null, onSuccess, parentProject = null }) {
  const isEdit  = !!project;
  const isBlock = !!parentProject;
  const { projectsApi, apartmentsBulkApi, queryKey } = apiConfig;
  const qc = useQueryClient();
  const fileInputRef = useRef(null);

  const [showMapModal, setShowMapModal] = useState(false);
  const [pickedLocation, setPickedLocation] = useState(null);
  const [floorPlanImages, setFloorPlanImages] = useState([]);
  const [uploadingIdx, setUploadingIdx] = useState(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  const [startingAptNumber, setStartingAptNumber] = useState('');

  const [showBasement, setShowBasement] = useState(false);
  const [basementUnits, setBasementUnits] = useState('');
  const [basementEntrances, setBasementEntrances] = useState('');
  const [basementStartNumber, setBasementStartNumber] = useState('');
  const [basementTotalArea, setBasementTotalArea] = useState('');
  const [basementPricePerSqm, setBasementPricePerSqm] = useState('');

  const [showParking, setShowParking] = useState(false);
  const [parkingUnits, setParkingUnits] = useState('');
  const [parkingEntrances, setParkingEntrances] = useState('');
  const [parkingStartNumber, setParkingStartNumber] = useState('');
  const [parkingTotalArea, setParkingTotalArea] = useState('');
  const [parkingPricePerSqm, setParkingPricePerSqm] = useState('');

  useEffect(() => {
    if (isOpen && project) {
      setPickedLocation(
        project.location?.lat && project.location?.lng ? { lat: project.location.lat, lng: project.location.lng } : null
      );
      setFloorPlanImages(
        Array.isArray(project.images) ? project.images.map((url, i) => ({ url, name: `Floor plan ${i + 1}` })) : []
      );
    } else if (isOpen && !project) {
      setPickedLocation(null);
      setFloorPlanImages([]);
    }
  }, [isOpen, project]);

  const { register, handleSubmit, reset, watch, setValue, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(projectFormSchema),
    defaultValues: projectToDefaults(project, parentProject),
  });

  useEffect(() => {
    if (isOpen) {
      reset(projectToDefaults(project, parentProject));
    }
  }, [isOpen, project, parentProject]);

  const watchFloors = watch('floors');
  const watchEntrances = watch('entrances');
  const watchApartments = watch('apartments');
  const watchPricePerSqm = watch('pricePerSqm');
  const watchDefaultArea = watch('defaultArea');

  const aptPerFloorPerEntrance =
    watchFloors > 0 && watchEntrances > 0 && watchApartments > 0
      ? Math.ceil(watchApartments / (watchFloors * watchEntrances))
      : 0;

  const autoTotalPrice =
    watchPricePerSqm > 0 && watchDefaultArea > 0
      ? watchPricePerSqm * watchDefaultArea
      : 0;

  const aptNumPreview = (() => {
    const str = (startingAptNumber || '1').trim();
    const m = str.match(/^([A-Za-zА-Яа-яЁё_-]*)(\d+)$/);
    if (!m) return null;
    const prefix = m[1];
    const numStr = m[2];
    const padLen = prefix ? numStr.length : Math.max(3, numStr.length);
    const startN = parseInt(numStr, 10);
    const fmt = (n) => prefix + String(n).padStart(padLen, '0');
    return [fmt(startN), fmt(startN + 1), fmt(startN + 2), '...'];
  })();

  const bsmNumPreview = (() => {
    const str = (basementStartNumber || 'B-01').trim();
    const m = str.match(/^([A-Za-zА-Яа-яЁё_-]*)(\d+)$/);
    if (!m) return null;
    const prefix = m[1];
    const numStr = m[2];
    const padLen = prefix ? numStr.length : Math.max(2, numStr.length);
    const startN = parseInt(numStr, 10);
    const fmt = (n) => prefix + String(n).padStart(padLen, '0');
    return [fmt(startN), fmt(startN + 1), fmt(startN + 2), '...'];
  })();

  const parkNumPreview = (() => {
    const str = (parkingStartNumber || 'P-01').trim();
    const m = str.match(/^([A-Za-zА-Яа-яЁё_-]*)(\d+)$/);
    if (!m) return null;
    const prefix = m[1];
    const numStr = m[2];
    const padLen = prefix ? numStr.length : Math.max(2, numStr.length);
    const startN = parseInt(numStr, 10);
    const fmt = (n) => prefix + String(n).padStart(padLen, '0');
    return [fmt(startN), fmt(startN + 1), fmt(startN + 2), '...'];
  })();

  const createMut = useMutation({ mutationFn: (d) => api.post(projectsApi, d) });
  const updateMut = useMutation({ mutationFn: (d) => api.put(`${projectsApi}/${project?._id}`, d) });

  const { data: complexList = [] } = useQuery({
    queryKey: ['projects-complexes'],
    queryFn: () => api.get(projectsApi, { params: { limit: 200 } }),
    select: (r) => (r.data?.data || r.data || []).filter((p) => p.isComplex && p._id !== project?._id),
    enabled: isOpen,
  });

  const uploadFiles = async (files) => {
    if (!files?.length) return;
    const remaining = MAX_FLOOR_PLANS - floorPlanImages.length;
    if (remaining <= 0) { toast.error(`Максимум ${MAX_FLOOR_PLANS} та расм`); return; }
    const toUpload = Array.from(files).slice(0, remaining);
    for (let i = 0; i < toUpload.length; i++) {
      const file = toUpload[i];
      setUploadingIdx(i);
      try {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('folder', 'projects/floor-plans');
        const res = await api.post('/storage/upload', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
        if (res?.data?.url) {
          setFloorPlanImages((prev) => [...prev, { url: res.data.url, key: res.data.key, name: file.name, preview: URL.createObjectURL(file) }]);
        }
      } catch { toast.error(`${file.name} юклашда хато`); }
    }
    setUploadingIdx(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeFloorPlan = (idx) => setFloorPlanImages((p) => p.filter((_, i) => i !== idx));

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDraggingOver(false);
    uploadFiles(e.dataTransfer.files);
  };

  const onSubmit = handleSubmit(async (formData) => {
    const { pricePerSqm, defaultArea, ...projectData } = formData;

    const payload = omitEmptyObjectIds({
      ...projectData,
      images: floorPlanImages.map((i) => i.url).filter(Boolean),
    }, ['parentId']);
    if (parentProject) payload.parentId = String(parentProject._id);
    if (pickedLocation?.lat && pickedLocation?.lng) payload.location = pickedLocation;
    else if (isEdit) payload.location = {};

    const action = isEdit ? updateMut.mutateAsync(payload) : createMut.mutateAsync(payload);
    const result = await toast.promise(action, {
      loading: isEdit ? 'Сақланмоқда...' : 'Яратилмоқда...',
      success: isEdit ? 'Объект янгиланди' : 'Объект яратилди',
      error: (e) => e?.message || 'Хато юз берди',
    });

    if (!isEdit && formData.floors > 0 && formData.entrances > 0 && formData.apartments > 0) {
      const newProjectId = result?.data?._id || result?.data?.data?._id;
      if (newProjectId) {
        const perFloorPerEntrance = Math.ceil(formData.apartments / (formData.floors * formData.entrances));
        try {
          const bulkPayload = {
            projectId: newProjectId,
            floors: formData.floors,
            entrances: formData.entrances,
            apartmentsPerFloor: perFloorPerEntrance,
            pricePerSqm: pricePerSqm || 0,
            defaultArea: defaultArea || 50,
            startingNumber: startingAptNumber || '1',
          };
          if (showBasement && Number(basementUnits) > 0) {
            bulkPayload.basementUnits = Number(basementUnits);
            bulkPayload.basementEntrances = Number(basementEntrances) || 1;
            bulkPayload.basementStartNumber = basementStartNumber || 'B-01';
            bulkPayload.basementTotalArea = Number(basementTotalArea) || 0;
            bulkPayload.basementPricePerSqm = Number(basementPricePerSqm) || 0;
          }
          if (showParking && Number(parkingUnits) > 0) {
            bulkPayload.parkingUnits = Number(parkingUnits);
            bulkPayload.parkingEntrances = Number(parkingEntrances) || 1;
            bulkPayload.parkingStartNumber = parkingStartNumber || 'P-01';
            bulkPayload.parkingTotalArea = Number(parkingTotalArea) || 0;
            bulkPayload.parkingPricePerSqm = Number(parkingPricePerSqm) || 0;
          }
          const bulkRes = await api.post(apartmentsBulkApi, bulkPayload);
          const count = bulkRes?.data?.count ?? bulkRes?.data?.data?.count;
          if (count) toast.success(`${count} та квартира автоматик яратилди`);
          qc.invalidateQueries({ queryKey: ['apartments'] });
        } catch (e) {
          toast.error('Квартираларни яратишда хато: ' + (e?.message || ''));
        }
      }
    }

    qc.invalidateQueries({ queryKey: [queryKey] });
    qc.invalidateQueries({ queryKey: ['projects-grouped'] });
    if (isEdit) qc.invalidateQueries({ queryKey: ['project', project._id] });
    onSuccess?.();
    handleClose();
  });

  const handleClose = () => {
    onClose();
    setPickedLocation(null);
    setFloorPlanImages([]);
    setStartingAptNumber('');
    setShowBasement(false);
    setBasementUnits('');
    setBasementStartNumber('');
    setBasementTotalArea('');
    setBasementPricePerSqm('');
    setShowParking(false);
    setParkingUnits('');
    setParkingStartNumber('');
    setParkingTotalArea('');
    setParkingPricePerSqm('');
    reset(projectToDefaults(null, null));
  };

  const isUploading = uploadingIdx !== null;

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={handleClose}
        title={isEdit ? 'Объектни таҳрирлаш' : isBlock ? 'Блок қўшиш' : 'Янги объект яратиш'}
        size="lg"
        footer={(
          <>
            <Button variant="secondary" onClick={handleClose}>Бекор</Button>
            <Button loading={isSubmitting || isUploading} onClick={onSubmit}>
              {isEdit ? 'Сақлаш' : isBlock ? 'Блок қўшиш' : 'Яратиш'}
            </Button>
          </>
        )}
      >
        <div className="space-y-5">

          {isBlock && parentProject && (
            <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-indigo-50 border border-indigo-100">
              <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-indigo-100 shrink-0">
                <Building2 size={16} className="text-indigo-600" />
              </div>
              <div>
                <p className="text-xs text-indigo-500 font-medium">Мажмуа ичига блок қўшилмоқда</p>
                <p className="text-sm font-bold text-indigo-800">{parentProject.name}</p>
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center gap-2">
              <Building2 size={18} className="text-blue-600" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Асосий маълумотлар</h3>
                <p className="text-xs text-slate-500 mt-0.5">Объектнинг асосий параметрларини тўлдиринг</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
              <div className="md:col-span-2">
                <label className="label">Объект номи *</label>
                <input {...register('name')} placeholder="Yangi Hayot TJM" className={`input ${errors.name ? 'border-red-400' : ''}`} />
                {errors.name && <p className="form-error">{errors.name.message}</p>}
              </div>
              <div className="md:col-span-2">
                <label className="label">Манзил *</label>
                <input {...register('address')} placeholder="Тошкент, Чилонзор тумани" className={`input ${errors.address ? 'border-red-400' : ''}`} />
                {errors.address && <p className="form-error">{errors.address.message}</p>}
              </div>
              <div className="md:col-span-2">
                <label className="label">Блок номи</label>
                <input {...register('blockName')} placeholder="A-БЛОК 1" className="input" />
                <p className="text-[11px] text-slate-400 mt-1">Масалан: A-БЛОК, B-КОРПУС, 1-СЕКЦИЯ</p>
              </div>
              <div>
                <label className="label">Қаватлар сони</label>
                <input {...register('floors', { valueAsNumber: true })} type="number" min="1" placeholder="16" className="input" />
              </div>
              <div>
                <label className="label">Подвал қаватлар</label>
                <input {...register('podvalFloors', { valueAsNumber: true })} type="number" min="0" placeholder="0" className="input" />
                <p className="text-[11px] text-slate-400 mt-1">Ер ости подвал сони (-1, -2 …)</p>
              </div>
              <div>
                <label className="label">Паркинг қаватлар</label>
                <input {...register('parkingFloors', { valueAsNumber: true })} type="number" min="0" placeholder="0" className="input" />
                <p className="text-[11px] text-slate-400 mt-1">Подваллардан пастдаги паркинг сони</p>
              </div>
              <div>
                <label className="label">Подъездлар сони</label>
                <input {...register('entrances', { valueAsNumber: true })} type="number" min="1" placeholder="4" className="input" />
              </div>
              <div>
                <label className="label">Квартиралар (жами)</label>
                <input {...register('apartments', { valueAsNumber: true })} type="number" min="1" placeholder="128" className="input" />
              </div>
              <div>
                <label className="label">Брутто майдон (м²)</label>
                <input {...register('totalArea', { valueAsNumber: true })} type="number" min="0" placeholder="5000" className="input" />
                <p className="text-[11px] text-slate-400 mt-1">Жами қурилиш майдони: квартира + коридор, лифт, зинапоя</p>
              </div>
              <div>
                <label className="label">Яшаш майдон (сотиладиган, м²)</label>
                <input {...register('livingArea', { valueAsNumber: true })} type="number" min="0" placeholder="3000" className="input" />
                <p className="text-[11px] text-slate-400 mt-1">Умумий таннарх / 1 м² фақат шу майдонга бўлинади</p>
              </div>
              <div>
                <label className="label">Режа бюджет (сўм)</label>
                <SumInput
                  value={watch('budget.planned') ?? ''}
                  onChange={(raw) => setValue('budget.planned', raw === '' ? undefined : raw, { shouldValidate: true })}
                  placeholder="15 000 000 000"
                  className="input"
                />
              </div>
              <div>
                <label className="label">Ҳолат</label>
                <select {...register('status')} className="input">
                  <option value="planned">Режада</option>
                  <option value="in_progress">Жараёнда</option>
                  <option value="on_hold">Тўхтатилган</option>
                  <option value="completed">Тугалланган</option>
                </select>
              </div>
              <div>
                <label className="label">Бошланиш санаси</label>
                <input {...register('startDate')} type="date" className="input" />
              </div>
              <div>
                <label className="label">Тугаш санаси</label>
                <input {...register('endDate')} type="date" className="input" />
              </div>
              {!isEdit && (
                <div className="md:col-span-2 flex items-center gap-2 pt-1">
                  <input {...register('createDefaultStages')} type="checkbox" id="cds-form" className="w-4 h-4 text-blue-600 rounded" />
                  <label htmlFor="cds-form" className="text-sm text-slate-600 cursor-pointer">
                    Стандарт 8 та босқич автоматик яратсин
                  </label>
                </div>
              )}

              {!isBlock && complexList.length > 0 && (
                <div className="md:col-span-2 mt-2 border-t border-slate-200 pt-3">
                  <label className="label">Мажмуага бириктириш (ихтиёрий)</label>
                  <select {...register('parentId')} className="input">
                    <option value="">— Алоҳида объект (мажмуасиз) —</option>
                    {complexList.map((c) => (
                      <option key={c._id} value={c._id}>{c.name}</option>
                    ))}
                  </select>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Мажмуа танлансангиз, бу объект унинг блоки сифатида кўрсатилади
                  </p>
                </div>
              )}
            </div>
          </div>

          {!isEdit && (
            <div className="rounded-2xl border border-blue-100 bg-blue-50/60 p-4">
              <div className="flex items-center gap-2 mb-4">
                <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-blue-100">
                  <Home size={18} className="text-blue-600" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Квартиралар автоматик яратиш</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Қаватлар ва подъездлар асосида шахмат тўлдирилади</p>
                </div>
              </div>

              <div className="mb-4 p-3 rounded-xl bg-white border border-blue-200">
                <label className="label mb-1">Квартира рақамлаш бошланиши</label>
                <div className="flex items-center gap-3">
                  <input
                    type="text"
                    placeholder="1"
                    value={startingAptNumber}
                    onChange={(e) => setStartingAptNumber(e.target.value)}
                    className="input w-36 font-mono"
                  />
                  {aptNumPreview && (
                    <div className="flex items-center gap-1 flex-wrap">
                      {aptNumPreview.map((n, i) => (
                        <span key={i} className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded ${i === aptNumPreview.length - 1 ? 'text-slate-400' : 'bg-indigo-50 text-indigo-700 border border-indigo-100'}`}>
                          {n}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <p className="text-[11px] text-slate-400 mt-1.5">
                  Масалан: <b>1</b> → 001, 002... · <b>90</b> → 090, 091... · <b>F1</b> → F1, F2... · <b>A101</b> → A101, A102...
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="label">1 м² нархи (сўм)</label>
                  <SumInput
                    value={watch('pricePerSqm') ?? ''}
                    onChange={(raw) => setValue('pricePerSqm', raw === '' ? undefined : raw, { shouldValidate: true })}
                    placeholder="8 000 000"
                    className="input"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">Ҳар бир квартира нархи автоматик ҳисобланади</p>
                </div>
                <div>
                  <label className="label">Ўртача квартира майдони (м²)</label>
                  <input
                    {...register('defaultArea', { valueAsNumber: true })}
                    type="number" min="0" placeholder="60"
                    className="input"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">Кейинчалик ҳар квартирани алоҳида ўзгартириш мумкин</p>
                </div>
              </div>

              {aptPerFloorPerEntrance > 0 && (
                <div className="mt-4 p-3 rounded-xl bg-white border border-blue-200">
                  <p className="text-xs font-semibold text-blue-800 mb-2">Яратиладиган квартиралар:</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs text-slate-600">
                    <div className="flex flex-col items-center p-2 rounded-lg bg-blue-50">
                      <span className="text-lg font-bold text-blue-700">{watchFloors || '—'}</span>
                      <span className="text-[11px] text-slate-500">Қаватлар</span>
                    </div>
                    <div className="flex flex-col items-center p-2 rounded-lg bg-blue-50">
                      <span className="text-lg font-bold text-blue-700">{watchEntrances || '—'}</span>
                      <span className="text-[11px] text-slate-500">Подъезд</span>
                    </div>
                    <div className="flex flex-col items-center p-2 rounded-lg bg-blue-50">
                      <span className="text-lg font-bold text-blue-700">{aptPerFloorPerEntrance}</span>
                      <span className="text-[11px] text-slate-500">Под/қ/п</span>
                    </div>
                    <div className="flex flex-col items-center p-2 rounded-lg bg-emerald-50">
                      <span className="text-lg font-bold text-emerald-700">
                        {watchFloors * watchEntrances * aptPerFloorPerEntrance}
                      </span>
                      <span className="text-[11px] text-slate-500">Жами</span>
                    </div>
                  </div>
                  {autoTotalPrice > 0 && (
                    <p className="mt-2 text-xs text-slate-600">
                      Квартира нархи (ўртача):
                      <span className="ml-1 font-semibold text-blue-700">
                        {new Intl.NumberFormat('uz-UZ').format(autoTotalPrice)} so'm
                      </span>
                    </p>
                  )}
                </div>
              )}

              <div className="mt-4 border border-slate-200 rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowBasement((v) => !v)}
                  className="w-full flex items-center justify-between px-4 py-3 bg-slate-50 hover:bg-slate-100 transition-colors text-sm font-semibold text-slate-700"
                >
                  <div className="flex items-center gap-2">
                    <Layers size={15} className="text-slate-500" />
                    <span>-1 қават (подвал/паркинг) қўшиш</span>
                    {showBasement && Number(basementUnits) > 0 && (
                      <span className="ml-1 text-[11px] font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full">
                        {basementUnits} блок
                      </span>
                    )}
                  </div>
                  {showBasement ? <ChevronUp size={15} className="text-slate-400" /> : <ChevronDown size={15} className="text-slate-400" />}
                </button>

                {showBasement && (
                  <div className="p-4 bg-white space-y-3">
                    <p className="text-xs text-slate-500">
                      -1 қаватдаги майдонлар шахмат доскасида кўрсатилади.
                    </p>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <label className="label mb-1">Рақамлаш бошланиши</label>
                      <div className="flex items-center gap-3">
                        <input
                          type="text"
                          placeholder="B-01"
                          value={basementStartNumber}
                          onChange={(e) => setBasementStartNumber(e.target.value)}
                          className="input w-36 font-mono"
                        />
                        {bsmNumPreview && (
                          <div className="flex items-center gap-1 flex-wrap">
                            {bsmNumPreview.map((n, i) => (
                              <span key={i} className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded ${i === bsmNumPreview.length - 1 ? 'text-slate-400' : 'bg-slate-100 text-slate-700 border border-slate-200'}`}>
                                {n}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <div>
                        <label className="label">Жами майдон (м²)</label>
                        <input
                          type="number" min="0"
                          placeholder="500"
                          value={basementTotalArea}
                          onChange={(e) => setBasementTotalArea(e.target.value)}
                          className="input"
                        />
                      </div>
                      <div>
                        <label className="label">Блоклар сони</label>
                        <input
                          type="number" min="1"
                          placeholder="10"
                          value={basementUnits}
                          onChange={(e) => setBasementUnits(e.target.value)}
                          className="input"
                        />
                      </div>
                      <div>
                        <label className="label">Секциялар сони</label>
                        <input
                          type="number" min="1"
                          placeholder="2"
                          value={basementEntrances}
                          onChange={(e) => setBasementEntrances(e.target.value)}
                          className="input"
                        />
                      </div>
                      <div>
                        <label className="label">1 м² нархи (сўм)</label>
                        <SumInput
                          value={basementPricePerSqm}
                          onChange={(raw) => setBasementPricePerSqm(raw)}
                          placeholder="3 000 000"
                          className="input"
                        />
                      </div>
                    </div>
                    {Number(basementUnits) > 0 && Number(basementTotalArea) > 0 && (
                      <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600">
                        Ҳар бир блок:{' '}
                        <b className="text-slate-800">
                          {Math.round(Number(basementTotalArea) / Number(basementUnits))} м²
                        </b>
                        {Number(basementPricePerSqm) > 0 && (
                          <>
                            {' · '}Нархи:{' '}
                            <b className="text-indigo-700">
                              {new Intl.NumberFormat('uz-UZ').format(
                                Math.round(Number(basementTotalArea) / Number(basementUnits)) * Number(basementPricePerSqm)
                              )} so'm
                            </b>
                          </>
                        )}
                        {' · '}Жами <b className="text-emerald-700">{basementUnits} та</b> блок яратилади
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="mt-3 border border-slate-200 rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowParking((v) => !v)}
                  className="w-full flex items-center justify-between px-4 py-3 bg-slate-50 hover:bg-slate-100 transition-colors text-sm font-semibold text-slate-700"
                >
                  <div className="flex items-center gap-2">
                    <Layers size={15} className="text-teal-500" />
                    <span>Паркинг қўшиш</span>
                    {showParking && Number(parkingUnits) > 0 && (
                      <span className="ml-1 text-[11px] font-bold text-teal-600 bg-teal-50 px-2 py-0.5 rounded-full">
                        {parkingUnits} жой
                      </span>
                    )}
                  </div>
                  {showParking ? <ChevronUp size={15} className="text-slate-400" /> : <ChevronDown size={15} className="text-slate-400" />}
                </button>

                {showParking && (
                  <div className="p-4 bg-white space-y-3">
                    <p className="text-xs text-slate-500">
                      Паркинг жойлари шахмат доскасида алоҳида кўрсатилади.
                    </p>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <label className="label mb-1">Рақамлаш бошланиши</label>
                      <div className="flex items-center gap-3">
                        <input
                          type="text"
                          placeholder="P-01"
                          value={parkingStartNumber}
                          onChange={(e) => setParkingStartNumber(e.target.value)}
                          className="input w-36 font-mono"
                        />
                        {parkNumPreview && (
                          <div className="flex items-center gap-1 flex-wrap">
                            {parkNumPreview.map((n, i) => (
                              <span key={i} className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded ${i === parkNumPreview.length - 1 ? 'text-slate-400' : 'bg-teal-50 text-teal-700 border border-teal-100'}`}>
                                {n}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <div>
                        <label className="label">Жами майдон (м²)</label>
                        <input
                          type="number" min="0"
                          placeholder="300"
                          value={parkingTotalArea}
                          onChange={(e) => setParkingTotalArea(e.target.value)}
                          className="input"
                        />
                      </div>
                      <div>
                        <label className="label">Жойлар сони</label>
                        <input
                          type="number" min="1"
                          placeholder="20"
                          value={parkingUnits}
                          onChange={(e) => setParkingUnits(e.target.value)}
                          className="input"
                        />
                      </div>
                      <div>
                        <label className="label">Секциялар сони</label>
                        <input
                          type="number" min="1"
                          placeholder="2"
                          value={parkingEntrances}
                          onChange={(e) => setParkingEntrances(e.target.value)}
                          className="input"
                        />
                      </div>
                      <div>
                        <label className="label">1 м² нархи (сўм)</label>
                        <SumInput
                          value={parkingPricePerSqm}
                          onChange={(raw) => setParkingPricePerSqm(raw)}
                          placeholder="2 000 000"
                          className="input"
                        />
                      </div>
                    </div>
                    {Number(parkingUnits) > 0 && Number(parkingTotalArea) > 0 && (
                      <div className="p-3 rounded-lg bg-teal-50 border border-teal-100 text-xs text-slate-600">
                        Ҳар бир жой:{' '}
                        <b className="text-slate-800">
                          {Math.round(Number(parkingTotalArea) / Number(parkingUnits))} м²
                        </b>
                        {Number(parkingPricePerSqm) > 0 && (
                          <>
                            {' · '}Нархи:{' '}
                            <b className="text-teal-700">
                              {new Intl.NumberFormat('uz-UZ').format(
                                Math.round(Number(parkingTotalArea) / Number(parkingUnits)) * Number(parkingPricePerSqm)
                              )} so'm
                            </b>
                          </>
                        )}
                        {' · '}Жами <b className="text-emerald-700">{parkingUnits} та</b> жой яратилади
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-emerald-50">
                  <MapPin size={18} className="text-emerald-600" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Аниқ локация</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Харитадан объект жойлашувини белгиланг</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowMapModal(true)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all duration-200 ${
                  pickedLocation
                    ? 'bg-emerald-500 text-white shadow-md shadow-emerald-200 hover:bg-emerald-600'
                    : 'bg-blue-600 text-white shadow-md shadow-blue-200 hover:bg-blue-700 hover:shadow-lg hover:-translate-y-0.5'
                }`}
              >
                <Navigation2 size={15} />
                {pickedLocation ? 'Ўзгартириш' : 'Харитадан белгилаш'}
              </button>
            </div>

            {pickedLocation ? (
              <div className="mt-4 flex items-center gap-3 p-3 rounded-xl bg-emerald-50 border border-emerald-100">
                <div className="flex items-center justify-center w-8 h-8 rounded-full bg-emerald-100 shrink-0">
                  <CheckCircle2 size={16} className="text-emerald-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-emerald-800">Локация белгиланди</p>
                  <p className="text-xs text-emerald-600 mt-0.5 font-mono">
                    {pickedLocation.lat.toFixed(6)}, {pickedLocation.lng.toFixed(6)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPickedLocation(null)}
                  className="flex items-center justify-center w-7 h-7 rounded-lg text-emerald-400 hover:text-red-500 hover:bg-red-50 transition-colors"
                >
                  <X size={14} />
                </button>
              </div>
            ) : (
              <div className="mt-4 flex items-center gap-3 p-3 rounded-xl bg-slate-50 border border-dashed border-slate-200">
                <MapPin size={15} className="text-slate-300 shrink-0" />
                <p className="text-xs text-slate-400">Харита тугмасига босиб объект жойлашувини белгиланг</p>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-violet-50">
                  <Images size={18} className="text-violet-600" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Режа галереяси</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Макс. {MAX_FLOOR_PLANS} та расм</p>
                </div>
              </div>
              <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/webp"
                multiple className="hidden" onChange={(e) => uploadFiles(e.target.files)} />
              {floorPlanImages.length < MAX_FLOOR_PLANS && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploading}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-violet-600 text-white shadow-md shadow-violet-200 hover:bg-violet-700 hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 disabled:opacity-60 disabled:translate-y-0 disabled:cursor-not-allowed"
                >
                  <ImagePlus size={15} />
                  {isUploading ? 'Юкланмоқда...' : 'Расм қўшиш'}
                  <span className="ml-0.5 text-violet-200 text-xs font-normal">
                    {floorPlanImages.length}/{MAX_FLOOR_PLANS}
                  </span>
                </button>
              )}
            </div>

            <div
              className={`mt-4 rounded-xl border-2 border-dashed transition-all duration-200 ${
                isDraggingOver ? 'border-violet-400 bg-violet-50'
                : floorPlanImages.length > 0 ? 'border-slate-200 bg-slate-50/50'
                : 'border-slate-200 bg-slate-50'
              }`}
              onDragOver={(e) => { e.preventDefault(); setIsDraggingOver(true); }}
              onDragLeave={() => setIsDraggingOver(false)}
              onDrop={handleDrop}
            >
              {floorPlanImages.length === 0 && !isUploading ? (
                <div className="flex flex-col items-center justify-center py-10 cursor-pointer" onClick={() => fileInputRef.current?.click()}>
                  <div className="flex items-center justify-center w-14 h-14 rounded-2xl bg-violet-100 mb-3">
                    <ImagePlus size={26} className="text-violet-400" />
                  </div>
                  <p className="text-sm font-semibold text-slate-700">Расмларни bu yerga tashlang</p>
                  <p className="text-xs text-slate-400 mt-1">ёки юқоридаги тугмани bosing</p>
                  <p className="text-xs text-slate-300 mt-3">PNG, JPG, WEBP • Мак. {MAX_FLOOR_PLANS} та расм</p>
                </div>
              ) : (
                <div className="p-3">
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
                    {floorPlanImages.map((img, idx) => (
                      <div key={`${img.url}-${idx}`} className="group relative aspect-square overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                        <img src={img.preview || img.url} alt={img.name || `fp-${idx + 1}`}
                          className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105" />
                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-all duration-200 flex items-center justify-center">
                          <button type="button" onClick={() => removeFloorPlan(idx)}
                            className="opacity-0 group-hover:opacity-100 flex items-center justify-center w-8 h-8 rounded-full bg-red-500 text-white shadow-lg transition-all duration-200 hover:scale-110">
                            <X size={14} />
                          </button>
                        </div>
                        <div className="absolute bottom-1.5 left-1.5">
                          <span className="text-[10px] font-bold text-white bg-black/40 backdrop-blur px-1.5 py-0.5 rounded-md">{idx + 1}</span>
                        </div>
                      </div>
                    ))}
                    {floorPlanImages.length < MAX_FLOOR_PLANS && (
                      <button type="button" onClick={() => fileInputRef.current?.click()} disabled={isUploading}
                        className="aspect-square rounded-xl border-2 border-dashed border-slate-200 flex flex-col items-center justify-center gap-1 text-slate-300 hover:border-violet-300 hover:text-violet-400 hover:bg-violet-50/50 transition-all duration-200">
                        {isUploading
                          ? <div className="w-5 h-5 rounded-full border-2 border-violet-300 border-t-transparent animate-spin" />
                          : <><Plus size={20} /><span className="text-[10px] font-medium">Қўшиш</span></>
                        }
                      </button>
                    )}
                  </div>
                  {isUploading && (
                    <div className="mt-3 flex items-center gap-2 px-3 py-2 bg-violet-50 rounded-lg">
                      <div className="w-3.5 h-3.5 rounded-full border-2 border-violet-400 border-t-transparent animate-spin" />
                      <span className="text-xs text-violet-600 font-medium">Расм юкланмоқда...</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

        </div>
      </Modal>

      <MapPickerModal
        isOpen={showMapModal}
        onClose={() => setShowMapModal(false)}
        onConfirm={(loc) => { setPickedLocation(loc); toast.success('Локация белгиланди'); }}
        initialLocation={pickedLocation}
      />
    </>
  );
}
