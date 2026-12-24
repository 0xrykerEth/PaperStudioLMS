import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import PageHeader from '../../components/PageHeader.jsx';
import { ErrorNote, Loading } from '../../components/ui.jsx';
import SessionHero from '../../components/dashboard/SessionHero.jsx';
import AttendanceCard from '../../components/dashboard/AttendanceCard.jsx';
import SubjectAttendanceCard from '../../components/dashboard/SubjectAttendanceCard.jsx';
import UpcomingCard from '../../components/dashboard/UpcomingCard.jsx';
import CalendarCard, { monthKey } from '../../components/dashboard/CalendarCard.jsx';
import ScheduleCard from '../../components/dashboard/ScheduleCard.jsx';
import ProgressCard from '../../components/dashboard/ProgressCard.jsx';
import { useViewedStudent, ParentBanner, NoChildLinked } from '../../hooks/useViewedStudent.jsx';
import { useAuth } from '../../auth/AuthProvider.jsx';
import { api } from '../../api/client.js';
import { todayLabel } from '../../utils/dates.js';

// /student and /parent — the same dashboard; parents see their chosen child.
export default function StudentDashboard() {
  const viewed = useViewedStudent();
  const { user } = useAuth();
  const { studentId } = viewed;
  const base = viewed.isParent ? '/parent' : '/student';
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));

  const dashboard = useQuery({
    queryKey: ['student', studentId, 'dashboard'],
    queryFn: () => api(`/students/${studentId}/dashboard`),
    enabled: Boolean(studentId),
  });
  const calendar = useQuery({
    queryKey: ['student', studentId, 'attendance', monthKey(month)],
    queryFn: () => api(`/students/${studentId}/attendance?month=${monthKey(month)}`),
    enabled: Boolean(studentId),
    placeholderData: (previous) => previous,
  });

  if (viewed.isParent && !studentId) {
    return <><PageHeader title={`Hello, ${user.name.split(' ')[0]}!`} /><NoChildLinked /></>;
  }
  const d = dashboard.data;
  const title = viewed.isParent ? `${viewed.firstName}'s dashboard` : `Hello, ${viewed.firstName}!`;
  const dateLabel = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' }).toUpperCase();

  return (
    <>
      <PageHeader title={title} subtitle={[d?.student.batch?.name, d?.student.rollNumber ? `Roll no. ${d.student.rollNumber}` : '', todayLabel()]} />
      <ParentBanner viewed={viewed} />
      <ErrorNote error={dashboard.error} />
      {dashboard.isPending ? <Loading /> : d && (
        <div className="dashboard-grid">
          <section className="primary-column" aria-label="Overview">
            <SessionHero lesson={d.next} syllabusLink={`${base}/syllabus`} />
            <div className="overview-grid">
              <AttendanceCard month={d.attendance.month} last={d.attendance.last} historyLink={`${base}/attendance`} />
              <SubjectAttendanceCard subjects={d.attendance.bySubject} />
            </div>
            <UpcomingCard assignments={d.upcoming} link={`${base}/assignments`} />
          </section>
          <section className="secondary-column" aria-label="Schedule and progress">
            <CalendarCard
              month={month} onMonthChange={setMonth} selectedDate={d.today.day}
              attendanceByDate={calendar.data?.calendar} eventsByDate={calendar.data?.events}
              link={`${base}/attendance`} loading={calendar.isFetching}
            />
            <ScheduleCard dateLabel={dateLabel} lessons={d.schedule} isWorkingDay={d.today.isWorkingDay} link={`${base}/${viewed.isParent ? 'timetable' : 'schedule'}`} />
            <ProgressCard subjects={d.syllabus} link={`${base}/syllabus`} />
          </section>
        </div>
      )}
    </>
  );
}
