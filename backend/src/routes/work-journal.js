const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const { authenticate, authorize } = require('../middleware/auth');
const WorkType = require('../models/WorkType');
const WorkJournalCell = require('../models/WorkJournalCell');
const WorkJournalRow = require('../models/WorkJournalRow');
const Apartment = require('../models/Apartment');
const Project = require('../models/Project');
const User = require('../models/User');
const { DEFAULT_WORK_TYPES } = require('../utils/workJournalDefaults');
const { assignedBlockIds, canAccessBlock, isBlockScopedRole } = require('../utils/blockScope');
const { writeNaryadLabor, returnNaryadLabor, previewRatesForCells, collectMehnatOptions, normalizeName, isJournalMehnatUnit } = require('../services/naryadLabor');
const StageExpense = require('../models/StageExpense');
const BuxgalteriyaPayroll = require('../models/BuxgalteriyaPayroll');
const WorkJournalEtap = require('../models/WorkJournalEtap');
const { success, created, error, forbidden, notFound } = require('../utils/response');

router.use(authenticate);

const VIEW_ROLES = ['admin', 'super_admin', 'foreman', 'usta', 'quality_inspector'];
const MANAGE_TYPE_ROLES = ['admin', 'super_admin', 'foreman'];
const ASSIGN_ROW_ROLES = ['admin', 'super_admin', 'foreman', 'quality_inspector'];
const CLOSE_ROLES = ['admin', 'super_admin', 'quality_inspector'];
const NARYAD_ROLES = ['admin', 'super_admin', 'naryadchik', 'foreman'];
const ALLOWED_PERCENT = [0, 50, 100];

function personPayload(u) {
  if (!u) return null;
  return {
    _id: u._id,
    firstName: u.firstName,
    lastName: u.lastName,
    role: u.role,
  };
}

function userIdOf(value) {
  if (!value) return '';
  if (typeof value === 'object') return String(value._id || value.id || '');
  return String(value);
}

async function assertRowAssignment(req, apartmentId, field) {
  const role = req.user.role;
  if (['admin', 'super_admin', 'foreman'].includes(role)) return null;
  const row = await WorkJournalRow.findOne({ tenantId: req.tenantId, apartmentId }).lean();
  if (role === 'usta' && field === 'usta') {
    if (userIdOf(row?.seniorUstaId) !== String(req.user._id)) {
      return 'Аввал шу қаватга устани бириктиринг';
    }
  }
  if (role === 'quality_inspector' && field === 'inspector') {
    if (userIdOf(row?.inspectorId) !== String(req.user._id)) {
      return 'Аввал шу қаватга назоратчини бириктиринг';
    }
  }
  return null;
}

async function filterNaryadByClosedEtap(tenantId, items) {
  if (!items.length) return items;
  const types = await WorkType.find({ tenantId, isActive: true }).select('_id groupName').lean();
  const idsByGroup = new Map();
  for (const t of types) {
    const group = t.groupName || 'Бошқа';
    if (!idsByGroup.has(group)) idsByGroup.set(group, []);
    idsByGroup.get(group).push(String(t._id));
  }
  const aptIds = [...new Set(items.map((c) => String(c.apartmentId?._id || c.apartmentId)).filter(Boolean))];
  const allCells = await WorkJournalCell.find({
    tenantId,
    apartmentId: { $in: aptIds },
  }).select('apartmentId workTypeId closedAt').lean();
  const closed = new Set(
    allCells
      .filter((c) => c.closedAt)
      .map((c) => `${c.apartmentId}:${c.workTypeId}`),
  );
  return items.filter((c) => {
    const group = c.workTypeId?.groupName || 'Бошқа';
    const typeIds = idsByGroup.get(group) || [String(c.workTypeId?._id || c.workTypeId)];
    const aptId = String(c.apartmentId?._id || c.apartmentId);
    return typeIds.every((id) => closed.has(`${aptId}:${id}`));
  });
}

