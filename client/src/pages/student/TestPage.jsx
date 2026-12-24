import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import PageHeader from '../../components/PageHeader.jsx';
import Icon from '../../components/Icon.jsx';
import { PageBody, Modal, ErrorNote, Loading, SubjectChip } from '../../components/ui.jsx';
import { useViewedStudent, ParentBanner, NoChildLinked } from '../../hooks/useViewedStudent.jsx';
import { api } from '../../api/client.js';
import { shortDateTime } from '../../utils/dates.js';

const clock = (ms) => {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
};

function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), intervalMs); return () => clearInterval(id); }, [intervalMs]);
  return now;
}

// /student/tests/:testId and /parent/tests/:testId
export default function TestPage() {
  const { testId } = useParams();
  const viewed = useViewedStudent();
  const base = viewed.isParent ? '/parent' : '/student';
  const key = ['student', viewed.studentId, 'test', testId];
  const { data, error, isPending, refetch, dataUpdatedAt } = useQuery({
    queryKey: key,
    queryFn: () => api(`/students/${viewed.studentId}/tests/${testId}`),
    enabled: Boolean(viewed.studentId),
    refetchOnWindowFocus: false,
  });
  // Difference between the server's clock and this device's, so timers can't be cheated by changing the PC clock
  const offset = useMemo(() => (data ? new Date(data.serverNow).getTime() - dataUpdatedAt : 0), [data, dataUpdatedAt]);
  if (viewed.isParent && !viewed.studentId) return <><PageHeader title="Test" /><NoChildLinked /></>;

  const t = data?.test;
  return (
    <>
      <PageHeader title={t?.title || 'Online test'} subtitle={t ? [t.subject?.name, `${t.questionCount} questions`, `${t.maxScore} marks`, `${t.durationMinutes} min`] : []} />
      <PageBody>
        <ParentBanner viewed={viewed} what="test" />
        <div className="toolbar"><Link className="button btn-ghost" to={`${base}/assignments`}><Icon name="ArrowLeft" size={13} /> Assignments</Link></div>
        <ErrorNote error={error} />
        {isPending ? <Loading /> : data && (
          data.state === 'in_progress' && data.questions
            ? <TestRunner data={data} offset={offset} studentId={viewed.studentId} testId={testId} queryKey={key} />
            : ['closed', 'missed'].includes(data.state)
              ? <TestReview data={data} />
              : <TestIntro data={data} offset={offset} isParent={viewed.isParent} name={viewed.firstName} studentId={viewed.studentId} testId={testId} onChange={refetch} />
        )}
      </PageBody>
    </>
  );
}

