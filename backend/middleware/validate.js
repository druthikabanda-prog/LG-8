const { validationResult } = require('express-validator');
const { sendError } = require('../utils/apiResponse');

function handleValidation(req, res, next) {
  const errors = validationResult(req);
  if (errors.isEmpty()) {
    return next();
  }
  const formatted = errors.array().map((err) => ({
    field: err.path || err.param,
    message: err.msg,
  }));
  return sendError(res, 400, formatted[0]?.message || 'Validation failed.', formatted);
}

module.exports = {
  handleValidation,
};
