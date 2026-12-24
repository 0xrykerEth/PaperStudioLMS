// Calculations for the student/parent portal. Pure functions (no database), so they're easy to test.
import { DAY_NAMES } from './routine.js';
import { addDays, dayKey, isoWeekday, parseDay } from './dates.js';

const ATTENDED = new Set(['present', 'late']);

// marks: [{ status }] → counts and percentage. Late counts as attended; every marked period counts in the total.
export function summarize(marks) {
  const s = { present: 0, absent: 0, late: 0, leave: 0, total: marks.length };
  for (const m of marks) s[m.status] = (s[m.status] || 0) + 1;
  s.attended = s.present + s.late;
  s.missed = s.absent + s.leave;
  s.percent = s.total ? Math.round((s.attended / s.total) * 1000) / 10 : null;
  return s;
}

export function bySubject(marks) {
  const groups = new Map();
  for (const m of marks) {
    if (!m.subject) continue;
    const key = String(m.subject._id);
    if (!groups.has(key)) groups.set(key, { subject: m.subject, marks: [] });
    groups.get(key).marks.push(m);
  }
  return [...groups.values()]
    .map(({ subject, marks: list }) => ({ subject, ...summarize(list) }))
    .sort((a, b) => a.subject.name.localeCompare(b.subject.name));
}

// { "2026-12-03": "present" | "absent" | "partial" } — partial when the student missed some periods that day
export function dayStatuses(marks) {
  const days = new Map();
  for (const m of marks) {
    const d = days.get(m.day) || { attended: 0, total: 0 };
    d.total += 1;
    if (ATTENDED.has(m.status)) d.attended += 1;
    days.set(m.day, d);
  }
  return Object.fromEntries([...days].map(([day, d]) => [day, d.attended === d.total ? 'present' : d.attended === 0 ? 'absent' : 'partial']));
}

const lesson = (slot, settings) => ({
  period: slot.period,
  timing: settings.periods[slot.period - 1] || null,
  subject: slot.subject,
  teacher: slot.teacher?.name || null,
  room: slot.room || null,
});

export function scheduleFor(slots, settings, weekday) {
  if (!settings.days.includes(weekday)) return [];
  return slots.filter((s) => s.day === weekday).sort((a, b) => a.period - b.period).map((s) => lesson(s, settings));
}

// The next lesson that hasn't ended yet: later today, else the first lesson of the next school day.
export function nextLesson(slots, settings, now = new Date()) {
  const today = dayKey(now);
  const time = now.toTimeString().slice(0, 5);
  const later = scheduleFor(slots, settings, isoWeekday(now)).find((l) => l.timing && l.timing.end > time);
  if (later) return { ...later, day: today, whenLabel: later.timing.start <= time ? 'NOW' : 'TODAY' };
  for (let i = 1; i <= 7; i += 1) {
    const day = addDays(today, i);
    const weekday = isoWeekday(parseDay(day));
    const first = scheduleFor(slots, settings, weekday)[0];
    if (first) return { ...first, day, whenLabel: i === 1 ? 'TOMORROW' : DAY_NAMES[weekday].toUpperCase() };
  }
  return null;
}
