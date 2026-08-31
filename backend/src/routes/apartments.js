const express = require('express');
const router = express.Router();
const { authenticate, checkPermission } = require('../middleware/auth');
const Apartment = require('../models/Apartment');
const Sale = require('../models/Sale');
const { success, created, paginated, notFound, error } = require('../utils/response');
const { sanitizeObjectIds } = require('../utils/objectIds');

router.use(authenticate);

const OPTIONAL_APARTMENT_OBJECT_ID_KEYS = [
  'clientId', 'saleId', 'linkedUnitId', 'linkedBasementId',
];

router.get('/', checkPermission('apartments', 'view'), async (req, res, next) => {
  try {
    const { projectId, status, floor, page = 1, limit = 100 } = req.query;
    const filter = { tenantId: req.tenantId };
    if (projectId) filter.projectId = projectId;
    if (status) filter.status = status;
    if (floor) filter.floor = Number(floor);
    const [data, total] = await Promise.all([
      Apartment.find(filter).populate('clientId', 'firstName lastName phone').populate('linkedUnitId', 'number floor unitType status area totalPrice rooms entrance').populate('linkedBasementId', 'number floor unitType status area totalPrice rooms entrance').sort({ floor: 1, number: 1, _id: 1 }).skip((page - 1) * limit).limit(Number(limit)),
      Apartment.countDocuments(filter),
    ]);
    return paginated(res, data, total, page, limit);
  } catch (err) { next(err); }
});

router.post('/', checkPermission('apartments', 'create'), async (req, res, next) => {
  try {
    const body = { ...req.body };
    sanitizeObjectIds(body, OPTIONAL_APARTMENT_OBJECT_ID_KEYS);
    const apt = new Apartment({ ...body, tenantId: req.tenantId, createdBy: req.user._id });
    await apt.save();
    return created(res, apt);
  } catch (err) { next(err); }
});

router.get('/stats', checkPermission('apartments', 'view'), async (req, res, next) => {
  try {
    const { projectId, type } = req.query;
    const filter = { tenantId: req.tenantId };
    if (projectId) filter.projectId = projectId;
    if (type) filter.type = type;

    const apts = await Apartment.find(filter).select('status type totalPrice projectId');

    const mkSlot = () => ({ count: 0, sum: 0 });
    const stats = {
      total: mkSlot(),
      sold: mkSlot(),
      reserved: mkSlot(),
      available: mkSlot(),
      blocked: mkSlot(),
      byType: {},
    };

    for (const apt of apts) {
      const price = apt.totalPrice || 0;
      stats.total.count++;
      stats.total.sum += price;

      const s = apt.status;
      if (stats[s]) { stats[s].count++; stats[s].sum += price; }

      const t = apt.type || 'unknown';
      if (!stats.byType[t]) stats.byType[t] = mkSlot();
      stats.byType[t].count++;
      stats.byType[t].sum += price;
    }

    return success(res, stats);
  } catch (err) { next(err); }
});

router.get('/:id', checkPermission('apartments', 'view'), async (req, res, next) => {
  try {
    const apt = await Apartment.findOne({ _id: req.params.id, tenantId: req.tenantId }).populate('clientId').populate('saleId').populate('linkedUnitId', 'number floor unitType status area totalPrice rooms entrance').populate('linkedBasementId', 'number floor unitType status area totalPrice rooms entrance');
    if (!apt) return notFound(res);
    return success(res, apt);
  } catch (err) { next(err); }
});

router.get('/:id/history', checkPermission('apartments', 'view'), async (req, res, next) => {
  try {
    const apt = await Apartment.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!apt) return notFound(res);

    const sales = await Sale.find({ apartmentId: req.params.id, tenantId: req.tenantId })
      .populate('clientId', 'firstName lastName phone')
      .populate('cancelledBy', 'firstName lastName')
      .sort({ createdAt: -1 });

    const history = sales.map(s => {
      const schedulePaid = (s.paymentSchedule || []).reduce((sum, p) => sum + (p.paidAmount || 0), 0);
      const totalPaid    = (s.initialPayment || 0) + schedulePaid;
      const paidItems    = (s.paymentSchedule || []).filter(p => p.status === 'paid').length;
      return {
        saleId:              s._id,
        contractNumber:      s.contractNumber,
        client:              s.clientId,
        paymentType:         s.paymentType,
        totalPrice:          s.totalPrice,
        totalPaid,
        initialPayment:      s.initialPayment || 0,
        soldAt:              s.contractDate || s.saleDate || s.createdAt,
        cancelledAt:         s.cancelledAt,
        cancellationReason:  s.cancellationReason,
        cancelledBy:         s.cancelledBy,
        status:              s.status,
        paidPayments:        paidItems,
        totalPayments:       (s.paymentSchedule || []).length,
      };
    });

    return success(res, history);
  } catch (err) { next(err); }
});