const DEFAULT_ETAPS = ['1-Этап', '2-Этап', '3-Этап'];

async function ensureDefaultEtaps(tenantId, userId) {
  const existing = await WorkJournalEtap.find({ tenantId }).lean();
  const names = new Set(existing.map((row) => row.name));
  const fromTypes = await WorkType.distinct('groupName', { tenantId, isActive: true });
  let order = existing.reduce((max, row) => Math.max(max, Number(row.sortOrder) || 0), 0);
  const toAdd = [];
  for (const name of [...DEFAULT_ETAPS, ...fromTypes]) {
    const trimmed = String(name || '').trim();
    if (!trimmed || names.has(trimmed)) continue;
    names.add(trimmed);
    order += 10;
    toAdd.push({ tenantId, name: trimmed, sortOrder: order, createdBy: userId });
  }
  if (toAdd.length) await WorkJournalEtap.insertMany(toAdd);
}

function nextEtapName(etaps) {
  const nums = (etaps || []).map((row) => {
    const match = String(row.name || '').match(/(\d+)/);
    return match ? Number(match[1]) : 0;
  });
  return `${Math.max(0, ...nums) + 1}-Этап`;
}

function etapNumber(name) {
  const match = String(name || '').match(/(\d+)/);
  return match ? Number(match[1]) : Number.POSITIVE_INFINITY;
}

function sortEtaps(etaps) {
  return [...(etaps || [])].sort((a, b) => {
    const na = etapNumber(a.name);
    const nb = etapNumber(b.name);
    if (na !== nb) return na - nb;
    return (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0);
  });
}

async function ensureDefaultWorkTypes(tenantId, userId) {
  const count = await WorkType.countDocuments({ tenantId, isActive: true });
  if (count === 0) {
    await WorkType.insertMany(
      DEFAULT_WORK_TYPES.map((row) => ({ ...row, tenantId, createdBy: userId, isActive: true }))
    );
    return;
  }
  for (const row of DEFAULT_WORK_TYPES) {
    await WorkType.updateOne(
      { tenantId, name: row.name, groupName: row.groupName, $or: [{ unit: { $in: [null, ''] } }, { unit: { $exists: false } }] },
      { $set: { unit: row.unit } }
    );
  }
}

function parsePercent(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!ALLOWED_PERCENT.includes(n)) return undefined;
  return n;
}

async function loadBlock(req, projectId) {
  if (!mongoose.Types.ObjectId.isValid(projectId)) return { err: 'Нотўғри блок' };
  const project = await Project.findOne({ _id: projectId, tenantId: req.tenantId, isActive: true });
  if (!project) return { err: 'Блок топилмади', status: 404 };
  if (!canAccessBlock(req.user, project._id)) return { err: 'Бу блокка рухсат йўқ', status: 403 };
  return { project };
}

function scopedProjectFilter(user) {
  const filter = {};
  if (isBlockScopedRole(user.role)) {
    const ids = assignedBlockIds(user);
    filter._id = { $in: ids.length ? ids : ['000000000000000000000000'] };
  }
  return filter;
}

router.get('/blocks', authorize(...VIEW_ROLES, 'naryadchik'), async (req, res, next) => {
  try {
    const filter = {
      tenantId: req.tenantId,
      isActive: true,
      isComplex: { $ne: true },
      ...scopedProjectFilter(req.user),
    };
    const blocks = await Project.find(filter).select('name blockName parentId floors').sort({ name: 1 }).lean();
    const ids = blocks.map((b) => b._id);
    const aptCounts = await Apartment.aggregate([
      { $match: { tenantId: req.tenantId, projectId: { $in: ids } } },
      { $group: { _id: '$projectId', count: { $sum: 1 } } },
    ]);
    const countMap = Object.fromEntries(aptCounts.map((r) => [String(r._id), r.count]));
    return success(res, blocks.map((b) => ({
      ...b,
      apartmentCount: countMap[String(b._id)] || 0,
    })));
  } catch (err) { next(err); }
});

