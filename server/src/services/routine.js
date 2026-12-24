import { RoutineSlot, Setting, TeachingAssignment } from '../models/index.js';

export const DAY_NAMES = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export const DEFAULT_ROUTINE_SETTINGS = {
  days: [1, 2, 3, 4, 5, 6],
  periods: [
    { label: 'Period 1', start: '08:00', end: '08:40' },
    { label: 'Period 2', start: '08:40', end: '09:20' },
    { label: 'Period 3', start: '09:20', end: '10:00' },
    { label: 'Period 4', start: '10:00', end: '10:40' },
    { label: 'Period 5', start: '11:00', end: '11:40' },
    { label: 'Period 6', start: '11:40', end: '12:20' },
    { label: 'Period 7', start: '12:20', end: '13:00' },
    { label: 'Period 8', start: '13:00', end: '13:40' },
  ],
};

export async function getRoutineSettings() {
  const doc = await Setting.findOne({ key: 'routine' }).lean();
  return { ...DEFAULT_ROUTINE_SETTINGS, ...(doc?.value || {}) };
}

export async function saveRoutineSettings(value) {
  await Setting.updateOne({ key: 'routine' }, { $set: { value } }, { upsert: true });
  return getRoutineSettings();
}

// TeachingAssignment ("teacher X teaches subject Y to class Z") is what decides which students
// a teacher may see. It is derived from the routine, so call this after every routine change.
export async function syncTeachingAssignment({ teacher, batch, subject }) {
  if (!teacher || !batch || !subject) return;
  const key = { teacher, batch, subject };
  if (await RoutineSlot.exists(key)) {
    await TeachingAssignment.updateOne(key, { $setOnInsert: key }, { upsert: true });
  } else {
    await TeachingAssignment.deleteOne(key);
  }
}
