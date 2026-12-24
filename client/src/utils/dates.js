export const DAY_NAMES = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const DAY_SHORT = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromDayKey = (key) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d); };
export const isoWeekday = (d = new Date()) => ((d.getDay() + 6) % 7) + 1; // Monday = 1
export const shiftDay = (key, n) => { const d = fromDayKey(key); d.setDate(d.getDate() + n); return dayKey(d); };
export const nowTime = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const longDate = (key) => fromDayKey(key).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export const todayLabel = () => new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

// "Due today, 6:00 PM" / "Due in 3 days" / "Overdue by 2 days"
export function dueLabel(dueIso, now = new Date()) {
  const due = new Date(dueIso);
  const time = due.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const days = Math.round((fromDayKey(dayKey(due)) - fromDayKey(dayKey(now))) / 86400000);
  if (due < now) {
    if (days === 0) return { text: `Was due today, ${time}`, tone: 'bad', overdue: true };
    return { text: `Overdue by ${-days} day${days === -1 ? '' : 's'}`, tone: 'bad', overdue: true };
  }
  if (days === 0) return { text: `Due today, ${time}`, tone: 'warn' };
  if (days === 1) return { text: `Due tomorrow, ${time}`, tone: 'warn' };
  return { text: `Due in ${days} days`, tone: days <= 3 ? 'warn' : 'info' };
}
export const shortDate = (value) => (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? fromDayKey(value) : new Date(value))
  .toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
export const shortDateTime = (value) => new Date(value).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
