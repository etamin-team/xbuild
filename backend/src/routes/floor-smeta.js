const express    = require('express');
const router     = express.Router();
const mongoose   = require('mongoose');
const { authenticate, authorize } = require('../middleware/auth');
const FloorSmeta  = require('../models/FloorSmeta');
const Project     = require('../models/Project');
const StageExpense = require('../models/StageExpense');
const Stage       = require('../models/Stage');
const { success, created, error, notFound } = require('../utils/response');
const { floorLabel, floorLabelFor, computeUndergroundCount, floorKind, isUndergroundFloor } = require('../utils/floors');
const {
  templateForKind,
  templateTotal,
  looksResidentialTemplate,
} = require('../utils/floorSmetaTemplates');
const {
  APPROVED_LOCKED_FLOOR,
  wantsConfirmRevoke,
  canRevokeApproval,
} = require('../utils/smetaApprove');
const {
  computeAllowance,
  spendZone,
  getFloorDirectSpend,
  normalizeLimitPct,
  DEFAULT_LIMIT_PCT,
} = require('../utils/floorLimit');
const { buildFloorProductReport } = require('../utils/productSpendReport');
const {
  MATERIAL_CARD_SELECT,
  asMaterialId,
  isFilledSmetaRow,
  bindSmetaMaterialCards,
  assertSmetaMaterialsLinked,
} = require('../utils/smetaMaterialCard');

function populateFloorSmeta(query) {
  return query
    .populate('increments.approvedBy', 'firstName lastName')
    .populate('items.materialId', MATERIAL_CARD_SELECT);
}

router.use(authenticate);

async function ensureFloors(tenantId, projectId) {
  const project = await Project.findOne({ _id: projectId, tenantId }).select('floors basementFloors podvalFloors parkingFloors');
  if (!project) return [];
  const floorCount = project.floors || 1;

  // Underground (podval/parking) floors: -1, -2, … in front of the above-ground 1..N.
  const underground = await computeUndergroundCount({
    tenantId, projectId,
    basementFloors: project.basementFloors, podvalFloors: project.podvalFloors, parkingFloors: project.parkingFloors,
  });
  const undergroundNums = Array.from({ length: underground }, (_, i) => -(underground - i)); // [-U..-1]
  const aboveNums = Array.from({ length: floorCount }, (_, i) => i + 1);
  const floorNums = [...undergroundNums, ...aboveNums];

  const existing = await FloorSmeta.find({ tenantId, projectId }).select('floorNumber');
  const existingNums = new Set(existing.map(f => f.floorNumber));

  const toCreate = floorNums.filter(n => !existingNums.has(n)).map(n => {
    const items = templateForKind(floorKind(project, n));
    return {
      tenantId, projectId,
      floorNumber: n,
      label: floorLabelFor(project, n),
      items,
      totalAmount: templateTotal(items),
      status: 'draft',
    };
  });

  if (toCreate.length) {
    await FloorSmeta.insertMany(toCreate, { ordered: false }).catch(() => {});
  }
  return populateFloorSmeta(
    FloorSmeta.find({ tenantId, projectId }).sort({ floorNumber: 1 }),
  );
}

router.get('/', async (req, res, next) => {
  try {
    const { projectId } = req.query;
    if (!projectId) return error(res, 'projectId required', 400);
    const floors = await ensureFloors(req.tenantId, projectId);
    return success(res, floors);
  } catch (err) { next(err); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const floor = await populateFloorSmeta(
      FloorSmeta.findOne({ _id: req.params.id, tenantId: req.tenantId })
        .populate('approvedBy', 'firstName lastName'),
    );
    if (!floor) return notFound(res);
    return success(res, floor);
  } catch (err) { next(err); }
});

