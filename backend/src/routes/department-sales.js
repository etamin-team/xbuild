const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');

const SALES_ROLES = ['admin', 'super_admin', 'sales_manager', 'accountant'];
const Sale = require('../models/sales-department/DepartmentSale');
const LegacySale = require('../models/Sale');
const Apartment = require('../models/sales-department/SalesApartment');
const Client = require('../models/sales-department/SalesClient');
const Project = require('../models/sales-department/SalesProject');
const User = require('../models/User');
const PromoCode = require('../models/sales-department/SalesPromoCode');
const ContractTemplate = require('../models/sales-department/ContractTemplate');
const GeneratedContract = require('../models/sales-department/GeneratedContract');
const { buildContractHtml } = require('../utils/contractTemplate');
const { success, created, paginated, notFound, error } = require('../utils/response');
const { computeTotalDebt, sumSalePaid } = require('../utils/finance');
const {
  resolveCashRegister,
  createCashFromSalePayment,
  cancelSalePaymentCash,
} = require('../utils/salePaymentCash');
const AppError = require('../utils/AppError');
const { uploadFile } = require('../utils/s3Storage');
const {
  buildContractFields,
  renderDocx,
  convertToPdf,
  downloadBuffer,
} = require('../services/contractGenerator');
const { sanitizeObjectIds, optionalObjectId } = require('../utils/objectIds');

const OPTIONAL_SALE_OBJECT_ID_KEYS = [
  'salesManagerId', 'promoCodeId', 'contractTemplateId', 'cancelledBy',
];

const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

async function generateContractForSale({ sale, client, apartment, project, manager, templateId, mixedPayment, tenantId, user }) {
  const template = await ContractTemplate.findOne({ _id: templateId, tenantId, isActive: true });
  if (!template) throw new Error('Shablon topilmadi');

  const fields = buildContractFields({ sale, client, apartment, project, manager, mixedPayment });
  const templateBuffer = await downloadBuffer(template.fileUrl);
  const docxBuffer = renderDocx(templateBuffer, fields);

  const baseName = (template.name || 'contract').replace(/[^\p{L}\p{N}_-]+/gu, '_');
  const fileName = `${baseName}_${sale.contractNumber || sale._id}.docx`;

  const docxUploaded = await uploadFile({
    buffer: docxBuffer,
    originalName: fileName,
    mimeType: DOCX_MIME,
    folder: `contracts/${String(sale._id)}`,
    tenantId: tenantId?.toString(),
  });

  let pdfUrl = '', pdfKey = '', pdfSkipped = false, pdfError = '';
  const pdfResult = await convertToPdf(docxBuffer);
  if (pdfResult.buffer) {
    const pdfUploaded = await uploadFile({
      buffer: pdfResult.buffer,
      originalName: fileName.replace(/\.docx$/i, '.pdf'),
      mimeType: 'application/pdf',
      folder: `contracts/${String(sale._id)}`,
      tenantId: tenantId?.toString(),
    });
    pdfUrl = pdfUploaded.url;
    pdfKey = pdfUploaded.key;
  } else {
    pdfSkipped = true;
    pdfError = pdfResult.error || '';
  }

  return GeneratedContract.create({
    tenantId,
    saleId: sale._id,
    templateId: template._id,
    templateName: template.name,
    fileName,
    docxUrl: docxUploaded.url,
    docxKey: docxUploaded.key,
    pdfUrl, pdfKey, pdfSkipped, pdfError,
    fields,
    mixedPayment: mixedPayment || { cashAmount: 0, mortgageAmount: 0 },
    generatedBy: user._id,
    generatedByName: `${user.firstName || ''} ${user.lastName || ''}`.trim(),
  });
}

router.use(authenticate);
router.use(authorize(...SALES_ROLES));

router.get('/dashboard', async (req, res, next) => {
  try {
    const tenantId = req.tenantId;
    const [projects, sales, apartments] = await Promise.all([
      Project.find({ tenantId, isActive: true }),
      Sale.find({ tenantId, status: { $ne: 'cancelled' } }),
      Apartment.find({ tenantId }),
    ]);

    const totalRevenue = sales.reduce((s, x) => s + (x.totalPrice || 0), 0);
    const totalPaid = sales.reduce((s, x) => s + sumSalePaid(x), 0);
    const totalDebt = computeTotalDebt(totalRevenue, totalPaid);

    const aptStats = {
      total: apartments.length,
      available: apartments.filter(a => a.status === 'available').length,
      reserved: apartments.filter(a => a.status === 'reserved').length,
      sold: apartments.filter(a => a.status === 'sold').length,
      blocked: apartments.filter(a => a.status === 'blocked').length,
    };

    const MONTHS_UZ = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];
    const buckets = {};
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      buckets[key] = { month: MONTHS_UZ[d.getMonth()], income: 0, expense: 0, order: i };
    }

    const addToBucket = (date, amount) => {
      if (!date || !amount) return;
      const d = new Date(date);
      if (isNaN(d)) return;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      if (buckets[key]) buckets[key].income += Number(amount) || 0;
    };

    for (const sale of sales) {
      addToBucket(sale.contractDate || sale.saleDate || sale.createdAt, sale.initialPayment || 0);
      for (const p of (sale.paymentSchedule || [])) {
        if (p.paidAmount && p.paidDate) addToBucket(p.paidDate, p.paidAmount);
      }
    }

    const cashflow = Object.values(buckets)
      .sort((a, b) => b.order - a.order)
      .map(({ month, income, expense }) => ({ month, income, expense }));

    return success(res, {
      totalRevenue, totalPaid, totalDebt,
      activeProjects: projects.filter(p => p.status === 'in_progress').length,
      completedProjects: projects.filter(p => p.status === 'completed').length,
      totalProjects: projects.length,
      totalSales: sales.length,
      apartmentStats: aptStats,
      cashflow,
    });
  } catch (err) { next(err); }
});

