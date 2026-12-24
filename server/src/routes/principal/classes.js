import { Router } from 'express';
import mongoose from 'mongoose';
import { Batch, Subject, User, RoutineSlot, TeachingAssignment } from '../../models/index.js';
import { asyncHandler, HttpError } from '../../middleware/asyncHandler.js';

const router = Router();
const TONES = ['purple', 'blue', 'pink', 'green', 'orange'];
// "Class 2" sorts before "Class 10"
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

// GET /api/principal/classes  → class-sections with student counts and weekly periods
router.get('/classes', asyncHandler(async (_req, res) => {
  const [batches, students, periods, assignments] = await Promise.all([
    Batch.find().lean(),
    User.aggregate([{ $match: { role: 'student' } }, { $group: { _id: '$batch', count: { $sum: 1 } } }]),
    RoutineSlot.aggregate([{ $group: { _id: '$batch', count: { $sum: 1 } } }]),
    TeachingAssignment.find().populate('teacher', 'name').populate('subject', 'name tone').lean(),
  ]);
  // Teachers assigned to each section through the routine: { batchId: [{ teacher, subjects: [...] }] }
  const teachersBy = new Map();
  for (const a of assignments) {
    if (!a.teacher || !a.subject) continue;
    const list = teachersBy.get(String(a.batch)) || [];
    let entry = list.find((x) => String(x._id) === String(a.teacher._id));
    if (!entry) list.push((entry = { _id: a.teacher._id, name: a.teacher.name, subjects: [] }));
    entry.subjects.push(a.subject);
    teachersBy.set(String(a.batch), list);
  }
  const count = (list) => new Map(list.map((x) => [String(x._id), x.count]));
  const studentsBy = count(students);
  const periodsBy = count(periods);
  batches.sort((a, b) => collator.compare(a.grade, b.grade) || collator.compare(a.section, b.section));
  res.json({
    classes: batches.map((b) => ({ ...b, studentCount: studentsBy.get(String(b._id)) || 0, periodsPerWeek: periodsBy.get(String(b._id)) || 0,
      teachers: (teachersBy.get(String(b._id)) || []).sort((x, y) => x.name.localeCompare(y.name)) })),
  });
}));

// POST /api/principal/classes  { grade: "Class 6", sections: "A, B, C" }
router.post('/classes', asyncHandler(async (req, res) => {
  const grade = String(req.body?.grade || '').trim();
  const sections = String(req.body?.sections || '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
  if (!grade) throw new HttpError(400, 'Enter the class name, e.g. "Class 6"');
  if (!sections.length) throw new HttpError(400, 'Enter at least one section, e.g. "A" or "A, B, C"');
  const created = [];
  const skipped = [];
  for (const section of [...new Set(sections)]) {
    if (await Batch.exists({ grade, section })) skipped.push(section);
    else created.push(await Batch.create({ grade, section }));
  }
  res.status(201).json({ created, skipped });
}));

// DELETE /api/principal/classes/:id  (only when empty)
router.delete('/classes/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) throw new HttpError(400, 'Invalid class id');
  if (await User.exists({ role: 'student', batch: id })) throw new HttpError(409, 'This section still has students. Move them first.');
  if (await RoutineSlot.exists({ batch: id })) throw new HttpError(409, 'This section has periods in the routine. Clear its routine first.');
  await TeachingAssignment.deleteMany({ batch: id });
  await Batch.deleteOne({ _id: id });
  res.json({ ok: true });
}));

// GET /api/principal/subjects
router.get('/subjects', asyncHandler(async (_req, res) => {
  const subjects = await Subject.find().sort({ name: 1 }).lean();
  res.json({ subjects });
}));

// POST /api/principal/subjects  { name, code? }
router.post('/subjects', asyncHandler(async (req, res) => {
  const name = String(req.body?.name || '').trim();
  if (!name) throw new HttpError(400, 'Subject name is required');
  if (await Subject.exists({ name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') })) {
    throw new HttpError(409, `${name} already exists`);
  }
  const total = await Subject.countDocuments();
  const code = String(req.body?.code || name.slice(0, 3)).trim().toUpperCase();
  const subject = await Subject.create({ name, code, tone: TONES[total % TONES.length] });
  res.status(201).json({ subject });
}));

// DELETE /api/principal/subjects/:id  (only when not in the routine)
router.delete('/subjects/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) throw new HttpError(400, 'Invalid subject id');
  if (await RoutineSlot.exists({ subject: id })) throw new HttpError(409, 'This subject is used in the routine. Remove those periods first.');
  await User.updateMany({ subjects: id }, { $pull: { subjects: id } });
  await Subject.deleteOne({ _id: id });
  res.json({ ok: true });
}));

export default router;
