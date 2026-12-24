import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useOutletContext, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import PageHeader from '../../components/PageHeader.jsx';
import Icon from '../../components/Icon.jsx';
import { PageBody, ErrorNote, Empty, Loading } from '../../components/ui.jsx';
import { api } from '../../api/client.js';
import { dayKey, longDate, shiftDay, fromDayKey } from '../../utils/dates.js';

export const STATUSES = [
  { value: 'present', label: 'Present', short: 'P' },
  { value: 'absent', label: 'Absent', short: 'A' },
  { value: 'late', label: 'Late', short: 'L' },
  { value: 'leave', label: 'Leave', short: 'LV' },
];
const lessonLink = (day, lesson) => `lesson?date=${day}&period=${lesson.period}&batch=${lesson.batch._id}`;
const timeAgo = (iso) => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function MarkSummary({ marks }) {
  return (
    <span className="count-pills">
      <span className="status-pill ok">{marks.present || 0} present</span>
      {marks.absent > 0 && <span className="status-pill bad">{marks.absent} absent</span>}
      {marks.late > 0 && <span className="status-pill warn">{marks.late} late</span>}
      {marks.leave > 0 && <span className="status-pill info">{marks.leave} leave</span>}
    </span>
  );
}

export function useAttendanceDay(day) {
  return useQuery({ queryKey: ['teacher', 'attendance-day', day], queryFn: () => api(`/teacher/attendance/day?date=${day}`) });
}

// /teacher/attendance?date=2026-12-19 — my periods on one date
export default function AttendanceBoard() {
  const [params, setParams] = useSearchParams();
  const today = dayKey();
  const day = params.get('date') || today;
  const setDay = (next) => setParams(next === today ? {} : { date: next });
  const { data, error, isPending } = useAttendanceDay(day);
  const lessons = data?.lessons || [];
  const markedCount = lessons.filter((l) => l.marked).length;

  return (
    <>
      <PageHeader title="Mark attendance" subtitle={[longDate(day), data?.isWorkingDay ? `${markedCount} of ${lessons.length} periods marked` : '']} />
      <PageBody>
        <div className="toolbar">
          <div className="date-stepper">
            <button className="icon-button" onClick={() => setDay(shiftDay(day, -1))} aria-label="Previous day"><Icon name="ArrowLeft" size={14} /></button>
            <input className="input" type="date" value={day} max={today} onChange={(e) => e.target.value && setDay(e.target.value)} />
            <button className="icon-button" onClick={() => setDay(shiftDay(day, 1))} disabled={day >= today} aria-label="Next day"><Icon name="ArrowRight" size={14} /></button>
            {day !== today && <button className="btn-link" onClick={() => setDay(today)}>Today</button>}
          </div>
        </div>
        <ErrorNote error={error} />
        {data && !data.editable && data.isWorkingDay && lessons.length > 0 && <div className="notice">{data.reason} You can still view what was marked.</div>}
        {isPending ? <Loading /> : !data ? null : !data.isWorkingDay ? (
          <div className="card"><Empty title={`No school on ${fromDayKey(day).toLocaleDateString(undefined, { weekday: 'long' })}`} /></div>
        ) : lessons.length === 0 ? (
          <div className="card"><Empty title="You have no periods on this day">Your periods come from the routine the principal sets.</Empty></div>
        ) : (
          <div className="card lesson-board">
            {lessons.map((lesson) => (
              <div className={lesson.marked ? 'lesson-row marked' : 'lesson-row'} key={`${lesson.batch._id}-${lesson.period}`}>
                <span className="today-time"><strong>{lesson.timing?.start}</strong><small>{lesson.timing?.label}</small></span>
                <span className={`lesson tone-${lesson.subject.tone}`}><strong>{lesson.batch.name}</strong><small>{lesson.subject.name} · {lesson.students} students{lesson.room ? ` · ${lesson.room}` : ''}</small></span>
                <span className="lesson-state">
                  {lesson.marked
                    ? <><MarkSummary marks={lesson.marks} /><small>Marked {timeAgo(lesson.markedAt)}{lesson.markedByOther ? ' by another teacher' : ''}</small></>
                    : <span className="status-pill off">Not marked</span>}
                </span>
                <Link className={lesson.marked || !data.editable ? 'button btn-ghost' : 'button btn-primary'} to={lessonLink(day, lesson)}>
                  {!data.editable ? 'View' : lesson.marked ? 'Edit' : 'Mark'}
                </Link>
              </div>
            ))}
          </div>
        )}
      </PageBody>
    </>
  );
}