function addMonths(date, months) {
  const next = new Date(date);
  next.setMonth(next.getMonth() + months);
  return next;
}

function roundMoney(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function buildPaymentSchedule({ paymentType, totalPrice, initialPayment, contractDate, installmentMonths, installmentAmount, paymentPlanMethod }) {
  if (!['installment', 'mortgage', 'mixed'].includes(paymentType)) return [];

  const principalBase = roundMoney(Math.max(0, Number(totalPrice || 0) - Number(initialPayment || 0)));
  if (!principalBase) return [];

  const startDate = contractDate ? new Date(contractDate) : new Date();
  const months = Math.max(1, Number(installmentMonths || 0) || 12);
  const mode = paymentPlanMethod || (Number(installmentAmount || 0) > 0 ? 'monthly_amount' : 'auto');
  const inputAmount = Math.max(0, Number(installmentAmount || 0));
  const schedule = [];
  let remainingPrincipal = principalBase;
  const basePayment = roundMoney(principalBase / months);

  for (let index = 0; index < months; index += 1) {
    const isLast = index === months - 1;
    let paymentAmount = basePayment;

    if (mode === 'monthly_amount' && inputAmount > 0) {
      paymentAmount = inputAmount;
    } else if (mode === 'percentage' && inputAmount > 0) {
      paymentAmount = roundMoney(principalBase * (inputAmount / 100));
    }

    if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
      paymentAmount = basePayment;
    }

    if (isLast || paymentAmount >= remainingPrincipal) {
      paymentAmount = roundMoney(remainingPrincipal);
    }

    const principalAmount = paymentAmount;
    remainingPrincipal = roundMoney(remainingPrincipal - principalAmount);

    schedule.push({
      dueDate: addMonths(startDate, index + 1),
      amount: paymentAmount,
      principalAmount,
      status: 'unpaid',
    });
  }

  if (remainingPrincipal > 0) {
    schedule.push({
      dueDate: addMonths(startDate, months + 1),
      amount: roundMoney(remainingPrincipal),
      principalAmount: roundMoney(remainingPrincipal),
      status: 'unpaid',
    });
  }

  return schedule;
}

function recomputeSaleAmounts(sale) {
  const scheduleTotal = (sale.paymentSchedule || []).reduce((sum, item) => sum + (Number(item.amount) || 0), 0);

  const schedulePaidDirect   = (sale.paymentSchedule || []).reduce((sum, item) => sum + Math.min(Number(item.paidAmount) || 0, Number(item.amount) || 0), 0);
  const scheduleReserveApplied = (sale.paymentSchedule || []).reduce((sum, item) => sum + (Number(item.reserveApplied) || 0), 0);
  const reserve = Number(sale.reserveBalance || 0);
  const payableTotal = roundMoney((sale.initialPayment || 0) + scheduleTotal);
  const totalPaid    = roundMoney((sale.initialPayment || 0) + schedulePaidDirect + scheduleReserveApplied + reserve);
  sale.remainingAmount = Math.max(0, roundMoney(payableTotal - totalPaid));
  sale.status = sale.remainingAmount === 0 ? 'completed' : 'active';
}

function distributeReserve(sale) {
  let pool = 0;

  for (const item of (sale.paymentSchedule || [])) {
    item.reserveApplied = 0;

    const directPaid = roundMoney(Math.max(0, Number(item.paidAmount) || 0));
    const planned    = roundMoney(Math.max(0, Number(item.amount)    || 0));

    const overpayment = Math.max(0, directPaid - planned);

    const directCovered = Math.min(directPaid, planned);
    const gap = Math.max(0, planned - directCovered);
    const priorPool = roundMoney(pool);
    if (gap > 0 && priorPool > 0) {
      const applying = Math.min(gap, priorPool);
      item.reserveApplied = applying;
      pool = roundMoney(pool - applying);
    }

    pool = roundMoney(pool + overpayment);

    const effective = roundMoney(directCovered + item.reserveApplied);
    if (planned > 0 && effective >= planned) {
      item.status = 'paid';
      if (!item.paidDate) item.paidDate = new Date();
    } else if (effective > 0) {
      item.status = 'partial';
      if (!item.paidDate) item.paidDate = new Date();
    } else if (item.status !== 'overdue') {
      item.status = 'unpaid';
      item.paidDate = undefined;
    }
  }

  sale.reserveBalance = roundMoney(pool);
}

