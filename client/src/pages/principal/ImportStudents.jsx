import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Modal, Field, ErrorNote } from '../../components/ui.jsx';
import Icon from '../../components/Icon.jsx';
import { api } from '../../api/client.js';
import { parseCsv, downloadCsv } from '../../lib/csv.js';

// Which CSV headings mean what. Headings are compared lower-case with spaces/punctuation removed.
const COLUMNS = {
  rollNumber: ['roll', 'rollno', 'rollnumber', 'rollnum'],
  name: ['name', 'studentname', 'student', 'fullname', 'studentfullname'],
  email: ['email', 'studentemail', 'emailaddress', 'studentemailaddress', 'mail'],
  phone: ['phone', 'studentphone', 'mobile', 'studentmobile', 'phonenumber', 'contact'],
  parentName: ['parentname', 'parent', 'guardianname', 'guardian', 'fathername', 'mothername'],
  parentEmail: ['parentemail', 'guardianemail', 'parentemailaddress', 'fatheremail', 'motheremail'],
  parentPhone: ['parentphone', 'parentmobile', 'parentcontact', 'guardianphone', 'guardianmobile', 'fatherphone', 'motherphone', 'parentphonenumber'],
};
const TEMPLATE = [
  ['roll_number', 'student_name', 'student_email', 'student_phone', 'parent_name', 'parent_email', 'parent_phone'],
  ['1', 'Aarav Sharma', 'aarav.sharma@yourschool.com', '', 'Sunil Sharma', 'sunil.sharma@gmail.com', '+91 98765 43210'],
  ['2', 'Diya Patel', 'diya.patel@yourschool.com', '', 'Meera Patel', '', '+91 91234 56789'],
];
const norm = (h) => h.toLowerCase().replace(/[^a-z0-9]/g, '');

function readRows(text) {
  const [header = [], ...body] = parseCsv(text);
  const index = {};
  header.forEach((h, i) => {
    const key = Object.keys(COLUMNS).find((k) => COLUMNS[k].includes(norm(h)));
    if (key && index[key] === undefined) index[key] = i;
  });
  const missing = ['name', 'email'].filter((k) => index[k] === undefined);
  if (missing.length) {
    throw new Error(`Couldn't find a ${missing.map((k) => (k === 'name' ? '"student_name"' : '"student_email"')).join(' or ')} column. Download the template to see the expected headings.`);
  }
  if (!body.length) throw new Error('The file has headings but no students.');
  const rows = body.map((cells) => Object.fromEntries(Object.entries(index).map(([k, i]) => [k, (cells[i] || '').trim()])));
  return { rows, found: Object.keys(index) };
}

