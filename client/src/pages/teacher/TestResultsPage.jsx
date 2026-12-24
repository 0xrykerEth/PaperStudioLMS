import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import PageHeader from '../../components/PageHeader.jsx';
import Icon from '../../components/Icon.jsx';
import { PageBody, ErrorNote, Empty, Loading } from '../../components/ui.jsx';
import { api } from '../../api/client.js';
import { shortDateTime } from '../../utils/dates.js';

const STATUS = {
  submitted: ['Submitted', 'ok'], time_up: ['Time ran out', 'warn'], in_progress: ['Taking it now', 'info'],
  not_started: ['Not started', 'off'], missed: ['Missed', 'bad'],
};

// /teacher/assignments/:id/results
export default function TestResultsPage() {
  const { assignmentId } = useParams();
  const { data, error, isPending, refetch, isFetching } = useQuery({
    queryKey: ['teacher', 'test-results', assignmentId],
    queryFn: () => api(`/teacher/assignments/${assignmentId}/results`),
    refetchInterval: 30000, // live-ish while the test is running
  });
  const a = data?.assignment;
  const s = data?.summary;
  const hardest = (data?.questions || []).filter((q) => q.percent !== null).sort((x, y) => x.percent - y.percent);

  return (
    <>
      <PageHeader title={a ? `Results · ${a.title}` : 'Results'} subtitle={a ? [`${shortDateTime(a.opensAt)} → ${shortDateTime(a.dueAt)}`, `${a.durationMinutes} min`, `${a.maxScore} marks`] : []} />
      <PageBody>
        <div className="toolbar">
          <Link className="button btn-ghost" to="../assignments"><Icon name="ArrowLeft" size={13} /> Assignments</Link>
          <span className="toolbar-spacer" />
          <button className="button btn-ghost" onClick={() => refetch()} disabled={isFetching}>{isFetching ? 'Refreshing…' : 'Refresh'}</button>
        </div>
        <ErrorNote error={error} />
        {isPending ? <Loading /> : data && (
          <>
            <div className="stat-grid stat-grid-compact">
              <div className="card stat-tile"><span>Submitted</span><strong>{s.submitted}<small> / {s.students}</small></strong></div>
              <div className="card stat-tile"><span>Average</span><strong>{s.average ?? '—'}<small> / {a.maxScore}</small></strong></div>
              <div className="card stat-tile"><span>Highest</span><strong>{s.highest ?? '—'}</strong></div>
              <div className="card stat-tile"><span>Students see results</span><strong className="stat-text">{new Date(a.dueAt) <= new Date() ? 'Now' : shortDateTime(a.dueAt)}</strong></div>
            </div>
            <div className="two-col results-layout">
              <section className="card table-card">
                {data.rows.length === 0 ? <Empty title="No students in this class" /> : (
                  <table className="data-table">
                    <thead><tr><th>Roll</th><th>Student</th><th>Status</th><th>Score</th><th>Time</th></tr></thead>
                    <tbody>
                      {data.rows.map((r) => {
                        const [label, tone] = STATUS[r.status];
                        return (
                          <tr key={r.student._id}>
                            <td>{r.student.rollNumber || '—'}</td>
                            <td><strong>{r.student.name}</strong>{r.submittedAt && <small>{shortDateTime(r.submittedAt)}</small>}</td>
                            <td><span className={`status-pill ${tone}`}>{label}</span></td>
                            <td>{r.score === null ? <span className="muted">—</span> : <strong>{r.score}<span className="muted"> / {r.maxScore}</span></strong>}</td>
                            <td>{r.minutes ? `${r.minutes} min` : <span className="muted">—</span>}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </section>
              <section className="card panel">
                <div className="panel-head"><h3>Questions, hardest first</h3></div>
                {hardest.length === 0 ? <p className="page-note">Appears once students submit.</p> : (
                  <div className="subject-bars">
                    {hardest.map((q) => (
                      <div className="subject-bar question-bar" key={q.number} title={q.text}>
                        <span className="subject-bar-label">Q{q.number}. {q.text}</span>
                        <span className="subject-bar-track"><span className={q.percent < 50 ? 'low' : ''} style={{ width: `${q.percent}%` }} /></span>
                        <strong className={q.percent < 50 ? 'low-text' : ''}>{q.percent}%</strong>
                      </div>
                    ))}
                  </div>
                )}
                <p className="field-hint">% of submitted students who got each question exactly right.</p>
              </section>
            </div>
          </>
        )}
      </PageBody>
    </>
  );
}
