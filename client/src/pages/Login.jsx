import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider.jsx';
import { useBranding } from '../branding/BrandingProvider.jsx';
import { ROLE_HOME } from '../navigation.js';
import Icon from '../components/Icon.jsx';
import BlossomTree, { FallingPetals } from '../components/BlossomTree.jsx';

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
  const [showPassword, setShowPassword] = useState(false);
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
    <div className="login-page with-blossom">
      <div className="glass-orbs" aria-hidden="true"><i /><i /><i /><i /></div>
      <FallingPetals />
      <aside className="login-art" aria-hidden="true">
        <div className="login-art-copy">
          <strong>{branding.name}</strong>
          <span>Learning that grows with you, every season.</span>
        </div>
        <BlossomTree />
      </aside>
      <form className="login-card glass pro" onSubmit={submit} noValidate={false}>
        <div className="login-brand">
          {branding.logoUrl
            ? <img src={branding.logoUrl} alt="" />
            : <span className="login-mark" aria-hidden="true">{branding.name.slice(0, 1)}</span>}
          <div>
            <strong>{branding.name}</strong>
            <span>{branding.tagline}</span>
          </div>
        </div>

        <div className="login-title">
          <h1>Welcome back</h1>
          <p>Sign in to continue to your account.</p>
        </div>

        <fieldset className="role-segment">
          <legend>Sign in as</legend>
          <div className="role-segment-track">
            {ROLE_TABS.map((r) => (
              <label key={r.value} className={role === r.value ? 'on' : undefined}>
                <input type="radio" name="role" value={r.value} checked={role === r.value} onChange={() => pickRole(r.value)} />
                <span>{r.label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <label className="field">
          <span className="field-label">Email address</span>
          <span className="field-box">
            <Icon name="Mail" size={16} />
            <input type="email" autoComplete="username" placeholder="name@school.edu" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </span>
        </label>
        <label className="field">
          <span className="field-label">Password</span>
          <span className="field-box">
            <Icon name="Lock" size={16} />
            <input type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Enter your password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            <button type="button" className="field-toggle" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Hide password' : 'Show password'}>
              <Icon name={showPassword ? 'EyeOff' : 'Eye'} size={16} />
            </button>
          </span>
        </label>

        {error && <div className="login-error" role="alert">{error}</div>}
        <button className="login-submit" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
        <p className="login-foot">Forgot your password? Contact your school office.</p>
      </form>
    </div>
  );
}