router.get('/mehnat-options', authorize(...VIEW_ROLES), async (req, res, next) => {
  try {
    const projectId = req.query.projectId;
    if (!projectId) return error(res, 'projectId керак', 400);
    const loaded = await loadBlock(req, projectId);
    if (loaded.err) return error(res, loaded.err, loaded.status || 400);
    const options = await collectMehnatOptions(req.tenantId, loaded.project._id);
    return success(res, options);
  } catch (err) { next(err); }
});

router.get('/types', authorize(...VIEW_ROLES, 'naryadchik'), async (req, res, next) => {
  try {
    await ensureDefaultWorkTypes(req.tenantId, req.user._id);
    const types = await WorkType.find({ tenantId: req.tenantId, isActive: true }).sort({ sortOrder: 1, name: 1 }).lean();
    return success(res, types);
  } catch (err) { next(err); }
});

router.post('/types', authorize(...MANAGE_TYPE_ROLES), async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const groupName = String(req.body.groupName || '').trim();
    const projectId = req.body.projectId;
    if (!name || !groupName) return error(res, 'Ном ва этап керак', 400);
    if (!projectId) return error(res, 'Блокни танланг', 400);
    const loaded = await loadBlock(req, projectId);
    if (loaded.err) return error(res, loaded.err, loaded.status || 400);

    await ensureDefaultEtaps(req.tenantId, req.user._id);
    const etap = await WorkJournalEtap.findOne({ tenantId: req.tenantId, name: groupName }).lean();
    if (!etap) return error(res, 'Аввал этапни танланг ёки қўшинг', 400);

    const options = await collectMehnatOptions(req.tenantId, loaded.project._id);
    const nameKey = normalizeName(name);
    const picked = options.find((row) => row.name === name || row.nameKey === nameKey);
    const unit = String(req.body.unit || picked?.unit || 'м²').trim() || 'м²';
    if (!isJournalMehnatUnit(unit)) {
      return error(res, 'Бирлик м², м, дона, шт ёки та бўлиши керак', 400);
    }

    const max = await WorkType.findOne({ tenantId: req.tenantId }).sort({ sortOrder: -1 }).select('sortOrder').lean();
    const doc = await WorkType.create({
      tenantId: req.tenantId,
      name: picked?.name || name,
      groupName: etap.name,
      unit,
      sortOrder: Number(req.body.sortOrder) || ((max?.sortOrder || 0) + 10),
      createdBy: req.user._id,
    });
    return created(res, doc, 'Иш тури қўшилди');
  } catch (err) {
    if (err.code === 11000) return error(res, 'Бу иш тури аллақачон бор', 409);
    next(err);
  }
});

router.post('/etaps', authorize(...MANAGE_TYPE_ROLES), async (req, res, next) => {
  try {
    await ensureDefaultEtaps(req.tenantId, req.user._id);
    const existing = await WorkJournalEtap.find({ tenantId: req.tenantId }).sort({ sortOrder: 1 }).lean();
    const requested = String(req.body.name || '').trim();
    const name = requested || nextEtapName(existing);
    const maxOrder = existing.reduce((max, row) => Math.max(max, Number(row.sortOrder) || 0), 0);
    const doc = await WorkJournalEtap.create({
      tenantId: req.tenantId,
      name,
      sortOrder: maxOrder + 10,
      createdBy: req.user._id,
    });
    return created(res, doc, 'Этап қўшилди');
  } catch (err) {
    if (err.code === 11000) return error(res, 'Бу этап аллақачон бор', 409);
    next(err);
  }
});

router.delete('/types/:id', authorize(...MANAGE_TYPE_ROLES), async (req, res, next) => {
  try {
    const doc = await WorkType.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      { isActive: false },
      { new: true }
    );
    if (!doc) return notFound(res);
    return success(res, doc, 'Иш тури ўчирилди');
  } catch (err) { next(err); }
});