function shouldRefreshPaymentSchedule(sale) {
  const financedPaymentTypes = ['installment', 'mortgage', 'mixed'];
  if (!financedPaymentTypes.includes(sale.paymentType)) return false;

  const principalBase = Math.max(0, Number(sale.totalPrice || 0) - Number(sale.initialPayment || 0));
  if (!principalBase) return false;
  if (!sale.paymentSchedule?.length) return true;

  const hasDetailedBreakdown = sale.paymentSchedule.every((item) => Number(item.principalAmount || 0) >= 0);

  return !hasDetailedBreakdown;
}

function refreshScheduleIfNeeded(sale) {
  if (!shouldRefreshPaymentSchedule(sale)) return false;

  const freshSchedule = buildPaymentSchedule({
    paymentType: sale.paymentType,
    totalPrice: sale.totalPrice,
    initialPayment: sale.initialPayment,
    contractDate: sale.contractDate || sale.saleDate,
    installmentMonths: sale.installmentMonths,
    installmentAmount: sale.installmentAmount,
    paymentPlanMethod: sale.paymentPlanMethod,
  });

  sale.paymentSchedule = freshSchedule.map((item, index) => {
    const existing = sale.paymentSchedule?.[index];
    return {
      ...item,
      paidAmount: existing?.paidAmount || 0,
      paidDate: existing?.paidDate,
      status: existing?.status || item.status,
      note: existing?.note || '',
    };
  });

  recomputeSaleAmounts(sale);
  return true;
}

router.post('/validate-promo', async (req, res, next) => {
  try {
    const { code, apartmentPrice } = req.body;
    if (!code) return error(res, 'Promo kodi kiritilmadi', 400);

    const promo = await PromoCode.findOne({ code: String(code).toUpperCase().trim() });
    if (!promo) return error(res, 'Promo kod topilmadi', 404);
    if (!promo.isActive) return error(res, 'Promo kod faol emas', 400);
    if (promo.validUntil && new Date(promo.validUntil) < new Date()) return error(res, 'Promo kodning muddati tugagan', 400);
    if (promo.maxUses > 0 && promo.usedCount >= promo.maxUses) return error(res, 'Promo koddan foydalanish cheklovi tugagan', 400);
    if (promo.type === 'days') return error(res, 'Bu promo kod kvartira uchun ishlatib bo`lmaydi', 400);

    if (promo.scope === 'tenant' && String(promo.tenantId) !== String(req.tenantId)) {
      return error(res, 'Bu promo kod sizning kompaniyangiz uchun mo`ljallangan emas', 403);
    }

    const price = Number(apartmentPrice || 0);
    let discountAmount = 0;
    if (promo.type === 'percent') {
      discountAmount = Math.round(price * (promo.value / 100));
    } else if (promo.type === 'fixed') {
      discountAmount = Math.min(promo.value, price);
    }

    return success(res, {
      code: promo.code,
      type: promo.type,
      value: promo.value,
      description: promo.description,
      discountAmount,
      finalPrice: Math.max(0, price - discountAmount),
    });
  } catch (err) { next(err); }
});

