import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider.jsx';
import { useBranding } from '../branding/BrandingProvider.jsx';
import { ROLE_HOME } from '../navigation.js';
import Icon from '../components/Icon.jsx';

const ROLE_TABS = [
  { value: 'student', label: 'Student', icon: 'GraduationCap' },
  { value: 'parent', label: 'Parent', icon: 'users' },
  { value: 'teacher', label: 'Teacher', icon: 'BookOpen' },
  { value: 'principal', label: 'Principal', icon: 'ShieldCheck' },
];
const LAST_ROLE = 'pt_login_role';
const readRole = () => { try { return localStorage.getItem(LAST_ROLE) || 'student'; } catch { return 'student'; } };

export default function Login() {
  const { user, login } = useAuth();
  const branding = useBranding();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [role, setRole] = useState(readRole);
  const pickRole = (value) => {
    setRole(value);
    setError('');
    try { localStorage.setItem(LAST_ROLE, value); } catch { /* not available */ }
  };

  if (user) return <Navigate to={ROLE_HOME[user.role]} replace />;

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const loggedIn = await login(email, password, role);
      const home = ROLE_HOME[loggedIn.role];
      const from = location.state?.from;
      navigate(from && from.startsWith(home) ? from : home, { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={submit}>
        <div className="login-brand">
          {branding.logoUrl && <img src={branding.logoUrl} alt="" />}
          <strong>{branding.name}</strong>
          <span>{branding.tagline}</span>
        </div>
        <h1>Sign in</h1>
        <fieldset className="role-picker">
          <legend>I am a</legend>
          {ROLE_TABS.map((r) => (
            <label key={r.value} className={role === r.value ? 'role-option on' : 'role-option'}>
              <input type="radio" name="role" value={r.value} checked={role === r.value} onChange={() => pickRole(r.value)} />
              <span className="role-icon"><Icon name={r.icon} size={20} /></span>
              <span className="role-label">{r.label}</span>
              <span className="role-radio" aria-hidden="true" />
            </label>
          ))}
        </fieldset>
        <label>Email<input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <label>Password<input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        {error && <div className="login-error" role="alert">{error}</div>}
        <button className="button login-submit" disabled={busy}>{busy ? 'Signing in…' : `Sign in as ${ROLE_TABS.find((r) => r.value === role).label.toLowerCase()}`}</button>
      </form>
    </div>
  );
}
