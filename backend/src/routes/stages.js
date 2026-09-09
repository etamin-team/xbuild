const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const Stage = require('../models/Stage');
const Project = require('../models/Project');
const StageExpense = require('../models/StageExpense');
const StockMovement = require('../models/StockMovement');
const Worker = require('../models/Worker');
const { success, created, paginated, notFound, error } = require('../utils/response');
const { syncProjectActualBudget } = require('../utils/projectBudget');
const { getDefaultSmetaItems }    = require('../utils/smetaTemplates');
const { sanitizeObjectIds } = require('../utils/objectIds');
const {
  MATERIAL_CARD_SELECT,
  asMaterialId,
  isFilledSmetaRow,
  bindSmetaMaterialCards,
  assertSmetaMaterialsLinked,
} = require('../utils/smetaMaterialCard');
const { attachStagesProgress, normalizeLaborPct } = require('../utils/stageProgress');
const { canAccessBlock, assignedBlockIds } = require('../utils/blockScope');
const { getStageFloorBinding, resolveStageFloorNumber } = require('../utils/stageFloorBinding');
const {
  APPROVED_LOCKED_STAGE,
  wantsConfirmRevoke,
  canRevokeApproval,
} = require('../utils/smetaApprove');
const {
  DEFAULT_LIMIT_PCT,
  normalizeLimitPct,
} = require('../utils/floorLimit');
const { buildStageProductReport } = require('../utils/productSpendReport');

router.use(authenticate);

const OPTIONAL_STAGE_OBJECT_ID_KEYS = ['projectId', 'smetaApprovedBy'];
const PROJECT_FLOOR_SELECT = 'name floors basementFloors podvalFloors parkingFloors';

async function loadProjectFloors(tenantId, projectId) {
  if (!projectId) return null;
  return Project.findOne({ _id: projectId, tenantId }).select(PROJECT_FLOOR_SELECT).lean();
}

router.get('/', async (req, res, next) => {
  try {
    const { projectId, page = 1, limit = 50 } = req.query;
    const filter = { tenantId: req.tenantId };
    if (req.user.role === 'usta') {
      const ids = assignedBlockIds(req.user);
      if (!ids.length) return paginated(res, [], 0, page, limit);
      if (projectId && !ids.includes(String(projectId))) {
        return error(res, 'Бу блок сизга бириктирилмаган', 403);
      }
      filter.projectId = projectId || { $in: ids };
    } else if (projectId) filter.projectId = projectId;
    const [stages, total] = await Promise.all([
      Stage.find(filter)
        .populate('projectId', PROJECT_FLOOR_SELECT)
        .populate('smetaItems.materialId', MATERIAL_CARD_SELECT)
        .populate('increments.approvedBy', 'firstName lastName')
        .sort({ projectId: 1, order: 1, createdAt: 1 })
        .skip((page - 1) * limit)
        .limit(parseInt(limit)),
      Stage.countDocuments(filter)
    ]);
    const withProgress = await attachStagesProgress(stages, req.tenantId);
    return paginated(res, withProgress, total, page, limit);
  } catch (err) { next(err); }
});

router.post('/', authorize('admin', 'super_admin'), async (req, res, next) => {
  try {
    const stageType    = req.body.type || 'custom';
    const defaultItems = getDefaultSmetaItems(stageType);
    const smetaBudget  = defaultItems.reduce((s, i) => s + (i.amount || 0), 0);

    const body = { ...req.body };
    delete body.progress;
    body.customTypeName = stageType === 'custom'
      ? String(body.customTypeName || '').trim()
      : '';
    sanitizeObjectIds(body, OPTIONAL_STAGE_OBJECT_ID_KEYS);

    const project = await loadProjectFloors(req.tenantId, body.projectId);
    const resolvedFloor = resolveStageFloorNumber({
      type: stageType,
      floorNumber: body.floorNumber,
      project,
    });
    if (!resolvedFloor.ok) return error(res, resolvedFloor.message, 400);
    body.floorNumber = resolvedFloor.floorNumber;

    const stage = new Stage({
      ...body,
      tenantId:   req.tenantId,
      createdBy:  req.user._id,
      smetaItems: defaultItems,

      budget: {
        ...(req.body.budget || {}),
        planned: (req.body.budget?.planned > 0) ? req.body.budget.planned : smetaBudget,
      },
    });
    await stage.save();
    await syncProjectActualBudget(stage.projectId, req.tenantId);
    await stage.populate('projectId', PROJECT_FLOOR_SELECT);
    return created(res, stage);
  } catch (err) { next(err); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const stage = await Stage.findOne({ _id: req.params.id, tenantId: req.tenantId })
      .populate('projectId', PROJECT_FLOOR_SELECT)
      .populate('smetaItems.materialId', MATERIAL_CARD_SELECT);
    if (!stage) return notFound(res);
    if (!canAccessBlock(req.user, stage.projectId)) {
      return error(res, 'Бу блок сизга бириктирилмаган', 403);
    }
    const [withProgress] = await attachStagesProgress([stage], req.tenantId);
    return success(res, withProgress);
  } catch (err) { next(err); }
});

