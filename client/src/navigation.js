// Sidebar items for each role. `path` is relative to the role's home (e.g. /teacher/attendance).
export const ROLE_HOME = { student: '/student', teacher: '/teacher', principal: '/principal', parent: '/parent' };
export const ROLE_LABEL = { student: 'Student', teacher: 'Teacher', principal: 'Principal', parent: 'Parent' };

export const NAVIGATION = {
  student: [
    { label: 'Dashboard', icon: 'dashboard', path: '' },
    { label: 'My schedule', icon: 'schedule', path: 'schedule' },
    { label: 'Attendance', icon: 'attendance', path: 'attendance' },
    { label: 'Assignments', icon: 'assignments', path: 'assignments' },
    { label: 'Syllabus', icon: 'syllabus', path: 'syllabus' },
  ],
  teacher: [
    { label: 'Dashboard', icon: 'dashboard', path: '' },
    { label: 'Mark attendance', icon: 'attendance', path: 'attendance' },
    { label: 'My classes', icon: 'users', path: 'classes' },
    { label: 'My routine', icon: 'schedule', path: 'routine' },
    { label: 'Assignments', icon: 'assignments', path: 'assignments' },
    { label: 'Syllabus', icon: 'syllabus', path: 'syllabus' },
  ],
  principal: [
    { label: 'Overview', icon: 'dashboard', path: '' },
    { label: 'Teachers', icon: 'teachers', path: 'teachers' },
    { label: 'Classes & subjects', icon: 'batches', path: 'classes' },
    { label: 'Routine', icon: 'schedule', path: 'routine' },
    { label: 'Teacher attendance', icon: 'attendance', path: 'teacher-attendance' },
    { label: 'Students', icon: 'users', path: 'students' },
  ],
  parent: [
    { label: 'Dashboard', icon: 'dashboard', path: '' },
    { label: 'Timetable', icon: 'schedule', path: 'timetable' },
    { label: 'Attendance', icon: 'attendance', path: 'attendance' },
    { label: 'Assignments', icon: 'assignments', path: 'assignments' },
    { label: 'Syllabus', icon: 'syllabus', path: 'syllabus' },
  ],
};

export const initials = (name = '') =>
  name.replace(/^(Mr|Ms|Mrs|Dr)\.?\s+/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
