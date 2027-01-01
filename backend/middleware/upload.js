const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const env = require('../config/env');
const { AppError } = require('../utils/apiResponse');

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function createPdfStorage(getDir, prefix) {
  return multer.diskStorage({
    destination(_req, _file, cb) {
      try {
        const dir = getDir();
        ensureDir(dir);
        cb(null, dir);
      } catch (err) {
        cb(err);
      }
    },
    filename(_req, _file, cb) {
      const safeName = `${prefix}_${Date.now()}_${crypto.randomBytes(16).toString('hex')}.pdf`;
      cb(null, safeName);
    },
  });
}

function pdfFileFilter(_req, file, cb) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const allowedMimes = ['application/pdf', 'application/x-pdf'];

  if (ext !== '.pdf' || !allowedMimes.includes(file.mimetype)) {
    return cb(new AppError('Please upload a valid PDF file under or equal to 2 MB.', 400));
  }
  return cb(null, true);
}

const uploadResume = multer({
  storage: createPdfStorage(() => env.RESUME_UPLOAD_DIR, 'resume'),
  fileFilter: pdfFileFilter,
  limits: {
    fileSize: env.MAX_RESUME_SIZE_BYTES,
    files: 1,
  },
});

const uploadOfferLetter = multer({
  storage: createPdfStorage(() => env.OFFER_UPLOAD_DIR, 'offer'),
  fileFilter: pdfFileFilter,
  limits: {
    fileSize: env.MAX_RESUME_SIZE_BYTES,
    files: 1,
  },
});

module.exports = {
  uploadResume,
  uploadOfferLetter,
};
