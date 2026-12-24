// ALL "who can see whose data" rules live in this file.
// MongoDB has no row-level security, so every route that touches student data must go through here.
import { User, TeachingAssignment } from '../models/index.js';
import { asyncHandler, HttpError } from './asyncHandler.js';

const same = (a, b) => String(a) === String(b);

// Batch ids a teacher teaches (any subject).
export async function teacherBatchIds(teacherId) {
  return TeachingAssignment.distinct('batch', { teacher: teacherId });
}

export async function canViewStudent(user, studentId) {
  switch (user.role) {
    case 'principal':
      return true;
    case 'student':
      return same(user._id, studentId);
    case 'parent':
      return (user.children || []).some((child) => same(child, studentId));
    case 'teacher': {
      const student = await User.findOne({ _id: studentId, role: 'student' }).select('batch').lean();
      if (!student?.batch) return false;
      return Boolean(await TeachingAssignment.exists({ teacher: user._id, batch: student.batch }));
    }
    default:
      return false;
  }
}

// A teacher may manage a batch only if they teach it; the principal may manage any batch.
export async function canManageBatch(user, batchId) {
  if (user.role === 'principal') return true;
  if (user.role !== 'teacher') return false;
  return Boolean(await TeachingAssignment.exists({ teacher: user._id, batch: batchId }));
}

// Route guard: router.get('/students/:studentId/...', requireAuth, requireStudentAccess(), handler)
export const requireStudentAccess = (param = 'studentId') =>
  asyncHandler(async (req, _res, next) => {
    const studentId = req.params[param];
    if (!/^[a-f\d]{24}$/i.test(studentId)) throw new HttpError(400, 'Invalid student id');
    if (!(await canViewStudent(req.user, studentId))) throw new HttpError(403, 'You cannot view this student');
    next();
  });
