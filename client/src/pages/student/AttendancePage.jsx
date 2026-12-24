import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import PageHeader from '../../components/PageHeader.jsx';
import { PageBody, ErrorNote, Empty, Loading } from '../../components/ui.jsx';
import CalendarCard, { monthKey } from '../../components/dashboard/CalendarCard.jsx';
import { useViewedStudent, ParentBanner, NoChildLinked } from '../../hooks/useViewedStudent.jsx';
import { api } from '../../api/client.js';
import { dayKey, fromDayKey } from '../../utils/dates.js';

const LABEL = { present: 'Present', absent: 'Absent', late: 'Late', leave: 'Leave' };
// Short subject label for the period chips: its code (SCI, MAT…) or the first letters of its name
const shortName = (subject) => (subject?.code || subject?.name?.slice(0, 3) || '—').toUpperCase();

// /student/attendance and /parent/attendance — one month, period by period
export default function AttendancePage() {
  const viewed = useViewedStudent();
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [onlyMissed, setOnlyMissed] = useState(false);
  const { data, error, isPending, isFetching } = useQuery({
    queryKey: ['student', viewed.studentId, 'attendance', monthKey(month)],
    queryFn: () => api(`/students/${viewed.studentId}/attendance?month=${monthKey(month)}`),
    enabled: Boolean(viewed.studentId),
    placeholderData: (previous) => previous,
  });
  if (viewed.isParent && !viewed.studentId) return <><PageHeader title="Attendance" /><NoChildLinked /></>;

  const s = data?.summary;
  const allRecords = data?.records || [];
  const missedDays = new Set(allRecords.filter((r) => r.status !== 'present').map((r) => r.day));
  const days = [...new Set(allRecords.map((r) => r.day))].filter((d) => !onlyMissed || missedDays.has(d)).sort().reverse();
  const monthName = month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

  return (
    <>
      <PageHeader title={viewed.isParent ? `${viewed.firstName}'s attendance` : 'Attendance'} subtitle={[data?.student.batch?.name, monthName]} />
      <PageBody>
        <ParentBanner viewed={viewed} what="attendance" />
        <ErrorNote error={error} />
        {isPending ? <Loading /> : data && (
          <>
            <div className="stat-grid stat-grid-compact">
              <div className="card stat-tile"><span>Attendance in {month.toLocaleDateString(undefined, { month: 'long' })}</span><strong>{s.percent === null ? '—' : `${Math.round(s.percent)}%`}</strong></div>
              <div className="card stat-tile"><span>Periods attended</span><strong>{s.attended}<small> / {s.total}</small></strong></div>
              <div className="card stat-tile"><span>Absent</span><strong className={s.absent ? 'low-text' : ''}>{s.absent}</strong></div>
              <div className="card stat-tile"><span>Late · Leave</span><strong>{s.late} · {s.leave}</strong></div>
            </div>
            <div className="two-col attendance-layout">
              <section className="card panel period-panel">
                <div className="panel-head">
                  <h3>Period by period</h3>
                  <label className="check-line"><input type="checkbox" checked={onlyMissed} onChange={(e) => setOnlyMissed(e.target.checked)} />Only days with absences</label>
                </div>
                <div className="chip-legend">
                  <span><i className="pchip-dot present" />Present</span><span><i className="pchip-dot absent" />Absent</span>
                  <span><i className="pchip-dot late" />Late</span><span><i className="pchip-dot leave" />Leave</span>
                  <span className="muted">Hover a period for details</span>
                </div>
                {days.length === 0 ? <Empty title={onlyMissed ? 'No absences this month' : 'No attendance marked this month'} /> : (
                  <div className="day-lines">
                    {days.map((day) => {
                      const list = allRecords.filter((r) => r.day === day).sort((a, b) => (a.period || 0) - (b.period || 0));
                      const attended = list.filter((r) => r.status === 'present' || r.status === 'late').length;
                      const date = fromDayKey(day);
                      return (
                        <div className="day-line" key={day}>
                          <span className="day-label"><strong>{date.getDate()}</strong><small>{date.toLocaleDateString(undefined, { weekday: 'short' })}</small></span>
                          <span className="pchips">
                            {list.map((r, i) => (
                              <span key={i} className={`pchip ${r.status}`}
                                title={`${r.timing ? `${r.timing.label}, ${r.timing.start}` : `Period ${r.period || ''}`} · ${r.subject?.name || 'Class'} · ${LABEL[r.status]}${r.markedBy ? ` · marked by ${r.markedBy}` : ''}`}>
                                {shortName(r.subject)}
                              </span>
                            ))}
                          </span>
                          <span className={attended === list.length ? 'day-score' : 'day-score low-text'}>{attended}/{list.length}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
              <div className="attendance-side">
                <CalendarCard month={month} onMonthChange={setMonth} selectedDate={dayKey()} attendanceByDate={data.calendar} eventsByDate={data.events} loading={isFetching} />
                {data.bySubject.length > 0 && (
                  <div className="card panel">
                    <div className="panel-head"><h3>By subject · {month.toLocaleDateString(undefined, { month: 'long' })}</h3></div>
                    <div className="subject-bars">
                      {data.bySubject.map((x) => (
                        <div className="subject-bar" key={x.subject._id}>
                          <span className="subject-bar-label">{x.subject.name}</span>
                          <span className="subject-bar-track"><span className={x.percent < 75 ? 'low' : ''} style={{ width: `${x.percent ?? 0}%` }} /></span>
                          <strong className={x.percent < 75 ? 'low-text' : ''}>{x.attended}/{x.total}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </PageBody>
    </>
  );
}
