import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import {
  AlertTriangle, ArrowLeftRight, ClipboardList, Pencil, Plus,
  Trash2, Warehouse as WarehouseIcon,
} from 'lucide-react';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { Combobox } from '../../components/common/Combobox';
import { PageSkeleton, TableCardSkeleton } from '../../components/common/Skeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { formatCurrency, formatDateTime, formatNumber } from '../../utils/format';
import { omitEmptyObjectIds } from '../../utils/objectIds';
import { useNotify } from '../../hooks/useNotify';
import { useAuthStore } from '../../store/authStore';
import { SumInput } from '../../components/common/SumInput';
import { canSetSupplierPricing, canSetUnitCost, canViewProductPrices } from '../../utils/priceVisibility';

const OPERATION_LABELS = {
  receipt: 'Кирим',
  issue: 'Чиқим',
  transfer: 'Кўчириш',
  writeoff: 'Ҳисобдан чиқариш',
  adjust: 'Тўғрилаш',
  supplier_return: 'Таъминотчига қайтариш',
};

const WRITE_OFF_REASONS = [
  { value: 'damaged', label: 'Бракланган / шикастланган' },
  { value: 'low_quality', label: 'Сифатсиз материал' },
  { value: 'utilization', label: 'Утилизацияга юбориш' },
  { value: 'expired', label: 'Муддати ўтган / яроқсиз' },
  { value: 'loss', label: 'Йўқотиш / камомад' },
];

function StatCard({ label, value, tone = 'slate' }) {
  const toneMap = {
    slate: 'bg-slate-50 text-slate-700',
    blue: 'bg-blue-50 text-blue-700',
    amber: 'bg-amber-50 text-amber-700',
    emerald: 'bg-emerald-50 text-emerald-700',
  };

  return (
    <div className={`rounded-xl p-3 ${toneMap[tone] || toneMap.slate}`}>
      <p className="text-[11px] uppercase tracking-wide opacity-70">{label}</p>
      <div className="mt-1 text-sm font-bold">{value}</div>
    </div>
  );
}

/** Dual-currency stock books — never mix UZS and USD. */
function stockBooks(item = {}) {
  const costUZS = Number(item.currentCostUZS) || 0;
  const costUSD = Number(item.currentCostUSD) || 0;
  const valueUZS = Number(item.stockValueUZS) || 0;
  const valueUSD = Number(item.stockValueUSD) || 0;
  const qtyUZS = Number(item.qtyUZS) || 0;
  const qtyUSD = Number(item.qtyUSD) || 0;
  return { costUZS, costUSD, valueUZS, valueUSD, qtyUZS, qtyUSD };
}

function DualMoney({ uzs, usd, className = '' }) {
  return (
    <div className={`space-y-0.5 ${className}`}>
      <div>
        <span className="text-[10px] font-semibold text-slate-400 mr-1">UZS</span>
        <span className="font-medium text-slate-900">{formatCurrency(uzs || 0)}</span>
      </div>
      <div>
        <span className="text-[10px] font-semibold text-slate-400 mr-1">USD</span>
        <span className="font-medium text-slate-900">{formatCurrency(usd || 0, 'USD')}</span>
      </div>
    </div>
  );
}

