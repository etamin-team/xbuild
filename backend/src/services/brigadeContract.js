const BrigadeContract = require('../models/BrigadeContract');
const WorkJournalCell = require('../models/WorkJournalCell');
const WorkJournalZoneAssign = require('../models/WorkJournalZoneAssign');
const WorkType = require('../models/WorkType');
const Apartment = require('../models/Apartment');
const User = require('../models/User');

function personName(user) {
  if (!user) return '';
  return `${user.firstName || ''} ${user.lastName || ''}`.trim();
}

function asId(value) {
  if (!value) return null;
  if (typeof value === 'object' && value._id) return value._id;
  return value;
}

function workMatch({ tenantId, projectId, workTypeId, apartmentId, corridorFloor }) {
  const filter = { tenantId, projectId, workTypeId };
  if (corridorFloor != null && Number.isFinite(Number(corridorFloor))) {
    filter.corridorFloor = Number(corridorFloor);
  } else {
    filter.apartmentId = apartmentId;
  }
  return filter;
}

async function findByWork(tenantId, { cellId, projectId, workTypeId, apartmentId, corridorFloor }) {
  if (cellId) {
    const byCell = await BrigadeContract.findOne({ tenantId, cellId });
    if (byCell) return byCell;
  }
  return BrigadeContract.findOne(workMatch({
    tenantId,
    projectId,
    workTypeId,
    apartmentId,
    corridorFloor,
  }));
}

async function findCellForWork({ tenantId, projectId, workTypeId, apartmentId, corridorFloor }) {
  if (corridorFloor != null && Number.isFinite(Number(corridorFloor))) {
    return WorkJournalCell.findOne({
      tenantId,
      projectId,
      workTypeId,
      corridorFloor: Number(corridorFloor),
    });
  }
  if (apartmentId) {
    return WorkJournalCell.findOne({ tenantId, apartmentId, workTypeId });
  }
  return null;
}

async function resolveUstaName({ tenantId, projectId, zone, floorNumber }) {
  const floor = zone === 'koridor' ? null : floorNumber;
  const assign = await WorkJournalZoneAssign.findOne({
    tenantId,
    projectId,
    zone: zone || 'ichki',
    floorNumber: floor,
  }).populate('seniorUstaId', 'firstName lastName').lean();
  const fromFloor = personName(assign?.seniorUstaId);
  if (fromFloor) return fromFloor;

  const usta = await User.findOne({
    tenantId,
    role: 'usta',
    isActive: true,
    assignedBlocks: projectId,
  }).select('firstName lastName').lean();
  return personName(usta);
}

function applyHard(doc, { qty, unit, userId, ustaName, cellId, floorNumber }) {
  doc.hardQty = qty;
  doc.hardAt = new Date();
  doc.hardBy = userId || null;
  if (unit) doc.unit = unit;
  if (ustaName) doc.ustaName = ustaName;
  if (cellId) doc.cellId = cellId;
  if (floorNumber != null) doc.floorNumber = floorNumber;
}

async function stampHardFromNaryad({ tenantId, cell, qty, unit, userId, ustaName }) {
  const projectId = asId(cell.projectId);
  const workTypeId = asId(cell.workTypeId);
  const apartmentId = asId(cell.apartmentId);
  const corridorFloor = cell.corridorFloor ?? null;
  const floorNumber = cell.floorNumber ?? cell.corridorFloor ?? null;

  let doc = await findByWork(tenantId, {
    cellId: cell._id,
    projectId,
    workTypeId,
    apartmentId,
    corridorFloor,
  });

  if (!doc) {
    doc = new BrigadeContract({
      tenantId,
      projectId,
      cellId: cell._id,
      apartmentId: apartmentId || undefined,
      workTypeId,
      corridorFloor: corridorFloor == null ? undefined : corridorFloor,
      floorNumber,
      unit: unit || 'м²',
      ustaName: ustaName || '',
    });
  }

  applyHard(doc, {
    qty,
    unit: unit || doc.unit,
    userId,
    ustaName,
    cellId: cell._id,
    floorNumber,
  });
  await doc.save();
  return doc;
}