export default function ImportStudents({ classes, defaultClass, onClose, onDone }) {
  const queryClient = useQueryClient();
  const [batch, setBatch] = useState(defaultClass || classes[0]?._id || '');
  const [file, setFile] = useState(null); // { name, rows, found }
  const [readError, setReadError] = useState('');
  const [result, setResult] = useState(null);
  const className = classes.find((c) => c._id === batch)?.name || '';

  const check = useMutation({ mutationFn: (rows) => api('/principal/students/import', { method: 'POST', body: { batch, rows, dryRun: true } }) });
  const run = useMutation({
    mutationFn: () => api('/principal/students/import', { method: 'POST', body: { batch, rows: file.rows } }),
    onSuccess: (data) => {
      setResult(data);
      queryClient.invalidateQueries({ queryKey: ['principal'] });
      onDone?.(data);
    },
  });

  const pickFile = async (event) => {
    const chosen = event.target.files?.[0];
    event.target.value = '';
    if (!chosen) return;
    setReadError(''); setFile(null); check.reset();
    try {
      const parsed = readRows(await chosen.text());
      setFile({ name: chosen.name, ...parsed });
      check.mutate(parsed.rows);
    } catch (err) {
      setReadError(err.message);
    }
  };
  const changeClass = (id) => {
    setBatch(id);
    check.reset();
    if (file) setTimeout(() => check.mutate(file.rows), 0); // re-check against the new section
  };

  if (result) return <ImportResult result={result} className={className} onClose={onClose} />;

  const summary = check.data?.summary;
  return (
    <Modal wide title="Import students from CSV" subtitle="Add a whole section at once. Each student gets a login, and so does each parent with an email."
      onClose={onClose}
      footer={<>
        <button className="button btn-ghost" onClick={() => downloadCsv('student-import-template.csv', TEMPLATE)}><Icon name="Download" size={14} />Template</button>
        <span className="toolbar-spacer" />
        <button className="button btn-ghost" onClick={onClose}>Cancel</button>
        <button className="button btn-primary" disabled={!summary?.ready || run.isPending || check.isPending}
          onClick={() => run.mutate()}>
          {run.isPending ? 'Importing…' : summary ? `Import ${summary.ready} student${summary.ready === 1 ? '' : 's'}` : 'Import'}
        </button>
      </>}>
      <div className="import-steps">
        <Field label="1. Class & section">
          <select className="input select" value={batch} onChange={(e) => changeClass(e.target.value)}>
            {classes.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="2. CSV file" hint="Save from Excel or Google Sheets as CSV.">
          <label className="file-drop">
            <input type="file" accept=".csv,text/csv" onChange={pickFile} />
            <Icon name="FileText" size={18} />
            <span>{file ? <><strong>{file.name}</strong> · {file.rows.length} row{file.rows.length === 1 ? '' : 's'} · choose another</> : <>Choose a <strong>.csv</strong> file</>}</span>
          </label>
        </Field>
      </div>

      {!file && !readError && (
        <div className="import-help">
          <strong>Columns</strong>
          <p><b>student_name</b> and <b>student_email</b> are required. Optional: roll_number, student_phone, parent_name, parent_email, parent_phone.</p>
          <p>A parent with an email gets their own login. Brothers and sisters with the same parent email share one parent account. If there's only a parent name or phone, it's saved and you can add their email later.</p>
        </div>
      )}
      {readError && <div className="error-note">{readError}</div>}
      <ErrorNote error={check.error || run.error} />
      {check.isPending && <p className="page-note">Checking {file?.rows.length} rows…</p>}

      {summary && (
        <>
          <div className="import-summary">
            <span className="status-pill ok">{summary.ready} ready</span>
            {summary.problems > 0 && <span className="status-pill bad">{summary.problems} with problems (skipped)</span>}
            {summary.newParents > 0 && <span className="status-pill info">{summary.newParents} new parent login{summary.newParents === 1 ? '' : 's'}</span>}
            {summary.linkedParents > 0 && <span className="status-pill info">{summary.linkedParents} existing parent{summary.linkedParents === 1 ? '' : 's'} linked</span>}
            <span className="import-target">into <strong>{className}</strong></span>
          </div>
          <div className="import-table-wrap">
            <table className="data-table import-table">
              <thead><tr><th>Line</th><th>Roll</th><th>Student</th><th>Parent</th><th>Check</th></tr></thead>
              <tbody>
                {check.data.rows.map((r, i) => {
                  const row = file.rows[i];
                  return (
                    <tr key={r.line} className={r.errors.length ? 'row-bad' : ''}>
                      <td className="muted">{r.line}</td>
                      <td>{r.rollNumber || <span className="muted">—</span>}</td>
                      <td><strong>{r.name || <span className="muted">(no name)</span>}</strong><small>{r.email || '—'}</small></td>
                      <td>
                        {row.parentName || row.parentEmail || row.parentPhone ? (
                          <><strong>{row.parentName || <span className="muted">(no name)</span>}</strong>
                            <small>{[row.parentEmail, row.parentPhone].filter(Boolean).join(' · ') || '—'}</small></>
                        ) : <span className="muted">—</span>}
                      </td>
                      <td className="import-check">
                        {r.errors.length ? r.errors.map((e) => <span key={e} className="msg bad">{e}</span>)
                          : <span className="msg ok">{{ new: 'OK · new parent login', existing: 'OK · links existing parent', contact: 'OK' }[r.parent] || 'OK'}</span>}
                        {r.warnings.map((w) => <span key={w} className="msg warn">{w}</span>)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Modal>
  );
}

function ImportResult({ result, className, onClose }) {
  const { students, parents, failed, summary } = result;
  const newParents = parents.filter((p) => p.password);
  const linked = parents.filter((p) => !p.password);
  const download = () => downloadCsv(`logins-${className.replace(/\s+/g, '-').toLowerCase() || 'students'}.csv`, [
    ['type', 'name', 'roll_number', 'email', 'password', 'phone', 'children'],
    ...students.map((s) => ['student', s.name, s.rollNumber, s.email, s.password, '', '']),
    ...newParents.map((p) => ['parent', p.name, '', p.email, p.password, p.phone, p.children.join('; ')]),
  ]);
  return (
    <Modal wide title="Import finished" subtitle={`${className}`} onClose={onClose}
      footer={<><span className="toolbar-spacer" /><button className="button btn-primary" onClick={onClose}>Done</button></>}>
      <div className="import-done">
        <div><strong>{summary.imported}</strong><span>students added</span></div>
        <div><strong>{newParents.length}</strong><span>parent logins created</span></div>
        <div><strong>{linked.length}</strong><span>existing parents linked</span></div>
        <div className={summary.problems + summary.failed ? 'bad' : ''}><strong>{summary.problems + summary.failed}</strong><span>rows skipped</span></div>
      </div>
      {(students.length > 0 || newParents.length > 0) && (
        <div className="import-logins">
          <div>
            <strong>Download the login details now</strong>
            <p>The file has every new student and parent password. The passwords won't be shown again, so keep the file safe and share each login only with its owner. You can always set a new password from the Students page.</p>
          </div>
          <button className="button btn-primary" onClick={download}><Icon name="Download" size={14} />Download logins (.csv)</button>
        </div>
      )}
      {failed.length > 0 && (
        <div className="error-note">Not saved: {failed.map((f) => `line ${f.line} (${f.name}): ${f.error}`).join('; ')}</div>
      )}
      {summary.problems > 0 && <p className="page-note">Rows with problems were skipped. Fix them in the file and import it again. Students who were already added will show up as "already used", so they won't be duplicated.</p>}
    </Modal>
  );
}
