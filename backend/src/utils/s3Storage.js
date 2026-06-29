const fs = require('fs/promises');
const path = require('path');
const { S3Client, PutObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const { randomUUID } = require('crypto');

const S3_ENDPOINT = process.env.S3_ENDPOINT;
const S3_ACCESS_KEY = process.env.S3_ACCESS_KEY;
const S3_SECRET_KEY = process.env.S3_SECRET_KEY;
const S3_BUCKET = process.env.S3_BUCKET;
const UPLOAD_ROOT = path.resolve(__dirname, '../../', process.env.UPLOAD_DIR || 'uploads');

function isS3Configured() {
  return Boolean(S3_ENDPOINT && S3_ACCESS_KEY && S3_SECRET_KEY && S3_BUCKET);
}

const s3 = isS3Configured()
  ? new S3Client({
    endpoint: S3_ENDPOINT,
    region: 'us-east-1',
    credentials: {
      accessKeyId: S3_ACCESS_KEY,
      secretAccessKey: S3_SECRET_KEY,
    },
    forcePathStyle: true,
  })
  : null;

const SUPPORTED_MIME_TYPES = {
  'image/jpeg': { folder: 'images', extension: '.jpg' },
  'image/jpg': { folder: 'images', extension: '.jpg' },
  'image/png': { folder: 'images', extension: '.png' },
  'image/webp': { folder: 'images', extension: '.webp' },
  'image/gif': { folder: 'images', extension: '.gif' },
  'application/pdf': { folder: 'documents', extension: '.pdf' },
  'application/msword': { folder: 'documents', extension: '.doc' },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': { folder: 'documents', extension: '.docx' },
  'application/vnd.ms-excel': { folder: 'documents', extension: '.xls' },
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': { folder: 'documents', extension: '.xlsx' },
  'video/mp4': { folder: 'videos', extension: '.mp4' },
  'video/quicktime': { folder: 'videos', extension: '.mov' },
  'video/x-msvideo': { folder: 'videos', extension: '.avi' },
  'video/x-matroska': { folder: 'videos', extension: '.mkv' },
  'video/webm': { folder: 'videos', extension: '.webm' },
};

function sanitizePathSegment(value, fallback = 'files') {
  return String(value || fallback)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9/_-]/g, '-')
    .replace(/\/+/g, '/')
    .replace(/^\/|\/$/g, '') || fallback;
}

function getFileExtension(originalName, mimeType) {
  const originalExtension = path.extname(originalName || '').toLowerCase();
  if (originalExtension) {
    return originalExtension;
  }

  return SUPPORTED_MIME_TYPES[mimeType]?.extension || '';
}

function buildObjectKey({ originalName, mimeType, folder, tenantId }) {
  const defaultFolder = SUPPORTED_MIME_TYPES[mimeType]?.folder || 'files';
  const safeFolder = sanitizePathSegment(folder || defaultFolder, defaultFolder);
  const safeTenant = tenantId ? sanitizePathSegment(tenantId, 'common') : null;
  const extension = getFileExtension(originalName, mimeType);
  const filename = `${randomUUID().replace(/-/g, '')}${extension}`;

  return {
    folder: safeFolder,
    key: safeTenant ? `${safeTenant}/${safeFolder}/${filename}` : `${safeFolder}/${filename}`,
  };
}

async function uploadFileLocal({ buffer, originalName, mimeType, folder, tenantId }) {
  const { key, folder: resolvedFolder } = buildObjectKey({
    originalName,
    mimeType,
    folder,
    tenantId,
  });

  const filePath = path.join(UPLOAD_ROOT, key);
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, buffer);

  return {
    key,
    bucket: 'local',
    folder: resolvedFolder,
    url: `/uploads/${key}`,
  };
}

async function uploadFile({ buffer, originalName, mimeType, folder, tenantId }) {
  if (!buffer || !Buffer.isBuffer(buffer)) {
    throw new Error('File buffer is required');
  }

  if (!mimeType) {
    throw new Error('File MIME type is required');
  }

  if (!isS3Configured()) {
    return uploadFileLocal({ buffer, originalName, mimeType, folder, tenantId });
  }

  const { key, folder: resolvedFolder } = buildObjectKey({
    originalName,
    mimeType,
    folder,
    tenantId,
  });

  const command = new PutObjectCommand({
    Bucket: S3_BUCKET,
    Key: key,
    Body: buffer,
    ContentType: mimeType,
    ACL: 'public-read',
  });

  await s3.send(command);

  return {
    key,
    bucket: S3_BUCKET,
    folder: resolvedFolder,
    url: `${S3_ENDPOINT}/${S3_BUCKET}/${key}`,
  };
}

async function deleteFile(key) {
  if (!key) {
    throw new Error('S3 key is required');
  }

  if (!isS3Configured()) {
    const filePath = path.join(UPLOAD_ROOT, key);
    await fs.unlink(filePath).catch(() => {});
    return;
  }

  const command = new DeleteObjectCommand({
    Bucket: S3_BUCKET,
    Key: key,
  });

  await s3.send(command);
}

module.exports = {
  uploadFile,
  deleteFile,
  SUPPORTED_MIME_TYPES,
  isS3Configured,
  S3_ENDPOINT,
  S3_BUCKET,
};