router.get('/', authorize(...VIEW_ROLES), async (req, res, next) => {
  try {
    const projectId = req.query.projectId;
    if (!projectId) return error(res, 'projectId керак', 400);
    const loaded = await loadBlock(req, projectId);
    if (loaded.err) return error(res, loaded.err, loaded.status || 400);

    await ensureDefaultWorkTypes(req.tenantId, req.user._id);
    await ensureDefaultEtaps(req.tenantId, req.user._id);

    const [workTypes, apartments, cells, rows, people, etaps] = await Promise.all([
      WorkType.find({ tenantId: req.tenantId, isActive: true }).sort({ sortOrder: 1, name: 1 }).lean(),
      Apartment.find({ tenantId: req.tenantId, projectId }).select('number floor entrance area').sort({ floor: 1, number: 1 }).lean(),
      WorkJournalCell.find({ tenantId: req.tenantId, projectId }).lean(),
      WorkJournalRow.find({ tenantId: req.tenantId, projectId })
        .populate('seniorUstaId', 'firstName lastName role')
        .populate('inspectorId', 'firstName lastName role')
        .lean(),
      User.find({
        tenantId: req.tenantId,
        isActive: true,
        role: { $in: ['usta', 'quality_inspector'] },
      }).select('firstName lastName role assignedBlocks').lean(),
      WorkJournalEtap.find({ tenantId: req.tenantId }).sort({ sortOrder: 1, name: 1 }).lean(),
    ]);

    const cellMap = {};
    for (const cell of cells) {
      cellMap[`${cell.apartmentId}:${cell.workTypeId}`] = {
        _id: cell._id,
        ustaPercent: cell.ustaPercent,
        inspectorPercent: cell.inspectorPercent,
        closedAt: cell.closedAt,
        closedBy: cell.closedBy,
        naryadAt: cell.naryadAt,
        naryadQty: cell.naryadQty,
        percentChangedAt: cell.percentChangedAt || null,
      };
    }

    const rowMap = {};
    for (const row of rows) {
      rowMap[String(row.apartmentId)] = {
        seniorUsta: personPayload(row.seniorUstaId),
        inspector: personPayload(row.inspectorId),
      };
    }

    const inBlock = (u) => {
      const ids = assignedBlockIds(u);
      return !ids.length || ids.includes(String(projectId));
    };

    let visibleApts = apartments;
    if (req.user.role === 'usta') {
      visibleApts = apartments.filter((apt) => userIdOf(rowMap[String(apt._id)]?.seniorUsta) === String(req.user._id));
    } else if (req.user.role === 'quality_inspector') {
      visibleApts = apartments.filter((apt) => userIdOf(rowMap[String(apt._id)]?.inspector) === String(req.user._id));
    }

    return success(res, {
      project: {
        _id: loaded.project._id,
        name: loaded.project.name,
        blockName: loaded.project.blockName,
        floors: loaded.project.floors,
        podvalFloors: loaded.project.podvalFloors,
        parkingFloors: loaded.project.parkingFloors,
        basementFloors: loaded.project.basementFloors,
      },
      etaps: sortEtaps(etaps).map((row) => ({ _id: row._id, name: row.name, sortOrder: row.sortOrder })),
      workTypes,
      apartments: visibleApts,
      cells: cellMap,
      rows: rowMap,
      people: {
        ustas: people.filter((u) => u.role === 'usta' && inBlock(u)).map(personPayload),
        inspectors: people.filter((u) => u.role === 'quality_inspector' && inBlock(u)).map(personPayload),
      },
    });
  } catch (err) { next(err); }
});

