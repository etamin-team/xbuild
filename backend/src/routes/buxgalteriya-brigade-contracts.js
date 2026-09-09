const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const {
  requireBuxgalteriyaRead,
  requireBuxgalteriyaWrite,
} = require('../middleware/buxgalteriya');
const BrigadeContract = require('../models/BrigadeContract');
const WorkType = require('../models/WorkType');
const Apartment = require('../models/Apartment');
const Project = require('../models/Project');
const User = require('../models/User');
const WorkJournalCell = require('../models/WorkJournalCell');
const BuxgalteriyaPayroll = require('../models/BuxgalteriyaPayroll');
const { listProjectFloorNumbers } = require('../utils/floors');
const { aptSortKey } = require('../utils/aptNumber');
const { previewRatesForCells } = require('../services/naryadLabor');
const {
  upsertDraft,
  contractStatus,
  resolveUstaName,
  stampHardFromNaryad,
  personName,
} = require('../services/brigadeContract');
const { success, created, notFound, error } = require('../utils/response');

router.use(authenticate, requireBuxgalteriyaRead);

require('../models/WorkJournalCell');
require('../models/WorkType');
require('../models/Apartment');
require('../models/Project');

function populateContract(q) {
  return q
    .populate('projectId', 'name blockName')
    .populate('apartmentId', 'number floor')
    .populate('workTypeId', 'name unit groupName zone')
    .populate('cellId', 'naryadQty naryadUnit naryadAt closedAt')
    .populate('ustaId', 'firstName lastName');
}

function sortApts(list) {
  return list.slice().sort((a, b) => {
    if (a.floor !== b.floor) return a.floor - b.floor;
    const ka = aptSortKey(a.number);
    const kb = aptSortKey(b.number);
    if (ka[0] !== kb[0]) return ka[0] - kb[0];
    if (ka[1] !== kb[1]) return String(ka[1]).localeCompare(String(kb[1]));
    return String(ka[2]).localeCompare(String(kb[2]));
  });
}

function serialize(doc, extra = {}) {
  const project = doc.projectId && typeof doc.projectId === 'object' ? doc.projectId : null;
  const apt = doc.apartmentId && typeof doc.apartmentId === 'object' ? doc.apartmentId : null;
  const workType = doc.workTypeId && typeof doc.workTypeId === 'object' ? doc.workTypeId : null;
  const cell = doc.cellId && typeof doc.cellId === 'object' ? doc.cellId : null;
  const unit = doc.unit || workType?.unit || 'м²';
  const unitPrice = extra.unitPrice != null ? Number(extra.unitPrice) : 0;
  const draftQty = doc.draftQty;
  const hardQty = doc.hardQty != null ? doc.hardQty : (cell?.naryadQty ?? null);
  const status = contractStatus({ draftQty, hardQty });
  const finalQty = hardQty;
  return {
    _id: doc._id,
    projectId: project?._id || doc.projectId,
    projectName: project?.name || project?.blockName || '',
    apartmentId: apt?._id || doc.apartmentId || null,
    apartmentNumber: apt?.number || (doc.corridorFloor != null ? 'Коридор' : null),
    floorNumber: apt?.floor ?? doc.floorNumber ?? doc.corridorFloor ?? null,
    corridorFloor: doc.corridorFloor ?? null,
    workTypeId: workType?._id || doc.workTypeId,
    workName: workType?.name || '',
    groupName: workType?.groupName || '',
    zone: workType?.zone || '',
    ustaId: doc.ustaId?._id || doc.ustaId || null,
    ustaName: personName(doc.ustaId) || doc.ustaName || '',
    unit,
    draftQty,
    draftAt: doc.draftAt,
    hardQty,
    hardAt: doc.hardAt || cell?.naryadAt || null,
    unitPrice,
    draftAmount: unitPrice > 0 && draftQty != null ? Math.round(Number(draftQty) * unitPrice) : 0,
    hardAmount: unitPrice > 0 && hardQty != null ? Math.round(Number(hardQty) * unitPrice) : 0,
    finalQty,
    status,
    notes: doc.notes || '',
    cellId: cell?._id || doc.cellId || null,
    payrollAmount: extra.payrollAmount || 0,
    createdAt: doc.createdAt,
  };
}

router.get('/options', async (req, res, next) => {
  try {
    const projects = await Project.find({
      tenantId: req.tenantId,
      isActive: true,
      isComplex: { $ne: true },
    }).select('name blockName floors').sort({ name: 1 }).lean();
    return success(res, {
      projects: projects.map((p) => ({
        _id: p._id,
        name: p.name || p.blockName || '',
      })),
    });
  } catch (err) { next(err); }
});

