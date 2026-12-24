import { Router } from 'express';
import mongoose from 'mongoose';
import { Batch, User, Subject, RoutineSlot, TeachingAssignment } from '../../models/index.js';
import { asyncHandler, HttpError } from '../../middleware/asyncHandler.js';
import { DAY_NAMES, getRoutineSettings, saveRoutineSettings, syncTeachingAssignment } from '../../services/routine.js';

const router = Router();
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const populateSlot = (query) => query
  .populate('subject', 'name code tone')
  .populate('teacher', 'name active')
  .populate('batch', 'name grade section');

// GET /api/principal/routine/settings → { days, periods }
router.get('/settings', asyncHandler(async (_req, res) => {
  res.json(await getRoutineSettings());
}));

// PUT /api/principal/routine/settings  { days: [1..7], periods: [{ label, start, end }] }
router.put('/settings', asyncHandler(async (req, res) => {
  const { days, periods } = req.body || {};
  if (!Array.isArray(days) || !days.length || days.some((d) => !Number.isInteger(d) || d < 1 || d > 7)) {
    throw new HttpError(400, 'Pick at least one working day');
  }
  if (!Array.isArray(periods) || !periods.length) throw new HttpError(400, 'Add at least one period');
  periods.forEach((p, i) => {
    if (!TIME.test(p.start) || !TIME.test(p.end) || p.start >= p.end) {
      throw new HttpError(400, `Period ${i + 1}: enter a start and end time, with the end after the start`);
    }
    if (i > 0 && p.start < periods[i - 1].end) throw new HttpError(400, `Period ${i + 1} starts before period ${i} ends`);
  });
  // Removing days or periods must not orphan existing lessons.
  const orphan = await RoutineSlot.findOne({ $or: [{ day: { $nin: days } }, { period: { $gt: periods.length } }] })
    .populate('batch', 'name').lean();
  if (orphan) {
    throw new HttpError(409, `${orphan.batch.name} has a lesson on ${DAY_NAMES[orphan.day]} period ${orphan.period}, which this change would remove. Clear it first.`);
  }
  const clean = {
    days: [...new Set(days)].sort(),
    periods: periods.map((p, i) => ({ label: String(p.label || `Period ${i + 1}`).trim(), start: p.start, end: p.end })),
  };
  res.json(await saveRoutineSettings(clean));
}));

// GET /api/principal/routine/busy?day=1&period=3 → teachers already teaching somewhere in that period
router.get('/busy', asyncHandler(async (req, res) => {
  const day = Number(req.query.day);
  const period = Number(req.query.period);
  const slots = await RoutineSlot.find({ day, period }).populate('batch', 'name').select('teacher batch').lean();
  res.json({ busy: slots.map((s) => ({ teacher: s.teacher, batch: s.batch?._id, batchName: s.batch?.name })) });
}));

// GET /api/principal/routine?batch=<id>  or  ?teacher=<id>
router.get('/', asyncHandler(async (req, res) => {
  const { batch, teacher } = req.query;
  const filter = {};
  if (batch) filter.batch = batch;
  if (teacher) filter.teacher = teacher;
  if (!Object.keys(filter).length) throw new HttpError(400, 'Choose a class or a teacher');
  if (Object.values(filter).some((v) => !mongoose.isValidObjectId(v))) throw new HttpError(400, 'Invalid id');
  const [settings, slots] = await Promise.all([getRoutineSettings(), populateSlot(RoutineSlot.find(filter)).lean()]);
  res.json({ ...settings, slots });
}));

// PUT /api/principal/routine/slot  { batch, day, period, subject, teacher, room? }
// Creates or replaces the lesson for that class, day and period.
router.put('/slot', asyncHandler(async (req, res) => {
  const { batch, day, period, subject, teacher, room } = req.body || {};
  if (![batch, subject, teacher].every((v) => mongoose.isValidObjectId(v))) throw new HttpError(400, 'Choose a class, subject and teacher');
  const settings = await getRoutineSettings();
  if (!settings.days.includes(day)) throw new HttpError(400, 'That day is not a working day');
  if (!Number.isInteger(period) || period < 1 || period > settings.periods.length) throw new HttpError(400, 'That period does not exist');

  const [batchDoc, subjectDoc, teacherDoc] = await Promise.all([
    Batch.findById(batch).lean(),
    Subject.findById(subject).lean(),
    User.findOne({ _id: teacher, role: 'teacher' }).lean(),
  ]);
  if (!batchDoc) throw new HttpError(404, 'Class not found');
  if (!subjectDoc) throw new HttpError(404, 'Subject not found');
  if (!teacherDoc) throw new HttpError(404, 'Teacher not found');
  if (!teacherDoc.active) throw new HttpError(409, `${teacherDoc.name} is deactivated`);
  if (!(teacherDoc.subjects || []).some((s) => String(s) === String(subject))) {
    throw new HttpError(409, `${teacherDoc.name} isn't set up to teach ${subjectDoc.name}. Add it on the Teachers page first.`);
  }

  const clash = await RoutineSlot.findOne({ teacher, day, period, batch: { $ne: batch } }).populate('batch', 'name').lean();
  if (clash) {
    throw new HttpError(409, `${teacherDoc.name} already teaches ${clash.batch.name} in ${settings.periods[period - 1].label} on ${DAY_NAMES[day]}`);
  }

  const previous = await RoutineSlot.findOne({ batch, day, period }).lean();
  const slot = await RoutineSlot.findOneAndUpdate(
    { batch, day, period },
    room?.trim()
      ? { $set: { subject, teacher, room: room.trim() } }
      : { $set: { subject, teacher }, $unset: { room: '' } }, // explicit $unset: Mongoose drops undefined values
    { upsert: true, new: true, runValidators: true },
  );
  await syncTeachingAssignment({ teacher, batch, subject });
  if (previous) await syncTeachingAssignment(previous);
  res.json({ slot: await populateSlot(RoutineSlot.findById(slot._id)).lean() });
}));

// DELETE /api/principal/routine?batch=<id>   → clear one class-section's timetable
// DELETE /api/principal/routine?all=true       → clear the whole school's timetable (to start from scratch)
// Teachers lose access to a class's students once none of their periods remain in it.
router.delete('/', asyncHandler(async (req, res) => {
  const { batch, all } = req.query;
  if (all === 'true') {
    const { deletedCount } = await RoutineSlot.deleteMany({});
    await TeachingAssignment.deleteMany({});
    return res.json({ ok: true, deleted: deletedCount });
  }
  if (!mongoose.isValidObjectId(batch)) throw new HttpError(400, 'Choose which class to clear');
  const { deletedCount } = await RoutineSlot.deleteMany({ batch });
  await TeachingAssignment.deleteMany({ batch });
  res.json({ ok: true, deleted: deletedCount });
}));

// DELETE /api/principal/routine/slot/:id
router.delete('/slot/:id', asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(400, 'Invalid id');
  const slot = await RoutineSlot.findByIdAndDelete(req.params.id).lean();
  if (!slot) throw new HttpError(404, 'Lesson not found');
  await syncTeachingAssignment(slot);
  res.json({ ok: true });
}));

export default router;