router.get('/:id/stats', async (req, res, next) => {
  try {
    const stage = await Stage.findOne({ _id: req.params.id, tenantId: req.tenantId })
      .populate('projectId', 'name');
    if (!stage) return notFound(res);

    const movements = await StockMovement.find({
      tenantId: req.tenantId,
      stageId: req.params.id,
      type: { $in: ['issue', 'writeoff', 'transfer'] },
    }).populate('materialId', 'name unit category').lean();

    const matMap = new Map();
    movements.forEach((mv) => {
      const key = String(mv.materialId?._id || mv.materialSnapshot?.name || mv._id);
      const name = mv.materialId?.name || mv.materialSnapshot?.name || '—';
      const unit = mv.materialId?.unit || mv.materialSnapshot?.unit || '';
      const category = mv.materialId?.category || mv.materialSnapshot?.category || '';
      if (!matMap.has(key)) {
        matMap.set(key, { name, unit, category, totalQty: 0, totalCost: 0 });
      }
      const entry = matMap.get(key);
      entry.totalQty  += Number(mv.quantity  || 0);
      entry.totalCost += Number(mv.totalCost || 0);
    });
    const materials = Array.from(matMap.values()).sort((a, b) => b.totalCost - a.totalCost);
    const totalMaterialCost = materials.reduce((s, m) => s + m.totalCost, 0);
    const totalMaterialQty  = movements.length;

    const workers = await Worker.find({
      tenantId: req.tenantId,
      'assignments.stageId': req.params.id,
    }).select('firstName lastName position').lean();

    const startDate = stage.actualStart || stage.plannedStart;
    const endDate   = stage.actualEnd   || (stage.status === 'completed' ? stage.updatedAt : null);
    let durationDays = null;
    if (startDate && endDate) {
      durationDays = Math.max(0, Math.floor((new Date(endDate) - new Date(startDate)) / 86400000));
    }
    const plannedDays = (stage.plannedStart && stage.plannedEnd)
      ? Math.max(0, Math.floor((new Date(stage.plannedEnd) - new Date(stage.plannedStart)) / 86400000))
      : null;

    return success(res, {
      stage,
      materials,
      totalMaterialCost,
      totalMaterialQty,
      workers,
      durationDays,
      plannedDays,
      delayDays: stage.delayDays || 0,
    });
  } catch (err) { next(err); }
});

router.put('/:id', authorize('admin', 'super_admin'), async (req, res, next) => {
  try {
    const currentStage = await Stage.findOne({ _id: req.params.id, tenantId: req.tenantId }).select('projectId type floorNumber');
    if (!currentStage) return notFound(res);

    const body = { ...req.body };
    delete body.progress;
    sanitizeObjectIds(body, OPTIONAL_STAGE_OBJECT_ID_KEYS);

    const nextType = body.type || currentStage.type;
    if (Object.prototype.hasOwnProperty.call(body, 'type') || Object.prototype.hasOwnProperty.call(body, 'customTypeName')) {
      body.customTypeName = nextType === 'custom'
        ? String(body.customTypeName || '').trim()
        : '';
    }
    const project = await loadProjectFloors(req.tenantId, body.projectId || currentStage.projectId);
    if (Object.prototype.hasOwnProperty.call(body, 'floorNumber')) {
      const resolvedFloor = resolveStageFloorNumber({
        type: nextType,
        floorNumber: body.floorNumber,
        project,
      });
      if (!resolvedFloor.ok) return error(res, resolvedFloor.message, 400);
      body.floorNumber = resolvedFloor.floorNumber;
    } else if (Object.prototype.hasOwnProperty.call(body, 'type') && getStageFloorBinding(nextType) === 'general') {
      body.floorNumber = null;
    }

    const stage = await Stage.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      body,
      { new: true }
    ).populate('projectId', PROJECT_FLOOR_SELECT);
    await syncProjectActualBudget(stage.projectId._id || stage.projectId, req.tenantId);
    if (String(currentStage.projectId) !== String(stage.projectId._id || stage.projectId)) {
      await syncProjectActualBudget(currentStage.projectId, req.tenantId);
    }
    return success(res, stage);
  } catch (err) { next(err); }
});

