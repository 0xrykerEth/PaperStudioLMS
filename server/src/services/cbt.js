// Online tests (CBT): validation, scoring and what students may see. Pure functions, no database.
import mongoose from 'mongoose';
import { HttpError } from '../middleware/asyncHandler.js';

export const GRACE_MS = 30 * 1000; // network slack after a student's deadline
const MAX_QUESTIONS = 200;
const ids = (list) => (list || []).map(String);

// Teacher's form format: { text, options: [string], correct: [index], marks } → stored format with option ids.
export function cleanQuestions(questions) {
  if (!Array.isArray(questions) || questions.length === 0) throw new HttpError(400, 'Add at least one question');
  if (questions.length > MAX_QUESTIONS) throw new HttpError(400, `At most ${MAX_QUESTIONS} questions`);
  return questions.map((q, i) => {
    const n = i + 1;
    const text = String(q?.text || '').trim();
    if (!text) throw new HttpError(400, `Question ${n} has no text`);
    if (text.length > 5000) throw new HttpError(400, `Question ${n} is too long`);
    const options = (q.options || []).map((o) => String(typeof o === 'string' ? o : o?.text || '').trim());
    if (options.length < 2 || options.length > 8) throw new HttpError(400, `Question ${n} needs 2 to 8 options`);
    if (options.some((o) => !o)) throw new HttpError(400, `Question ${n} has an empty option`);
    const correct = [...new Set((q.correct || []).map(Number))];
    if (!correct.length) throw new HttpError(400, `Question ${n}: tick at least one correct option`);
    if (correct.some((c) => !Number.isInteger(c) || c < 0 || c >= options.length)) throw new HttpError(400, `Question ${n}: invalid correct option`);
    const marks = q.marks === undefined || q.marks === '' ? 1 : Number(q.marks);
    if (!Number.isFinite(marks) || marks <= 0 || marks > 100) throw new HttpError(400, `Question ${n}: marks must be between 1 and 100`);
    const optionDocs = options.map((t) => ({ _id: new mongoose.Types.ObjectId(), text: t }));
    return { _id: new mongoose.Types.ObjectId(), text, options: optionDocs, correct: correct.map((c) => optionDocs[c]._id), marks };
  });
}

// Stored format → teacher's form format (correct answers as option indexes)
export function toEditable(test) {
  if (!test) return null;
  return {
    opensAt: test.opensAt,
    durationMinutes: test.durationMinutes,
    shuffle: Boolean(test.shuffle),
    questions: (test.questions || []).map((q) => ({
      text: q.text,
      options: q.options.map((o) => o.text),
      correct: q.options.map((o, i) => (ids(q.correct).includes(String(o._id)) ? i : -1)).filter((i) => i >= 0),
      marks: q.marks,
    })),
  };
}

export const totalMarks = (test) => (test?.questions || []).reduce((sum, q) => sum + (q.marks || 0), 0);

// A question scores full marks only if the selected options are exactly the correct ones.
export function isRight(question, selected = []) {
  const want = new Set(ids(question.correct));
  const got = new Set(ids(selected));
  return want.size === got.size && [...want].every((x) => got.has(x));
}

export function scoreAnswers(test, answers = []) {
  const byQuestion = new Map(answers.map((a) => [String(a.question), a.selected || []]));
  let score = 0;
  for (const q of test.questions) if (isRight(q, byQuestion.get(String(q._id)))) score += q.marks;
  return { score, maxScore: totalMarks(test) };
}

// Keep only answers to real questions, with real options (and one option for single-answer questions)
export function cleanAnswers(test, answers) {
  if (!Array.isArray(answers)) throw new HttpError(400, 'Answers must be a list');
  const questions = new Map(test.questions.map((q) => [String(q._id), q]));
  const out = [];
  for (const a of answers) {
    const q = questions.get(String(a?.question));
    if (!q) continue;
    const valid = new Set(q.options.map((o) => String(o._id)));
    let selected = [...new Set(ids(a.selected))].filter((s) => valid.has(s));
    if (q.correct.length === 1) selected = selected.slice(0, 1);
    out.push({ question: q._id, selected: selected.map((s) => new mongoose.Types.ObjectId(s)) });
  }
  return out;
}

// What a student sees while taking the test: no correct answers, only whether to pick one or several.
export function questionsForStudent(test, order) {
  const byId = new Map(test.questions.map((q) => [String(q._id), q]));
  const ordered = (order?.length ? order.map((id) => byId.get(String(id))).filter(Boolean) : test.questions);
  return ordered.map((q) => ({
    _id: q._id,
    text: q.text,
    marks: q.marks,
    multiple: q.correct.length > 1,
    options: q.options.map((o) => ({ _id: o._id, text: o.text })),
  }));
}

// After the test closes: everything, with the student's choices and whether each was right.
export function reviewForStudent(test, attempt) {
  const answers = new Map((attempt?.answers || []).map((a) => [String(a.question), ids(a.selected)]));
  return test.questions.map((q) => {
    const selected = answers.get(String(q._id)) || [];
    return {
      _id: q._id,
      text: q.text,
      marks: q.marks,
      multiple: q.correct.length > 1,
      options: q.options.map((o) => ({ _id: o._id, text: o.text, correct: ids(q.correct).includes(String(o._id)), selected: selected.includes(String(o._id)) })),
      answered: selected.length > 0,
      right: isRight(q, selected),
    };
  });
}

export function shuffled(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Where is this student with this test right now?
//   upcoming → open → in_progress → submitted (results hidden) → closed (results visible)
//   missed = closed without starting
export function testState(assignment, attempt, now = new Date()) {
  const opens = new Date(assignment.test.opensAt);
  const closes = new Date(assignment.dueAt);
  if (attempt?.submittedAt) return now >= closes ? 'closed' : 'submitted';
  if (attempt && now <= new Date(attempt.deadline.getTime() + GRACE_MS)) return 'in_progress';
  if (attempt) return now >= closes ? 'closed' : 'submitted'; // time ran out: treated as submitted
  if (now < opens) return 'upcoming';
  if (now < closes) return 'open';
  return 'missed';
}

// An attempt whose time ran out without "Submit" is finalised with whatever was saved.
export function finalizeIfExpired(attempt, test, now = new Date()) {
  if (!attempt || attempt.submittedAt) return false;
  if (now <= new Date(attempt.deadline.getTime() + GRACE_MS)) return false;
  const { score, maxScore } = scoreAnswers(test, attempt.answers);
  Object.assign(attempt, { submittedAt: attempt.deadline, autoSubmitted: true, score, maxScore });
  return true;
}
