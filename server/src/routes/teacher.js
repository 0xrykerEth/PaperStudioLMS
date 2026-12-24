import { Router } from 'express';
import mongoose from 'mongoose';
import { User, TeachingAssignment, RoutineSlot } from '../models/index.js';
import { asyncHandler, HttpError } from '../middleware/asyncHandler.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { canManageBatch } from '../middleware/access.js';
import { getRoutineSettings } from '../services/routine.js';
import attendanceRoutes from './teacherAttendance.js';
import assignmentRoutes from './teacherAssignments.js';
import syllabusRoutes from './teacherSyllabus.js';

// Everything under /api/teacher is for teachers, and only ever about the teacher's own classes.
// "Own classes" = class-sections the principal assigned to them in the routine (TeachingAssignment).
const router = Router();
router.use(requireAuth, requireRole('teacher'));
router.use('/attendance', attendanceRoutes);
router.use('/assignments', assignmentRoutes);
router.use('/syllabus', syllabusRoutes);
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

// GET /api/teacher/classes → my class-sections, the subjects I teach there, student counts, periods per week
router.get('/classes', asyncHandler(async (req, res) => {
  const me = req.user._id;
  const [assignments, periods] = await Promise.all([
    TeachingAssignment.find({ teacher: me }).populate('batch', 'name grade section').populate('subject', 'name tone').lean(),
    RoutineSlot.aggregate([{ $match: { teacher: me } }, { $group: { _id: '$batch', count: { $sum: 1 } } }]),
  ]);
  const classes = new Map();
  for (const a of assignments) {
    if (!a.batch) continue;
    const key = String(a.batch._id);
    if (!classes.has(key)) classes.set(key, { ...a.batch, subjects: [] });
    if (a.subject) classes.get(key).subjects.push(a.subject);
  }
  const ids = [...classes.keys()].map((id) => new mongoose.Types.ObjectId(id));
  const counts = await User.aggregate([
    { $match: { role: 'student', active: true, batch: { $in: ids } } },
    { $group: { _id: '$batch', count: { $sum: 1 } } },
  ]);
  const studentsBy = new Map(counts.map((c) => [String(c._id), c.count]));
  const periodsBy = new Map(periods.map((p) => [String(p._id), p.count]));
  const list = [...classes.values()]
    .map((c) => ({ ...c, studentCount: studentsBy.get(String(c._id)) || 0, periodsPerWeek: periodsBy.get(String(c._id)) || 0 }))
    .sort((a, b) => collator.compare(a.grade, b.grade) || collator.compare(a.section, b.section));
  res.json({ classes: list });
}));

// GET /api/teacher/classes/:batchId/students → the students of one of MY classes (403 otherwise)
router.get('/classes/:batchId/students', asyncHandler(async (req, res) => {
  const { batchId } = req.params;
  if (!mongoose.isValidObjectId(batchId)) throw new HttpError(400, 'Invalid class');
  if (!(await canManageBatch(req.user, batchId))) throw new HttpError(403, "You aren't assigned to this class");
  const [assignments, students] = await Promise.all([
    TeachingAssignment.find({ teacher: req.user._id, batch: batchId }).populate('batch', 'name grade section').populate('subject', 'name tone').lean(),
    User.find({ role: 'student', active: true, batch: batchId }).select('name email rollNumber phone').lean(),
  ]);
  students.sort((a, b) => collator.compare(a.rollNumber || '', b.rollNumber || '') || a.name.localeCompare(b.name));
  res.json({
    class: assignments[0]?.batch,
    subjects: assignments.map((a) => a.subject).filter(Boolean),
    students,
  });
}));

// GET /api/teacher/routine → my weekly timetable
router.get('/routine', asyncHandler(async (req, res) => {
  const [settings, slots] = await Promise.all([
    getRoutineSettings(),
    RoutineSlot.find({ teacher: req.user._id }).populate('batch', 'name').populate('subject', 'name tone').lean(),
  ]);
  res.json({ ...settings, slots });
}));

export default router;
