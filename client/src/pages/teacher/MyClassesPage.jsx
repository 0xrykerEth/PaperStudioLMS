import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import PageHeader from '../../components/PageHeader.jsx';
import Icon from '../../components/Icon.jsx';
import { PageBody, ErrorNote, Empty, Loading, SubjectChip } from '../../components/ui.jsx';
import { api } from '../../api/client.js';

export function ClassCard({ cls, compact }) {
  return (
    <Link className={compact ? 'class-card compact' : 'card class-card'} to={compact ? `classes/${cls._id}` : cls._id}>
      <span className="class-card-main">
        <strong>{cls.name}</strong>
        <span className="chip-row">{cls.subjects.map((s) => <SubjectChip key={s._id} subject={s} />)}</span>
      </span>
      <span className="class-card-stats"><b>{cls.studentCount}</b> students<br /><b>{cls.periodsPerWeek}</b> periods / week</span>
      <Icon name="ArrowRight" size={14} className="action-arrow" />
    </Link>
  );
}

// /teacher/classes
export default function MyClassesPage() {
  const { data, error, isPending } = useQuery({ queryKey: ['teacher', 'classes'], queryFn: () => api('/teacher/classes') });
  return (
    <>
      <PageHeader title="My classes" subtitle={data ? [`${data.classes.length} class${data.classes.length === 1 ? '' : 'es'}`] : []} />
      <PageBody>
        <ErrorNote error={error} />
        {isPending ? <Loading /> : data.classes.length === 0 ? (
          <div className="card"><Empty title="No classes assigned yet">The principal assigns your classes in the routine. They'll show up here automatically.</Empty></div>
        ) : (
          <div className="class-grid">{data.classes.map((c) => <ClassCard key={c._id} cls={c} />)}</div>
        )}
      </PageBody>
    </>
  );
}

// /teacher/classes/:batchId
export function ClassStudentsPage() {
  const { batchId } = useParams();
  const [search, setSearch] = useState('');
  const { data, error, isPending } = useQuery({
    queryKey: ['teacher', 'class', batchId],
    queryFn: () => api(`/teacher/classes/${batchId}/students`),
    retry: false,
  });
  const term = search.trim().toLowerCase();
  const students = (data?.students || []).filter((s) => !term || s.name.toLowerCase().includes(term) || (s.rollNumber || '').includes(term));

  return (
    <>
      <PageHeader title={data?.class?.name || 'Class'} subtitle={data ? [data.subjects.map((s) => s.name).join(', '), `${data.students.length} students`] : []} />
      <PageBody>
        <div className="toolbar">
          <Link className="button btn-ghost" to="../classes"><Icon name="ArrowLeft" size={13} /> My classes</Link>
          <label className="search-input"><Icon name="Search" size={14} /><input placeholder="Search name or roll no." value={search} onChange={(e) => setSearch(e.target.value)} /></label>
        </div>
        <ErrorNote error={error} />
        {isPending ? <Loading /> : data && (
          <div className="card table-card">
            {students.length === 0 ? <Empty title={data.students.length ? 'No students match your search' : 'No students in this class yet'}>{!data.students.length && 'The principal adds students on their Students page.'}</Empty> : (
              <table className="data-table">
                <thead><tr><th>Roll no.</th><th>Student</th><th>Phone</th></tr></thead>
                <tbody>
                  {students.map((s) => (
                    <tr key={s._id}>
                      <td>{s.rollNumber || <span className="muted">—</span>}</td>
                      <td><strong>{s.name}</strong><small>{s.email}</small></td>
                      <td>{s.phone || <span className="muted">—</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </PageBody>
    </>
  );
}
