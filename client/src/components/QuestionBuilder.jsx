import Icon from './Icon.jsx';

export const blankQuestion = () => ({ text: '', options: ['', '', '', ''], correct: [], marks: 1 });

// Edits [{ text, options: [string], correct: [index], marks }]. Tick one box for single-answer
// questions, or several for "select all that apply".
export default function QuestionBuilder({ questions, onChange, locked }) {
  const update = (i, patch) => onChange(questions.map((q, j) => (j === i ? { ...q, ...patch } : q)));
  const remove = (i) => onChange(questions.filter((_, j) => j !== i));
  const duplicate = (i) => onChange([...questions.slice(0, i + 1), JSON.parse(JSON.stringify(questions[i])), ...questions.slice(i + 1)]);
  const move = (i, d) => { const next = [...questions]; const [q] = next.splice(i, 1); next.splice(i + d, 0, q); onChange(next); };
  const total = questions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);

  return (
    <div className="qb">
      <div className="qb-head">
        <span className="field-label">Questions</span>
        <span className="muted small">{questions.length} question{questions.length === 1 ? '' : 's'} · {total} marks · tick the correct option(s)</span>
      </div>
      {questions.map((q, i) => {
        const toggleCorrect = (k) => update(i, { correct: q.correct.includes(k) ? q.correct.filter((c) => c !== k) : [...q.correct, k].sort() });
        const setOption = (k, value) => update(i, { options: q.options.map((o, j) => (j === k ? value : o)) });
        const removeOption = (k) => update(i, {
          options: q.options.filter((_, j) => j !== k),
          correct: q.correct.filter((c) => c !== k).map((c) => (c > k ? c - 1 : c)),
        });
        return (
          <fieldset className="qb-question" key={i} disabled={locked}>
            <div className="qb-q-head">
              <span className="chapter-num">{i + 1}</span>
              <textarea className="input textarea" rows={2} value={q.text} placeholder="Type the question…" onChange={(e) => update(i, { text: e.target.value })} />
            </div>
            <div className="qb-options">
              {q.options.map((o, k) => (
                <label className={q.correct.includes(k) ? 'qb-option correct' : 'qb-option'} key={k}>
                  <input type="checkbox" checked={q.correct.includes(k)} onChange={() => toggleCorrect(k)} aria-label={`Option ${k + 1} is correct`} />
                  <span className="qb-letter">{String.fromCharCode(65 + k)}</span>
                  <input className="input" value={o} placeholder={`Option ${String.fromCharCode(65 + k)}`} onChange={(e) => setOption(k, e.target.value)} />
                  {q.options.length > 2 && <button type="button" className="icon-button" onClick={() => removeOption(k)} aria-label="Remove option"><Icon name="X" size={11} /></button>}
                </label>
              ))}
            </div>
            <div className="qb-q-foot">
              {q.options.length < 8 && <button type="button" className="btn-link" onClick={() => update(i, { options: [...q.options, ''] })}>+ Option</button>}
              <span className={q.correct.length ? 'muted small' : 'small low-text'}>
                {q.correct.length === 0 ? 'Tick the correct answer' : q.correct.length === 1 ? 'Single answer' : `${q.correct.length} correct · students select all that apply`}
              </span>
              <span className="toolbar-spacer" />
              <label className="qb-marks">Marks <input className="input" type="number" min="1" max="100" value={q.marks} onChange={(e) => update(i, { marks: e.target.value })} /></label>
              <button type="button" className="icon-button" disabled={i === 0} onClick={() => move(i, -1)} title="Move up"><Icon name="ArrowLeft" size={12} style={{ transform: 'rotate(90deg)' }} /></button>
              <button type="button" className="icon-button" disabled={i === questions.length - 1} onClick={() => move(i, 1)} title="Move down"><Icon name="ArrowLeft" size={12} style={{ transform: 'rotate(-90deg)' }} /></button>
              <button type="button" className="btn-link" onClick={() => duplicate(i)}>Duplicate</button>
              {questions.length > 1 && <button type="button" className="btn-link danger" onClick={() => remove(i)}>Delete</button>}
            </div>
          </fieldset>
        );
      })}
      {!locked && <button type="button" className="button btn-ghost qb-add" onClick={() => onChange([...questions, blankQuestion()])}>+ Add question</button>}
    </div>
  );
}