router.put('/:id', authorize('admin','super_admin','foreman'), async (req, res, next) => {
  try {
    const { items, notes } = req.body;
    const floor = await FloorSmeta.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!floor) return notFound(res);
    if (floor.status === 'approved') {
      return error(res, APPROVED_LOCKED_FLOOR, 400);
    }

    const canSetLimit = ['admin', 'super_admin'].includes(req.user.role);
    const prevById = new Map((floor.items || []).map((it) => [String(it._id), it]));

    const incoming = (items || []).filter(isFilledSmetaRow);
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

    const cleaned = bound
      .filter(it => String(it.description || '').trim() && (Number(it.amount) > 0 || Number(it.qty) > 0))
      .map(it => {
        const prev = it._id ? prevById.get(String(it._id)) : null;
        let limitPct = DEFAULT_LIMIT_PCT;
        if (canSetLimit) {
          limitPct = normalizeLimitPct(it.limitPct, prev?.limitPct || DEFAULT_LIMIT_PCT);
        } else if (prev?.limitPct != null) {
          // Foreman cannot raise/lower line limits — keep existing.
          limitPct = normalizeLimitPct(prev.limitPct, DEFAULT_LIMIT_PCT);
        }
        const row = {
          category:    it.category    || 'other',
          description: String(it.description).trim(),
          unit:        it.unit        || '',
          qty:         Number(it.qty) || 1,
          unitPrice:   Number(it.unitPrice) || 0,
          amount:      Number(it.amount)    || 0,
          notes:       it.notes || '',
          limitPct,
        };
        if (it._id && mongoose.Types.ObjectId.isValid(it._id)) {
          row._id = it._id;
        }
        if ((row.category === 'materials') && asMaterialId(it.materialId)) {
          row.materialId = it.materialId;
        }
        return row;
      });

    floor.items       = cleaned;
    floor.totalAmount = cleaned.reduce((s, i) => s + i.amount, 0);
    if (notes !== undefined) floor.notes = notes;
    await floor.save();
    await floor.populate('items.materialId', MATERIAL_CARD_SELECT);
    return success(res, floor);
  } catch (err) { next(err); }
});

router.post('/:id/revoke', authorize('admin','super_admin'), async (req, res, next) => {
  try {
    const floor = await FloorSmeta.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!floor) return notFound(res);
    if (floor.status !== 'approved') {
      return success(res, floor, 'Аллақачон лойиҳа');
    }
    floor.status = 'draft';
    await floor.save();
    return success(res, floor, 'Тасдиқ бекор қилинди — омбор қават лимити ўчиқ');
  } catch (err) { next(err); }
});

router.patch('/:id/item-limits', authorize('admin', 'super_admin'), async (req, res, next) => {
  try {
    const floor = await FloorSmeta.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!floor) return notFound(res);

    const updates = Array.isArray(req.body?.items) ? req.body.items : [];
    if (!updates.length) return error(res, 'items required', 400);

    const byId = new Map(
      updates
        .filter((u) => u && u._id)
        .map((u) => [String(u._id), normalizeLimitPct(u.limitPct, DEFAULT_LIMIT_PCT)]),
    );
    if (!byId.size) return error(res, 'Valid item _id + limitPct required', 400);

    let changed = 0;
    for (const item of floor.items) {
      const next = byId.get(String(item._id));
      if (next == null) continue;
      if (normalizeLimitPct(item.limitPct, DEFAULT_LIMIT_PCT) !== next) {
        item.limitPct = next;
        changed += 1;
      }
    }
    if (!changed) return success(res, floor, 'Ўзгариш йўқ');

    await floor.save();
    return success(res, floor, 'Позиция лимитлари янгиланди');
  } catch (err) { next(err); }
});

router.post('/:id/approve', authorize('admin','super_admin'), async (req, res, next) => {
  try {
    const floor = await FloorSmeta.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!floor) return notFound(res);
    try {
      assertSmetaMaterialsLinked(floor.items, { action: 'тасдиқланмайди' });
    } catch (e) {
      if (e.status) return error(res, e.message, e.status);
      throw e;
    }
    floor.status     = 'approved';
    floor.approvedBy = req.user._id;
    floor.approvedAt = new Date();
    await floor.save();
    return success(res, floor);
  } catch (err) { next(err); }
});

// Admin grants extra budget beyond the 105% limit (raises the allowed cap).
router.post('/:id/increment', authorize('admin','super_admin'), async (req, res, next) => {
  try {
    const amount = Number(req.body.amount);
    if (!Number.isFinite(amount) || amount <= 0) return error(res, 'amount must be a positive number', 400);
    const floor = await FloorSmeta.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!floor) return notFound(res);
    floor.increments.push({
      amount,
      reason:     String(req.body.reason || '').trim(),
      approvedBy: req.user._id,
      approvedAt: new Date(),
    });
    await floor.save();
    await floor.populate('increments.approvedBy', 'firstName lastName');
    return success(res, floor, 'Лимит оширилди');
  } catch (err) { next(err); }
});

