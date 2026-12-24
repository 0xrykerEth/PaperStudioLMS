import { Router } from 'express';
import { User, Assignment, Chapter, Attendance, RoutineSlot, TestAttempt } from '../models/index.js';
import testRoutes from './studentTests.js';
import { testState, finalizeIfExpired, totalMarks } from '../services/cbt.js';
import { dayKey, parseDay, isoWeekday, atTime } from '../services/dates.js';
import { getRoutineSettings } from '../services/routine.js';
import { summarize, bySubject, dayStatuses, scheduleFor, nextLesson } from '../services/studentPortal.js';
import { asyncHandler, HttpError } from '../middleware/asyncHandler.js';
import { requireAuth } from '../middleware/auth.js';
import { requireStudentAccess } from '../middleware/access.js';

const router = Router();
router.use(requireAuth);

// Every route here is about one student and goes through requireStudentAccess():
// the student themself, their parent, a teacher of their class, or the principal.

async function loadStudent(id) {
  const student = await User.findOne({ _id: id, role: 'student' }).select('name rollNumber batch').populate('batch', 'name').lean();
  if (!student) throw new HttpError(404, 'Student not found');
  return student;
}

// All attendance marks of a student (optionally from a date), flattened to { day, period, status, subject, markedBy, markedAt }
async function loadMarks(studentId, filter = {}) {
  const rows = await Attendance.find({ student: studentId, ...filter })
    .populate({ path: 'session', select: 'day period subject', populate: { path: 'subject', select: 'name tone code' } })
    .populate('markedBy', 'name')
    .sort({ date: -1 }).lean();
  return rows.map((r) => ({
    day: r.session?.day || dayKey(r.date),
    period: r.session?.period ?? null,
    subject: r.session?.subject || null,
    status: r.status,
    markedBy: r.markedBy?.name || null,
    markedAt: r.markedAt,
    date: r.date,
  }));
}

async function loadRoutine(batchId) {
  const [settings, slots] = await Promise.all([
    getRoutineSettings(),
    batchId ? RoutineSlot.find({ batch: batchId }).populate('subject', 'name tone').populate('teacher', 'name').lean() : [],
  ]);
  return { settings, slots };
}

router.get('/:studentId', requireStudentAccess(), asyncHandler(async (req, res) => {
  const student = await User.findOne({ _id: req.params.studentId, role: 'student' })
    .populate('batch', 'name program')
    .lean();
  if (!student) throw new HttpError(404, 'Student not found');
  delete student.passwordHash;
  res.json({ student });
}));

// GET /api/students/:studentId/assignments → the assignments of the student's class-section
// that have been released (assignedOn ≤ today), newest due date first.
router.get('/:studentId/assignments', requireStudentAccess(), asyncHandler(async (req, res) => {
  const student = await User.findOne({ _id: req.params.studentId, role: 'student' }).select('name batch').populate('batch', 'name').lean();
  if (!student) throw new HttpError(404, 'Student not found');
  if (!student.batch) return res.json({ student, assignments: [] });
  const assignments = await Assignment.find({ batch: student.batch._id, assignedOn: { $lte: dayKey() } })
    .populate('subject', 'name tone').populate('createdBy', 'name')
    .select('-attachments').sort({ dueAt: -1 }).limit(300).lean();
  const tests = assignments.filter((a) => a.kind === 'test');
  const attempts = tests.length ? await TestAttempt.find({ student: student._id, assignment: { $in: tests.map((t) => t._id) } }) : [];
  const attemptBy = new Map(attempts.map((a) => [String(a.assignment), a]));
  for (const a of assignments) {
    if (a.kind !== 'test') continue;
    const attempt = attemptBy.get(String(a._id));
    if (attempt && finalizeIfExpired(attempt, a.test)) await attempt.save();
    const state = testState(a, attempt);
    a.testInfo = {
      state, opensAt: a.test.opensAt, durationMinutes: a.test.durationMinutes, questionCount: a.test.questions.length,
      maxScore: totalMarks(a.test), deadline: attempt?.deadline, score: state === 'closed' ? attempt?.score : undefined,
    };
    delete a.test; // the questions (and correct answers) never go to the list
  }
  res.json({ student, assignments, now: new Date().toISOString() });
}));