router.delete('/:id', authorize('admin', 'super_admin'), async (req, res, next) => {
  try {
    const stage = await Stage.findOneAndDelete({ _id: req.params.id, tenantId: req.tenantId });
    if (!stage) return notFound(res);
    await syncProjectActualBudget(stage.projectId, req.tenantId);
    return success(res, null, 'Deleted');
  } catch (err) { next(err); }
});

router.post('/:id/smeta/apply-template', authorize('admin', 'super_admin', 'foreman'), async (req, res, next) => {
  try {
    const stage = await Stage.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!stage) return notFound(res);
    if (stage.smetaStatus === 'approved') {
      if (!canRevokeApproval(req.user) || !wantsConfirmRevoke(req.body)) {
        return error(res, APPROVED_LOCKED_STAGE, 400);
      }
    }

    const items       = getDefaultSmetaItems(stage.type || 'custom');
    stage.smetaItems  = items;
    stage.smetaStatus = 'draft';
    const smetaTotal  = items.reduce((s, i) => s + (i.amount || 0), 0);
    if (smetaTotal > 0) stage.budget = { ...(stage.budget?.toObject?.() || stage.budget || {}), planned: smetaTotal };

    await stage.save();
    return success(res, { smetaItems: stage.smetaItems, budget: stage.budget });
  } catch (err) { next(err); }
});

router.put('/:id/smeta', authorize('admin', 'super_admin', 'foreman'), async (req, res, next) => {
  try {
    const { items } = req.body;
    if (!Array.isArray(items)) return error(res, 'items array required', 400);

    const stage = await Stage.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!stage) return notFound(res);
    if (stage.smetaStatus === 'approved') {
      return error(res, APPROVED_LOCKED_STAGE, 400);
    }

    const incoming = items.filter(isFilledSmetaRow);
    try {
      assertSmetaMaterialsLinked(incoming, { action: 'сақланмайди' });
    } catch (e) {
      if (e.status) return error(res, e.message, e.status);
      throw e;
    }

    let bound;
    try {
      bound = await bindSmetaMaterialCards(req.tenantId, incoming);
    } catch (e) {
      if (e.status) return error(res, e.message, e.status);
      throw e;
    }

    const prevLabor = new Map(
      (stage.smetaItems || [])
        .filter((it) => (it.category || '') === 'labor' && it._id)
        .map((it) => [String(it._id), normalizeLaborPct(it.laborPct)]),
    );
    const prevLimits = new Map(
      (stage.smetaItems || [])
        .filter((it) => it._id)
        .map((it) => [String(it._id), normalizeLimitPct(it.limitPct, DEFAULT_LIMIT_PCT)]),
    );

    stage.smetaItems = bound.map(it => ({
      category:  it.category  || 'other',
      description: String(it.description || '').trim(),
      unit:      it.unit      || '',
      qty:       Number(it.qty)       || 1,
      unitPrice: Number(it.unitPrice) || 0,
      amount:    Number(it.amount)    || 0,
      notes:     it.notes    || '',
      limitPct: it._id && prevLimits.has(String(it._id)) && it.limitPct == null
        ? prevLimits.get(String(it._id))
        : normalizeLimitPct(it.limitPct, DEFAULT_LIMIT_PCT),
      ...(asMaterialId(it.materialId) && (it.category || '') === 'materials'
        ? { materialId: it.materialId }
        : {}),
      ...((it.category || '') === 'labor'
        ? {
          laborPct: it._id && prevLabor.has(String(it._id))
            ? prevLabor.get(String(it._id))
            : normalizeLaborPct(it.laborPct),
        }
        : {}),
    })).filter(it => it.description && it.amount > 0);

    const CATS_ENUM = ['materials', 'labor', 'equipment', 'logistics', 'admin'];
    const budgetCats = Object.fromEntries(CATS_ENUM.map(c => [c, 0]));
    let total = 0;
    stage.smetaItems.forEach(it => {
      total += it.amount;
      if (budgetCats[it.category] !== undefined) budgetCats[it.category] += it.amount;
    });
    stage.budget.planned = total;

    await stage.save();
    await syncProjectActualBudget(stage.projectId, req.tenantId);
    await stage.populate('smetaItems.materialId', MATERIAL_CARD_SELECT);
    return success(res, stage);
  } catch (err) { next(err); }
});

