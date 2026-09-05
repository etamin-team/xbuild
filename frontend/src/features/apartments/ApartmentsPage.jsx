import { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  Building2, X, Camera, FileText, Ruler, DoorOpen,
  DollarSign, Save, Edit2, MapPin, Hash,
  TrendingUp, Home, BadgeCheck, UserRound, Wallet,
  Download, Expand, Minimize2, Images, Plus, Tag, CheckCircle, Loader2, Car, Link2, Unlink2, Warehouse,
  History, Ban, AlertTriangle, Phone, Wind, ArrowUpRight, ArrowDownLeft,
  ChevronLeft, ChevronRight, ZoomIn,
} from 'lucide-react';
import api from '../../api';
import { ApartmentsApiContext, useApartmentsApi } from './apiConfig';
import { useConfirm } from '../../hooks/useConfirm';
import { useSalesAptFilterStore } from '../../store/uiStore';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { PageSkeleton } from '../../components/common/Skeleton';
import { StatusBadge } from '../../components/common/Badge';
import { formatCurrency, formatDate } from '../../utils/format';
import { SumInput } from '../../components/common/SumInput';
import { downloadApartmentPdf } from '../../utils/apartmentPdf';
import { useApartmentsPageQueries } from './hooks/useApartmentsPageQueries';
import {
  STATUS_BG, STATUS_SOLID, STATUS_LABEL, roomLabel, roomDotColor,
  ROOM_OPTS, PAYMENT_TYPE_LABELS, DEAL_TYPE_META, DEFAULT_SELLER,
} from './constants';
import {
  getTodayValue, getReservedUntilValue, getFloorPlanImages,
  getContractHtml, downloadContractDoc,
} from './utils';


import { AptTooltip } from './components/AptTooltip';
import { ApartmentPanel } from './components/ApartmentPanel';
import { ApartmentHistoryModal } from './components/ApartmentHistoryModal';
import { ApartmentEditModal } from './components/ApartmentEditModal';
import { DealModal } from './components/DealModal';
import { ContractViewerModal } from './components/ContractViewerModal';
import { AddParkingModal } from './components/AddParkingModal';
import { AddBasementModal } from './components/AddBasementModal';

