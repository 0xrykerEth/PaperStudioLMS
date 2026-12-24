import mongoose from 'mongoose';

const { Schema, model } = mongoose;
const id = (ref, extra = {}) => ({ type: Schema.Types.ObjectId, ref, ...extra });

// One document per student per lesson (period). Teachers save a whole roster with a single bulkWrite.
export const ATTENDANCE_STATUSES = ['present', 'absent', 'late', 'leave'];
const attendanceSchema = new Schema({
  session: id('ClassSession', { required: true }),
  student: id('User', { required: true }),
  batch: id('Batch', { required: true }), // copied from the session for fast batch reports
  date: { type: Date, required: true },   // copied from session.startsAt
  status: { type: String, enum: ATTENDANCE_STATUSES, required: true },
  markedBy: id('User', { required: true }),
  markedAt: { type: Date, default: Date.now },
});
attendanceSchema.index({ session: 1, student: 1 }, { unique: true });
attendanceSchema.index({ student: 1, date: -1 });
attendanceSchema.index({ batch: 1, date: -1 });
export const Attendance = model('Attendance', attendanceSchema);

// One document per teacher per day. `day` is "YYYY-MM-DD" so the unique index works across time zones.
const teacherAttendanceSchema = new Schema({
  teacher: id('User', { required: true }),
  day: { type: String, required: true },
  status: { type: String, enum: ['present', 'absent', 'leave', 'half_day'], required: true },
  checkIn: String,  // "08:45"
  checkOut: String, // "15:30"
  markedBy: id('User'), // the teacher themself, or the principal when overriding
  note: String,
});
teacherAttendanceSchema.index({ teacher: 1, day: -1 }, { unique: true });
export const TeacherAttendance = model('TeacherAttendance', teacherAttendanceSchema);
