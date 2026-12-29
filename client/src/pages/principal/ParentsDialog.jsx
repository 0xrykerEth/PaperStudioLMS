import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Modal, Field, ErrorNote, generatePassword } from '../../components/ui.jsx';
import { LoginDetails, ResetPassword } from '../../components/accounts.jsx';
import { api } from '../../api/client.js';

// Principal-only: the parents of one student. Add a parent login (or link a sibling's parent by email),
// edit name / email / phone, reset their password, or remove them from this student.
export default function ParentsDialog({ student, onClose, notify }) {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['principal', 'students'] });
  const [mode, setMode] = useState(student.parents.length ? 'list' : 'add'); // list | add | contact
  const [editing, setEditing] = useState(null);
  const [resetting, setResetting] = useState(null);
  const [created, setCreated] = useState(null);

  const remove = useMutation({
    mutationFn: (parent) => api(`/principal/students/${student._id}/parents/${parent._id}`, { method: 'DELETE' }),
    onSuccess: (data, parent) => { refresh(); notify(data.deactivated ? `${parent.name} removed (no children left, so their login is paused)` : `${parent.name} removed`); },
  });

  if (resetting) {
    return <ResetPassword user={resetting} endpoint={`/principal/parents/${resetting._id}/password`} onClose={() => setResetting(null)} />;
  }
  if (created) {
    return (
      <Modal title="Parent login created" subtitle={`${created.name} can now sign in as a parent and see ${student.name}. The password won't be shown again.`}
        onClose={onClose} footer={<button className="button btn-primary" onClick={onClose}>Done</button>}>
        <LoginDetails email={created.email} password={created.password} />
      </Modal>
    );
  }

  const contact = student.parentContact;
  const hasContact = Boolean(contact?.name || contact?.phone);
  return (
    <Modal title={`Parents of ${student.name}`} subtitle={[student.batch?.name, student.rollNumber && `Roll ${student.rollNumber}`].filter(Boolean).join(' · ')} onClose={onClose}
      footer={mode === 'list'
        ? <><button className="button btn-ghost" onClick={() => setMode('add')}>Add another parent</button><span className="toolbar-spacer" /><button className="button btn-primary" onClick={onClose}>Done</button></>
        : null}>
      {mode === 'list' && (
        <div className="parent-list">
          {student.parents.map((p) => (editing === p._id
            ? <EditParent key={p._id} parent={p} onDone={() => { setEditing(null); refresh(); notify('Parent updated'); }} onCancel={() => setEditing(null)} />
            : (
              <div key={p._id} className="parent-row">
                <div>
                  <strong>{p.name}</strong>{!p.active && <span className="status-pill off">Login paused</span>}
                  <small>{p.email}</small>
                  <small>{p.phone || <span className="muted">No phone</span>}</small>
                </div>
                <div className="row-actions">
                  <button className="btn-link" onClick={() => setEditing(p._id)}>Edit</button>
                  <button className="btn-link" onClick={() => setResetting(p)}>Reset password</button>
                  <button className="btn-link danger" disabled={remove.isPending}
                    onClick={() => window.confirm(`Remove ${p.name} as a parent of ${student.name}? They will stop seeing this student.`) && remove.mutate(p)}>Remove</button>
                </div>
              </div>
            )))}
          <ErrorNote error={remove.error} />
        </div>
      )}
      {mode === 'add' && (
        <AddParent student={student}
          onCancel={student.parents.length ? () => setMode('list') : onClose}
          onContactOnly={() => setMode('contact')}
          onDone={(data, form) => {
            refresh();
            if (data.created) setCreated({ name: form.name, email: form.email.trim().toLowerCase(), password: form.password });
            else { notify(`Linked ${data.parent.name}. They already had a login, so it stays the same.`); setMode('list'); }
          }} />
      )}
      {mode === 'contact' && (
        <ContactOnly student={student} onCancel={() => setMode(hasContact || !student.parents.length ? 'add' : 'list')}
          onDone={() => { refresh(); notify('Parent contact saved'); onClose(); }} />
      )}
    </Modal>
  );
}