router.put('/:id', checkPermission('apartments', 'edit'), async (req, res, next) => {
  try {
    const body = { ...req.body };
    sanitizeObjectIds(body, OPTIONAL_APARTMENT_OBJECT_ID_KEYS);
    const apt = await Apartment.findOneAndUpdate({ _id: req.params.id, tenantId: req.tenantId }, body, { new: true });
    if (!apt) return notFound(res);
    return success(res, apt, 'Updated');
  } catch (err) { next(err); }
});

router.post('/swap', checkPermission('apartments', 'edit'), async (req, res, next) => {
  try {
    const { id1, id2 } = req.body;
    let [apt1, apt2] = await Promise.all([
      Apartment.findOne({ _id: id1, tenantId: req.tenantId }),
      Apartment.findOne({ _id: id2, tenantId: req.tenantId }),
    ]);
    if (!apt1 || !apt2) return notFound(res);

    const initGroup = async (apt) => {
      const grpApts = await Apartment.find({
        tenantId: req.tenantId, projectId: apt.projectId,
        floor: apt.floor, entrance: apt.entrance, position: { $exists: false },
      }).sort({ number: 1 });
      if (grpApts.length === 0) return;

      const maxDoc = await Apartment.findOne(
        { tenantId: req.tenantId, projectId: apt.projectId, floor: apt.floor, entrance: apt.entrance, position: { $exists: true } },
        { position: 1 }
      ).sort({ position: -1 });
      let pos = maxDoc ? maxDoc.position + 1 : 1;
      for (const a of grpApts) {
        await Apartment.findByIdAndUpdate(a._id, { position: pos++ });
      }
    };

    await initGroup(apt1);
    if (apt2.floor !== apt1.floor || apt2.entrance !== apt1.entrance) await initGroup(apt2);

    [apt1, apt2] = await Promise.all([
      Apartment.findById(id1),
      Apartment.findById(id2),
    ]);

    const pos1 = apt1.position;
    const pos2 = apt2.position;
    await Promise.all([
      Apartment.findByIdAndUpdate(id1, { position: pos2 }),
      Apartment.findByIdAndUpdate(id2, { position: pos1 }),
    ]);
    return success(res, { id1, id2, position1: pos2, position2: pos1 }, 'Swapped');
  } catch (err) { next(err); }
});

router.put('/:id/link', checkPermission('apartments', 'edit'), async (req, res, next) => {
  try {
    const { linkId } = req.body;
    const apt = await Apartment.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!apt) return notFound(res);

    if (apt.linkedUnitId) {
      await Apartment.findByIdAndUpdate(apt.linkedUnitId, { linkedUnitId: null, linkedUnitAt: null });
    }

    if (linkId) {
      const target = await Apartment.findOne({ _id: linkId, tenantId: req.tenantId });
      if (!target) return notFound(res);

      if (target.linkedUnitId && String(target.linkedUnitId) !== String(apt._id)) {
        await Apartment.findByIdAndUpdate(target.linkedUnitId, { linkedUnitId: null, linkedUnitAt: null });
      }

      const now = new Date();
      await Promise.all([
        Apartment.findByIdAndUpdate(req.params.id, { linkedUnitId: linkId, linkedUnitAt: now }),
        Apartment.findByIdAndUpdate(linkId, { linkedUnitId: req.params.id, linkedUnitAt: now }),
      ]);
    } else {
      await Apartment.findByIdAndUpdate(req.params.id, { linkedUnitId: null, linkedUnitAt: null });
    }

    const updated = await Apartment.findById(req.params.id)
      .populate('linkedUnitId', 'number floor unitType status area totalPrice rooms entrance');
    return success(res, updated, linkId ? 'Linked' : 'Unlinked');
  } catch (err) { next(err); }
});

