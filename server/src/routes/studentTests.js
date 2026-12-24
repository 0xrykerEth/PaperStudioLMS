import { Router } from 'express';
import mongoose from 'mongoose';
import { Assignment, TestAttempt, User } from '../models/index.js';
import { asyncHandler, HttpError } from '../middleware/asyncHandler.js';
import { dayKey } from '../services/dates.js';
import {
  GRACE_MS, testState, finalizeIfExpired, scoreAnswers, cleanAnswers, questionsForStudent, reviewForStudent, shuffled, totalMarks,
} from '../services/cbt.js';

// Mounted at /api/students/:studentId/tests (after requireStudentAccess).
// Parents, teachers and the principal can look; only the student can start, answer and submit.
const router = Router({ mergeParams: true });

async function load(req) {
  const { studentId, assignmentId } = req.params;
  if (!mongoose.isValidObjectId(assignmentId)) throw new HttpError(400, 'Invalid test');
  const student = await User.findOne({ _id: studentId, role: 'student' }).select('batch').lean();
  const assignment = await Assignment.findOne({ _id: assignmentId, kind: 'test', batch: student?.batch, assignedOn: { $lte: dayKey() } })
    .populate('subject', 'name tone').populate('createdBy', 'name');
  if (!assignment) throw new HttpError(404, 'Test not found');
  const attempt = await TestAttempt.findOne({ assignment: assignment._id, student: studentId });
  if (attempt && finalizeIfExpired(attempt, assignment.test)) await attempt.save();
  return { assignment, attempt };
}

function onlyTheStudent(req) {
  if (String(req.user._id) !== String(req.params.studentId)) throw new HttpError(403, 'Only the student can take this test');
}

function view(assignment, attempt, { includeQuestions }) {
  const now = new Date();
  const state = testState(assignment, attempt, now);
  const out = {
    serverNow: now.toISOString(),
    state,
    test: {
      _id: assignment._id, title: assignment.title, instructions: assignment.instructions, subject: assignment.subject,
      teacher: assignment.createdBy?.name, opensAt: assignment.test.opensAt, closesAt: assignment.dueAt,
      durationMinutes: assignment.test.durationMinutes, questionCount: assignment.test.questions.length, maxScore: totalMarks(assignment.test),
    },
    attempt: attempt ? { startedAt: attempt.startedAt, deadline: attempt.deadline, submittedAt: attempt.submittedAt, autoSubmitted: attempt.autoSubmitted } : null,
  };
  if (state === 'in_progress' && includeQuestions) {
    out.questions = questionsForStudent(assignment.test, attempt.questionOrder);
    out.answers = attempt.answers.map((a) => ({ question: a.question, selected: a.selected }));
  }
  if (state === 'closed') { // results only once the test has closed for everyone
    out.result = { score: attempt.score, maxScore: attempt.maxScore, questions: reviewForStudent(assignment.test, attempt) };
  }
  if (state === 'missed') out.result = { score: null, maxScore: totalMarks(assignment.test), questions: reviewForStudent(assignment.test, null) };
  return out;
}

// GET /api/students/:studentId/tests/:assignmentId → state, and questions (no answers) while the student is taking it
router.get('/:assignmentId', asyncHandler(async (req, res) => {
  const { assignment, attempt } = await load(req);
  const isStudent = String(req.user._id) === String(req.params.studentId);
  res.json(view(assignment, attempt, { includeQuestions: isStudent }));
}));

// POST /api/students/:studentId/tests/:assignmentId/start
router.post('/:assignmentId/start', asyncHandler(async (req, res) => {
  onlyTheStudent(req);
  const { assignment, attempt: existing } = await load(req);
  const now = new Date();
  if (existing) return res.json(view(assignment, existing, { includeQuestions: true })); // resume
  if (now < assignment.test.opensAt) throw new HttpError(409, 'This test has not opened yet');
  if (now >= assignment.dueAt) throw new HttpError(409, 'This test has closed');
  const deadline = new Date(Math.min(now.getTime() + assignment.test.durationMinutes * 60000, assignment.dueAt.getTime()));
  const ids = assignment.test.questions.map((q) => q._id);
  let attempt;
  try {
    attempt = await TestAttempt.create({
      assignment: assignment._id, student: req.params.studentId, startedAt: now, deadline,
      questionOrder: assignment.test.shuffle ? shuffled(ids) : ids, answers: [],
    });
  } catch (err) {
    if (err.code !== 11000) throw err; // started twice at once (double click): use the first
    attempt = await TestAttempt.findOne({ assignment: assignment._id, student: req.params.studentId });
  }
  res.status(201).json(view(assignment, attempt, { includeQuestions: true }));
}));

function stillOpen(attempt) {
  if (!attempt) throw new HttpError(409, "You haven't started this test");
  if (attempt.submittedAt) throw new HttpError(409, 'You have already submitted this test');
  if (Date.now() > attempt.deadline.getTime() + GRACE_MS) throw new HttpError(409, "Time's up. Your saved answers were submitted.");
}

// PUT /api/students/:studentId/tests/:assignmentId/answers  { answers: [{ question, selected: [optionId] }] } — autosave
router.put('/:assignmentId/answers', asyncHandler(async (req, res) => {
  onlyTheStudent(req);
  const { assignment, attempt } = await load(req);
  stillOpen(attempt);
  attempt.answers = cleanAnswers(assignment.test, req.body?.answers);
  await attempt.save();
  res.json({ ok: true, savedAt: new Date().toISOString() });
}));

// POST /api/students/:studentId/tests/:assignmentId/submit  { answers? }
router.post('/:assignmentId/submit', asyncHandler(async (req, res) => {
  onlyTheStudent(req);
  const { assignment, attempt } = await load(req);
  stillOpen(attempt);
  if (req.body?.answers) attempt.answers = cleanAnswers(assignment.test, req.body.answers);
  const { score, maxScore } = scoreAnswers(assignment.test, attempt.answers);
  Object.assign(attempt, { submittedAt: new Date(), autoSubmitted: Boolean(req.body?.auto), score, maxScore });
  await attempt.save();
  res.json(view(assignment, attempt, { includeQuestions: false }));
}));

export default router;
