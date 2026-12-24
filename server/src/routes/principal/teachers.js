import { Router } from 'express';
import mongoose from 'mongoose';
import { User, Subject, RoutineSlot } from '../../models/index.js';
import { asyncHandler, HttpError } from '../../middleware/asyncHandler.js';

const router = Router();
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 8;

async function cleanSubjects(ids = []) {
  const valid = [...new Set(ids.map(String))].filter((id) => mongoose.isValidObjectId(id));
  const found = await Subject.find({ _id: { $in: valid } }).select('_id').lean();
  return found.map((s) => s._id);
}

function checkPassword(password) {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD) {
    throw new HttpError(400, `Password must be at least ${MIN_PASSWORD} characters`);
  }
}

async function loadTeacher(id) {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(400, 'Invalid teacher id');
  const teacher = await User.findOne({ _id: id, role: 'teacher' });
  if (!teacher) throw new HttpError(404, 'Teacher not found');
  return teacher;
}

// GET /api/principal/teachers  → every teacher with their subjects and weekly period count
router.get('/', asyncHandler(async (_req, res) => {
  const [teachers, loads] = await Promise.all([
    User.find({ role: 'teacher' }).populate('subjects', 'name code tone').sort({ active: -1, name: 1 }).lean(),
    RoutineSlot.aggregate([{ $group: { _id: '$teacher', periods: { $sum: 1 } } }]),
  ]);
  const periodsBy = new Map(loads.map((l) => [String(l._id), l.periods]));
  res.json({ teachers: teachers.map((t) => ({ ...t, passwordHash: undefined, periodsPerWeek: periodsBy.get(String(t._id)) || 0 })) });
}));

// POST /api/principal/teachers  { name, email, password, phone, subjects: [id] }
router.post('/', asyncHandler(async (req, res) => {
  const { name, email, password, phone, subjects } = req.body || {};
  if (!name?.trim()) throw new HttpError(400, 'Name is required');
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!EMAIL.test(cleanEmail)) throw new HttpError(400, 'Enter a valid email address');
  checkPassword(password);
  if (await User.exists({ email: cleanEmail })) throw new HttpError(409, 'Someone already uses that email');

  const teacher = await User.create({
    name: name.trim(), email: cleanEmail, phone: phone?.trim(), role: 'teacher',
    passwordHash: await User.hashPassword(password), subjects: await cleanSubjects(subjects),
  });
  await teacher.populate('subjects', 'name code tone');
  res.status(201).json({ teacher });
}));

// PATCH /api/principal/teachers/:id  { name?, email?, phone?, subjects?, active? }
router.patch('/:id', asyncHandler(async (req, res) => {
  const teacher = await loadTeacher(req.params.id);
  const { name, email, phone, subjects, active } = req.body || {};
  if (name !== undefined) {
    if (!name.trim()) throw new HttpError(400, 'Name is required');
    teacher.name = name.trim();
  }
  if (email !== undefined) {
    const cleanEmail = String(email).trim().toLowerCase();
    if (!EMAIL.test(cleanEmail)) throw new HttpError(400, 'Enter a valid email address');
    if (cleanEmail !== teacher.email && await User.exists({ email: cleanEmail })) throw new HttpError(409, 'Someone already uses that email');
    teacher.email = cleanEmail;
  }
  if (phone !== undefined) teacher.phone = phone.trim();
  if (subjects !== undefined) {
    const next = await cleanSubjects(subjects);
    // Don't let a subject be removed while the routine still has this teacher teaching it.
    const removed = teacher.subjects.filter((s) => !next.some((n) => String(n) === String(s)));
    if (removed.length) {
      const inUse = await RoutineSlot.findOne({ teacher: teacher._id, subject: { $in: removed } }).populate('subject', 'name').lean();
      if (inUse) throw new HttpError(409, `${teacher.name} still teaches ${inUse.subject.name} in the routine. Reassign those periods first.`);
    }
    teacher.subjects = next;
  }
  if (active !== undefined) teacher.active = Boolean(active);
  await teacher.save();
  await teacher.populate('subjects', 'name code tone');
  res.json({ teacher });
}));

// POST /api/principal/teachers/:id/password  { password }
router.post('/:id/password', asyncHandler(async (req, res) => {
  const teacher = await loadTeacher(req.params.id);
  checkPassword(req.body?.password);
  teacher.passwordHash = await User.hashPassword(req.body.password);
  await teacher.save();
  res.json({ ok: true });
}));

export default router;
