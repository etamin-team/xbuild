import { useState, useEffect, useRef } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  ArrowLeft, Building2, MapPin, Calendar, DollarSign,
  Layers, Home, Edit2, Trash2, Navigation2, Plus, Eye,
  CheckCircle2, Clock, XCircle, PauseCircle, Play,
  ChevronRight, Images, TrendingUp, BarChart3, QrCode,
} from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { StatusBadge } from '../../components/common/Badge';
import { BlockQrModal } from '../../components/common/BlockQrModal';
import { FloorQrModal } from '../../components/common/FloorQrModal';
import { floorLabelFor, undergroundConfig } from '../../components/common/qrLabel';
import { ProjectDetailSkeleton, ProjectCardSkeleton } from './ProjectsSkeleton';
import { ProjectFormModal } from './ProjectFormModal';
import { ComplexFormModal } from './ComplexFormModal';
import { ProjectCard } from './ProjectsPage';
import { FloorOccupancy } from './FloorOccupancy';
import { EmptyState } from '../../components/common/EmptyState';
import { formatCurrency, formatDate, formatArea, stageTypeLabels } from '../../utils/format';
import { costPerLivingSqm, LIVING_AREA_MISSING } from '../../utils/livingArea';
import { useConfirm } from '../../hooks/useConfirm';
import { StaticMap } from './components/StaticMap';
import { stageStatusIcon, aptStatusColor, aptStatusLabel } from './projectDetailConstants';