router.put('/:id/smeta/labor-pct', authorize('admin', 'super_admin', 'foreman', 'usta'), async (req, res, next) => {
  try {
    const n = Number(req.body?.laborPct);
    if (n !== 0 && n !== 50 && n !== 100) {
      return error(res, 'Меҳнат фақат 0 / 50 / 100', 400);
    }
    const itemId = req.body?.itemId;
    if (!itemId) return error(res, 'itemId required', 400);

    const stage = await Stage.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!stage) return notFound(res);
    if (!canAccessBlock(req.user, stage.projectId)) {
      return error(res, 'Бу блок сизга бириктирилмаган', 403);
    }
    const item = (stage.smetaItems || []).id(itemId)
      || (stage.smetaItems || []).find((it) => String(it._id) === String(itemId));
    if (!item) return notFound(res, 'Смета қатори топилмади');
    if ((item.category || '') !== 'labor') return error(res, 'Меҳнат % фақат меҳнат қаторида', 400);

    item.laborPct = n;
    await stage.save();
    const [withProgress] = await attachStagesProgress([stage], req.tenantId);
    return success(res, withProgress);
  } catch (err) { next(err); }
});

router.patch('/:id/smeta/item-limits', authorize('admin', 'super_admin'), async (req, res, next) => {
  try {
    const stage = await Stage.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!stage) return notFound(res);

    const updates = Array.isArray(req.body?.items) ? req.body.items : [];
    if (!updates.length) return error(res, 'items required', 400);

    const byId = new Map(
      updates
        .filter((u) => u && u._id)
        .map((u) => [String(u._id), normalizeLimitPct(u.limitPct, DEFAULT_LIMIT_PCT)]),
    );
    if (!byId.size) return error(res, 'Valid item _id + limitPct required', 400);

    let changed = 0;
    for (const item of stage.smetaItems || []) {
      const next = byId.get(String(item._id));
      if (next == null) continue;
      if (normalizeLimitPct(item.limitPct, DEFAULT_LIMIT_PCT) !== next) {
        item.limitPct = next;
        changed += 1;
      }
    }
    if (!changed) return success(res, stage, 'Ўзгариш йўқ');

    await stage.save();
    await stage.populate('smetaItems.materialId', MATERIAL_CARD_SELECT);
    return success(res, stage, 'Позиция лимитлари янгиланди');
  } catch (err) { next(err); }
});

router.post('/:id/smeta/increment', authorize('admin', 'super_admin'), async (req, res, next) => {
  try {
    const amount = Number(req.body.amount);
    if (!Number.isFinite(amount) || amount <= 0) return error(res, 'amount must be a positive number', 400);
    const stage = await Stage.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!stage) return notFound(res);
    stage.increments.push({
      amount,
      reason: String(req.body.reason || '').trim(),
      approvedBy: req.user._id,
      approvedAt: new Date(),
    });
    await stage.save();
    await stage.populate('increments.approvedBy', 'firstName lastName');
    return success(res, stage, 'Лимит оширилди');
  } catch (err) { next(err); }
});

router.delete('/:id/smeta/increment/:incId', authorize('admin', 'super_admin'), async (req, res, next) => {
  try {
    const stage = await Stage.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!stage) return notFound(res);
    const inc = stage.increments.id(req.params.incId);
    if (!inc) return notFound(res, 'Increment not found');
    inc.deleteOne();
    await stage.save();
    await stage.populate('increments.approvedBy', 'firstName lastName');
    return success(res, stage, 'Ошириш бекор қилинди');
  } catch (err) { next(err); }
});

router.post('/:id/smeta/approve', authorize('admin', 'super_admin'), async (req, res, next) => {
  try {
    const stage = await Stage.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!stage) return notFound(res);
    if (!stage.smetaItems || !stage.smetaItems.length)
      return error(res, 'Смета элементлари мавжуд эмас', 400);
    if (getStageFloorBinding(stage.type) === 'floor_required' && (stage.floorNumber === null || stage.floorNumber === undefined)) {
      return error(res, 'Қаватли босқич учун қават танланиши шарт', 400);
    }
    try {
      assertSmetaMaterialsLinked(stage.smetaItems, { action: 'тасдиқланмайди' });
    } catch (e) {
      if (e.status) return error(res, e.message, e.status);
      throw e;
    }

    stage.smetaStatus     = 'approved';
    stage.smetaApprovedBy = req.user._id;
    stage.smetaApprovedAt = new Date();
    await stage.save();
    await stage.populate('smetaApprovedBy', 'firstName lastName role');
    return success(res, stage);
  } catch (err) { next(err); }
});

