const express = require('express');
const multer = require('multer');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const ContractTemplate = require('../models/sales-department/ContractTemplate');
const GeneratedContract = require('../models/sales-department/GeneratedContract');

const Sale = require('../models/Sale');
const Apartment = require('../models/Apartment');
const Client = require('../models/Client');
const Project = require('../models/Project');
const User = require('../models/User');
const { uploadFile, deleteFile, SUPPORTED_MIME_TYPES } = require('../utils/s3Storage');
const {
  buildContractFields,
  extractPlaceholders,
  renderDocx,
  convertToPdf,
  downloadBuffer,
  checkLibreOffice,
  checkWord,
  docxToHtml,
  applyMappingsToDocx,
} = require('../services/contractGenerator');
const PDF_MIME = 'application/pdf';
const { PLACEHOLDER_CATALOG } = require('../utils/placeholderCatalog');
const { success, created, error, notFound } = require('../utils/response');

router.use(authenticate);

const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype !== DOCX_MIME) {
      return cb(new Error('Faqat .docx fayllar qabul qilinadi'));
    }
    cb(null, true);
  },
});

const log = (event, payload) => {
  try { console.log(`[contracts] ${event}`, JSON.stringify(payload)); } catch {  }
};

router.get('/templates', async (req, res, next) => {
  try {
    const { paymentType } = req.query;
    const filter = {
      isActive: true,
      $or: [
        { tenantId: req.tenantId },
        { isGlobal: true },
      ],
    };
    if (paymentType) filter.paymentTypes = paymentType;
    const templates = await ContractTemplate.find(filter)
      .populate('createdBy', 'firstName lastName role')
      .sort({ createdAt: -1 });
    log('templates.list', {
      tenantId: String(req.tenantId),
      userId:   String(req.user._id),
      role:     req.user.role,
      paymentType: paymentType || null,
      count:    templates.length,
    });
    return success(res, templates);
  } catch (e) { next(e); }
});

router.get('/templates/:id', async (req, res, next) => {
  try {
    const tpl = await ContractTemplate.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!tpl) return notFound(res, 'Shablon topilmadi');
    return success(res, tpl);
  } catch (e) { next(e); }
});

router.post('/templates', authorize('admin', 'super_admin'), (req, res, next) => {
  upload.single('file')(req, res, async (err) => {
    if (err) {
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
        return error(res, 'Fayl hajmi 10MB dan oshmasligi kerak', 400);
      }
      return error(res, err.message || 'Faylni yuklashda xato', 400);
    }
    try {
      if (!req.file) return error(res, 'Fayl topilmadi (field "file")', 400);

      const name = (req.body.name || req.file.originalname.replace(/\.docx$/i, '')).trim();
      const description = (req.body.description || '').trim();
      let paymentTypes = req.body.paymentTypes;
      if (typeof paymentTypes === 'string') {
        try { paymentTypes = JSON.parse(paymentTypes); }
        catch { paymentTypes = paymentTypes.split(',').map(s => s.trim()).filter(Boolean); }
      }
      if (!Array.isArray(paymentTypes) || !paymentTypes.length) {
        paymentTypes = ['installment', 'mortgage', 'mixed'];
      }
      const validPaymentTypes = ['cash', 'installment', 'mortgage', 'mixed'];
      paymentTypes = paymentTypes.filter(t => validPaymentTypes.includes(t));
      if (!paymentTypes.length) {
        return error(res, 'Kamida bitta to`lov turi tanlanishi shart', 400);
      }

      const placeholders = extractPlaceholders(req.file.buffer);

      const [processed, original] = await Promise.all([
        uploadFile({
          buffer: req.file.buffer,
          originalName: req.file.originalname,
          mimeType: req.file.mimetype,
          folder: 'contract-templates',
          tenantId: req.tenantId?.toString(),
        }),
        uploadFile({
          buffer: req.file.buffer,
          originalName: `original-${req.file.originalname}`,
          mimeType: req.file.mimetype,
          folder: 'contract-templates/originals',
          tenantId: req.tenantId?.toString(),
        }),
      ]);

      const isGlobal = req.user.role === 'super_admin' && req.body.isGlobal !== 'false' && req.body.isGlobal !== false;

      const tpl = await ContractTemplate.create({
        tenantId: req.tenantId,
        isGlobal,
        name,
        description,
        paymentTypes,
        fileUrl: processed.url,
        fileKey: processed.key,
        originalFileUrl: original.url,
        originalFileKey: original.key,
        originalName: req.file.originalname,
        size: req.file.size,
        placeholders,
        mappings: [],
        createdBy: req.user._id,
      });

      log('template.uploaded', { tenantId: String(req.tenantId), templateId: String(tpl._id), name, placeholders: placeholders.length, isGlobal });
      return created(res, tpl, 'Shablon yuklandi');
    } catch (e) { next(e); }
  });
});

