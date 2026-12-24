import { useLocation } from 'react-router-dom';
import PageHeader from '../components/PageHeader.jsx';
import { NAVIGATION } from '../navigation.js';

// Placeholder for sections that later phases will build.
export default function ComingSoon({ role }) {
  const { pathname } = useLocation();
  const section = pathname.split('/').filter(Boolean)[1] || '';
  const item = NAVIGATION[role].find((n) => n.path === section);
  return (
    <>
      <PageHeader title={item?.label || 'Not found'} />
      <div className="placeholder-card card">
        <h3>{item ? 'Coming soon' : "This page doesn't exist"}</h3>
        <p>{item?.phase ? `Planned for phase ${item.phase} of the build.` : 'Use the menu on the left to find your way.'}</p>
      </div>
    </>
  );
}
