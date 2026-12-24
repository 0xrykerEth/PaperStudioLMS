// Dates are handled as "YYYY-MM-DD" strings in the institute's time zone (set TZ in server/.env).
const pad = (n) => String(n).padStart(2, '0');
export const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function parseDay(key) {
  if (!DAY_PATTERN.test(key || '')) return null;
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.getMonth() === m - 1 && date.getDate() === d ? date : null; // rejects 2026-02-31
}

export const isoWeekday = (date) => ((date.getDay() + 6) % 7) + 1; // Monday = 1 … Sunday = 7

export function addDays(key, n) {
  const date = parseDay(key);
  date.setDate(date.getDate() + n);
  return dayKey(date);
}

export function atTime(key, hhmm) {
  const date = parseDay(key);
  const [h, m] = hhmm.split(':').map(Number);
  date.setHours(h, m, 0, 0);
  return date;
}
