import { Router } from 'express';
import mongoose from 'mongoose';
import { User, TeacherAttendance } from '../../models/index.js';
import { asyncHandler, HttpError } from '../../middleware/asyncHandler.js';

const router = Router();
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const STATUSES = ['present', 'absent', 'leave', 'half_day'];

// GET /api/principal/teacher-attendance?day=2026-12-19
// → every active teacher with that day's mark (or null) and this month's totals
router.get('/', asyncHandler(async (req, res) => {
  const day = String(req.query.day || '');
  if (!DAY.test(day)) throw new HttpError(400, 'Choose a date');
  const month = day.slice(0, 7);
  const [teachers, marks, monthly] = await Promise.all([
    User.find({ role: 'teacher', active: true }).select('name email subjects').populate('subjects', 'name').sort({ name: 1 }).lean(),
    TeacherAttendance.find({ day }).lean(),
    TeacherAttendance.aggregate([
      { $match: { day: { $regex: `^${month}` } } },
      { $group: { _id: { teacher: '$teacher', status: '$status' }, count: { $sum: 1 } } },
    ]),
  ]);
  const markBy = new Map(marks.map((m) => [String(m.teacher), m]));
  const monthBy = new Map();
  for (const { _id, count } of monthly) {
    const key = String(_id.teacher);
    monthBy.set(key, { ...(monthBy.get(key) || {}), [_id.status]: count });
  }
  res.json({
    day,
    rows: teachers.map((t) => {
      const mark = markBy.get(String(t._id));
      return {
        teacher: t,
        status: mark?.status || null,
        checkIn: mark?.checkIn || '',
        checkOut: mark?.checkOut || '',
        note: mark?.note || '',
        month: monthBy.get(String(t._id)) || {},
      };
    }),
  });
}));

// PUT /api/principal/teacher-attendance  { day, records: [{ teacher, status|null, checkIn?, checkOut?, note? }] }
// status null clears that teacher's mark for the day.
router.put('/', asyncHandler(async (req, res) => {
  const { day, records } = req.body || {};
  if (!DAY.test(day || '')) throw new HttpError(400, 'Choose a date');
  if (!Array.isArray(records)) throw new HttpError(400, 'Nothing to save');
  const ops = records.map((r, i) => {
    if (!mongoose.isValidObjectId(r.teacher)) throw new HttpError(400, `Row ${i + 1}: invalid teacher`);
    if (r.status === null || r.status === '') return { deleteOne: { filter: { teacher: r.teacher, day } } };
    if (!STATUSES.includes(r.status)) throw new HttpError(400, `Row ${i + 1}: invalid status`);
    for (const field of ['checkIn', 'checkOut']) {
      if (r[field] && !TIME.test(r[field])) throw new HttpError(400, `Row ${i + 1}: ${field === 'checkIn' ? 'check-in' : 'check-out'} must look like 08:45`);
    }
    // Fields left empty must be removed explicitly: Mongoose drops `undefined` from $set,
    // so e.g. switching Present → Absent would otherwise keep the old check-in time.
    const working = r.status === 'present' || r.status === 'half_day';
    const values = {
      checkIn: working ? r.checkIn : '',
      checkOut: working ? r.checkOut : '',
      note: r.note?.trim(),
    };
    const $set = { status: r.status, markedBy: req.user._id };
    const $unset = {};
    for (const [key, value] of Object.entries(values)) {
      if (value) $set[key] = value; else $unset[key] = '';
    }
    return {
      updateOne: {
        filter: { teacher: r.teacher, day },
        update: Object.keys($unset).length ? { $set, $unset } : { $set },
        upsert: true,
      },
    };
  });
  if (ops.length) await TeacherAttendance.bulkWrite(ops);
  res.json({ ok: true, saved: ops.length });
}));

export default router;
