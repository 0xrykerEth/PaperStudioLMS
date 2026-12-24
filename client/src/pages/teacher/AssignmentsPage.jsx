import { useState } from 'react';
import { Link, useOutletContext, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import PageHeader from '../../components/PageHeader.jsx';
import Icon from '../../components/Icon.jsx';
import QuestionBuilder, { blankQuestion } from '../../components/QuestionBuilder.jsx';
import { PageBody, Modal, Field, ErrorNote, Empty, Loading, SubjectChip } from '../../components/ui.jsx';
import { api } from '../../api/client.js';
import { dayKey, shiftDay, dueLabel, shortDate, shortDateTime, longDate } from '../../utils/dates.js';

function statusOf(a, today) {
  const now = new Date();
  if (a.kind === 'test') {
    if (new Date(a.test.opensAt) > now) return { text: `Opens ${shortDateTime(a.test.opensAt)}`, tone: 'off' };
    if (new Date(a.dueAt) <= now) return { text: 'Closed', tone: 'off' };
    return { text: `Open · closes ${shortDateTime(a.dueAt)}`, tone: 'ok' };
  }
  if (a.assignedOn > today) return { text: `Scheduled for ${shortDate(a.assignedOn)}`, tone: 'off' };
  if (new Date(a.dueAt) < now) return { text: 'Closed', tone: 'off' };
  const due = dueLabel(a.dueAt);
  return { text: `Open · ${due.text.toLowerCase()}`, tone: due.tone === 'info' ? 'ok' : due.tone };
}

// /teacher/assignments
export default function TeacherAssignmentsPage() {
  const [params, setParams] = useSearchParams();
  const classId = params.get('class') || '';
  const [editing, setEditing] = useState(null); // null | { kind } (new) | assignment
  const today = dayKey();
  const classes = useQuery({ queryKey: ['teacher', 'classes'], queryFn: () => api('/teacher/classes') });
  const list = useQuery({
    queryKey: ['teacher', 'assignments', classId],
    queryFn: () => api(`/teacher/assignments${classId ? `?batch=${classId}` : ''}`),
  });
  const myClasses = classes.data?.classes || [];
  const assignments = list.data?.assignments || [];
  const openCount = assignments.filter((a) => statusOf(a, today).tone === 'ok').length;

  return (
    <>
      <PageHeader title="Assignments" subtitle={[`${assignments.length} total`, openCount ? `${openCount} open` : '']} />
      <PageBody>
        <div className="toolbar">
          <select className="input select" value={classId} onChange={(e) => setParams(e.target.value ? { class: e.target.value } : {})} aria-label="Class">
            <option value="">All my classes</option>
            {myClasses.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
          </select>
          <span className="toolbar-spacer" />
          <button className="button btn-ghost" onClick={() => setEditing({ kind: 'link' })} disabled={!myClasses.length}>New homework</button>
          <button className="button btn-primary" onClick={() => setEditing({ kind: 'test' })} disabled={!myClasses.length}>New online test</button>
        </div>
        <ErrorNote error={list.error || classes.error} />
        {classes.data && !myClasses.length ? (
          <div className="card"><Empty title="No classes assigned yet">You can set assignments once the principal adds you to a class in the routine.</Empty></div>
        ) : list.isPending ? <Loading /> : assignments.length === 0 ? (
          <div className="card"><Empty title="No assignments yet">Create homework with links, or an online test that marks itself.</Empty></div>
        ) : (
          <div className="assignment-list">
            {assignments.map((a) => {
              const status = statusOf(a, today);
              const isTest = a.kind === 'test';
              return (
                <article className="card assignment-card" key={a._id}>
                  <div className="assignment-top">
                    <span className="chip-row">
                      {isTest && <span className="chip kind-test"><Icon name="ClipboardList" size={10} /> Online test</span>}
                      <span className="chip">{a.batch?.name}</span>{a.subject && <SubjectChip subject={a.subject} />}
                    </span>
                    <span className={`status-pill ${status.tone}`}>{status.text}</span>
                  </div>
                  <h3>{a.title}</h3>
                  {a.instructions && <p className="assignment-text">{a.instructions}</p>}
                  {!isTest && <LinkList links={a.links} />}
                  <div className="assignment-foot">
                    <span>
                      {isTest
                        ? `${a.test.questionCount} questions · ${a.test.durationMinutes} min · ${a.maxMarks} marks · ${shortDateTime(a.test.opensAt)} → ${shortDateTime(a.dueAt)}`
                        : `Assigned ${shortDate(a.assignedOn)} · Due ${shortDateTime(a.dueAt)}${a.maxMarks ? ` · ${a.maxMarks} marks` : ''}`}
                    </span>
                    <span className="toolbar-spacer" />
                    {isTest && <Link className="button btn-ghost btn-small" to={`${a._id}/results`}>Results{a.attempts ? ` · ${a.attempts} attempted` : ''}</Link>}
                    <button className="btn-link" onClick={() => setEditing(a)}>Edit</button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </PageBody>
      {editing && <AssignmentForm assignment={editing._id ? editing : null} kind={editing.kind} classes={myClasses} defaultClass={classId} onClose={() => setEditing(null)} />}
    </>
  );
}

const hostOf = (url) => {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return 'Open link'; }
};

export function LinkList({ links }) {
  const valid = (links || []).filter((l) => /^https?:\/\//i.test(l?.url || ''));
  if (!valid.length) return null;
  return (
    <div className="link-list">
      {valid.map((l, i) => (
        <a key={`${l.url}-${i}`} className="link-button" href={l.url} target="_blank" rel="noopener noreferrer">
          <Icon name="ArrowRight" size={12} />{l.label || hostOf(l.url)}
        </a>
      ))}
    </div>
  );
}

const pad = (n) => String(n).padStart(2, '0');
const toLocalInput = (value) => {
  const d = new Date(value);
  return `${dayKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
// Next full hour, e.g. "2026-12-19T15:00"
const nextHour = () => { const d = new Date(); d.setHours(d.getHours() + 1, 0, 0, 0); return toLocalInput(d); };

function AssignmentForm({ assignment, kind: initialKind, classes, defaultClass, onClose }) {
  const isNew = !assignment;
  const { open } = useOutletContext();
  const queryClient = useQueryClient();
  const today = dayKey();
  const locked = Boolean(assignment?.attempts); // students have started this test
  const firstClass = classes.find((c) => c._id === (assignment?.batch?._id || defaultClass)) || classes[0];
  const [form, setForm] = useState(() => ({
    kind: assignment?.kind || initialKind || 'link',
    batch: firstClass?._id || '',
    subject: assignment?.subject?._id || (firstClass?.subjects.length === 1 ? firstClass.subjects[0]._id : ''),
    title: assignment?.title || '',
    instructions: assignment?.instructions || '',
    links: assignment?.links?.length ? assignment.links.map((l) => ({ label: l.label || '', url: l.url })) : [{ label: '', url: '' }],
    assignedOn: assignment?.assignedOn || today,
    dueAt: assignment ? toLocalInput(assignment.dueAt) : (initialKind === 'test' ? `${shiftDay(today, 2)}T18:00` : `${shiftDay(today, 7)}T18:00`),
    maxMarks: assignment?.kind === 'link' ? assignment?.maxMarks ?? '' : '',
    test: assignment?.test
      ? { ...assignment.test, opensAt: toLocalInput(assignment.test.opensAt) }
      : { opensAt: nextHour(), durationMinutes: 30, shuffle: false, questions: [blankQuestion()] },
  }));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const cls = classes.find((c) => c._id === form.batch);
  const isTest = form.kind === 'test';
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const setTest = (patch) => setForm({ ...form, test: { ...form.test, ...patch } });
  const setClass = (e) => {
    const next = classes.find((c) => c._id === e.target.value);
    const keepSubject = next?.subjects.some((s) => s._id === form.subject);
    setForm({ ...form, batch: e.target.value, subject: keepSubject ? form.subject : next?.subjects.length === 1 ? next.subjects[0]._id : '' });
  };
  const setLink = (i, key, value) => setForm({ ...form, links: form.links.map((l, j) => (j === i ? { ...l, [key]: value } : l)) });

  const done = (message) => { queryClient.invalidateQueries({ queryKey: ['teacher', 'assignments'] }); open(message); onClose(); };
  const save = useMutation({
    mutationFn: () => api(isNew ? '/teacher/assignments' : `/teacher/assignments/${assignment._id}`, { method: isNew ? 'POST' : 'PATCH', body: form }),
    onSuccess: () => {
      if (!isNew) return done('Saved');
      if (isTest) return done(`Test created for ${cls?.name}: opens ${shortDateTime(form.test.opensAt)}`);
      return done(form.assignedOn > today ? `Scheduled: students see it from ${longDate(form.assignedOn)}` : `Shared with ${cls?.name}`);
    },
  });
  const remove = useMutation({
    mutationFn: () => api(`/teacher/assignments/${assignment._id}`, { method: 'DELETE' }),
    onSuccess: () => done('Deleted'),
  });

  return (
    <Modal title={isNew ? (isTest ? 'New online test' : 'New homework') : `Edit ${isTest ? 'test' : 'homework'}`}
      subtitle={cls ? `For ${cls.name}` : undefined} onClose={onClose} wide
      footer={<>
        {!isNew && (confirmDelete
          ? <><span className="field-hint">{locked ? 'This also deletes every student\'s answers.' : 'Delete for everyone?'}</span><button className="button btn-danger-solid" disabled={remove.isPending} onClick={() => remove.mutate()}>Yes, delete</button></>
          : <button className="button btn-danger" onClick={() => setConfirmDelete(true)}>Delete</button>)}
        <span className="toolbar-spacer" />
        <button className="button btn-ghost" onClick={onClose}>Cancel</button>
        <button className="button btn-primary" disabled={save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Saving…' : isNew ? (isTest ? 'Create test' : 'Share homework') : 'Save changes'}</button>
      </>}>
      {isNew && (
        <div className="segmented kind-switch">
          <button type="button" className={!isTest ? 'on' : ''} onClick={() => setForm({ ...form, kind: 'link' })}>Homework with links</button>
          <button type="button" className={isTest ? 'on' : ''} onClick={() => setForm({ ...form, kind: 'test', dueAt: form.dueAt })}>Online test (auto-marked)</button>
        </div>
      )}
      {locked && <div className="notice">{assignment.attempts} student{assignment.attempts === 1 ? ' has' : 's have'} started this test, so questions, time limit and opening time are locked. You can still change the title, instructions and closing time.</div>}
      <form className="form-grid" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <Field label="Title"><input className="input" value={form.title} onChange={set('title')} placeholder={isTest ? 'Unit 3 quiz' : 'Chapter 4 practice questions'} autoFocus /></Field>
        <Field label="Class & section">
          <select className="input select" value={form.batch} onChange={setClass} disabled={locked}>
            {classes.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="Subject">
          <select className="input select" value={form.subject} onChange={set('subject')} disabled={locked}>
            {(cls?.subjects.length || 0) > 1 && <option value="">Choose a subject</option>}
            {(cls?.subjects || []).map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
          </select>
        </Field>
        {isTest ? (
          <>
            <Field label="Opens at" hint="Students can start from this time.">
              <input className="input" type="datetime-local" value={form.test.opensAt} disabled={locked} onChange={(e) => setTest({ opensAt: e.target.value })} />
            </Field>
            <Field label="Closes at" hint="No one can start or submit after this. Results appear then.">
              <input className="input" type="datetime-local" value={form.dueAt} min={form.test.opensAt} onChange={set('dueAt')} />
            </Field>
            <Field label="Time limit (minutes)" hint="Starts when each student begins; ends early if the test closes first.">
              <input className="input input-short" type="number" min="1" max="600" value={form.test.durationMinutes} disabled={locked} onChange={(e) => setTest({ durationMinutes: e.target.value })} />
            </Field>
            <label className="check-line">
              <input type="checkbox" checked={form.test.shuffle} disabled={locked} onChange={(e) => setTest({ shuffle: e.target.checked })} />
              Shuffle question order for each student
            </label>
          </>
        ) : (
          <>
            <Field label="Assign on" hint={form.assignedOn > today ? 'Students will only see it from this date.' : undefined}>
              <input className="input" type="date" value={form.assignedOn} onChange={set('assignedOn')} />
            </Field>
            <Field label="Due"><input className="input" type="datetime-local" value={form.dueAt} min={`${form.assignedOn}T00:00`} onChange={set('dueAt')} /></Field>
          </>
        )}
        <Field label="Instructions (optional)">
          <textarea className="input textarea" rows={2} value={form.instructions} onChange={set('instructions')}
            placeholder={isTest ? 'Syllabus covered, rules, calculator allowed…' : 'What should students do? How should they submit?'} />
        </Field>
        {!isTest && (
          <>
            <div className="field field-full">
              <span className="field-label">Links (worksheet, Google Drive, form, video…)</span>
              {form.links.map((l, i) => (
                <div className="link-row" key={i}>
                  <input className="input" value={l.url} onChange={(e) => setLink(i, 'url', e.target.value)} placeholder="https://drive.google.com/…" />
                  <input className="input link-label" value={l.label} onChange={(e) => setLink(i, 'label', e.target.value)} placeholder="Label (optional)" />
                  {form.links.length > 1 && <button type="button" className="icon-button" aria-label="Remove link" onClick={() => setForm({ ...form, links: form.links.filter((_, j) => j !== i) })}><Icon name="X" size={12} /></button>}
                </div>
              ))}
              {form.links.length < 5 && <button type="button" className="btn-link link-add" onClick={() => setForm({ ...form, links: [...form.links, { label: '', url: '' }] })}>+ Add another link</button>}
            </div>
            <Field label="Marks (optional)"><input className="input input-short" type="number" min="1" value={form.maxMarks} onChange={set('maxMarks')} placeholder="20" /></Field>
          </>
        )}
        {isTest && (
          <div className="field-full">
            <QuestionBuilder questions={form.test.questions} onChange={(questions) => setTest({ questions })} locked={locked} />
          </div>
        )}
        <button hidden />
      </form>
      <ErrorNote error={save.error || remove.error} />
    </Modal>
  );
}