function TestIntro({ data, offset, isParent, name, studentId, testId, onChange }) {
  const t = data.test;
  const now = useNow() + offset;
  const opensIn = new Date(t.opensAt).getTime() - now;
  const queryClient = useQueryClient();
  const start = useMutation({
    mutationFn: () => api(`/students/${studentId}/tests/${testId}/start`, { method: 'POST' }),
    onSuccess: (result) => { queryClient.setQueryData(['student', studentId, 'test', testId], result); queryClient.invalidateQueries({ queryKey: ['student', studentId, 'assignments'] }); },
  });
  useEffect(() => { if (data.state === 'upcoming' && opensIn <= 0) onChange(); }, [data.state, opensIn <= 0]); // eslint-disable-line react-hooks/exhaustive-deps
  const effectiveMinutes = Math.min(t.durationMinutes, Math.max(0, Math.floor((new Date(t.closesAt).getTime() - now) / 60000)));

  return (
    <section className="card test-intro">
      <div className="chip-row"><span className="chip kind-test"><Icon name="ClipboardList" size={10} /> Online test</span>{t.subject && <SubjectChip subject={t.subject} />}{t.teacher && <span className="muted small">{t.teacher}</span>}</div>
      <div className="test-facts">
        <div><span>Questions</span><strong>{t.questionCount}</strong></div>
        <div><span>Total marks</span><strong>{t.maxScore}</strong></div>
        <div><span>Time limit</span><strong>{t.durationMinutes} min</strong></div>
        <div><span>Window</span><strong className="stat-text">{shortDateTime(t.opensAt)} → {shortDateTime(t.closesAt)}</strong></div>
      </div>
      {t.instructions && <p className="assignment-text">{t.instructions}</p>}

      {data.state === 'upcoming' && <div className="notice info">Opens in <strong>{clock(opensIn)}</strong> ({shortDateTime(t.opensAt)}).</div>}
      {data.state === 'submitted' && (
        <div className="notice info"><strong>{isParent ? `${name} has submitted this test.` : 'Submitted ✓'}</strong> Marks and correct answers will be shown after the test closes on {shortDateTime(t.closesAt)}.</div>
      )}
      {data.state === 'in_progress' && isParent && <div className="notice">{name} is taking this test right now.</div>}
      {data.state === 'open' && isParent && <div className="notice">{name} hasn't started yet. It closes {shortDateTime(t.closesAt)}.</div>}
      {data.state === 'open' && !isParent && (
        <>
          <ul className="test-rules">
            <li>You get <strong>{effectiveMinutes < t.durationMinutes ? `${effectiveMinutes} minutes (the test closes soon)` : `${t.durationMinutes} minutes`}</strong> once you press Start. The timer keeps running even if you close this page.</li>
            <li>Your answers save automatically as you go. When time runs out, they're submitted for you.</li>
            <li>Some questions have more than one correct answer: they say <em>"Select all that apply"</em>. You only get the marks if you pick exactly the right ones.</li>
            <li>You can attempt this test <strong>once</strong>. Marks and correct answers appear after it closes.</li>
          </ul>
          <button className="button btn-primary test-start" onClick={() => start.mutate()} disabled={start.isPending}>{start.isPending ? 'Starting…' : 'Start test'}</button>
          <ErrorNote error={start.error} />
        </>
      )}
    </section>
  );
}

function TestRunner({ data, offset, studentId, testId, queryKey }) {
  const queryClient = useQueryClient();
  const questions = data.questions;
  const [answers, setAnswers] = useState(() => Object.fromEntries((data.answers || []).map((a) => [a.question, a.selected])));
  const [index, setIndex] = useState(0);
  const [saveState, setSaveState] = useState('saved');
  const [confirming, setConfirming] = useState(false);
  const autoSubmitted = useRef(false);
  const saveTimer = useRef();
  const now = useNow(500) + offset;
  const remaining = new Date(data.attempt.deadline).getTime() - now;
  const payload = (a) => Object.entries(a).map(([question, selected]) => ({ question, selected }));

  const save = useMutation({
    mutationFn: (a) => api(`/students/${studentId}/tests/${testId}/answers`, { method: 'PUT', body: { answers: payload(a) } }),
    onSuccess: () => setSaveState('saved'),
    onError: () => setSaveState('error'),
  });
  const submit = useMutation({
    mutationFn: ({ auto } = {}) => api(`/students/${studentId}/tests/${testId}/submit`, { method: 'POST', body: { answers: payload(answers), auto } }),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey });
      queryClient.invalidateQueries({ queryKey: ['student', studentId, 'assignments'] });
      queryClient.invalidateQueries({ queryKey: ['student', studentId, 'dashboard'] });
    },
  });

  const setSelected = (q, selected) => {
    const next = { ...answers, [q._id]: selected };
    setAnswers(next);
    setSaveState('saving');
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => save.mutate(next), 600); // autosave shortly after each change
  };
  const choose = (q, optionId) => {
    const current = answers[q._id] || [];
    setSelected(q, q.multiple
      ? (current.includes(optionId) ? current.filter((x) => x !== optionId) : [...current, optionId])
      : (current[0] === optionId ? [] : [optionId]));
  };

  // Time's up: submit whatever is selected (the server also does this if the page was closed)
  useEffect(() => {
    if (remaining <= 0 && !autoSubmitted.current) {
      autoSubmitted.current = true;
      clearTimeout(saveTimer.current);
      submit.mutate({ auto: true });
    }
  }, [remaining <= 0]); // eslint-disable-line react-hooks/exhaustive-deps
  // Warn before closing the tab if the last change hasn't been saved yet
  useEffect(() => {
    const warn = (e) => { if (saveState !== 'saved') { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [saveState]);

  const q = questions[index];
  const answeredCount = questions.filter((x) => (answers[x._id] || []).length).length;
  const low = remaining < 5 * 60000;

  return (
    <div className="runner">
      <div className="card runner-bar">
        <span className={low ? 'timer low' : 'timer'} aria-live="polite"><Icon name="CalendarDays" size={14} /> {clock(remaining)}</span>
        <span className="muted small">{answeredCount} of {questions.length} answered</span>
        <span className={`save-state ${saveState}`}>{saveState === 'saving' ? 'Saving…' : saveState === 'error' ? 'Not saved: check your connection' : 'All answers saved'}</span>
        <span className="toolbar-spacer" />
        <button className="button btn-primary" onClick={() => setConfirming(true)} disabled={submit.isPending}>Submit test</button>
      </div>
      <ErrorNote error={submit.error} />
      <div className="runner-body">
        <nav className="card q-nav" aria-label="Questions">
          {questions.map((x, i) => (
            <button key={x._id} className={`q-dot${i === index ? ' current' : ''}${(answers[x._id] || []).length ? ' answered' : ''}`} onClick={() => setIndex(i)} aria-label={`Question ${i + 1}`}>{i + 1}</button>
          ))}
        </nav>
        <section className="card q-card">
          <div className="q-meta">Question {index + 1} of {questions.length} · {q.marks} mark{q.marks === 1 ? '' : 's'}{q.multiple && <span className="status-pill warn">Select all that apply</span>}</div>
          <p className="q-text">{q.text}</p>
          <div className="q-options" role={q.multiple ? 'group' : 'radiogroup'}>
            {q.options.map((o, k) => {
              const on = (answers[q._id] || []).includes(o._id);
              return (
                <button key={o._id} className={on ? 'q-option on' : 'q-option'} onClick={() => choose(q, o._id)} role={q.multiple ? 'checkbox' : 'radio'} aria-checked={on}>
                  <span className={q.multiple ? 'q-mark box' : 'q-mark'}>{on ? <Icon name="Check" size={12} /> : String.fromCharCode(65 + k)}</span>
                  <span>{o.text}</span>
                </button>
              );
            })}
          </div>
          <div className="q-foot">
            <button className="button btn-ghost" disabled={index === 0} onClick={() => setIndex(index - 1)}><Icon name="ArrowLeft" size={13} /> Previous</button>
            {(answers[q._id] || []).length > 0 && <button className="btn-link" onClick={() => setSelected(q, [])}>Clear answer</button>}
            <span className="toolbar-spacer" />
            {index < questions.length - 1
              ? <button className="button btn-primary" onClick={() => setIndex(index + 1)}>Next <Icon name="ArrowRight" size={13} /></button>
              : <button className="button btn-primary" onClick={() => setConfirming(true)}>Finish</button>}
          </div>
        </section>
      </div>
      {confirming && (
        <Modal title="Submit your test?" onClose={() => setConfirming(false)}
          footer={<><button className="button btn-ghost" onClick={() => setConfirming(false)}>Keep working</button>
            <button className="button btn-primary" disabled={submit.isPending} onClick={() => submit.mutate({})}>{submit.isPending ? 'Submitting…' : 'Submit'}</button></>}>
          <p className="assignment-text">
            You've answered <strong>{answeredCount} of {questions.length}</strong> questions{answeredCount < questions.length ? `. ${questions.length - answeredCount} are unanswered` : ''}.
            You can't change your answers after submitting. Time left: {clock(remaining)}.
          </p>
        </Modal>
      )}
    </div>
  );
}

function TestReview({ data }) {
  const r = data.result;
  const t = data.test;
  const pct = r.score === null ? null : Math.round((r.score / r.maxScore) * 100);
  const right = r.questions.filter((q) => q.right).length;
  return (
    <>
      <section className="card score-card">
        {data.state === 'missed'
          ? <div><span className="eyebrow">NOT ATTEMPTED</span><h3>This test closed on {shortDateTime(t.closesAt)}</h3><p className="page-note">Here are the questions and correct answers for revision.</p></div>
          : (
            <>
              <div className="score-big"><strong>{r.score}</strong><span>/ {r.maxScore}</span></div>
              <div><span className="eyebrow">YOUR SCORE</span><h3>{pct}% · {right} of {r.questions.length} questions right</h3>
                <p className="page-note">{data.attempt?.autoSubmitted ? 'Submitted automatically when time ran out.' : `Submitted ${shortDateTime(data.attempt.submittedAt)}.`}</p></div>
            </>
          )}
      </section>
      <div className="review-list">
        {r.questions.map((q, i) => (
          <article className={`card review-q ${q.right ? 'is-right' : q.answered ? 'is-wrong' : 'is-blank'}`} key={q._id}>
            <div className="q-meta">
              Question {i + 1} · {q.marks} mark{q.marks === 1 ? '' : 's'}{q.multiple && ' · multiple correct'}
              <span className={`status-pill ${q.right ? 'ok' : q.answered ? 'bad' : 'off'}`}>{q.right ? `+${q.marks}` : q.answered ? 'Wrong · 0' : 'Not answered'}</span>
            </div>
            <p className="q-text">{q.text}</p>
            <div className="q-options">
              {q.options.map((o, k) => (
                <div key={o._id} className={`q-option review${o.correct ? ' correct' : ''}${o.selected && !o.correct ? ' wrong' : ''}`}>
                  <span className="q-mark">{o.correct ? <Icon name="Check" size={12} /> : o.selected ? <Icon name="X" size={12} /> : String.fromCharCode(65 + k)}</span>
                  <span>{o.text}</span>
                  <span className="toolbar-spacer" />
                  {o.selected && <span className="small muted">Your answer</span>}
                  {o.correct && <span className="small ok-text">Correct</span>}
                </div>
              ))}
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
