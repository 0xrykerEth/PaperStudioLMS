import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import PageHeader from '../../components/PageHeader.jsx';
import Icon from '../../components/Icon.jsx';
import { PageBody, ErrorNote, Empty, Loading } from '../../components/ui.jsx';
import { useAuth } from '../../auth/AuthProvider.jsx';
import { api } from '../../api/client.js';
import { dayKey, todayLabel } from '../../utils/dates.js';
import { useAttendanceDay } from './AttendancePage.jsx';
import { ClassCard } from './MyClassesPage.jsx';

export default function TeacherDashboard() {
  const { user } = useAuth();
  const classes = useQuery({ queryKey: ['teacher', 'classes'], queryFn: () => api('/teacher/classes') });
  const today = dayKey();
  const board = useAttendanceDay(today);
  const todays = board.data?.lessons || [];
  const now = new Date().toTimeString().slice(0, 5);

  return (
    <>
      <PageHeader title={`Hello, ${user.name}!`} subtitle={['Teacher workspace', todayLabel()]} />
      <PageBody>
        <ErrorNote error={classes.error || board.error} />
        <div className="two-col">
          <section className="card panel">
            <div className="panel-head"><h3>Today's periods</h3><Link className="btn-link" to="routine">Full week</Link></div>
            {board.isPending ? <Loading /> : !board.data?.isWorkingDay ? <Empty title="No school today" /> : todays.length === 0 ? (
              <Empty title="No periods today">Your periods appear here once the principal adds you to the routine.</Empty>
            ) : (
              <div className="today-list">
                {todays.map((lesson) => {
                  const p = lesson.timing || { start: '', end: '', label: '' };
                  const state = now >= p.end ? 'done' : now >= p.start ? 'now' : '';
                  return (
                    <Link key={`${lesson.batch._id}-${lesson.period}`} to={`attendance/lesson?date=${today}&period=${lesson.period}&batch=${lesson.batch._id}`} className={`today-row ${state}`}>
                      <span className="today-time"><strong>{p.start}</strong><small>{p.label}</small></span>
                      <span className={`lesson tone-${lesson.subject.tone}`}><strong>{lesson.batch.name}</strong><small>{lesson.subject.name}{lesson.room ? ` · ${lesson.room}` : ''}</small></span>
                      {lesson.marked
                        ? <span className="status-pill ok"><Icon name="Check" size={10} /> {lesson.marks.present || 0}/{lesson.students}</span>
                        : <span className={state === 'now' ? 'status-pill warn' : 'status-pill off'}>{state === 'now' ? 'Now · Mark' : 'Mark'}</span>}
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
          <section className="card panel">
            <div className="panel-head"><h3>My classes</h3><Link className="btn-link" to="classes">All</Link></div>
            {classes.isPending ? <Loading /> : classes.data?.classes.length === 0 ? (
              <Empty title="No classes assigned yet">The principal assigns your classes in the routine.</Empty>
            ) : (
              <div className="class-card-list">{classes.data.classes.map((c) => <ClassCard key={c._id} cls={c} compact />)}</div>
            )}
          </section>
        </div>
        <p className="page-note"><Icon name="ShieldCheck" size={12} /> You can only see students in classes the principal has assigned to you.</p>
      </PageBody>
    </>
  );
}