function AddParent({ student, onCancel, onContactOnly, onDone }) {
  const contact = student.parentContact || {};
  const [form, setForm] = useState({ name: contact.name || '', email: '', phone: contact.phone || '', password: generatePassword() });
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const save = useMutation({
    mutationFn: () => api(`/principal/students/${student._id}/parents`, { method: 'POST', body: form }),
    onSuccess: (data) => onDone(data, form),
  });
  return (
    <form className="form-grid" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      {(contact.name || contact.phone) && (
        <p className="page-note field-full">On file from the import: <strong>{[contact.name, contact.phone].filter(Boolean).join(' · ')}</strong>. Add an email to give them a login.</p>
      )}
      <Field label="Parent's name"><input className="input" value={form.name} onChange={set('name')} placeholder="Sunil Sharma" autoFocus /></Field>
      <Field label="Phone"><input className="input" value={form.phone} onChange={set('phone')} placeholder="+91 98765 43210" inputMode="tel" /></Field>
      <Field label="Email (used to log in)" hint="If this email already belongs to a parent (for example a brother's or sister's), they're linked and keep their password.">
        <input className="input" type="email" value={form.email} onChange={set('email')} placeholder="parent@email.com" />
      </Field>
      <Field label="Starting password" hint="Only used if this is a new parent. At least 8 characters.">
        <div className="input-with-button">
          <input className="input" value={form.password} onChange={set('password')} />
          <button type="button" className="button btn-ghost" onClick={() => setForm({ ...form, password: generatePassword() })}>New</button>
        </div>
      </Field>
      <div className="field-full"><ErrorNote error={save.error} /></div>
      <div className="form-actions field-full">
        <button type="button" className="btn-link" onClick={onContactOnly}>No email? Save name and phone only</button>
        <span className="toolbar-spacer" />
        <button type="button" className="button btn-ghost" onClick={onCancel}>Cancel</button>
        <button className="button btn-primary" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Add parent'}</button>
      </div>
    </form>
  );
}

function ContactOnly({ student, onCancel, onDone }) {
  const contact = student.parentContact || {};
  const [form, setForm] = useState({ name: contact.name || '', phone: contact.phone || '' });
  const save = useMutation({
    mutationFn: () => api(`/principal/students/${student._id}`, { method: 'PATCH', body: { parentContact: form } }),
    onSuccess: onDone,
  });
  return (
    <form className="form-grid" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <p className="page-note field-full">Keeps the parent's name and phone on file without a login. You can add their email later to give them access.</p>
      <Field label="Parent's name"><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus /></Field>
      <Field label="Phone"><input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} inputMode="tel" /></Field>
      <div className="field-full"><ErrorNote error={save.error} /></div>
      <div className="form-actions field-full">
        <span className="toolbar-spacer" />
        <button type="button" className="button btn-ghost" onClick={onCancel}>Back</button>
        <button className="button btn-primary" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save contact'}</button>
      </div>
    </form>
  );
}

function EditParent({ parent, onDone, onCancel }) {
  const [form, setForm] = useState({ name: parent.name, email: parent.email, phone: parent.phone || '', active: parent.active });
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const save = useMutation({ mutationFn: () => api(`/principal/parents/${parent._id}`, { method: 'PATCH', body: form }), onSuccess: onDone });
  return (
    <form className="form-grid parent-edit" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <Field label="Name"><input className="input" value={form.name} onChange={set('name')} autoFocus /></Field>
      <Field label="Phone"><input className="input" value={form.phone} onChange={set('phone')} inputMode="tel" /></Field>
      <Field label="Email (used to log in)"><input className="input" type="email" value={form.email} onChange={set('email')} /></Field>
      <label className="check-line field-full"><input type="checkbox" checked={form.active} onChange={set('active')} />Can log in</label>
      <div className="field-full"><ErrorNote error={save.error} /></div>
      <div className="form-actions field-full">
        <span className="toolbar-spacer" />
        <button type="button" className="button btn-ghost" onClick={onCancel}>Cancel</button>
        <button className="button btn-primary" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save'}</button>
      </div>
    </form>
  );
}
