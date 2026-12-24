import { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import PageHeader from '../../components/PageHeader.jsx';
import Icon from '../../components/Icon.jsx';
import { PageBody, Modal, Field, ErrorNote, Empty, SubjectChip, Loading, generatePassword } from '../../components/ui.jsx';
import { LoginDetails, ResetPassword } from '../../components/accounts.jsx';
import { api } from '../../api/client.js';

export default function TeachersPage() {
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null); // null | 'new' | teacher
  const [resetting, setResetting] = useState(null);
  const teachersQuery = useQuery({ queryKey: ['principal', 'teachers'], queryFn: () => api('/principal/teachers') });
  const subjectsQuery = useQuery({ queryKey: ['principal', 'subjects'], queryFn: () => api('/principal/subjects') });

  const teachers = teachersQuery.data?.teachers || [];
  const term = search.trim().toLowerCase();
  const shown = teachers.filter((t) => !term || t.name.toLowerCase().includes(term) || t.email.includes(term)
    || t.subjects.some((s) => s.name.toLowerCase().includes(term)));
  const activeCount = teachers.filter((t) => t.active).length;

  return (
    <>
      <PageHeader title="Teachers" subtitle={[`${activeCount} active`, teachers.length - activeCount ? `${teachers.length - activeCount} deactivated` : '']} />
      <PageBody>
        <div className="toolbar">
          <label className="search-input"><Icon name="Search" size={14} /><input placeholder="Search by name, email or subject" value={search} onChange={(e) => setSearch(e.target.value)} /></label>
          <button className="button btn-primary" onClick={() => setEditing('new')}>Add teacher</button>
        </div>
        <ErrorNote error={teachersQuery.error} />
        {teachersQuery.isPending ? <Loading /> : (
          <div className="card table-card">
            {shown.length === 0 ? (
              <Empty title={teachers.length ? 'No teachers match your search' : 'No teachers yet'}>
                {!teachers.length && 'Add your first teacher to give them a login.'}
              </Empty>
            ) : (
              <table className="data-table">
                <thead><tr><th>Teacher</th><th>Subjects</th><th>Periods / week</th><th>Phone</th><th>Status</th><th /></tr></thead>
                <tbody>
                  {shown.map((t) => (
                    <tr key={t._id} className={t.active ? '' : 'row-muted'}>
                      <td><strong>{t.name}</strong><small>{t.email}</small></td>
                      <td><div className="chip-row">{t.subjects.length ? t.subjects.map((s) => <SubjectChip key={s._id} subject={s} />) : <span className="muted">None yet</span>}</div></td>
                      <td>{t.periodsPerWeek}</td>
                      <td>{t.phone || <span className="muted">—</span>}</td>
                      <td><span className={t.active ? 'status-pill ok' : 'status-pill off'}>{t.active ? 'Active' : 'Deactivated'}</span></td>
                      <td className="row-actions">
                        <button className="btn-link" onClick={() => setEditing(t)}>Edit</button>
                        <button className="btn-link" onClick={() => setResetting(t)}>Reset password</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </PageBody>
      {editing && <TeacherForm teacher={editing === 'new' ? null : editing} subjects={subjectsQuery.data?.subjects || []} onClose={() => setEditing(null)} />}
      {resetting && <ResetPassword user={resetting} endpoint={`/principal/teachers/${resetting._id}/password`} onClose={() => setResetting(null)} />}
    </>
  );
}

function TeacherForm({ teacher, subjects, onClose }) {
  const isNew = !teacher;
  const { open } = useOutletContext();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    name: teacher?.name || '', email: teacher?.email || '', phone: teacher?.phone || '',
    password: isNew ? generatePassword() : '', subjects: (teacher?.subjects || []).map((s) => s._id), active: teacher?.active ?? true,
  });
  const [created, setCreated] = useState(null);
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const toggleSubject = (id) => setForm({ ...form, subjects: form.subjects.includes(id) ? form.subjects.filter((s) => s !== id) : [...form.subjects, id] });

  const save = useMutation({
    mutationFn: () => (isNew
      ? api('/principal/teachers', { method: 'POST', body: form })
      : api(`/principal/teachers/${teacher._id}`, { method: 'PATCH', body: { name: form.name, email: form.email, phone: form.phone, subjects: form.subjects, active: form.active } })),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['principal'] });
      if (isNew) setCreated({ email: form.email.trim().toLowerCase(), password: form.password });
      else { open('Teacher updated'); onClose(); }
    },
  });

  if (created) {
    return (
      <Modal title="Teacher added" subtitle="Share these login details with the teacher. The password won't be shown again." onClose={onClose}
        footer={<button className="button btn-primary" onClick={onClose}>Done</button>}>
        <LoginDetails email={created.email} password={created.password} />
      </Modal>
    );
  }

  return (
    <Modal title={isNew ? 'Add teacher' : `Edit ${teacher.name}`} onClose={onClose}
      footer={<>
        <button className="button btn-ghost" onClick={onClose}>Cancel</button>
        <button className="button btn-primary" disabled={save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Saving…' : isNew ? 'Add teacher' : 'Save changes'}</button>
      </>}>
      <form className="form-grid" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <Field label="Full name"><input className="input" value={form.name} onChange={set('name')} placeholder="Ms. Priya Iyer" autoFocus /></Field>
        <Field label="Email (used to log in)"><input className="input" type="email" value={form.email} onChange={set('email')} placeholder="priya@school.com" /></Field>
        <Field label="Phone (optional)"><input className="input" value={form.phone} onChange={set('phone')} /></Field>
        {isNew && (
          <Field label="Starting password" hint="At least 8 characters. You'll see it once more after saving.">
            <div className="input-with-button">
              <input className="input" value={form.password} onChange={set('password')} />
              <button type="button" className="button btn-ghost" onClick={() => setForm({ ...form, password: generatePassword() })}>New</button>
            </div>
          </Field>
        )}
        <div className="field field-full">
          <span className="field-label">Subjects they teach</span>
          {subjects.length === 0
            ? <span className="field-hint">No subjects yet. Add them on the Classes &amp; subjects page.</span>
            : <div className="chip-row">{subjects.map((s) => (
                <button type="button" key={s._id} className={form.subjects.includes(s._id) ? `chip chip-toggle tone-${s.tone} on` : 'chip chip-toggle'} onClick={() => toggleSubject(s._id)}>
                  {form.subjects.includes(s._id) && <Icon name="Check" size={10} />}{s.name}
                </button>
              ))}</div>}
        </div>
        {!isNew && (
          <label className="check-line field-full">
            <input type="checkbox" checked={form.active} onChange={set('active')} />
            Active (unticking blocks this teacher from logging in)
          </label>
        )}
        <button hidden />
      </form>
      <ErrorNote error={save.error} />
    </Modal>
  );
}