router.get('/', async (req, res, next) => {
  try {
    const { page = 1, limit = 20, projectId, status, dateFrom, dateTo, search } = req.query;
    const isAdmin = ['admin', 'super_admin'].includes(req.user.role);
    const filter = {};

    if (!isAdmin) filter.tenantId = req.tenantId;
    if (projectId) filter.projectId = projectId;
    if (status) filter.status = status;
    if (req.user.role === 'sales_manager') filter.salesManagerId = req.user._id;

    const andConditions = [];

    if (dateFrom || dateTo) {
      const df = {};
      if (dateFrom) df.$gte = new Date(dateFrom);
      if (dateTo) df.$lte = new Date(dateTo + 'T23:59:59.999Z');
      andConditions.push({ $or: [
        { contractDate: df },
        { contractDate: { $in: [null, ''] }, createdAt: df },
        { contractDate: { $exists: false }, createdAt: df },
      ]});
    }

    if (search) {
      const re = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      const clientFilter = { $or: [{ firstName: re }, { lastName: re }, { phone: re }] };
      if (!isAdmin) clientFilter.tenantId = req.tenantId;
      const matchingClients = await Client.find(clientFilter).select('_id');
      const clientIds = matchingClients.map(c => c._id);
      andConditions.push({ $or: [
        { clientId: { $in: clientIds } },
        { contractNumber: re },
      ]});
    }

    if (andConditions.length) filter.$and = andConditions;

    const apartmentPopulate = {
      path: 'apartmentId',
      model: 'SalesApartment',
      select: 'number floor area entrance linkedUnitId linkedUnitAt linkedBasementId linkedBasementAt',
      populate: [
        { path: 'linkedUnitId', model: 'SalesApartment', select: 'number floor area unitType totalPrice linkedUnitAt' },
        { path: 'linkedBasementId', model: 'SalesApartment', select: 'number floor area unitType totalPrice linkedBasementAt' },
      ],
    };

    const [departmentSales, legacySales] = await Promise.all([
      Sale.find(filter)
        .populate('clientId', 'firstName lastName phone')
        .populate(apartmentPopulate)
        .populate('salesManagerId', 'firstName lastName')
        .sort({ createdAt: -1 })
        .lean(),
      LegacySale.find(filter)
        .populate({ path: 'clientId', model: 'SalesClient', select: 'firstName lastName phone' })
        .populate(apartmentPopulate)
        .populate('salesManagerId', 'firstName lastName')
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    const seen = new Set();
    const merged = [];
    for (const s of [...departmentSales, ...legacySales]) {
      const key = String(s._id);
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(s);
    }
    merged.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

    const total = merged.length;
    const start = (Number(page) - 1) * Number(limit);
    const data = merged.slice(start, start + Number(limit));
    return paginated(res, data, total, page, limit);
  } catch (err) { next(err); }
});

router.post('/:id/cancel', async (req, res, next) => {
  try {
    const role = req.user?.role;
    if (!['admin', 'super_admin'].includes(role)) {
      return error(res, 'Faqat admin bekor qila oladi', 403);
    }

    const { reason } = req.body;
    if (!reason?.trim()) return error(res, 'Bekor qilish sababini kiriting', 400);

    const sale = await Sale.findOne({ _id: req.params.id, tenantId: req.tenantId })
      .populate('clientId', 'firstName lastName');
    if (!sale) return notFound(res, 'Shartnoma topilmadi');
    if (sale.status === 'cancelled') return error(res, 'Shartnoma allaqachon bekor qilingan', 400);

    const schedulePaid = (sale.paymentSchedule || []).reduce((s, p) => s + (p.paidAmount || 0), 0);
    const totalPaid = (sale.initialPayment || 0) + schedulePaid;

    const now = new Date();

    sale.status             = 'cancelled';
    sale.cancelledAt        = now;
    sale.cancellationReason = reason.trim();
    sale.cancelledBy        = req.user._id;
    await sale.save();

    const apt = await Apartment.findById(sale.apartmentId);
    if (apt) {
      apt.saleHistory.push({
        saleId:             sale._id,
        clientId:           sale.clientId?._id || sale.clientId,
        clientName:         `${sale.clientId?.firstName || ''} ${sale.clientId?.lastName || ''}`.trim(),
        contractNumber:     sale.contractNumber,
        paymentType:        sale.paymentType,
        totalPrice:         sale.totalPrice,
        totalPaid,
        soldAt:             sale.contractDate || sale.saleDate || sale.createdAt,
        cancelledAt:        now,
        cancellationReason: reason.trim(),
        status:             'cancelled',
      });
      apt.status   = 'available';
      apt.clientId = null;
      apt.saleId   = null;
      await apt.save();
    }

    return success(res, sale, 'Shartnoma bekor qilindi');
  } catch (err) { next(err); }
});

router.post('/', async (req, res, next) => {
  try {
    const apt = await Apartment.findOne({ _id: req.body.apartmentId, tenantId: req.tenantId });
    if (!apt) return notFound(res, 'Apartment not found');
    if (apt.status === 'sold') return error(res, 'Apartment already sold', 400);
    if (apt.status === 'reserved' && String(apt.clientId || '') !== String(req.body.clientId || '')) {
      return error(res, 'Apartment already reserved for another client', 400);
    }

    const client = await Client.findOne({ _id: req.body.clientId, tenantId: req.tenantId });
    if (!client) return notFound(res, 'Client not found');

    const [project, manager] = await Promise.all([
      Project.findOne({ _id: req.body.projectId || apt.projectId, tenantId: req.tenantId }),
      User.findOne({ _id: req.body.salesManagerId || req.user._id, tenantId: req.tenantId }).select('firstName lastName middleName phone email'),
    ]);

    const contractNumber = `CTR-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const originalPrice = Number(req.body.totalPrice || apt.totalPrice || 0);

    let promoCodeDoc = null;
    let promoDiscount = 0;
    if (req.body.promoCode) {
      promoCodeDoc = await PromoCode.findOne({ code: String(req.body.promoCode).toUpperCase().trim() });
      if (!promoCodeDoc) return error(res, 'Promo kod topilmadi', 404);
      if (!promoCodeDoc.isActive) return error(res, 'Promo kod faol emas', 400);
      if (promoCodeDoc.validUntil && new Date(promoCodeDoc.validUntil) < new Date()) return error(res, 'Promo kodning muddati tugagan', 400);
      if (promoCodeDoc.maxUses > 0 && promoCodeDoc.usedCount >= promoCodeDoc.maxUses) return error(res, 'Promo koddan foydalanish cheklovi tugagan', 400);
      if (promoCodeDoc.type === 'days') return error(res, 'Bu promo kod kvartira uchun ishlatib bo`lmaydi', 400);
      if (promoCodeDoc.scope === 'tenant' && String(promoCodeDoc.tenantId) !== String(req.tenantId)) {
        return error(res, 'Bu promo kod sizning kompaniyangiz uchun mo`ljallangan emas', 403);
      }

      if (promoCodeDoc.type === 'percent') {
        promoDiscount = Math.round(originalPrice * (promoCodeDoc.value / 100));
      } else if (promoCodeDoc.type === 'fixed') {
        promoDiscount = Math.min(promoCodeDoc.value, originalPrice);
      }
    }

    const totalPrice = Math.max(0, originalPrice - promoDiscount);
    const initialPayment = Number(req.body.initialPayment || 0);
    const remainingAmount = Math.max(0, totalPrice - initialPayment);
    const dealType = req.body.dealType || 'purchase';
    const financedPaymentTypes = ['installment', 'mortgage', 'mixed'];

    if (financedPaymentTypes.includes(req.body.paymentType) && remainingAmount <= 0) {
      return error(res, 'Muddatli, ipoteka yoki aralash to`lov uchun boshlang`ich to`lov jami narxdan kichik bo`lishi shart', 400);
    }

    const clientUpdates = {};
    ['firstName', 'lastName', 'middleName', 'phone', 'address', 'passportNumber', 'passportIssued', 'pinfl'].forEach((field) => {
      if (req.body.clientData?.[field]) clientUpdates[field] = req.body.clientData[field];
    });
    if (Object.keys(clientUpdates).length) {
      Object.assign(client, clientUpdates);
      await client.save();
    }

    const mixedPayment = req.body.mixedPayment && req.body.paymentType === 'mixed'
      ? {
          cashAmount: Math.max(0, Number(req.body.mixedPayment.cashAmount || 0)),
          mortgageAmount: Math.max(0, Number(req.body.mixedPayment.mortgageAmount || 0)),
        }
      : { cashAmount: 0, mortgageAmount: 0 };

    const body = { ...req.body };
    sanitizeObjectIds(body, OPTIONAL_SALE_OBJECT_ID_KEYS);

    const sale = new Sale({
      ...body, tenantId: req.tenantId, contractNumber,
      salesManagerId: optionalObjectId(body.salesManagerId) || req.user._id,
      totalPrice,
      initialPayment,
      remainingAmount,
      dealType,
      installmentMonths: Number(req.body.installmentMonths || 0),
      installmentAmount: Number(req.body.installmentAmount || 0),
      paymentPlanMethod: req.body.paymentPlanMethod || 'auto',
      mixedPayment,
      createdBy: req.user._id,
      commissionRate: Number(req.body.commissionRate || 0),
      commissionAmount: Math.round(totalPrice * (Number(req.body.commissionRate || 0) / 100)),

      ...(promoCodeDoc ? {
        promoCodeId:    promoCodeDoc._id,
        promoCode:      promoCodeDoc.code,
        promoCodeType:  promoCodeDoc.type,
        promoCodeValue: promoCodeDoc.value,
        promoDiscount,
        originalPrice,
      } : {}),
    });

    if (dealType !== 'reservation') {
      sale.paymentSchedule = buildPaymentSchedule({
        paymentType: sale.paymentType,
        totalPrice,
        initialPayment,
        contractDate: sale.contractDate || sale.saleDate,
        installmentMonths: sale.installmentMonths,
        installmentAmount: sale.installmentAmount,
        paymentPlanMethod: sale.paymentPlanMethod,
        interestRate: sale.interestRate,
      });
      recomputeSaleAmounts(sale);
    } else {

      sale.remainingAmount = Math.max(0, totalPrice - initialPayment);
    }

    let contractHtml = '';
    let contractSnapshot = {};
    if (dealType !== 'reservation') {
      const { html, snapshot } = buildContractHtml({
        sale,
        apartment: apt,
        client,
        project,
        manager,
        contract: req.body.contractData || {},
      });
      contractHtml = html;
      contractSnapshot = snapshot;
      sale.contractSnapshot = contractSnapshot;
      sale.documents = [{
        name: `${contractSnapshot.contractTitle} №${contractNumber}.doc`,
        type: 'contract',
        content: contractHtml,
        createdAt: new Date(),
      }];
    }
    await sale.save();

    if (promoCodeDoc) {
      const appliedByUser = manager || req.user;
      promoCodeDoc.usedCount += 1;
      promoCodeDoc.usedBy.push({
        tenantId:       req.tenantId,
        tenantName:     req.user.tenantId?.name || '',
        usedAt:         new Date(),
        saleId:         sale._id,
        apartmentId:    apt._id,
        apartmentNumber: apt.number,
        clientId:       client._id,
        clientName:     `${client.firstName || ''} ${client.lastName || ''}`.trim(),
        appliedById:    req.user._id,
        appliedByName:  `${appliedByUser?.firstName || ''} ${appliedByUser?.lastName || ''}`.trim(),
        appliedByRole:  req.user.role,
        discountAmount: promoDiscount,
        originalPrice,
      });
      await promoCodeDoc.save();
    }

    const apartmentStatus = dealType === 'reservation'
      ? 'reserved'
      : 'sold';

    await Apartment.findByIdAndUpdate(req.body.apartmentId, {
      status: apartmentStatus,
      clientId: req.body.clientId, saleId: sale._id,
      reservedUntil: dealType === 'reservation' && req.body.reservedUntil ? req.body.reservedUntil : null,
    });
    client.status = dealType === 'reservation' ? 'reserved' : 'sold';
    if (dealType !== 'reservation' && contractHtml) {
      client.documents = [
        {
          name: `${contractSnapshot.contractTitle} №${contractNumber}.doc`,
          type: 'contract',
          content: contractHtml,
          saleId: sale._id,
          createdAt: new Date(),
        },
        ...(client.documents || []),
      ];
    }
    client.activities = [
      {
        type: 'status_change',
        description: `${dealType === 'reservation' ? 'Bron qilindi' : 'Xarid qilindi'}: квартира №${apt.number}, shartnoma №${contractNumber}${promoDiscount > 0 ? `, промокод: ${promoCodeDoc.code} (-${new Intl.NumberFormat('uz-UZ').format(promoDiscount)} сўм)` : ''}`,
        date: new Date(),
        createdBy: req.user._id,
      },
      ...(client.activities || []),
    ];
    await client.save();

    let generatedContract = null;
    if (optionalObjectId(req.body.contractTemplateId) && dealType !== 'reservation') {
      try {
        generatedContract = await generateContractForSale({
          sale, client, apartment: apt, project, manager,
          templateId: optionalObjectId(req.body.contractTemplateId),
          mixedPayment: sale.mixedPayment,
          tenantId: req.tenantId,
          user: req.user,
        });
        console.log(`[contracts] auto-generated saleId=${sale._id} contractId=${generatedContract._id} pdfSkipped=${generatedContract.pdfSkipped}`);
      } catch (genErr) {
        console.error(`[contracts] auto-generate FAILED for saleId=${sale._id}:`, genErr?.message);
      }
    }

    const responsePayload = generatedContract
      ? { ...(sale.toObject?.() || sale), generatedContract }
      : sale;

    return created(res, responsePayload, dealType === 'reservation' ? 'Bron yaratildi' : 'Shartnoma yaratildi');
  } catch (err) { next(err); }
});

router.get('/stats', async (req, res, next) => {
  try {
    const filter = { tenantId: req.tenantId };
    if (req.user.role === 'sales_manager') filter.salesManagerId = req.user._id;
    const sales = await Sale.find(filter);
    const totalRevenue = sales.reduce((s, x) => s + (x.totalPrice || 0), 0);
    const totalPaid = sales.reduce((sum, sale) => sum + sumSalePaid(sale), 0);
    const totalDebt = computeTotalDebt(totalRevenue, totalPaid);
    const overdue = sales.filter(s => {
      const next = s.paymentSchedule?.find(p => p.status === 'overdue');
      return !!next;
    }).length;
    return success(res, { totalSales: sales.length, totalRevenue, totalPaid, totalDebt, overdue });
  } catch (err) { next(err); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const isAdmin = ['admin', 'super_admin'].includes(req.user.role);
    const idFilter = isAdmin ? { _id: req.params.id } : { _id: req.params.id, tenantId: req.tenantId };
    let sale = await Sale.findOne(idFilter)
      .populate('clientId')
      .populate({
        path: 'apartmentId',
        populate: [
          { path: 'linkedUnitId', select: 'number floor area unitType totalPrice linkedUnitAt' },
          { path: 'linkedBasementId', select: 'number floor area unitType totalPrice linkedBasementAt' },
          { path: 'projectId', select: 'name address' },
        ],
      })
      .populate('projectId', 'name address')
      .populate('salesManagerId', 'firstName lastName');

    if (!sale) {
      sale = await LegacySale.findOne(idFilter)
        .populate({ path: 'clientId', model: 'SalesClient' })
        .populate({
          path: 'apartmentId',
          model: 'SalesApartment',
          populate: [
            { path: 'linkedUnitId', model: 'SalesApartment', select: 'number floor area unitType totalPrice linkedUnitAt' },
            { path: 'linkedBasementId', model: 'SalesApartment', select: 'number floor area unitType totalPrice linkedBasementAt' },
            { path: 'projectId', model: 'SalesProject', select: 'name address' },
          ],
        })
        .populate({ path: 'projectId', model: 'SalesProject', select: 'name address' })
        .populate('salesManagerId', 'firstName lastName');
    }
    if (!sale) return notFound(res);
    if (refreshScheduleIfNeeded(sale)) {
      await sale.save();
    }
    return success(res, sale);
  } catch (err) { next(err); }
});

router.put('/:id', async (req, res, next) => {
  try {
    const sale = await Sale.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!sale) return notFound(res);
    const body = { ...req.body };
    sanitizeObjectIds(body, OPTIONAL_SALE_OBJECT_ID_KEYS);
    Object.assign(sale, body);

    const paymentFieldsChanged = ['paymentType', 'totalPrice', 'initialPayment', 'contractDate', 'installmentMonths', 'installmentAmount', 'paymentPlanMethod']
      .some((field) => Object.prototype.hasOwnProperty.call(req.body, field));

    if (paymentFieldsChanged) {
      sale.paymentSchedule = buildPaymentSchedule({
        paymentType: sale.paymentType,
        totalPrice: sale.totalPrice,
        initialPayment: sale.initialPayment,
        contractDate: sale.contractDate || sale.saleDate,
        installmentMonths: sale.installmentMonths,
        installmentAmount: sale.installmentAmount,
        paymentPlanMethod: sale.paymentPlanMethod,
      });
      sale.paymentHistory = [];
      recomputeSaleAmounts(sale);
    }

    await sale.save();
    return success(res, sale, 'Updated');
  } catch (err) { next(err); }
});