// Admin removes a previously granted increment (correction).
router.delete('/:id/increment/:incId', authorize('admin','super_admin'), async (req, res, next) => {
  try {
    const floor = await FloorSmeta.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!floor) return notFound(res);
    const inc = floor.increments.id(req.params.incId);
    if (!inc) return notFound(res, 'Increment not found');
    inc.deleteOne();
    await floor.save();
    await floor.populate('increments.approvedBy', 'firstName lastName');
    return success(res, floor, 'Ошириш бекор қилинди');
  } catch (err) { next(err); }
});

router.post('/:id/apply-template', authorize('admin','super_admin','foreman'), async (req, res, next) => {
  try {
    const floor = await FloorSmeta.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!floor) return notFound(res);
    if (floor.status === 'approved') {
      if (!canRevokeApproval(req.user) || !wantsConfirmRevoke(req.body)) {
        return error(res, APPROVED_LOCKED_FLOOR, 400);
      }
    }
    const project = await Project.findOne({ _id: floor.projectId, tenantId: req.tenantId })
      .select('floors basementFloors podvalFloors parkingFloors').lean();
    const kind = floorKind(project, floor.floorNumber);
    const forceResidential = req.body?.template === 'residential';
    if (isUndergroundFloor(project, floor.floorNumber) && forceResidential && !req.body?.confirmResidential) {
      return error(res, 'Подвал/паркингга хонадон безак шаблони юклаш хавфли. Тасдиқланг (confirmResidential).', 400);
    }
    const tpl = forceResidential ? templateForKind('residential') : templateForKind(kind);
    floor.items       = tpl;
    floor.totalAmount = templateTotal(tpl);
    floor.status      = 'draft';
    await floor.save();
    return success(res, floor);
  } catch (err) { next(err); }
});

router.post('/:id/copy-from/:sourceId', authorize('admin','super_admin','foreman'), async (req, res, next) => {
  try {
    const [target, source] = await Promise.all([
      FloorSmeta.findOne({ _id: req.params.id,       tenantId: req.tenantId }),
      FloorSmeta.findOne({ _id: req.params.sourceId, tenantId: req.tenantId }),
    ]);
    if (!target || !source) return notFound(res);
    if (target.status === 'approved') {
      if (!canRevokeApproval(req.user) || !wantsConfirmRevoke(req.body)) {
        return error(res, APPROVED_LOCKED_FLOOR, 400);
      }
    }
    const project = await Project.findOne({ _id: target.projectId, tenantId: req.tenantId })
      .select('floors basementFloors podvalFloors parkingFloors').lean();
    if (
      isUndergroundFloor(project, target.floorNumber)
      && looksResidentialTemplate(source.items)
      && !req.body?.confirmResidential
    ) {
      return error(res, 'Подвал/паркингга хонадон сметасини нусхалаш хавфли (дераза, ламинат, отделка). Тасдиқланг (confirmResidential).', 400);
    }
    target.items       = source.items.map(it => ({ ...it.toObject(), _id: new mongoose.Types.ObjectId() }));
    target.totalAmount = target.items.reduce((s, i) => s + i.amount, 0);
    target.status      = 'draft';
    await target.save();
    return success(res, target);
  } catch (err) { next(err); }
});

