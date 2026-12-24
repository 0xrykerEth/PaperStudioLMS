import { Router } from 'express';
import { User, ROLES } from '../models/index.js';
import { asyncHandler, HttpError } from '../middleware/asyncHandler.js';
import { requireAuth, setAuthCookie, clearAuthCookie } from '../middleware/auth.js';

const router = Router();

// Simple in-memory login throttle: 10 failed attempts per email per 15 minutes.
const failures = new Map();
const WINDOW_MS = 15 * 60 * 1000;
function tooManyAttempts(email) {
  const entry = failures.get(email);
  if (!entry || Date.now() - entry.first > WINDOW_MS) return false;
  return entry.count >= 10;
}
function recordFailure(email) {
  const entry = failures.get(email);
  if (!entry || Date.now() - entry.first > WINDOW_MS) failures.set(email, { first: Date.now(), count: 1 });
  else entry.count += 1;
}

async function loadProfile(userId) {
  return User.findById(userId)
    .populate('batch', 'name program')
    .populate({ path: 'children', select: 'name rollNumber batch', populate: { path: 'batch', select: 'name program' } })
    .lean();
}

router.post('/login', asyncHandler(async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (!email || !password) throw new HttpError(400, 'Email and password are required');
  if (tooManyAttempts(email)) throw new HttpError(429, 'Too many attempts. Try again in 15 minutes.');

  // The sign-in page also sends which role the person chose (student, parent, teacher, principal).
  const role = req.body?.role ? String(req.body.role) : null;
  if (role && !ROLES.includes(role)) throw new HttpError(400, 'Choose who you are signing in as');

  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user || !user.active || !(await user.checkPassword(password))) {
    recordFailure(email);
    throw new HttpError(401, 'Incorrect email or password');
  }
  // Only said after a correct password, so it can't be used to find out which emails exist.
  if (role && user.role !== role) {
    const label = { student: 'a student', parent: 'a parent', teacher: 'a teacher', principal: 'the principal\'s' }[user.role];
    const tab = user.role[0].toUpperCase() + user.role.slice(1);
    throw new HttpError(403, `This is ${label} account. Choose "${tab}" above and sign in again.`);
  }
  failures.delete(email);
  setAuthCookie(res, user);
  const profile = await loadProfile(user._id);
  delete profile.passwordHash;
  res.json({ user: profile });
}));

router.post('/logout', (_req, res) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

router.get('/me', requireAuth, asyncHandler(async (req, res) => {
  const profile = await loadProfile(req.user._id);
  delete profile.passwordHash;
  res.json({ user: profile });
}));

export default router;