router.post('/:id/smeta/revoke', authorize('admin', 'super_admin'), async (req, res, next) => {
  try {
    const stage = await Stage.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!stage) return notFound(res);
    if (stage.smetaStatus !== 'approved') {
      return success(res, stage, 'Аллақачон лойиҳа');
    }
    stage.smetaStatus = 'draft';
    await stage.save();
    await stage.populate('smetaApprovedBy', 'firstName lastName role');
    return success(res, stage, 'Тасдиқ бекор қилинди — омбор лимити ўчиқ');
  } catch (err) { next(err); }
});

router.get('/:id/product-report', async (req, res, next) => {
  try {
    const stage = await Stage.findOne({ _id: req.params.id, tenantId: req.tenantId })
      .populate('projectId', PROJECT_FLOOR_SELECT)
      .populate('smetaItems.materialId', MATERIAL_CARD_SELECT);
    if (!stage) return notFound(res);
    if (!canAccessBlock(req.user, stage.projectId)) {
      return error(res, 'Бу блок сизга бириктирилмаган', 403);
    }
    const report = await buildStageProductReport(req.tenantId, stage);
    return success(res, report);
  } catch (err) { next(err); }
});

router.get('/:id/smeta-report', async (req, res, next) => {
  try {
    const stage = await Stage.findOne({ _id: req.params.id, tenantId: req.tenantId })
      .populate('smetaApprovedBy', 'firstName lastName role')
      .populate('smetaItems.materialId', MATERIAL_CARD_SELECT);
    if (!stage) return notFound(res);

    const expenses = await StageExpense.find({ stageId: req.params.id, tenantId: req.tenantId })
      .populate('createdBy', 'firstName lastName role')
      .sort({ date: 1 })
      .lean();

    const [withProgress] = await attachStagesProgress([stage], req.tenantId);
    const progressMats = (withProgress?.smetaProgress?.materials || []);
    const matByItem = new Map(progressMats.map((m) => [String(m.itemId), m]));

    const CATS_ALL = ['materials', 'labor', 'equipment', 'logistics', 'admin', 'other'];

    const actualByCategory = Object.fromEntries(CATS_ALL.map(c => [c, 0]));
    expenses.forEach(e => { if (actualByCategory[e.category] !== undefined) actualByCategory[e.category] += e.amount || 0; });

    const plannedByCategory = Object.fromEntries(CATS_ALL.map(c => [c, 0]));
    (stage.smetaItems || []).forEach(it => { if (plannedByCategory[it.category] !== undefined) plannedByCategory[it.category] += it.amount || 0; });

    const totalPlanned = (stage.smetaItems || []).reduce((s, it) => s + (it.amount || 0), 0);
    const totalActual  = expenses.reduce((s, e) => s + (e.amount || 0), 0);

    const comparison = CATS_ALL
      .map(cat => ({
        category:    cat,
        planned:     plannedByCategory[cat],
        actual:      actualByCategory[cat],
        variance:    actualByCategory[cat] - plannedByCategory[cat],
        pct:         plannedByCategory[cat] > 0
          ? Math.round((actualByCategory[cat] / plannedByCategory[cat]) * 100)
          : actualByCategory[cat] > 0 ? 999 : 0,
      }))
      .filter(c => c.planned > 0 || c.actual > 0);

    const lineAnalysis = (stage.smetaItems || []).map((it) => {
      const id = String(it._id);
      const linked = expenses.filter((e) => e.smetaItemId && String(e.smetaItemId) === id);
      const linkedAmount = linked.reduce((s, e) => s + (e.amount || 0), 0);
      const planAmount = Number(it.amount) || 0;
      const mat = matByItem.get(id);
      return {
        itemId: id,
        category: it.category,
        description: it.description,
        planQty: Number(it.qty) || 0,
        planAmount,
        transferredQty: mat?.transferredQty || 0,
        returnedQty: mat?.returnedQty || 0,
        usedQty: mat?.usedQty || 0,
        maxQty: mat?.maxQty || 0,
        linkedAmount,
        overSmeta: planAmount > 0 && linkedAmount > planAmount,
      };
    });
    const unlinkedExpenses = expenses.filter((e) => !e.smetaItemId);

    return success(res, {
      stage:        stage.toObject(),
      totalPlanned,
      totalActual,
      totalVariance: totalActual - totalPlanned,
      comparison,
      plannedItems: (stage.smetaItems || []).map(it => it.toObject ? it.toObject() : it),
      expenses,
      lineAnalysis,
      unlinkedExpenses,
      unlinkedTotal: unlinkedExpenses.reduce((s, e) => s + (e.amount || 0), 0),
    });
  } catch (err) { next(err); }
});

module.exports = router;
