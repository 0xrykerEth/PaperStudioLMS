import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './AuthProvider.jsx';
import { ROLE_HOME } from '../navigation.js';

function FullPageMessage({ children }) {
  return <div className="full-page-message">{children}</div>;
}

// Any logged-in user. Sends everyone else to /login and remembers where they were going.
export function RequireAuth() {
  const { user, loading, error } = useAuth();
  const location = useLocation();
  if (loading) return <FullPageMessage>Loading…</FullPageMessage>;
  if (error) return <FullPageMessage>Can't reach the server. Is it running?</FullPageMessage>;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}

// Only the listed roles. Anyone else is sent to their own home page.
// This is for navigation only — the server enforces the real permissions on every API call.
export function RequireRole({ roles, children }) {
  const { user } = useAuth();
  if (!roles.includes(user.role)) return <Navigate to={ROLE_HOME[user.role] || '/login'} replace />;
  return children;
}

export function HomeRedirect() {
  const { user } = useAuth();
  return <Navigate to={ROLE_HOME[user.role] || '/login'} replace />;
}
