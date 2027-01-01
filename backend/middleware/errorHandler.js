const multer = require('multer');
const { AppError, sendError } = require('../utils/apiResponse');

function notFoundHandler(req, res) {
  return sendError(res, 404, `Route not found: ${req.method} ${req.originalUrl}`);
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  if (err instanceof AppError) {
    return sendError(res, err.statusCode, err.message, err.details);
  }

  // Multer upload errors
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return sendError(res, 400, 'Please upload a valid PDF resume under or equal to 2 MB.');
    }
    return sendError(res, 400, `File upload error: ${err.message}`);
  }

  // Mongoose invalid ObjectId
  if (err.name === 'CastError' && err.kind === 'ObjectId') {
    return sendError(res, 400, `Invalid identifier format for field "${err.path}".`);
  }

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    const details = Object.values(err.errors || {}).map((e) => ({
      field: e.path,
      message: e.message,
    }));
    return sendError(res, 400, 'Database validation failed.', details);
  }

  // MongoDB duplicate key error
  if (err.code === 11000) {
    const fields = Object.keys(err.keyPattern || err.keyValue || {});
    const fieldList = fields.length > 0 ? fields.join(', ') : 'value';
    if (fields.includes('student') && fields.includes('job')) {
      return sendError(res, 409, 'You have already applied for this job.');
    }
    return sendError(res, 409, `Duplicate entry: a record with this ${fieldList} already exists.`);
  }

  // Malformed JSON body
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return sendError(res, 400, 'Malformed JSON request body.');
  }

  // SQLite constraint errors
  if (err.code === 'SQLITE_CONSTRAINT') {
    return sendError(res, 400, 'Database constraint violation on placement drive register.');
  }

  // Never expose stack traces or internal errors to clients
  console.error('[ServerError]', err.message);
  if (process.env.NODE_ENV === 'development') {
    console.error(err.stack);
  }
  return sendError(res, 500, 'An unexpected server error occurred. Please try again later.');
}

module.exports = {
  notFoundHandler,
  errorHandler,
};
