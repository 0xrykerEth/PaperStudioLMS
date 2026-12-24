import { HttpError } from '../middleware/asyncHandler.js';
import { parseDay, DAY_PATTERN } from './dates.js';
import { normalizeUrl } from './links.js';

const MAX_LINKS = 5;

// Accepts "drive.google.com/…" too, by adding https://
export function cleanLinks(links = []) {
  if (!Array.isArray(links)) throw new HttpError(400, 'Links must be a list');
  const clean = links
    .map((l) => ({ label: String(l?.label || '').trim(), url: String(l?.url || '').trim() }))
    .filter((l) => l.url);
  if (clean.length > MAX_LINKS) throw new HttpError(400, `Add at most ${MAX_LINKS} links`);
  return clean.map((l) => ({ label: l.label.slice(0, 80) || undefined, url: normalizeUrl(l.url).href }));
}

// assignedOn "YYYY-MM-DD"; dueAt "YYYY-MM-DDTHH:mm" in the institute's time zone
export function cleanDates({ assignedOn, dueAt }) {
  if (!DAY_PATTERN.test(assignedOn || '') || !parseDay(assignedOn)) throw new HttpError(400, 'Choose the date to assign it on');
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(dueAt || '');
  if (!match || !parseDay(match[1])) throw new HttpError(400, 'Choose a due date and time');
  const due = parseDay(match[1]);
  due.setHours(Number(match[2]), Number(match[3]), 0, 0);
  if (match[1] < assignedOn) throw new HttpError(400, 'The due date must be on or after the assign date');
  return { assignedOn, dueAt: due };
}
