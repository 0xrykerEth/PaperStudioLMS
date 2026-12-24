import { useRef, useState } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import Sidebar from '../components/Sidebar.jsx';
import Icon from '../components/Icon.jsx';
import { useAuth } from '../auth/AuthProvider.jsx';
import { useBranding } from '../branding/BrandingProvider.jsx';
import { ROLE_LABEL } from '../navigation.js';

// Shell shared by every role: sidebar, mobile menu, toast and footer. Pages render inside <Outlet />.
export default function AppLayout({ role }) {
  const [toast, setToast] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const timer = useRef();
  const { logout } = useAuth();
  const branding = useBranding();
  const navigate = useNavigate();

  // Placeholder for actions that aren't built yet: shows a small toast.
  const open = (label) => {
    setToast(label);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(''), 2200);
    setMenuOpen(false);
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="app-shell">
      <div className={menuOpen ? 'sidebar-wrap open' : 'sidebar-wrap'}>
        <Sidebar role={role} onNavigate={() => setMenuOpen(false)} onLogout={handleLogout} />
      </div>
      {menuOpen && <button className="scrim" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />}
      <main className="main-content">
        <Outlet context={{ open, openMenu: () => setMenuOpen(true) }} />
        <footer className="footer"><span>{branding.name.replace(/\.$/, '')} LMS&nbsp; · &nbsp;{ROLE_LABEL[role]} workspace</span></footer>
      </main>
      {toast && (
        <div className="toast" role="status">
          <span className="toast-check"><Icon name="Check" size={14} /></span>{toast}
          <button onClick={() => setToast('')} aria-label="Dismiss"><Icon name="X" size={14} /></button>
        </div>
      )}
    </div>
  );
}
