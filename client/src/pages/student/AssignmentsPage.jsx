import { useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../../components/Icon.jsx';
import { useQuery } from '@tanstack/react-query';
import PageHeader from '../../components/PageHeader.jsx';
import { PageBody, ErrorNote, Empty, Loading, SubjectChip } from '../../components/ui.jsx';
import { useViewedStudent, ParentBanner, NoChildLinked } from '../../hooks/useViewedStudent.jsx';
import { api } from '../../api/client.js';
import { dueLabel, shortDate, shortDateTime } from '../../utils/dates.js';
import { LinkList } from '../teacher/AssignmentsPage.jsx';

// A student's assignments. Used by the student themself and by their parent.
export function AssignmentsView({ studentId, title, banner, base }) {
  const [subject, setSubject] = useState('');
  const { data, error, isPending } = useQuery({
    queryKey: ['student', studentId, 'assignments'],
    queryFn: () => api(`/students/${studentId}/assignments`),
    enabled: Boolean(studentId),
  });
  const all = data?.assignments || [];
  const subjects = [...new Map(all.filter((a) => a.subject).map((a) => [a.subject._id, a.subject])).values()];
  const shown = all.filter((a) => !subject || a.subject?._id === subject);
  const now = new Date();
  const due = shown.filter((a) => new Date(a.dueAt) >= now).sort((a, b) => new Date(a.dueAt) - new Date(b.dueAt));
  const past = shown.filter((a) => new Date(a.dueAt) < now);

  return (
    <>
      <PageHeader title={title} subtitle={[data?.student?.batch?.name, data ? `${due.length} due` : '']} />
      <PageBody>
        {banner}
        {subjects.length > 1 && (
          <div className="toolbar">
            <div className="chip-row">
              <button className={subject ? 'chip chip-toggle' : 'chip chip-toggle tone-purple on'} onClick={() => setSubject('')}>All subjects</button>
              {subjects.map((s) => (
                <button key={s._id} className={subject === s._id ? `chip chip-toggle tone-${s.tone} on` : 'chip chip-toggle'} onClick={() => setSubject(s._id)}>{s.name}</button>
              ))}
            </div>
          </div>
        )}
        <ErrorNote error={error} />
        {isPending ? <Loading /> : all.length === 0 ? (
          <div className="card"><Empty title="No assignments yet">When teachers set work for your class, it appears here.</Empty></div>
        ) : (
          <>
            <h2 className="list-heading">Due</h2>
            {due.length === 0 ? <p className="page-note">Nothing due right now.</p> : (
              <div className="assignment-list">{due.map((a) => <StudentAssignment key={a._id} a={a} base={base} />)}</div>
            )}
            {past.length > 0 && (
              <>
                <h2 className="list-heading">Past</h2>
                <div className="assignment-list">{past.map((a) => <StudentAssignment key={a._id} a={a} past base={base} />)}</div>
              </>
            )}
          </>
        )}
      </PageBody>
    </>
  );
}

function StudentAssignment({ a, past, base }) {
  if (a.kind === 'test') return <TestCard a={a} base={base} />;
  const due = dueLabel(a.dueAt);
  return (
    <article className={past ? 'card assignment-card past' : 'card assignment-card'}>
      <div className="assignment-top">
        <span className="chip-row">{a.subject && <SubjectChip subject={a.subject} />}<span className="muted small">{a.createdBy?.name}</span></span>
        <span className={`status-pill ${past ? 'off' : due.tone}`}>{past ? `Was due ${shortDate(a.dueAt)}` : due.text}</span>
      </div>
      <h3>{a.title}</h3>
      {a.instructions && <p className="assignment-text">{a.instructions}</p>}
      <LinkList links={a.links} />
      <div className="assignment-foot"><span>Assigned {shortDate(a.assignedOn)} · Due {shortDateTime(a.dueAt)}{a.maxMarks ? ` · ${a.maxMarks} marks` : ''}</span></div>
    </article>
  );
}

// Online test card: what state it's in for this student and what they can do next.
function TestCard({ a, base }) {
  const t = a.testInfo;
  const link = `${base}/tests/${a._id}`;
  const states = {
    upcoming: [`Opens ${shortDateTime(t.opensAt)}`, 'info', 'View'],
    open: [`Open · closes ${shortDateTime(a.dueAt)}`, 'ok', 'Start test'],
    in_progress: ['In progress', 'warn', 'Continue'],
    submitted: [`Submitted · results after ${shortDateTime(a.dueAt)}`, 'ok', 'View'],
    closed: [t.score === undefined || t.score === null ? 'Closed' : `Score ${t.score} / ${t.maxScore}`, 'ok', 'View answers'],
    missed: ['Missed', 'bad', 'View questions'],
  };
  const [label, tone, action] = states[t.state] || states.upcoming;
  return (
    <article className={['closed', 'missed'].includes(t.state) ? 'card assignment-card past' : 'card assignment-card'}>
      <div className="assignment-top">
        <span className="chip-row">
          <span className="chip kind-test"><Icon name="ClipboardList" size={10} /> Online test</span>
          {a.subject && <SubjectChip subject={a.subject} />}<span className="muted small">{a.createdBy?.name}</span>
        </span>
        <span className={`status-pill ${tone}`}>{label}</span>
      </div>
      <h3>{a.title}</h3>
      {a.instructions && <p className="assignment-text">{a.instructions}</p>}
      <div className="assignment-foot">
        <span>{t.questionCount} questions · {t.durationMinutes} min · {t.maxScore} marks · {shortDateTime(t.opensAt)} → {shortDateTime(a.dueAt)}</span>
        <span className="toolbar-spacer" />
        <Link className={['open', 'in_progress'].includes(t.state) ? 'button btn-primary btn-small' : 'button btn-ghost btn-small'} to={link}>{action}</Link>
      </div>
    </article>
  );
}

// /student/assignments and /parent/assignments
export default function StudentAssignmentsPage() {
  const viewed = useViewedStudent();
  if (viewed.isParent && !viewed.studentId) return <><PageHeader title="Assignments" /><NoChildLinked /></>;
  return (
    <AssignmentsView
      studentId={viewed.studentId}
      title={viewed.isParent ? `${viewed.firstName}'s assignments` : 'Assignments'}
      base={viewed.isParent ? '/parent' : '/student'}
      banner={<ParentBanner viewed={viewed} what="assignments" />}
    />
  );
}
