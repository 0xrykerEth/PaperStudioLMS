import mongoose from 'mongoose';

const { Schema, model } = mongoose;
const id = (ref, extra = {}) => ({ type: Schema.Types.ObjectId, ref, ...extra });
const fileSchema = new Schema({ name: String, url: String, sizeBytes: Number }, { _id: false });

export const Test = model('Test', new Schema({
  title: { type: String, required: true },
  kind: { type: String, enum: ['chapter', 'mock', 'quiz', 'unit'], default: 'chapter' },
  batch: id('Batch', { required: true, index: true }),
  subjects: [id('Subject')],
  scheduledAt: { type: Date, required: true },
  durationMinutes: Number,
  maxMarks: { type: Number, required: true },
  // draft -> scheduled -> published (students and parents only see results once published)
  status: { type: String, enum: ['draft', 'scheduled', 'published'], default: 'scheduled' },
  createdBy: id('User'),
}, { timestamps: true }));

// One document per student per test. Rank and percentile are calculated when the teacher publishes.
const resultSchema = new Schema({
  test: id('Test', { required: true }),
  student: id('User', { required: true }),
  marks: Number,
  absent: { type: Boolean, default: false },
  subjectMarks: [{ _id: false, subject: id('Subject'), marks: Number }],
  rank: Number,
  percentile: Number,
  enteredBy: id('User'),
}, { timestamps: true });
resultSchema.index({ test: 1, student: 1 }, { unique: true });
resultSchema.index({ student: 1, createdAt: -1 });
export const Result = model('Result', resultSchema);

// Homework set by a teacher for one class-section and one of the subjects they teach there.
// Students of that section see it from `assignedOn` onwards.
const linkSchema = new Schema({ label: String, url: { type: String, required: true } }, { _id: false });

// Online test (CBT): multiple-choice questions, one or more correct options each.
const optionSchema = new Schema({ text: { type: String, required: true, trim: true } });
const questionSchema = new Schema({
  text: { type: String, required: true, trim: true },
  options: [optionSchema],
  correct: [{ type: Schema.Types.ObjectId }], // ids of the correct options (never sent to students before close)
  marks: { type: Number, default: 1, min: 0 },
});
const testSchema = new Schema({
  opensAt: { type: Date, required: true },        // students can start from here…
  durationMinutes: { type: Number, required: true }, // …and get this long once they start (capped at dueAt)
  shuffle: { type: Boolean, default: false },      // each student gets the questions in a different order
  questions: [questionSchema],
}, { _id: false });

const assignmentSchema = new Schema({
  kind: { type: String, enum: ['link', 'test'], default: 'link' },
  title: { type: String, required: true, trim: true },
  instructions: { type: String, trim: true },
  batch: id('Batch', { required: true }),
  subject: id('Subject', { required: true }),
  links: [linkSchema],
  assignedOn: { type: String, required: true }, // "2026-12-19": hidden from students before this day
  dueAt: { type: Date, required: true },
  maxMarks: Number,
  attachments: [fileSchema], // for uploaded files later
  test: testSchema,          // only for kind "test"; dueAt is when the test closes
  createdBy: id('User', { required: true }),
}, { timestamps: true });
assignmentSchema.index({ batch: 1, assignedOn: -1 });
assignmentSchema.index({ createdBy: 1, dueAt: -1 });
export const Assignment = model('Assignment', assignmentSchema);

// One student's attempt at an online test.
const attemptSchema = new Schema({
  assignment: id('Assignment', { required: true }),
  student: id('User', { required: true }),
  startedAt: { type: Date, required: true },
  deadline: { type: Date, required: true },          // startedAt + duration, but never after the test closes
  questionOrder: [{ type: Schema.Types.ObjectId }],  // order shown to this student
  answers: [{ _id: false, question: Schema.Types.ObjectId, selected: [Schema.Types.ObjectId] }],
  submittedAt: Date,
  autoSubmitted: { type: Boolean, default: false },  // time ran out instead of the student pressing Submit
  score: Number,
  maxScore: Number,
}, { timestamps: true });
attemptSchema.index({ assignment: 1, student: 1 }, { unique: true });
export const TestAttempt = model('TestAttempt', attemptSchema);

const submissionSchema = new Schema({
  assignment: id('Assignment', { required: true }),
  student: id('User', { required: true }),
  files: [fileSchema],
  submittedAt: { type: Date, default: Date.now },
  status: { type: String, enum: ['submitted', 'late', 'graded', 'returned'], default: 'submitted' },
  grade: Number,
  feedback: String,
  gradedBy: id('User'),
}, { timestamps: true });
submissionSchema.index({ assignment: 1, student: 1 }, { unique: true });
export const Submission = model('Submission', submissionSchema);

export const Doubt = model('Doubt', new Schema({
  student: id('User', { required: true, index: true }),
  subject: id('Subject'),
  question: { type: String, required: true },
  attachments: [fileSchema],
  status: { type: String, enum: ['open', 'answered', 'closed'], default: 'open' },
  answer: String,
  answeredBy: id('User'),
  answeredAt: Date,
}, { timestamps: true }));
