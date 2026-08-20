const mongoose = require('mongoose');
const { v4: uuidv4 } = require('uuid');
const Project = require('../models/Project');
const Stage = require('../models/Stage');
const Apartment = require('../models/Apartment');
const { success, created, paginated, error, notFound } = require('../utils/response');
const { calculateProjectActualBudget, mapProjectActualBudgets } = require('../utils/projectBudget');
const { computeUndergroundCount } = require('../utils/floors');
const { sanitizeObjectIds, sanitizeObjectIdArray } = require('../utils/objectIds');
const { isBlockScopedRole } = require('../utils/blockScope');
const { mapFloorOccupancy, attachFloorOccupancy, emptyOccupancy } = require('../utils/floorOccupancy');

const OPTIONAL_PROJECT_OBJECT_ID_KEYS = ['parentId'];

function sanitizeProjectBody(body) {
  const next = { ...body };
  sanitizeObjectIds(next, OPTIONAL_PROJECT_OBJECT_ID_KEYS);
  if (Array.isArray(next.responsibleUsers)) {
    next.responsibleUsers = sanitizeObjectIdArray(next.responsibleUsers);
  }
  return next;
}

function generateBlockQrCode() {
  return `BLK-${uuidv4().replace(/-/g, '').slice(0, 8).toUpperCase()}`;
}

const getAll = async (req, res, next) => {
  try {
    const { page = 1, limit = 200, status, search, grouped, parentId } = req.query;
    const filter = { tenantId: req.tenantId, isActive: true };

    if (status) filter.status = status;
    if (search) filter.name = { $regex: search, $options: 'i' };

    if (parentId === 'none') filter.parentId = null;
    else if (parentId) filter.parentId = parentId;
    // ?blocks=true → assignable work sites: child blocks of a complex, plus
    // standalone buildings. Complexes themselves are excluded.
    if (req.query.blocks === 'true') {
      filter.isComplex = { $ne: true };
    }

    if (isBlockScopedRole(req.user.role)) {
      filter._id = { $in: req.user.assignedBlocks || [] };
    } else if (req.user.role !== 'admin' && req.user.role !== 'super_admin') {
      if (req.user.assignedProjects?.length) {
        filter._id = { $in: req.user.assignedProjects };
      }
    }

    const [projects, total] = await Promise.all([
      Project.find(filter)
        .populate('responsibleUsers', 'firstName lastName role')
        .populate('createdBy', 'firstName lastName')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(parseInt(limit)),
      Project.countDocuments(filter)
    ]);

    const projectIds = projects.map((p) => p._id);

    const [actualBudgetMap, smetaAgg, aptAgg] = await Promise.all([
      mapProjectActualBudgets(projectIds, req.tenantId),
      Stage.aggregate([
        { $match: { projectId: { $in: projectIds }, tenantId: new mongoose.Types.ObjectId(String(req.tenantId)) } },
        { $group: {
          _id: '$projectId',
          totalStages:     { $sum: 1 },
          completedStages: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
          inProgressStages:{ $sum: { $cond: [{ $eq: ['$status', 'in_progress'] }, 1, 0] } },
          smetaStages:     { $sum: { $cond: [{ $gt: [{ $size: { $ifNull: ['$smetaItems', []] } }, 0] }, 1, 0] } },
          approvedStages:  { $sum: { $cond: [{ $eq: ['$smetaStatus', 'approved'] }, 1, 0] } },
          smetaBudget: { $sum: { $reduce: {
            input: { $ifNull: ['$smetaItems', []] },
            initialValue: 0,
            in: { $add: ['$$value', '$$this.amount'] },
          }}},
          avgProgress: { $avg: { $ifNull: ['$progress', 0] } },
        }},
      ]),
      Apartment.aggregate([
        { $match: { projectId: { $in: projectIds } } },
        { $group: {
          _id: { projectId: '$projectId', status: '$status' },
          count: { $sum: 1 },
        }},
      ]),
    ]);

    const smetaMap = new Map(smetaAgg.map((s) => [String(s._id), s]));

    const aptMap = new Map();
    for (const row of aptAgg) {
      const pid = String(row._id.projectId);
      if (!aptMap.has(pid)) aptMap.set(pid, { sold: 0, available: 0, reserved: 0, blocked: 0 });
      aptMap.get(pid)[row._id.status] = row.count;
    }

    const hydratedProjects = projects.map((project) => {
      const plain = project.toObject();
      const totals = actualBudgetMap.get(String(project._id)) || { actual: 0, planned: 0 };
      const smeta  = smetaMap.get(String(project._id)) || { totalStages: 0, completedStages: 0, inProgressStages: 0, smetaStages: 0, approvedStages: 0, smetaBudget: 0, avgProgress: 0 };
      const apt    = aptMap.get(String(project._id)) || { sold: 0, available: 0, reserved: 0, blocked: 0 };
      return {
        ...plain,
        budget: {
          ...(plain.budget || {}),
          planned: totals.planned > 0 ? totals.planned : (plain.budget?.planned || 0),
          actual: totals.actual,
        },
        smeta: {
          totalStages:      smeta.totalStages,
          completedStages:  smeta.completedStages,
          inProgressStages: smeta.inProgressStages,
          smetaStages:      smeta.smetaStages,
          approvedStages:   smeta.approvedStages,
          budget:           smeta.smetaBudget,
          avgProgress:      Math.round(smeta.avgProgress || 0),
        },
        aptStats: {
          sold:      apt.sold,
          available: apt.available,
          reserved:  apt.reserved,
          blocked:   apt.blocked,
          total:     apt.sold + apt.available + apt.reserved + apt.blocked,
        },
      };
    });

    const occupancyMap = await mapFloorOccupancy(hydratedProjects, req.tenantId);
    const withOccupancy = attachFloorOccupancy(hydratedProjects, occupancyMap);

    if (grouped === 'true') {
      const complexes = withOccupancy.filter(p => p.isComplex || p.parentId === null || p.parentId === undefined);
      const blocks    = withOccupancy.filter(p => p.parentId);

      const grouped_result = complexes.map(c => ({
        ...c,
        blocks: blocks.filter(b => String(b.parentId) === String(c._id)),
      }));

      return success(res, grouped_result);
    }

    return paginated(res, withOccupancy, total, page, limit);
  } catch (err) { next(err); }
};