router.put('/:id/link-basement', checkPermission('apartments', 'edit'), async (req, res, next) => {
  try {
    const { linkId } = req.body;
    const apt = await Apartment.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!apt) return notFound(res);

    if (apt.linkedBasementId) {
      await Apartment.findByIdAndUpdate(apt.linkedBasementId, { linkedBasementId: null, linkedBasementAt: null });
    }

    if (linkId) {
      const target = await Apartment.findOne({ _id: linkId, tenantId: req.tenantId });
      if (!target) return notFound(res);
      if (target.linkedBasementId && String(target.linkedBasementId) !== String(apt._id)) {
        await Apartment.findByIdAndUpdate(target.linkedBasementId, { linkedBasementId: null, linkedBasementAt: null });
      }
      const now = new Date();
      await Promise.all([
        Apartment.findByIdAndUpdate(req.params.id, { linkedBasementId: linkId, linkedBasementAt: now }),
        Apartment.findByIdAndUpdate(linkId, { linkedBasementId: req.params.id, linkedBasementAt: now }),
      ]);
    } else {
      await Apartment.findByIdAndUpdate(req.params.id, { linkedBasementId: null, linkedBasementAt: null });
    }

    const updated = await Apartment.findById(req.params.id)
      .populate('linkedBasementId', 'number floor unitType status area totalPrice rooms entrance');
    return success(res, updated, linkId ? 'Linked' : 'Unlinked');
  } catch (err) { next(err); }
});

router.delete('/:id', checkPermission('apartments', 'delete'), async (req, res, next) => {
  try {
    const apt = await Apartment.findOneAndDelete({ _id: req.params.id, tenantId: req.tenantId });
    if (!apt) return notFound(res);
    return success(res, null, 'Deleted');
  } catch (err) { next(err); }
});

function parseStartNum(raw) {
  const str = raw ? String(raw).trim() : '';
  if (!str) return { prefix: '', num: 1, padLen: 3 };
  const m = str.match(/^([A-Za-zА-Яа-яЁё_-]*)(\d+)$/);
  if (m) {
    const prefix = m[1];
    const numStr = m[2];
    const padLen = prefix ? numStr.length : Math.max(3, numStr.length);
    return { prefix, num: parseInt(numStr, 10), padLen };
  }

  return { prefix: str, num: 1, padLen: 1 };
}

function makeNum(prefix, num, padLen) {
  return prefix + String(num).padStart(padLen, '0');
}

function shiftAptNumber(raw, delta) {
  const str = String(raw || '').trim();
  const m = str.match(/^(.*?)(\d+)$/);
  if (!m) return null;
  const prefix = m[1];
  const digits = m[2];
  const next = parseInt(digits, 10) + delta;
  if (!Number.isFinite(next) || next < 0) return null;
  return prefix + String(next).padStart(digits.length, '0');
}

router.post('/renumber', checkPermission('apartments', 'edit'), async (req, res, next) => {
  try {
    const projectId = req.body.projectId;
    const floorFrom = Number(req.body.floorFrom);
    const floorTo = Number(req.body.floorTo);
    const delta = Number(req.body.delta);
    if (!projectId) return error(res, 'projectId керак', 400);
    if (!Number.isFinite(floorFrom) || !Number.isFinite(floorTo) || floorFrom > floorTo) {
      return error(res, 'Қават оралиғи нотўғри', 400);
    }
    if (!Number.isInteger(delta) || delta === 0) {
      return error(res, 'Силжиш бутун сон ва 0 бўлмаслиги керак', 400);
    }

    const apts = await Apartment.find({
      tenantId: req.tenantId,
      projectId,
      floor: { $gte: floorFrom, $lte: floorTo },
    }).sort({ floor: 1, number: 1 }).lean();
    if (!apts.length) return error(res, 'Бу қаватларда хонадон йўқ', 404);

    const planned = [];
    for (const apt of apts) {
      const next = shiftAptNumber(apt.number, delta);
      if (!next) return error(res, `Рақамни силжитиб бўлмайди: ${apt.number}`, 400);
      planned.push({ id: apt._id, from: apt.number, to: next, floor: apt.floor });
    }

    const nextNums = planned.map((p) => p.to);
    if (new Set(nextNums).size !== nextNums.length) {
      return error(res, 'Янги рақамлар ўзаро тўқнашади', 409);
    }

    const others = await Apartment.find({
      tenantId: req.tenantId,
      projectId,
      _id: { $nin: planned.map((p) => p.id) },
      number: { $in: nextNums },
    }).select('number floor').lean();
    if (others.length) {
      return error(res, `Рақам банд: ${others.map((o) => o.number).join(', ')}`, 409);
    }

    const stamp = Date.now();
    for (let i = 0; i < planned.length; i += 1) {
      await Apartment.updateOne(
        { _id: planned[i].id, tenantId: req.tenantId },
        { $set: { number: `__tmp_${stamp}_${i}` } },
      );
    }
    for (const row of planned) {
      await Apartment.updateOne(
        { _id: row.id, tenantId: req.tenantId },
        { $set: { number: row.to } },
      );
    }

    return success(res, {
      count: planned.length,
      floorFrom,
      floorTo,
      delta,
      items: planned,
    }, `${planned.length} хонадон рақами ўзгартирилди`);
  } catch (err) { next(err); }
});

