import { Fragment } from 'react';
import { useOutletContext } from 'react-router-dom';
import Icon from './Icon.jsx';
import { useAuth } from '../auth/AuthProvider.jsx';
import { initials } from '../navigation.js';

// The greeting bar at the top of every page.
export default function PageHeader({ title, subtitle = [] }) {
  const { open, openMenu } = useOutletContext();
  const { user } = useAuth();
  return (
    <header className="topbar">
      <button className="mobile-menu" aria-label="Open navigation" onClick={openMenu}><Icon name="Menu" size={20} /></button>
      <div className="greeting">
        <h1>{title}</h1>
        <p>{subtitle.filter(Boolean).map((part, i) => <Fragment key={i}>{i > 0 && <span>·</span>}{part}</Fragment>)}</p>
      </div>
      <div className="top-actions">
        <button className="avatar" onClick={() => open('Your profile')} aria-label="Open profile">{initials(user?.name)}</button>
      </div>
    </header>
  );
}
