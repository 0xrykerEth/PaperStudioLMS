import { useEffect, useMemo, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import PageHeader from '../../components/PageHeader.jsx';
import Icon from '../../components/Icon.jsx';
import { PageBody, ErrorNote, Empty, Loading } from '../../components/ui.jsx';
import { api } from '../../api/client.js';
import { dayKey, longDate, nowTime, shiftDay } from '../../utils/dates.js';

const STATUSES = [
  { value: 'present', label: 'Present', short: 'P' },
  { value: 'absent', label: 'Absent', short: 'A' },
  { value: 'leave', label: 'Leave', short: 'L' },
  { value: 'half_day', label: 'Half day', short: 'H' },
];
const working = (status) => status === 'present' || status === 'half_day';

export default function TeacherAttendancePage() {
  const { open } = useOutletContext();
  const queryClient = useQueryClient();
  const today = dayKey();
  const [day, setDay] = useState(today);
  const [rows, setRows] = useState([]);
  const [dirty, setDirty] = useState(false);

  const query = useQuery({
    queryKey: ['principal', 'teacher-attendance', day],
    queryFn: () => api(`/principal/teacher-attendance?day=${day}`),
  });
  // Load the saved marks into an editable copy whenever the date (or saved data) changes
  useEffect(() => {
    if (query.data) { setRows(query.data.rows.map((r) => ({ ...r }))); setDirty(false); }
  }, [query.data]);

  const changeDay = (next) => {
    if (dirty && !window.confirm('You have unsaved changes. Discard them?')) return;
    setDay(next);
  };
  const update = (teacherId, patch) => {
    setRows((current) => current.map((r) => (r.teacher._id === teacherId ? { ...r, ...patch } : r)));
    setDirty(true);
  };
  const setStatus = (row, status) => {
    const next = row.status === status ? null : status; // clicking the active status clears it
    update(row.teacher._id, {
      status: next,
      checkIn: working(next) ? row.checkIn || (day === today ? nowTime() : '') : '',
      checkOut: working(next) ? row.checkOut : '',
    });
  };
  const markAllPresent = () => {
    setRows((current) => current.map((r) => (r.status ? r : { ...r, status: 'present', checkIn: r.checkIn || (day === today ? nowTime() : '') })));
    setDirty(true);
  };

  const save = useMutation({
    mutationFn: () => api('/principal/teacher-attendance', {
      method: 'PUT',
      body: { day, records: rows.map((r) => ({ teacher: r.teacher._id, status: r.status, checkIn: r.checkIn, checkOut: r.checkOut, note: r.note })) },
    }),
    onSuccess: () => {
      setDirty(false);
      queryClient.invalidateQueries({ queryKey: ['principal'] });
      open('Teacher attendance saved');
    },
  });

  const counts = useMemo(() => {
    const c = { present: 0, absent: 0, leave: 0, half_day: 0, unmarked: 0 };
    rows.forEach((r) => { c[r.status || 'unmarked'] += 1; });
    return c;
  }, [rows]);
  const monthName = new Date(`${day}T00:00`).toLocaleDateString(undefined, { month: 'long' });

  return (
    <>
      <PageHeader title="Teacher attendance" subtitle={[longDate(day)]} />
      <PageBody>
        <div className="toolbar">
          <div className="date-stepper">
            <button className="icon-button" onClick={() => changeDay(shiftDay(day, -1))} aria-label="Previous day"><Icon name="ArrowLeft" size={14} /></button>
            <input className="input" type="date" value={day} max={today} onChange={(e) => e.target.value && changeDay(e.target.value)} />
            <button className="icon-button" onClick={() => changeDay(shiftDay(day, 1))} disabled={day >= today} aria-label="Next day"><Icon name="ArrowRight" size={14} /></button>
            {day !== today && <button className="btn-link" onClick={() => changeDay(today)}>Today</button>}
          </div>
          <div className="count-pills">
            <span className="status-pill ok">{counts.present} present</span>
            {counts.half_day > 0 && <span className="status-pill warn">{counts.half_day} half day</span>}
            {counts.leave > 0 && <span className="status-pill info">{counts.leave} leave</span>}
            {counts.absent > 0 && <span className="status-pill bad">{counts.absent} absent</span>}
            {counts.unmarked > 0 && <span className="status-pill off">{counts.unmarked} not marked</span>}
          </div>
          <span className="toolbar-spacer" />
          <button className="button btn-ghost" onClick={markAllPresent} disabled={!counts.unmarked}>Mark the rest present</button>
          <button className="button btn-primary" onClick={() => save.mutate()} disabled={!dirty || save.isPending}>
            {save.isPending ? 'Saving…' : dirty ? 'Save attendance' : 'Saved'}
          </button>
        </div>
        <ErrorNote error={query.error || save.error} />
        {query.isPending ? <Loading /> : rows.length === 0 ? (
          <div className="card"><Empty title="No active teachers">Add teachers on the <Link to="../teachers">Teachers</Link> page.</Empty></div>
        ) : (
          <div className="card table-card">
            <table className="data-table attendance-table">
              <thead><tr><th>Teacher</th><th>Status</th><th>Check-in</th><th>Check-out</th><th>Note</th><th>{monthName} so far</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.teacher._id}>
                    <td><strong>{r.teacher.name}</strong><small>{r.teacher.subjects.map((s) => s.name).join(', ') || r.teacher.email}</small></td>
                    <td>
                      <div className="status-buttons" role="group" aria-label={`Status for ${r.teacher.name}`}>
                        {STATUSES.map((s) => (
                          <button key={s.value} className={r.status === s.value ? `st st-${s.value} on` : `st st-${s.value}`}
                            onClick={() => setStatus(r, s.value)} title={s.label} aria-pressed={r.status === s.value}>
                            <span className="st-long">{s.label}</span><span className="st-short">{s.short}</span>
                          </button>
                        ))}
                      </div>
                    </td>
                    <td><input className="input input-time" type="time" value={r.checkIn} disabled={!working(r.status)} onChange={(e) => update(r.teacher._id, { checkIn: e.target.value })} /></td>
                    <td><input className="input input-time" type="time" value={r.checkOut} disabled={!working(r.status)} onChange={(e) => update(r.teacher._id, { checkOut: e.target.value })} /></td>
                    <td><input className="input" value={r.note} placeholder="Optional" onChange={(e) => update(r.teacher._id, { note: e.target.value })} /></td>
                    <td className="month-cell">
                      <span title="Present">P {r.month.present || 0}</span>
                      <span title="Half day">H {r.month.half_day || 0}</span>
                      <span title="Leave">L {r.month.leave || 0}</span>
                      <span title="Absent">A {r.month.absent || 0}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="page-note">Click a status again to clear it. Check-in time is filled in automatically when marking today.</p>
      </PageBody>
    </>
  );
}
