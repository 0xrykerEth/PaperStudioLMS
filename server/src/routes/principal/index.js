import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { asyncHandler } from '../../middleware/asyncHandler.js';
import { User, Batch, RoutineSlot, TeacherAttendance } from '../../models/index.js';
import { getRoutineSettings } from '../../services/routine.js';
import teachers from './teachers.js';
import classes from './classes.js';
import routine from './routine.js';
import teacherAttendance from './teacherAttendance.js';
import students from './students.js';
import parents from './parents.js';

// Everything under /api/principal is for the principal only.
const router = Router();
router.use(requireAuth, requireRole('principal'));

// GET /api/principal/overview?day=2026-12-19&weekday=6
router.get('/overview', asyncHandler(async (req, res) => {
  const day = String(req.query.day || '');
  const weekday = Number(req.query.weekday);
  const [students, teachers, classes, marks, settings, periodsToday] = await Promise.all([
    User.countDocuments({ role: 'student', active: true }),
    User.countDocuments({ role: 'teacher', active: true }),
    Batch.countDocuments(),
    TeacherAttendance.aggregate([{ $match: { day } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    getRoutineSettings(),
    RoutineSlot.countDocuments({ day: weekday }),
  ]);
  const teacherMarks = Object.fromEntries(marks.map((m) => [m._id, m.count]));
  res.json({ students, teachers, classes, teacherMarks, periodsToday, isWorkingDay: settings.days.includes(weekday) });
}));

router.use('/teachers', teachers);
router.use('/students', students);
router.use('/parents', parents);
router.use('/', classes); // /classes and /subjects
router.use('/routine', routine);
router.use('/teacher-attendance', teacherAttendance);

export default router;
