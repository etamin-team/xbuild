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
const { assignedBlockIds, canAccessBlock, isBlockScopedRole, inJournalPicker } = require('../utils/blockScope');
const { ustaBelongsToBlock } = require('../services/syncUstaJournal');
const {
  writeNaryadLabor, returnNaryadLabor, previewRatesForCells, collectMehnatOptions, normalizeName, isJournalMehnatUnit,
} = require('../services/naryadLabor');
const StageExpense = require('../models/StageExpense');
const BuxgalteriyaPayroll = require('../models/BuxgalteriyaPayroll');
const WorkJournalEtap = require('../models/WorkJournalEtap');
const WorkJournalZoneAssign = require('../models/WorkJournalZoneAssign');
const BrigadeContract = require('../models/BrigadeContract');
const { hasDraftUstaContract, listContractedUstaIds, bindUstaToBlock } = require('../services/brigadeContract');
const Sale = require('../models/Sale');
const Stage = require('../models/Stage');
const { success, created, error, forbidden, notFound } = require('../utils/response');
const { listProjectFloorNumbers, computeUndergroundCount } = require('../utils/floors');
const { sequenceFrom, shiftAptNumber, aptSortKey } = require('../utils/aptNumber');
const { stageTypeLabelOf } = require('../utils/stageLabels');

router.use(authenticate);

const VIEW_ROLES = ['admin', 'super_admin', 'foreman', 'usta', 'quality_inspector'];
const MANAGE_TYPE_ROLES = ['admin', 'super_admin', 'foreman'];
const ASSIGN_ROW_ROLES = ['admin', 'super_admin', 'foreman'];
const CLOSE_ROLES = ['admin', 'super_admin', 'quality_inspector'];
const NARYAD_ROLES = ['admin', 'super_admin', 'naryadchik', 'foreman'];
const JOURNAL_ZONES = ['ichki', 'tashqi', 'koridor'];

function parseZone(value) {
  const z = String(value || 'ichki').trim();
  return JOURNAL_ZONES.includes(z) ? z : 'ichki';
}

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

function zoneOfType(t) {
  return parseZone(t?.zone);
}

function groupZoneKey(t) {
  return `${t?.groupName || 'Бошқа'}::${zoneOfType(t)}`;
}

function cellPayload(cell) {
  if (!cell) return null;
  return {
    _id: cell._id,
    ustaPercent: cell.ustaPercent,
    inspectorPercent: cell.inspectorPercent,
    closedAt: cell.closedAt,
    closedBy: cell.closedBy,
    naryadAt: cell.naryadAt,
    naryadQty: cell.naryadQty,
    percentChangedAt: cell.percentChangedAt || null,
    corridorFloor: cell.corridorFloor ?? null,
    floorNumber: cell.floorNumber ?? null,
  };
}

function assignPayload(doc) {
  if (!doc) return { seniorUsta: null, inspector: null };
  return {
    seniorUsta: personPayload(doc.seniorUstaId),
    inspector: personPayload(doc.inspectorId),
  };
}

function naryadScopeKey(cell) {
  const typeId = String(cell.workTypeId?._id || cell.workTypeId);
  const aptId = cell.apartmentId?._id || cell.apartmentId;
  if (aptId) return `a:${aptId}:${typeId}`;
  const projectId = cell.projectId?._id || cell.projectId;
  const floor = cell.corridorFloor ?? cell.floorNumber;
  return `c:${projectId}:${floor}:${typeId}`;
}

async function findStageAssign(tenantId, projectId, stageId, floorNumber) {
  return WorkJournalZoneAssign.findOne({
    tenantId,
    projectId,
    stageId,
    floorNumber,
  })
    .populate('seniorUstaId', 'firstName lastName role')
    .populate('inspectorId', 'firstName lastName role');
}

async function loadStageFloorPeople(tenantId, projectId, stageId, floorNumber) {
  const assign = await WorkJournalZoneAssign.findOne({
    tenantId,
    projectId,
    stageId,
    floorNumber,
  }).lean();
  if (assign && (assign.seniorUstaId || assign.inspectorId)) {
    return { seniorUstaId: assign.seniorUstaId, inspectorId: assign.inspectorId, source: 'stage' };
  }
  const apt = await Apartment.findOne({ tenantId, projectId, floor: floorNumber }).select('_id').lean();
  if (apt) {
    const row = await WorkJournalRow.findOne({ tenantId, apartmentId: apt._id }).lean();
    if (row) return { seniorUstaId: row.seniorUstaId, inspectorId: row.inspectorId, source: 'row' };
  }
  return { seniorUstaId: null, inspectorId: null, source: null };
}