// GET /api/students/:studentId/syllabus → chapters of the student's class-section, grouped by subject
router.get('/:studentId/syllabus', requireStudentAccess(), asyncHandler(async (req, res) => {
  const student = await User.findOne({ _id: req.params.studentId, role: 'student' }).select('name batch').populate('batch', 'name').lean();
  if (!student) throw new HttpError(404, 'Student not found');
  if (!student.batch) return res.json({ student, subjects: [] });
  const chapters = await Chapter.find({ batch: student.batch._id })
    .populate('subject', 'name tone').populate('updatedBy', 'name').sort({ order: 1 }).lean();
  const bySubject = new Map();
  for (const c of chapters) {
    if (!c.subject) continue;
    const key = String(c.subject._id);
    if (!bySubject.has(key)) bySubject.set(key, { subject: c.subject, chapters: [] });
    bySubject.get(key).chapters.push({ ...c, subject: undefined, batch: undefined, createdBy: undefined });
  }
  const subjects = [...bySubject.values()].sort((a, b) => a.subject.name.localeCompare(b.subject.name)).map((s) => ({
    ...s,
    completed: s.chapters.filter((c) => c.status === 'completed').length,
    teacher: s.chapters.find((c) => c.updatedBy)?.updatedBy?.name,
  }));
  res.json({ student, subjects });
}));

// Online tests: /api/students/:studentId/tests/:assignmentId…
router.use('/:studentId/tests', requireStudentAccess(), testRoutes);

// GET /api/students/:studentId/dashboard → everything the dashboard cards need, in one request
router.get('/:studentId/dashboard', requireStudentAccess(), asyncHandler(async (req, res) => {
  const student = await loadStudent(req.params.studentId);
  const batchId = student.batch?._id;
  const now = new Date();
  const today = dayKey(now);
  const monthStart = atTime(`${today.slice(0, 7)}-01`, '00:00');

  const [{ settings, slots }, marks, upcoming, chapters] = await Promise.all([
    loadRoutine(batchId),
    loadMarks(student._id),
    batchId
      ? Assignment.find({ batch: batchId, assignedOn: { $lte: today }, dueAt: { $gte: now } })
        .populate('subject', 'name tone').select('title subject dueAt maxMarks kind test.opensAt test.durationMinutes').sort({ dueAt: 1 }).limit(5).lean()
      : [],
    batchId ? Chapter.find({ batch: batchId }).populate('subject', 'name tone').select('subject status').lean() : [],
  ]);

  const monthMarks = marks.filter((m) => m.date >= monthStart);
  const last = marks[0];
  const syllabus = new Map();
  for (const c of chapters) {
    if (!c.subject) continue;
    const key = String(c.subject._id);
    if (!syllabus.has(key)) syllabus.set(key, { subject: c.subject, completed: 0, total: 0 });
    const entry = syllabus.get(key);
    entry.total += 1;
    if (c.status === 'completed') entry.completed += 1;
  }

  res.json({
    student,
    today: { day: today, weekday: isoWeekday(now), isWorkingDay: settings.days.includes(isoWeekday(now)) },
    next: nextLesson(slots, settings, now),
    schedule: scheduleFor(slots, settings, isoWeekday(now)),
    attendance: {
      month: summarize(monthMarks),
      overall: summarize(marks),
      last: last ? { status: last.status, subject: last.subject?.name, period: last.period, day: last.day, by: last.markedBy, at: last.markedAt } : null,
      bySubject: bySubject(marks),
    },
    upcoming,
    syllabus: [...syllabus.values()].sort((a, b) => a.subject.name.localeCompare(b.subject.name)),
  });
}));

// GET /api/students/:studentId/attendance?month=2026-12
// → that month's marks (period by period), a day-by-day calendar, totals, and assignment due dates
router.get('/:studentId/attendance', requireStudentAccess(), asyncHandler(async (req, res) => {
  const student = await loadStudent(req.params.studentId);
  const month = String(req.query.month || dayKey().slice(0, 7));
  if (!/^\d{4}-\d{2}$/.test(month) || !parseDay(`${month}-01`)) throw new HttpError(400, 'Choose a valid month');
  const start = atTime(`${month}-01`, '00:00');
  const end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
  const { settings } = await loadRoutine(null);

  const [marks, dueSoon] = await Promise.all([
    loadMarks(student._id, { date: { $gte: start, $lt: end } }),
    student.batch
      ? Assignment.find({ batch: student.batch._id, assignedOn: { $lte: dayKey() }, dueAt: { $gte: start, $lt: end } }).select('dueAt').lean()
      : [],
  ]);
  const events = {};
  for (const a of dueSoon) events[dayKey(a.dueAt)] = 'assignment';

  res.json({
    student,
    month,
    summary: summarize(marks),
    bySubject: bySubject(marks),
    calendar: dayStatuses(marks),
    events,
    records: marks.map((m) => ({ ...m, timing: settings.periods[(m.period || 0) - 1] || null })),
  });
}));

// GET /api/students/:studentId/routine → the class's weekly timetable
router.get('/:studentId/routine', requireStudentAccess(), asyncHandler(async (req, res) => {
  const student = await loadStudent(req.params.studentId);
  const { settings, slots } = await loadRoutine(student.batch?._id);
  res.json({
    student,
    ...settings,
    slots: slots.map((s) => ({ _id: s._id, day: s.day, period: s.period, subject: s.subject, teacher: s.teacher?.name, room: s.room })),
  });
}));

export default router;
