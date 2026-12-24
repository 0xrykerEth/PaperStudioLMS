import { useState } from 'react';
import { useAuth } from '../auth/AuthProvider.jsx';

const KEY = 'pt_child';
const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const write = (id) => { try { localStorage.setItem(KEY, id); } catch { /* storage unavailable: choice lasts until reload */ } };

// Whose portal are we showing? A student sees themself; a parent sees the child they picked
// (remembered across pages). Every student/parent page uses this, so the same pages serve both roles.
export function useViewedStudent() {
  const { user } = useAuth();
  const [childId, setChildId] = useState(read);
  if (user.role !== 'parent') {
    return { studentId: user._id, firstName: user.name.split(' ')[0], isParent: false };
  }
  const children = user.children || [];
  const child = children.find((c) => c._id === childId) || children[0];
  return {
    studentId: child?._id,
    firstName: child?.name.split(' ')[0],
    isParent: true,
    children,
    child,
    choose: (id) => { write(id); setChildId(id); },
  };
}

// Strip shown to parents above every page: whose data this is, plus a switcher for several children.
export function ParentBanner({ viewed, what = 'progress' }) {
  if (!viewed.isParent || !viewed.child) return null;
  return (
    <div className="parent-banner">
      <span>Viewing <strong>{viewed.firstName}'s</strong> {what} (read-only)</span>
      {viewed.children.length > 1 && (
        <select value={viewed.child._id} onChange={(e) => viewed.choose(e.target.value)} aria-label="Choose child">
          {viewed.children.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
        </select>
      )}
    </div>
  );
}

export function NoChildLinked() {
  return (
    <div className="card placeholder-card">
      <h3>No student linked yet</h3>
      <p>Ask the school office to link your child to your account.</p>
    </div>
  );
}
