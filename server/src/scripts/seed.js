// Fills the database with one demo school so every dashboard has something to show.
// Usage: npm run seed            (refuses to run when NODE_ENV=production)
//        npm run seed -- --force (wipe and reseed even in production — careful!)
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { connectDB } from '../config/db.js';
import {
  User, Batch, Subject, TeachingAssignment, ClassSession, Chapter, RoutineSlot, Setting,
  Attendance, TeacherAttendance, Test, Result, Assignment, TestAttempt, Submission, Doubt,
} from '../models/index.js';
import { cleanQuestions, scoreAnswers, totalMarks } from '../services/cbt.js';
import { DEFAULT_ROUTINE_SETTINGS } from '../services/routine.js';

const PASSWORD = 'password123';
const DOMAIN = 'demo.school';

if (env.isProd && !process.argv.includes('--force')) {
  console.error('Refusing to wipe a production database. Pass --force if you really mean it.');
  process.exit(1);
}

// Small deterministic random generator so every reseed gives the same data
let seed = 42;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const at = (date, hhmm) => { const d = new Date(date); const [h, m] = hhmm.split(':').map(Number); d.setHours(h, m, 0, 0); return d; };
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const isoWeekday = (d) => ((d.getDay() + 6) % 7) + 1; // Monday = 1 … Sunday = 7
const pad = (n) => String(n).padStart(2, '0');

await connectDB();
console.log('Clearing existing data…');
const allModels = [User, Batch, Subject, TeachingAssignment, ClassSession, Chapter, RoutineSlot, Setting,
  Attendance, TeacherAttendance, Test, Result, Assignment, TestAttempt, Submission, Doubt];
await Promise.all(allModels.map((M) => M.deleteMany({})));
await Promise.all(allModels.map((M) => M.syncIndexes()));

const passwordHash = await User.hashPassword(PASSWORD);
const person = (name, email, role, extra = {}) => ({ name, email: `${email}@${DOMAIN}`, role, passwordHash, ...extra });

// Subjects
const subjectList = await Subject.insertMany([
  { name: 'English', code: 'ENG', tone: 'blue' },
  { name: 'Mathematics', code: 'MAT', tone: 'pink' },
  { name: 'Science', code: 'SCI', tone: 'purple' },
  { name: 'Social Studies', code: 'SST', tone: 'orange' },
  { name: 'Hindi', code: 'HIN', tone: 'green' },
  { name: 'Computer', code: 'CMP', tone: 'blue' },
]);
const S = Object.fromEntries(subjectList.map((s) => [s.name, s]));

// Classes and sections (create one at a time so the display name is set)
const classes = [];
for (const [grade, section] of [['Class 9', 'A'], ['Class 9', 'B'], ['Class 10', 'A']]) {
  classes.push(await Batch.create({ grade, section, startDate: new Date('2026-04-01') }));
}
const class10A = classes[2];

// Staff
const principal = await User.create(person('Dr. Kavita Rao', 'principal', 'principal'));
const teachers = await User.insertMany([
  person('Mr. Rohan Mehta', 'mehta', 'teacher', { subjects: [S.Science._id] }),
  person('Ms. Priya Iyer', 'iyer', 'teacher', { subjects: [S.Mathematics._id] }),
  person('Mr. Imran Khan', 'khan', 'teacher', { subjects: [S.Mathematics._id, S.Computer._id] }),
  person('Ms. Anita DSouza', 'dsouza', 'teacher', { subjects: [S.English._id] }),
  person('Mr. Vikram Verma', 'verma', 'teacher', { subjects: [S.Hindi._id, S['Social Studies']._id] }),
  person('Ms. Neha Banerjee', 'banerjee', 'teacher', { subjects: [S.Science._id, S['Social Studies']._id, S.English._id] }),
]);
const mehta = teachers[0];