async function findZoneAssign(tenantId, projectId, zone, floorNumber) {
  const filter = { tenantId, projectId, zone, stageId: null };
  if (zone === 'koridor') filter.floorNumber = null;
  else filter.floorNumber = floorNumber;
  return WorkJournalZoneAssign.findOne(filter)
    .populate('seniorUstaId', 'firstName lastName role')
    .populate('inspectorId', 'firstName lastName role');
}

async function loadFloorPeople(tenantId, projectId, zone, floorNumber) {
  const assign = await WorkJournalZoneAssign.findOne({
    tenantId,
    projectId,
    zone,
    stageId: null,
    floorNumber: zone === 'koridor' ? null : floorNumber,
  }).lean();
  if (assign && (assign.seniorUstaId || assign.inspectorId)) {
    return { seniorUstaId: assign.seniorUstaId, inspectorId: assign.inspectorId, source: 'zone' };
  }
  if (zone === 'ichki') {
    const apt = await Apartment.findOne({ tenantId, projectId, floor: floorNumber }).select('_id').lean();
    if (apt) {
      const row = await WorkJournalRow.findOne({ tenantId, apartmentId: apt._id }).lean();
      if (row) return { seniorUstaId: row.seniorUstaId, inspectorId: row.inspectorId, source: 'row' };
    }
  }
  return { seniorUstaId: null, inspectorId: null, source: null };
}

async function blockHasAssignedUsta(tenantId, projectId) {
  const n = await User.countDocuments({
    tenantId,
    isActive: true,
    role: 'usta',
    assignedBlocks: projectId,
  });
  return n > 0;
}

async function assertZoneAssignment(req, { projectId, zone, floorNumber, field }) {
  const role = req.user.role;
  if (['admin', 'super_admin', 'foreman'].includes(role)) return null;
  const people = await loadFloorPeople(req.tenantId, projectId, zone, floorNumber);
  if (role === 'usta' && field === 'usta') {
    if (!inJournalPicker(req.user, projectId)) {
      return 'Бу блокка уста бириктирилмаган';
    }
  }
  if (role === 'quality_inspector' && field === 'inspector') {
    if (userIdOf(people.inspectorId) !== String(req.user._id)) {
      return 'Аввал шу қаватга назоратчини бириктиринг';
    }
  }
  return null;
}

async function assertStageAssignment(req, { projectId, stageId, floorNumber, field }) {
  const role = req.user.role;
  if (['admin', 'super_admin', 'foreman'].includes(role)) return null;
  const people = await loadStageFloorPeople(req.tenantId, projectId, stageId, floorNumber);
  if (role === 'usta' && field === 'usta') {
    if (!inJournalPicker(req.user, projectId)) {
      return 'Бу блокка уста бириктирилмаган';
    }
  }
  if (role === 'quality_inspector' && field === 'inspector') {
    if (userIdOf(people.inspectorId) !== String(req.user._id)) {
      return 'Аввал шу қаватга назоратчини бириктиринг';
    }
  }
  return null;
}

