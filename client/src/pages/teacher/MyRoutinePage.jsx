import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import PageHeader from '../../components/PageHeader.jsx';
import { PageBody, ErrorNote, Loading } from '../../components/ui.jsx';
import { api } from '../../api/client.js';
import RoutineDayView, { TONE_CLASS } from '../../components/RoutineDayView.jsx';
import { DAY_NAMES, DAY_SHORT, isoWeekday } from '../../utils/dates.js';

// Read-only weekly timetable for the logged-in teacher
export default function MyRoutinePage() {
  const { data, error, isPending } = useQuery({ queryKey: ['teacher', 'routine'], queryFn: () => api('/teacher/routine') });
  const today = isoWeekday();
  return (
    <>
      <PageHeader title="My routine" subtitle={data ? [`${data.slots.length} periods a week`] : []} />
      <PageBody>
        <ErrorNote error={error} />
        {isPending ? <Loading /> : data && (
          <>
          <RoutineDayView days={data.days} periods={data.periods} slots={data.slots}
            describe={(slot) => ({ title: slot.batch.name, detail: [slot.subject?.name, slot.room].filter(Boolean).join(' · '), tone: TONE_CLASS[slot.subject?.tone] || 'lavender', to: `../classes/${slot.batch._id}` })} />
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
                            ? <Link to={`../classes/${slot.batch._id}`} className={`lesson tone-${slot.subject.tone}`}><strong>{slot.batch.name}</strong><small>{slot.subject.name}{slot.room ? ` · ${slot.room}` : ''}</small></Link>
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
        )}
      </PageBody>
    </>
  );
}
