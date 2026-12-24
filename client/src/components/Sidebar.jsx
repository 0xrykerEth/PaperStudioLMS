import { NavLink, Link } from 'react-router-dom';
import Icon from './Icon.jsx';
import { useBranding } from '../branding/BrandingProvider.jsx';
import { NAVIGATION, ROLE_HOME, ROLE_LABEL } from '../navigation.js';

export default function Sidebar({ role, onNavigate, onLogout }) {
  const branding = useBranding();
  const home = ROLE_HOME[role];
  return (
    <aside className="sidebar">
      <Link className="brand" to={home} onClick={onNavigate}>
        {branding.logoUrl && <img className="brand-logo" src={branding.logoUrl} alt="" />}
        <span className="brand-copy">
          <strong>{branding.name}</strong>
          <small>{ROLE_LABEL[role]} portal</small>
        </span>
      </Link>
      <div className="sidebar-label">WORKSPACE</div>
      <nav className="side-nav" aria-label="Main navigation">
        {NAVIGATION[role].map(({ label, icon, path }) => (
          <NavLink
            key={label}
            to={path ? `${home}/${path}` : home}
            end={!path}
            className={({ isActive }) => (isActive ? 'nav-item active' : 'nav-item')}
            onClick={onNavigate}
          >
            <Icon name={icon} strokeWidth={1.7} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="side-bottom">
        <button onClick={onLogout}><Icon name="logout" strokeWidth={1.7} /><span>Log out</span></button>
      </div>
    </aside>
  );
}
