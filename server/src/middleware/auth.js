import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/index.js';
import { asyncHandler, HttpError } from './asyncHandler.js';

export const COOKIE_NAME = 'pt_token';
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export function setAuthCookie(res, user) {
  const token = jwt.sign({ sub: String(user._id), role: user.role }, env.jwtSecret, { expiresIn: '7d' });
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,          // not readable from JavaScript
    sameSite: 'lax',
    secure: env.cookieSecure, // HTTPS only in production (see COOKIE_SECURE in .env)
    maxAge: MAX_AGE_MS,
  });
}

export function clearAuthCookie(res) {
  res.clearCookie(COOKIE_NAME, { httpOnly: true, sameSite: 'lax', secure: env.cookieSecure });
}

// Loads the logged-in user onto req.user, or responds 401.
export const requireAuth = asyncHandler(async (req, _res, next) => {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) throw new HttpError(401, 'Please log in');
  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch {
    throw new HttpError(401, 'Your session has expired, please log in again');
  }
  const user = await User.findById(payload.sub).lean();
  if (!user || !user.active) throw new HttpError(401, 'Account not found or disabled');
  delete user.passwordHash;
  req.user = user;
  next();
});

// Usage: router.post('/tests', requireAuth, requireRole('teacher', 'principal'), handler)
export const requireRole = (...roles) => (req, _res, next) => {
  if (!roles.includes(req.user?.role)) return next(new HttpError(403, 'You do not have access to this'));
  next();
};