router.post('/:id/payment', async (req, res, next) => {
  try {
    const {
      scheduleItemId,
      paidAmount,
      paidDate,
      cashRegisterId,
      currency,
      category,
    } = req.body;
    const sale = await Sale.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!sale) return notFound(res);

    const amount = Number(paidAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return error(res, 'Тўлов суммаси нотўғри', 400);
    }

    try {
      await resolveCashRegister(req.tenantId, cashRegisterId, currency || sale.currency || 'UZS');
    } catch (regErr) {
      if (regErr instanceof AppError) return error(res, regErr.message, regErr.statusCode);
      throw regErr;
    }

    const item = sale.paymentSchedule.id(scheduleItemId);
    if (!item) return notFound(res, 'Payment schedule item not found');

    const snapshot = {
      paidAmount: item.paidAmount,
      paidDate: item.paidDate,
      status: item.status,
      historyLen: sale.paymentHistory.length,
    };

    item.paidAmount = amount;
    item.paidDate = paidDate || new Date();
    item.status = amount >= item.amount ? 'paid' : 'unpaid';
    sale.paymentHistory.push({
      paymentScheduleId: item._id,
      paidDate: item.paidDate,
      amount,
      status: item.status,
      createdBy: req.user._id,
    });
    const historyEntry = sale.paymentHistory[sale.paymentHistory.length - 1];

    distributeReserve(sale);
    recomputeSaleAmounts(sale);
    await sale.save();

    let cashResult;
    try {
      cashResult = await createCashFromSalePayment({
        tenantId: req.tenantId,
        userId: req.user._id,
        sale,
        scheduleItem: item,
        amount,
        paidDate: item.paidDate,
        cashRegisterId,
        currency,
        category,
        notes: req.body.notes || '',
      });
    } catch (cashErr) {
      item.paidAmount = snapshot.paidAmount;
      item.paidDate = snapshot.paidDate;
      item.status = snapshot.status;
      sale.paymentHistory.splice(snapshot.historyLen);
      distributeReserve(sale);
      recomputeSaleAmounts(sale);
      await sale.save();
      if (cashErr instanceof AppError) return error(res, cashErr.message, cashErr.statusCode);
      return error(res, cashErr.message || 'Касса операциясини яратиб бўлмади', 500);
    }

    if (cashResult?.tx && historyEntry && !historyEntry.cashTransactionId) {
      historyEntry.cashTransactionId = cashResult.tx._id;
      try {
        await sale.save();
      } catch (linkErr) {
        if (cashResult.created) {
          await cancelSalePaymentCash(cashResult.tx, req.user._id, 'Sale link failed');
        }
        item.paidAmount = snapshot.paidAmount;
        item.paidDate = snapshot.paidDate;
        item.status = snapshot.status;
        sale.paymentHistory.splice(snapshot.historyLen);
        distributeReserve(sale);
        recomputeSaleAmounts(sale);
        await sale.save();
        return error(res, 'Тўловни кассага боғлаб бўлмади', 500);
      }
    }

    return success(res, sale, 'To\'lov qayd etildi');
  } catch (err) { next(err); }
});

