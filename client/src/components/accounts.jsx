// Account dialogs shared by the Teachers and Students pages.
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Modal, Field, ErrorNote, generatePassword } from './ui.jsx';
import { api } from '../api/client.js';

export function ResetPassword({ user, endpoint, onClose }) {
  const [password, setPassword] = useState(generatePassword);
  const [done, setDone] = useState(false);
  const reset = useMutation({
    mutationFn: () => api(endpoint, { method: 'POST', body: { password } }),
    onSuccess: () => setDone(true),
  });
  return (
    <Modal title={`Reset password for ${user.name}`} onClose={onClose}
      footer={done
        ? <button className="button btn-primary" onClick={onClose}>Done</button>
        : <><button className="button btn-ghost" onClick={onClose}>Cancel</button>
          <button className="button btn-primary" disabled={reset.isPending} onClick={() => reset.mutate()}>Set password</button></>}>
      {done ? <LoginDetails email={user.email} password={password} /> : (
        <Field label="New password" hint="At least 8 characters. Their old password stops working immediately.">
          <div className="input-with-button">
            <input className="input" value={password} onChange={(e) => setPassword(e.target.value)} />
            <button type="button" className="button btn-ghost" onClick={() => setPassword(generatePassword())}>New</button>
          </div>
        </Field>
      )}
      <ErrorNote error={reset.error} />
    </Modal>
  );
}

export function LoginDetails({ email, password }) {
  const [copied, setCopied] = useState(false);
  const text = `Login: ${window.location.origin}\nEmail: ${email}\nPassword: ${password}`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setCopied(true); } catch { setCopied(false); }
  };
  return (
    <div className="login-details">
      <div><span>Email</span><strong>{email}</strong></div>
      <div><span>Password</span><strong>{password}</strong></div>
      <button className="button btn-ghost" onClick={copy}>{copied ? 'Copied' : 'Copy login details'}</button>
    </div>
  );
}