const getOne = async (req, res, next) => {
  try {
    const project = await Project.findOne({ _id: req.params.id, tenantId: req.tenantId })
      .populate('responsibleUsers', 'firstName lastName role phone');
    if (!project) return notFound(res);

    const [stages, apartmentStats] = await Promise.all([
      Stage.find({ projectId: project._id }).sort({ order: 1 }),
      Apartment.aggregate([
        { $match: { projectId: project._id } },
        { $group: { _id: '$status', count: { $sum: 1 }, totalArea: { $sum: '$area' }, totalPrice: { $sum: '$totalPrice' } } }
      ])
    ]);

    const totals = await calculateProjectActualBudget(project._id, req.tenantId);
    const undergroundFloors = await computeUndergroundCount({
      tenantId: req.tenantId,
      projectId: project._id,
      basementFloors: project.basementFloors,
      podvalFloors: project.podvalFloors,
      parkingFloors: project.parkingFloors,
    });
    const projectData = {
      ...project.toObject(),
      undergroundFloors,
      budget: {
        ...(project.budget || {}),
        planned: totals.planned > 0 ? totals.planned : (project.budget?.planned || 0),
        actual: totals.actual,
      },
    };

    let childBlocks = [];
    if (project.isComplex) {
      const rawBlocks = await Project.find({ parentId: project._id, tenantId: req.tenantId, isActive: true })
        .sort({ createdAt: 1 });

      const blockIds = rawBlocks.map(b => b._id);

      const [blockBudgets, blockSmetaAgg, blockAptAgg] = await Promise.all([
        mapProjectActualBudgets(blockIds, req.tenantId),
        Stage.aggregate([
          { $match: { projectId: { $in: blockIds }, tenantId: new mongoose.Types.ObjectId(String(req.tenantId)) } },
          { $group: {
            _id: '$projectId',
            totalStages:     { $sum: 1 },
            completedStages: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
            inProgressStages:{ $sum: { $cond: [{ $eq: ['$status', 'in_progress'] }, 1, 0] } },
            smetaStages:     { $sum: { $cond: [{ $gt: [{ $size: { $ifNull: ['$smetaItems', []] } }, 0] }, 1, 0] } },
            approvedStages:  { $sum: { $cond: [{ $eq: ['$smetaStatus', 'approved'] }, 1, 0] } },
            smetaBudget: { $sum: { $reduce: {
              input: { $ifNull: ['$smetaItems', []] },
              initialValue: 0,
              in: { $add: ['$$value', '$$this.amount'] },
            }}},
            avgProgress: { $avg: { $ifNull: ['$progress', 0] } },
          }},
        ]),
        Apartment.aggregate([
          { $match: { projectId: { $in: blockIds } } },
          { $group: {
            _id: { projectId: '$projectId', status: '$status' },
            count: { $sum: 1 },
          }},
        ]),
      ]);

      const blockSmetaMap = new Map(blockSmetaAgg.map(s => [String(s._id), s]));
      const blockAptMap = new Map();
      for (const row of blockAptAgg) {
        const pid = String(row._id.projectId);
        if (!blockAptMap.has(pid)) blockAptMap.set(pid, { sold: 0, available: 0, reserved: 0, blocked: 0 });
        blockAptMap.get(pid)[row._id.status] = row.count;
      }

      childBlocks = rawBlocks.map((b) => {
        const plain  = b.toObject();
        const totals = blockBudgets.get(String(b._id)) || { actual: 0, planned: 0 };
        const sm     = blockSmetaMap.get(String(b._id)) || { totalStages: 0, completedStages: 0, inProgressStages: 0, smetaStages: 0, approvedStages: 0, smetaBudget: 0, avgProgress: 0 };
        const apt    = blockAptMap.get(String(b._id)) || { sold: 0, available: 0, reserved: 0, blocked: 0 };
        return {
          ...plain,
          budget: {
            ...(plain.budget || {}),
            planned: totals.planned > 0 ? totals.planned : (plain.budget?.planned || 0),
            actual:  totals.actual,
          },
          smeta: {
            totalStages:      sm.totalStages,
            completedStages:  sm.completedStages,
            inProgressStages: sm.inProgressStages,
            smetaStages:      sm.smetaStages,
            approvedStages:   sm.approvedStages,
            budget:           sm.smetaBudget,
            avgProgress:      Math.round(sm.avgProgress || 0),
          },
          aptStats: {
            sold:      apt.sold,
            available: apt.available,
            reserved:  apt.reserved,
            blocked:   apt.blocked,
            total:     apt.sold + apt.available + apt.reserved + apt.blocked,
          },
        };
      });
    }

    const occupancyTargets = project.isComplex ? childBlocks : [projectData];
    const occupancyMap = await mapFloorOccupancy(occupancyTargets, req.tenantId);
    if (project.isComplex) {
      childBlocks = attachFloorOccupancy(childBlocks, occupancyMap);
      projectData.floorOccupancy = emptyOccupancy();
    } else {
      projectData.floorOccupancy = occupancyMap.get(String(project._id)) || emptyOccupancy();
    }

    return success(res, { project: projectData, stages, apartmentStats, childBlocks });
  } catch (err) { next(err); }
};