// Weekly routine: fill every period of every class, never double-booking a teacher
await Setting.create({ key: 'routine', value: DEFAULT_ROUTINE_SETTINGS });
const { days, periods } = DEFAULT_ROUTINE_SETTINGS;
const weeklyPlan = ['Mathematics', 'English', 'Science', 'Social Studies', 'Hindi', 'Mathematics', 'Science', 'Computer'];
const busy = new Set();
const load = new Map();
const slots = [];
for (const [c, cls] of classes.entries()) {
  for (const day of days) {
    for (let period = 1; period <= periods.length; period += 1) {
      const subject = S[weeklyPlan[(period - 1 + day + c * 3) % weeklyPlan.length]];
      // the least-busy teacher who teaches this subject and is free this period
      const teacher = teachers
        .filter((t) => t.subjects.some((s) => String(s) === String(subject._id)) && !busy.has(`${t._id}-${day}-${period}`))
        .sort((a, b) => (load.get(String(a._id)) || 0) - (load.get(String(b._id)) || 0))[0];
      if (!teacher) continue; // leave a free period rather than double-book
      busy.add(`${teacher._id}-${day}-${period}`);
      load.set(String(teacher._id), (load.get(String(teacher._id)) || 0) + 1);
      slots.push({ batch: cls._id, day, period, subject: subject._id, teacher: teacher._id, room: `Room ${101 + c}` });
    }
  }
}
await RoutineSlot.insertMany(slots);
const pairs = new Map(slots.map((s) => [`${s.teacher}-${s.batch}-${s.subject}`, { teacher: s.teacher, batch: s.batch, subject: s.subject }]));
await TeachingAssignment.insertMany([...pairs.values()]);

// Students: Aarav first (matches the original dashboard design), spread across sections
const studentNames = ['Aarav Sharma', 'Diya Patel', 'Vivaan Gupta', 'Ananya Reddy', 'Arjun Nair', 'Ishita Verma',
  'Kabir Singh', 'Meera Joshi', 'Reyansh Das', 'Saanvi Kulkarni', 'Aditya Menon', 'Kiara Bose',
  'Rohan Pillai', 'Tara Malhotra', 'Dev Chatterjee', 'Myra Kapoor', 'Yash Agarwal', 'Zoya Qureshi'];
const studentClass = (i) => (i < 8 ? class10A : classes[i % 2]);
const students = await User.insertMany(studentNames.map((name, i) => person(
  name, name.split(' ')[0].toLowerCase(), 'student', { batch: studentClass(i)._id, rollNumber: pad(i + 1) },
)));
const aarav = students[0];
const parent = await User.create(person('Sunil Sharma', 'parent.aarav', 'parent', { children: [aarav._id] }));

// Marked lessons for the last two weeks (yesterday and before), as if teachers had taken attendance every period.
// Today is left unmarked so you can try the "Mark attendance" board.
const today = at(new Date(), '00:00');
const sessions = [];
for (let offset = -14; offset <= -1; offset += 1) {
  const date = addDays(today, offset);
  const weekday = isoWeekday(date);
  for (const slot of slots.filter((s) => s.day === weekday)) {
    const p = periods[slot.period - 1];
    sessions.push({ batch: slot.batch, day: dayKey(date), period: slot.period, subject: slot.subject, teacher: slot.teacher,
      room: slot.room, startsAt: at(date, p.start), endsAt: at(date, p.end), status: 'completed' });
  }
}
const savedSessions = await ClassSession.insertMany(sessions);
const studentsByClass = new Map(classes.map((c) => [String(c._id), students.filter((s) => String(s.batch) === String(c._id))]));
const attendance = [];
for (const s of savedSessions.filter((x) => x.status === 'completed')) {
  for (const student of studentsByClass.get(String(s.batch))) {
    const r = rand();
    attendance.push({ session: s._id, student: student._id, batch: s.batch, date: s.startsAt,
      status: r < 0.9 ? 'present' : r < 0.95 ? 'absent' : r < 0.98 ? 'late' : 'leave', markedBy: s.teacher,
      markedAt: new Date(s.startsAt.getTime() + 5 * 60000) });
  }
}
await Attendance.insertMany(attendance);

