import { Router } from 'express';
import mongoose from 'mongoose';
import { User, Batch } from '../../models/index.js';
import { asyncHandler, HttpError } from '../../middleware/asyncHandler.js';

const router = Router();
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 8;
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function checkBatch(batch) {
  if (!mongoose.isValidObjectId(batch) || !(await Batch.exists({ _id: batch }))) throw new HttpError(400, 'Choose a class and section');
}
function checkPassword(password) {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD) throw new HttpError(400, `Password must be at least ${MIN_PASSWORD} characters`);
}
async function loadStudent(id) {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(400, 'Invalid student id');
  const student = await User.findOne({ _id: id, role: 'student' });
  if (!student) throw new HttpError(404, 'Student not found');
  return student;
}
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

// GET /api/principal/students?batch=<id>&search=<text>
router.get('/', asyncHandler(async (req, res) => {
  const filter = { role: 'student' };
  if (req.query.batch) {
    if (!mongoose.isValidObjectId(req.query.batch)) throw new HttpError(400, 'Invalid class');
    filter.batch = req.query.batch;
  }
  const search = String(req.query.search || '').trim();
  if (search) {
    const re = new RegExp(escape(search), 'i');
    filter.$or = [{ name: re }, { email: re }, { rollNumber: re }];
  }
  const students = await User.find(filter).populate('batch', 'name grade section').limit(1000).lean();
  students.sort((a, b) => collator.compare(a.batch?.name || '', b.batch?.name || '')
    || collator.compare(a.rollNumber || '', b.rollNumber || '') || a.name.localeCompare(b.name));
  res.json({ students });
}));

// POST /api/principal/students  { name, email, password, batch, rollNumber?, phone? }
router.post('/', asyncHandler(async (req, res) => {
  const { name, email, password, batch, rollNumber, phone } = req.body || {};
  if (!name?.trim()) throw new HttpError(400, 'Name is required');
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!EMAIL.test(cleanEmail)) throw new HttpError(400, 'Enter a valid email address');
  checkPassword(password);
  await checkBatch(batch);
  if (await User.exists({ email: cleanEmail })) throw new HttpError(409, 'Someone already uses that email');
  if (rollNumber?.trim() && await User.exists({ role: 'student', batch, rollNumber: rollNumber.trim() })) {
    throw new HttpError(409, `Roll number ${rollNumber.trim()} is already taken in this section`);
  }
  const student = await User.create({
    name: name.trim(), email: cleanEmail, role: 'student', batch, rollNumber: rollNumber?.trim() || undefined,
    phone: phone?.trim() || undefined, passwordHash: await User.hashPassword(password),
  });
  await student.populate('batch', 'name grade section');
  res.status(201).json({ student });
}));

// PATCH /api/principal/students/:id  { name?, email?, batch?, rollNumber?, phone?, active? }
router.patch('/:id', asyncHandler(async (req, res) => {
  const student = await loadStudent(req.params.id);
  const { name, email, batch, rollNumber, phone, active } = req.body || {};
  if (name !== undefined) {
    if (!name.trim()) throw new HttpError(400, 'Name is required');
    student.name = name.trim();
  }
  if (email !== undefined) {
    const cleanEmail = String(email).trim().toLowerCase();
    if (!EMAIL.test(cleanEmail)) throw new HttpError(400, 'Enter a valid email address');
    if (cleanEmail !== student.email && await User.exists({ email: cleanEmail })) throw new HttpError(409, 'Someone already uses that email');
    student.email = cleanEmail;
  }
  if (batch !== undefined) { await checkBatch(batch); student.batch = batch; }
  if (rollNumber !== undefined) student.rollNumber = rollNumber.trim() || undefined;
  if (student.rollNumber && await User.exists({ _id: { $ne: student._id }, role: 'student', batch: student.batch, rollNumber: student.rollNumber })) {
    throw new HttpError(409, `Roll number ${student.rollNumber} is already taken in this section`);
  }
  if (phone !== undefined) student.phone = phone.trim() || undefined;
  if (active !== undefined) student.active = Boolean(active);
  await student.save();
  await student.populate('batch', 'name grade section');
  res.json({ student });
}));

// POST /api/principal/students/:id/password  { password }
router.post('/:id/password', asyncHandler(async (req, res) => {
  const student = await loadStudent(req.params.id);
  checkPassword(req.body?.password);
  student.passwordHash = await User.hashPassword(req.body.password);
  await student.save();
  res.json({ ok: true });
}));

export default router;