// /teacher/attendance/lesson?date=…&period=…&batch=… — the roster for one period
export function MarkLessonPage() {
  const [params] = useSearchParams();
  const day = params.get('date');
  const period = params.get('period');
  const batch = params.get('batch');
  const navigate = useNavigate();
  const { open } = useOutletContext();
  const queryClient = useQueryClient();
  const backTo = `/teacher/attendance${day === dayKey() ? '' : `?date=${day}`}`;

  const { data, error, isPending } = useQuery({
    queryKey: ['teacher', 'attendance-lesson', day, period, batch],
    queryFn: () => api(`/teacher/attendance/lesson?date=${day}&period=${period}&batch=${batch}`),
    retry: false,
  });
  const [statuses, setStatuses] = useState({});
  const [dirty, setDirty] = useState(false);
  // Unmarked students start as Present, so the teacher only taps the exceptions.
  useEffect(() => {
    if (data) {
      setStatuses(Object.fromEntries(data.students.map((s) => [s._id, s.status || 'present'])));
      setDirty(!data.marked && data.students.length > 0);
    }
  }, [data]);

  const set = (studentId, status) => { setStatuses((current) => ({ ...current, [studentId]: status })); setDirty(true); };
  const allPresent = () => { setStatuses(Object.fromEntries(Object.keys(statuses).map((id) => [id, 'present']))); setDirty(true); };
  const counts = useMemo(() => {
    const c = {};
    Object.values(statuses).forEach((s) => { c[s] = (c[s] || 0) + 1; });
    return c;
  }, [statuses]);

  const save = useMutation({
    mutationFn: () => api('/teacher/attendance/lesson', {
      method: 'PUT',
      body: { date: day, period: Number(period), batch, records: Object.entries(statuses).map(([student, status]) => ({ student, status })) },
    }),
    onSuccess: ({ summary }) => {
      queryClient.invalidateQueries({ queryKey: ['teacher'] });
      open(`Attendance saved · ${summary.present || 0} present${summary.absent ? `, ${summary.absent} absent` : ''}`);
      navigate(backTo);
    },
  });

  const editable = data?.editable;
  return (
    <>
      <PageHeader
        title={data ? `${data.batch.name} · ${data.subject.name}` : 'Mark attendance'}
        subtitle={data ? [`${data.timing?.label || `Period ${period}`}${data.timing ? `, ${data.timing.start} – ${data.timing.end}` : ''}`, longDate(day)] : []}
      />
      <PageBody>
        <div className="toolbar">
          <Link className="button btn-ghost" to={backTo}><Icon name="ArrowLeft" size={13} /> All periods</Link>
          {data && <MarkSummary marks={counts} />}
          <span className="toolbar-spacer" />
          {editable && <button className="button btn-ghost" onClick={allPresent}>Mark all present</button>}
          {editable && (
            <button className="button btn-primary" onClick={() => save.mutate()} disabled={save.isPending || !data?.students.length || (!dirty && data?.marked)}>
              {save.isPending ? 'Saving…' : data?.marked ? (dirty ? 'Save changes' : 'Saved') : 'Save attendance'}
            </button>
          )}
        </div>
        <ErrorNote error={error || save.error} />
        {data && !editable && <div className="notice">{data.reason}</div>}
        {data?.marked && editable && <div className="notice info">Already marked{data.markedBy ? ` by ${data.markedBy}` : ''} on {timeAgo(data.markedAt)}. Any changes you save replace it.</div>}
        {data && !data.marked && editable && data.students.length > 0 && <div className="notice info">Everyone starts as Present. Tap the students who are absent, late or on leave, then save.</div>}
        {isPending ? <Loading /> : data && (
          <div className="card table-card">
            {data.students.length === 0 ? <Empty title="No students in this class yet">The principal adds students on their Students page.</Empty> : (
              <div className="roster">
                {data.students.map((s) => (
                  <div className={`roster-row is-${statuses[s._id]}`} key={s._id}>
                    <span className="roster-roll">{s.rollNumber || '—'}</span>
                    <span className="roster-name">{s.name}{!s.status && data.marked && <small>not marked before</small>}</span>
                    <div className="status-buttons" role="group" aria-label={`Attendance for ${s.name}`}>
                      {STATUSES.map((st) => (
                        <button key={st.value} className={statuses[s._id] === st.value ? `st st-${st.value} on` : `st st-${st.value}`}
                          disabled={!editable} onClick={() => set(s._id, st.value)} aria-pressed={statuses[s._id] === st.value} title={st.label}>
                          <span className="st-long">{st.label}</span><span className="st-short">{st.short}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </PageBody>
    </>
  );
}
