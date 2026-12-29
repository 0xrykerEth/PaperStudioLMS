import { Router } from 'express';
import mongoose from 'mongoose';
import { User } from '../../models/index.js';
import { asyncHandler, HttpError } from '../../middleware/asyncHandler.js';
import { EMAIL, MIN_PASSWORD, cleanEmail, cleanText, cleanPhone } from '../../services/people.js';

// /api/principal/parents — editing parent accounts (principal only; mounted behind requireRole('principal')).
const router = Router();

async function loadParent(id) {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(400, 'Invalid parent id');
  const parent = await User.findOne({ _id: id, role: 'parent' });
  if (!parent) throw new HttpError(404, 'Parent not found');
  return parent;
}

// PATCH /api/principal/parents/:id  { name?, email?, phone?, active? }
router.patch('/:id', asyncHandler(async (req, res) => {
  const parent = await loadParent(req.params.id);
  const { name, email, phone, active } = req.body || {};
  if (name !== undefined) {
    if (!cleanText(name)) throw new HttpError(400, 'Name is required');
    parent.name = cleanText(name);
  }
  if (email !== undefined) {
    const next = cleanEmail(email);
    if (!EMAIL.test(next)) throw new HttpError(400, 'Enter a valid email address');
    if (next !== parent.email && await User.exists({ email: next })) throw new HttpError(409, 'Someone already uses that email');
    parent.email = next;
  }
  if (phone !== undefined) {
    const next = cleanPhone(phone);
    if (next === null) throw new HttpError(400, 'Enter a valid phone number');
    parent.phone = next || undefined;
  }
  if (active !== undefined) parent.active = Boolean(active);
  await parent.save();
  res.json({ parent });
}));

// POST /api/principal/parents/:id/password  { password }
router.post('/:id/password', asyncHandler(async (req, res) => {
  const parent = await loadParent(req.params.id);
  const { password } = req.body || {};
  if (typeof password !== 'string' || password.length < MIN_PASSWORD) throw new HttpError(400, `Password must be at least ${MIN_PASSWORD} characters`);
  parent.passwordHash = await User.hashPassword(password);
  await parent.save();
  res.json({ ok: true });
}));

export default router;