export default function Warehouse() {
  const qc = useQueryClient();
  const notify = useNotify();
  const { hasRole } = useAuthStore();
  const canEdit = hasRole('admin', 'super_admin', 'storekeeper', 'foreman');
  const canCreateWarehouse = hasRole('admin', 'super_admin', 'storekeeper', 'foreman');
  const canSeePrice = canViewProductPrices(hasRole);
  const canSetPrice = canSetUnitCost(hasRole);
  const canSetReceiptPrice = canSetSupplierPricing(hasRole);
  const [receiptPriceHighlight, setReceiptPriceHighlight] = useState(false);
  const [returnResult, setReturnResult] = useState(null);

  const [selectedWarehouse, setSelectedWarehouse] = useState(null);
  const [showWarehouseModal, setShowWarehouseModal] = useState(false);
  const [editingWarehouse, setEditingWarehouse] = useState(null);
  const [showOperationModal, setShowOperationModal] = useState(false);
  const [operationType, setOperationType] = useState('receipt');
  const [showStockEditModal, setShowStockEditModal] = useState(false);
  const [editingStock, setEditingStock] = useState(null);
  /** stock | kirim | chiqim — main right-panel history sections */
  const [panelTab, setPanelTab] = useState('stock');
  const [movementDateFrom, setMovementDateFrom] = useState('');
  const [movementDateTo, setMovementDateTo] = useState('');

  const { data: warehouses, isLoading: warehousesLoading } = useQuery({
    queryKey: ['warehouses'],
    queryFn: () => api.get('/warehouses?limit=100'),
    select: (r) => r.data,
  });

  const { data: referenceData } = useQuery({
    queryKey: ['warehouse-reference-data'],
    queryFn: () => api.get('/warehouses/reference-data'),
    select: (r) => r.data,
  });

  useEffect(() => {
    if (!selectedWarehouse && warehouses?.length) {
      setSelectedWarehouse(warehouses[0]._id);
    }
  }, [selectedWarehouse, warehouses]);

  const selectedWarehouseData = useMemo(
    () => warehouses?.find((item) => item._id === selectedWarehouse) || null,
    [selectedWarehouse, warehouses]
  );

  const { data: stock, isLoading: stockLoading } = useQuery({
    queryKey: ['warehouse-stock', selectedWarehouse],
    queryFn: () => api.get(`/warehouses/${selectedWarehouse}/stock`),
    select: (r) => r.data,
    enabled: !!selectedWarehouse,
  });

  const historyEnabled = !!selectedWarehouse && (panelTab === 'kirim' || panelTab === 'chiqim');
  const { data: movements, isLoading: movementsLoading } = useQuery({
    queryKey: ['warehouse-movements', selectedWarehouse, panelTab, movementDateFrom, movementDateTo],
    queryFn: () => {
      const params = new URLSearchParams({ limit: '100' });
      if (panelTab === 'kirim') params.set('type', 'receipt');
      if (panelTab === 'chiqim') params.set('types', 'issue,writeoff,transfer');
      if (movementDateFrom) params.set('dateFrom', movementDateFrom);
      if (movementDateTo) params.set('dateTo', movementDateTo);
      return api.get(`/warehouses/${selectedWarehouse}/movements?${params.toString()}`);
    },
    select: (r) => r?.data || [],
    enabled: historyEnabled,
  });

  useEffect(() => {
    setPanelTab('stock');
    setMovementDateFrom('');
    setMovementDateTo('');
  }, [selectedWarehouse]);

  const warehouseForm = useForm({
    defaultValues: { name: '', address: '', type: 'main', description: '' },
  });
  const operationForm = useForm({
    defaultValues: {
      materialId: '',
      quantity: '',
      unitCost: '',
      currency: 'UZS',
      projectId: '',
      stageId: '',
      batchNumber: '',
      invoiceNumber: '',
      supplierName: '',
      supplierId: '',
      cashRegisterId: '',
      notes: '',
      brand: '',
      manufacturer: '',
      location: '',
      minStock: '',
      toWarehouseId: '',
      reasonCode: '',
    },
  });
  const stockEditForm = useForm({
    defaultValues: { brand: '', manufacturer: '', location: '', minStock: '' },
  });
  const warehouseErrors = warehouseForm.formState.errors;
  const operationErrors = operationForm.formState.errors;
  const stockEditErrors = stockEditForm.formState.errors;

  useEffect(() => {
    if (!editingWarehouse) {
      warehouseForm.reset({ name: '', address: '', type: 'main', description: '' });
      return;
    }

    warehouseForm.reset({
      name: editingWarehouse.name || '',
      address: editingWarehouse.address || '',
      type: editingWarehouse.type || 'main',
      description: editingWarehouse.description || '',
    });
  }, [editingWarehouse, warehouseForm]);

  useEffect(() => {
    if (!editingStock) {
      stockEditForm.reset({ brand: '', manufacturer: '', location: '', minStock: '' });
      return;
    }

    stockEditForm.reset({
      brand: editingStock.brand || '',
      manufacturer: editingStock.manufacturer || '',
      location: editingStock.location || '',
      minStock: editingStock.minStock ?? '',
    });
  }, [editingStock, stockEditForm]);

  const materials = referenceData?.materials || [];
  const projects = referenceData?.projects || [];
  const stages = referenceData?.stages || [];
  const warehouseOptions = (referenceData?.warehouses || []).filter((item) => item._id !== selectedWarehouse);
  const selectedMaterialId = operationForm.watch('materialId');
  const selectedProjectId = operationForm.watch('projectId');
  const selectedSupplierId = operationForm.watch('supplierId');
  const selectedCurrency = operationForm.watch('currency') || 'UZS';
  const cashRegisters = useMemo(
    () => (referenceData?.cashRegisters || []).filter((r) => {
      const curs = Array.isArray(r.currencies) && r.currencies.length ? r.currencies : ['UZS'];
      return curs.includes(selectedCurrency);
    }),
    [referenceData?.cashRegisters, selectedCurrency],
  );
  const selectedMaterial = materials.find((item) => item._id === selectedMaterialId);
  const stageOptions = useMemo(() => {
    const filteredStages = selectedProjectId
      ? stages.filter((item) => {
          const projectId = typeof item.projectId === 'string' ? item.projectId : item.projectId?._id;
          return projectId === selectedProjectId;
        })
      : stages;

    const seen = new Set();
    return filteredStages.filter((item) => {
      const key = (item.name || '').trim().toLocaleLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [selectedProjectId, stages]);

  const { data: supplierMaterials = [], isFetching: supplierMaterialsLoading } = useQuery({
    queryKey: ['supplier-materials', selectedSupplierId],
    queryFn: () => api.get(`/suppliers/${selectedSupplierId}/materials`),
    select: (r) => r?.data || [],
    enabled: (operationType === 'receipt' || operationType === 'supplier_return') && !!selectedSupplierId,
  });

  // Outbound depleting ops pick from live WarehouseStock (currentStock), never catalog minStock.
  const depletingOps = operationType === 'issue'
    || operationType === 'transfer'
    || operationType === 'writeoff';
  const receiptMaterials = useMemo(() => {
    if (operationType === 'supplier_return') return supplierMaterials;
    if (operationType === 'receipt') {
      const catalogById = new Map((materials || []).map((m) => [String(m._id), m]));
      const fromSupplier = (supplierMaterials || []).map((row) => {
        const catalog = catalogById.get(String(row.materialId)) || {};
        return {
          ...catalog,
          ...row,
          _id: row.materialId,
          materialId: row.materialId,
          linkedToSupplier: true,
        };
      });
      const linkedIds = new Set(fromSupplier.map((row) => String(row.materialId)));
      const unlinked = (materials || [])
        .filter((m) => !linkedIds.has(String(m._id)))
        .map((m) => ({
          ...m,
          materialId: m._id,
          linkedToSupplier: false,
        }));
      return [...fromSupplier, ...unlinked];
    }
    if (depletingOps) {
      return (stock || []).map((row) => ({
        _id: row.materialId || row._id,
        materialId: row.materialId,
        name: row.name,
        sku: row.sku,
        unit: row.unit,
        currentStock: row.currentStock,
        minStock: row.minStock,
        qtyUZS: row.qtyUZS,
        qtyUSD: row.qtyUSD,
        stockValueUZS: row.stockValueUZS,
        stockValueUSD: row.stockValueUSD,
      }));
    }
    return materials.map((m) => {
      const wh = (stock || []).find((s) => String(s.materialId) === String(m._id));
      return {
        ...m,
        currentStock: wh?.currentStock ?? 0,
        unit: wh?.unit || m.unit,
      };
    });
  }, [operationType, supplierMaterials, materials, depletingOps, stock]);

  const selectedReceiptMaterial = useMemo(() => {
    if (operationType === 'supplier_return') {
      return supplierMaterials.find((m) => String(m.materialId) === String(selectedMaterialId)) || null;
    }
    if (operationType === 'receipt') {
      return receiptMaterials.find((m) => String(m._id || m.materialId) === String(selectedMaterialId)) || null;
    }
    return receiptMaterials.find((m) => String(m._id || m.materialId) === String(selectedMaterialId)) || selectedMaterial || null;
  }, [operationType, selectedMaterial, supplierMaterials, receiptMaterials, selectedMaterialId]);

  // Prefill only when supplier / material / currency actually change.
  // selectedReceiptMaterial was a new object every render and wiped digits after the dot.
  useEffect(() => {
    if (operationType !== 'receipt' || !selectedMaterialId) return;
    const row = receiptMaterials.find((m) => String(m._id || m.materialId) === String(selectedMaterialId));
    if (!row) return;
    operationForm.setValue('manufacturer', row.manufacturer || '');
    operationForm.setValue('brand', row.brand || '');

    const cur = selectedCurrency === 'USD' ? 'USD' : 'UZS';
    const catalogPrice = (row.currency === cur)
      ? (Number(row.unitPrice) || 0)
      : 0;
    const fallbackPrice = cur === 'USD'
      ? Number(row.lastPurchasePriceUSD || row.currentCostUSD || 0)
      : Number(row.lastPurchasePrice || row.currentCost || 0);
    const prefill = catalogPrice > 0 ? catalogPrice : fallbackPrice;
    const minStockPrefill = row.minStock ?? '';
    operationForm.setValue('unitCost', prefill > 0 ? prefill : '');
    if (canSetReceiptPrice) {
      operationForm.setValue('minStock', minStockPrefill === '' || minStockPrefill == null ? '' : minStockPrefill);
    }

    if (!(prefill > 0)) {
      setReceiptPriceHighlight(true);
      if (canSetReceiptPrice) {
        requestAnimationFrame(() => {
          document.getElementById('receipt-unit-cost')?.focus();
        });
      }
    } else {
      setReceiptPriceHighlight(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- do not retrigger on receiptMaterials identity
  }, [operationForm, operationType, selectedMaterialId, selectedSupplierId, selectedCurrency, canSetReceiptPrice]);

  useEffect(() => {
    if (operationType !== 'supplier_return') return;
    const current = operationForm.getValues('materialId');
    if (!current) return;
    const ok = supplierMaterials.some((m) => String(m.materialId) === String(current));
    if (!ok) {
      operationForm.setValue('materialId', '');
      operationForm.setValue('manufacturer', '');
      operationForm.setValue('brand', '');
      operationForm.setValue('unitCost', '');
      operationForm.setValue('minStock', '');
      setReceiptPriceHighlight(false);
    }
  }, [operationForm, operationType, supplierMaterials]);

  useEffect(() => {
    if (operationType !== 'supplier_return' || !showOperationModal) return;
    const current = operationForm.getValues('cashRegisterId');
    const stillValid = cashRegisters.some((r) => String(r._id) === String(current));
    if (!stillValid) {
      operationForm.setValue('cashRegisterId', cashRegisters[0]?._id || '');
    }
  }, [operationType, showOperationModal, cashRegisters, operationForm, selectedCurrency]);

  useEffect(() => {
    const currentStageId = operationForm.getValues('stageId');
    if (!currentStageId) return;

    const hasSelectedStage = stageOptions.some((item) => item._id === currentStageId);
    if (!hasSelectedStage) {
      operationForm.setValue('stageId', '');
    }
  }, [operationForm, stageOptions]);

  const invalidateWarehouseData = () => {
    qc.invalidateQueries({ queryKey: ['warehouses'] });
    qc.invalidateQueries({ queryKey: ['warehouse-stock', selectedWarehouse] });
    qc.invalidateQueries({ queryKey: ['warehouse-movements', selectedWarehouse] });
    qc.invalidateQueries({ queryKey: ['notifications'] });
    qc.invalidateQueries({ queryKey: ['notif-count'] });
    qc.invalidateQueries({ queryKey: ['notif-dropdown'] });
    qc.invalidateQueries({ queryKey: ['materials'] });
    qc.invalidateQueries({ queryKey: ['suppliers'] });
    qc.invalidateQueries({ queryKey: ['supplier-materials'] });
    qc.invalidateQueries({ queryKey: ['warehouse-reference-data'] });
  };

  const warehouseMut = useMutation({
    mutationFn: (payload) => {
      if (editingWarehouse?._id) return api.put(`/warehouses/${editingWarehouse._id}`, payload);
      return api.post('/warehouses', payload);
    },
    onSuccess: () => {
      invalidateWarehouseData();
      notify.success(editingWarehouse ? 'Омбор янгиланди' : 'Омбор яратилди');
      setShowWarehouseModal(false);
      setEditingWarehouse(null);
      warehouseForm.reset();
    },
    onError: (e) => notify.error(e.message || 'Омборни сақлашда хато'),
  });

  const operationMut = useMutation({
    mutationFn: (payload) => {
      const path = operationType === 'supplier_return'
        ? 'supplier-return'
        : operationType;
      return api.post(`/warehouses/${selectedWarehouse}/${path}`, payload);
    },
    onSuccess: (res) => {
      invalidateWarehouseData();
      const payload = res?.data;
      if (operationType === 'supplier_return') {
        setShowOperationModal(false);
        setReturnResult({
          message: res?.message || 'Таъминотчига қайтарилди',
          materialName: payload?.materialSnapshot?.name || '',
          quantity: payload?.quantity,
          unit: payload?.materialSnapshot?.unit || '',
          returnedValue: payload?.returnedValue,
          returnedCurrency: payload?.returnedCurrency || 'UZS',
          cashRegistered: Boolean(payload?.cashRegistered),
          cashRegisterName: payload?.cashRegister?.name || '',
          cashWarning: payload?.cashWarning || null,
          supplierName: payload?.supplierName || '',
        });
        notify.success(res?.message || 'Қайтариш сақланди');
      } else {
        notify.success(res?.message || `${OPERATION_LABELS[operationType]} сақланди`);
        setShowOperationModal(false);
      }
      operationForm.reset({
        materialId: '',
        quantity: '',
        unitCost: '',
        currency: 'UZS',
        projectId: '',
        stageId: '',
        batchNumber: '',
        invoiceNumber: '',
        supplierName: '',
        supplierId: '',
        cashRegisterId: '',
        notes: '',
        brand: '',
        manufacturer: '',
        location: '',
        minStock: '',
        toWarehouseId: '',
        reasonCode: '',
      });
    },
    onError: (e) => notify.error(e.message || 'Омбор операциясида хато'),
  });

  const stockEditMut = useMutation({
    mutationFn: (payload) => api.put(`/warehouses/${selectedWarehouse}/stock/${editingStock._id}`, payload),
    onSuccess: () => {
      invalidateWarehouseData();
      notify.success('Омбор позицияси янгиланди');
      setShowStockEditModal(false);
      setEditingStock(null);
    },
    onError: (e) => notify.error(e.message || 'Позицияни янгилашда хато'),
  });

  const openCreateWarehouse = () => {
    setEditingWarehouse(null);
    setShowWarehouseModal(true);
  };

  const openEditWarehouse = () => {
    if (!selectedWarehouseData) return;
    setEditingWarehouse(selectedWarehouseData);
    setShowWarehouseModal(true);
  };

  const openOperation = (type) => {
    setOperationType(type);
    setReceiptPriceHighlight(false);
    const defaultCashId = (referenceData?.cashRegisters || [])[0]?._id || '';
    operationForm.reset({
      materialId: '',
      quantity: '',
      unitCost: '',
      currency: 'UZS',
      projectId: '',
      stageId: '',
      batchNumber: '',
      invoiceNumber: '',
      supplierName: '',
      supplierId: '',
      cashRegisterId: type === 'supplier_return' ? defaultCashId : '',
      notes: '',
      brand: '',
      manufacturer: '',
      location: '',
      minStock: '',
      toWarehouseId: '',
      reasonCode: '',
    });
    setShowOperationModal(true);
  };

  const stockSummary = useMemo(() => {
    const rows = stock || [];
    const totalValueUZS = rows.reduce((sum, item) => sum + (Number(item.stockValueUZS) || 0), 0);
    const totalValueUSD = rows.reduce((sum, item) => sum + (Number(item.stockValueUSD) || 0), 0);
    const totalQty = rows.reduce((sum, item) => sum + (item.currentStock || 0), 0);
    const lowCount = rows.filter((item) => item.isLow).length;
    return {
      totalValueUZS,
      totalValueUSD,
      totalQty,
      lowCount,
      totalItems: rows.length,
    };
  }, [stock]);

  const submitOperation = operationForm.handleSubmit((values) => {
    // Optional ObjectId dropdowns use "" for "Танланмаган" — omit so Mongoose
    // never receives projectId: "" (Cast to ObjectId failed).
    const payload = omitEmptyObjectIds({
      ...values,
      quantity: Number(values.quantity),
    }, ['projectId', 'stageId', 'toWarehouseId', 'supplierId']);

    if (operationType === 'receipt') {
      delete payload.stageId;
      payload.currency = values.currency === 'USD' ? 'USD' : 'UZS';
      if (!payload.supplierId) {
        notify.error('Етказиб берувчини танланг');
        return;
      }
      if (canSetReceiptPrice) {
        const cost = values.unitCost === '' || values.unitCost == null
          ? NaN
          : Number(values.unitCost);
        if (!Number.isFinite(cost) || cost <= 0) {
          notify.error('Нархни киритинг (0 дан катта бўлиши керак)');
          setReceiptPriceHighlight(true);
          document.getElementById('receipt-unit-cost')?.focus();
          return;
        }
        payload.unitCost = cost;
        payload.minStock = values.minStock === '' || values.minStock == null
          ? undefined
          : Number(values.minStock);
      } else {
        delete payload.unitCost;
        delete payload.minStock;
      }
    } else if (operationType === 'supplier_return') {
      delete payload.stageId;
      delete payload.projectId;
      delete payload.toWarehouseId;
      delete payload.unitCost;
      delete payload.minStock;
      if (values.currency === 'USD' || values.currency === 'UZS') {
        payload.currency = values.currency;
      } else {
        delete payload.currency;
      }
      if (!payload.supplierId) {
        notify.error('Етказиб берувчини танланг');
        return;
      }
      if (!payload.materialId) {
        notify.error('Материални танланг');
        return;
      }
      if (!payload.cashRegisterId) {
        notify.error('Кассани танланг — пул кассага кирим бўлади');
        return;
      }
    } else if (canSetPrice) {
      payload.unitCost = values.unitCost === '' ? undefined : Number(values.unitCost);
      payload.minStock = values.minStock === '' ? undefined : Number(values.minStock);
    } else {
      delete payload.unitCost;
      delete payload.minStock;
    }

    if (operationType === 'adjust') {
      delete payload.toWarehouseId;
    }

    operationMut.mutate(payload);
  });

  const submitWarehouse = warehouseForm.handleSubmit((values) => warehouseMut.mutate(values));
  const submitStockEdit = stockEditForm.handleSubmit((values) => stockEditMut.mutate({
    ...values,
    minStock: Number.isNaN(values.minStock) ? 0 : Number(values.minStock),
  }));

  return (
    <PageWrapper
      title="Омборлар"
      subtitle="Кирим, чиқим, кўчириш ва қолдиқлар назорати"
      actions={canCreateWarehouse ? (
        <div className="flex gap-2">
          <Button variant="secondary" icon={<ClipboardList size={15} />} onClick={() => openOperation('receipt')} disabled={!selectedWarehouse}>
            Кирим
          </Button>
          <Button variant="secondary" onClick={() => openOperation('supplier_return')} disabled={!selectedWarehouse}>
            Таъминотчига қайтариш
          </Button>
          <Button icon={<Plus size={15} />} onClick={openCreateWarehouse}>Янги омбор</Button>
        </div>
      ) : null}
    >
      {warehousesLoading ? <PageSkeleton filters={false} body="split" /> : (
        <div className="grid grid-cols-1 xl:grid-cols-[320px_minmax(0,1fr)] gap-5">
          <div className="space-y-3">
            {!warehouses?.length ? (
              <EmptyState
                icon={WarehouseIcon}
                title="Омборлар яратилмаган"
                description="Материаллар ҳисоби учун биринчи омборни қўшинг"
              />
            ) : warehouses.map((item) => (
              <div
                key={item._id}
                onClick={() => setSelectedWarehouse(item._id)}
                className={`card p-4 cursor-pointer transition-all ${selectedWarehouse === item._id ? 'border-blue-400 ring-2 ring-blue-100' : 'hover:border-slate-300'}`}
              >
                <div className="flex items-start gap-3">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${selectedWarehouse === item._id ? 'bg-blue-600' : 'bg-blue-50'}`}>
                    <WarehouseIcon size={18} className={selectedWarehouse === item._id ? 'text-white' : 'text-blue-600'} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold text-slate-900 text-sm leading-tight">{item.name}</p>
                      {item.stats?.lowStockCount > 0 && (
                        <span className="badge badge-yellow shrink-0">{item.stats.lowStockCount} кам</span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5 truncate">{item.address || 'Манзил кўрсатилмаган'}</p>
                    <div className="flex items-center gap-4 mt-2.5">
                      <div>
                        <p className="text-[10px] uppercase tracking-wide text-slate-400">Позициялар</p>
                        <p className="text-sm font-bold text-slate-800 mt-0.5">{formatNumber(item.stats?.totalItems || 0)}</p>
                      </div>
                      <div className="w-px h-8 bg-slate-100 shrink-0" />
                      {canSeePrice ? (
                        <div className="min-w-0">
                          <p className="text-[10px] uppercase tracking-wide text-slate-400">Қиймат</p>
                          <DualMoney
                            className="mt-0.5"
                            uzs={item.stats?.totalValueUZS}
                            usd={item.stats?.totalValueUSD}
                          />
                        </div>
                      ) : (
                        <div className="min-w-0">
                          <p className="text-[10px] uppercase tracking-wide text-slate-400">Миқдор</p>
                          <p className="text-sm font-bold text-slate-800 mt-0.5 truncate">{formatNumber(item.stats?.totalQuantity || 0)}</p>
                        </div>
                      )}
                    </div>
                    {item.manager && (
                      <p className="text-xs text-slate-400 mt-2">Масъул: {item.manager.firstName} {item.manager.lastName}</p>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-5">
            {!selectedWarehouseData ? (
              <div className="card p-10 text-center text-slate-400">
                <WarehouseIcon size={34} className="mx-auto mb-3 opacity-30" />
                <p className="text-sm">Омборни танланг</p>
              </div>
            ) : (
              <>
                <div className="card p-5">
                  <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
                    <div>
                      <p className="text-lg font-bold text-slate-900">{selectedWarehouseData.name}</p>
                      <p className="text-sm text-slate-500 mt-1">{selectedWarehouseData.address || 'Манзил кўрсатилмаган'}</p>
                      {selectedWarehouseData.description && <p className="text-xs text-slate-400 mt-2">{selectedWarehouseData.description}</p>}
                    </div>
                    {canEdit && (
                      <div className="flex flex-wrap gap-2">
                        <Button variant="secondary" size="sm" icon={<Pencil size={14} />} onClick={openEditWarehouse}>Омборни ўзгартириш</Button>
                        <Button variant="secondary" size="sm" icon={<ArrowLeftRight size={14} />} onClick={() => openOperation('transfer')}>Кўчириш</Button>
                        <Button variant="secondary" size="sm" icon={<Trash2 size={14} />} onClick={() => openOperation('writeoff')}>Ҳисобдан чиқариш</Button>
                        <Button variant="secondary" size="sm" onClick={() => openOperation('adjust')}>Тўғрилаш</Button>
                        <Button variant="secondary" size="sm" onClick={() => openOperation('supplier_return')}>Таъминотчига қайтариш</Button>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
                    <StatCard label="Позициялар" value={formatNumber(stockSummary.totalItems)} />
                    <StatCard label="Миқдор" value={formatNumber(stockSummary.totalQty)} tone="blue" />
                    {canSeePrice && (
                      <StatCard
                        label="Қиймат"
                        tone="emerald"
                        value={<DualMoney uzs={stockSummary.totalValueUZS} usd={stockSummary.totalValueUSD} />}
                      />
                    )}
                    <StatCard label="Кам қолдиқ" value={formatNumber(stockSummary.lowCount)} tone="amber" />
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 w-full sm:w-auto flex-wrap">
                    {[
                      { id: 'stock', label: 'Қолдиқ' },
                      { id: 'kirim', label: 'Кирим тарихи' },
                      { id: 'chiqim', label: 'Чиқим тарихи' },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setPanelTab(tab.id)}
                        className={`flex-1 sm:flex-none px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
                          panelTab === tab.id
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {panelTab === 'stock' && (
                    <div className="table-wrap">
                      <div className="card-header">
                        <div>
                          <h3 className="text-sm font-semibold text-slate-800">Омбор қолдиқлари ва хусусиятлари</h3>
                          <p className="text-xs text-slate-400 mt-0.5">Ҳар бир омбор учун алоҳида марка, ишлаб чиқарувчи, қолдиқ ва қиймат</p>
                        </div>
                      </div>
                      {stockLoading ? <TableCardSkeleton rows={6} cols={6} /> : (
                        <div className="overflow-x-auto">
                          <table className="table">
                            <thead>
                              <tr>
                                {['Материал', 'SKU', 'Ишлаб чиқарувчи / марка', 'Қолдиқ', 'Мин.', ...(canSeePrice ? ['Нарх', 'Жами'] : []), 'Амал'].map((h) => <th key={h}>{h}</th>)}
                              </tr>
                            </thead>
                            <tbody>
                              {(stock || []).map((item) => {
                                const books = stockBooks(item);
                                return (
                                <tr key={item._id}>
                                  <td>
                                    <div className="flex items-start gap-2">
                                      {item.isLow && <AlertTriangle size={14} className="text-amber-500 mt-0.5 shrink-0" />}
                                      <div>
                                        <p className="font-medium text-slate-900">{item.name}</p>
                                        <p className="text-xs text-slate-400">{item.category || 'Тоифасиз'} • {item.unit}</p>
                                      </div>
                                    </div>
                                  </td>
                                  <td className="font-mono text-xs text-slate-500">{item.sku || '—'}</td>
                                  <td className="text-xs text-slate-600">
                                    {[item.manufacturer, item.brand].filter(Boolean).join(' · ') || '—'}
                                    {item.location ? <span className="block text-slate-400 mt-0.5">{item.location}</span> : null}
                                  </td>
                                  <td className={`font-semibold ${item.isLow ? 'text-red-600' : 'text-slate-900'}`}>
                                    <div>{formatNumber(item.currentStock)}</div>
                                    {(books.qtyUZS > 0 || books.qtyUSD > 0) && (books.qtyUZS > 0 && books.qtyUSD > 0) && (
                                      <div className="text-[10px] font-medium text-slate-400 mt-0.5 space-y-0.5">
                                        <div>UZS: {formatNumber(books.qtyUZS)}</div>
                                        <div>USD: {formatNumber(books.qtyUSD)}</div>
                                      </div>
                                    )}
                                  </td>
                                  <td className="text-xs text-slate-400">{formatNumber(item.minStock)}</td>
                                  {canSeePrice && (
                                    <td className="text-xs">
                                      <DualMoney uzs={books.costUZS} usd={books.costUSD} />
                                    </td>
                                  )}
                                  {canSeePrice && (
                                    <td className="text-xs">
                                      <DualMoney uzs={books.valueUZS} usd={books.valueUSD} />
                                    </td>
                                  )}
                                  <td>
                                    {canEdit ? (
                                      <button title="Таҳрирлаш"
                                        onClick={() => { setEditingStock(item); setShowStockEditModal(true); }}
                                        className="p-2 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors">
                                        <Pencil size={15} />
                                      </button>
                                    ) : '—'}
                                  </td>
                                </tr>
                                );
                              })}
                              {!stock?.length && (
                                <tr>
                                  <td colSpan={8} className="py-10 text-center text-slate-400">Бу омборда ҳали материал йўқ</td>
                                </tr>
                              )}
                              {canSeePrice && (stock || []).length > 0 && (
                                <tr className="bg-slate-50 font-semibold border-t border-slate-200">
                                  <td colSpan={5} className="text-slate-700">Жами</td>
                                  <td />
                                  <td className="text-xs">
                                    <DualMoney uzs={stockSummary.totalValueUZS} usd={stockSummary.totalValueUSD} />
                                  </td>
                                  <td />
                                </tr>
                              )}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  {(panelTab === 'kirim' || panelTab === 'chiqim') && (
                    <div className="card">
                      <div className="card-header flex flex-col gap-3">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                          <div>
                            <h3 className="text-sm font-semibold text-slate-800">
                              {panelTab === 'kirim' ? 'Кирим тарихи' : 'Чиқим тарихи'}
                            </h3>
                            <p className="text-xs text-slate-400 mt-0.5">
                              {panelTab === 'kirim'
                                ? 'Таъминотчидан киримлар — сана, нарх ва етказиб берувчи'
                                : 'Чиқиш ҳаракатлари — FIFO бўйича ҳисобланган нарх билан'}
                            </p>
                          </div>
                          {panelTab === 'kirim' && hasRole('admin', 'super_admin', 'storekeeper') && (
                            <Link
                              to="/kirim-tarixi"
                              className="text-xs font-semibold text-blue-600 hover:text-blue-800 whitespace-nowrap"
                            >
                              Барча омборлар →
                            </Link>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="text-xs text-slate-500">Дан</label>
                          <input
                            type="date"
                            value={movementDateFrom}
                            onChange={(e) => setMovementDateFrom(e.target.value)}
                            className="input w-36 text-sm py-1.5"
                          />
                          <label className="text-xs text-slate-500">Гача</label>
                          <input
                            type="date"
                            value={movementDateTo}
                            onChange={(e) => setMovementDateTo(e.target.value)}
                            className="input w-36 text-sm py-1.5"
                          />
                          {(movementDateFrom || movementDateTo) && (
                            <button
                              type="button"
                              onClick={() => { setMovementDateFrom(''); setMovementDateTo(''); }}
                              className="text-xs font-semibold text-slate-500 hover:text-slate-800 px-2 py-1"
                            >
                              Тозалаш
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="p-0 overflow-x-auto">
                        {movementsLoading ? (
                          <div className="p-4"><TableCardSkeleton rows={6} cols={6} /></div>
                        ) : (movements || []).length ? (
                          <table className="table">
                            <thead>
                              <tr>
                                {(panelTab === 'kirim'
                                  ? ['Сана', 'Материал', 'Миқдор', ...(canSeePrice ? ['Бирлик нархи', 'Жами'] : []), 'Таъминотчи', 'Ким']
                                  : ['Сана', 'Тури', 'Материал', 'Миқдор', ...(canSeePrice ? ['FIFO нарх', 'Жами'] : []), 'Лойиҳа / босқич', 'Ким']
                                ).map((h) => <th key={h}>{h}</th>)}
                              </tr>
                            </thead>
                            <tbody>
                              {(movements || []).map((movement) => {
                                const matName = movement.materialSnapshot?.name || movement.materialId?.name || '—';
                                const matUnit = movement.materialSnapshot?.unit || movement.materialId?.unit || '';
                                const actor = [movement.createdBy?.firstName, movement.createdBy?.lastName].filter(Boolean).join(' ') || '—';
                                const cur = movement.currency || 'UZS';
                                if (panelTab === 'kirim') {
                                  return (
                                    <tr key={movement._id}>
                                      <td className="text-xs text-slate-600 whitespace-nowrap">{formatDateTime(movement.createdAt)}</td>
                                      <td>
                                        <p className="text-sm font-medium text-slate-900">{matName}</p>
                                        {movement.invoiceNumber ? <p className="text-[11px] text-slate-400">№ {movement.invoiceNumber}</p> : null}
                                      </td>
                                      <td className="text-sm">{formatNumber(movement.quantity)}{matUnit ? ` ${matUnit}` : ''}</td>
                                      {canSeePrice && (
                                        <td className="text-xs font-medium">{formatCurrency(movement.unitCost || 0, cur)}</td>
                                      )}
                                      {canSeePrice && (
                                        <td className="text-xs font-semibold">{formatCurrency(movement.totalCost || 0, cur)}</td>
                                      )}
                                      <td className="text-xs text-slate-600">{movement.supplierName || movement.supplierId?.name || '—'}</td>
                                      <td className="text-xs text-slate-500">{actor}</td>
                                    </tr>
                                  );
                                }
                                return (
                                  <tr key={movement._id}>
                                    <td className="text-xs text-slate-600 whitespace-nowrap">{formatDateTime(movement.createdAt)}</td>
                                    <td className="text-xs font-semibold text-slate-700">
                                      {movement.actionLabel || OPERATION_LABELS[movement.type] || movement.type}
                                    </td>
                                    <td className="text-sm font-medium text-slate-900">{matName}</td>
                                    <td className="text-sm">{formatNumber(movement.quantity)}{matUnit ? ` ${matUnit}` : ''}</td>
                                    {canSeePrice && (
                                      <td className="text-xs font-medium" title="FIFO бўйича ўртача бирлик нархи">
                                        {formatCurrency(movement.unitCost || 0, cur)}
                                      </td>
                                    )}
                                    {canSeePrice && (
                                      <td className="text-xs font-semibold">{formatCurrency(movement.totalCost || 0, cur)}</td>
                                    )}
                                    <td className="text-xs text-slate-600">
                                      {movement.projectId?.name || '—'}
                                      {movement.stageId?.name ? ` · ${movement.stageId.name}` : ''}
                                      {movement.toWarehouseId?.name ? ` → ${movement.toWarehouseId.name}` : ''}
                                      {movement.reasonCode ? ` (${movement.reasonCode})` : ''}
                                    </td>
                                    <td className="text-xs text-slate-500">{actor}</td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        ) : (
                          <p className="text-sm text-slate-400 p-6">
                            {panelTab === 'kirim' ? 'Кирим ҳаракатлари йўқ' : 'Чиқим ҳаракатлари йўқ'}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <Modal
        isOpen={showWarehouseModal}
        onClose={() => { setShowWarehouseModal(false); setEditingWarehouse(null); }}
        title={editingWarehouse ? 'Омборни ўзгартириш' : 'Янги омбор'}
        footer={(
          <>
            <Button variant="secondary" onClick={() => { setShowWarehouseModal(false); setEditingWarehouse(null); }}>Бекор қилиш</Button>
            <Button loading={warehouseMut.isPending} onClick={submitWarehouse}>Сақлаш</Button>
          </>
        )}
      >
        <div className="space-y-4">
          <div>
            <label className="label">Омбор номи *</label>
            <input {...warehouseForm.register('name', { required: 'Омбор номини киритинг', minLength: { value: 3, message: 'Номи камида 3 та белгидан иборат бўлсин' } })} className={`input ${warehouseErrors.name ? 'border-red-400' : ''}`} placeholder="Асосий омбор" />
            {warehouseErrors.name && <p className="form-error">{warehouseErrors.name.message}</p>}
          </div>
          <div>
            <label className="label">Манзил</label>
            <input {...warehouseForm.register('address')} className="input" placeholder="Тошкент, объект №1" />
          </div>
          <div>
            <label className="label">Тури</label>
            <select {...warehouseForm.register('type')} className="input">
              <option value="main">Асосий</option>
              <option value="site">Қурилиш майдони</option>
              <option value="virtual">Виртуал</option>
            </select>
          </div>
          <div>
            <label className="label">Тавсиф</label>
            <textarea {...warehouseForm.register('description')} className="input" rows={3} placeholder="Омбор ҳақида қисқача маълумот" />
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={showOperationModal}
        onClose={() => setShowOperationModal(false)}
        title={`${OPERATION_LABELS[operationType]} амалиёти`}
        size="lg"
        footer={(
          <>
            <Button variant="secondary" onClick={() => setShowOperationModal(false)}>Бекор қилиш</Button>
            <Button loading={operationMut.isPending} onClick={submitOperation}>{OPERATION_LABELS[operationType]}</Button>
          </>
        )}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {operationType === 'receipt' || operationType === 'supplier_return' ? (
            <div className="md:col-span-2">
              <label className="label">Етказиб берувчи *</label>
              <Combobox
                value={operationForm.watch('supplierId')}
                onChange={(id) => {
                  const sup = (referenceData?.suppliers || []).find((s) => s._id === id);
                  operationForm.setValue('supplierId', id || '');
                  operationForm.setValue('supplierName', sup?.name || '');
                  operationForm.setValue('materialId', '');
                  operationForm.setValue('manufacturer', '');
                  operationForm.setValue('brand', '');
                  operationForm.setValue('unitCost', '');
                  operationForm.setValue('minStock', '');
                  setReceiptPriceHighlight(false);
                }}
                options={referenceData?.suppliers || []}
                optionLabel={(s) => s.name}
                optionSubLabel={(s) => s.phone || ''}
                placeholder={(referenceData?.suppliers || []).length ? '— Таъминотчини танланг —' : '— Аввал таъминотчи қўшинг —'}
                searchPlaceholder="Таъминотчи номи бўйича..."
                emptyMessage="Таъминотчи топилмади"
                disabled={!(referenceData?.suppliers || []).length}
              />
              {!selectedSupplierId && (
                <p className="text-xs text-slate-500 mt-1">
                  Аввал таъминотчини танланг. Нарх шу таъминотчига ёзилади — бошқасида бошқа нарх бўлиши мумкин.
                </p>
              )}
            </div>
          ) : null}

          {(operationType === 'receipt' || operationType === 'supplier_return') && (
            <div className="md:col-span-2">
              <label className="label">Валюта</label>
              <div className="flex gap-2">
                {['UZS', 'USD'].map((cur) => (
                  <button
                    key={cur}
                    type="button"
                    onClick={() => operationForm.setValue('currency', cur)}
                    className={`px-4 py-2 rounded-lg text-sm font-semibold border transition-colors ${
                      selectedCurrency === cur
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    {cur === 'UZS' ? 'сўм (UZS)' : 'доллар (USD)'}
                  </button>
                ))}
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {operationType === 'receipt'
                  ? 'UZS ва USD алоҳида ҳисобланади — конвертация йўқ.'
                  : 'Қайтаришда шу валюта қатламларидан истеъмол қилинади ва шу валютада кассага кирим ёзилади.'}
              </p>
            </div>
          )}

          {operationType === 'supplier_return' && (
            <div className="md:col-span-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 space-y-3">
              <div>
                <p className="text-sm font-semibold text-amber-900">Кассага пул қайтариш</p>
                <p className="text-xs text-amber-800 mt-0.5">
                  Материал омбордан чиқарилади ва FIFO қиймати танланган кассага <b>кирим</b> сифатида ёзилади
                  (категория: Таъминотчидан қайтарув).
                </p>
              </div>
              <div>
                <label className="label">Касса *</label>
                <select
                  {...operationForm.register('cashRegisterId')}
                  className="input"
                >
                  <option value="">— Кассани танланг —</option>
                  {cashRegisters.map((r) => (
                    <option key={r._id} value={r._id}>
                      {r.name}{r.branch ? ` (${r.branch})` : ''} · {(r.currencies || ['UZS']).join('/')}
                    </option>
                  ))}
                </select>
                {!cashRegisters.length && (
                  <p className="text-xs text-red-600 mt-1">
                    {selectedCurrency} учун фаол касса йўқ. Аввал{' '}
                    <Link to="/cashier" className="underline">Касса</Link> бўлимида яратинг.
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="md:col-span-2">
            <label className="label">Материал *</label>
            <Combobox
              value={selectedMaterialId || ''}
              onChange={(id) => {
                operationForm.setValue('materialId', id || '', { shouldValidate: true, shouldDirty: true });
                if (!id) {
                  operationForm.setValue('manufacturer', '');
                  operationForm.setValue('brand', '');
                  operationForm.setValue('unitCost', '');
                  operationForm.setValue('minStock', '');
                  setReceiptPriceHighlight(false);
                }
              }}
              options={receiptMaterials}
              optionId={(item) => String(item.materialId || item._id)}
              optionLabel={(item) => {
                const name = item.name || item.sku || String(item.materialId || item._id);
                return item.sku && item.name ? `${name} (${item.sku})` : name;
              }}
              optionSubLabel={(item) => {
                if ((depletingOps || operationType === 'adjust') && item.currentStock != null) {
                  return `қолдиқ: ${formatNumber(item.currentStock)}${item.unit ? ` ${item.unit}` : ''}`;
                }
                if (operationType === 'receipt') {
                  const bits = [item.manufacturer, item.brand].filter(Boolean);
                  if (item.linkedToSupplier && Number(item.unitPrice) > 0) {
                    bits.push(`${formatNumber(item.unitPrice)} ${item.currency === 'USD' ? 'USD' : 'сўм'}`);
                  } else if (!item.linkedToSupplier) {
                    bits.push('янги');
                  }
                  return bits.join(' · ');
                }
                return [item.manufacturer, item.brand].filter(Boolean).join(' · ') || '';
              }}
              optionSearchText={(item) => [item.name, item.sku, item.brand, item.manufacturer, item.category]
                .filter(Boolean)
                .join(' ')}
              placeholder={
                operationType === 'supplier_return'
                  ? (selectedSupplierId
                    ? (supplierMaterialsLoading ? 'Юкланмоқда...' : 'Материални танланг')
                    : 'Аввал етказиб берувчини танланг')
                  : operationType === 'receipt'
                    ? (selectedSupplierId ? 'Материални танланг' : 'Аввал етказиб берувчини танланг')
                    : 'Материални танланг'
              }
              searchPlaceholder="Номи, SKU, марка ёки ишлаб чиқарувчи..."
              emptyMessage="Материал топилмади"
              disabled={
                operationType === 'supplier_return'
                  ? (!selectedSupplierId || supplierMaterialsLoading)
                  : operationType === 'receipt'
                    ? !selectedSupplierId
                    : false
              }
              error={operationErrors.materialId?.message}
            />
            {/* keep RHF required validation without a native <select> */}
            <input
              type="hidden"
              {...operationForm.register('materialId', { required: 'Материални танланг' })}
            />
            {(operationType === 'supplier_return') && selectedSupplierId && !supplierMaterialsLoading && receiptMaterials.length === 0 && (
              <p className="form-error">Бу таъминотчига ҳали материал бириктирилмаган</p>
            )}
            {operationType === 'receipt' && selectedReceiptMaterial && !selectedReceiptMaterial.linkedToSupplier && (
              <p className="text-xs text-amber-800 mt-1">
                Шу таъминотчидан биринчи кирим — нарх сақланади.
              </p>
            )}
          </div>

          <div>
            <label className="label">{operationType === 'adjust' ? 'Янги қолдиқ *' : 'Миқдор *'}</label>
            <input
              {...operationForm.register('quantity', {
                required: 'Миқдорни киритинг',
                valueAsNumber: true,
                min: operationType === 'adjust'
                  ? { value: 0, message: 'Миқдор 0 дан кичик бўлмасин' }
                  : { value: 0.001, message: 'Миқдор 0 дан катта бўлсин' },
              })}
              type="number"
              min="0"
              step="0.001"
              className={`input ${operationErrors.quantity ? 'border-red-400' : ''}`}
            />
            {operationErrors.quantity && <p className="form-error">{operationErrors.quantity.message}</p>}
            {(depletingOps || operationType === 'adjust') && selectedReceiptMaterial && (
              <p className="text-xs text-slate-500 mt-1">
                Омбордаги қолдиқ: {formatNumber(selectedReceiptMaterial.currentStock ?? 0)}
                {selectedReceiptMaterial.unit ? ` ${selectedReceiptMaterial.unit}` : ''}
              </p>
            )}
          </div>

          {operationType === 'adjust' && canSetPrice && (
            <div>
              <label className="label">Бирлик нархи</label>
              <SumInput
                value={operationForm.watch('unitCost') ?? ''}
                onChange={(raw) => operationForm.setValue('unitCost', raw === '' ? '' : raw)}
                placeholder="0"
                className="input"
               decimals={3} />
            </div>
          )}

          {operationType === 'receipt' && selectedReceiptMaterial && canSetReceiptPrice && (
            <>
              <div>
                <label className="label">Нарх ({selectedCurrency === 'USD' ? 'USD' : 'сўм'}) *</label>
                <SumInput
                  id="receipt-unit-cost"
                  value={operationForm.watch('unitCost') ?? ''}
                  onChange={(raw) => {
                    operationForm.setValue('unitCost', raw === '' ? '' : raw);
                    if (raw !== '' && Number(raw) > 0) setReceiptPriceHighlight(false);
                  }}
                  placeholder="Нархни киритинг"
                  className={`input ${receiptPriceHighlight ? 'border-amber-400 ring-2 ring-amber-200' : ''}`}
                  decimals={3}
                />
                {receiptPriceHighlight && (
                  <p className="form-error mt-1">Нархни киритинг (0 дан катта)</p>
                )}
              </div>
              <div>
                <label className="label">Мин. қолдиқ</label>
                <input
                  {...operationForm.register('minStock', { valueAsNumber: true, min: { value: 0, message: 'Мин. қолдиқ манфий бўлмасин' } })}
                  type="number"
                  min="0"
                  className={`input ${operationErrors.minStock ? 'border-red-400' : ''}`}
                  placeholder="0"
                />
                {operationErrors.minStock && <p className="form-error">{operationErrors.minStock.message}</p>}
              </div>
              {canSeePrice && selectedReceiptMaterial.priceChanged && selectedReceiptMaterial.previousPrice != null && (
                <p className="text-xs text-amber-800 font-semibold md:col-span-2">
                  Нарх ўзгарди: {formatCurrency(selectedReceiptMaterial.previousPrice, selectedReceiptMaterial.currency || 'UZS')}
                  {' → '}
                  {formatCurrency(
                    selectedReceiptMaterial.unitPrice || selectedReceiptMaterial.lastPurchasePrice || 0,
                    selectedReceiptMaterial.currency || 'UZS',
                  )}
                </p>
              )}
            </>
          )}

          {operationType === 'receipt' && selectedReceiptMaterial && !canSetReceiptPrice && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600 space-y-1 md:col-span-2">
              {canSeePrice && (
                <p>
                  <span className="text-slate-400">Нарх (таъминотчи):</span>{' '}
                  <span className={`font-semibold ${
                    !(Number(selectedReceiptMaterial.unitPrice) > 0)
                      ? 'text-amber-700'
                      : 'text-slate-800'
                  }`}
                  >
                    {formatCurrency(
                      Number(selectedReceiptMaterial.unitPrice) > 0
                        ? selectedReceiptMaterial.unitPrice
                        : 0,
                      selectedReceiptMaterial.currency || selectedCurrency || 'UZS',
                    )}
                  </span>
                </p>
              )}
              <p className="text-[11px] text-slate-400">
                Нарх танланган таъминотчидан олинади.
              </p>
            </div>
          )}

          {operationType === 'receipt' && (
            <>
              <div>
                <label className="label">Ишлаб чиқарувчи</label>
                <input {...operationForm.register('manufacturer')} className="input bg-slate-50" readOnly placeholder="Материалдан автоматик" />
              </div>
              <div>
                <label className="label">Марка</label>
                <input {...operationForm.register('brand')} className="input bg-slate-50" readOnly placeholder="Материалдан автоматик" />
              </div>
              <div>
                <label className="label">Омбор жойлашуви</label>
                <input {...operationForm.register('location')} className="input" placeholder="Масалан, А-4 секция" />
              </div>
              <div>
                <label className="label">Юк хати рақами</label>
                <input {...operationForm.register('invoiceNumber')} className="input" placeholder="INV-2026-001" />
              </div>
              <div>
                <label className="label">Партия рақами</label>
                <input {...operationForm.register('batchNumber')} className="input" placeholder="BATCH-01" />
              </div>
              <div>
                <label className="label">Лойиҳа</label>
                <select {...operationForm.register('projectId')} className="input">
                  <option value="">Танланмаган</option>
                  {projects.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}
                </select>
              </div>
            </>
          )}

          {operationType === 'transfer' && (
            <div className="md:col-span-2">
              <label className="label">Қайси омборга *</label>
              <select {...operationForm.register('toWarehouseId', { required: 'Қайси омборга кўчиришни танланг' })} className={`input ${operationErrors.toWarehouseId ? 'border-red-400' : ''}`}>
                <option value="">Омборни танланг</option>
                {warehouseOptions.map((item) => (
                  <option key={item._id} value={item._id}>{item.name}</option>
                ))}
              </select>
              {operationErrors.toWarehouseId && <p className="form-error">{operationErrors.toWarehouseId.message}</p>}
            </div>
          )}

          {operationType === 'issue' && (
            <>
              <div>
                <label className="label">Лойиҳа</label>
                <select {...operationForm.register('projectId')} className="input">
                  <option value="">Танланмаган</option>
                  {projects.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Босқич</label>
                <select {...operationForm.register('stageId')} className="input">
                  <option value="">Танланмаган</option>
                  {stageOptions.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}
                </select>
                <p className="text-[10px] text-slate-400 mt-1 leading-snug">
                  Омбор 105% лимити: қаватли босқич — Қават сметаси тасдиғи; умумий босқич — /smeta тасдиғи. Лойиҳа ҳолатида чеклов ўчиқ.
                </p>
              </div>
            </>
          )}

          {(operationType === 'writeoff' || operationType === 'adjust') && (
            <div className="md:col-span-2">
              <label className="label">Сабаб *</label>
              <select {...operationForm.register('reasonCode', { required: 'Сабабни танланг' })} className={`input ${operationErrors.reasonCode ? 'border-red-400' : ''}`}>
                <option value="">Сабабни танланг</option>
                {WRITE_OFF_REASONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
              {operationErrors.reasonCode && <p className="form-error">{operationErrors.reasonCode.message}</p>}
            </div>
          )}

          <div className="md:col-span-2">
            <label className="label">Изоҳ</label>
            <textarea {...operationForm.register('notes')} className="input" rows={3} placeholder="Нима қилингани ҳақида қисқача изоҳ" />
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={Boolean(returnResult)}
        onClose={() => setReturnResult(null)}
        title="Қайтариш бажарилди"
        footer={(
          <>
            <Button variant="secondary" onClick={() => setReturnResult(null)}>Ёпиш</Button>
            <Button
              onClick={() => {
                setReturnResult(null);
                window.location.href = '/cashier';
              }}
            >
              Кассада кўриш
            </Button>
          </>
        )}
      >
        {returnResult && (
          <div className="space-y-3">
            <div className={`rounded-xl border px-4 py-3 ${
              returnResult.cashRegistered
                ? 'border-emerald-200 bg-emerald-50'
                : 'border-amber-200 bg-amber-50'
            }`}
            >
              <p className={`text-sm font-semibold ${
                returnResult.cashRegistered ? 'text-emerald-900' : 'text-amber-900'
              }`}
              >
                {returnResult.message}
              </p>
              {returnResult.cashRegistered ? (
                <p className="text-xs text-emerald-800 mt-1">
                  Пул кассага кирим қилинди. Касса → Киримларда «Таъминотчидан қайтарув» категориясида кўрасиз.
                </p>
              ) : (
                <p className="text-xs text-amber-800 mt-1">
                  Материал қайтарилди, лекин кассага ёзишда муаммо бўлди
                  {returnResult.cashWarning ? `: ${returnResult.cashWarning}` : '.'}
                </p>
              )}
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm space-y-1.5">
              {returnResult.materialName && (
                <p><span className="text-slate-400">Материал:</span> <span className="font-medium text-slate-900">{returnResult.materialName}</span></p>
              )}
              {returnResult.supplierName && (
                <p><span className="text-slate-400">Таъминотчи:</span> <span className="font-medium text-slate-900">{returnResult.supplierName}</span></p>
              )}
              {returnResult.quantity != null && (
                <p>
                  <span className="text-slate-400">Миқдор:</span>{' '}
                  <span className="font-medium text-slate-900">
                    {formatNumber(returnResult.quantity)} {returnResult.unit}
                  </span>
                </p>
              )}
              {canSeePrice && returnResult.returnedValue != null && (
                <p>
                  <span className="text-slate-400">Қайтарилган қиймат:</span>{' '}
                  <span className="font-semibold text-slate-900">
                    {formatCurrency(returnResult.returnedValue, returnResult.returnedCurrency)}
                  </span>
                </p>
              )}
              {returnResult.cashRegisterName && (
                <p>
                  <span className="text-slate-400">Касса:</span>{' '}
                  <span className="font-medium text-slate-900">{returnResult.cashRegisterName}</span>
                </p>
              )}
            </div>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={showStockEditModal}
        onClose={() => { setShowStockEditModal(false); setEditingStock(null); }}
        title="Омбор позициясини ўзгартириш"
        footer={(
          <>
            <Button variant="secondary" onClick={() => { setShowStockEditModal(false); setEditingStock(null); }}>Бекор қилиш</Button>
            <Button loading={stockEditMut.isPending} onClick={submitStockEdit}>Сақлаш</Button>
          </>
        )}
      >
        <div className="space-y-4">
          <div>
            <label className="label">Ишлаб чиқарувчи</label>
            <input {...stockEditForm.register('manufacturer')} className="input" />
          </div>
          <div>
            <label className="label">Марка</label>
            <input {...stockEditForm.register('brand')} className="input" />
          </div>
          <div>
            <label className="label">Омбор жойлашуви</label>
            <input {...stockEditForm.register('location')} className="input" />
          </div>
          <div>
            <label className="label">Мин. қолдиқ</label>
            <input {...stockEditForm.register('minStock', { valueAsNumber: true, min: { value: 0, message: 'Мин. қолдиқ манфий бўлмасин' } })} type="number" min="0" className={`input ${stockEditErrors.minStock ? 'border-red-400' : ''}`} />
            {stockEditErrors.minStock && <p className="form-error">{stockEditErrors.minStock.message}</p>}
          </div>
        </div>
      </Modal>
    </PageWrapper>
  );
}
