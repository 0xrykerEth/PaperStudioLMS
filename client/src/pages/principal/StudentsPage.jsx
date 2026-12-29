import { useState } from 'react';
import { Link, useOutletContext, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import PageHeader from '../../components/PageHeader.jsx';
import Icon from '../../components/Icon.jsx';
import { PageBody, Modal, Field, ErrorNote, Empty, Loading, generatePassword } from '../../components/ui.jsx';
import { LoginDetails, ResetPassword } from '../../components/accounts.jsx';
import { api } from '../../api/client.js';
import ImportStudents from './ImportStudents.jsx';
import ParentsDialog from './ParentsDialog.jsx';

export default function StudentsPage() {
  const [params, setParams] = useSearchParams();
  const classId = params.get('class') || '';
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null); // null | 'new' | student
  const [resetting, setResetting] = useState(null);
  const [importing, setImporting] = useState(false);
  const [parentsFor, setParentsFor] = useState(null); // student id
  const { open } = useOutletContext();

  const classes = useQuery({ queryKey: ['principal', 'classes'], queryFn: () => api('/principal/classes') });
  const students = useQuery({
    queryKey: ['principal', 'students', classId, search.trim()],
    queryFn: () => api(`/principal/students?batch=${classId}&search=${encodeURIComponent(search.trim())}`),
    placeholderData: (previous) => previous, // keep the table steady while typing
  });
  const selectedClass = classes.data?.classes.find((c) => c._id === classId);
  const list = students.data?.students || [];
  const setClass = (id) => setParams(id ? { class: id } : {});

  return (
    <>
      <PageHeader title="Students" subtitle={[selectedClass ? selectedClass.name : 'All classes', `${list.length} student${list.length === 1 ? '' : 's'}`]} />
      <PageBody>
        <div className="toolbar">
          <select className="input select" value={classId} onChange={(e) => setClass(e.target.value)} aria-label="Class">
            <option value="">All classes</option>
            {(classes.data?.classes || []).map((c) => <option key={c._id} value={c._id}>{c.name} ({c.studentCount})</option>)}
          </select>
          <label className="search-input"><Icon name="Search" size={14} /><input placeholder="Search name, email or roll no." value={search} onChange={(e) => setSearch(e.target.value)} /></label>
          <span className="toolbar-spacer" />
          <button className="button btn-ghost" onClick={() => setImporting(true)} disabled={!classes.data?.classes.length}><Icon name="ArrowDownToLine" size={14} />Import CSV</button>
          <button className="button btn-primary" onClick={() => setEditing('new')} disabled={!classes.data?.classes.length}>Add student</button>
        </div>

        {selectedClass && (
          <div className="card assigned-strip">
            <span className="eyebrow">TEACHERS ASSIGNED TO {selectedClass.name.toUpperCase()}</span>
            {selectedClass.teachers.length ? (
              <div className="chip-row">
                {selectedClass.teachers.map((t) => (
                  <span key={t._id} className="teacher-chip"><strong>{t.name}</strong>{t.subjects.map((s) => s.name).join(', ')}</span>
                ))}
              </div>
            ) : <p className="page-note">No teachers yet. Assign them in the <Link to="../routine">Routine</Link>, and they'll see these students on their dashboard.</p>}
          </div>
        )}

        <ErrorNote error={students.error || classes.error} />
        {classes.data && !classes.data.classes.length ? (
          <div className="card"><Empty title="No classes yet">Create classes first on <Link to="../classes">Classes &amp; subjects</Link>.</Empty></div>
        ) : students.isPending ? <Loading /> : (
          <div className="card table-card">
            {list.length === 0 ? (
              <Empty title={search ? 'No students match your search' : 'No students here yet'}>{!search && 'Use "Import CSV" to add a whole section, or "Add student" for one.'}</Empty>
            ) : (
              <table className="data-table">
                <thead><tr><th>Roll no.</th><th>Student</th>{!classId && <th>Class</th>}<th>Phone</th><th>Parent</th><th>Status</th><th /></tr></thead>
                <tbody>
                  {list.map((s) => (
                    <tr key={s._id} className={s.active ? '' : 'row-muted'}>
                      <td>{s.rollNumber || <span className="muted">—</span>}</td>
                      <td><strong>{s.name}</strong><small>{s.email}</small></td>
                      {!classId && <td>{s.batch ? <button className="btn-link" onClick={() => setClass(s.batch._id)}>{s.batch.name}</button> : <span className="muted">None</span>}</td>}
                      <td>{s.phone || <span className="muted">—</span>}</td>
                      <td className="parent-cell"><ParentCell student={s} onOpen={() => setParentsFor(s._id)} /></td>
                      <td><span className={s.active ? 'status-pill ok' : 'status-pill off'}>{s.active ? 'Active' : 'Deactivated'}</span></td>
                      <td className="row-actions">
                        <button className="btn-link" onClick={() => setEditing(s)}>Edit</button>
                        <button className="btn-link" onClick={() => setResetting(s)}>Reset password</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </PageBody>
      {editing && (
        <StudentForm
          student={editing === 'new' ? null : editing}
          classes={classes.data?.classes || []}
          defaultClass={classId}
          onClose={() => setEditing(null)}
        />
      )}
      {importing && (
        <ImportStudents classes={classes.data?.classes || []} defaultClass={classId} onClose={() => setImporting(false)}
          onDone={(data) => data.students.length && setClass(classId)} />
      )}
      {parentsFor && list.find((s) => s._id === parentsFor) && (
        <ParentsDialog student={list.find((s) => s._id === parentsFor)} notify={open} onClose={() => setParentsFor(null)} />
      )}
      {resetting && <ResetPassword user={resetting} endpoint={`/principal/students/${resetting._id}/password`} onClose={() => setResetting(null)} />}
    </>
  );
}

function StudentForm({ student, classes, defaultClass, onClose }) {
  const isNew = !student;
  const { open } = useOutletContext();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    name: student?.name || '', email: student?.email || '', phone: student?.phone || '',
    rollNumber: student?.rollNumber || '', batch: student?.batch?._id || defaultClass || classes[0]?._id || '',
    password: isNew ? generatePassword() : '', active: student?.active ?? true,
  });
  const [created, setCreated] = useState(null);
  const [addAnother, setAddAnother] = useState(false);
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const save = useMutation({
    mutationFn: () => (isNew
      ? api('/principal/students', { method: 'POST', body: form })
      : api(`/principal/students/${student._id}`, { method: 'PATCH', body: { name: form.name, email: form.email, phone: form.phone, rollNumber: form.rollNumber, batch: form.batch, active: form.active } })),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['principal'] });
      if (!isNew) { open('Student updated'); onClose(); return; }
      if (addAnother) {
        open(`Added ${form.name}`);
        const nextRoll = /^\d+$/.test(form.rollNumber) ? String(Number(form.rollNumber) + 1).padStart(form.rollNumber.length, '0') : '';
        setForm({ ...form, name: '', email: '', phone: '', rollNumber: nextRoll, password: generatePassword() });
      } else {
        setCreated({ email: form.email.trim().toLowerCase(), password: form.password });
      }
    },
  });

  if (created) {
    return (
      <Modal title="Student added" subtitle="Share these login details with the student or their parent. The password won't be shown again." onClose={onClose}
        footer={<button className="button btn-primary" onClick={onClose}>Done</button>}>
        <LoginDetails email={created.email} password={created.password} />
      </Modal>
    );
  }

  const movingClass = !isNew && form.batch !== student.batch?._id;
  return (
    <Modal title={isNew ? 'Add student' : `Edit ${student.name}`} onClose={onClose}
      footer={<>
        {isNew && <label className="check-line"><input type="checkbox" checked={addAnother} onChange={(e) => setAddAnother(e.target.checked)} />Add another after this</label>}
        <span className="toolbar-spacer" />
        <button className="button btn-ghost" onClick={onClose}>Cancel</button>
        <button className="button btn-primary" disabled={save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Saving…' : isNew ? 'Add student' : 'Save changes'}</button>
      </>}>
      <form className="form-grid" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <Field label="Full name"><input className="input" value={form.name} onChange={set('name')} placeholder="Aarav Sharma" autoFocus /></Field>
        <Field label="Class & section" hint={movingClass ? 'Moving the student changes which teachers can see them.' : undefined}>
          <select className="input select" value={form.batch} onChange={set('batch')}>
            {classes.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="Roll number (optional)"><input className="input" value={form.rollNumber} onChange={set('rollNumber')} placeholder="12" /></Field>
        <Field label="Email (used to log in)"><input className="input" type="email" value={form.email} onChange={set('email')} placeholder="aarav@school.com" /></Field>
        <Field label="Phone (optional)"><input className="input" value={form.phone} onChange={set('phone')} /></Field>
        {isNew && (
          <Field label="Starting password" hint="At least 8 characters.">
            <div className="input-with-button">
              <input className="input" value={form.password} onChange={set('password')} />
              <button type="button" className="button btn-ghost" onClick={() => setForm({ ...form, password: generatePassword() })}>New</button>
            </div>
          </Field>
        )}
        {!isNew && (
          <label className="check-line field-full">
            <input type="checkbox" checked={form.active} onChange={set('active')} />
            Active (unticking blocks this student from logging in and hides them from teachers)
          </label>
        )}
        <button hidden />
      </form>
      <ErrorNote error={save.error} />
    </Modal>
  );
}

function ParentCell({ student, onOpen }) {
  const parents = student.parents || [];
  const contact = student.parentContact;
  if (parents.length) {
    return (
      <button className="parent-chip" onClick={onOpen} title="Manage parents">
        <strong>{parents.map((p) => p.name).join(', ')}</strong>
        <small>{parents.map((p) => p.phone).filter(Boolean).join(', ') || 'No phone'}</small>
      </button>
    );
  }
  if (contact?.name || contact?.phone) {
    return (
      <button className="parent-chip no-login" onClick={onOpen} title="Add an email to give this parent a login">
        <strong>{contact.name || 'Parent'}</strong>
        <small>{contact.phone || 'No phone'} · no login</small>
      </button>
    );
  }
  return <button className="btn-link" onClick={onOpen}>+ Add parent</button>;
}