router.put('/templates/:id', authorize('admin', 'super_admin'), async (req, res, next) => {
  try {
    const tpl = await ContractTemplate.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!tpl) return notFound(res, 'Shablon topilmadi');

    const { name, description, paymentTypes, isActive } = req.body;
    if (name !== undefined) tpl.name = String(name).trim();
    if (description !== undefined) tpl.description = String(description).trim();
    if (Array.isArray(paymentTypes)) {
      const valid = ['cash', 'installment', 'mortgage', 'mixed'];
      const filtered = paymentTypes.filter(t => valid.includes(t));
      if (filtered.length) tpl.paymentTypes = filtered;
    }
    if (typeof isActive === 'boolean') tpl.isActive = isActive;

    await tpl.save();
    return success(res, tpl, 'Yangilandi');
  } catch (e) { next(e); }
});

router.delete('/templates/:id', authorize('admin', 'super_admin'), async (req, res, next) => {
  try {
    const tpl = await ContractTemplate.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!tpl) return notFound(res, 'Shablon topilmadi');

    if (tpl.fileKey) {
      try { await deleteFile(tpl.fileKey); } catch (e) { log('template.delete.s3_error', { err: e?.message }); }
    }
    if (tpl.originalFileKey) {
      try { await deleteFile(tpl.originalFileKey); } catch (e) { log('template.delete.s3_error', { err: e?.message }); }
    }
    if (tpl.previewPdfKey) {
      try { await deleteFile(tpl.previewPdfKey); } catch (e) { log('template.delete.s3_error', { err: e?.message }); }
    }
    await tpl.deleteOne();
    log('template.deleted', { tenantId: String(req.tenantId), templateId: String(req.params.id) });
    return success(res, null, 'Shablon o`chirildi');
  } catch (e) { next(e); }
});