router.patch('/rows', authorize(...ASSIGN_ROW_ROLES), async (req, res, next) => {
  try {
    const { projectId, apartmentId, seniorUstaId, inspectorId } = req.body;
    const loaded = await loadBlock(req, projectId);
    if (loaded.err) return error(res, loaded.err, loaded.status || 400);
    const apt = await Apartment.findOne({ _id: apartmentId, tenantId: req.tenantId, projectId });
    if (!apt) return error(res, 'Хонадон топилмади', 404);

    const row = await WorkJournalRow.findOneAndUpdate(
      { tenantId: req.tenantId, apartmentId },
      {
        tenantId: req.tenantId,
        projectId,
        apartmentId,
        seniorUstaId: seniorUstaId || null,
        inspectorId: inspectorId || null,
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    )
      .populate('seniorUstaId', 'firstName lastName role')
      .populate('inspectorId', 'firstName lastName role');

    return success(res, {
      seniorUsta: personPayload(row.seniorUstaId),
      inspector: personPayload(row.inspectorId),
    });
  } catch (err) { next(err); }
});

router.patch('/floors', authorize(...ASSIGN_ROW_ROLES), async (req, res, next) => {
  try {
    const { projectId, floorNumber, seniorUstaId, inspectorId } = req.body;
    const loaded = await loadBlock(req, projectId);
    if (loaded.err) return error(res, loaded.err, loaded.status || 400);
    const floor = Number(floorNumber);
    if (!Number.isFinite(floor)) return error(res, 'Қават керак', 400);
    const hasUsta = Object.prototype.hasOwnProperty.call(req.body, 'seniorUstaId');
    const hasInspector = Object.prototype.hasOwnProperty.call(req.body, 'inspectorId');
    if (!hasUsta && !hasInspector) return error(res, 'Уста ёки назоратчи керак', 400);

    const apts = await Apartment.find({ tenantId: req.tenantId, projectId, floor }).select('_id').lean();
    if (!apts.length) return error(res, 'Бу қаватда хонадон йўқ', 404);

    const rows = {};
    for (const apt of apts) {
      const set = {
        tenantId: req.tenantId,
        projectId,
        apartmentId: apt._id,
      };
      if (hasUsta) set.seniorUstaId = seniorUstaId || null;
      if (hasInspector) set.inspectorId = inspectorId || null;
      const row = await WorkJournalRow.findOneAndUpdate(
        { tenantId: req.tenantId, apartmentId: apt._id },
        { $set: set },
        { new: true, upsert: true, setDefaultsOnInsert: true },
      )
        .populate('seniorUstaId', 'firstName lastName role')
        .populate('inspectorId', 'firstName lastName role');
      rows[String(apt._id)] = {
        seniorUsta: personPayload(row.seniorUstaId),
        inspector: personPayload(row.inspectorId),
      };
    }

    return success(res, { floor, rows });
  } catch (err) { next(err); }
});

router.patch('/cells', authorize(...VIEW_ROLES), async (req, res, next) => {
  try {
    const { projectId, apartmentId, workTypeId, field, percent } = req.body;
    if (!['usta', 'inspector'].includes(field)) return error(res, 'field = usta | inspector', 400);
    const parsed = parsePercent(percent);
    if (parsed === undefined) return error(res, 'Фоиз 0, 50 ёки 100 бўлиши керак', 400);

    const role = req.user.role;
    if (field === 'usta' && !['usta', 'admin', 'super_admin'].includes(role)) {
      return forbidden(res, 'Уста фоизини фақат уста қўяди');
    }
    if (field === 'inspector' && !['quality_inspector', 'admin', 'super_admin'].includes(role)) {
      return forbidden(res, 'Назоратчи фоизини фақат сифат назоратчиси қўяди');
    }

    const loaded = await loadBlock(req, projectId);
    if (loaded.err) return error(res, loaded.err, loaded.status || 400);
    const [apt, workType] = await Promise.all([
      Apartment.findOne({ _id: apartmentId, tenantId: req.tenantId, projectId }).lean(),
      WorkType.findOne({ _id: workTypeId, tenantId: req.tenantId, isActive: true }).lean(),
    ]);
    if (!apt) return error(res, 'Хонадон топилмади', 404);
    if (!workType) return error(res, 'Иш тури топилмади', 404);

    const row = await WorkJournalRow.findOne({ tenantId: req.tenantId, apartmentId }).lean();
    if (!userIdOf(row?.seniorUstaId) || !userIdOf(row?.inspectorId)) {
      return error(res, 'Аввал қаватга уста ва назоратчини бириктиринг', 400);
    }

    const blocked = await assertRowAssignment(req, apartmentId, field);
    if (blocked) return forbidden(res, blocked);

    let cell = await WorkJournalCell.findOne({ tenantId: req.tenantId, apartmentId, workTypeId });
    if (cell?.closedAt) return error(res, 'Иш ёпилган — фоизни ўзгартириб бўлмайди', 409);

    const set = field === 'usta' ? { ustaPercent: parsed } : { inspectorPercent: parsed };
    set.percentChangedAt = new Date();
    cell = await WorkJournalCell.findOneAndUpdate(
      { tenantId: req.tenantId, apartmentId, workTypeId },
      {
        $set: set,
        $setOnInsert: {
          tenantId: req.tenantId,
          projectId,
          apartmentId,
          workTypeId,
          floorNumber: apt.floor,
        },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    return success(res, {
      _id: cell._id,
      ustaPercent: cell.ustaPercent,
      inspectorPercent: cell.inspectorPercent,
      percentChangedAt: cell.percentChangedAt,
      closedAt: cell.closedAt,
      closedBy: cell.closedBy,
    });
  } catch (err) { next(err); }
});

router.post('/cells/close', authorize(...CLOSE_ROLES), async (req, res, next) => {
  try {
    if (req.user.role === 'usta') return forbidden(res, 'Уста ишни ёпа олмайди');

    const { projectId, apartmentId, workTypeId } = req.body;
    const loaded = await loadBlock(req, projectId);
    if (loaded.err) return error(res, loaded.err, loaded.status || 400);

    const cell = await WorkJournalCell.findOne({ tenantId: req.tenantId, apartmentId, workTypeId });
    if (!cell) return error(res, 'Аввал 100% қўйинг', 400);
    if (cell.closedAt) return error(res, 'Иш аллақачон ёпилган', 409);
    if (cell.ustaPercent !== 100 || cell.inspectorPercent !== 100) {
      return error(res, 'Ёпиш учун уста ва назоратчи ҳам 100% қўйиши керак', 400);
    }

    const [apartment, workType] = await Promise.all([
      Apartment.findOne({ _id: apartmentId, tenantId: req.tenantId }).lean(),
      WorkType.findOne({ _id: workTypeId, tenantId: req.tenantId }).lean(),
    ]);
    const rates = await previewRatesForCells(req.tenantId, [{
      _id: cell._id,
      projectId: cell.projectId,
      apartmentId: apartment,
      floorNumber: apartment?.floor ?? cell.floorNumber,
      workTypeId: workType,
    }]);
    const rate = rates.get(String(cell._id));
    if (!rate?.matched || !(Number(rate.unitPrice) > 0)) {
      return error(
        res,
        `Сметада «${workType?.name || 'иш'}» меҳнат нархи йўқ. Аввал сметага шу ном билан қатор қўшинг.`,
        400,
      );
    }

    cell.closedAt = new Date();
    cell.closedBy = req.user._id;
    await cell.save();

    return success(res, {
      _id: cell._id,
      ustaPercent: cell.ustaPercent,
      inspectorPercent: cell.inspectorPercent,
      closedAt: cell.closedAt,
      closedBy: cell.closedBy,
    }, 'Иш ёпилди — бутун этап ёпилганда нарядчиликка ўтади');
  } catch (err) { next(err); }
});

router.get('/naryad', authorize(...NARYAD_ROLES), async (req, res, next) => {
  try {
    await ensureDefaultWorkTypes(req.tenantId, req.user._id);
    const filter = {
      tenantId: req.tenantId,
      closedAt: { $ne: null },
      naryadAt: null,
    };
    if (req.query.projectId) {
      const loaded = await loadBlock(req, req.query.projectId);
      if (loaded.err) return error(res, loaded.err, loaded.status || 400);
      filter.projectId = loaded.project._id;
    } else if (isBlockScopedRole(req.user.role)) {
      const ids = assignedBlockIds(req.user);
      filter.projectId = { $in: ids.length ? ids : ['000000000000000000000000'] };
    }

    const measuredIds = await StageExpense.distinct('naryadCellId', {
      tenantId: req.tenantId,
      naryadCellId: { $ne: null },
    });
    if (measuredIds.length) filter._id = { ...(filter._id || {}), $nin: measuredIds };

    const items = await WorkJournalCell.find(filter)
      .populate('projectId', 'name blockName')
      .populate('apartmentId', 'number floor area')
      .populate('workTypeId', 'name groupName unit')
      .populate('closedBy', 'firstName lastName role')
      .sort({ closedAt: -1 })
      .lean();

    const rates = await previewRatesForCells(req.tenantId, items);
    const ready = await filterNaryadByClosedEtap(req.tenantId, items);

    return success(res, ready.map((c) => ({
      _id: c._id,
      project: c.projectId,
      apartment: c.apartmentId,
      workType: c.workTypeId,
      floorNumber: c.floorNumber,
      unit: c.workTypeId?.unit || 'м²',
      ustaPercent: c.ustaPercent,
      inspectorPercent: c.inspectorPercent,
      closedAt: c.closedAt,
      closedBy: personPayload(c.closedBy),
      rate: rates.get(String(c._id)) || null,
    })));
  } catch (err) { next(err); }
});

router.get('/naryad/measured', authorize(...NARYAD_ROLES), async (req, res, next) => {
  try {
    const filter = {
      tenantId: req.tenantId,
      closedAt: { $ne: null },
      naryadAt: { $ne: null },
    };
    if (req.query.projectId) {
      const loaded = await loadBlock(req, req.query.projectId);
      if (loaded.err) return error(res, loaded.err, loaded.status || 400);
      filter.projectId = loaded.project._id;
    } else if (isBlockScopedRole(req.user.role)) {
      const ids = assignedBlockIds(req.user);
      filter.projectId = { $in: ids.length ? ids : ['000000000000000000000000'] };
    }

    const items = await WorkJournalCell.find(filter)
      .populate('projectId', 'name blockName')
      .populate('apartmentId', 'number floor area')
      .populate('workTypeId', 'name groupName unit')
      .populate('naryadBy', 'firstName lastName role')
      .sort({ naryadAt: -1 })
      .limit(200)
      .lean();

    const cellIds = items.map((c) => c._id);
    const [expenses, payrolls] = await Promise.all([
      StageExpense.find({ tenantId: req.tenantId, naryadCellId: { $in: cellIds } })
        .select('naryadCellId qty unit unitPrice amount description')
        .lean(),
      BuxgalteriyaPayroll.find({ tenantId: req.tenantId, naryadCellId: { $in: cellIds } })
        .select('naryadCellId status amount employeeName')
        .lean(),
    ]);
    const expenseByCell = new Map(expenses.map((e) => [String(e.naryadCellId), e]));
    const payrollByCell = new Map(payrolls.map((p) => [String(p.naryadCellId), p]));

    return success(res, items.map((c) => {
      const expense = expenseByCell.get(String(c._id));
      const payroll = payrollByCell.get(String(c._id));
      return {
        _id: c._id,
        project: c.projectId,
        apartment: c.apartmentId,
        workType: c.workTypeId,
        floorNumber: c.floorNumber,
        unit: c.naryadUnit || c.workTypeId?.unit || 'м²',
        naryadQty: c.naryadQty,
        naryadAt: c.naryadAt,
        naryadBy: personPayload(c.naryadBy),
        unitPrice: expense?.unitPrice ?? 0,
        amount: expense?.amount ?? 0,
        payrollStatus: payroll?.status || (expense?.amount > 0 ? 'missing' : 'none'),
        canReturn: payroll?.status !== 'paid',
      };
    }));
  } catch (err) { next(err); }
});

router.post('/naryad/:cellId', authorize(...NARYAD_ROLES), async (req, res, next) => {
  try {
    const qty = Number(req.body.qty);
    if (!Number.isFinite(qty) || qty <= 0) {
      return error(res, 'Ўлчов 0 дан катта бўлиши керак', 400);
    }

    const cell = await WorkJournalCell.findOne({ _id: req.params.cellId, tenantId: req.tenantId });
    if (!cell) return notFound(res, 'Ёпилган иш топилмади');
    if (!cell.closedAt) return error(res, 'Аввал сифат назоратчиси ишни ёпсин', 400);
    if (cell.naryadAt) return error(res, 'Бу иш аллақачон ўлчанган', 409);
    if (!canAccessBlock(req.user, cell.projectId)) return forbidden(res, 'Бу блокка рухсат йўқ');

    const [apartment, workType, project] = await Promise.all([
      Apartment.findOne({ _id: cell.apartmentId, tenantId: req.tenantId }).lean(),
      WorkType.findOne({ _id: cell.workTypeId, tenantId: req.tenantId }).lean(),
      Project.findOne({ _id: cell.projectId, tenantId: req.tenantId }).select('name blockName').lean(),
    ]);

    const etapReady = await filterNaryadByClosedEtap(req.tenantId, [{
      apartmentId: cell.apartmentId,
      workTypeId: workType,
    }]);
    if (!etapReady.length) {
      return error(res, 'Аввал шу хонадондаги бутун этапни ёпинг', 400);
    }

    const result = await writeNaryadLabor({
      tenantId: req.tenantId,
      user: req.user,
      cell,
      qty,
      apartment,
      workType,
      project,
    });

    return success(res, {
      _id: result.cell._id,
      naryadQty: result.cell.naryadQty,
      naryadUnit: result.cell.naryadUnit,
      naryadAt: result.cell.naryadAt,
      amount: result.amount,
      unitPrice: result.unitPrice,
      expenseId: result.expense?._id,
      payrollId: result.payroll?._id || null,
      payrollSkipped: !result.payroll,
    }, result.alreadyMeasured
      ? 'Бу иш аввал ўлчанган — навбатдан олинди'
      : result.payroll
      ? 'Ўлчов сақланди — меҳнат ва маош ёзилди'
      : 'Ўлчов сақланди — сметада нарх йўқ, маош ёзилмади');
  } catch (err) {
    if (err.status) return error(res, err.message, err.status);
    next(err);
  }
});

router.post('/naryad/:cellId/return', authorize(...NARYAD_ROLES), async (req, res, next) => {
  try {
    const cell = await WorkJournalCell.findOne({ _id: req.params.cellId, tenantId: req.tenantId });
    if (!cell) return notFound(res, 'Ёпилган иш топилмади');
    if (!canAccessBlock(req.user, cell.projectId)) return forbidden(res, 'Бу блокка рухсат йўқ');

    const result = await returnNaryadLabor({ tenantId: req.tenantId, cell });
    return success(res, {
      _id: result.cell._id,
      naryadAt: result.cell.naryadAt,
      payrollDeleted: result.payrollDeleted,
      expenseDeleted: result.expenseDeleted,
    }, 'Ўлчов бекор қилинди — қатор яна нарядга қайтди');
  } catch (err) {
    if (err.status) return error(res, err.message, err.status);
    next(err);
  }
});

module.exports = router;