const getFloorOccupancy = async (req, res, next) => {
  try {
    const project = await Project.findOne({ _id: req.params.id, tenantId: req.tenantId, isActive: true }).lean();
    if (!project) return notFound(res);
    const occupancyMap = await mapFloorOccupancy([project], req.tenantId);
    return success(res, occupancyMap.get(String(project._id)) || emptyOccupancy());
  } catch (err) { next(err); }
};

const create = async (req, res, next) => {
  try {
    const body = sanitizeProjectBody(req.body);
    const project = new Project({ ...body, tenantId: req.tenantId, createdBy: req.user._id });
    await project.save();

    if (req.body.createDefaultStages) {
      const defaultStages = [
        { name: 'Майдонни тайёрлаш', type: 'site_preparation', order: 1 },
        { name: 'Пойдевор', type: 'foundation', order: 2 },
        { name: 'Каркас', type: 'frame', order: 3 },
        { name: 'Деворлар', type: 'walls', order: 4 },
        { name: 'Том ёпиш', type: 'roofing', order: 5 },
        { name: 'Инженерлик тармоқлари', type: 'engineering', order: 6 },
        { name: 'Таъмир ва безак', type: 'finishing', order: 7 },
        { name: 'Топшириш', type: 'handover', order: 8 }
      ];

      await Stage.insertMany(defaultStages.map(s => ({ ...s, projectId: project._id, tenantId: req.tenantId, createdBy: req.user._id })));
    }

    return created(res, project, 'Project created');
  } catch (err) { next(err); }
};