router.post('/generate', async (req, res, next) => {
  try {
    const { saleId, templateId, mixedPayment } = req.body || {};
    if (!saleId)     return error(res, 'saleId kiritilmadi', 400);
    if (!templateId) return error(res, 'templateId kiritilmadi', 400);

    const [sale, template] = await Promise.all([
      Sale.findOne({ _id: saleId, tenantId: req.tenantId }),
      ContractTemplate.findOne({ _id: templateId, tenantId: req.tenantId, isActive: true }),
    ]);
    if (!sale)     return notFound(res, 'Sotuv topilmadi');
    if (!template) return notFound(res, 'Shablon topilmadi yoki nofaol');

    const [client, apartment, project, manager] = await Promise.all([
      Client.findOne({ _id: sale.clientId, tenantId: req.tenantId }),
      Apartment.findOne({ _id: sale.apartmentId, tenantId: req.tenantId }),
      Project.findOne({ _id: sale.projectId,   tenantId: req.tenantId }),
      sale.salesManagerId
        ? User.findOne({ _id: sale.salesManagerId }).select('firstName lastName middleName phone email')
        : Promise.resolve(null),
    ]);

    let mixedSnap = sale.mixedPayment ? sale.mixedPayment.toObject?.() || sale.mixedPayment : null;
    if (mixedPayment && (mixedPayment.cashAmount != null || mixedPayment.mortgageAmount != null)) {
      sale.mixedPayment = {
        cashAmount: Number(mixedPayment.cashAmount || 0),
        mortgageAmount: Number(mixedPayment.mortgageAmount || 0),
      };
      mixedSnap = sale.mixedPayment;
      await sale.save();
    }

    const fields = buildContractFields({
      sale, client, apartment, project, manager,
      mixedPayment: mixedSnap,
    });

    let docxBuffer;
    try {
      const templateBuffer = await downloadBuffer(template.fileUrl);
      docxBuffer = renderDocx(templateBuffer, fields);
    } catch (e) {
      log('generate.docx_error', { saleId, templateId, err: e?.message });
      return error(res, `Shablonni renderlashda xato: ${e?.message || 'noma`lum'}`, 500);
    }

    const baseName = (template.name || 'contract').replace(/[^\p{L}\p{N}_-]+/gu, '_');
    const fileName = `${baseName}_${sale.contractNumber || sale._id}.docx`;

    const docxUploaded = await uploadFile({
      buffer: docxBuffer,
      originalName: fileName,
      mimeType: DOCX_MIME,
      folder: `contracts/${String(sale._id)}`,
      tenantId: req.tenantId?.toString(),
    });

    let pdfUrl = '', pdfKey = '', pdfSkipped = false, pdfError = '';
    const pdfResult = await convertToPdf(docxBuffer);
    if (pdfResult.buffer) {
      const pdfUploaded = await uploadFile({
        buffer: pdfResult.buffer,
        originalName: fileName.replace(/\.docx$/i, '.pdf'),
        mimeType: 'application/pdf',
        folder: `contracts/${String(sale._id)}`,
        tenantId: req.tenantId?.toString(),
      });
      pdfUrl = pdfUploaded.url;
      pdfKey = pdfUploaded.key;
    } else {
      pdfSkipped = true;
      pdfError = pdfResult.error || '';
    }

    const generated = await GeneratedContract.create({
      tenantId: req.tenantId,
      saleId: sale._id,
      templateId: template._id,
      templateName: template.name,
      fileName,
      docxUrl: docxUploaded.url,
      docxKey: docxUploaded.key,
      pdfUrl, pdfKey, pdfSkipped, pdfError,
      fields,
      mixedPayment: mixedSnap || { cashAmount: 0, mortgageAmount: 0 },
      generatedBy: req.user._id,
      generatedByName: `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim(),
    });

    log('generated', {
      saleId: String(sale._id),
      contractId: String(generated._id),
      templateId: String(template._id),
      pdfSkipped,
      tenantId: String(req.tenantId),
      userId: String(req.user._id),
    });

    return created(res, generated, 'Shartnoma yaratildi');
  } catch (e) { next(e); }
});

router.get('/by-sale/:saleId', async (req, res, next) => {
  try {
    const sale = await Sale.findOne({ _id: req.params.saleId, tenantId: req.tenantId }).select('_id');
    if (!sale) return notFound(res, 'Sotuv topilmadi');
    const items = await GeneratedContract.find({ tenantId: req.tenantId, saleId: sale._id }).sort({ createdAt: -1 });
    return success(res, items);
  } catch (e) { next(e); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const item = await GeneratedContract.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!item) return notFound(res, 'Shartnoma topilmadi');
    return success(res, item);
  } catch (e) { next(e); }
});

router.delete('/:id', authorize('admin', 'super_admin'), async (req, res, next) => {
  try {
    const item = await GeneratedContract.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!item) return notFound(res, 'Shartnoma topilmadi');
    if (item.docxKey) { try { await deleteFile(item.docxKey); } catch {  } }
    if (item.pdfKey)  { try { await deleteFile(item.pdfKey);  } catch {  } }
    await item.deleteOne();
    return success(res, null, 'O`chirildi');
  } catch (e) { next(e); }
});

router.get('/:id/download/docx', async (req, res, next) => {
  try {
    const item = await GeneratedContract.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!item || !item.docxUrl) return notFound(res, 'DOCX fayl topilmadi');
    return res.redirect(item.docxUrl);
  } catch (e) { next(e); }
});
router.get('/:id/download/pdf', async (req, res, next) => {
  try {
    const item = await GeneratedContract.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!item || !item.pdfUrl) return notFound(res, item?.pdfError || 'PDF fayl mavjud emas (LibreOffice o`rnatilmagan bo`lishi mumkin)');
    return res.redirect(item.pdfUrl);
  } catch (e) { next(e); }
});

router.get('/_meta/capabilities', (_req, res) => {
  return success(res, { pdfEnabled: checkLibreOffice() });
});

router.get('/_meta/diagnostic', authorize('admin', 'super_admin'), async (req, res, next) => {
  try {
    const Tenant = require('../models/Tenant');
    const all = await ContractTemplate.find({})
      .populate('createdBy', 'firstName lastName role email')
      .sort({ createdAt: -1 })
      .lean();

    const tenantIds = [...new Set(all.map(t => String(t.tenantId)))];
    const tenants = await Tenant.find({ _id: { $in: tenantIds } }).select('name').lean();
    const tenantMap = Object.fromEntries(tenants.map(t => [String(t._id), t.name]));

    const visible = all.filter(t =>
      String(t.tenantId) === String(req.tenantId) || t.isGlobal
    );

    return success(res, {
      currentUser: {
        id: String(req.user._id),
        role: req.user.role,
        email: req.user.email,
        tenantId: String(req.tenantId),
      },
      visibleCount: visible.length,
      totalCount: all.length,
      tenants: tenants.map(t => ({ id: String(t._id), name: t.name })),
      templates: all.map(t => ({
        id: String(t._id),
        name: t.name,
        tenantId: String(t.tenantId),
        tenantName: tenantMap[String(t.tenantId)] || '(noma`lum)',
        isGlobal: !!t.isGlobal,
        isActive: t.isActive,
        paymentTypes: t.paymentTypes,
        createdBy: t.createdBy ? {
          name: `${t.createdBy.firstName || ''} ${t.createdBy.lastName || ''}`.trim(),
          email: t.createdBy.email,
          role: t.createdBy.role,
        } : null,
        createdAt: t.createdAt,
        visibleToCurrentUser: String(t.tenantId) === String(req.tenantId) || t.isGlobal,
      })),
    });
  } catch (e) { next(e); }
});

router.post('/_meta/make-all-global', authorize('super_admin'), async (req, res, next) => {
  try {
    const result = await ContractTemplate.updateMany({}, { $set: { isGlobal: true } });
    log('templates.make_all_global', { modifiedCount: result.modifiedCount, by: String(req.user._id) });
    return success(res, { modified: result.modifiedCount }, 'Барча шаблонлар глобал қилинди');
  } catch (e) { next(e); }
});

router.get('/_meta/placeholders', (_req, res) => {
  return success(res, PLACEHOLDER_CATALOG);
});

router.get('/templates/:id/preview-pdf', async (req, res, next) => {
  try {
    const tpl = await ContractTemplate.findOne({
      _id: req.params.id,
      $or: [{ tenantId: req.tenantId }, { isGlobal: true }],
    });
    if (!tpl) return notFound(res, 'Shablon topilmadi');

    if (!checkLibreOffice() && !checkWord()) {
      return error(
        res,
        'LibreOffice ёки Microsoft Word серверга ўрнатилмаган — постраничный preview мумкин эмас',
        503,
      );
    }

    let pdfBuffer;
    if (tpl.previewPdfUrl) {
      try {
        pdfBuffer = await downloadBuffer(tpl.previewPdfUrl);
      } catch (e) {
        log('preview_pdf.cache_miss', { templateId: String(tpl._id), err: e?.message });
        pdfBuffer = null;
      }
    }

    if (!pdfBuffer) {

      const docxBuffer = await downloadBuffer(tpl.fileUrl);
      const result = await convertToPdf(docxBuffer);
      if (!result.buffer) {
        log('preview_pdf.libre_failed', { templateId: String(tpl._id), err: result.error });
        return error(res, `PDF яратилмади: ${result.error || 'noma`lum xato'}`, 500);
      }
      pdfBuffer = result.buffer;

      try {
        const uploaded = await uploadFile({
          buffer: pdfBuffer,
          originalName: (tpl.originalName || 'preview').replace(/\.docx$/i, '.pdf'),
          mimeType: PDF_MIME,
          folder: 'contract-templates/previews',
          tenantId: req.tenantId?.toString(),
        });
        const oldKey = tpl.previewPdfKey;
        tpl.previewPdfUrl = uploaded.url;
        tpl.previewPdfKey = uploaded.key;
        await tpl.save();
        if (oldKey && oldKey !== uploaded.key) {
          try { await deleteFile(oldKey); } catch {  }
        }
      } catch (cacheErr) {
        log('preview_pdf.cache_save_error', { err: cacheErr?.message });

      }
    }

    res.set({
      'Content-Type': PDF_MIME,
      'Content-Length': pdfBuffer.length,

      'Cache-Control': 'no-store',
    });
    return res.send(pdfBuffer);
  } catch (e) { next(e); }
});

router.get('/templates/:id/file', async (req, res, next) => {
  try {
    const tpl = await ContractTemplate.findOne({
      _id: req.params.id,
      $or: [{ tenantId: req.tenantId }, { isGlobal: true }],
    });
    if (!tpl) return notFound(res, 'Shablon topilmadi');
    const url = tpl.fileUrl;
    if (!url) return error(res, 'Fayl topilmadi', 400);
    const buf = await downloadBuffer(url);
    res.set({
      'Content-Type': DOCX_MIME,
      'Content-Length': buf.length,
      'Cache-Control': 'no-store',
    });
    return res.send(buf);
  } catch (e) { next(e); }
});

router.get('/templates/:id/preview', async (req, res, next) => {
  try {
    const tpl = await ContractTemplate.findOne({
      _id: req.params.id,
      $or: [{ tenantId: req.tenantId }, { isGlobal: true }],
    });
    if (!tpl) return notFound(res, 'Shablon topilmadi');

    const url = tpl.fileUrl;
    if (!url) return error(res, 'Shablon fayli topilmadi', 400);
    const buf = await downloadBuffer(url);
    const { html, messages } = await docxToHtml(buf);
    return success(res, {
      html,
      mappings: tpl.mappings || [],
      placeholders: tpl.placeholders || [],
      warnings: messages.filter(m => m.type === 'warning').map(m => m.message),
    });
  } catch (e) { next(e); }
});

router.get('/templates/:id/preview-original', async (req, res, next) => {
  try {
    const tpl = await ContractTemplate.findOne({
      _id: req.params.id,
      $or: [{ tenantId: req.tenantId }, { isGlobal: true }],
    });
    if (!tpl) return notFound(res, 'Shablon topilmadi');

    const url = tpl.originalFileUrl || tpl.fileUrl;
    if (!url) return error(res, 'Asl fayl topilmadi', 400);
    const buf = await downloadBuffer(url);
    const { html, messages } = await docxToHtml(buf);
    return success(res, {
      html,
      warnings: messages.filter(m => m.type === 'warning').map(m => m.message),
    });
  } catch (e) { next(e); }
});

router.put('/templates/:id/mappings', authorize('admin', 'super_admin'), async (req, res, next) => {
  try {
    const tpl = await ContractTemplate.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!tpl) return notFound(res, 'Shablon topilmadi');

    let mappings = req.body?.mappings;
    if (!Array.isArray(mappings)) return error(res, 'mappings massivi kerak', 400);

    const knownKeys = new Set(PLACEHOLDER_CATALOG.map(p => p.key));
    const cleaned = [];
    for (const m of mappings) {
      const search = String(m?.search || '').trim();
      const placeholder = String(m?.placeholder || '').trim();
      if (!search) continue;
      if (!placeholder) continue;
      if (!knownKeys.has(placeholder)) {
        return error(res, `Noma'lum placeholder: ${placeholder}`, 400);
      }
      cleaned.push({ search, placeholder });
    }

    const sourceUrl = tpl.originalFileUrl || tpl.fileUrl;
    const sourceBuffer = await downloadBuffer(sourceUrl);

    if (!tpl.originalFileUrl) {
      const original = await uploadFile({
        buffer: sourceBuffer,
        originalName: `original-${tpl.originalName}`,
        mimeType: DOCX_MIME,
        folder: 'contract-templates/originals',
        tenantId: req.tenantId?.toString(),
      });
      tpl.originalFileUrl = original.url;
      tpl.originalFileKey = original.key;
    }

    let processedBuffer;
    try {
      processedBuffer = applyMappingsToDocx(sourceBuffer, cleaned);
    } catch (e) {
      log('template.apply_mappings_error', { templateId: String(tpl._id), err: e?.message });
      return error(res, "Mapping qo`llashda xato: " + (e?.message || "noma`lum"), 500);
    }

    const oldFileKey = tpl.fileKey;
    const uploaded = await uploadFile({
      buffer: processedBuffer,
      originalName: tpl.originalName,
      mimeType: DOCX_MIME,
      folder: 'contract-templates',
      tenantId: req.tenantId?.toString(),
    });

    tpl.fileUrl = uploaded.url;
    tpl.fileKey = uploaded.key;
    tpl.mappings = cleaned;
    tpl.placeholders = extractPlaceholders(processedBuffer);

    const stalePdfKey = tpl.previewPdfKey;
    tpl.previewPdfUrl = '';
    tpl.previewPdfKey = '';

    await tpl.save();

    if (oldFileKey && oldFileKey !== uploaded.key) {
      try { await deleteFile(oldFileKey); } catch {  }
    }
    if (stalePdfKey) {
      try { await deleteFile(stalePdfKey); } catch {  }
    }

    log('template.mappings_applied', {
      templateId: String(tpl._id),
      mappings: cleaned.length,
      placeholders: tpl.placeholders.length,
    });

    return success(res, tpl, 'Shablon yangilandi');
  } catch (e) { next(e); }
});

router.post('/templates/:id/reset', authorize('admin', 'super_admin'), async (req, res, next) => {
  try {
    const tpl = await ContractTemplate.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!tpl) return notFound(res, 'Shablon topilmadi');
    if (!tpl.originalFileUrl) return error(res, 'Asl fayl saqlanmagan — qayta yuklash kerak', 400);

    const sourceBuffer = await downloadBuffer(tpl.originalFileUrl);
    const oldFileKey = tpl.fileKey;
    const uploaded = await uploadFile({
      buffer: sourceBuffer,
      originalName: tpl.originalName,
      mimeType: DOCX_MIME,
      folder: 'contract-templates',
      tenantId: req.tenantId?.toString(),
    });
    tpl.fileUrl = uploaded.url;
    tpl.fileKey = uploaded.key;
    tpl.mappings = [];
    tpl.placeholders = extractPlaceholders(sourceBuffer);

    const stalePdfKey = tpl.previewPdfKey;
    tpl.previewPdfUrl = '';
    tpl.previewPdfKey = '';

    await tpl.save();
    if (oldFileKey && oldFileKey !== uploaded.key) {
      try { await deleteFile(oldFileKey); } catch {  }
    }
    if (stalePdfKey) {
      try { await deleteFile(stalePdfKey); } catch {  }
    }
    return success(res, tpl, 'Shablon asl holatiga қайтарилди');
  } catch (e) { next(e); }
});

module.exports = router;