router.post('/bulk', checkPermission('apartments', 'create'), async (req, res, next) => {
  try {
    const {
      projectId, floors, entrances, apartmentsPerFloor, startingNumber,
      pricePerSqm, defaultArea,
      basementUnits, basementTotalArea, basementPricePerSqm, basementStartNumber, basementEntrances,
      parkingUnits, parkingTotalArea, parkingPricePerSqm, parkingStartNumber, parkingEntrances,
    } = req.body;
    const apartments = [];
    const { prefix, num: startNum, padLen } = parseStartNum(startingNumber);
    let num = startNum;

    const posCounters = {};
    for (let e = 1; e <= entrances; e++) {
      for (let f = 1; f <= floors; f++) {
        const key = `${e}_${f}`;
        if (!posCounters[key]) posCounters[key] = 1;
        for (let a = 1; a <= apartmentsPerFloor; a++) {
          apartments.push({
            tenantId: req.tenantId, projectId, entrance: e, floor: f,
            number: makeNum(prefix, num++, padLen),
            position: posCounters[key]++,
            area: defaultArea || 50, pricePerSqm: pricePerSqm || 0,
            totalPrice: (defaultArea || 50) * (pricePerSqm || 0),
            status: 'available', createdBy: req.user._id,
            unitType: 'apartment',
          });
        }
      }
    }

    if (basementUnits > 0) {
      const units = Number(basementUnits);
      const bsmSections = Math.max(1, Number(basementEntrances) || 1);
      const totalBsmArea = Number(basementTotalArea) || 0;
      const areaPerUnit = totalBsmArea > 0 ? Math.round(totalBsmArea / units) : (defaultArea || 50);
      const bsmPrice = Number(basementPricePerSqm) || Number(pricePerSqm) || 0;
      const { prefix: bPrefix, num: bStartNum, padLen: bPadLen } = parseStartNum(basementStartNumber || 'B-01');
      const bsmPerSection = Math.ceil(units / bsmSections);
      let bsmIdx = 0;
      for (let sec = 1; sec <= bsmSections && bsmIdx < units; sec++) {
        for (let u = 0; u < bsmPerSection && bsmIdx < units; u++, bsmIdx++) {
          apartments.push({
            tenantId: req.tenantId, projectId, entrance: sec, floor: -1,
            number: makeNum(bPrefix, bStartNum + bsmIdx, bPadLen),
            area: areaPerUnit, pricePerSqm: bsmPrice,
            totalPrice: areaPerUnit * bsmPrice,
            status: 'available', createdBy: req.user._id,
            type: 'commercial', unitType: 'basement',
          });
        }
      }
    }

    if (parkingUnits > 0) {
      const pUnits = Number(parkingUnits);
      const prkSections = Math.max(1, Number(parkingEntrances) || 1);
      const totalParkArea = Number(parkingTotalArea) || 0;
      const areaPerPark = totalParkArea > 0 ? Math.round(totalParkArea / pUnits) : 25;
      const pPrice = Number(parkingPricePerSqm) || Number(pricePerSqm) || 0;
      const { prefix: pPrefix, num: pStartNum, padLen: pPadLen } = parseStartNum(parkingStartNumber || 'P-01');
      const prkPerSection = Math.ceil(pUnits / prkSections);
      let prkIdx = 0;
      for (let sec = 1; sec <= prkSections && prkIdx < pUnits; sec++) {
        for (let u = 0; u < prkPerSection && prkIdx < pUnits; u++, prkIdx++) {
          apartments.push({
            tenantId: req.tenantId, projectId, entrance: sec, floor: -2,
            number: makeNum(pPrefix, pStartNum + prkIdx, pPadLen),
            area: areaPerPark, pricePerSqm: pPrice,
            totalPrice: areaPerPark * pPrice,
            status: 'available', createdBy: req.user._id,
            type: 'commercial', unitType: 'parking',
          });
        }
      }
    }
    const result = await Apartment.insertMany(apartments, { ordered: false });
    return created(res, { count: result.length }, `${result.length} квартира яратилди`);
  } catch (err) { next(err); }
});

module.exports = router;