router.get('/works', async (req, res, next) => {
  try {
    const projectId = req.query.projectId;
    if (!projectId) return error(res, 'projectId керак', 400);
    const project = await Project.findOne({ _id: projectId, tenantId: req.tenantId }).lean();
    if (!project) return notFound(res, 'Блок топилмади');

    const [workTypes, apartmentsRaw] = await Promise.all([
      WorkType.find({ tenantId: req.tenantId, isActive: true }).sort({ sortOrder: 1, name: 1 }).lean(),
      Apartment.find({ tenantId: req.tenantId, projectId }).select('number floor').lean(),
    ]);
    const apartments = sortApts(apartmentsRaw);
    let floors = listProjectFloorNumbers(project);
    if (!floors.length) {
      floors = [...new Set(apartments.map((a) => a.floor))].sort((a, b) => a - b);
    }

    const ustaByZoneFloor = {};
    for (const zone of ['ichki', 'tashqi', 'koridor']) {
      for (const floor of zone === 'koridor' ? [null] : floors) {
        const name = await resolveUstaName({
          tenantId: req.tenantId,
          projectId,
          zone,
          floorNumber: floor,
        });
        ustaByZoneFloor[`${zone}:${floor ?? 'all'}`] = name;
      }
    }

    let ustas = await User.find({
      tenantId: req.tenantId,
      role: 'usta',
      isActive: true,
      assignedBlocks: projectId,
    }).select('firstName lastName').sort({ firstName: 1, lastName: 1 }).lean();
    if (!ustas.length) {
      ustas = await User.find({
        tenantId: req.tenantId,
        role: 'usta',
        isActive: true,
      }).select('firstName lastName').sort({ firstName: 1, lastName: 1 }).lean();
    }

    return success(res, {
      project: { _id: project._id, name: project.name || project.blockName || '' },
      workTypes: workTypes.map((t) => ({
        _id: t._id,
        name: t.name,
        unit: t.unit || 'м²',
        groupName: t.groupName,
        zone: t.zone,
      })),
      apartments: apartments.map((a) => ({ _id: a._id, number: a.number, floor: a.floor })),
      floors,
      ustaByZoneFloor,
      ustas: ustas.map((u) => ({
        _id: u._id,
        firstName: u.firstName,
        lastName: u.lastName,
        name: `${u.firstName || ''} ${u.lastName || ''}`.trim(),
      })),
    });
  } catch (err) { next(err); }
});

router.get('/', async (req, res, next) => {
  try {
    const { projectId, status, search } = req.query;
    const filter = { tenantId: req.tenantId };
    if (projectId) filter.projectId = projectId;

    const measuredFilter = { tenantId: req.tenantId, naryadAt: { $ne: null } };
    if (projectId) measuredFilter.projectId = projectId;
    const [existingDocs, measuredCells] = await Promise.all([
      BrigadeContract.find(filter).select('cellId').lean(),
      WorkJournalCell.find(measuredFilter).select('projectId workTypeId apartmentId corridorFloor floorNumber naryadQty naryadUnit naryadAt naryadBy').lean(),
    ]);
    const linked = new Set(existingDocs.map((d) => String(d.cellId || '')).filter(Boolean));
    for (const cell of measuredCells) {
      if (linked.has(String(cell._id))) continue;
      if (!(Number(cell.naryadQty) > 0)) continue;
      await stampHardFromNaryad({
        tenantId: req.tenantId,
        cell,
        qty: cell.naryadQty,
        unit: cell.naryadUnit,
        userId: cell.naryadBy,
      }).catch((contractErr) => {
        console.error('brigade contract backfill failed', contractErr);
      });
    }

    const docs = await populateContract(
      BrigadeContract.find(filter).sort({ createdAt: -1 })
    ).lean();

    const cellIds = docs.map((d) => d.cellId?._id || d.cellId).filter(Boolean);
    const cellsForRate = await WorkJournalCell.find({
      tenantId: req.tenantId,
      _id: { $in: cellIds },
    })
      .populate('workTypeId', 'name unit')
      .populate('apartmentId', 'floor')
      .lean();
    const rateMap = await previewRatesForCells(req.tenantId, cellsForRate);
    const payrolls = cellIds.length
      ? await BuxgalteriyaPayroll.find({ tenantId: req.tenantId, naryadCellId: { $in: cellIds } })
        .select('naryadCellId amount')
        .lean()
      : [];
    const payrollByCell = new Map(payrolls.map((p) => [String(p.naryadCellId), p.amount]));

    const q = String(search || '').trim().toLowerCase();
    let rows = docs.map((doc) => {
      const cellId = String(doc.cellId?._id || doc.cellId || '');
      const rate = rateMap.get(cellId);
      return serialize(doc, {
        unitPrice: rate?.unitPrice || 0,
        payrollAmount: payrollByCell.get(cellId) || 0,
      });
    });

    if (status) rows = rows.filter((row) => row.status === status);
    if (q) {
      rows = rows.filter((row) => {
        const hay = [
          row.projectName,
          row.apartmentNumber,
          row.workName,
          row.ustaName,
          row.groupName,
        ].join(' ').toLowerCase();
        return hay.includes(q);
      });
    }

    const summary = {
      total: rows.length,
      draft: rows.filter((r) => r.status === 'draft').length,
      both: rows.filter((r) => r.status === 'both').length,
      hard: rows.filter((r) => r.status === 'hard').length,
    };

    return success(res, { rows, summary });
  } catch (err) { next(err); }
});

