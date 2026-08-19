import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  Plus, Building2, MapPin, Calendar, DollarSign, Eye, Edit2, Trash2,
  FileText, ShieldCheck, AlertCircle, ChevronRight, ChevronDown, ChevronUp,
  Clock, Play, CheckCircle2, PauseCircle, Bot, TriangleAlert, Layers,
  LayoutGrid, Home,
} from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { EmptyState } from '../../components/common/EmptyState';
import { ProjectFormModal } from './ProjectFormModal';
import { ComplexFormModal } from './ComplexFormModal';
import { useConfirm } from '../../hooks/useConfirm';
import { formatCurrency, formatDate, formatArea } from '../../utils/format';
import { ProjectCardSkeleton } from './ProjectsSkeleton';
import { FloorOccupancy } from './FloorOccupancy';

const STATUS_FILTERS = [
  { v: '', l: 'Барчаси',     icon: Layers,       active: 'bg-indigo-600 text-white border-indigo-600 shadow-md',  inactive: 'bg-white border-slate-200 text-slate-500 hover:border-indigo-300 hover:text-indigo-600' },
  { v: 'planned',    l: 'Режада',       icon: Clock,        active: 'bg-slate-700 text-white border-slate-700 shadow-md',    inactive: 'bg-white border-slate-200 text-slate-500 hover:border-slate-400 hover:text-slate-700' },
  { v: 'in_progress',l: 'Жараёнда',    icon: Play,         active: 'bg-indigo-600 text-white border-indigo-600 shadow-md',  inactive: 'bg-white border-slate-200 text-slate-500 hover:border-indigo-400 hover:text-indigo-600' },
  { v: 'completed',  l: 'Тугалланган', icon: CheckCircle2, active: 'bg-emerald-600 text-white border-emerald-600 shadow-md',inactive: 'bg-white border-slate-200 text-slate-500 hover:border-emerald-400 hover:text-emerald-600' },
  { v: 'on_hold',    l: 'Тўхтатилган', icon: PauseCircle,  active: 'bg-amber-500 text-white border-amber-500 shadow-md',   inactive: 'bg-white border-slate-200 text-slate-500 hover:border-amber-400 hover:text-amber-600' },
];

const STATUS_CONFIG = {
  planned:     { label: 'Режада',       icon: Clock,        badge: 'bg-slate-100 text-slate-600',   dot: 'bg-slate-400' },
  in_progress: { label: 'Жараёнда',    icon: Play,         badge: 'bg-indigo-100 text-indigo-700', dot: 'bg-indigo-500' },
  completed:   { label: 'Тугалланган', icon: CheckCircle2, badge: 'bg-emerald-100 text-emerald-700',dot: 'bg-emerald-500' },
  on_hold:     { label: 'Тўхтатилган', icon: PauseCircle,  badge: 'bg-amber-100 text-amber-700',   dot: 'bg-amber-400' },
};

function getRisk(p) {
  if (p.status === 'completed') return 'done';
  if (!p.endDate) return 'normal';
  const daysLeft = Math.floor((new Date(p.endDate).getTime() - Date.now()) / 86_400_000);
  const progress = p.smeta?.avgProgress || 0;
  if (daysLeft < 0) return 'overdue';
  if (daysLeft < 30 && progress < 70) return 'risk';
  return 'normal';
}
const RISK_BORDER = {
  done:    'border-t-[3px] border-emerald-400',
  normal:  'border-t-[3px] border-indigo-500',
  risk:    'border-t-[3px] border-amber-400',
  overdue: 'border-t-[3px] border-red-500',
};

function aiForecast(p) {
  const progress = p.smeta?.avgProgress || 0;
  if (!p.startDate || progress <= 0 || progress >= 100) return null;
  const start   = new Date(p.startDate).getTime();
  const elapsed = Date.now() - start;
  if (elapsed <= 0) return null;
  return new Date(start + elapsed / (progress / 100));
}