// Teacher attendance for past working days (marked by the principal)
const teacherAttendance = [];
for (let offset = -21; offset <= -1; offset += 1) {
  const date = addDays(today, offset);
  if (!days.includes(isoWeekday(date))) continue;
  for (const t of teachers) {
    const r = rand();
    const status = r < 0.88 ? 'present' : r < 0.93 ? 'half_day' : r < 0.97 ? 'leave' : 'absent';
    const working = status === 'present' || status === 'half_day';
    teacherAttendance.push({ teacher: t._id, day: dayKey(date), status, markedBy: principal._id,
      checkIn: working ? `07:${pad(40 + Math.floor(rand() * 19))}` : undefined,
      checkOut: working ? (status === 'half_day' ? '11:00' : `14:${pad(Math.floor(rand() * 30))}`) : undefined });
  }
}
await TeacherAttendance.insertMany(teacherAttendance);

// Tests for Class 10 – A: three published unit tests with results, plus upcoming ones
const coreSubjects = [S.Mathematics._id, S.Science._id, S.English._id];
const class10Students = studentsByClass.get(String(class10A._id));
const pastTests = await Test.insertMany([-20, -12, -4].map((offset, i) => ({
  title: `Unit test ${i + 1}`, kind: 'unit', batch: class10A._id, subjects: coreSubjects,
  scheduledAt: at(addDays(today, offset), '09:00'), durationMinutes: 120, maxMarks: 300, status: 'published', createdBy: mehta._id,
})));
for (const [i, test] of pastTests.entries()) {
  const rows = class10Students.map((student, j) => {
    const base = j === 0 ? 200 + i * 18 : 140 + Math.floor(rand() * 140);
    const parts = [0.34, 0.33, 0.33].map((share) => Math.round(base * share));
    return { test: test._id, student: student._id, marks: parts.reduce((a, b) => a + b, 0),
      subjectMarks: coreSubjects.map((subject, k) => ({ subject, marks: parts[k] })), enteredBy: mehta._id };
  });
  rows.sort((a, b) => b.marks - a.marks);
  rows.forEach((row, index) => {
    row.rank = index + 1;
    row.percentile = Math.round(((rows.length - index - 1) / (rows.length - 1)) * 1000) / 10;
  });
  await Result.insertMany(rows);
}
await Test.insertMany([
  { title: 'Science chapter test', kind: 'chapter', batch: class10A._id, subjects: [S.Science._id],
    scheduledAt: at(addDays(today, 2), '10:00'), durationMinutes: 60, maxMarks: 50, createdBy: mehta._id },
  { title: 'Half-yearly exam', kind: 'unit', batch: class10A._id, subjects: coreSubjects,
    scheduledAt: at(addDays(today, 5), '09:00'), durationMinutes: 180, maxMarks: 300, createdBy: mehta._id },
]);