router.post('/', requireBuxgalteriyaWrite, async (req, res, next) => {
  try {
    const {
      projectId, workTypeId, apartmentId, corridorFloor, draftQty, unit, notes, ustaId,
    } = req.body || {};
    if (!projectId || !workTypeId) return error(res, 'Блок ва иш тури керак', 400);
    if (!ustaId) return error(res, 'Устани танланг', 400);
    const project = await Project.findOne({ _id: projectId, tenantId: req.tenantId }).lean();
    if (!project) return notFound(res, 'Блок топилмади');

    const saved = await upsertDraft({
      tenantId: req.tenantId,
      userId: req.user._id,
      projectId,
      workTypeId,
      apartmentId,
      corridorFloor,
      draftQty,
      unit,
      notes,
      ustaId,
    });
    const populated = await populateContract(BrigadeContract.findById(saved._id)).lean();
    return created(res, serialize(populated), 'Черновик шартнома сақланди');
  } catch (err) {
    if (err.status) return error(res, err.message, err.status);
    if (err.code === 11000) return error(res, 'Бу ишда шартнома аллақачон бор', 409);
    next(err);
  }
});

router.patch('/:id', requireBuxgalteriyaWrite, async (req, res, next) => {
  try {
    const doc = await BrigadeContract.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!doc) return notFound(res, 'Шартнома топилмади');
    if (req.body.draftQty != null) {
      const qty = Number(req.body.draftQty);
      if (!Number.isFinite(qty) || qty <= 0) return error(res, 'Черновик ҳажми 0 дан катта бўлиши керак', 400);
      doc.draftQty = qty;
      doc.draftAt = new Date();
      doc.draftBy = req.user._id;
    }
    if (req.body.ustaId) {
      const usta = await User.findOne({
        _id: req.body.ustaId,
        tenantId: req.tenantId,
        role: 'usta',
        isActive: true,
      }).select('firstName lastName assignedBlocks').lean();
      if (!usta) return error(res, 'Уста топилмади', 400);
      const already = (usta.assignedBlocks || []).map((b) => String(b._id || b)).includes(String(doc.projectId));
      if (!already) {
        await User.updateOne(
          { _id: usta._id, tenantId: req.tenantId },
          { $addToSet: { assignedBlocks: doc.projectId } },
        );
      }
      doc.ustaId = usta._id;
      doc.ustaName = `${usta.firstName || ''} ${usta.lastName || ''}`.trim();
    }
    if (req.body.notes != null) doc.notes = String(req.body.notes).trim();
    if (req.body.unit) doc.unit = String(req.body.unit).trim();
    await doc.save();
    const populated = await populateContract(BrigadeContract.findById(doc._id)).lean();
    return success(res, serialize(populated), 'Черновик янгиланди');
  } catch (err) { next(err); }
});

router.delete('/:id', requireBuxgalteriyaWrite, async (req, res, next) => {
  try {
    const doc = await BrigadeContract.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!doc) return notFound(res, 'Шартнома топилмади');
    if (doc.hardQty != null && Number(doc.hardQty) > 0) {
      doc.draftQty = null;
      doc.draftAt = null;
      doc.draftBy = null;
      await doc.save();
      const populated = await populateContract(BrigadeContract.findById(doc._id)).lean();
      return success(res, serialize(populated), 'Черновик ўчирилди, қаттиқ ҳажм нарядда қолди');
    }
    await doc.deleteOne();
    return success(res, { _id: req.params.id }, 'Шартнома ўчирилди');
  } catch (err) { next(err); }
});

module.exports = router;
