import { Router } from 'express';
import mongoose from 'mongoose';
import { User, RoutineSlot, ClassSession, Attendance, ATTENDANCE_STATUSES } from '../models/index.js';
import { asyncHandler, HttpError } from '../middleware/asyncHandler.js';
import { getRoutineSettings } from '../services/routine.js';
import { dayKey, parseDay, isoWeekday, addDays, atTime } from '../services/dates.js';

// Teachers mark attendance for their own periods: one lesson = one class, one date, one period.
// Mounted at /api/teacher/attendance behind requireAuth + requireRole('teacher').
const router = Router();
export const EDIT_WINDOW_DAYS = 7; // today and the 6 days before it
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

function readDay(value) {
  const date = parseDay(String(value || ''));
  if (!date) throw new HttpError(400, 'Choose a valid date');
  return { day: dayKey(date), weekday: isoWeekday(date) };
}

// Can this date still be marked or edited by a teacher?
function editState(day) {
  const today = dayKey();
  if (day > today) return { editable: false, reason: "You can't mark attendance for a future date." };
  if (day < addDays(today, -(EDIT_WINDOW_DAYS - 1))) {
    return { editable: false, reason: `Attendance can only be changed for the last ${EDIT_WINDOW_DAYS} days. Ask the principal to change older records.` };
  }
  return { editable: true };
}

// The routine slot that makes this lesson "mine", or a 403.
async function myLesson(teacherId, { batch, weekday, period }) {
  if (!mongoose.isValidObjectId(batch) || !Number.isInteger(period)) throw new HttpError(400, 'Invalid lesson');
  const slot = await RoutineSlot.findOne({ teacher: teacherId, batch, day: weekday, period })
    .populate('batch', 'name grade section').populate('subject', 'name tone').lean();
  if (!slot) throw new HttpError(403, "That isn't one of your periods on this day");
  return slot;
}

// GET /api/teacher/attendance/day?date=2026-12-19
// → my lessons that day (from the routine) and whether each has been marked
router.get('/day', asyncHandler(async (req, res) => {
  const { day, weekday } = readDay(req.query.date);
  const settings = await getRoutineSettings();
  const slots = await RoutineSlot.find({ teacher: req.user._id, day: weekday })
    .populate('batch', 'name').populate('subject', 'name tone').sort({ period: 1 }).lean();

  const sessions = slots.length
    ? await ClassSession.find({ day, $or: slots.map((s) => ({ batch: s.batch._id, period: s.period })) }).lean()
    : [];
  const sessionFor = (slot) => sessions.find((x) => String(x.batch) === String(slot.batch._id) && x.period === slot.period);
  const [counts, rosterSizes] = await Promise.all([
    Attendance.aggregate([
      { $match: { session: { $in: sessions.map((x) => x._id) } } },
      { $group: { _id: { session: '$session', status: '$status' }, count: { $sum: 1 } } },
    ]),
    User.aggregate([
      { $match: { role: 'student', active: true, batch: { $in: slots.map((s) => s.batch._id) } } },
      { $group: { _id: '$batch', count: { $sum: 1 } } },
    ]),
  ]);
  const studentsBy = new Map(rosterSizes.map((r) => [String(r._id), r.count]));

  const lessons = slots.map((slot) => {
    const session = sessionFor(slot);
    const marks = {};
    if (session) counts.filter((c) => String(c._id.session) === String(session._id)).forEach((c) => { marks[c._id.status] = c.count; });
    return {
      batch: slot.batch,
      subject: slot.subject,
      room: slot.room,
      period: slot.period,
      timing: settings.periods[slot.period - 1] || null,
      students: studentsBy.get(String(slot.batch._id)) || 0,
      marked: Boolean(session && Object.keys(marks).length),
      marks,
      markedAt: session?.updatedAt || null,
      markedByOther: Boolean(session && String(session.teacher) !== String(req.user._id)),
    };
  });
  res.json({ day, weekday, isWorkingDay: settings.days.includes(weekday), ...editState(day), lessons });
}));

// GET /api/teacher/attendance/lesson?date=2026-12-19&period=3&batch=<id>
// → the class roster with any saved marks
router.get('/lesson', asyncHandler(async (req, res) => {
  const { day, weekday } = readDay(req.query.date);
  const period = Number(req.query.period);
  const slot = await myLesson(req.user._id, { batch: req.query.batch, weekday, period });
  const settings = await getRoutineSettings();
  const [students, session] = await Promise.all([
    User.find({ role: 'student', active: true, batch: slot.batch._id }).select('name rollNumber').lean(),
    ClassSession.findOne({ batch: slot.batch._id, day, period }).populate('teacher', 'name').lean(),
  ]);
  const saved = session ? await Attendance.find({ session: session._id }).select('student status').lean() : [];
  const statusBy = new Map(saved.map((a) => [String(a.student), a.status]));
  students.sort((a, b) => collator.compare(a.rollNumber || '', b.rollNumber || '') || a.name.localeCompare(b.name));

  res.json({
    day,
    period,
    timing: settings.periods[period - 1] || null,
    batch: slot.batch,
    subject: slot.subject,
    room: slot.room,
    ...editState(day),
    marked: saved.length > 0,
    markedAt: session?.updatedAt || null,
    markedBy: session?.teacher?.name || null,
    students: students.map((s) => ({ ...s, status: statusBy.get(String(s._id)) || null })),
  });
}));

// PUT /api/teacher/attendance/lesson  { date, period, batch, records: [{ student, status }] }
router.put('/lesson', asyncHandler(async (req, res) => {
  const { date, period, batch, records } = req.body || {};
  const { day, weekday } = readDay(date);
  const state = editState(day);
  if (!state.editable) throw new HttpError(403, state.reason);
  const slot = await myLesson(req.user._id, { batch, weekday, period: Number(period) });
  const settings = await getRoutineSettings();
  if (!settings.days.includes(weekday)) throw new HttpError(400, 'That day is not a working day');
  if (!Array.isArray(records) || !records.length) throw new HttpError(400, 'Mark at least one student');

  // Every record must be a current student of this class, with a valid status.
  const roster = new Set((await User.find({ role: 'student', active: true, batch: slot.batch._id }).select('_id').lean()).map((s) => String(s._id)));
  const seen = new Set();
  for (const r of records) {
    if (!roster.has(String(r.student))) throw new HttpError(400, 'One of the students is not in this class');
    if (!ATTENDANCE_STATUSES.includes(r.status)) throw new HttpError(400, 'Each student needs a status: present, absent, late or leave');
    if (seen.has(String(r.student))) throw new HttpError(400, 'A student appears twice');
    seen.add(String(r.student));
  }

  const timing = settings.periods[slot.period - 1];
  const startsAt = atTime(day, timing.start);
  const session = await ClassSession.findOneAndUpdate(
    { batch: slot.batch._id, day, period: slot.period },
    {
      $set: { subject: slot.subject._id, teacher: req.user._id, room: slot.room, startsAt, endsAt: atTime(day, timing.end), status: 'completed' },
    },
    { upsert: true, new: true, runValidators: true },
  );
  const now = new Date();
  await Attendance.bulkWrite(records.map((r) => ({
    updateOne: {
      filter: { session: session._id, student: r.student },
      update: { $set: { status: r.status, batch: slot.batch._id, date: startsAt, markedBy: req.user._id, markedAt: now } },
      upsert: true,
    },
  })));

  const summary = {};
  records.forEach((r) => { summary[r.status] = (summary[r.status] || 0) + 1; });
  res.json({ ok: true, saved: records.length, summary });
}));

export default router;