// Assignments, syllabus, materials, doubts for Class 10 – A
const daysFromToday = (n) => dayKey(addDays(today, n));
// whoever the routine gives this subject in Class 10 – A
const teacherOf = (subject) => [...pairs.values()].find((p) => String(p.batch) === String(class10A._id) && String(p.subject) === String(subject._id))?.teacher;
const [algebra] = await Assignment.insertMany([
  { title: 'Quadratic equations worksheet', instructions: 'Solve all 20 questions. Show your working for questions 15–20.',
    batch: class10A._id, subject: S.Mathematics._id, assignedOn: daysFromToday(-1), dueAt: at(addDays(today, 3), '18:00'), maxMarks: 40,
    links: [{ label: 'Worksheet (PDF)', url: 'https://example.com/quadratics.pdf' }], createdBy: teacherOf(S.Mathematics) },
  { title: 'Essay: My favourite book', instructions: '300–400 words. Submit through the form.',
    batch: class10A._id, subject: S.English._id, assignedOn: daysFromToday(-9), dueAt: at(addDays(today, -2), '18:00'), maxMarks: 20,
    links: [{ label: 'Submission form', url: 'https://forms.example.com/essay' }], createdBy: teacherOf(S.English) },
  { title: 'Chemical reactions – revision questions', batch: class10A._id, subject: S.Science._id,
    assignedOn: daysFromToday(0), dueAt: at(addDays(today, 5), '20:00'),
    links: [{ label: 'Questions', url: 'https://example.com/reactions-questions' }, { label: 'Video explanation', url: 'https://www.youtube.com/' }],
    createdBy: teacherOf(S.Science) },
  { title: 'Science project plan (scheduled)', batch: class10A._id, subject: S.Science._id,
    assignedOn: daysFromToday(2), dueAt: at(addDays(today, 10), '18:00'), createdBy: teacherOf(S.Science) },
]);
// Online tests (CBT) for Class 10 – A: one closed with results, one open right now
const scienceQuiz = cleanQuestions([
  { text: 'Which of these is a chemical change?', options: ['Melting ice', 'Rusting of iron', 'Boiling water', 'Dissolving sugar'], correct: [1], marks: 2 },
  { text: 'Select all the products when zinc reacts with dilute hydrochloric acid.', options: ['Zinc chloride', 'Hydrogen gas', 'Oxygen gas', 'Water'], correct: [0, 1], marks: 3 },
  { text: 'The reaction 2Mg + O₂ → 2MgO is a…', options: ['Decomposition reaction', 'Combination reaction', 'Displacement reaction', 'Double displacement'], correct: [1], marks: 2 },
  { text: 'Which are signs that a chemical reaction has happened? (select all)', options: ['Change in colour', 'Gas is given off', 'Change in shape only', 'Change in temperature'], correct: [0, 1, 3], marks: 3 },
  { text: 'Respiration is an example of a(n)…', options: ['Endothermic reaction', 'Exothermic reaction', 'Physical change', 'Neutralisation'], correct: [1], marks: 2 },
]);
const mathsQuiz = cleanQuestions([
  { text: 'The roots of x² − 5x + 6 = 0 are…', options: ['2 and 3', '−2 and −3', '1 and 6', '−1 and −6'], correct: [0], marks: 2 },
  { text: 'For which values of k does x² + kx + 9 = 0 have equal roots? (select all)', options: ['6', '−6', '3', '9'], correct: [0, 1], marks: 3 },
  { text: 'The discriminant of 2x² − 4x + 3 = 0 is…', options: ['−8', '8', '4', '−4'], correct: [0], marks: 2 },
  { text: 'A quadratic equation has at most how many real roots?', options: ['1', '2', '3', 'Infinitely many'], correct: [1], marks: 1 },
]);
const hoursFromNow = (h) => new Date(Date.now() + h * 3600000);
const [closedQuiz] = await Assignment.insertMany([
  { kind: 'test', title: 'Chemical reactions – quick quiz', instructions: 'Covers chapter 1. 15 minutes.', batch: class10A._id, subject: S.Science._id,
    assignedOn: daysFromToday(-3), dueAt: at(addDays(today, -1), '20:00'), maxMarks: totalMarks({ questions: scienceQuiz }), links: [],
    test: { opensAt: at(addDays(today, -3), '16:00'), durationMinutes: 15, shuffle: true, questions: scienceQuiz }, createdBy: teacherOf(S.Science) },
  { kind: 'test', title: 'Quadratic equations – practice test', instructions: 'Calculator not allowed.', batch: class10A._id, subject: S.Mathematics._id,
    assignedOn: dayKey(hoursFromNow(-1)), dueAt: hoursFromNow(48), maxMarks: totalMarks({ questions: mathsQuiz }), links: [],
    test: { opensAt: hoursFromNow(-1), durationMinutes: 20, shuffle: false, questions: mathsQuiz }, createdBy: teacherOf(S.Mathematics) },
]);
// Most of the class took the closed quiz; answers are mostly right, with some mistakes
const quizAttempts = class10Students.slice(0, -1).map((student, i) => {
  const answers = scienceQuiz.map((q, k) => ({
    question: q._id,
    selected: (i + k) % 4 === 0 ? [q.options[(q.correct.length > 1 ? 2 : 3)]._id] : q.correct,
  }));
  const started = at(addDays(today, -2), `1${i % 9}:0${i % 6}`);
  return { assignment: closedQuiz._id, student: student._id, startedAt: started, deadline: new Date(started.getTime() + 15 * 60000),
    questionOrder: scienceQuiz.map((q) => q._id), answers, submittedAt: new Date(started.getTime() + (8 + (i % 6)) * 60000),
    ...scoreAnswers({ questions: scienceQuiz }, answers) };
});
await TestAttempt.insertMany(quizAttempts);
await Submission.insertMany(class10Students.slice(0, 4).map((s) => ({
  assignment: algebra._id, student: s._id, files: [{ name: 'answers.pdf', url: 'https://example.com/answers.pdf' }],
})));
// Syllabus for Class 10 – A: chapters per subject, earlier ones completed, with topics and study links
const syllabusPlan = {
  Science: ['Chemical reactions and equations', 'Acids, bases and salts', 'Metals and non-metals', 'Carbon and its compounds',
    'Life processes', 'Control and coordination', 'Light: reflection and refraction', 'Electricity'],
  Mathematics: ['Real numbers', 'Polynomials', 'Pair of linear equations', 'Quadratic equations', 'Arithmetic progressions',
    'Triangles', 'Coordinate geometry', 'Introduction to trigonometry'],
  English: ['A letter to God', 'Nelson Mandela: long walk to freedom', 'Two stories about flying', 'From the diary of Anne Frank',
    'Glimpses of India', 'Mijbil the otter'],
};
const chapters = [];
for (const [subjectName, titles] of Object.entries(syllabusPlan)) {
  const subject = S[subjectName];
  const teacher = teacherOf(subject);
  titles.forEach((title, i) => {
    const status = i < Math.floor(titles.length * 0.5) ? 'completed' : i === Math.floor(titles.length * 0.5) ? 'in_progress' : 'not_started';
    chapters.push({
      batch: class10A._id, subject: subject._id, title, order: i + 1, status,
      completedOn: status === 'completed' ? daysFromToday(-60 + i * 7) : undefined,
      topics: i < 3 ? [`Key definitions in "${title}"`, 'Important questions from previous exams'] : [],
      resources: i < 3 ? [{ kind: 'link', title: 'Chapter notes (PDF)', url: `https://example.com/${subject.code.toLowerCase()}-ch${i + 1}.pdf` }] : [],
      createdBy: teacher, updatedBy: teacher,
    });
  });
}
await Chapter.insertMany(chapters);
await Doubt.insertMany([
  { student: aarav._id, subject: S.Science._id, question: 'Why does iron rust faster near the sea?' },
  { student: students[1]._id, subject: S.Mathematics._id, question: 'When is the discriminant negative?' },
]);

console.log(`\nSeeded: ${classes.length} class-sections, ${teachers.length} teachers, ${students.length} students,`);
console.log(`        ${slots.length} routine periods, ${savedSessions.length} marked lessons, ${attendance.length} attendance marks.`);
console.log(`\nDemo logins (password for all: ${PASSWORD})`);
console.table([
  { role: 'principal', email: principal.email },
  { role: 'teacher', email: mehta.email },
  { role: 'student', email: aarav.email },
  { role: 'parent', email: parent.email },
]);
const nameOf = (tid) => teachers.find((t) => String(t._id) === String(tid))?.email;
console.log(`\nClass 10 – A (Aarav's class) is taught Science by ${nameOf(teacherOf(S.Science))}, Maths by ${nameOf(teacherOf(S.Mathematics))}, English by ${nameOf(teacherOf(S.English))}.`);
await mongoose.disconnect();
