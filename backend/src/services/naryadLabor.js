const Stage = require('../models/Stage');
const StageExpense = require('../models/StageExpense');
const FloorSmeta = require('../models/FloorSmeta');
const BuxgalteriyaPayroll = require('../models/BuxgalteriyaPayroll');
const WorkJournalRow = require('../models/WorkJournalRow');
const WorkJournalCell = require('../models/WorkJournalCell');
const WorkJournalZoneAssign = require('../models/WorkJournalZoneAssign');
const { checkFloorLimitByStage } = require('../utils/floorLimit');
const { stampHardFromNaryad, clearHardFromNaryad } = require('./brigadeContract');

const LABOR_FROM_NARYAD_ONLY = 'Меҳнат харажати фақат Наряд ўлчовидан ёзилади';

function normalizeName(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

/** Finishing journal columns: area / length / piece. Not тн, н/с, м³, смена. */
function isJournalMehnatUnit(unit) {
  const u = normalizeName(unit)
    .replace(/\./g, '')
    .replace(/м2/g, 'м²')
    .replace(/m2/g, 'м²')
    .replace(/m²/g, 'м²')
    .replace(/кв\s*м/g, 'м²');
  return ['м²', 'м', 'm', 'дона', 'шт', 'та', 'pcs', 'pc'].includes(u);
}

function personName(user) {
  if (!user) return '';
  return `${user.firstName || ''} ${user.lastName || ''}`.trim();
}

function naryadSourceNote({ workName, qty, unit, aptNo, blockName }) {
  const bits = [];
  const work = String(workName || '').trim();
  if (work) bits.push(work);
  if (qty != null && unit) bits.push(`${qty} ${unit}`);
  bits.push(`хонадон ${aptNo || '—'}`);
  const block = String(blockName || '').trim();
  if (block) bits.push(block);
  return `Наряд: ${bits.join(' · ')}`;
}

function matchLaborItem(items, workTypeName, preferredUnit) {
  const list = (items || []).filter((item) => item?.category === 'labor' && Number(item.unitPrice) > 0);
  if (!list.length) return null;

  const name = normalizeName(workTypeName);
  if (!name) return null;

  const named = list.filter((item) => {
    const desc = normalizeName(item.description);
    if (!desc) return false;
    if (desc === name) return true;
    if (name.length >= 4 && desc.includes(name)) return true;
    if (desc.length >= 4 && name.includes(desc)) return true;
    return false;
  });
  if (!named.length) return null;

  if (preferredUnit) {
    const sameUnit = named.find((item) => normalizeName(item.unit) === normalizeName(preferredUnit));
    if (sameUnit) return sameUnit;
  }
  return named[0];
}

function pickLaborRate({ floorItems, stageItems, otherItems, workTypeName, preferredUnit }) {
  const fromFloor = matchLaborItem(floorItems, workTypeName, preferredUnit);
  if (fromFloor) return { item: fromFloor, source: 'floor-smeta' };
  const fromStage = matchLaborItem(stageItems, workTypeName, preferredUnit);
  if (fromStage) return { item: fromStage, source: 'stage-smeta' };
  const fromOther = matchLaborItem(otherItems, workTypeName, preferredUnit);
  if (fromOther) return { item: fromOther, source: 'stage-smeta' };
  return { item: null, source: null };
}

function pickStage(stages, floorNumber) {
  if (!stages?.length) return null;
  const sameFloor = (s) => s.floorNumber === floorNumber || Number(s.floorNumber) === Number(floorNumber);
  const finishing = (s) => s.type === 'finishing';
  return (
    stages.find((s) => sameFloor(s) && finishing(s))
    || stages.find((s) => sameFloor(s))
    || stages.find(finishing)
    || stages[0]
  );
}

function ratePreviewFromLoaded({ stages, floorSmeta, workTypeName, preferredUnit, floorNumber }) {
  const stage = pickStage(stages, floorNumber);
  if (!stage) {
    return {
      unitPrice: 0,
      matched: false,
      source: null,
      itemDescription: null,
      stageName: null,
      stageId: null,
    };
  }
  const otherItems = (stages || [])
    .filter((s) => String(s._id) !== String(stage._id))
    .flatMap((s) => s.smetaItems || []);
  const rate = pickLaborRate({
    floorItems: floorSmeta?.items,
    stageItems: stage.smetaItems,
    otherItems,
    workTypeName,
    preferredUnit,
  });
  return {
    unitPrice: Number(rate.item?.unitPrice) || 0,
    matched: Boolean(rate.item),
    source: rate.source,
    itemDescription: rate.item?.description || null,
    stageName: stage.name || null,
    stageId: stage._id || null,
  };
}

async function previewRatesForCells(tenantId, cells) {
  if (!cells?.length) return new Map();
  const projectIds = [...new Set(cells.map((c) => String(c.projectId?._id || c.projectId)).filter((id) => id && id !== 'undefined'))];
  const [stages, floorSmetas] = await Promise.all([
    Stage.find({ tenantId, projectId: { $in: projectIds } }).lean(),
    FloorSmeta.find({ tenantId, projectId: { $in: projectIds } }).lean(),
  ]);
  const stagesByProject = new Map();
  stages.forEach((stage) => {
    const key = String(stage.projectId);
    if (!stagesByProject.has(key)) stagesByProject.set(key, []);
    stagesByProject.get(key).push(stage);
  });
  const floorByKey = new Map();
  floorSmetas.forEach((row) => {
    floorByKey.set(`${row.projectId}:${row.floorNumber}`, row);
  });

  const out = new Map();
  cells.forEach((cell) => {
    const projectId = String(cell.projectId?._id || cell.projectId);
    const floorNumber = cell.apartmentId?.floor ?? cell.apartment?.floor ?? cell.floorNumber;
    const workType = cell.workTypeId && typeof cell.workTypeId === 'object' ? cell.workTypeId : cell.workType;
    out.set(String(cell._id), ratePreviewFromLoaded({
      stages: stagesByProject.get(projectId) || [],
      floorSmeta: floorByKey.get(`${projectId}:${floorNumber}`) || null,
      workTypeName: workType?.name,
      preferredUnit: workType?.unit || cell.naryadUnit,
      floorNumber,
    }));
  });
  return out;
}

async function returnNaryadLabor({ tenantId, cell }) {
  const payroll = await BuxgalteriyaPayroll.findOne({ tenantId, naryadCellId: cell._id });
  if (payroll?.status === 'paid') {
    const err = new Error('Бухгалтер тўлаб бўлган — ўлчовни бекор қилиб бўлмайди');
    err.status = 409;
    throw err;
  }

  const expense = await StageExpense.findOne({ tenantId, naryadCellId: cell._id });
  if (!cell.naryadAt && !expense) {
    const err = new Error('Бу иш ҳали ўлчанмаган');
    err.status = 400;
    throw err;
  }

  if (payroll) await BuxgalteriyaPayroll.deleteOne({ _id: payroll._id, tenantId });
  if (expense) {
    await StageExpense.deleteOne({ _id: expense._id, tenantId });
    await syncStageBudgetFromExpenses(expense.stageId, tenantId);
  }
  await clearHardFromNaryad({ tenantId, cell }).catch((contractErr) => {
    console.error('brigade contract hard clear failed', contractErr);
  });

  const updated = await WorkJournalCell.findOneAndUpdate(
    { _id: cell._id, tenantId },
    { $set: { naryadQty: null, naryadUnit: 'м²', naryadAt: null, naryadBy: null } },
    { new: true }
  );

  return {
    cell: updated || cell,
    payrollDeleted: Boolean(payroll),
    expenseDeleted: Boolean(expense),
    amount: expense?.amount || 0,
  };
}

async function syncStageBudgetFromExpenses(stageId, tenantId) {
  const expenses = await StageExpense.find({ stageId, tenantId }).lean();
  const cats = { materials: 0, labor: 0, equipment: 0, logistics: 0, admin: 0 };
  let total = 0;
  expenses.forEach((e) => {
    if (cats[e.category] !== undefined) cats[e.category] += e.amount || 0;
    total += e.amount || 0;
  });
  await Stage.findOneAndUpdate(
    { _id: stageId, tenantId },
    {
      'budget.actual': total,
      'budget.materials': cats.materials,
      'budget.labor': cats.labor,
      'budget.equipment': cats.equipment,
      'budget.logistics': cats.logistics,
      'budget.admin': cats.admin,
    }
  );
}

async function stampCellFromExpense(tenantId, cellId, expense, userId) {
  return WorkJournalCell.findOneAndUpdate(
    { _id: cellId, tenantId },
    {
      $set: {
        naryadQty: expense.qty,
        naryadUnit: expense.unit || 'м²',
        naryadAt: expense.date || new Date(),
        naryadBy: expense.createdBy || userId,
      },
    },
    { new: true }
  );
}

async function writeNaryadLabor({ tenantId, user, cell, qty, apartment, workType, project }) {
  const existing = await StageExpense.findOne({ tenantId, naryadCellId: cell._id });
  if (existing) {
    const stamped = await stampCellFromExpense(tenantId, cell._id, existing, user._id);
    const payroll = await BuxgalteriyaPayroll.findOne({ tenantId, naryadCellId: cell._id }).lean();
    try {
      await stampHardFromNaryad({
        tenantId,
        cell: stamped || cell,
        qty: existing.qty,
        unit: existing.unit,
        userId: user._id,
      });
    } catch (contractErr) {
      console.error('brigade contract hard stamp failed', contractErr);
    }
    return {
      cell: stamped || cell,
      expense: existing,
      payroll,
      stageId: existing.stageId,
      unitPrice: existing.unitPrice,
      amount: existing.amount,
      alreadyMeasured: true,
    };
  }

  const floorNumber = apartment?.floor ?? cell.corridorFloor ?? cell.floorNumber;
  const [stages, floorSmeta, row, zoneAssign] = await Promise.all([
    Stage.find({ tenantId, projectId: cell.projectId }).lean(),
    floorNumber == null
      ? null
      : FloorSmeta.findOne({ tenantId, projectId: cell.projectId, floorNumber }).lean(),
    cell.apartmentId
      ? WorkJournalRow.findOne({ tenantId, apartmentId: cell.apartmentId })
        .populate('seniorUstaId', 'firstName lastName')
        .lean()
      : null,
    WorkJournalZoneAssign.findOne({
      tenantId,
      projectId: cell.projectId,
      zone: workType?.zone || (cell.corridorFloor != null ? 'koridor' : 'ichki'),
      floorNumber: cell.corridorFloor != null ? null : floorNumber,
    }).populate('seniorUstaId', 'firstName lastName').lean(),
  ]);

  const stage = pickStage(stages, floorNumber);
  if (!stage) {
    const err = new Error('Бу блокда смета этапи йўқ — аввал этап яратинг');
    err.status = 400;
    throw err;
  }

  const otherItems = stages
    .filter((s) => String(s._id) !== String(stage._id))
    .flatMap((s) => s.smetaItems || []);
  const rate = pickLaborRate({
    floorItems: floorSmeta?.items,
    stageItems: stage.smetaItems,
    otherItems,
    workTypeName: workType?.name,
    preferredUnit: workType?.unit,
  });

  const unitPrice = Number(rate.item?.unitPrice) || 0;
  const unit = String(workType?.unit || rate.item?.unit || cell.naryadUnit || 'м²').trim() || 'м²';
  const amount = unitPrice > 0 ? Math.round(qty * unitPrice) : 0;

  if (!rate.item || !(unitPrice > 0) || !(amount > 0)) {
    const err = new Error(
      `Сметада «${workType?.name || 'иш'}» меҳнат нархи йўқ. Аввал сметага шу ном билан қатор қўшинг.`,
    );
    err.status = 400;
    throw err;
  }

  if (amount > 0) {
    const limitMsg = await checkFloorLimitByStage({
      tenantId,
      stageId: stage._id,
      addAmount: amount,
      user,
      materialName: workType?.name || null,
    });
    if (limitMsg) {
      const err = new Error(limitMsg);
      err.status = 403;
      throw err;
    }
  }

  const claimed = await WorkJournalCell.findOneAndUpdate(
    {
      _id: cell._id,
      tenantId,
      closedAt: { $ne: null },
      naryadAt: null,
    },
    {
      $set: {
        naryadQty: qty,
        naryadUnit: unit,
        naryadAt: new Date(),
        naryadBy: user._id,
      },
    },
    { new: true }
  );
  if (!claimed) {
    const err = new Error('Иш ёпилмаган ёки аллақачон ўлчанган');
    err.status = 409;
    throw err;
  }

  const aptNo = apartment?.number || (cell.corridorFloor != null ? 'Коридор' : '—');
  const blockName = project?.name || project?.blockName || '';
  const workName = workType?.name || 'Иш';
  const ustaName = personName(zoneAssign?.seniorUstaId) || personName(row?.seniorUstaId);
  const employeeName = ustaName || workName;
  const sourceNote = naryadSourceNote({
    workName,
    qty,
    unit,
    aptNo,
    blockName,
  });
  const laborItem = rate.item;

  let expense;
  let payroll = null;
  try {
    expense = await StageExpense.create({
      tenantId,
      stageId: stage._id,
      projectId: cell.projectId,
      date: new Date(),
      category: 'labor',
      description: workName,
      unit,
      qty,
      unitPrice,
      amount,
      notes: sourceNote,
      naryadCellId: claimed._id,
      smetaItemId: laborItem?._id || undefined,
      createdBy: user._id,
    });

    if (amount > 0) {
      const now = new Date();
      const period = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      payroll = await BuxgalteriyaPayroll.create({
        tenantId,
        employeeId: null,
        employeeName,
        period,
        amount,
        currency: 'UZS',
        status: 'planned',
        paymentDate: now,
        paymentMethod: 'other',
        notes: sourceNote,
        naryadCellId: claimed._id,
        createdBy: user._id,
      });
    }

    await syncStageBudgetFromExpenses(stage._id, tenantId);
    try {
      await stampHardFromNaryad({
        tenantId,
        cell: claimed,
        qty,
        unit,
        userId: user._id,
        ustaName,
      });
    } catch (contractErr) {
      console.error('brigade contract hard stamp failed', contractErr);
    }
  } catch (err) {
    if (expense?._id) {
      await stampCellFromExpense(tenantId, claimed._id, expense, user._id);
    } else {
      await WorkJournalCell.updateOne(
        { _id: claimed._id, tenantId },
        { $set: { naryadQty: null, naryadAt: null, naryadBy: null } }
      );
    }
    if (!expense?._id && payroll?._id) await BuxgalteriyaPayroll.deleteOne({ _id: payroll._id });
    throw err;
  }

  return {
    cell: claimed,
    expense,
    payroll,
    stageId: stage._id,
    unitPrice,
    amount,
  };
}

async function collectMehnatOptions(tenantId, projectId) {
  const [floors, stages] = await Promise.all([
    FloorSmeta.find({ tenantId, projectId }).select('floorNumber items').lean(),
    Stage.find({ tenantId, projectId }).select('name floorNumber smetaItems').lean(),
  ]);
  const byKey = new Map();
  const consider = (item, source, extra) => {
    if (item?.category !== 'labor') return;
    const unitPrice = Number(item.unitPrice) || 0;
    if (!(unitPrice > 0)) return;
    const name = String(item.description || '').trim();
    if (!name) return;
    const unit = String(item.unit || 'м²').trim() || 'м²';
    if (!isJournalMehnatUnit(unit)) return;
    const nameKey = normalizeName(name);
    const key = `${nameKey}|${normalizeName(unit)}`;
    const prev = byKey.get(key);
    if (!prev || unitPrice > prev.unitPrice) {
      byKey.set(key, { key, nameKey, name, unit, unitPrice, source, ...extra });
    }
  };
  (floors || []).forEach((floor) => {
    (floor.items || []).forEach((item) => consider(item, 'floor-smeta', { floorNumber: floor.floorNumber }));
  });
  (stages || []).forEach((stage) => {
    (stage.smetaItems || []).forEach((item) => consider(item, 'stage-smeta', { stageName: stage.name }));
  });
  return [...byKey.values()].sort((a, b) => a.name.localeCompare(b.name, 'ru'));
}

module.exports = {
  LABOR_FROM_NARYAD_ONLY,
  naryadSourceNote,
  writeNaryadLabor,
  returnNaryadLabor,
  previewRatesForCells,
  collectMehnatOptions,
  syncStageBudgetFromExpenses,
  isJournalMehnatUnit,
  normalizeName,
};
