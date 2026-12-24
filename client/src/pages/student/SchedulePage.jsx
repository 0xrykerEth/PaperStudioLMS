import { useQuery } from '@tanstack/react-query';
import PageHeader from '../../components/PageHeader.jsx';
import { PageBody, ErrorNote, Empty, Loading } from '../../components/ui.jsx';
import { useViewedStudent, ParentBanner, NoChildLinked } from '../../hooks/useViewedStudent.jsx';
import { api } from '../../api/client.js';
import RoutineDayView, { TONE_CLASS } from '../../components/RoutineDayView.jsx';
import { DAY_NAMES, DAY_SHORT, isoWeekday } from '../../utils/dates.js';

// /student/schedule and /parent/timetable — the class's weekly routine (read-only)
export default function SchedulePage() {
  const viewed = useViewedStudent();
  const { data, error, isPending } = useQuery({
    queryKey: ['student', viewed.studentId, 'routine'],
    queryFn: () => api(`/students/${viewed.studentId}/routine`),
    enabled: Boolean(viewed.studentId),
  });
  const today = isoWeekday();
  if (viewed.isParent && !viewed.studentId) return <><PageHeader title="Timetable" /><NoChildLinked /></>;

  return (
    <>
      <PageHeader title={viewed.isParent ? `${viewed.firstName}'s timetable` : 'My schedule'} subtitle={[data?.student.batch?.name, 'Weekly timetable']} />
      <PageBody>
        <ParentBanner viewed={viewed} what="timetable" />
        <ErrorNote error={error} />
        {isPending ? <Loading /> : data && (data.slots.length === 0 ? (
          <div className="card"><Empty title="No timetable yet">The school hasn't set up the routine for this class yet.</Empty></div>
        ) : (
          <>
          <RoutineDayView days={data.days} periods={data.periods} slots={data.slots}
            describe={(slot) => ({ title: slot.subject?.name, detail: [slot.teacher, slot.room].filter(Boolean).join(' · '), tone: TONE_CLASS[slot.subject?.tone] || 'lavender' })} />
          <div className="card table-card routine-wrap week-table">
            <table className="routine-grid">
              <thead>
                <tr><th className="period-col">Period</th>{data.days.map((d) => <th key={d} className={d === today ? 'today-col' : ''}><span className="day-long">{DAY_NAMES[d]}</span><span className="day-short">{DAY_SHORT[d]}</span></th>)}</tr>
              </thead>
              <tbody>
                {data.periods.map((p, i) => (
                  <tr key={i}>
                    <th className="period-col"><strong>{p.label}</strong><small>{p.start} – {p.end}</small></th>
                    {data.days.map((day) => {
                      const slot = data.slots.find((s) => s.day === day && s.period === i + 1);
                      return (
                        <td key={day}>
                          {slot
                            ? <div className={`lesson tone-${slot.subject?.tone}${day === today ? ' is-today' : ''}`}><strong>{slot.subject?.name}</strong><small>{[slot.teacher, slot.room].filter(Boolean).join(' · ')}</small></div>
                            : <span className="free">Free</span>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        ))}
      </PageBody>
    </>
  );
}