export default function ProjectDetailPage({ apiConfig }) {
  const { id } = useParams();
  const { projectsApi, queryKeyGrouped, queryKey, queryKeyProject, routeBase } = apiConfig;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const [showEdit, setShowEdit]         = useState(false);
  const [lightboxIdx, setLightboxIdx]   = useState(null);
  const [showAddBlock, setShowAddBlock] = useState(false);
  const [showEditCx, setShowEditCx]     = useState(false);
  const [editBlock, setEditBlock]       = useState(null);
  const [blockFilter, setBlockFilter]   = useState('');
  const [isFiltering, setIsFiltering]   = useState(false);
  const [qrBlock, setQrBlock]           = useState(null);
  const [qrFloor, setQrFloor]           = useState(null);

  const { data, isLoading, error } = useQuery({
    queryKey: [queryKeyProject, id],
    queryFn: () => api.get(`${projectsApi}/${id}`),
    select: (r) => r.data,
  });

  const deleteMut = useMutation({
    mutationFn: () => api.delete(`${projectsApi}/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [queryKey] });
      toast.success('Объект ўчирилди');
      navigate(routeBase);
    },
  });

  if (isLoading) return <ProjectDetailSkeleton />;
  if (error || !data?.project) {
    return (
      <PageWrapper title="Топилмади">
        <div className="flex flex-col items-center justify-center py-20 gap-4">
          <Building2 size={40} className="text-slate-300" />
          <p className="text-slate-500">Объект топилмади</p>
          <Link to={routeBase}><Button variant="secondary" icon={<ArrowLeft size={14} />}>Орқага</Button></Link>
        </div>
      </PageWrapper>
    );
  }

  const { project: p, stages = [], apartmentStats = [], childBlocks = [] } = data;

  if (p.isComplex) {
    const cover = p.images?.[0];
    const CX_STATUS_CONFIG = {
      planned:     { label: 'Режада',       badge: 'bg-slate-100 text-slate-600' },
      in_progress: { label: 'Жараёнда',    badge: 'bg-indigo-100 text-indigo-700' },
      completed:   { label: 'Тугалланган', badge: 'bg-emerald-100 text-emerald-700' },
      on_hold:     { label: 'Тўхтатилган', badge: 'bg-amber-100 text-amber-700' },
    };
    const cfg = CX_STATUS_CONFIG[p.status] || CX_STATUS_CONFIG.planned;
    const totalApts  = childBlocks.reduce((s, b) => s + (b.apartments || 0), 0);
    const totalArea  = childBlocks.reduce((s, b) => s + (b.totalArea  || 0), 0);
    const totalBudget= childBlocks.reduce((s, b) => s + (b.budget?.planned || 0), 0);
    const complexPerM2 = costPerLivingSqm(totalBudget, p.livingArea);

    const BLOCK_STATUS_FILTERS = [
      { v: '',            l: 'Барчаси',     icon: Layers,       active: 'bg-indigo-600 text-white border-indigo-600 shadow-md',  inactive: 'bg-white border-slate-200 text-slate-500 hover:border-indigo-300 hover:text-indigo-600' },
      { v: 'planned',     l: 'Режада',      icon: Clock,        active: 'bg-slate-700 text-white border-slate-700 shadow-md',    inactive: 'bg-white border-slate-200 text-slate-500 hover:border-slate-400 hover:text-slate-700' },
      { v: 'in_progress', l: 'Жараёнда',   icon: Play,         active: 'bg-indigo-600 text-white border-indigo-600 shadow-md',  inactive: 'bg-white border-slate-200 text-slate-500 hover:border-indigo-400 hover:text-indigo-600' },
      { v: 'completed',   l: 'Тугалланган',icon: CheckCircle2, active: 'bg-emerald-600 text-white border-emerald-600 shadow-md',inactive: 'bg-white border-slate-200 text-slate-500 hover:border-emerald-400 hover:text-emerald-600' },
      { v: 'on_hold',     l: 'Тўхтатилган',icon: PauseCircle,  active: 'bg-amber-500 text-white border-amber-500 shadow-md',   inactive: 'bg-white border-slate-200 text-slate-500 hover:border-amber-400 hover:text-amber-600' },
    ];
    const filteredBlocks = blockFilter ? childBlocks.filter(b => b.status === blockFilter) : childBlocks;

    const handleFilterChange = (v) => {
      if (v === blockFilter) return;
      setIsFiltering(true);
      setBlockFilter(v);
      setTimeout(() => setIsFiltering(false), 280);
    };

    return (
      <PageWrapper
        title={
          <div className="flex items-center gap-2 min-w-0">
            <Link to={routeBase} className="flex items-center justify-center w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 transition-colors shrink-0">
              <ArrowLeft size={15} className="text-slate-500" />
            </Link>
            <span className="text-sm text-slate-400 font-normal hidden sm:inline">Объектлар</span>
            <ChevronRight size={13} className="text-slate-300 hidden sm:inline" />
            <span className="font-bold text-slate-900 truncate">{p.name}</span>
          </div>
        }
        subtitle={null}
        actions={
          <Button icon={<Plus size={15} />} onClick={() => setShowAddBlock(true)}>
            Янги объект яратиш
          </Button>
        }
      >
        <div className="relative rounded-2xl overflow-hidden h-52 mb-6">
          {cover
            ? <img src={cover} alt={p.name} className="w-full h-full object-cover" />
            : <div className="w-full h-full bg-linear-to-br from-indigo-600 via-indigo-500 to-violet-600 flex items-center justify-center">
                <Building2 size={52} className="text-white/25" />
              </div>
          }
          <div className="absolute inset-0 bg-linear-to-t from-black/65 via-black/15 to-transparent" />

          <div className="absolute top-3 left-3">
            <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full ${cfg.badge}`}>
              {cfg.label}
            </span>
          </div>
          <button onClick={() => setShowEditCx(true)}
            className="absolute top-3 right-3 p-2 rounded-xl bg-black/30 backdrop-blur-sm text-white/80 hover:bg-black/50 transition-colors">
            <Edit2 size={14} />
          </button>

          <div className="absolute bottom-0 left-0 right-0 px-5 pb-4">
            <h2 className="text-xl font-bold text-white">{p.name}</h2>
            {p.address && (
              <div className="flex items-center gap-1 mt-0.5">
                <MapPin size={11} className="text-white/60" />
                <span className="text-xs text-white/60">{p.address}</span>
              </div>
            )}
            <div className="flex items-center gap-3 mt-2 flex-wrap text-xs text-white/80">
              <span className="bg-white/15 px-2 py-0.5 rounded-md font-semibold">{childBlocks.length} блок</span>
              {totalApts  > 0 && <span>{totalApts} хона</span>}
              {totalArea  > 0 && <span>Брутто {formatArea(totalArea)}</span>}
              {p.livingArea > 0 && <span>Яшаш {formatArea(p.livingArea)}</span>}
              {totalBudget> 0 && <span className="text-emerald-300 font-semibold">{formatCurrency(totalBudget)}</span>}
              {complexPerM2.missing
                ? <span className="bg-amber-500/80 text-white px-2 py-0.5 rounded-md font-semibold">{LIVING_AREA_MISSING}</span>
                : totalBudget > 0 && (
                  <span className="bg-white/15 px-2 py-0.5 rounded-md font-semibold">
                    1 м² {formatCurrency(complexPerM2.value)}
                  </span>
                )}
            </div>
          </div>
        </div>

        <div className="flex gap-2.5 flex-wrap">
          {BLOCK_STATUS_FILTERS.map((f) => {
            const active = blockFilter === f.v;
            const Icon   = f.icon;
            return (
              <button key={f.v} onClick={() => handleFilterChange(f.v)}
                className={`flex cursor-pointer items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all duration-150 border ${active ? f.active : f.inactive}`}>
                <Icon size={15} strokeWidth={active ? 2.5 : 1.8} />
                {f.l}
              </button>
            );
          })}
        </div>

        {childBlocks.length === 0 ? (
          <EmptyState
            icon={Home}
            title="Блоклар қўшилмаган"
            description="Бу мажмуа ичига биринчи объектни яратинг"
          />
        ) : isFiltering ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {Array.from({ length: Math.max(filteredBlocks.length, 2) }).map((_, i) => (
              <ProjectCardSkeleton key={i} />
            ))}
          </div>
        ) : filteredBlocks.length === 0 ? (
          <EmptyState
            icon={Home}
            title="Объектлар топилмади"
            description="Бу статус бўйича объектлар йўқ"
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {filteredBlocks.map((block) => (
              <ProjectCard key={block._id} project={block} parentName={p.name} routeBase={routeBase}
                onEdit={() => setEditBlock(block)}
                onDelete={async () => {
                  const ok = await confirm({ title: 'Объектни ўчириш', message: `"${block.name}" объекти ўчирилади.`, confirmText: 'Ҳа, ўчириш', variant: 'danger' });
                  if (ok) {
                    await api.delete(`${projectsApi}/${block._id}`);
                    qc.invalidateQueries({ queryKey: [queryKeyProject, id] });
                    qc.invalidateQueries({ queryKey: [queryKeyGrouped] });
                    toast.success('Объект ўчирилди');
                  }
                }}
              />
            ))}
            {!blockFilter && (
              <button onClick={() => setShowAddBlock(true)}
                className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-slate-200 rounded-2xl min-h-48 hover:border-indigo-300 hover:bg-indigo-50/40 transition-all group">
                <div className="w-10 h-10 rounded-xl bg-slate-100 group-hover:bg-indigo-100 flex items-center justify-center transition-colors">
                  <Plus size={20} className="text-slate-400 group-hover:text-indigo-600" />
                </div>
                <span className="text-sm font-semibold text-slate-400 group-hover:text-indigo-600 transition-colors">Объект қўшиш</span>
              </button>
            )}
          </div>
        )}

        <ProjectFormModal apiConfig={apiConfig}
          isOpen={showAddBlock}
          onClose={() => setShowAddBlock(false)}
          project={null}
          parentProject={p}
          onSuccess={() => { setShowAddBlock(false); qc.invalidateQueries({ queryKey: [queryKeyProject, id] }); qc.invalidateQueries({ queryKey: [queryKeyGrouped] }); }}
        />
        <ProjectFormModal apiConfig={apiConfig}
          isOpen={!!editBlock}
          onClose={() => setEditBlock(null)}
          project={editBlock}
          onSuccess={() => { setEditBlock(null); qc.invalidateQueries({ queryKey: [queryKeyProject, id] }); }}
        />
        <ComplexFormModal apiConfig={apiConfig}
          isOpen={showEditCx}
          onClose={() => setShowEditCx(false)}
          complex={p}
          onSuccess={() => { setShowEditCx(false); qc.invalidateQueries({ queryKey: [queryKeyProject, id] }); qc.invalidateQueries({ queryKey: [queryKeyGrouped] }); }}
        />
      </PageWrapper>
    );
  }

  const budgetUsed = p.budget?.planned > 0 ? (p.budget.actual / p.budget.planned) * 100 : 0;
  const overBudget = budgetUsed > 100;
  const totalApartments = apartmentStats.reduce((s, a) => s + a.count, 0);
  const plannedPerM2 = costPerLivingSqm(p.budget?.planned, p.livingArea);
  const actualPerM2 = costPerLivingSqm(p.budget?.actual, p.livingArea);

  const handleDelete = async () => {
    const ok = await confirm({ title: 'Объектни ўчириш', message: `"${p.name}" объекти ва барча боғлиқ маълумотлар бутунлай ўчирилади. Бу амални қайтариб бўлмайди.`, confirmText: 'Ҳа, ўчириш', variant: 'danger' });
    if (ok) deleteMut.mutate();
  };

  return (
    <PageWrapper
      title={p.name}
      subtitle={p.address}
      actions={(
        <div className="flex items-center gap-2">
          <Link to={routeBase}>
            <Button variant="secondary" icon={<ArrowLeft size={14} />}>Орқага</Button>
          </Link>
          {p.parentId && (
            <Button variant="secondary" icon={<QrCode size={14} />} onClick={() => setQrBlock(p)}>
              QR код
            </Button>
          )}
          <Button icon={<Edit2 size={14} />} onClick={() => setShowEdit(true)}>
            Таҳрирлаш
          </Button>
          <button
            onClick={handleDelete}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium text-red-600 bg-red-50 hover:bg-red-100 transition-colors"
          >
            <Trash2 size={14} />
            Ўчириш
          </button>
        </div>
      )}
    >
      <div className="space-y-5">

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {[
            { icon: <Layers size={16} className="text-blue-500" />, label: 'Қаватлар', value: p.floors || '—', bg: 'bg-blue-50' },
            { icon: <Building2 size={16} className="text-violet-500" />, label: 'Подъездлар', value: p.entrances || '—', bg: 'bg-violet-50' },
            { icon: <Home size={16} className="text-emerald-500" />, label: 'Квартиралар', value: p.apartments || '—', bg: 'bg-emerald-50' },
            { icon: <BarChart3 size={16} className="text-orange-500" />, label: 'Брутто майдон', value: formatArea(p.totalArea), bg: 'bg-orange-50' },
            { icon: <Home size={16} className="text-teal-500" />, label: 'Яшаш майдон', value: formatArea(p.livingArea), bg: 'bg-teal-50' },
            {
              icon: <DollarSign size={16} className="text-indigo-500" />,
              label: 'Таннарх 1 м² (яшаш)',
              value: plannedPerM2.missing ? LIVING_AREA_MISSING : formatCurrency(plannedPerM2.value),
              bg: 'bg-indigo-50',
              warn: plannedPerM2.missing,
            },
          ].map((s) => (
            <div key={s.label} className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3">
              <div className={`flex items-center justify-center w-9 h-9 rounded-xl ${s.bg} shrink-0`}>{s.icon}</div>
              <div>
                <p className={`text-lg font-bold leading-tight ${s.warn ? 'text-amber-600 text-sm' : 'text-slate-900'}`}>{s.value}</p>
                <p className="text-xs text-slate-400">{s.label}</p>
              </div>
            </div>
          ))}
        </div>

        {p.floorOccupancy?.floors?.length > 0 && (
          <FloorOccupancy occupancy={p.floorOccupancy} />
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

          <div className="lg:col-span-2 space-y-5">

            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-slate-900">Асосий маълумотлар</h3>
                <StatusBadge status={p.status} />
              </div>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-xs text-slate-400 mb-0.5">Манзил</p>
                  <div className="flex items-start gap-1.5">
                    <MapPin size={13} className="text-slate-400 mt-0.5 shrink-0" />
                    <p className="text-slate-700 font-medium">{p.address}</p>
                  </div>
                </div>
                <div>
                  <p className="text-xs text-slate-400 mb-0.5">Статус</p>
                  <StatusBadge status={p.status} />
                </div>
                {p.startDate && (
                  <div>
                    <p className="text-xs text-slate-400 mb-0.5">Бошланиш</p>
                    <div className="flex items-center gap-1.5">
                      <Calendar size={13} className="text-slate-400" />
                      <p className="text-slate-700">{formatDate(p.startDate)}</p>
                    </div>
                  </div>
                )}
                {p.endDate && (
                  <div>
                    <p className="text-xs text-slate-400 mb-0.5">Тугаш</p>
                    <div className="flex items-center gap-1.5">
                      <Calendar size={13} className="text-slate-400" />
                      <p className="text-slate-700">{formatDate(p.endDate)}</p>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="flex items-center gap-2 mb-4">
                <TrendingUp size={16} className="text-blue-600" />
                <h3 className="text-sm font-semibold text-slate-900">Бюджет</h3>
              </div>
              <div className="grid grid-cols-2 gap-4 mb-4">
                <div className="p-3 rounded-xl bg-slate-50">
                  <p className="text-xs text-slate-400 mb-1">Режа бюджет</p>
                  <p className="text-sm font-bold text-slate-900">{formatCurrency(p.budget?.planned)}</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50">
                  <p className="text-xs text-slate-400 mb-1">Фактик харажат</p>
                  <p className={`text-sm font-bold ${overBudget ? 'text-red-600' : 'text-slate-900'}`}>
                    {formatCurrency(p.budget?.actual)}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50">
                  <p className="text-xs text-slate-400 mb-1">Режа / 1 яшаш м²</p>
                  {plannedPerM2.missing
                    ? <p className="text-sm font-bold text-amber-600">{LIVING_AREA_MISSING}</p>
                    : <p className="text-sm font-bold text-slate-900">{formatCurrency(plannedPerM2.value)}</p>}
                </div>
                <div className="p-3 rounded-xl bg-slate-50">
                  <p className="text-xs text-slate-400 mb-1">Факт / 1 яшаш м²</p>
                  {actualPerM2.missing
                    ? <p className="text-sm font-bold text-amber-600">{LIVING_AREA_MISSING}</p>
                    : <p className={`text-sm font-bold ${overBudget ? 'text-red-600' : 'text-slate-900'}`}>{formatCurrency(actualPerM2.value)}</p>}
                </div>
              </div>
              <div>
                <div className="flex justify-between items-center mb-2">
                  <span className="text-xs text-slate-500">Бюджет ишлатилиши</span>
                  <span className={`text-xs font-semibold ${overBudget ? 'text-red-600' : 'text-slate-700'}`}>
                    {Math.round(Math.min(budgetUsed, 100))}%
                    {overBudget && ' — Ошиб кетди!'}
                  </span>
                </div>
                <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${overBudget ? 'bg-red-500' : budgetUsed > 80 ? 'bg-amber-400' : 'bg-blue-600'}`}
                    style={{ width: `${Math.min(budgetUsed, 100)}%` }}
                  />
                </div>
                <p className="mt-2 text-[11px] text-slate-400">Формула: режа ва факт бюджет босқичлар йиғиндисидан ҳисобланади.</p>
              </div>
            </div>

            {stages.length > 0 && (
              <div className="bg-white rounded-xl border border-slate-200 p-5">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <Layers size={16} className="text-violet-600" />
                    <h3 className="text-sm font-semibold text-slate-900">Босқичлар</h3>
                  </div>
                  <Link to="/stages" className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-700 font-medium">
                    Барчаси <ChevronRight size={12} />
                  </Link>
                </div>
                <div className="space-y-2">
                  {stages.map((s) => {
                    const stageUsed = s.budget?.planned > 0 ? (s.budget.actual / s.budget.planned) * 100 : 0;
                    return (
                      <div key={s._id} className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 hover:bg-slate-100 transition-colors">
                        <div className="flex items-center justify-center w-7 h-7 shrink-0">
                          {stageStatusIcon[s.status] || <Clock size={14} className="text-slate-400" />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-medium text-slate-800 truncate">{s.name}</p>
                            <StatusBadge status={s.status} />
                          </div>
                          <p className="text-[11px] text-slate-400 mt-0.5">{stageTypeLabels[s.type] || s.type}</p>
                          {s.budget?.planned > 0 && (
                            <div className="mt-1.5 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${stageUsed > 100 ? 'bg-red-500' : stageUsed > 80 ? 'bg-amber-400' : 'bg-blue-500'}`}
                                style={{ width: `${Math.min(stageUsed, 100)}%` }}
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {Array.isArray(p.images) && p.images.length > 0 && (
              <div className="bg-white rounded-xl border border-slate-200 p-5">
                <div className="flex items-center gap-2 mb-4">
                  <Images size={16} className="text-violet-600" />
                  <h3 className="text-sm font-semibold text-slate-900">
                    Floor Plan галереяси
                    <span className="ml-2 text-xs font-normal text-slate-400">({p.images.length} та расм)</span>
                  </h3>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {p.images.map((url, idx) => (
                    <button
                      key={`${url}-${idx}`}
                      type="button"
                      onClick={() => setLightboxIdx(idx)}
                      className="group relative aspect-square overflow-hidden rounded-xl border border-slate-200 bg-slate-50 hover:border-violet-300 transition-all duration-200 hover:shadow-md"
                    >
                      <img src={url} alt={`Floor plan ${idx + 1}`}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105" />
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-all duration-200" />
                      <span className="absolute bottom-1.5 left-1.5 text-[10px] font-bold text-white bg-black/40 backdrop-blur px-1.5 py-0.5 rounded-md">{idx + 1}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-5">

            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="flex items-center gap-2 mb-3">
                <Navigation2 size={16} className="text-emerald-600" />
                <h3 className="text-sm font-semibold text-slate-900">Локация</h3>
              </div>

              {p.location?.lat && p.location?.lng ? (
                <>
                  <div className="flex items-center gap-2 mb-3 p-2.5 rounded-xl bg-emerald-50 border border-emerald-100">
                    <div className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                    <p className="text-xs font-mono text-emerald-700">
                      {p.location.lat.toFixed(6)}, {p.location.lng.toFixed(6)}
                    </p>
                  </div>
                  <div className="h-52 rounded-xl overflow-hidden border border-slate-200">
                    <StaticMap lat={p.location.lat} lng={p.location.lng} />
                  </div>
                  <a
                    href={`https://www.google.com/maps?q=${p.location.lat},${p.location.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 flex items-center justify-center gap-2 w-full py-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:border-slate-300 transition-colors"
                  >
                    <MapPin size={13} />
                    Google Maps да кўриш
                  </a>
                </>
              ) : (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <div className="flex items-center justify-center w-12 h-12 rounded-2xl bg-slate-100 mb-3">
                    <MapPin size={20} className="text-slate-300" />
                  </div>
                  <p className="text-sm text-slate-500 font-medium">Локация белгиланмаган</p>
                  <p className="text-xs text-slate-400 mt-1">Таҳрирлаш орқали локация қўшинг</p>
                  <button
                    onClick={() => setShowEdit(true)}
                    className="mt-3 px-4 py-2 rounded-xl text-xs font-medium text-blue-600 bg-blue-50 hover:bg-blue-100 transition-colors"
                  >
                    Локация қўшиш
                  </button>
                </div>
              )}
            </div>

            {apartmentStats.length > 0 && (
              <div className="bg-white rounded-xl border border-slate-200 p-5">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <Home size={16} className="text-blue-600" />
                    <h3 className="text-sm font-semibold text-slate-900">Квартиралар</h3>
                  </div>
                  <span className="text-xs text-slate-400">{totalApartments} та жами</span>
                </div>
                <div className="space-y-2">
                  {apartmentStats.map((a) => (
                    <div key={a._id} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50">
                      <div className="flex items-center gap-2">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${aptStatusColor[a._id] || 'bg-slate-100 text-slate-700'}`}>
                          {aptStatusLabel[a._id] || a._id}
                        </span>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-bold text-slate-900">{a.count} та</p>
                        {a.totalPrice > 0 && (
                          <p className="text-[11px] text-slate-400">{formatCurrency(a.totalPrice)}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                <Link to="/apartments" className="mt-3 flex items-center justify-center gap-1.5 w-full py-2.5 rounded-xl border border-slate-200 text-xs font-medium text-blue-600 hover:bg-blue-50 hover:border-blue-200 transition-colors">
                  Барча квартираларni кўриш <ChevronRight size={12} />
                </Link>
              </div>
            )}

            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">Тезкор амаллар</h3>
              <div className="space-y-2">
                {[
                  { icon: Edit2, label: 'Объектni таҳрирлаш', color: 'text-blue-600 bg-blue-50 hover:bg-blue-100', action: () => setShowEdit(true) },
                  { icon: Layers, label: 'Босқичлар', color: 'text-violet-600 bg-violet-50 hover:bg-violet-100', to: '/stages' },
                  { icon: Home, label: 'Квартиралар', color: 'text-emerald-600 bg-emerald-50 hover:bg-emerald-100', to: '/apartments' },
                  { icon: DollarSign, label: 'Молия', color: 'text-amber-600 bg-amber-50 hover:bg-amber-100', to: '/finance' },
                ].map((item) =>
                  item.to ? (
                    <Link key={item.label} to={item.to}
                      className={`flex items-center gap-2.5 p-2.5 rounded-xl text-xs font-medium transition-colors ${item.color}`}>
                      <item.icon size={14} />
                      {item.label}
                      <ChevronRight size={12} className="ml-auto" />
                    </Link>
                  ) : (
                    <button key={item.label} type="button" onClick={item.action}
                      className={`flex items-center gap-2.5 p-2.5 rounded-xl text-xs font-medium transition-colors w-full text-left ${item.color}`}>
                      <item.icon size={14} />
                      {item.label}
                      <ChevronRight size={12} className="ml-auto" />
                    </button>
                  )
                )}
              </div>
            </div>
          </div>
        </div>

        {(() => {
          // Underground count from the typed podval/parking config (with legacy
          // fallback), but never fewer than the server-computed undergroundFloors.
          const undergroundCount = Math.max(undergroundConfig(p).total, Number(p.undergroundFloors) || 0);
          const floorList = [
            ...Array.from({ length: p.floors || 0 }, (_, i) => i + 1),
            ...Array.from({ length: undergroundCount }, (_, i) => -(i + 1)), // -1, -2, …
          ];
          if (floorList.length === 0) return null;
          return (
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <QrCode size={16} className="text-indigo-600" />
                <h3 className="text-sm font-semibold text-slate-900">Қаватлар QR кодлари</h3>
              </div>
              <span className="text-xs text-slate-400">
                {p.floors || 0} та қават{undergroundCount > 0 ? ` + ${undergroundCount} ер ости` : ''}
              </span>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              Ҳар бир қаватнинг QR кодини чоп этиб, қават кириш жойига ёпиштиринг. Уста материалларни олгач,
              керакли қават QR кодини сканерлаб материалларни ўша қаватга ўтказади.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {floorList.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setQrFloor(n)}
                  className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50 hover:border-indigo-300 hover:bg-indigo-50/50 transition-all text-left group"
                >
                  <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-white border border-slate-200 shrink-0 group-hover:border-indigo-200">
                    <QrCode size={18} className="text-slate-400 group-hover:text-indigo-600" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-800 truncate">{floorLabelFor(p, n)}</p>
                    <p className="text-[11px] text-slate-400">QR код</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
          );
        })()}
      </div>

      <ProjectFormModal apiConfig={apiConfig}
        isOpen={showEdit}
        onClose={() => setShowEdit(false)}
        project={p}
        onSuccess={() => setShowEdit(false)}
      />

      <BlockQrModal
        block={qrBlock}
        isOpen={!!qrBlock}
        onClose={() => setQrBlock(null)}
      />

      <FloorQrModal
        project={p}
        floor={qrFloor}
        isOpen={qrFloor !== null}
        onClose={() => setQrFloor(null)}
        onGenerated={() => qc.invalidateQueries({ queryKey: [queryKeyProject, id] })}
      />

      {lightboxIdx !== null && Array.isArray(p.images) && (
        <div
          className="fixed inset-0 z-9999 flex items-center justify-center bg-black/90 backdrop-blur-sm"
          onClick={() => setLightboxIdx(null)}
        >
          <button
            className="absolute top-4 right-4 flex items-center justify-center w-10 h-10 rounded-full bg-white/10 text-white hover:bg-white/20 transition-colors"
            onClick={() => setLightboxIdx(null)}
          >
            ✕
          </button>
          {lightboxIdx > 0 && (
            <button
              className="absolute left-4 flex items-center justify-center w-10 h-10 rounded-full bg-white/10 text-white hover:bg-white/20 transition-colors"
              onClick={(e) => { e.stopPropagation(); setLightboxIdx(i => i - 1); }}
            >‹</button>
          )}
          {lightboxIdx < p.images.length - 1 && (
            <button
              className="absolute right-4 flex items-center justify-center w-10 h-10 rounded-full bg-white/10 text-white hover:bg-white/20 transition-colors"
              onClick={(e) => { e.stopPropagation(); setLightboxIdx(i => i + 1); }}
            >›</button>
          )}
          <img
            src={p.images[lightboxIdx]}
            alt={`Floor plan ${lightboxIdx + 1}`}
            className="max-w-[90vw] max-h-[90vh] object-contain rounded-xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
          <div className="absolute bottom-4 text-white/60 text-sm">
            {lightboxIdx + 1} / {p.images.length}
          </div>
        </div>
      )}
    </PageWrapper>
  );
}
