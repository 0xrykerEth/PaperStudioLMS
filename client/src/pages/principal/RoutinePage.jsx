import { useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import PageHeader from '../../components/PageHeader.jsx';
import Icon from '../../components/Icon.jsx';
import { PageBody, Modal, Field, ErrorNote, Empty, Loading } from '../../components/ui.jsx';
import { api } from '../../api/client.js';
import { DAY_NAMES, DAY_SHORT } from '../../utils/dates.js';

export default function RoutinePage() {
  const [view, setView] = useState('class'); // 'class' | 'teacher'
  const [classId, setClassId] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [editing, setEditing] = useState(null); // { day, period, slot }
  const [editingTimes, setEditingTimes] = useState(false);
  const [clearing, setClearing] = useState(false);

  const classes = useQuery({ queryKey: ['principal', 'classes'], queryFn: () => api('/principal/classes') });
  const teachers = useQuery({ queryKey: ['principal', 'teachers'], queryFn: () => api('/principal/teachers') });
  const subjects = useQuery({ queryKey: ['principal', 'subjects'], queryFn: () => api('/principal/subjects') });
  const activeTeachers = (teachers.data?.teachers || []).filter((t) => t.active);

  // Pick the first class / teacher automatically
  useEffect(() => { if (!classId && classes.data?.classes.length) setClassId(classes.data.classes[0]._id); }, [classes.data, classId]);
  useEffect(() => { if (!teacherId && activeTeachers.length) setTeacherId(activeTeachers[0]._id); }, [activeTeachers, teacherId]);

  const filter = view === 'class' ? (classId && `batch=${classId}`) : (teacherId && `teacher=${teacherId}`);
  const routine = useQuery({
    queryKey: ['principal', 'routine', filter],
    queryFn: () => api(`/principal/routine?${filter}`),
    enabled: Boolean(filter),
  });

  const selectedClass = classes.data?.classes.find((c) => c._id === classId);
  const selectedTeacher = activeTeachers.find((t) => t._id === teacherId);
  const settings = routine.data;
  const slotAt = (day, period) => settings?.slots.find((s) => s.day === day && s.period === period);
  const noClasses = classes.data && classes.data.classes.length === 0;

  return (
    <>
      <PageHeader title="Routine" subtitle={['Weekly timetable', view === 'class' ? selectedClass?.name : selectedTeacher?.name]} />
      <PageBody>
        <div className="toolbar">
          <div className="segmented" role="tablist">
            <button className={view === 'class' ? 'on' : ''} onClick={() => setView('class')}>By class</button>
            <button className={view === 'teacher' ? 'on' : ''} onClick={() => setView('teacher')}>By teacher</button>
          </div>
          {view === 'class' ? (
            <select className="input select" value={classId} onChange={(e) => setClassId(e.target.value)} aria-label="Class">
              {(classes.data?.classes || []).map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
            </select>
          ) : (
            <select className="input select" value={teacherId} onChange={(e) => setTeacherId(e.target.value)} aria-label="Teacher">
              {activeTeachers.map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}
            </select>
          )}
          <span className="toolbar-spacer" />
          <button className="button btn-ghost" onClick={() => setEditingTimes(true)} disabled={!settings}>Period timings</button>
          <button className="button btn-danger" onClick={() => setClearing(true)} disabled={!settings}>Clear routine</button>
        </div>

        <ErrorNote error={routine.error || classes.error} />
        {noClasses ? (
          <div className="card"><Empty title="No classes yet">Create classes and sections first on <Link to="../classes">Classes &amp; subjects</Link>.</Empty></div>
        ) : !settings ? <Loading /> : (
          <div className="card table-card routine-wrap">
            <table className="routine-grid">
              <thead>
                <tr><th className="period-col">Period</th>{settings.days.map((d) => <th key={d}><span className="day-long">{DAY_NAMES[d]}</span><span className="day-short">{DAY_SHORT[d]}</span></th>)}</tr>
              </thead>
              <tbody>
                {settings.periods.map((p, i) => {
                  const period = i + 1;
                  return (
                    <tr key={period}>
                      <th className="period-col"><strong>{p.label}</strong><small>{p.start} – {p.end}</small></th>
                      {settings.days.map((day) => {
                        const slot = slotAt(day, period);
                        if (view === 'teacher') {
                          return <td key={day}>{slot ? <div className={`lesson tone-${slot.subject.tone}`}><strong>{slot.batch.name}</strong><small>{slot.subject.name}{slot.room ? ` · ${slot.room}` : ''}</small></div> : <span className="free">Free</span>}</td>;
                        }
                        return (
                          <td key={day}>
                            <button className={slot ? `lesson tone-${slot.subject.tone}` : 'lesson empty-lesson'} onClick={() => setEditing({ day, period, slot })}>
                              {slot ? <><strong>{slot.subject.name}</strong><small>{slot.teacher.name}{slot.room ? ` · ${slot.room}` : ''}</small></> : <span>+ Assign</span>}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {view === 'class' && settings && <p className="page-note">Click any period to choose the subject and teacher. A teacher can't be in two classes in the same period.</p>}
      </PageBody>

      {editing && selectedClass && (
        <AssignLesson
          cls={selectedClass} {...editing} settings={settings}
          subjects={subjects.data?.subjects || []} teachers={activeTeachers}
          onClose={() => setEditing(null)}
        />
      )}
      {editingTimes && settings && <PeriodTimings settings={settings} onClose={() => setEditingTimes(false)} />}
      {clearing && <ClearRoutine cls={view === 'class' ? selectedClass : null} onClose={() => setClearing(false)} />}
    </>
  );
}

function AssignLesson({ cls, day, period, slot, settings, subjects, teachers, onClose }) {
  const { open } = useOutletContext();
  const queryClient = useQueryClient();
  const [subject, setSubject] = useState(slot?.subject._id || '');
  const [teacher, setTeacher] = useState(slot?.teacher._id || '');
  const [room, setRoom] = useState(slot?.room || '');
  const busy = useQuery({
    queryKey: ['principal', 'busy', day, period],
    queryFn: () => api(`/principal/routine/busy?day=${day}&period=${period}`),
  });

  // Teachers who teach the chosen subject; mark the ones already busy elsewhere this period.
  const busyElsewhere = new Map((busy.data?.busy || []).filter((b) => b.batch !== cls._id).map((b) => [b.teacher, b.batchName]));
  const qualified = teachers.filter((t) => t.subjects.some((s) => s._id === subject));
  useEffect(() => {
    if (subject && teacher && !qualified.some((t) => t._id === teacher)) setTeacher('');
  }, [subject]); // eslint-disable-line react-hooks/exhaustive-deps

  const done = (message) => { queryClient.invalidateQueries({ queryKey: ['principal'] }); open(message); onClose(); };
  const save = useMutation({
    mutationFn: () => api('/principal/routine/slot', { method: 'PUT', body: { batch: cls._id, day, period, subject, teacher, room } }),
    onSuccess: () => done('Routine updated'),
  });
  const remove = useMutation({
    mutationFn: () => api(`/principal/routine/slot/${slot._id}`, { method: 'DELETE' }),
    onSuccess: () => done('Period cleared'),
  });
  const p = settings.periods[period - 1];

  return (
    <Modal title={`${cls.name} · ${DAY_NAMES[day]}`} subtitle={`${p.label}, ${p.start} – ${p.end}`} onClose={onClose}
      footer={<>
        {slot && <button className="button btn-danger" disabled={remove.isPending} onClick={() => remove.mutate()}>Clear period</button>}
        <span className="toolbar-spacer" />
        <button className="button btn-ghost" onClick={onClose}>Cancel</button>
        <button className="button btn-primary" disabled={!subject || !teacher || save.isPending} onClick={() => save.mutate()}>Save</button>
      </>}>
      <div className="form-grid">
        <Field label="Subject">
          <select className="input select" value={subject} onChange={(e) => setSubject(e.target.value)} autoFocus>
            <option value="">Choose a subject</option>
            {subjects.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
          </select>
        </Field>
        <Field label="Teacher" hint={subject && !qualified.length ? 'No teacher teaches this subject yet. Add it to a teacher on the Teachers page.' : undefined}>
          <select className="input select" value={teacher} onChange={(e) => setTeacher(e.target.value)} disabled={!subject}>
            <option value="">{subject ? 'Choose a teacher' : 'Choose a subject first'}</option>
            {qualified.map((t) => {
              const elsewhere = busyElsewhere.get(t._id);
              return <option key={t._id} value={t._id} disabled={Boolean(elsewhere)}>{t.name}{elsewhere ? ` — busy with ${elsewhere}` : ''}</option>;
            })}
          </select>
        </Field>
        <Field label="Room (optional)"><input className="input" value={room} onChange={(e) => setRoom(e.target.value)} placeholder="Room 101" /></Field>
      </div>
      <ErrorNote error={save.error || remove.error} />
    </Modal>
  );
}

function PeriodTimings({ settings, onClose }) {
  const { open } = useOutletContext();
  const queryClient = useQueryClient();
  const [days, setDays] = useState(settings.days);
  const [periods, setPeriods] = useState(settings.periods.map((p) => ({ ...p })));
  const update = (i, key, value) => setPeriods(periods.map((p, j) => (j === i ? { ...p, [key]: value } : p)));
  const addPeriod = () => {
    const last = periods[periods.length - 1];
    setPeriods([...periods, { label: `Period ${periods.length + 1}`, start: last?.end || '08:00', end: last ? addMinutes(last.end, 40) : '08:40' }]);
  };
  const save = useMutation({
    mutationFn: () => api('/principal/routine/settings', { method: 'PUT', body: { days, periods } }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['principal'] }); open('Period timings saved'); onClose(); },
  });

  return (
    <Modal title="Period timings" subtitle="These apply to every class." onClose={onClose} wide
      footer={<><button className="button btn-ghost" onClick={onClose}>Cancel</button>
        <button className="button btn-primary" disabled={save.isPending} onClick={() => save.mutate()}>Save timings</button></>}>
      <div className="field">
        <span className="field-label">Working days</span>
        <div className="chip-row">
          {[1, 2, 3, 4, 5, 6, 7].map((d) => (
            <button type="button" key={d} className={days.includes(d) ? 'chip chip-toggle tone-purple on' : 'chip chip-toggle'}
              onClick={() => setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort())}>{DAY_SHORT[d]}</button>
          ))}
        </div>
      </div>
      <table className="data-table compact">
        <thead><tr><th>Name</th><th>Starts</th><th>Ends</th><th /></tr></thead>
        <tbody>
          {periods.map((p, i) => (
            <tr key={i}>
              <td><input className="input" value={p.label} onChange={(e) => update(i, 'label', e.target.value)} /></td>
              <td><input className="input" type="time" value={p.start} onChange={(e) => update(i, 'start', e.target.value)} /></td>
              <td><input className="input" type="time" value={p.end} onChange={(e) => update(i, 'end', e.target.value)} /></td>
              <td>{i === periods.length - 1 && periods.length > 1 && <button className="btn-link" onClick={() => setPeriods(periods.slice(0, -1))}>Remove</button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <button className="button btn-ghost" onClick={addPeriod}>Add period</button>
      <p className="field-hint">Breaks are simply the gaps between periods (e.g. Period 4 ends 10:40, Period 5 starts 11:00).</p>
      <ErrorNote error={save.error} />
    </Modal>
  );
}

const CONFIRM_WORD = 'CLEAR';

function ClearRoutine({ cls, onClose }) {
  const { open } = useOutletContext();
  const queryClient = useQueryClient();
  const [scope, setScope] = useState(cls ? 'class' : 'all');
  const [typed, setTyped] = useState('');
  const clear = useMutation({
    mutationFn: () => api(scope === 'all' ? '/principal/routine?all=true' : `/principal/routine?batch=${cls._id}`, { method: 'DELETE' }),
    onSuccess: ({ deleted = 0 }) => {
      queryClient.invalidateQueries({ queryKey: ['principal'] });
      const where = scope === 'all' ? 'the whole school' : cls.name;
      open(deleted ? `Cleared ${deleted} period${deleted === 1 ? '' : 's'} from ${where}` : `The routine for ${where} was already empty`);
      onClose();
    },
  });
  const ready = scope === 'class' || typed.trim().toUpperCase() === CONFIRM_WORD;

  return (
    <Modal title="Clear routine" subtitle="Removes lessons from the timetable. This can't be undone." onClose={onClose}
      footer={<>
        <button className="button btn-ghost" onClick={onClose}>Cancel</button>
        <button className="button btn-danger-solid" disabled={!ready || clear.isPending} onClick={() => clear.mutate()}>
          {clear.isPending ? 'Clearing…' : scope === 'all' ? 'Clear entire routine' : `Clear ${cls.name}`}
        </button>
      </>}>
      <div className="choice-list">
        {cls && (
          <label className={scope === 'class' ? 'choice on' : 'choice'}>
            <input type="radio" name="scope" checked={scope === 'class'} onChange={() => setScope('class')} />
            <span><strong>Only {cls.name}</strong><small>Empties this section's timetable. Other classes stay as they are.</small></span>
          </label>
        )}
        <label className={scope === 'all' ? 'choice on' : 'choice'}>
          <input type="radio" name="scope" checked={scope === 'all'} onChange={() => setScope('all')} />
          <span><strong>Entire school</strong><small>Empties every class's timetable so you can build it again from scratch.</small></span>
        </label>
      </div>
      <p className="field-hint">
        Teachers, students, classes, subjects and period timings are kept. Until they're put back in the routine,
        teachers won't see the students of the classes you clear.
      </p>
      {scope === 'all' && (
        <Field label={`Type ${CONFIRM_WORD} to confirm`}>
          <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={CONFIRM_WORD} autoFocus />
        </Field>
      )}
      <ErrorNote error={clear.error} />
    </Modal>
  );
}

function addMinutes(hhmm, minutes) {
  const [h, m] = hhmm.split(':').map(Number);
  const total = Math.min(h * 60 + m + minutes, 23 * 60 + 59);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}