async function filterNaryadByClosedEtap(tenantId, items) {
  if (!items.length) return items;
  const types = await WorkType.find({ tenantId, isActive: true }).select('_id groupName zone').lean();
  const idsByGroupZone = new Map();
  for (const t of types) {
    const key = groupZoneKey(t);
    if (!idsByGroupZone.has(key)) idsByGroupZone.set(key, []);
    idsByGroupZone.get(key).push(String(t._id));
  }
  const aptIds = [...new Set(items.map((c) => String(c.apartmentId?._id || c.apartmentId)).filter(Boolean))];
  const projectIds = [...new Set(items.map((c) => String(c.projectId?._id || c.projectId)).filter(Boolean))];
  const or = [];
  if (aptIds.length) or.push({ apartmentId: { $in: aptIds } });
  if (projectIds.length) or.push({ projectId: { $in: projectIds }, corridorFloor: { $type: 'number' } });
  const allCells = or.length
    ? await WorkJournalCell.find({ tenantId, $or: or }).select('apartmentId projectId corridorFloor workTypeId closedAt').lean()
    : [];
  const closed = new Set(
    allCells.filter((c) => c.closedAt).map((c) => naryadScopeKey(c)),
  );
  return items.filter((c) => {
    const key = groupZoneKey(c.workTypeId);
    const typeIds = idsByGroupZone.get(key) || [String(c.workTypeId?._id || c.workTypeId)];
    const projectId = c.projectId?._id || c.projectId;
    const aptId = c.apartmentId?._id || c.apartmentId;
    const floor = c.corridorFloor ?? c.floorNumber;
    return typeIds.every((id) => {
      if (aptId) return closed.has(`a:${aptId}:${id}`);
      return closed.has(`c:${projectId}:${floor}:${id}`);
    });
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
  if (!Number.isFinite(n)) return undefined;
  const r = Math.round(n);
  if (r < 0 || r > 100) return undefined;
  return r;
}

let cellIndexReady = false;
async function ensureCellIndexes() {
  if (cellIndexReady) return;
  const drop = [
    'tenantId_1_apartmentId_1_workTypeId_1',
    'tenantId_1_projectId_1_corridorFloor_1_workTypeId_1',
  ];
  for (const name of drop) {
    try { await WorkJournalCell.collection.dropIndex(name); } catch (_) { /* ok */ }
  }
  await WorkJournalCell.syncIndexes();
  try { await WorkJournalZoneAssign.syncIndexes(); } catch (_) { /* ok */ }
  cellIndexReady = true;
}

let typeIndexReady = false;
async function ensureTypeIndexes() {
  if (typeIndexReady) return;
  try {
    await WorkType.collection.dropIndex('tenantId_1_name_1_groupName_1');
  } catch (_) { /* already migrated */ }
  await WorkType.updateMany(
    { $or: [{ zone: { $exists: false } }, { zone: null }, { zone: '' }] },
    { $set: { zone: 'ichki' } },
  );
  await WorkType.syncIndexes();
  typeIndexReady = true;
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

    await ensureTypeIndexes();
    const zone = parseZone(req.body.zone);
    const max = await WorkType.findOne({ tenantId: req.tenantId }).sort({ sortOrder: -1 }).select('sortOrder').lean();
    const doc = await WorkType.create({
      tenantId: req.tenantId,
      name: picked?.name || name,
      groupName: etap.name,
      zone,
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

const MAX_PER_FLOOR = 50;
const MAX_CREATE = 400;
const DEFAULT_AREA = 50;

async function livingFloors(project, tenantId) {
  // Include underground (podval / parking) so bulk-add and corridor cover −N…−1 too.
  // Match floor-smeta: max(project config, deepest apartment basement).
  const underground = await computeUndergroundCount({
    tenantId,
    projectId: project._id,
    basementFloors: project.basementFloors,
    podvalFloors: project.podvalFloors,
    parkingFloors: project.parkingFloors,
  });
  const above = Math.max(0, Math.floor(Number(project.floors) || 0));
  const nums = [];
  for (let i = underground; i >= 1; i -= 1) nums.push(-i);
  for (let i = 1; i <= above; i += 1) nums.push(i);
  if (nums.length) return nums;
  return listProjectFloorNumbers(project);
}

async function rewriteApartmentNumbers(tenantId, planned) {
  const stamp = Date.now();
  for (let i = 0; i < planned.length; i += 1) {
    await Apartment.updateOne(
      { _id: planned[i].id, tenantId },
      { $set: { number: `__tmp_${stamp}_${i}` } },
    );
  }
  for (const row of planned) {
    await Apartment.updateOne(
      { _id: row.id, tenantId },
      { $set: { number: row.to } },
    );
  }
}

router.post('/apartments', authorize(...MANAGE_TYPE_ROLES), async (req, res, next) => {
  try {
    const projectId = req.body.projectId;
    const mode = String(req.body.mode || 'all') === 'floors' ? 'floors' : 'all';
    if (!projectId) return error(res, 'Блокни танланг', 400);
    const loaded = await loadBlock(req, projectId);
    if (loaded.err) return error(res, loaded.err, loaded.status || 400);

    const floors = await livingFloors(loaded.project, req.tenantId);
    if (!floors.length) return error(res, 'Аввал объектга қават сонини қўйинг', 400);

    const plans = [];
    if (mode === 'all') {
      const count = Math.floor(Number(req.body.countPerFloor) || 0);
      if (count < 1 || count > MAX_PER_FLOOR) {
        return error(res, `Қаватда 1…${MAX_PER_FLOOR} хонадон бўлсин`, 400);
      }
      const seq = sequenceFrom(req.body.start || '1', count * floors.length);
      let idx = 0;
      for (const floor of floors) {
        plans.push({ floor, numbers: seq.slice(idx, idx + count) });
        idx += count;
      }
    } else {
      const rows = Array.isArray(req.body.floors) ? req.body.floors : [];
      const byFloor = new Map(rows.map((row) => [Number(row.floor), row]));
      for (const floor of floors) {
        const row = byFloor.get(floor);
        const count = Math.floor(Number(row?.count) || 0);
        if (!count) continue;
        if (count > MAX_PER_FLOOR) {
          return error(res, `Қаватда кўпи билан ${MAX_PER_FLOOR} хонадон`, 400);
        }
        plans.push({ floor, numbers: sequenceFrom(row.start || '1', count) });
      }
    }

    const toCreate = plans.flatMap((plan) => plan.numbers.map((number, i) => ({
      floor: plan.floor,
      number,
      position: i + 1,
    })));
    if (!toCreate.length) return error(res, 'Нечта хонадон қўшишни ёзинг', 400);
    if (toCreate.length > MAX_CREATE) {
      return error(res, `Бир мартада ${MAX_CREATE} дан кўп қўшиб бўлмайди`, 400);
    }

    const existing = await Apartment.find({
      tenantId: req.tenantId,
      projectId: loaded.project._id,
    }).select('number').lean();
    const taken = new Set(existing.map((a) => String(a.number)));
    const clash = toCreate.find((row) => taken.has(String(row.number)));
    if (clash) return error(res, `Рақам банд: ${clash.number}`, 409);
    const unique = new Set(toCreate.map((row) => String(row.number)));
    if (unique.size !== toCreate.length) return error(res, 'Янги рақамлар ўзаро тўқнашади', 409);

    const docs = toCreate.map((row) => ({
      tenantId: req.tenantId,
      projectId: loaded.project._id,
      number: row.number,
      floor: row.floor,
      entrance: 1,
      rooms: 1,
      area: DEFAULT_AREA,
      pricePerSqm: 0,
      totalPrice: 0,
      status: 'available',
      unitType: 'apartment',
      position: row.position,
      createdBy: req.user._id,
    }));
    await Apartment.insertMany(docs);
    const total = await Apartment.countDocuments({
      tenantId: req.tenantId,
      projectId: loaded.project._id,
      unitType: { $ne: 'parking' },
    });
    await Project.updateOne({ _id: loaded.project._id }, { $set: { apartments: total } });
    return created(res, { count: docs.length, items: toCreate }, `${docs.length} хонадон қўшилди`);
  } catch (err) {
    if (err.code === 11000) return error(res, 'Рақам банд', 409);
    next(err);
  }
});

router.post('/apartments/renumber', authorize(...MANAGE_TYPE_ROLES), async (req, res, next) => {
  try {
    const projectId = req.body.projectId;
    const floorFrom = Number(req.body.floorFrom);
    const floorTo = Number(req.body.floorTo);
    const start = String(req.body.start || '').trim();
    const delta = Number(req.body.delta);
    if (!projectId) return error(res, 'Блокни танланг', 400);
    if (!Number.isFinite(floorFrom) || !Number.isFinite(floorTo) || floorFrom > floorTo) {
      return error(res, 'Қават оралиғи нотўғри', 400);
    }
    const loaded = await loadBlock(req, projectId);
    if (loaded.err) return error(res, loaded.err, loaded.status || 400);

    const apts = await Apartment.find({
      tenantId: req.tenantId,
      projectId: loaded.project._id,
      floor: { $gte: floorFrom, $lte: floorTo },
      unitType: { $ne: 'parking' },
    }).lean();
    if (!apts.length) return error(res, 'Бу қаватларда хонадон йўқ', 404);

    apts.sort((a, b) => {
      if (a.floor !== b.floor) return a.floor - b.floor;
      const ka = aptSortKey(a.number);
      const kb = aptSortKey(b.number);
      if (ka[0] !== kb[0]) return ka[0] - kb[0];
      return String(a.number).localeCompare(String(b.number));
    });

    const planned = [];
    if (start) {
      const seq = sequenceFrom(start, apts.length);
      for (let i = 0; i < apts.length; i += 1) {
        planned.push({ id: apts[i]._id, from: apts[i].number, to: seq[i], floor: apts[i].floor });
      }
    } else {
      if (!Number.isInteger(delta) || delta === 0) {
        return error(res, 'Силжиш бутун сон ва 0 бўлмаслиги керак', 400);
      }
      for (const apt of apts) {
        const next = shiftAptNumber(apt.number, delta);
        if (!next) return error(res, `Рақамни силжитиб бўлмайди: ${apt.number}`, 400);
        planned.push({ id: apt._id, from: apt.number, to: next, floor: apt.floor });
      }
    }

    const nextNums = planned.map((p) => p.to);
    if (new Set(nextNums).size !== nextNums.length) {
      return error(res, 'Янги рақамлар ўзаро тўқнашади', 409);
    }
    const others = await Apartment.find({
      tenantId: req.tenantId,
      projectId: loaded.project._id,
      _id: { $nin: planned.map((p) => p.id) },
      number: { $in: nextNums },
    }).select('number').lean();
    if (others.length) {
      return error(res, `Рақам банд: ${others.map((o) => o.number).join(', ')}`, 409);
    }

    await rewriteApartmentNumbers(req.tenantId, planned);
    return success(res, {
      count: planned.length,
      floorFrom,
      floorTo,
      items: planned,
    }, `${planned.length} хонадон рақами ўзгартирилди`);
  } catch (err) { next(err); }
});

router.delete('/apartments/:id', authorize(...MANAGE_TYPE_ROLES), async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return error(res, 'Нотўғри хонадон', 400);
    const apt = await Apartment.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!apt) return notFound(res, 'Хонадон топилмади');
    if (!canAccessBlock(req.user, apt.projectId)) return forbidden(res, 'Бу блокка рухсат йўқ');

    if (apt.saleId || ['sold', 'reserved'].includes(apt.status)) {
      return error(res, 'Сотилган ёки банд хонадонни журналдан ўчириб бўлмайди', 409);
    }
    const sale = await Sale.findOne({
      tenantId: req.tenantId,
      apartmentId: apt._id,
      status: { $ne: 'cancelled' },
    }).select('_id').lean();
    if (sale) return error(res, 'Сотилган хонадонни журналдан ўчириб бўлмайди', 409);

    const cells = await WorkJournalCell.find({ tenantId: req.tenantId, apartmentId: apt._id });
    const naryadIds = cells.filter((c) => c.naryadAt).map((c) => c._id);
    if (naryadIds.length) {
      const paid = await BuxgalteriyaPayroll.findOne({
        tenantId: req.tenantId,
        naryadCellId: { $in: naryadIds },
        status: 'paid',
      }).select('_id').lean();
      if (paid) return error(res, 'Бухгалтер тўлаб бўлган — хонадонни ўчириб бўлмайди', 409);
    }
    for (const cell of cells) {
      if (cell.naryadAt) {
        await returnNaryadLabor({ tenantId: req.tenantId, cell });
      }
    }

    await WorkJournalCell.deleteMany({ tenantId: req.tenantId, apartmentId: apt._id });
    await WorkJournalRow.deleteMany({ tenantId: req.tenantId, apartmentId: apt._id });
    await BrigadeContract.deleteMany({ tenantId: req.tenantId, apartmentId: apt._id });
    await Apartment.deleteOne({ _id: apt._id, tenantId: req.tenantId });

    const total = await Apartment.countDocuments({
      tenantId: req.tenantId,
      projectId: apt.projectId,
      unitType: { $ne: 'parking' },
    });
    await Project.updateOne({ _id: apt.projectId }, { $set: { apartments: total } });

    return success(res, { _id: apt._id, number: apt.number }, `Хонадон ${apt.number} ўчирилди`);
  } catch (err) {
    if (err.status) return error(res, err.message, err.status);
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
    await ensureCellIndexes();
    await ensureTypeIndexes();

    const stages = await Stage.find({ tenantId: req.tenantId, projectId })
      .select('name type customTypeName floorNumber order status')
      .sort({ order: 1, createdAt: 1 })
      .lean();
    const stagePayload = stages.map((s) => ({
      _id: s._id,
      name: s.name,
      type: s.type,
      customTypeName: s.customTypeName || '',
      typeLabel: stageTypeLabelOf(s),
      floorNumber: s.floorNumber,
      order: s.order,
      status: s.status,
    }));

    let stageId = req.query.stageId ? String(req.query.stageId) : '';
    if (!stageId && stages.length) stageId = String(stages[0]._id);
    const stage = stages.find((s) => String(s._id) === stageId) || null;

    if (!stage) {
      return success(res, {
        stageId: null,
        stage: null,
        stages: stagePayload,
        project: {
          _id: loaded.project._id,
          name: loaded.project.name,
          blockName: loaded.project.blockName,
          floors: loaded.project.floors,
          podvalFloors: loaded.project.podvalFloors,
          parkingFloors: loaded.project.parkingFloors,
          basementFloors: loaded.project.basementFloors,
        },
        etaps: [],
        workTypes: [],
        apartments: [],
        cells: {},
        rows: {},
        floorAssigns: {},
        people: { ustas: [], inspectors: [] },
        emptyReason: 'no_stages',
      });
    }

    const [allTypes, apartmentsRaw, cells, rows, stageAssigns, people, etaps, contractedUstaIds] = await Promise.all([
      WorkType.find({ tenantId: req.tenantId, isActive: true }).sort({ sortOrder: 1, name: 1 }).lean(),
      Apartment.find({ tenantId: req.tenantId, projectId }).select('number floor entrance area').lean(),
      WorkJournalCell.find({ tenantId: req.tenantId, projectId, stageId: stage._id }).lean(),
      WorkJournalRow.find({ tenantId: req.tenantId, projectId })
        .populate('seniorUstaId', 'firstName lastName role')
        .populate('inspectorId', 'firstName lastName role')
        .lean(),
      WorkJournalZoneAssign.find({ tenantId: req.tenantId, projectId, stageId: stage._id })
        .populate('seniorUstaId', 'firstName lastName role')
        .populate('inspectorId', 'firstName lastName role')
        .lean(),
      User.find({
        tenantId: req.tenantId,
        isActive: true,
        role: { $in: ['usta', 'quality_inspector'] },
      }).select('firstName lastName role assignedBlocks').lean(),
      WorkJournalEtap.find({ tenantId: req.tenantId }).sort({ sortOrder: 1, name: 1 }).lean(),
      listContractedUstaIds(req.tenantId, projectId),
    ]);

    let apartments = apartmentsRaw.slice().sort((a, b) => {
      if (a.floor !== b.floor) return a.floor - b.floor;
      const ka = aptSortKey(a.number);
      const kb = aptSortKey(b.number);
      if (ka[0] !== kb[0]) return ka[0] - kb[0];
      if (ka[1] !== kb[1]) return String(ka[1]).localeCompare(String(kb[1]));
      return String(ka[2]).localeCompare(String(kb[2]));
    });

    // Floor-bound stage → only that floor; umumiy → all living + underground.
    if (stage.floorNumber != null && stage.floorNumber !== '') {
      const fn = Number(stage.floorNumber);
      apartments = apartments.filter((a) => Number(a.floor) === fn);
    }

    const workTypes = allTypes;
    const typeIds = new Set(workTypes.map((t) => String(t._id)));

    const cellMap = {};
    for (const cell of cells) {
      if (!typeIds.has(String(cell.workTypeId))) continue;
      if (cell.apartmentId) {
        cellMap[`${cell.apartmentId}:${cell.workTypeId}`] = cellPayload(cell);
      }
    }

    const floorPeople = {};
    for (const row of stageAssigns) {
      floorPeople[String(row.floorNumber)] = assignPayload(row);
    }

    const rowMap = {};
    for (const row of rows) {
      rowMap[String(row.apartmentId)] = assignPayload(row);
    }

    const assignForFloor = (floor) => {
      if (floorPeople[String(floor)]) return floorPeople[String(floor)];
      const apt = apartments.find((a) => a.floor === floor);
      if (apt && rowMap[String(apt._id)]) return rowMap[String(apt._id)];
      return { seniorUsta: null, inspector: null };
    };

    const inBlock = (u) => inJournalPicker(u, projectId);
    const uid = String(req.user._id);
    const matchesUser = (peopleRow) => {
      if (req.user.role === 'usta') return true;
      if (req.user.role === 'quality_inspector') return userIdOf(peopleRow?.inspector) === uid;
      return true;
    };

    let visibleApts = apartments;
    if (req.user.role === 'usta') {
      if (!inJournalPicker(req.user, projectId)) visibleApts = [];
    } else if (req.user.role === 'quality_inspector') {
      visibleApts = apartments.filter((apt) => matchesUser(assignForFloor(apt.floor)));
    }

    for (const apt of visibleApts) {
      rowMap[String(apt._id)] = assignForFloor(apt.floor);
    }

    const floorAssigns = {};
    const floorsForAssign = [...new Set(visibleApts.map((a) => a.floor))];
    for (const floor of floorsForAssign) {
      floorAssigns[String(floor)] = assignForFloor(floor);
    }

    const contracted = new Set(contractedUstaIds);
    const ustas = people
      .filter((u) => u.role === 'usta' && inBlock(u) && contracted.has(String(u._id)))
      .map(personPayload);
    const inspectors = people.filter((u) => u.role === 'quality_inspector' && inBlock(u)).map(personPayload);
    const mergePerson = (list, person) => {
      if (!person?._id) return;
      if (!list.some((u) => String(u._id) === String(person._id))) list.push(person);
    };
    for (const assign of Object.values(floorAssigns)) {
      mergePerson(ustas, assign.seniorUsta);
      mergePerson(inspectors, assign.inspector);
    }

    return success(res, {
      stageId: String(stage._id),
      stage: stagePayload.find((s) => String(s._id) === String(stage._id)),
      stages: stagePayload,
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
      floorAssigns,
      people: { ustas, inspectors },
      ustaContractRequired: true,
    });
  } catch (err) { next(err); }
});

async function assertAssignable(tenantId, projectId, userId, expectedRole) {
  if (!userId) return null;
  const u = await User.findOne({ _id: userId, tenantId, isActive: true })
    .select('firstName lastName role assignedBlocks')
    .lean();
  if (!u) return 'Фойдаланувчи топилмади';
  if (expectedRole && u.role !== expectedRole) return 'Нотўғри рол';
  if (u.role === 'usta') {
    const ok = await hasDraftUstaContract(tenantId, projectId, userId);
    if (!ok) {
      return 'Аввал бухгалтерияда уста билан шартнома (черновик) тузинг, кейин қаватга бириктиринг';
    }
    if (!ustaBelongsToBlock(u, projectId)) {
      await bindUstaToBlock(tenantId, u, projectId);
    }
  }
  if (u.role === 'quality_inspector' && !inJournalPicker(u, projectId)) {
    return 'Бу назоратчи бу блокка бириктирилмаган';
  }
  return null;
}

router.patch('/rows', authorize(...ASSIGN_ROW_ROLES), async (req, res, next) => {
  try {
    const { projectId, apartmentId, seniorUstaId, inspectorId } = req.body;
    const loaded = await loadBlock(req, projectId);
    if (loaded.err) return error(res, loaded.err, loaded.status || 400);
    const apt = await Apartment.findOne({ _id: apartmentId, tenantId: req.tenantId, projectId });
    if (!apt) return error(res, 'Хонадон топилмади', 404);
    if (seniorUstaId) {
      const currentRow = await WorkJournalRow.findOne({ tenantId: req.tenantId, apartmentId }).select('seniorUstaId').lean();
      if (String(seniorUstaId) !== String(currentRow?.seniorUstaId || '')) {
        const msg = await assertAssignable(req.tenantId, projectId, seniorUstaId, 'usta');
        if (msg) return error(res, msg, 400);
      }
    }
    if (inspectorId) {
      const msg = await assertAssignable(req.tenantId, projectId, inspectorId, 'quality_inspector');
      if (msg) return error(res, msg, 400);
    }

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
    const { projectId, seniorUstaId, inspectorId, stageId } = req.body;
    const loaded = await loadBlock(req, projectId);
    if (loaded.err) return error(res, loaded.err, loaded.status || 400);
    if (!stageId) return error(res, 'Босқични танланг', 400);

    const stage = await Stage.findOne({ _id: stageId, tenantId: req.tenantId, projectId }).lean();
    if (!stage) return error(res, 'Босқич топилмади', 404);

    const hasUsta = Object.prototype.hasOwnProperty.call(req.body, 'seniorUstaId');
    const hasInspector = Object.prototype.hasOwnProperty.call(req.body, 'inspectorId');
    if (!hasUsta && !hasInspector) return error(res, 'Уста ёки назоратчи керак', 400);

    const floor = Number(req.body.floorNumber);
    if (!Number.isFinite(floor)) return error(res, 'Қават керак', 400);

    const apts = await Apartment.find({ tenantId: req.tenantId, projectId, floor }).select('_id').lean();
    if (!apts.length) return error(res, 'Бу қаватда хонадон йўқ', 404);

    const current = await WorkJournalZoneAssign.findOne({
      tenantId: req.tenantId, projectId, stageId: stage._id, floorNumber: floor,
    }).lean();
    if (hasUsta && seniorUstaId && String(seniorUstaId) !== String(current?.seniorUstaId || '')) {
      const msg = await assertAssignable(req.tenantId, projectId, seniorUstaId, 'usta');
      if (msg) return error(res, msg, 400);
    }
    if (hasInspector && inspectorId) {
      const msg = await assertAssignable(req.tenantId, projectId, inspectorId, 'quality_inspector');
      if (msg) return error(res, msg, 400);
    }
    const setAssign = {
      tenantId: req.tenantId,
      projectId,
      stageId: stage._id,
      floorNumber: floor,
    };
    if (hasUsta) setAssign.seniorUstaId = seniorUstaId || null;
    else if (current) setAssign.seniorUstaId = current.seniorUstaId;
    if (hasInspector) setAssign.inspectorId = inspectorId || null;
    else if (current) setAssign.inspectorId = current.inspectorId;

    const doc = await WorkJournalZoneAssign.findOneAndUpdate(
      { tenantId: req.tenantId, projectId, stageId: stage._id, floorNumber: floor },
      { $set: setAssign },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    )
      .populate('seniorUstaId', 'firstName lastName role')
      .populate('inspectorId', 'firstName lastName role');

    const people = assignPayload(doc);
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
      rows[String(apt._id)] = assignPayload(row);
    }

    return success(res, { stageId: String(stage._id), floor, assign: people, rows });
  } catch (err) { next(err); }
});

router.patch('/cells', authorize(...VIEW_ROLES), async (req, res, next) => {
  try {
    const { projectId, apartmentId, workTypeId, field, percent, stageId } = req.body;
    if (!['usta', 'inspector'].includes(field)) return error(res, 'field = usta | inspector', 400);
    const parsed = parsePercent(percent);
    if (parsed === undefined) return error(res, 'Фоиз 0 дан 100 гача бўлиши керак', 400);
    if (!stageId) return error(res, 'Босқични танланг', 400);

    const role = req.user.role;
    if (field === 'usta' && !['usta', 'admin', 'super_admin'].includes(role)) {
      return forbidden(res, 'Уста фоизини фақат уста қўяди');
    }
    if (field === 'inspector' && !['quality_inspector', 'admin', 'super_admin'].includes(role)) {
      return forbidden(res, 'Назоратчи фоизини фақат сифат назоратчиси қўяди');
    }

    const loaded = await loadBlock(req, projectId);
    if (loaded.err) return error(res, loaded.err, loaded.status || 400);
    const stage = await Stage.findOne({ _id: stageId, tenantId: req.tenantId, projectId }).lean();
    if (!stage) return error(res, 'Босқич топилмади', 404);
    const workType = await WorkType.findOne({ _id: workTypeId, tenantId: req.tenantId, isActive: true }).lean();
    if (!workType) return error(res, 'Иш тури топилмади', 404);

    const apt = await Apartment.findOne({ _id: apartmentId, tenantId: req.tenantId, projectId }).lean();
    if (!apt) return error(res, 'Хонадон топилмади', 404);
    const floor = apt.floor;
    const blocked = await assertStageAssignment(req, {
      projectId, stageId: stage._id, floorNumber: floor, field,
    });
    if (blocked) return forbidden(res, blocked);
    const people = await loadStageFloorPeople(req.tenantId, projectId, stage._id, floor);
    const hasUsta = userIdOf(people.seniorUstaId) || await blockHasAssignedUsta(req.tenantId, projectId);
    if (!hasUsta || !userIdOf(people.inspectorId)) {
      return error(res, 'Аввал блокка устани ва қаватга назоратчини бириктиринг', 400);
    }

    const cellFilter = {
      tenantId: req.tenantId,
      apartmentId: apt._id,
      workTypeId,
      stageId: stage._id,
    };
    const setOnInsert = {
      tenantId: req.tenantId,
      projectId,
      apartmentId: apt._id,
      workTypeId,
      stageId: stage._id,
      floorNumber: apt.floor,
    };

    let cell = await WorkJournalCell.findOne(cellFilter);
    if (cell?.closedAt) return error(res, 'Иш ёпилган — фоизни ўзгартириб бўлмайди', 409);

    const set = field === 'usta' ? { ustaPercent: parsed } : { inspectorPercent: parsed };
    set.percentChangedAt = new Date();
    cell = await WorkJournalCell.findOneAndUpdate(
      cellFilter,
      { $set: set, $setOnInsert: setOnInsert },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    );

    return success(res, cellPayload(cell));
  } catch (err) { next(err); }
});

router.post('/cells/close', authorize(...CLOSE_ROLES), async (req, res, next) => {
  try {
    if (req.user.role === 'usta') return forbidden(res, 'Уста ишни ёпа олмайди');

    const { projectId, apartmentId, workTypeId, stageId } = req.body;
    const loaded = await loadBlock(req, projectId);
    if (loaded.err) return error(res, loaded.err, loaded.status || 400);
    if (!stageId) return error(res, 'Босқични танланг', 400);

    const stage = await Stage.findOne({ _id: stageId, tenantId: req.tenantId, projectId }).lean();
    if (!stage) return error(res, 'Босқич топилмади', 404);

    const workType = await WorkType.findOne({ _id: workTypeId, tenantId: req.tenantId }).lean();
    if (!workType) return error(res, 'Иш тури топилмади', 404);

    const cell = await WorkJournalCell.findOne({
      tenantId: req.tenantId,
      apartmentId,
      workTypeId,
      stageId: stage._id,
    });
    const apartment = await Apartment.findOne({ _id: apartmentId, tenantId: req.tenantId }).lean();
    const floorNumber = apartment?.floor ?? cell?.floorNumber;

    if (!cell) return error(res, 'Аввал 100% қўйинг', 400);
    if (cell.closedAt) return error(res, 'Иш аллақачон ёпилган', 409);
    if (cell.ustaPercent !== 100 || cell.inspectorPercent !== 100) {
      return error(res, 'Ёпиш учун уста ва назоратчи ҳам 100% қўйиши керак', 400);
    }

    const rates = await previewRatesForCells(req.tenantId, [{
      _id: cell._id,
      projectId: cell.projectId,
      apartmentId: apartment,
      floorNumber,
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

    return success(res, cellPayload(cell), 'Иш ёпилди — бутун этап ёпилганда нарядчиликка ўтади');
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
      .populate('workTypeId', 'name groupName unit zone')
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
      corridorFloor: c.corridorFloor ?? null,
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
      .populate('workTypeId', 'name groupName unit zone')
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
        corridorFloor: c.corridorFloor ?? null,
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
      cell.apartmentId
        ? Apartment.findOne({ _id: cell.apartmentId, tenantId: req.tenantId }).lean()
        : null,
      WorkType.findOne({ _id: cell.workTypeId, tenantId: req.tenantId }).lean(),
      Project.findOne({ _id: cell.projectId, tenantId: req.tenantId }).select('name blockName').lean(),
    ]);

    const etapReady = await filterNaryadByClosedEtap(req.tenantId, [{
      apartmentId: cell.apartmentId,
      projectId: cell.projectId,
      corridorFloor: cell.corridorFloor,
      floorNumber: cell.floorNumber,
      workTypeId: workType,
    }]);
    if (!etapReady.length) {
      return error(res, cell.apartmentId
        ? 'Аввал шу хонадондаги бутун этапни ёпинг'
        : 'Аввал шу коридор қаватидаги бутун этапни ёпинг', 400);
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