export default function ProjectsPage({ apiConfig }) {
  const qc       = useQueryClient();
  const confirm  = useConfirm();
  const { projectsApi, queryKeyGrouped, queryKey, routeBase } = apiConfig;
  const navigate = useNavigate();
  const [statusFilter, setStatusFilter] = useState('');
  const [showCreate, setShowCreate]     = useState(false);
  const [createParent, setCreateParent] = useState(null);
  const [editProject, setEditProject]   = useState(null);
  const [showComplexModal, setShowComplexModal] = useState(false);
  const [editComplex, setEditComplex]   = useState(null);

  const { data: raw, isLoading } = useQuery({
    queryKey: [queryKeyGrouped, statusFilter],
    queryFn: () => api.get(projectsApi, { params: { grouped: true, status: statusFilter, limit: 200 } }),
    select: (r) => r.data?.data || r.data || [],
  });

  const deleteMut = useMutation({
    mutationFn: (id) => api.delete(`${projectsApi}/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [queryKeyGrouped] });
      qc.invalidateQueries({ queryKey: [queryKey] });
      toast.success('Объект ўчирилди');
    },
  });

  const handleDelete = async (p) => {
    const hasBlocks = p.blocks?.length > 0;
    const msg = hasBlocks
      ? `"${p.name}" мажмуаси ва унинг ${p.blocks.length} та блоки билан барча боғлиқ маълумотлар ўчирилади.`
      : `"${p.name}" объекти ва барча боғлиқ маълумотлар ўчирилади.`;
    const ok = await confirm({ title: 'Объектни ўчириш', message: msg, confirmText: 'Ҳа, ўчириш', variant: 'danger' });
    if (!ok) return;
    deleteMut.mutate(p._id);
    if (hasBlocks) for (const b of p.blocks) deleteMut.mutate(b._id);
  };

  const complexes   = (raw || []).filter(p => p.isComplex);
  const standalones = (raw || []).filter(p => !p.isComplex);
  return (
    <PageWrapper
      title="Объектлар"
      subtitle="Барча қурилиш объектлари"
      actions={
        <Button icon={<LayoutGrid size={15} />} onClick={() => { setEditComplex(null); setShowComplexModal(true); }}>
          Мажмуа яратиш
        </Button>
      }
    >
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {Array.from({ length: 6 }).map((_, i) => <ProjectCardSkeleton key={i} />)}
        </div>
      ) : complexes.length === 0 && standalones.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="Объектлар топилмади"
          description="Юқоридаги «Мажмуа яратиш» тугмаси орқали бошланг"
        />
      ) : (
        <div className="space-y-6">

          {complexes.length > 0 && (
            <div>
              {standalones.length > 0 && (
                <div className="flex items-center gap-3 mb-4">
                  <div className="h-px flex-1 bg-slate-200" />
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wide">Мажмуалар</span>
                  <div className="h-px flex-1 bg-slate-200" />
                </div>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                {complexes.map((cx) => <ComplexCard key={cx._id}
                  complex={cx}
                  onOpen={() => navigate(`${routeBase}/${cx._id}`)}
                  onEdit={() => { setEditComplex(cx); setShowComplexModal(true); }}
                  onDelete={() => handleDelete(cx)}
                />)}
              </div>
            </div>
          )}

          {standalones.length > 0 && (
            <div>
              {complexes.length > 0 && (
                <div className="flex items-center gap-3 mb-4">
                  <div className="h-px flex-1 bg-slate-200" />
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wide">Алоҳида объектлар</span>
                  <div className="h-px flex-1 bg-slate-200" />
                </div>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                {standalones.map((p) => (
                  <ProjectCard key={p._id} project={p} routeBase={routeBase}
                    onEdit={() => setEditProject(p)}
                    onDelete={async () => {
                      const ok = await confirm({ title: 'Объектни ўчириш', message: `"${p.name}" объекти ва барча боғлиқ маълумотлар ўчирилади.`, confirmText: 'Ҳа, ўчириш', variant: 'danger' });
                      if (ok) deleteMut.mutate(p._id);
                    }}
                  />
                ))}
              </div>
            </div>
          )}

        </div>
      )}

      <ComplexFormModal apiConfig={apiConfig}
        isOpen={showComplexModal}
        onClose={() => { setShowComplexModal(false); setEditComplex(null); }}
        complex={editComplex}
        onSuccess={() => { setShowComplexModal(false); setEditComplex(null); }}
      />

      <ProjectFormModal apiConfig={apiConfig}
        isOpen={showCreate}
        onClose={() => { setShowCreate(false); setCreateParent(null); }}
        project={null}
        parentProject={createParent}
        onSuccess={() => { setShowCreate(false); setCreateParent(null); }}
      />

      <ProjectFormModal apiConfig={apiConfig}
        isOpen={!!editProject}
        onClose={() => setEditProject(null)}
        project={editProject}
        onSuccess={() => setEditProject(null)}
      />
    </PageWrapper>
  );
}

function ComplexCard({ complex: cx, onOpen, onEdit, onDelete }) {
  const blocks         = cx.blocks || [];
  const cfg            = STATUS_CONFIG[cx.status] || STATUS_CONFIG.planned;
  const CIcon          = cfg.icon;
  const cover          = cx.images?.[0];
  const totalApartments= blocks.reduce((s, b) => s + (b.apartments || 0), cx.apartments || 0);
  const totalArea      = blocks.reduce((s, b) => s + (b.totalArea || 0), cx.totalArea || 0);
  const totalBudget    = blocks.reduce((s, b) => s + (b.budget?.planned || 0), cx.budget?.planned || 0);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-xl transition-all duration-200 overflow-hidden flex flex-col group cursor-pointer"
      onClick={onOpen}>

      <div className="relative h-44 shrink-0">
        {cover
          ? <img src={cover} alt={cx.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
          : <div className="w-full h-full bg-linear-to-br from-indigo-600 via-indigo-500 to-violet-600 flex items-center justify-center group-hover:from-indigo-700 group-hover:to-violet-700 transition-all duration-300">
              <Building2 size={48} className="text-white/25" />
            </div>
        }
        <div className="absolute inset-0 bg-linear-to-t from-black/65 via-black/15 to-transparent" />

        <div className="absolute top-3 left-3">
          <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full ${cfg.badge}`}>
            <CIcon size={9} /> {cfg.label}
          </span>
        </div>

        <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          <button onClick={(e) => { e.stopPropagation(); onEdit(); }}
            className="p-1.5 rounded-lg bg-black/40 backdrop-blur-sm text-white/80 hover:bg-black/60 transition-colors">
            <Edit2 size={13} />
          </button>
          <button onClick={(e) => { e.stopPropagation(); onDelete(); }}
            className="p-1.5 rounded-lg bg-black/40 backdrop-blur-sm text-white/80 hover:bg-red-500/80 transition-colors">
            <Trash2 size={13} />
          </button>
        </div>

        <div className="absolute bottom-0 left-0 right-0 px-4 pb-3">
          <h3 className="font-bold text-white text-base leading-tight line-clamp-1">{cx.name}</h3>
          {cx.address && (
            <div className="flex items-center gap-1 mt-0.5">
              <MapPin size={10} className="text-white/60 shrink-0" />
              <span className="text-[11px] text-white/60 truncate">{cx.address}</span>
            </div>
          )}
        </div>
      </div>

      <div className="px-4 py-3 flex items-center gap-3 flex-wrap border-t border-slate-100">
        <div className="flex items-center gap-1.5">
          <div className="w-6 h-6 rounded-lg bg-indigo-50 flex items-center justify-center">
            <Layers size={11} className="text-indigo-500" />
          </div>
          <span className="text-xs font-semibold text-slate-700">{blocks.length} блок</span>
        </div>
        {totalApartments > 0 && (
          <div className="flex items-center gap-1.5">
            <div className="w-6 h-6 rounded-lg bg-blue-50 flex items-center justify-center">
              <Home size={11} className="text-blue-500" />
            </div>
            <span className="text-xs text-slate-600">{totalApartments} хона</span>
          </div>
        )}
        {totalArea > 0 && (
          <span className="text-xs text-slate-400">{formatArea(totalArea)}</span>
        )}
        {totalBudget > 0 && (
          <span className="ml-auto text-xs font-semibold text-emerald-600">{formatCurrency(totalBudget)}</span>
        )}
      </div>

      <div className="px-4 pb-3 flex items-center justify-between">
        <span className="text-[11px] text-slate-400">
          {blocks.length === 0 ? 'Блоклар қўшилмаган' : `${blocks.length} та объект`}
        </span>
        <div className="flex items-center gap-1 text-indigo-500 text-[11px] font-semibold group-hover:gap-2 transition-all">
          <span>Очиш</span>
          <ChevronRight size={13} />
        </div>
      </div>
    </div>
  );
}

export function ProjectCard({ project: p, parentName, routeBase = '/projects', onEdit, onDelete }) {
  const cfg        = STATUS_CONFIG[p.status] || STATUS_CONFIG.planned;
  const StatusIcon = cfg.icon;
  const risk       = getRisk(p);
  const forecast   = aiForecast(p);
  const apt        = p.aptStats || { sold: 0, available: 0, reserved: 0, blocked: 0, total: 0 };

  const budgetUsed = p.budget?.planned > 0 ? (p.budget.actual / p.budget.planned) * 100 : 0;
  const overBudget = budgetUsed > 100;

  const sm             = p.smeta || {};
  const totalStages    = sm.totalStages    || 0;
  const completedStages= sm.completedStages || 0;
  const inProgressCount= sm.inProgressStages || 0;
  const avgProgress    = sm.avgProgress    || 0;
  const hasSmeta       = (sm.smetaStages   || 0) > 0;
  const allApproved    = hasSmeta && sm.approvedStages === sm.smetaStages;
  const partApproved   = hasSmeta && sm.approvedStages > 0 && !allApproved;

  const daysLeft  = p.endDate ? Math.floor((new Date(p.endDate).getTime() - Date.now()) / 86_400_000) : null;
  const isOverdue = daysLeft !== null && daysLeft < 0 && p.status !== 'completed';
  const isToday   = daysLeft === 0;
  const progBar   = avgProgress >= 75 ? 'bg-emerald-500' : avgProgress >= 40 ? 'bg-indigo-500' : 'bg-amber-400';

  return (
    <div className={`bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-lg transition-all duration-200 flex flex-col overflow-hidden ${RISK_BORDER[risk]}`}>

      <div className="px-5 pt-4 pb-3.5">
        {parentName && (
          <div className="mb-2">
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-500 bg-indigo-50 px-2 py-0.5 rounded-md">
              <Building2 size={9} /> {parentName}
            </span>
          </div>
        )}
        <div className="flex items-start justify-between gap-3 mb-1.5">
          <h3 className="font-bold text-slate-900 text-[15px] leading-snug flex-1 line-clamp-2">{p.name}</h3>
          <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full shrink-0 ${cfg.badge}`}>
            <StatusIcon size={9} /> {cfg.label}
          </span>
        </div>
        <div className="flex items-center gap-1.5 mb-2.5">
          <MapPin size={11} className="text-slate-400 shrink-0" />
          <p className="text-xs text-slate-400 truncate">{p.address || '—'}</p>
        </div>
        {p.blockName && (
          <div className="mb-2">
            <span className="inline-flex items-center text-[11px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-100 px-2.5 py-0.5 rounded-lg">
              {p.blockName}
            </span>
          </div>
        )}
        {(p.floors > 0 || p.apartments > 0 || p.totalArea > 0) && (
          <div className="flex flex-wrap gap-1.5">
            {p.floors      > 0 && <SpecPill>{p.floors} қ.</SpecPill>}
            {p.entrances   > 0 && <SpecPill>{p.entrances} п.</SpecPill>}
            {p.apartments  > 0 && <SpecPill>{p.apartments} хона</SpecPill>}
            {p.totalArea   > 0 && <SpecPill>{formatArea(p.totalArea)}</SpecPill>}
          </div>
        )}
      </div>

      {p.floorOccupancy?.floors?.length > 0 && (
        <>
          <Divider />
          <div className="px-5 py-3">
            <FloorOccupancy occupancy={p.floorOccupancy} compact />
          </div>
        </>
      )}

      <Divider />

      {apt.total > 0 && (
        <>
          <div className="px-5 py-3 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Home size={12} className="text-slate-400" />
                <span className="text-xs font-semibold text-slate-600">Хоналар сотуви</span>
              </div>
              <span className="text-[11px] font-bold text-slate-500">
                <span className="text-blue-600">{apt.sold}</span>
                <span className="text-slate-300 mx-1">/</span>
                {apt.total} та
              </span>
            </div>
            <div className="flex h-2 rounded-full overflow-hidden bg-slate-100 gap-px">
              {apt.sold      > 0 && <div className="bg-blue-500 transition-all"    style={{ flex: apt.sold }} />}
              {apt.reserved  > 0 && <div className="bg-amber-400 transition-all"   style={{ flex: apt.reserved }} />}
              {apt.available > 0 && <div className="bg-emerald-400 transition-all" style={{ flex: apt.available }} />}
              {apt.blocked   > 0 && <div className="bg-red-300 transition-all"     style={{ flex: apt.blocked }} />}
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              {apt.sold      > 0 && (
                <span className="flex items-center gap-1 text-[10px] font-semibold text-blue-600">
                  <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />{apt.sold} сотилган
                </span>
              )}
              {apt.reserved  > 0 && (
                <span className="flex items-center gap-1 text-[10px] font-semibold text-amber-600">
                  <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />{apt.reserved} банд
                </span>
              )}
              {apt.available > 0 && (
                <span className="flex items-center gap-1 text-[10px] font-semibold text-emerald-600">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />{apt.available} бўш
                </span>
              )}
              {apt.blocked   > 0 && (
                <span className="flex items-center gap-1 text-[10px] font-semibold text-red-400">
                  <span className="w-2 h-2 rounded-full bg-red-300 shrink-0" />{apt.blocked} блок
                </span>
              )}
            </div>
          </div>
          <Divider />
        </>
      )}

      <div className="px-5 py-3 grid grid-cols-3 gap-1 text-center">
        <TimeCell icon={<Calendar size={10} className="text-slate-400" />} label="Бошланиш">
          {formatDate(p.startDate)}
        </TimeCell>
        <TimeCell icon={<Calendar size={10} className="text-slate-400" />} label="Тугаш режаси">
          {formatDate(p.endDate)}
        </TimeCell>
        <TimeCell
          icon={isOverdue ? <TriangleAlert size={10} className="text-red-500" /> : <Clock size={10} className="text-slate-400" />}
          label={isOverdue ? 'Кечикиш' : 'Қолди'}
        >
          {daysLeft === null ? '—'
            : isToday   ? <span className="text-amber-600 font-bold text-xs">Бугун</span>
            : isOverdue ? <span className="text-red-600 font-bold">{Math.abs(daysLeft)} кун</span>
            :             <span className="text-emerald-700 font-bold">{daysLeft} кун</span>}
        </TimeCell>
      </div>

      <Divider />

      <div className="px-5 py-3.5 space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Layers size={12} className="text-slate-400" />
            <span className="text-xs font-semibold text-slate-600">Умумий тараққиёт</span>
          </div>
          <span className={`text-xs font-bold tabular-nums ${avgProgress >= 75 ? 'text-emerald-600' : avgProgress >= 40 ? 'text-indigo-600' : 'text-amber-600'}`}>
            {avgProgress}%
          </span>
        </div>
        <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
          <div className={`h-full rounded-full transition-all duration-500 ${progBar}`} style={{ width: `${Math.min(avgProgress, 100)}%` }} />
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[11px] text-slate-400">
            Тугалланди: <b className="text-slate-600 font-semibold">{completedStages}</b>
            <span className="text-slate-300 mx-1">/</span>
            {totalStages} босқич
          </span>
          {inProgressCount > 0 && (
            <span className="text-[10px] bg-blue-50 text-blue-600 font-semibold px-2 py-0.5 rounded-full">
              ▶ {inProgressCount} жараёнда
            </span>
          )}
        </div>
      </div>

      <Divider />

      {p.budget?.planned > 0 && (
        <>
          <div className="px-5 py-3 space-y-1.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <DollarSign size={12} className="text-slate-400" />
                <span className="text-xs font-semibold text-slate-600">Бюджет</span>
              </div>
              <span className={`text-xs font-bold tabular-nums ${overBudget ? 'text-red-600' : budgetUsed > 80 ? 'text-amber-600' : 'text-slate-500'}`}>
                {Math.round(Math.min(budgetUsed, 999))}% освоено
              </span>
            </div>
            <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div className={`h-full rounded-full transition-all duration-500 ${overBudget ? 'bg-red-500' : budgetUsed > 80 ? 'bg-amber-400' : 'bg-indigo-500'}`}
                style={{ width: `${Math.min(budgetUsed, 100)}%` }} />
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400">Режа: <b className="text-slate-600 font-semibold">{formatCurrency(p.budget.planned)}</b></span>
              {p.budget.actual > 0 && (
                <span className="text-slate-400">Факт: <b className={`font-semibold ${overBudget ? 'text-red-600' : 'text-slate-600'}`}>{formatCurrency(p.budget.actual)}</b></span>
              )}
            </div>
          </div>
          <Divider />
        </>
      )}

      {forecast && p.status !== 'completed' && (
        <>
          <div className="px-5 py-3">
            {(() => {
              const late     = p.endDate && forecast > new Date(p.endDate);
              const diffDays = p.endDate ? Math.round((forecast - new Date(p.endDate)) / 86_400_000) : 0;
              return (
                <div className={`rounded-xl px-3.5 py-2.5 flex items-start gap-2.5 ${late ? 'bg-amber-50 border border-amber-200' : 'bg-indigo-50 border border-indigo-100'}`}>
                  <Bot size={15} className={`mt-0.5 shrink-0 ${late ? 'text-amber-500' : 'text-indigo-400'}`} />
                  <div className="flex-1 min-w-0">
                    <p className={`text-[10px] font-bold uppercase tracking-wide mb-0.5 ${late ? 'text-amber-600' : 'text-indigo-500'}`}>AI Прогноз</p>
                    <p className={`text-[11px] leading-snug ${late ? 'text-amber-800' : 'text-indigo-700'}`}>
                      {late
                        ? <>Лойиҳа тахминан <b>{formatDate(forecast)}</b> га тугайди — режадан <b>{diffDays} кун кечроқ</b></>
                        : <>Жорий суръатда лойиҳа <b>{formatDate(forecast)}</b> да тугайди</>}
                    </p>
                    {late && <p className="text-[10px] text-amber-500 mt-0.5">Қурилиш суръати режадагидан паст</p>}
                  </div>
                </div>
              );
            })()}
          </div>
          <Divider />
        </>
      )}

      {isOverdue && (
        <>
          <div className="px-5 py-2.5">
            <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5">
              <TriangleAlert size={14} className="text-red-500 shrink-0" />
              <p className="text-[11px] font-semibold text-red-700">
                Топшириш муддати <b>{Math.abs(daysLeft)} кун</b> дан ошиб кетди
              </p>
            </div>
          </div>
          <Divider />
        </>
      )}

      <div className="px-5 py-3 flex-1">
        {hasSmeta ? (
          <Link to="/smeta" className="flex items-center justify-between gap-2 group">
            <div className="flex items-center gap-2 min-w-0">
              <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${allApproved ? 'bg-emerald-100' : 'bg-indigo-50'}`}>
                {allApproved ? <ShieldCheck size={13} className="text-emerald-600" /> : <FileText size={13} className="text-indigo-500" />}
              </div>
              <div className="min-w-0">
                <p className={`text-xs font-semibold leading-tight ${allApproved ? 'text-emerald-700' : 'text-indigo-600'}`}>
                  {allApproved ? 'Смета тасдиқланган' : partApproved ? 'Қисман тасдиқланган' : 'Смета лойиҳа'}
                </p>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  {sm.smetaStages}/{totalStages} босқич · {formatCurrency(sm.budget)}
                </p>
              </div>
            </div>
            <ChevronRight size={13} className="text-slate-300 group-hover:text-indigo-500 transition-colors shrink-0" />
          </Link>
        ) : (
          <Link to="/smeta" className="flex items-center gap-2 group">
            <div className="w-7 h-7 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
              <AlertCircle size={13} className="text-amber-500" />
            </div>
            <div>
              <p className="text-xs font-semibold text-amber-700 leading-tight">Смета қўшилмаган</p>
              <p className="text-[10px] text-amber-500 mt-0.5">Бюджет режасини тузинг →</p>
            </div>
          </Link>
        )}
      </div>

      <div className="px-5 py-2.5 bg-slate-50 border-t border-slate-100 rounded-b-2xl flex items-center justify-between">
        <Link to={`${routeBase}/${p._id}`}
          className="flex items-center gap-1.5 text-xs text-indigo-600 font-semibold hover:text-indigo-800 transition-colors">
          <Eye size={13} /> Батафсил
        </Link>
        <div className="flex items-center gap-0.5">
          <button onClick={onEdit} title="Таҳрирлаш"
            className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors">
            <Edit2 size={13} />
          </button>
          <button onClick={onDelete} title="Ўчириш"
            className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors">
            <Trash2 size={13} />
          </button>
        </div>
      </div>
    </div>
  );
}

function Divider() {
  return <div className="h-px bg-slate-100 mx-5" />;
}
function SpecPill({ children }) {
  return (
    <span className="inline-flex items-center text-[10px] font-medium text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
      {children}
    </span>
  );
}
function TimeCell({ icon, label, children }) {
  return (
    <div className="flex flex-col items-center gap-0.5">
      <div className="flex items-center gap-1 text-[10px] text-slate-400 mb-0.5">{icon}{label}</div>
      <div className="text-[11px] font-semibold text-slate-700 leading-tight">{children || '—'}</div>
    </div>
  );
}
