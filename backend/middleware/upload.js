const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const env = require('../config/env');
const { AppError } = require('../utils/apiResponse');

function ensureUploadDir() {
  if (!fs.existsSync(env.RESUME_UPLOAD_DIR)) {
    fs.mkdirSync(env.RESUME_UPLOAD_DIR, { recursive: true });
  }
}

const storage = multer.diskStorage({
  destination(_req, _file, cb) {
    try {
      ensureUploadDir();
      cb(null, env.RESUME_UPLOAD_DIR);
    } catch (err) {
      cb(err);
    }
  },
  filename(_req, _file, cb) {
    // Always generate a non-guessable server-side filename with fixed .pdf extension
    const safeName = `resume_${Date.now()}_${crypto.randomBytes(16).toString('hex')}.pdf`;
    cb(null, safeName);
  },
});

function pdfFileFilter(_req, file, cb) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const allowedMimes = ['application/pdf', 'application/x-pdf'];

  if (ext !== '.pdf' || !allowedMimes.includes(file.mimetype)) {
    return cb(new AppError('Please upload a valid PDF resume under or equal to 2 MB.', 400));
  }
  return cb(null, true);
}

const uploadResume = multer({
  storage,
  fileFilter: pdfFileFilter,
  limits: {
    fileSize: env.MAX_RESUME_SIZE_BYTES,
    files: 1,
  },
});

module.exports = {
  uploadResume,
};