export default function ApartmentsPage({ apiConfig }) {
  const cfg = apiConfig;
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.role === 'admin' || user?.role === 'super_admin';
  const canProcessDeal = isAdmin || user?.role === 'sales_manager';
  const {
    selectedCategory, setSelectedCategory,
    selectedProject,  setSelectedProject,
  } = useSalesAptFilterStore();
  const [selectedApt, setSelectedApt] = useState(null);
  const [editApt, setEditApt] = useState(null);
  const [dealApt, setDealApt] = useState(null);
  const [contractSale, setContractSale] = useState(null);
  const [historyAptId, setHistoryAptId] = useState(null);
  const [hoveredApt, setHoveredApt] = useState(null);
  const tooltipRef = useRef(null);
  const [localOverrides, setLocalOverrides] = useState({});
  const [filterStatus, setFilterStatus] = useState(new Set());
  const [filterRooms, setFilterRooms] = useState(new Set());
  const [filterBalcony, setFilterBalcony] = useState(false);
  const [filterView, setFilterView] = useState(new Set());
  const [showAddParking, setShowAddParking] = useState(false);
  const [showAddBasement, setShowAddBasement] = useState(false);
  const [linkedUnitLoading, setLinkedUnitLoading] = useState(false);
  const [renumFrom, setRenumFrom] = useState('');
  const [renumTo, setRenumTo] = useState('');
  const [renumDelta, setRenumDelta] = useState('20');
  const [renumbering, setRenumbering] = useState(false);
  const confirm = useConfirm();
  const isCrmApartments = cfg.apartmentsApi === '/apartments';

  const toggleStatus = (k) => setFilterStatus((prev) => {
    const next = new Set(prev);
    next.has(k) ? next.delete(k) : next.add(k);
    return next;
  });
  const toggleRoom = (r) => setFilterRooms((prev) => {
    const next = new Set(prev);
    next.has(r) ? next.delete(r) : next.add(r);
    return next;
  });
  const hasFilter = filterStatus.size > 0 || filterRooms.size > 0 || filterBalcony || filterView.size > 0;
  const clearFilters = () => { setFilterStatus(new Set()); setFilterRooms(new Set()); setFilterBalcony(false); setFilterView(new Set()); };
  const toggleView = (v) => setFilterView((prev) => { const next = new Set(prev); if (next.has(v)) next.delete(v); else next.add(v); return next; });

  const isMatch = (apt) => {
    const statusOk = filterStatus.size === 0 || filterStatus.has(apt.status);
    const balconyOk = !filterBalcony || apt.hasBalcony === true;
    const viewOk = filterView.size === 0 || filterView.has(apt.view || 'street');
    if (filterRooms.size === 0) return statusOk && balconyOk && viewOk;
    const isBasement = apt.floor === -1 || apt.unitType === 'basement';
    const isParking = apt.floor <= -2 || apt.unitType === 'parking';
    let typeOk;
    if (isParking) typeOk = filterRooms.has('parking');
    else if (isBasement) typeOk = filterRooms.has('basement');
    else typeOk = filterRooms.has(Math.min(apt.rooms || 1, 4));
    return statusOk && typeOk && balconyOk && viewOk;
  };

  const { projects, clients } = useApartmentsPageQueries(cfg, { canProcessDeal });

  const complexes = useMemo(() => projects?.filter(p => p.isComplex) || [], [projects]);
  const visibleProjects = useMemo(() => {
    if (!projects?.length) return [];
    if (!complexes.length) return projects;
    if (selectedCategory === '__all__') return projects.filter(p => !p.isComplex);
    return projects.filter(p => String(p.parentId) === selectedCategory);
  }, [projects, complexes, selectedCategory]);


  useEffect(() => {
    setSelectedApt(null);
  }, [selectedProject]);

  const activeProjectId = selectedProject && selectedProject !== '__all__' ? selectedProject : null;

  const { data: apartments, isLoading } = useQuery({
    queryKey: [cfg.queryKeyApartments, activeProjectId],
    queryFn: () => api.get(`${cfg.apartmentsApi}?projectId=${activeProjectId}&limit=500`),
    select: (r) => r.data,
    enabled: !!activeProjectId,
  });

  const mergedApts = (apartments || []).map((a) =>
    localOverrides[a._id] ? { ...a, ...localOverrides[a._id] } : a
  );
  const displayApt = selectedApt
    ? (localOverrides[selectedApt._id] ? { ...selectedApt, ...localOverrides[selectedApt._id] } : selectedApt)
    : null;

  const currentProject = projects?.find((p) => p._id === selectedProject) || null;
  const tenant = useAuthStore((s) => s.tenant);

  const { data: displaySale } = useQuery({
    queryKey: ['sales-sale-detail', displayApt?.saleId],
    queryFn: () => api.get(`${cfg.salesApi}/${displayApt.saleId}`),
    select: (r) => r.data,
    enabled: !!displayApt?.saleId,
  });

  const linkedUnit = displayApt
    ? (displayApt.linkedUnitId
      ? (typeof displayApt.linkedUnitId === 'object' && displayApt.linkedUnitId !== null
        ? displayApt.linkedUnitId
        : mergedApts.find(a => a._id === String(displayApt.linkedUnitId)))
      : null)
    : null;

  const displayAptIsBasement = displayApt && (displayApt.floor === -1 || displayApt.unitType === 'basement');
  const linkedBasement = (displayApt && !displayAptIsBasement)
    ? (displayApt.linkedBasementId
      ? (typeof displayApt.linkedBasementId === 'object' && displayApt.linkedBasementId !== null
        ? displayApt.linkedBasementId
        : mergedApts.find(a => a._id === String(displayApt.linkedBasementId)))
      : null)
    : null;

  const availableUnitsForLink = displayApt
    ? mergedApts.filter(a => {
      const isParking = a.floor <= -2 || a.unitType === 'parking';
      const isBasement = a.floor === -1 || a.unitType === 'basement';
      const isApartment = !isParking && !isBasement;
      const curIsParking = displayApt.floor <= -2 || displayApt.unitType === 'parking';
      const curIsBasement = displayApt.floor === -1 || displayApt.unitType === 'basement';
      if (curIsParking || curIsBasement) {
        if (!isApartment) return false;
      } else {
        if (!isParking) return false;
      }
      if (a._id === displayApt._id) return false;
      if (a.status === 'sold') return false;
      if (!a.linkedUnitId) return true;
      const lid = typeof a.linkedUnitId === 'object' ? a.linkedUnitId?._id : a.linkedUnitId;
      return String(lid) === String(displayApt._id);
    })
    : [];

  const availableBasementsForLink = displayApt
    ? mergedApts.filter(a => {
      const isBasement = a.floor === -1 || a.unitType === 'basement';
      if (!isBasement) return false;
      if (a._id === displayApt._id) return false;
      if (a.status === 'sold') return false;
      if (!a.linkedBasementId) return true;
      const lid = typeof a.linkedBasementId === 'object' ? a.linkedBasementId?._id : a.linkedBasementId;
      return String(lid) === String(displayApt._id);
    })
    : [];

  const byFloor = {};
  mergedApts.forEach((a) => { if (!byFloor[a.floor]) byFloor[a.floor] = []; byFloor[a.floor].push(a); });
  const floors = Object.keys(byFloor).map(Number).sort((a, b) => b - a);

  const normalFloors = floors.filter(f => f > 0);
  const basementFloors = floors.filter(f => f === -1);
  const parkingFloors = floors.filter(f => f <= -2);
  const entranceNums = [...new Set(
    mergedApts.filter(a => a.floor > 0).map(a => a.entrance)
  )].sort((a, b) => a - b);
  const aptsPerEntrance = {};
  entranceNums.forEach(ent => {
    let max = 0;
    normalFloors.forEach(f => {
      const cnt = (byFloor[f] || []).filter(a => a.entrance === ent).length;
      if (cnt > max) max = cnt;
    });
    aptsPerEntrance[ent] = max || 1;
  });

  const stats = {
    available: mergedApts.filter((a) => a.status === 'available').length,
    reserved: mergedApts.filter((a) => a.status === 'reserved').length,
    sold: mergedApts.filter((a) => a.status === 'sold').length,
    blocked: mergedApts.filter((a) => a.status === 'blocked').length,
  };

  const handleAptSaved = (updated) => {
    setLocalOverrides((prev) => ({ ...prev, [updated._id]: updated }));
    setSelectedApt((prev) => prev?._id === updated._id ? { ...prev, ...updated } : prev);
    setEditApt(null);
  };

  const handleDealSaved = (sale, updatedApartment) => {
    setLocalOverrides((prev) => ({ ...prev, [updatedApartment._id]: updatedApartment }));
    setSelectedApt(updatedApartment);
    setDealApt(null);
    if (sale?.dealType !== 'reservation') {
      setContractSale(sale);
    }
  };

  const handleLinkUnit = async (targetId) => {
    if (!displayApt) return;
    try {
      const res = await api.put(`${cfg.apartmentsApi}/${displayApt._id}/link`, { linkId: targetId });
      const updated = res.data;
      setLocalOverrides((prev) => {
        const next = { ...prev };
        next[displayApt._id] = { ...(next[displayApt._id] || {}), linkedUnitId: updated.linkedUnitId };
        if (targetId) {
          next[targetId] = { ...(next[targetId] || {}), linkedUnitId: { _id: displayApt._id, number: displayApt.number, floor: displayApt.floor, unitType: displayApt.unitType, status: displayApt.status, area: displayApt.area, totalPrice: displayApt.totalPrice, rooms: displayApt.rooms, entrance: displayApt.entrance } };
        }
        return next;
      });
      setSelectedApt((prev) => prev?._id === displayApt._id ? { ...prev, linkedUnitId: updated.linkedUnitId } : prev);
      queryClient.invalidateQueries({ queryKey: [cfg.queryKeyApartments] });
      toast.success('Боғлиқ ўрнатилди');
    } catch (e) {
      toast.error(e?.message || 'Хато юз берди');
    }
  };

  const handleLinkBasement = async (targetId) => {
    if (!displayApt) return;
    try {
      const res = await api.put(`${cfg.apartmentsApi}/${displayApt._id}/link-basement`, { linkId: targetId });
      const updated = res.data;
      setLocalOverrides((prev) => {
        const next = { ...prev };
        next[displayApt._id] = { ...(next[displayApt._id] || {}), linkedBasementId: updated.linkedBasementId };
        if (targetId) {
          next[targetId] = { ...(next[targetId] || {}), linkedBasementId: { _id: displayApt._id, number: displayApt.number, floor: displayApt.floor, unitType: displayApt.unitType, status: displayApt.status, area: displayApt.area, totalPrice: displayApt.totalPrice, rooms: displayApt.rooms, entrance: displayApt.entrance } };
        }
        return next;
      });
      setSelectedApt((prev) => prev?._id === displayApt._id ? { ...prev, linkedBasementId: updated.linkedBasementId } : prev);
      queryClient.invalidateQueries({ queryKey: [cfg.queryKeyApartments] });
      toast.success('Подвал боғлиқ ўрнатилди');
    } catch (e) {
      toast.error(e?.message || 'Хато юз берди');
    }
  };

  const handleUnlinkBasement = async () => {
    if (!displayApt) return;
    const prevLinkedId = typeof displayApt.linkedBasementId === 'object'
      ? displayApt.linkedBasementId?._id
      : displayApt.linkedBasementId;
    try {
      await api.put(`${cfg.apartmentsApi}/${displayApt._id}/link-basement`, { linkId: null });
      setLocalOverrides((prev) => {
        const next = { ...prev };
        next[displayApt._id] = { ...(next[displayApt._id] || {}), linkedBasementId: null };
        if (prevLinkedId) {
          next[prevLinkedId] = { ...(next[prevLinkedId] || {}), linkedBasementId: null };
        }
        return next;
      });
      setSelectedApt((prev) => prev?._id === displayApt._id ? { ...prev, linkedBasementId: null } : prev);
      queryClient.invalidateQueries({ queryKey: [cfg.queryKeyApartments] });
      toast.success('Подвал боғлиқ узилди');
    } catch (e) {
      toast.error(e?.message || 'Хато юз берди');
    }
  };

  const handleUnlinkUnit = async () => {
    if (!displayApt) return;
    const prevLinkedId = typeof displayApt.linkedUnitId === 'object'
      ? displayApt.linkedUnitId?._id
      : displayApt.linkedUnitId;
    try {
      await api.put(`${cfg.apartmentsApi}/${displayApt._id}/link`, { linkId: null });
      setLocalOverrides((prev) => {
        const next = { ...prev };
        next[displayApt._id] = { ...(next[displayApt._id] || {}), linkedUnitId: null };
        if (prevLinkedId) {
          next[prevLinkedId] = { ...(next[prevLinkedId] || {}), linkedUnitId: null };
        }
        return next;
      });
      setSelectedApt((prev) => prev?._id === displayApt._id ? { ...prev, linkedUnitId: null } : prev);
      queryClient.invalidateQueries({ queryKey: [cfg.queryKeyApartments] });
      toast.success('Боғлиқ узилди');
    } catch (e) {
      toast.error(e?.message || 'Хато юз берди');
    }
  };

  const handleRenumber = async () => {
    if (!isCrmApartments || !activeProjectId) return;
    const floorFrom = Number(renumFrom);
    const floorTo = Number(renumTo);
    const delta = Number(renumDelta);
    if (!Number.isFinite(floorFrom) || !Number.isFinite(floorTo) || floorFrom > floorTo) {
      toast.error('Қават оралиғини тўғри ёзинг');
      return;
    }
    if (!Number.isInteger(delta) || delta === 0) {
      toast.error('Силжиш бутун сон бўлиши керак');
      return;
    }
    const inRange = mergedApts.filter((a) => a.floor >= floorFrom && a.floor <= floorTo);
    const ok = await confirm({
      title: 'Рақамларни силжитиш',
      message: `${floorFrom}–${floorTo} қават, ${inRange.length} хонадон. Рақам ${delta > 0 ? '+' : ''}${delta}. Масалан 1 → ${1 + delta}.`,
      confirmText: 'Силжитиш',
      variant: 'warning',
    });
    if (!ok) return;
    setRenumbering(true);
    try {
      const res = await api.post(`${cfg.apartmentsApi}/renumber`, {
        projectId: activeProjectId,
        floorFrom,
        floorTo,
        delta,
      });
      setLocalOverrides({});
      queryClient.invalidateQueries({ queryKey: [cfg.queryKeyApartments] });
      toast.success(res?.message || `${res?.data?.count || inRange.length} рақам ўзгарди`);
    } catch (e) {
      toast.error(e?.message || 'Рақам силжитилмади');
    } finally {
      setRenumbering(false);
    }
  };

  return (
    <ApartmentsApiContext.Provider value={apiConfig}>

    <PageWrapper title="Квартиралар" subtitle="Шахмат — квартира режаси ва ҳолати">

      <div className="space-y-2 mb-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide w-14 shrink-0">Ҳолат</span>
          {[
            { k: 'available', label: 'Бўш', count: stats.available, active: 'bg-emerald-500 text-white border-emerald-500 shadow-md shadow-emerald-200', idle: 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100', dot: 'bg-emerald-500' },
            { k: 'reserved', label: 'Банд', count: stats.reserved, active: 'bg-amber-500  text-white border-amber-500  shadow-md shadow-amber-200', idle: 'bg-amber-50  text-amber-700  border-amber-200  hover:bg-amber-100', dot: 'bg-amber-500' },
            { k: 'sold', label: 'Сотилган', count: stats.sold, active: 'bg-blue-500   text-white border-blue-500   shadow-md shadow-blue-200', idle: 'bg-blue-50   text-blue-700   border-blue-200   hover:bg-blue-100', dot: 'bg-blue-500' },
            { k: 'blocked', label: 'Блок', count: stats.blocked, active: 'bg-red-500    text-white border-red-500    shadow-md shadow-red-200', idle: 'bg-red-50    text-red-700    border-red-200    hover:bg-red-100', dot: 'bg-red-500' },
          ].map(({ k, label, count, active, idle, dot }) => {
            const isActive = filterStatus.has(k);
            return (
              <button key={k} onClick={() => toggleStatus(k)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all duration-150 ${isActive ? active : idle}`}>
                <div className={`w-2 h-2 rounded-full ${isActive ? 'bg-white' : dot}`} />
                {label}
                <span className={`ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${isActive ? 'bg-white/25' : 'bg-black/8'}`}>{count}</span>
              </button>
            );
          })}

          {hasFilter && (
            <button onClick={clearFilters}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-slate-600 text-xs font-semibold hover:bg-slate-100 hover:border-slate-400 transition-all duration-150 ml-1">
              <span className="w-3.5 h-3.5 rounded-full border-2 border-slate-400 flex items-center justify-center text-[9px]">✕</span>
              Барчасини кўрсатиш
            </button>
          )}

          {projects?.length > 0 && (
            <div className="flex items-center gap-2 ml-auto">
              {complexes.length > 0 && (
                <div className="relative flex items-center">
                  <Building2 size={13} className="absolute left-2.5 text-slate-400 pointer-events-none" />
                  <select
                    value={selectedCategory}
                    onChange={(e) => setSelectedCategory(e.target.value)}
                    className="input pl-7 pr-8 text-xs min-w-[160px] cursor-pointer"
                  >
                    <option value="__all__">Барча категория</option>
                    {complexes.map(c => (
                      <option key={c._id} value={c._id}>{c.name}</option>
                    ))}
                  </select>
                </div>
              )}

              <div className="relative flex items-center">
                <Hash size={13} className="absolute left-2.5 text-slate-400 pointer-events-none" />
                <select
                  value={selectedProject}
                  onChange={(e) => setSelectedProject(e.target.value)}
                  className="input pl-7 pr-8 text-xs min-w-[180px] cursor-pointer"
                >
                  <option value="">— Объект танланг —</option>
                  {visibleProjects.map(p => (
                    <option key={p._id} value={p._id}>{p.name}</option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide w-14 shrink-0">Хона</span>
          {[
            { r: 1, label: '1-хонали', active: 'bg-sky-500     text-white border-sky-500     shadow-md shadow-sky-200', idle: 'bg-sky-50     text-sky-700     border-sky-200     hover:bg-sky-100', dot: 'bg-sky-400' },
            { r: 2, label: '2-хонали', active: 'bg-indigo-500  text-white border-indigo-500  shadow-md shadow-indigo-200', idle: 'bg-indigo-50  text-indigo-700  border-indigo-200  hover:bg-indigo-100', dot: 'bg-indigo-400' },
            { r: 3, label: '3-хонали', active: 'bg-violet-500  text-white border-violet-500  shadow-md shadow-violet-200', idle: 'bg-violet-50  text-violet-700  border-violet-200  hover:bg-violet-100', dot: 'bg-violet-500' },
            { r: 4, label: '4-хонали+', active: 'bg-orange-500  text-white border-orange-500  shadow-md shadow-orange-200', idle: 'bg-orange-50  text-orange-700  border-orange-200  hover:bg-orange-100', dot: 'bg-orange-400' },
          ].map(({ r, label, active, idle, dot }) => {
            const isActive = filterRooms.has(r);
            const cnt = mergedApts.filter((a) => Math.min(a.rooms || 1, 4) === r && a.floor > 0).length;
            return (
              <button key={r} onClick={() => toggleRoom(r)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all duration-150 ${isActive ? active : idle}`}>
                <div className={`w-2 h-2 rounded-sm ${isActive ? 'bg-white' : dot}`} />
                {label}
                <span className={`ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${isActive ? 'bg-white/25' : 'bg-black/8'}`}>{cnt}</span>
              </button>
            );
          })}
          {(() => {
            const isActive = filterRooms.has('basement');
            const cnt = mergedApts.filter(a => a.floor === -1 || a.unitType === 'basement').length;
            return (
              <button onClick={() => toggleRoom('basement')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all duration-150 ${isActive ? 'bg-amber-600 text-white border-amber-600 shadow-md shadow-amber-200' : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'}`}>
                <Warehouse size={11} className={isActive ? 'text-white' : 'text-amber-500'} />
                Подвал
                <span className={`ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${isActive ? 'bg-white/25' : 'bg-black/8'}`}>{cnt}</span>
              </button>
            );
          })()}
          {(() => {
            const isActive = filterRooms.has('parking');
            const cnt = mergedApts.filter(a => a.floor <= -2 || a.unitType === 'parking').length;
            return (
              <button onClick={() => toggleRoom('parking')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all duration-150 ${isActive ? 'bg-teal-600 text-white border-teal-600 shadow-md shadow-teal-200' : 'bg-teal-50 text-teal-700 border-teal-200 hover:bg-teal-100'}`}>
                <Car size={11} className={isActive ? 'text-white' : 'text-teal-500'} />
                Тураргох
                <span className={`ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${isActive ? 'bg-white/25' : 'bg-black/8'}`}>{cnt}</span>
              </button>
            );
          })()}

          {(() => {
            const cnt = mergedApts.filter(a => a.hasBalcony && a.floor > 0).length;
            return (
              <button onClick={() => setFilterBalcony(!filterBalcony)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all duration-150 ${
                  filterBalcony
                    ? 'bg-cyan-500 text-white border-cyan-500 shadow-md shadow-cyan-200'
                    : 'bg-cyan-50 text-cyan-700 border-cyan-200 hover:bg-cyan-100'
                }`}>
                <Wind size={11} className={filterBalcony ? 'text-white' : 'text-cyan-500'} />
                Балкон
                <span className={`ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${filterBalcony ? 'bg-white/25' : 'bg-black/8'}`}>{cnt}</span>
              </button>
            );
          })()}

          {[
            { v: 'street',    label: 'Ташқари',    icon: <ArrowUpRight size={11} />,   active: 'bg-rose-500   text-white border-rose-500   shadow-md shadow-rose-200',   idle: 'bg-rose-50   text-rose-700   border-rose-200   hover:bg-rose-100' },
            { v: 'courtyard', label: 'Ичкари',     icon: <ArrowDownLeft size={11} />,  active: 'bg-purple-500 text-white border-purple-500 shadow-md shadow-purple-200', idle: 'bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100' },
            { v: 'both',      label: 'Икки томон', icon: <><ArrowUpRight size={9} /><ArrowDownLeft size={9} /></>, active: 'bg-slate-700  text-white border-slate-700  shadow-md shadow-slate-200',  idle: 'bg-slate-50  text-slate-600  border-slate-200  hover:bg-slate-100' },
          ].map(({ v, label, icon, active, idle }) => {
            const isActive = filterView.has(v);
            const cnt = mergedApts.filter(a => (a.view || 'street') === v && a.floor > 0).length;
            return (
              <button key={v} onClick={() => toggleView(v)}
                className={`flex items-center gap-1 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all duration-150 ${isActive ? active : idle}`}>
                {icon}
                {label}
                <span className={`ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${isActive ? 'bg-white/25' : 'bg-black/8'}`}>{cnt}</span>
              </button>
            );
          })}

          {isAdmin && selectedProject && selectedProject !== '__all__' && (
            <div className="flex flex-wrap items-center gap-2 ml-auto">
              {isCrmApartments && (
                <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2 py-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Рақам</span>
                  <input
                    type="number"
                    className="w-12 rounded-md border border-slate-200 px-1.5 py-1 text-xs"
                    placeholder="дан"
                    value={renumFrom}
                    onChange={(e) => setRenumFrom(e.target.value)}
                  />
                  <span className="text-[10px] text-slate-400">–</span>
                  <input
                    type="number"
                    className="w-12 rounded-md border border-slate-200 px-1.5 py-1 text-xs"
                    placeholder="гача"
                    value={renumTo}
                    onChange={(e) => setRenumTo(e.target.value)}
                  />
                  <input
                    type="number"
                    className="w-14 rounded-md border border-slate-200 px-1.5 py-1 text-xs"
                    placeholder="+20"
                    value={renumDelta}
                    onChange={(e) => setRenumDelta(e.target.value)}
                  />
                  <button
                    type="button"
                    disabled={renumbering}
                    onClick={handleRenumber}
                    className="flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-900 disabled:opacity-50"
                  >
                    {renumbering ? <Loader2 size={11} className="animate-spin" /> : <Hash size={11} />}
                    Силжитиш
                  </button>
                </div>
              )}
              <button onClick={() => setShowAddBasement(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-dashed border-amber-300 text-amber-600 text-xs font-semibold hover:bg-amber-50 hover:border-amber-400 transition-all duration-150">
                <Warehouse size={11} />
                <Plus size={10} />
                Подвал қўшиш
              </button>
              <button onClick={() => setShowAddParking(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-dashed border-teal-300 text-teal-600 text-xs font-semibold hover:bg-teal-50 hover:border-teal-400 transition-all duration-150">
                <Car size={11} />
                <Plus size={10} />
                Тураргох қўшиш
              </button>
            </div>
          )}
        </div>
      </div>

      {!activeProjectId ? (
        <div className="card p-14 text-center">
          <Hash size={40} className="mx-auto text-slate-300 mb-3" />
          <p className="text-slate-500 font-semibold text-base">Объект танланг</p>
          <p className="text-xs text-slate-400 mt-1">Юқоридаги рўйхатдан объектни танланг — квартиралар кўрсатилади</p>
        </div>
      ) : isLoading ? <PageSkeleton filters body="grid" rows={8} gridCols={4} /> : !mergedApts.length ? (
        <div className="card p-12 text-center">
          <Building2 size={40} className="mx-auto text-slate-300 mb-3" />
          <p className="text-slate-500 font-medium">Квартиралар топилмади</p>
          <p className="text-xs text-slate-400 mt-1">Янги объект яратганда квартиралар автоматик яратилади</p>
        </div>
      ) : (
        <div className="flex gap-4 items-start">

          <div className="card p-4 flex-1 overflow-x-auto min-w-0">
            <div className="space-y-0.5 min-w-max">

              {entranceNums.length > 1 && (
                <div className="flex items-center mb-2" style={{ paddingLeft: 40 }}>
                  {entranceNums.map((ent, idx) => {
                    const count = aptsPerEntrance[ent] || 1;
                    const widthPx = count * 56 + (count - 1) * 4;
                    return (
                      <div key={ent} className="shrink-0 flex items-center">
                        {idx > 0 && <div style={{ width: 16 }} />}
                        <div style={{ width: widthPx }} className="flex justify-center">
                          <span className="text-[10px] font-bold text-indigo-600 bg-indigo-50 border border-indigo-100 px-3 py-1 rounded-lg whitespace-nowrap">
                            {ent}-подъезд
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {normalFloors.map((floor) => {
                const floorApts = (byFloor[floor] || []).slice();
                return (
                  <div
                    key={floor}
                    style={{ minHeight: 50 }}
                    className="flex items-center rounded-lg px-1 py-0.5"
                  >
                    <span className="text-[11px] text-slate-400 w-8 text-right pr-1 shrink-0 font-medium select-none">{floor}-қ</span>
                    {entranceNums.map((ent, eIdx) => {
                      const entApts = floorApts
                        .filter(a => a.entrance === ent)
                        .sort((a, b) => {
                          if (a.position != null && b.position != null) return a.position - b.position;
                          if (a.position != null) return -1;
                          if (b.position != null) return 1;
                          return a.number.localeCompare(b.number, undefined, { numeric: true });
                        });
                      const colCount = aptsPerEntrance[ent] || 1;
                      const colWidth = colCount * 56 + (colCount - 1) * 4;
                      return (
                        <div
                          key={ent}
                          className="shrink-0 flex items-center gap-1"
                          style={{ width: colWidth, marginLeft: eIdx > 0 ? 16 : 0 }}
                        >
                          {entApts.map((apt) => {
                            const isSelected = selectedApt?._id === apt._id;
                            const rooms = apt.rooms || 1;
                            const dotCls = roomDotColor(rooms);
                            const matched = isMatch(apt);
                            return (
                              <button
                                key={apt._id}
                                type="button"
                                onClick={() => setSelectedApt(isSelected ? null : apt)}
                                onMouseEnter={(e) => { setHoveredApt(apt); if (tooltipRef.current) { tooltipRef.current.style.left = `${e.clientX}px`; tooltipRef.current.style.top = `${e.clientY - 10}px`; } }}
                                onMouseMove={(e) => { if (tooltipRef.current) { tooltipRef.current.style.left = `${e.clientX}px`; tooltipRef.current.style.top = `${e.clientY - 10}px`; } }}
                                onMouseLeave={() => setHoveredApt(null)}
                                className={[
                                  'relative w-14 h-12 rounded-lg border flex flex-col items-center justify-center shrink-0 transition-transform duration-75',
                                  STATUS_BG[apt.status] || 'bg-slate-100 border-slate-200',
                                  matched ? 'hover:shadow-md cursor-pointer' : '',
                                  !matched ? 'opacity-15 cursor-default' : '',
                                  isSelected && matched ? 'ring-2 ring-offset-1 ring-blue-500 shadow-lg z-10' : '',
                                ].join(' ')}
                              >
                                {apt.view === 'street' && <span className="absolute top-1 left-1.5 right-1.5 h-[3px] rounded-full bg-rose-400" />}
                                {apt.view === 'courtyard' && <span className="absolute top-1 left-1.5 right-1.5 h-[3px] rounded-full bg-purple-400" />}
                                {apt.view === 'both' && (
                                  <span className="absolute top-1 left-1.5 right-1.5 h-[3px] rounded-full overflow-hidden flex gap-px">
                                    <span className="flex-1 rounded-full bg-rose-400" />
                                    <span className="flex-1 rounded-full bg-purple-400" />
                                  </span>
                                )}
                                <span className="text-[11px] font-bold leading-none">{apt.number}</span>
                                <span className="text-[9px] font-semibold leading-none opacity-60 mt-0.5 flex items-center gap-0.5">
                                  {roomLabel(rooms)}
                                  {apt.view === 'street' && <ArrowUpRight size={7} className="text-rose-500 opacity-90 shrink-0" />}
                                  {apt.view === 'courtyard' && <ArrowDownLeft size={7} className="text-purple-500 opacity-90 shrink-0" />}
                                  {apt.view === 'both' && <span className="flex shrink-0"><ArrowUpRight size={6} className="text-rose-400" /><ArrowDownLeft size={6} className="text-purple-400" /></span>}
                                </span>
                                <span className={`absolute bottom-1 right-1 w-2 h-2 rounded-full ${dotCls}`} />
                                {apt.hasBalcony && (
                                  <span className={`absolute bottom-1 left-1 w-3 h-3 rounded-full flex items-center justify-center ${
                                    apt.balconyView === 'outside' ? 'bg-sky-500'
                                    : apt.balconyView === 'inside' ? 'bg-emerald-500'
                                    : 'bg-cyan-500'
                                  }`}>
                                    {apt.balconyView === 'outside' ? <ArrowUpRight size={6} className="text-white" />
                                    : apt.balconyView === 'inside' ? <ArrowDownLeft size={6} className="text-white" />
                                    : <Wind size={7} className="text-white" />}
                                  </span>
                                )}
                                {apt.linkedUnitId && (
                                  <span className="absolute top-0.5 right-0.5 w-3 h-3 rounded-full bg-teal-500 flex items-center justify-center">
                                    <Car size={7} className="text-white" />
                                  </span>
                                )}
                                {apt.linkedBasementId && (
                                  <span className="absolute top-0.5 left-0.5 w-3 h-3 rounded-full bg-amber-500 flex items-center justify-center">
                                    <Warehouse size={7} className="text-white" />
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                );
              })}

              {basementFloors.length > 0 && (
                <>
                  <div className="flex items-center gap-2 py-2 mt-3">
                    <span className="w-9 shrink-0" />
                    <div className="flex-1 border-t-2 border-dashed border-slate-300" />
                    <span className="text-[11px] font-bold text-slate-500 bg-slate-100 border border-slate-200 px-3 py-1.5 rounded-lg whitespace-nowrap shrink-0">
                      Подвал қисми
                    </span>
                    <div className="flex-1 border-t-2 border-dashed border-slate-300" />
                  </div>
                  {basementFloors.map((floor) => {
                    const bsmApts = (byFloor[floor] || []).slice().sort((a, b) => {
                      if (a.entrance !== b.entrance) return (a.entrance || 1) - (b.entrance || 1);
                      return a.number.localeCompare(b.number, undefined, { numeric: true });
                    });
                    const bsmBySec = {};
                    bsmApts.forEach((a) => { const s = a.entrance || 1; if (!bsmBySec[s]) bsmBySec[s] = []; bsmBySec[s].push(a); });
                    const bsmSections = Object.keys(bsmBySec).map(Number).sort((a, b) => a - b);
                    return bsmSections.map((sec) => {
                      const secApts = bsmBySec[sec];
                      const rowKey = `bsm-${floor}-${sec}`;
                      return (
                        <div
                          key={rowKey}
                          style={{ minHeight: 50 }}
                          className="flex items-center gap-1 rounded-lg px-1 py-0.5"
                        >
                          <span className="text-[11px] font-bold text-amber-600 w-8 text-right pr-1 shrink-0 select-none">
                            {`${sec}-қ`}
                          </span>
                          {secApts.map((apt) => {
                            const isSelected = selectedApt?._id === apt._id;
                            const rooms = apt.rooms || 1;
                            const dotCls = roomDotColor(rooms);
                            const matched = isMatch(apt);
                            return (
                              <button
                                key={apt._id}
                                type="button"
                                onClick={() => setSelectedApt(isSelected ? null : apt)}
                                onMouseEnter={(e) => { setHoveredApt(apt); if (tooltipRef.current) { tooltipRef.current.style.left = `${e.clientX}px`; tooltipRef.current.style.top = `${e.clientY - 10}px`; } }}
                                onMouseMove={(e) => { if (tooltipRef.current) { tooltipRef.current.style.left = `${e.clientX}px`; tooltipRef.current.style.top = `${e.clientY - 10}px`; } }}
                                onMouseLeave={() => setHoveredApt(null)}
                                className={[
                                  'relative w-14 h-12 rounded-lg border flex flex-col items-center justify-center shrink-0',
                                  STATUS_BG[apt.status] || 'bg-amber-50 border-amber-200',
                                  matched ? 'hover:shadow-md cursor-pointer' : '',
                                  !matched ? 'opacity-15 cursor-default' : '',
                                  isSelected && matched ? 'ring-2 ring-offset-1 ring-amber-500 shadow-lg z-10' : '',
                                ].join(' ')}
                              >
                                <span className="text-[11px] font-bold leading-none">{apt.number}</span>
                                <span className="text-[9px] font-semibold leading-none opacity-60 mt-0.5">{roomLabel(rooms)}</span>
                                <span className={`absolute bottom-1 right-1 w-2 h-2 rounded-full ${dotCls}`} />
                                {apt.linkedBasementId && (
                                  <span className="absolute top-0.5 right-0.5 w-3 h-3 rounded-full bg-blue-500 flex items-center justify-center">
                                    <Home size={7} className="text-white" />
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      );
                    });
                  })}
                </>
              )}

              {parkingFloors.length > 0 && (
                <>
                  <div className="flex items-center gap-2 py-2 mt-3">
                    <span className="w-9 shrink-0" />
                    <div className="flex-1 border-t-2 border-dashed border-teal-200" />
                    <span className="text-[11px] font-bold text-teal-600 bg-teal-50 border border-teal-200 px-3 py-1.5 rounded-lg whitespace-nowrap shrink-0">
                      Паркинг қисми
                    </span>
                    <div className="flex-1 border-t-2 border-dashed border-teal-200" />
                  </div>
                  {parkingFloors.map((floor) => {
                    const parkApts = (byFloor[floor] || []).slice().sort((a, b) => {
                      if (a.entrance !== b.entrance) return (a.entrance || 1) - (b.entrance || 1);
                      return a.number.localeCompare(b.number, undefined, { numeric: true });
                    });
                    const prkBySec = {};
                    parkApts.forEach((a) => { const s = a.entrance || 1; if (!prkBySec[s]) prkBySec[s] = []; prkBySec[s].push(a); });
                    const prkSections = Object.keys(prkBySec).map(Number).sort((a, b) => a - b);
                    return prkSections.map((sec) => {
                      const secApts = prkBySec[sec];
                      const rowKey = `prk-${floor}-${sec}`;
                      return (
                        <div
                          key={rowKey}
                          style={{ minHeight: 50 }}
                          className="flex items-center gap-1 rounded-lg px-1 py-0.5"
                        >
                          <span className="text-[11px] font-bold text-teal-600 w-8 text-right pr-1 shrink-0 select-none">
                            {`${sec}-қ`}
                          </span>
                          {secApts.map((apt) => {
                            const isSelected = selectedApt?._id === apt._id;
                            const matched = isMatch(apt);
                            return (
                              <button
                                key={apt._id}
                                type="button"
                                onClick={() => setSelectedApt(isSelected ? null : apt)}
                                onMouseEnter={(e) => { setHoveredApt(apt); if (tooltipRef.current) { tooltipRef.current.style.left = `${e.clientX}px`; tooltipRef.current.style.top = `${e.clientY - 10}px`; } }}
                                onMouseMove={(e) => { if (tooltipRef.current) { tooltipRef.current.style.left = `${e.clientX}px`; tooltipRef.current.style.top = `${e.clientY - 10}px`; } }}
                                onMouseLeave={() => setHoveredApt(null)}
                                className={[
                                  'relative w-14 h-12 rounded-lg border flex flex-col items-center justify-center shrink-0',
                                  STATUS_BG[apt.status] || 'bg-teal-50 border-teal-200',
                                  matched ? 'hover:shadow-md cursor-pointer' : '',
                                  !matched ? 'opacity-15 cursor-default' : '',
                                  isSelected && matched ? 'ring-2 ring-offset-1 ring-teal-500 shadow-lg z-10' : '',
                                ].join(' ')}
                              >
                                <span className="text-[11px] font-bold leading-none">{apt.number}</span>
                                <span className="text-[9px] font-semibold leading-none opacity-60 mt-0.5">Парк</span>
                                {apt.linkedUnitId && (
                                  <span className="absolute top-0.5 right-0.5 w-3 h-3 rounded-full bg-blue-500 flex items-center justify-center">
                                    <Home size={7} className="text-white" />
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      );
                    });
                  })}
                </>
              )}

            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500 items-center">
              <span className="font-semibold text-slate-700">Жами: {mergedApts.length} та</span>
              {hasFilter && (
                <>
                  <span className="text-slate-300">•</span>
                  <span className="font-semibold text-blue-600">
                    Фильтр: {mergedApts.filter(isMatch).length} та кўрсатилмоқда
                  </span>
                  <button onClick={clearFilters} className="text-slate-400 hover:text-red-500 underline transition-colors">
                    тозалаш
                  </button>
                </>
              )}
              <span className="ml-auto">Квартирани босиб танланг</span>
            </div>
          </div>

          {displayApt && (
            <ApartmentPanel
              apt={displayApt}
              sale={displaySale}
              project={currentProject}
              tenant={tenant}
              isAdmin={isAdmin}
              canProcessDeal={canProcessDeal}
              onEdit={() => setEditApt(displayApt)}
              onClose={() => setSelectedApt(null)}
              onCreateDeal={() => setDealApt(displayApt)}
              onViewContract={() => setContractSale(displaySale)}
              onShowHistory={() => setHistoryAptId(displayApt._id)}
              linkedUnit={linkedUnit}
              availableUnitsForLink={availableUnitsForLink}
              onLink={handleLinkUnit}
              onUnlink={handleUnlinkUnit}
              linkedBasement={linkedBasement}
              availableBasementsForLink={availableBasementsForLink}
              onLinkBasement={handleLinkBasement}
              onUnlinkBasement={handleUnlinkBasement}
            />
          )}
        </div>
      )}

      <AptTooltip ref={tooltipRef} apt={hoveredApt} />

      {editApt && isAdmin && (
        <ApartmentEditModal
          apt={editApt}
          onClose={() => setEditApt(null)}
          onSaved={handleAptSaved}
        />
      )}

      {dealApt && canProcessDeal && (
        <DealModal
          apt={dealApt}
          clients={clients || []}
          user={user}
          onClose={() => setDealApt(null)}
          onSaved={handleDealSaved}
        />
      )}

      {contractSale && (
        <ContractViewerModal sale={contractSale} onClose={() => setContractSale(null)} />
      )}

      {showAddParking && isAdmin && selectedProject && selectedProject !== '__all__' && (
        <AddParkingModal
          projectId={selectedProject}
          onClose={() => setShowAddParking(false)}
          onSaved={() => setShowAddParking(false)}
        />
      )}

      {showAddBasement && isAdmin && selectedProject && selectedProject !== '__all__' && (
        <AddBasementModal
          projectId={selectedProject}
          onClose={() => setShowAddBasement(false)}
          onSaved={() => setShowAddBasement(false)}
        />
      )}

      {historyAptId && (
        <ApartmentHistoryModal
          aptId={historyAptId}
          aptNumber={displayApt?.number || ''}
          onClose={() => setHistoryAptId(null)}
        />
      )}
    </PageWrapper>
    </ApartmentsApiContext.Provider>
  );
}


