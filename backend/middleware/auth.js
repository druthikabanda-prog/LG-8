const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/User');
const { AppError } = require('../utils/apiResponse');

function getSecretKey() {
  if (!env.SECRET_KEY || env.SECRET_KEY.length < 16) {
    throw new AppError('SECRET_KEY is not configured properly on the server (minimum 16 characters required).', 503);
  }
  return env.SECRET_KEY;
}

function signAccessToken(user) {
  return jwt.sign(
    {
      sub: String(user._id),
      role: user.role,
      email: user.email,
      ver: user.tokenVersion || 0,
    },
    getSecretKey(),
    {
      expiresIn: env.JWT_EXPIRES_IN,
      issuer: 'campus-placement-system',
    }
  );
}

function extractToken(req) {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return null;
}

async function authenticate(req, _res, next) {
  try {
    const token = extractToken(req);
    if (!token) {
      return next(new AppError('Authentication required. Please log in.', 401));
    }

    let decoded;
    try {
      decoded = jwt.verify(token, getSecretKey(), {
        issuer: 'campus-placement-system',
      });
    } catch (err) {
      if (err instanceof AppError) {
        return next(err);
      }
      if (err.name === 'TokenExpiredError') {
        return next(new AppError('Session expired. Please log in again.', 401));
      }
      return next(new AppError('Invalid authentication token.', 401));
    }

    const user = await User.findById(decoded.sub);
    if (!user) {
      return next(new AppError('Account associated with this token no longer exists.', 401));
    }
    if (!user.isActive) {
      return next(new AppError('Your account has been deactivated. Contact the administrator.', 403));
    }
    if (typeof decoded.ver === 'number' && (user.tokenVersion || 0) !== decoded.ver) {
      return next(new AppError('Session has been invalidated. Please log in again.', 401));
    }

    req.user = user;
    return next();
  } catch (err) {
    return next(err);
  }
}

async function optionalAuth(req, _res, next) {
  try {
    const token = extractToken(req);
    if (!token) return next();
    const decoded = jwt.verify(token, getSecretKey(), {
      issuer: 'campus-placement-system',
    });
    const user = await User.findById(decoded.sub);
    if (user && user.isActive && (typeof decoded.ver !== 'number' || (user.tokenVersion || 0) === decoded.ver)) {
      req.user = user;
    }
  } catch {
    // Ignore invalid/expired token on optional-auth public routes
  }
  return next();
}

function authorize(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(
          `Access denied. This resource requires one of the following roles: ${allowedRoles.join(', ')}.`,
          403
        )
      );
    }
    return next();
  };
}

module.exports = {
  signAccessToken,
  authenticate,
  optionalAuth,
  authorize,
};