router.get('/project/:projectId/summary', async (req, res, next) => {
  try {
    const { projectId } = req.params;
    const tid = new mongoose.Types.ObjectId(String(req.tenantId));
    const pid = new mongoose.Types.ObjectId(String(projectId));

    const floors     = await ensureFloors(req.tenantId, projectId);
    const floorCount = floors.length || 1;

    const [floorExpAgg, stageAgg] = await Promise.all([
      StageExpense.aggregate([
        { $match: { tenantId: tid, projectId: pid } },
        {
          $lookup: {
            from: 'stages',
            let: { sid: '$stageId' },
            pipeline: [
              { $match: { $expr: { $eq: ['$_id', '$$sid'] } } },
              { $project: { floorNumber: 1 } },
            ],
            as: 'stageData',
          },
        },
        {
          $addFields: {
            floorNumber: { $arrayElemAt: ['$stageData.floorNumber', 0] },
          },
        },
        {
          $group: {
            _id: '$floorNumber',
            total: { $sum: '$amount' },
            byCategory: { $push: { cat: '$category', amt: '$amount' } },
          },
        },
      ]),
      Stage.aggregate([
        { $match: { projectId: pid, tenantId: tid } },
        { $group: {
          _id: null,
          totalPlanned: { $sum: '$budget.planned' },
          totalActual:  { $sum: '$budget.actual' },
        }},
      ]),
    ]);

    let commonActual = 0;
    const floorActualMap = {};
    const floorCatMap    = {};

    floorExpAgg.forEach(row => {
      const catTotals = {};
      (row.byCategory || []).forEach(({ cat, amt }) => {
        catTotals[cat] = (catTotals[cat] || 0) + (amt || 0);
      });
      if (row._id === null || row._id === undefined) {
        commonActual += row.total || 0;
      } else {
        floorActualMap[row._id] = (floorActualMap[row._id] || 0) + (row.total || 0);
        floorCatMap[row._id]    = catTotals;
      }
    });

    const commonPerFloor = 0;
    const stagePlanned   = stageAgg[0]?.totalPlanned || 0;
    const stageActual    = stageAgg[0]?.totalActual  || 0;

    const unboundStages = await Stage.find({
      tenantId: tid,
      projectId: pid,
      $or: [{ floorNumber: null }, { floorNumber: { $exists: false } }],
    }).select('budget.planned budget.actual smetaItems').lean();
    const umumiyPlanned = unboundStages.reduce((s, st) => {
      const fromBudget = Number(st.budget?.planned) || 0;
      if (fromBudget > 0) return s + fromBudget;
      const fromItems = (st.smetaItems || []).reduce((x, it) => x + (Number(it.amount) || 0), 0);
      return s + fromItems;
    }, 0);
    const umumiyPct = umumiyPlanned > 0 ? Math.round((commonActual / umumiyPlanned) * 100) : 0;

    const CATS_LIST = ['materials','labor','equipment','logistics','admin','other'];

    const floorRows = await Promise.all(floors.map(async (f) => {
      const expenseDirect = floorActualMap[f.floorNumber] || 0;
      const { custodySpend } = await getFloorDirectSpend(req.tenantId, projectId, f.floorNumber);
      // StageExpense path already in expenseDirect; custodySpend is materials issued/transferred to floor.
      // getFloorDirectSpend also sums StageExpense — avoid double-count by using its custodySpend only.
      const directActual = expenseDirect + custodySpend;
      // TZ §4.1b: do not inject an equal share of Умумий spend into each floor.
      const actual       = directActual;
      const catActual    = floorCatMap[f.floorNumber] || {};

      const { planned, limitPct, approvedExtra, allowed } = computeAllowance(f);
      const variance    = actual - planned;
      const pct         = planned > 0 ? Math.round((actual / planned) * 100) : 0;
      const directPct   = pct;
      const zone        = spendZone(directActual, planned, allowed);
      const overLimit   = zone === 'over';
      const overBy      = overLimit ? directActual - allowed : 0;

      return {
        _id:          f._id,
        floorNumber:  f.floorNumber,
        label:        f.label || floorLabel(f.floorNumber),
        planned,
        actual,
        directActual,
        expenseActual: expenseDirect,
        custodyActual: custodySpend,
        commonActual: 0,
        variance,
        pct,
        directPct,
        limitPct,
        approvedExtra,
        allowed,
        zone,
        overLimit,
        overBy,
        increments:   f.increments || [],
        status:       f.status,
        itemsCount:   f.items.length,
        byCategory: CATS_LIST.map(cat => ({
          category: cat,
          planned:  f.items.filter(it => it.category === cat).reduce((s, it) => s + it.amount, 0),
          actual:   catActual[cat] || 0,
        })),
      };
    }));

    const assignedActual = floorRows.reduce((s, r) => s + r.directActual, 0);
    const projectActual  = assignedActual + commonActual;
    const totalPlanned  = floorRows.reduce((s, r) => s + r.planned, 0);
    const totalVariance = assignedActual - totalPlanned;

    return success(res, {
      floors: floorRows,
      umumiy: {
        planned: umumiyPlanned,
        actual: commonActual,
        variance: commonActual - umumiyPlanned,
        pct: umumiyPct,
        label: 'Умумий / қаватга боғланмаган',
      },
      summary: {
        totalPlanned,
        totalActual:     projectActual,
        floorActual:     assignedActual,
        stagePlanned,
        stageActual,
        totalVariance,
        commonActual,
        assignedActual,
        pct: totalPlanned > 0 ? Math.round((assignedActual / totalPlanned) * 100) : 0,
        floorCount,
      },
    });
  } catch (err) { next(err); }
});