const update = async (req, res, next) => {
  try {
    const body = sanitizeProjectBody(req.body);
    const project = await Project.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      { ...body, updatedAt: new Date() },
      { new: true, runValidators: true }
    );
    if (!project) return notFound(res);
    return success(res, project, 'Project updated');
  } catch (err) { next(err); }
};

const remove = async (req, res, next) => {
  try {
    const project = await Project.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.tenantId },
      { isActive: false },
      { new: true }
    );
    if (!project) return notFound(res);
    return success(res, null, 'Project deleted');
  } catch (err) { next(err); }
};

const getFinance = async (req, res, next) => {
  try {
    const [stages, apartments] = await Promise.all([
      Stage.find({ projectId: req.params.id, tenantId: req.tenantId }),
      Apartment.find({ projectId: req.params.id, tenantId: req.tenantId })
    ]);

    const totalCost = stages.reduce((sum, s) => sum + (s.budget.actual || 0), 0);
    const totalRevenue = apartments.filter(a => a.status === 'sold').reduce((sum, a) => sum + a.totalPrice, 0);
    const grossProfit = totalRevenue - totalCost;
    const margin = totalRevenue > 0 ? (grossProfit / totalRevenue) * 100 : 0;

    const budgetData = stages.map(s => ({
      stage: s.name,
      planned: s.budget.planned,
      actual: s.budget.actual,
      variance: s.budget.actual - s.budget.planned
    }));

    return success(res, { totalCost, totalRevenue, grossProfit, margin, budgetData });
  } catch (err) { next(err); }
};

// Ensure a single block project has a qrCode. Generates + saves if missing.
const ensureQrCode = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return error(res, 'Invalid id', 400);
    const project = await Project.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!project) return notFound(res, 'Project not found');
    // Complexes are containers only — their child blocks/objects carry the codes.
    if (project.isComplex) return error(res, 'Complex projects do not have QR codes', 400);
    if (project.qrCode) return success(res, project, 'QR code already exists');

    // Retry on the (very rare) collision
    let code;
    for (let i = 0; i < 5; i += 1) {
      code = generateBlockQrCode();
      // eslint-disable-next-line no-await-in-loop
      const taken = await Project.findOne({ qrCode: code }).lean();
      if (!taken) break;
    }
    project.qrCode = code;
    await project.save();
    return success(res, project, 'QR code generated');
  } catch (err) { next(err); }
};

// One-time startup backfill: find every block (any tenant) without a qrCode
// and generate one. Idempotent — safe to run on every boot.
const backfillMissingQrCodes = async () => {
  try {
    const cursor = Project.find({
      parentId: { $ne: null },
      $or: [{ qrCode: { $exists: false } }, { qrCode: null }, { qrCode: '' }],
    }).cursor();

    let count = 0;
    for await (const p of cursor) {
      // eslint-disable-next-line no-await-in-loop
      let code;
      for (let i = 0; i < 5; i += 1) {
        code = generateBlockQrCode();
        // eslint-disable-next-line no-await-in-loop
        const taken = await Project.findOne({ qrCode: code }).lean();
        if (!taken) break;
      }
      p.qrCode = code;
      // eslint-disable-next-line no-await-in-loop
      await p.save();
      count += 1;
    }
    if (count > 0) {
      // eslint-disable-next-line no-console
      console.log(`[qr-backfill] Generated ${count} missing QR code(s) for existing blocks`);
    }
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[qr-backfill] Failed:', err.message);
  }
};

module.exports = { getAll, getOne, getFloorOccupancy, create, update, remove, getFinance, ensureQrCode, backfillMissingQrCodes };
