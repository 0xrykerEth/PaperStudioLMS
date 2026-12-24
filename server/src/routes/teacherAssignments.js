import { Router } from 'express';
import mongoose from 'mongoose';
import { Assignment, TeachingAssignment, TestAttempt, User } from '../models/index.js';
import { asyncHandler, HttpError } from '../middleware/asyncHandler.js';
import { cleanLinks, cleanDates } from '../services/assignments.js';
import { cleanQuestions, toEditable, totalMarks, finalizeIfExpired, isRight } from '../services/cbt.js';
import { dayKey, parseDay } from '../services/dates.js';

// Mounted at /api/teacher/assignments (teachers only). A teacher manages only their own assignments,
// and only for a class + subject the routine gives them. Two kinds: "link" (homework with links)
// and "test" (online multiple-choice test, auto-marked).
const router = Router();
const populate = (q) => q.populate('batch', 'name grade section').populate('subject', 'name tone');
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

function parseDateTime(value, label) {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(value || '');
  if (!match || !parseDay(match[1])) throw new HttpError(400, `Choose ${label}`);
  const date = parseDay(match[1]);
  date.setHours(Number(match[2]), Number(match[3]), 0, 0);
  return date;
}

function cleanCommon(body = {}) {
  const title = String(body.title || '').trim();
  if (!title) throw new HttpError(400, 'Give the assignment a title');
  if (title.length > 150) throw new HttpError(400, 'Keep the title under 150 characters');
  const instructions = String(body.instructions || '').trim();
  if (instructions.length > 5000) throw new HttpError(400, 'Instructions are too long (5000 characters max)');
  return { title, instructions: instructions || undefined };
}

function cleanLinkBody(body) {
  let maxMarks;
  if (body.maxMarks !== undefined && body.maxMarks !== null && body.maxMarks !== '') {
    maxMarks = Number(body.maxMarks);
    if (!Number.isFinite(maxMarks) || maxMarks <= 0 || maxMarks > 1000) throw new HttpError(400, 'Marks must be a number between 1 and 1000');
  }
  return { kind: 'link', ...cleanCommon(body), maxMarks, links: cleanLinks(body.links), ...cleanDates(body), test: undefined };
}

// body.test: { opensAt: "YYYY-MM-DDTHH:mm", durationMinutes, shuffle, questions: [{ text, options: [..], correct: [index], marks }] }
// body.dueAt is when the test closes.
function cleanTestBody(body) {
  const t = body.test || {};
  const opensAt = parseDateTime(t.opensAt, 'when the test opens');
  const dueAt = parseDateTime(body.dueAt, 'when the test closes');
  if (dueAt <= opensAt) throw new HttpError(400, 'The test must close after it opens');
  const durationMinutes = Number(t.durationMinutes);
  if (!Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 600) throw new HttpError(400, 'Time limit must be between 1 and 600 minutes');
  const questions = cleanQuestions(t.questions);
  const test = { opensAt, durationMinutes, shuffle: Boolean(t.shuffle), questions };
  return {
    kind: 'test', ...cleanCommon(body), links: [], assignedOn: dayKey(opensAt), dueAt,
    maxMarks: totalMarks(test), test,
  };
}

const cleanBody = (body = {}) => (body.kind === 'test' ? cleanTestBody(body) : cleanLinkBody(body));

async function checkTeaches(teacher, batch, subject) {
  if (!mongoose.isValidObjectId(batch) || !mongoose.isValidObjectId(subject)) throw new HttpError(400, 'Choose a class and subject');
  if (!(await TeachingAssignment.exists({ teacher, batch, subject }))) {
    throw new HttpError(403, "You don't teach that subject to that class (check the routine with the principal)");
  }
}

async function loadOwn(teacher, id) {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(400, 'Invalid assignment');
  const assignment = await Assignment.findOne({ _id: id, createdBy: teacher });
  if (!assignment) throw new HttpError(404, 'Assignment not found');
  return assignment;
}

// What the teacher's screens get: tests in the editable format plus attempt counts.
async function present(list) {
  const testIds = list.filter((a) => a.kind === 'test').map((a) => a._id);
  const counts = testIds.length
    ? await TestAttempt.aggregate([{ $match: { assignment: { $in: testIds } } }, { $group: { _id: '$assignment', count: { $sum: 1 } } }])
    : [];
  const countBy = new Map(counts.map((c) => [String(c._id), c.count]));
  return list.map((a) => (a.kind === 'test'
    ? { ...a, test: { ...toEditable(a.test), questionCount: a.test.questions.length }, attempts: countBy.get(String(a._id)) || 0 }
    : a));
}

// GET /api/teacher/assignments?batch=<id>
router.get('/', asyncHandler(async (req, res) => {
  const filter = { createdBy: req.user._id };
  if (req.query.batch) {
    if (!mongoose.isValidObjectId(req.query.batch)) throw new HttpError(400, 'Invalid class');
    filter.batch = req.query.batch;
  }
  const assignments = await populate(Assignment.find(filter)).sort({ dueAt: -1 }).limit(500).lean();
  res.json({ assignments: await present(assignments) });
}));

