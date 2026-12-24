import { Link } from 'react-router-dom';
import Icon from '../Icon.jsx';

const STATUS_TEXT = { present: 'Marked present', late: 'Marked late', absent: 'Marked absent', leave: 'Marked on leave' };
const when = (iso) => new Date(iso).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' });

// month: { percent, attended, missed, total }, last: { status, subject, by, at }
export default function AttendanceCard({ month, last, historyLink }) {
  const pct = month.percent ?? 0;
  const ok = last && (last.status === 'present' || last.status === 'late');
  return (
    <article className="card attendance-card">
      <div className="card-heading">
        <div><h3>Attendance overview</h3><p>This month <span>·</span> {month.total} periods marked</p></div>
        <Link className="icon-button" aria-label="Attendance details" to={historyLink}><Icon name="ArrowRight" size={15} /></Link>
      </div>
      <div className="attendance-content">
        <div className="attendance-ring" style={{ background: `conic-gradient(#7958dc 0 ${pct}%, #eeeaf7 ${pct}% 100%)` }}>
          <div><strong>{month.percent === null ? '—' : `${Math.round(pct)}%`}</strong><span>attendance</span></div>
        </div>
        <div className="attendance-stats">
          <strong>{month.attended} <span>periods attended</span></strong>
          <span className="missed">{month.missed} periods missed</span>
          {last && (
            <div className={ok ? 'verified' : 'verified not-ok'}>
              <span className="check"><Icon name={ok ? 'Check' : 'X'} size={12} /></span>
              <span>{STATUS_TEXT[last.status]}{last.subject ? ` · ${last.subject}` : ''}<small>{when(last.at)}{last.by ? ` · ${last.by}` : ''}</small></span>
            </div>
          )}
        </div>
      </div>
      <Link className="text-button" to={historyLink}>View attendance history <Icon name="ArrowRight" size={12} /></Link>
    </article>
  );
}
