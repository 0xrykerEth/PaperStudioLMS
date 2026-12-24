import mongoose from 'mongoose';

const { Schema, model } = mongoose;
const id = (ref, extra = {}) => ({ type: Schema.Types.ObjectId, ref, ...extra });

// A class-section, e.g. "Class 10 – A". (Called a batch in code; shown as "class" in the app.)
const batchSchema = new Schema({
  grade: { type: String, required: true, trim: true },                   // "Class 10", "LKG", "JEE 2027"
  section: { type: String, required: true, trim: true, uppercase: true }, // "A"
  name: String,                                                           // set automatically: "Class 10 – A"
  program: String,
  startDate: Date,
  endDate: Date,
  active: { type: Boolean, default: true },
}, { timestamps: true });
batchSchema.index({ grade: 1, section: 1 }, { unique: true });
batchSchema.pre('validate', function setName() {
  this.name = `${this.grade} – ${this.section}`;
});
export const Batch = model('Batch', batchSchema);

export const Subject = model('Subject', new Schema({
  name: { type: String, required: true, unique: true },
  code: String,
  tone: { type: String, default: 'purple' }, // colour used by the UI
}));

// Which teacher teaches which subject to which batch. This drives what a teacher can see.
const teachingSchema = new Schema({
  teacher: id('User', { required: true, index: true }),
  batch: id('Batch', { required: true }),
  subject: id('Subject', { required: true }),
});
teachingSchema.index({ teacher: 1, batch: 1, subject: 1 }, { unique: true });
export const TeachingAssignment = model('TeachingAssignment', teachingSchema);

// The weekly routine: one document per class-section, weekday and period.
// The unique indexes make the database itself refuse double bookings.
const routineSlotSchema = new Schema({
  batch: id('Batch', { required: true }),
  day: { type: Number, required: true, min: 1, max: 7 },  // 1 = Monday … 7 = Sunday
  period: { type: Number, required: true, min: 1 },       // 1-based; timings live in Setting "routine"
  subject: id('Subject', { required: true }),
  teacher: id('User', { required: true }),
  room: String,
}, { timestamps: true });
routineSlotSchema.index({ batch: 1, day: 1, period: 1 }, { unique: true });   // a class has one lesson per period
routineSlotSchema.index({ teacher: 1, day: 1, period: 1 }, { unique: true }); // a teacher is in one place per period
export const RoutineSlot = model('RoutineSlot', routineSlotSchema);

// Institute-wide settings stored as key/value (e.g. key "routine" → { days, periods }).
export const Setting = model('Setting', new Schema({
  key: { type: String, required: true, unique: true },
  value: Schema.Types.Mixed,
}, { timestamps: true }));

// One lesson on one date: created the first time a teacher marks attendance for it
// (copied from the routine, so later routine changes don't rewrite history).
const classSessionSchema = new Schema({
  batch: id('Batch', { required: true }),
  day: { type: String, required: true },   // "2026-12-19"
  period: { type: Number, required: true }, // routine period number
  subject: id('Subject', { required: true }),
  teacher: id('User', { required: true }),
  topic: String,
  room: String,
  startsAt: { type: Date, required: true },
  endsAt: { type: Date, required: true },
  status: { type: String, enum: ['scheduled', 'completed', 'cancelled'], default: 'scheduled' },
}, { timestamps: true });
classSessionSchema.index({ batch: 1, day: 1, period: 1 }, { unique: true });
classSessionSchema.index({ teacher: 1, day: 1 });
export const ClassSession = model('ClassSession', classSessionSchema);

// Syllabus: chapters a teacher builds for one class-section and subject, in teaching order.
// Each chapter carries its important topics and study resources (links and YouTube videos).
const resourceSchema = new Schema({
  kind: { type: String, enum: ['link', 'video'], required: true },
  title: { type: String, trim: true },
  url: { type: String, required: true },
  videoId: String, // YouTube id, for kind "video"
}, { _id: true });
const chapterSchema = new Schema({
  batch: id('Batch', { required: true }),
  subject: id('Subject', { required: true }),
  title: { type: String, required: true, trim: true },
  description: { type: String, trim: true },
  order: { type: Number, required: true },
  status: { type: String, enum: ['not_started', 'in_progress', 'completed'], default: 'not_started' },
  completedOn: String, // "2026-12-19"
  topics: [{ type: String, trim: true }],
  resources: [resourceSchema],
  createdBy: id('User'),
  updatedBy: id('User'),
}, { timestamps: true });
chapterSchema.index({ batch: 1, subject: 1, order: 1 });
export const Chapter = model('Chapter', chapterSchema);