// POST /api/teacher/assignments  { kind: "link"|"test", batch, subject, title, … }
router.post('/', asyncHandler(async (req, res) => {
  const { batch, subject } = req.body || {};
  await checkTeaches(req.user._id, batch, subject);
  const created = await Assignment.create({ ...cleanBody(req.body), batch, subject, createdBy: req.user._id });
  const [assignment] = await present([await populate(Assignment.findById(created._id)).lean()]);
  res.status(201).json({ assignment });
}));

// PATCH /api/teacher/assignments/:id  (the whole form is sent)
// Once a student has started a test, only the title, instructions and closing time can change.
router.patch('/:id', asyncHandler(async (req, res) => {
  const assignment = await loadOwn(req.user._id, req.params.id);
  const batch = req.body?.batch ?? String(assignment.batch);
  const subject = req.body?.subject ?? String(assignment.subject);
  await checkTeaches(req.user._id, batch, subject);

  const started = assignment.kind === 'test' && await TestAttempt.exists({ assignment: assignment._id });
  if (started) {
    if (req.body.kind !== 'test' || String(batch) !== String(assignment.batch) || String(subject) !== String(assignment.subject)) {
      throw new HttpError(409, 'Students have already started this test, so its class, subject and type can\'t change.');
    }
    const t = req.body.test || {};
    const incoming = JSON.stringify({ ...toEditable({ durationMinutes: Number(t.durationMinutes), shuffle: Boolean(t.shuffle), questions: cleanQuestions(t.questions) }), opensAt: undefined });
    const current = JSON.stringify({ ...toEditable(assignment.test), opensAt: undefined });
    const opensAt = parseDateTime(req.body.test?.opensAt, 'when the test opens');
    if (incoming !== current || opensAt.getTime() !== assignment.test.opensAt.getTime()) {
      throw new HttpError(409, 'Students have already started this test. You can only change the title, instructions and closing time.');
    }
    const { title, instructions } = cleanCommon(req.body);
    const dueAt = parseDateTime(req.body.dueAt, 'when the test closes');
    if (dueAt <= assignment.test.opensAt) throw new HttpError(400, 'The test must close after it opens');
    assignment.set({ title, instructions, dueAt });
  } else {
    const values = cleanBody(req.body);
    assignment.set({ ...values, batch, subject });
    for (const key of ['maxMarks', 'instructions', 'test']) if (values[key] === undefined) assignment[key] = undefined;
  }
  await assignment.save();
  const [updated] = await present([await populate(Assignment.findById(assignment._id)).lean()]);
  res.json({ assignment: updated });
}));

// GET /api/teacher/assignments/:id/results → every student in the class with their attempt, plus per-question stats
router.get('/:id/results', asyncHandler(async (req, res) => {
  const assignment = await loadOwn(req.user._id, req.params.id);
  if (assignment.kind !== 'test') throw new HttpError(400, 'Only online tests have results');
  const [students, attempts] = await Promise.all([
    User.find({ role: 'student', active: true, batch: assignment.batch }).select('name rollNumber').lean(),
    TestAttempt.find({ assignment: assignment._id }),
  ]);
  for (const a of attempts) if (finalizeIfExpired(a, assignment.test)) await a.save(); // time ran out without "Submit"
  const byStudent = new Map(attempts.map((a) => [String(a.student), a]));
  const now = new Date();
  students.sort((a, b) => collator.compare(a.rollNumber || '', b.rollNumber || '') || a.name.localeCompare(b.name));

  const rows = students.map((s) => {
    const a = byStudent.get(String(s._id));
    let status = 'not_started';
    if (a?.submittedAt) status = a.autoSubmitted ? 'time_up' : 'submitted';
    else if (a) status = 'in_progress';
    else if (now >= assignment.dueAt) status = 'missed';
    return {
      student: s, status, score: a?.score ?? null, maxScore: totalMarks(assignment.test),
      startedAt: a?.startedAt || null, submittedAt: a?.submittedAt || null,
      minutes: a?.submittedAt ? Math.max(1, Math.round((a.submittedAt - a.startedAt) / 60000)) : null,
    };
  });
  const finished = attempts.filter((a) => a.submittedAt);
  const questions = assignment.test.questions.map((q, i) => {
    const right = finished.filter((a) => isRight(q, a.answers.find((x) => String(x.question) === String(q._id))?.selected)).length;
    return { number: i + 1, text: q.text, marks: q.marks, right, answered: finished.length, percent: finished.length ? Math.round((right / finished.length) * 100) : null };
  });
  const scores = finished.map((a) => a.score);
  res.json({
    assignment: { _id: assignment._id, title: assignment.title, dueAt: assignment.dueAt, opensAt: assignment.test.opensAt, durationMinutes: assignment.test.durationMinutes, maxScore: totalMarks(assignment.test) },
    summary: {
      students: students.length, submitted: finished.length,
      average: scores.length ? Math.round((scores.reduce((x, y) => x + y, 0) / scores.length) * 10) / 10 : null,
      highest: scores.length ? Math.max(...scores) : null,
    },
    rows,
    questions,
  });
}));

// DELETE /api/teacher/assignments/:id  (also deletes students' attempts at a test)
router.delete('/:id', asyncHandler(async (req, res) => {
  const assignment = await loadOwn(req.user._id, req.params.id);
  await TestAttempt.deleteMany({ assignment: assignment._id });
  await assignment.deleteOne();
  res.json({ ok: true });
}));

export default router;
