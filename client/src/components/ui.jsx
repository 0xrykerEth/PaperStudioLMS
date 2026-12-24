// Small shared building blocks for the management pages.
import { useEffect } from 'react';
import Icon from './Icon.jsx';

// Scrollable area under the page header.
export function PageBody({ children }) {
  return <div className="page-body">{children}</div>;
}

export function Modal({ title, subtitle, onClose, children, footer, wide }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={wide ? 'modal modal-wide' : 'modal'} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
          <button className="icon-button" onClick={onClose} aria-label="Close"><Icon name="X" size={15} /></button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Field({ label, hint, children }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function ErrorNote({ error }) {
  if (!error) return null;
  return <div className="error-note" role="alert">{error.message || String(error)}</div>;
}

export function Empty({ title, children }) {
  return <div className="empty"><strong>{title}</strong>{children && <p>{children}</p>}</div>;
}

export function SubjectChip({ subject, onRemove }) {
  return (
    <span className={`chip tone-${subject.tone || 'purple'}`}>
      {subject.name}
      {onRemove && <button type="button" onClick={onRemove} aria-label={`Remove ${subject.name}`}><Icon name="X" size={10} /></button>}
    </span>
  );
}

export function Loading() {
  return <div className="loading-note">Loading…</div>;
}

// A readable random password: e.g. "maple-tiger-42"
const WORDS = ['maple', 'tiger', 'river', 'cloud', 'lotus', 'amber', 'cedar', 'falcon', 'pearl', 'sunny', 'ocean', 'mango'];
export function generatePassword() {
  const pick = () => WORDS[Math.floor(Math.random() * WORDS.length)];
  return `${pick()}-${pick()}-${Math.floor(10 + Math.random() * 90)}`;
}
