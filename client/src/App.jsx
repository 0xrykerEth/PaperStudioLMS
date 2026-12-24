import { Navigate, Route, Routes } from 'react-router-dom';
import { RequireAuth, RequireRole, HomeRedirect } from './auth/guards.jsx';
import AppLayout from './layouts/AppLayout.jsx';
import Login from './pages/Login.jsx';
import ComingSoon from './pages/ComingSoon.jsx';
import TeacherDashboard from './pages/teacher/TeacherDashboard.jsx';
import MyClassesPage, { ClassStudentsPage } from './pages/teacher/MyClassesPage.jsx';
import MyRoutinePage from './pages/teacher/MyRoutinePage.jsx';
import AttendanceBoard, { MarkLessonPage } from './pages/teacher/AttendancePage.jsx';
import TeacherAssignmentsPage from './pages/teacher/AssignmentsPage.jsx';
import TestResultsPage from './pages/teacher/TestResultsPage.jsx';
import TestPage from './pages/student/TestPage.jsx';
import StudentDashboard from './pages/student/Dashboard.jsx';
import SchedulePage from './pages/student/SchedulePage.jsx';
import StudentAttendancePage from './pages/student/AttendancePage.jsx';
import StudentAssignmentsPage from './pages/student/AssignmentsPage.jsx';
import TeacherSyllabusPage from './pages/teacher/SyllabusPage.jsx';
import StudentSyllabusPage from './pages/student/SyllabusPage.jsx';
import PrincipalOverview from './pages/principal/Overview.jsx';
import TeachersPage from './pages/principal/TeachersPage.jsx';
import ClassesPage from './pages/principal/ClassesPage.jsx';
import RoutinePage from './pages/principal/RoutinePage.jsx';
import TeacherAttendancePage from './pages/principal/TeacherAttendancePage.jsx';
import StudentsPage from './pages/principal/StudentsPage.jsx';

// One area per role. Each area: /<role> is the dashboard, /<role>/<section> are the other pages.
// Sections not listed in `pages` show a "coming soon" placeholder.
const areas = [
  // Students and parents share the same pages; parents see the child they choose.
  {
    role: 'student',
    Home: StudentDashboard,
    pages: { schedule: SchedulePage, attendance: StudentAttendancePage, assignments: StudentAssignmentsPage, 'tests/:testId': TestPage, syllabus: StudentSyllabusPage },
  },
  {
    role: 'parent',
    Home: StudentDashboard,
    pages: { timetable: SchedulePage, attendance: StudentAttendancePage, assignments: StudentAssignmentsPage, 'tests/:testId': TestPage, syllabus: StudentSyllabusPage },
  },
  {
    role: 'teacher',
    Home: TeacherDashboard,
    pages: {
      classes: MyClassesPage,
      'classes/:batchId': ClassStudentsPage,
      routine: MyRoutinePage,
      attendance: AttendanceBoard,
      'attendance/lesson': MarkLessonPage,
      assignments: TeacherAssignmentsPage,
      'assignments/:assignmentId/results': TestResultsPage,
      syllabus: TeacherSyllabusPage,
    },
  },
  {
    role: 'principal',
    Home: PrincipalOverview,
    pages: {
      teachers: TeachersPage,
      classes: ClassesPage,
      routine: RoutinePage,
      'teacher-attendance': TeacherAttendancePage,
      students: StudentsPage,
    },
  },
];

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<RequireAuth />}>
        <Route path="/" element={<HomeRedirect />} />
        {areas.map(({ role, Home, pages = {} }) => (
          <Route key={role} path={`/${role}`} element={<RequireRole roles={[role]}><AppLayout role={role} /></RequireRole>}>
            <Route index element={<Home />} />
            {Object.entries(pages).map(([path, Page]) => <Route key={path} path={path} element={<Page />} />)}
            <Route path="*" element={<ComingSoon role={role} />} />
          </Route>
        ))}
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