async function clearHardFromNaryad({ tenantId, cell }) {
  const doc = await BrigadeContract.findOne({ tenantId, cellId: cell._id });
  if (!doc) return null;
  doc.hardQty = null;
  doc.hardAt = null;
  doc.hardBy = null;
  const hasDraft = doc.draftQty != null && Number(doc.draftQty) > 0;
  if (!hasDraft) {
    await doc.deleteOne();
    return null;
  }
  await doc.save();
  return doc;
}

async function upsertDraft({
  tenantId,
  userId,
  projectId,
  workTypeId,
  apartmentId,
  corridorFloor,
  draftQty,
  unit,
  notes,
}) {
  const qty = Number(draftQty);
  if (!Number.isFinite(qty) || qty <= 0) {
    const err = new Error('Черновик ҳажми 0 дан катта бўлиши керак');
    err.status = 400;
    throw err;
  }

  const workType = await WorkType.findOne({ _id: workTypeId, tenantId, isActive: true }).lean();
  if (!workType) {
    const err = new Error('Иш тури топилмади');
    err.status = 404;
    throw err;
  }

  const zone = workType.zone || 'ichki';
  let apt = null;
  let floorNumber = null;
  let corridor = null;

  if (zone === 'koridor') {
    corridor = Number(corridorFloor);
    if (!Number.isFinite(corridor)) {
      const err = new Error('Коридор учун қават керак');
      err.status = 400;
      throw err;
    }
    floorNumber = corridor;
  } else {
    apt = await Apartment.findOne({ _id: apartmentId, tenantId, projectId }).lean();
    if (!apt) {
      const err = new Error('Хонадон топилмади');
      err.status = 404;
      throw err;
    }
    floorNumber = apt.floor;
  }

  const cell = await findCellForWork({
    tenantId,
    projectId,
    workTypeId,
    apartmentId: apt?._id,
    corridorFloor: corridor,
  });

  let doc = await findByWork(tenantId, {
    cellId: cell?._id,
    projectId,
    workTypeId,
    apartmentId: apt?._id,
    corridorFloor: corridor,
  });

  if (!doc) {
    doc = new BrigadeContract({
      tenantId,
      projectId,
      workTypeId,
      apartmentId: apt?._id,
      corridorFloor: corridor == null ? undefined : corridor,
      floorNumber,
      createdBy: userId,
    });
  }

  const ustaName = await resolveUstaName({
    tenantId,
    projectId,
    zone,
    floorNumber,
  });

  doc.unit = String(unit || workType.unit || doc.unit || 'м²').trim() || 'м²';
  doc.draftQty = qty;
  doc.draftAt = new Date();
  doc.draftBy = userId;
  doc.ustaName = ustaName || doc.ustaName || '';
  doc.floorNumber = floorNumber;
  if (notes != null) doc.notes = String(notes).trim();
  if (cell?._id) {
    doc.cellId = cell._id;
    if (cell.naryadQty != null && cell.naryadAt) {
      applyHard(doc, {
        qty: cell.naryadQty,
        unit: cell.naryadUnit || doc.unit,
        userId: cell.naryadBy,
        ustaName: doc.ustaName,
        cellId: cell._id,
        floorNumber,
      });
      doc.hardAt = cell.naryadAt;
    }
  }

  await doc.save();
  return doc;
}

function contractStatus(doc) {
  const hasDraft = doc.draftQty != null && Number(doc.draftQty) > 0;
  const hasHard = doc.hardQty != null && Number(doc.hardQty) > 0;
  if (hasDraft && hasHard) return 'both';
  if (hasHard) return 'hard';
  if (hasDraft) return 'draft';
  return 'empty';
}

module.exports = {
  personName,
  findByWork,
  findCellForWork,
  resolveUstaName,
  stampHardFromNaryad,
  clearHardFromNaryad,
  upsertDraft,
  contractStatus,
};