router.get('/project/:projectId/product-report', async (req, res, next) => {
  try {
    const { projectId } = req.params;
    if (!mongoose.isValidObjectId(projectId)) return notFound(res, 'Лойиҳа топилмади');
    const project = await Project.findOne({ _id: projectId, tenantId: req.tenantId }).select('_id').lean();
    if (!project) return notFound(res, 'Лойиҳа топилмади');
    const rawFloor = req.query.floorNumber;
    const floorNumber = rawFloor === '' || rawFloor == null
      ? undefined
      : (Number.isFinite(Number(rawFloor)) ? Number(rawFloor) : undefined);
    const report = await buildFloorProductReport(req.tenantId, projectId, { floorNumber });
    return success(res, report);
  } catch (err) { next(err); }
});

router.get('/project/:projectId/floor-expenses', async (req, res, next) => {
  try {
    const { projectId } = req.params;
    const { floorNumber, dateFrom, dateTo, limit = 500 } = req.query;
    const tid = new mongoose.Types.ObjectId(String(req.tenantId));
    const pid = new mongoose.Types.ObjectId(String(projectId));

    const stages = await Stage.find({ tenantId: req.tenantId, projectId })
      .select('_id floorNumber name')
      .lean();

    const stageFloorMap = {};
    const stageNameMap  = {};
    stages.forEach(s => {
      stageFloorMap[String(s._id)] = s.floorNumber;
      stageNameMap[String(s._id)]  = s.name;
    });

    let stageIds;
    if (floorNumber !== undefined && floorNumber !== '') {
      const fn = Number(floorNumber);
      stageIds = stages
        .filter(s => s.floorNumber === fn)
        .map(s => s._id);
    } else {
      stageIds = stages.map(s => s._id);
    }

    if (!stageIds.length) return success(res, { expenses: [], dailySeries: [], total: 0 });

    const dateFilter = {};
    if (dateFrom) dateFilter.$gte = new Date(dateFrom);
    if (dateTo)   dateFilter.$lte = new Date(dateTo + 'T23:59:59.999Z');

    const expFilter = { tenantId: tid, projectId: pid, stageId: { $in: stageIds } };
    if (Object.keys(dateFilter).length) expFilter.date = dateFilter;

    const expenses = await StageExpense.find(expFilter)
      .populate('createdBy', 'firstName lastName role')
      .populate('supplierId', 'name')
      .sort({ date: -1, createdAt: -1 })
      .limit(Number(limit))
      .lean();

    const enriched = expenses.map(e => ({
      ...e,
      floorNumber: stageFloorMap[String(e.stageId)] ?? null,
      stageName:   stageNameMap[String(e.stageId)]  || '—',
    }));

    const dayMap = {};
    expenses.forEach(e => {
      const dk = (e.date instanceof Date ? e.date : new Date(e.date))
        .toISOString().slice(0, 10);
      if (!dayMap[dk]) dayMap[dk] = { date: dk, total: 0, materials: 0, labor: 0, equipment: 0, logistics: 0, admin: 0, other: 0 };
      dayMap[dk][e.category] = (dayMap[dk][e.category] || 0) + (e.amount || 0);
      dayMap[dk].total += e.amount || 0;
    });

    const dailySeries = Object.values(dayMap)
      .sort((a, b) => a.date.localeCompare(b.date))
      .reduce((acc, day) => {
        const prev = acc.length ? acc[acc.length - 1].cumulative : 0;
        acc.push({ ...day, cumulative: prev + day.total });
        return acc;
      }, []);

    const total = expenses.reduce((s, e) => s + (e.amount || 0), 0);

    const stageMap = {};
    expenses.forEach(e => {
      const sid = String(e.stageId);
      if (!stageMap[sid]) stageMap[sid] = {
        stageId: sid,
        stageName: stageNameMap[sid] || '—',
        floorNumber: stageFloorMap[sid] ?? null,
        total: 0, count: 0,
      };
      stageMap[sid].total += e.amount || 0;
      stageMap[sid].count += 1;
    });
    const byStage = Object.values(stageMap).sort((a, b) => b.total - a.total);

    return success(res, { expenses: enriched, dailySeries, total, byStage });
  } catch (err) { next(err); }
});

module.exports = router;
