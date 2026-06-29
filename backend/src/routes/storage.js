const express = require('express');
const multer = require('multer');
const { authenticate } = require('../middleware/auth');
const { uploadFile, SUPPORTED_MIME_TYPES } = require('../utils/s3Storage');

const router = express.Router();

const MAX_FILE_SIZE = 100 * 1024 * 1024;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1,
  },
  fileFilter: (req, file, cb) => {
    if (!SUPPORTED_MIME_TYPES[file.mimetype]) {
      return cb(new Error('Unsupported file type. Allowed: jpg, png, webp, gif, pdf, doc, docx, xls, xlsx, mp4, mov, avi, mkv, webm'));
    }

    cb(null, true);
  },
});

router.use(authenticate);

router.post('/upload', (req, res, next) => {
  upload.single('file')(req, res, async (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          success: false,
          message: `File is too large. Maximum size is ${MAX_FILE_SIZE / (1024 * 1024)}MB`,
        });
      }

      return res.status(400).json({
        success: false,
        message: err.message,
      });
    }

    if (err) {
      return res.status(400).json({
        success: false,
        message: err.message,
      });
    }

    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: 'File is required. Send multipart/form-data with field name "file"',
        });
      }

      const folder = req.body.folder || req.query.folder;
      const result = await uploadFile({
        buffer: req.file.buffer,
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        folder,
        tenantId: req.tenantId?.toString(),
      });

      return res.status(201).json({
        success: true,
        message: 'File uploaded successfully',
        data: {
          url: result.url,
          key: result.key,
          bucket: result.bucket,
          folder: result.folder,
          originalName: req.file.originalname,
          mimeType: req.file.mimetype,
          size: req.file.size,
          uploadedBy: req.user._id,
          tenantId: req.tenantId,
        },
      });
    } catch (uploadError) {
      return next(uploadError);
    }
  });
});

module.exports = router;
