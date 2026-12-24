import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import PageHeader from '../../components/PageHeader.jsx';
import Icon from '../../components/Icon.jsx';
import { PageBody, ErrorNote, Loading } from '../../components/ui.jsx';
import { useAuth } from '../../auth/AuthProvider.jsx';
import { api } from '../../api/client.js';
import { dayKey, isoWeekday, todayLabel } from '../../utils/dates.js';

export default function Overview() {
  const { user } = useAuth();
  const today = dayKey();
  const { data, error, isPending } = useQuery({
    queryKey: ['principal', 'overview', today],
    queryFn: () => api(`/principal/overview?day=${today}&weekday=${isoWeekday()}`),
  });

  const marks = data?.teacherMarks || {};
  const marked = Object.values(marks).reduce((a, b) => a + b, 0);
  const present = (marks.present || 0) + (marks.half_day || 0);

  return (
    <>
      <PageHeader title={`Hello, ${user.name}!`} subtitle={['Principal overview', todayLabel()]} />
      <PageBody>
        <ErrorNote error={error} />
        {isPending ? <Loading /> : data && (
          <>
            <div className="stat-grid">
              <Stat label="Students" value={data.students} />
              <Stat label="Teachers" value={data.teachers} />
              <Stat label="Class-sections" value={data.classes} />
              <Stat label="Periods today" value={data.isWorkingDay ? data.periodsToday : 'Holiday'} />
            </div>
            <div className="card attendance-today">
              <div>
                <span className="eyebrow">TEACHER ATTENDANCE · TODAY</span>
                {marked === 0
                  ? <h3>Not marked yet</h3>
                  : <h3>{present} of {data.teachers} present{marks.absent ? ` · ${marks.absent} absent` : ''}{marks.leave ? ` · ${marks.leave} on leave` : ''}</h3>}
              </div>
              <Link className="button btn-primary" to="teacher-attendance">{marked ? 'Review' : 'Mark now'} <Icon name="ArrowRight" size={13} /></Link>
            </div>
            <div className="action-grid">
              <Action to="teachers" icon="teachers" title="Teachers" text="Add teachers, set their login and subjects." />
              <Action to="classes" icon="batches" title="Classes & subjects" text="Create classes, sections and the subject list." />
              <Action to="routine" icon="schedule" title="Routine" text="Decide who teaches which class in every period." />
              <Action to="teacher-attendance" icon="attendance" title="Teacher attendance" text="Mark daily attendance and see monthly totals." />
            </div>
          </>
        )}
      </PageBody>
    </>
  );
}

function Stat({ label, value }) {
  return <div className="card stat-tile"><span>{label}</span><strong>{value}</strong></div>;
}

function Action({ to, icon, title, text }) {
  return (
    <Link className="card action-card" to={to}>
      <span className="quick-icon"><Icon name={icon} size={17} /></span>
      <span><strong>{title}</strong><small>{text}</small></span>
      <Icon name="ArrowRight" size={14} className="action-arrow" />
    </Link>
  );
}