router.put('/:id/payment/:scheduleItemId', async (req, res, next) => {
  try {
    const sale = await Sale.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!sale) return notFound(res);

    const item = sale.paymentSchedule.id(req.params.scheduleItemId);
    if (!item) return notFound(res, 'Payment schedule item not found');

    const snapshot = {
      paidAmount: item.paidAmount,
      paidDate: item.paidDate,
      status: item.status,
      dueDate: item.dueDate,
      amount: item.amount,
      note: item.note,
      paymentMethod: item.paymentMethod,
      bankName: item.bankName,
      bankAccount: item.bankAccount,
      historyLen: sale.paymentHistory.length,
    };

    if (req.body.paymentDate) item.dueDate = req.body.paymentDate;
    if (req.body.paymentAmount != null) item.amount = Math.round(Number(req.body.paymentAmount || 0));
    if (req.body.paidAmount != null) item.paidAmount = Math.round(Number(req.body.paidAmount || 0));
    if (req.body.paidDate) item.paidDate = req.body.paidDate;
    if (req.body.note !== undefined) item.note = req.body.note;
    if (req.body.paymentMethod !== undefined) item.paymentMethod = req.body.paymentMethod || null;
    if (req.body.bankName !== undefined) item.bankName = req.body.bankName;
    if (req.body.bankAccount !== undefined) item.bankAccount = req.body.bankAccount;

    if (req.body.paymentStatus === 'unpaid') {
      item.paidAmount = 0;
      item.paidDate = undefined;
    }

    if (req.body.paymentStatus === 'paid' && !item.paidAmount) {
      item.paidAmount = item.amount;
    }

    distributeReserve(sale);

    const shouldCreateCash = ['paid', 'partial'].includes(item.status)
      && Number(item.paidAmount) > 0
      && (
        req.body.paymentStatus === 'paid'
        || req.body.paidAmount != null
        || Number(item.paidAmount) !== Number(snapshot.paidAmount || 0)
      );

    if (shouldCreateCash) {
      try {
        await resolveCashRegister(
          req.tenantId,
          req.body.cashRegisterId,
          req.body.currency || sale.currency || 'UZS',
        );
      } catch (regErr) {
        item.paidAmount = snapshot.paidAmount;
        item.paidDate = snapshot.paidDate;
        item.status = snapshot.status;
        item.dueDate = snapshot.dueDate;
        item.amount = snapshot.amount;
        item.note = snapshot.note;
        item.paymentMethod = snapshot.paymentMethod;
        item.bankName = snapshot.bankName;
        item.bankAccount = snapshot.bankAccount;
        distributeReserve(sale);
        recomputeSaleAmounts(sale);
        if (regErr instanceof AppError) return error(res, regErr.message, regErr.statusCode);
        throw regErr;
      }
    }

    let historyEntry = null;
    if (['paid', 'partial', 'overdue', 'unpaid'].includes(item.status)) {
      sale.paymentHistory.push({
        paymentScheduleId: item._id,
        paidDate: item.paidDate || new Date(),
        amount: item.paidAmount || 0,
        status: item.status,
        note: item.note,
        paymentMethod: item.paymentMethod || null,
        bankName: item.bankName || null,
        bankAccount: item.bankAccount || null,
        createdBy: req.user._id,
      });
      historyEntry = sale.paymentHistory[sale.paymentHistory.length - 1];
    }

    recomputeSaleAmounts(sale);
    await sale.save();

    if (shouldCreateCash && historyEntry) {
      let cashResult;
      try {
        cashResult = await createCashFromSalePayment({
          tenantId: req.tenantId,
          userId: req.user._id,
          sale,
          scheduleItem: item,
          amount: item.paidAmount,
          paidDate: item.paidDate || new Date(),
          cashRegisterId: req.body.cashRegisterId,
          currency: req.body.currency,
          category: req.body.category,
          notes: item.note || req.body.notes || '',
        });
      } catch (cashErr) {
        item.paidAmount = snapshot.paidAmount;
        item.paidDate = snapshot.paidDate;
        item.status = snapshot.status;
        item.dueDate = snapshot.dueDate;
        item.amount = snapshot.amount;
        item.note = snapshot.note;
        item.paymentMethod = snapshot.paymentMethod;
        item.bankName = snapshot.bankName;
        item.bankAccount = snapshot.bankAccount;
        sale.paymentHistory.splice(snapshot.historyLen);
        distributeReserve(sale);
        recomputeSaleAmounts(sale);
        await sale.save();
        if (cashErr instanceof AppError) return error(res, cashErr.message, cashErr.statusCode);
        return error(res, cashErr.message || 'Касса операциясини яратиб бўлмади', 500);
      }

      if (cashResult?.tx && !historyEntry.cashTransactionId) {
        historyEntry.cashTransactionId = cashResult.tx._id;
        try {
          await sale.save();
        } catch (linkErr) {
          if (cashResult.created) {
            await cancelSalePaymentCash(cashResult.tx, req.user._id, 'Sale link failed');
          }
          item.paidAmount = snapshot.paidAmount;
          item.paidDate = snapshot.paidDate;
          item.status = snapshot.status;
          item.dueDate = snapshot.dueDate;
          item.amount = snapshot.amount;
          item.note = snapshot.note;
          item.paymentMethod = snapshot.paymentMethod;
          item.bankName = snapshot.bankName;
          item.bankAccount = snapshot.bankAccount;
          sale.paymentHistory.splice(snapshot.historyLen);
          distributeReserve(sale);
          recomputeSaleAmounts(sale);
          await sale.save();
          return error(res, 'Тўловни кассага боғлаб бўлмади', 500);
        }
      }
    }

    return success(res, sale, 'Payment schedule updated');
  } catch (err) { next(err); }
});

module.exports = router;
