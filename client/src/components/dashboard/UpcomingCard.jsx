import { Link } from 'react-router-dom';
import Icon from '../Icon.jsx';

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

// assignments: [{ _id, title, subject, dueAt, maxMarks }] — already released and not yet due
export default function UpcomingCard({ assignments, link }) {
  return (
    <article className="card upcoming-card">
      <div className="section-heading">
        <div><span className="eyebrow">ON YOUR RADAR</span><h3>Upcoming assignments</h3></div>
        <Link className="text-button" to={link}>View all <Icon name="ArrowRight" size={12} /></Link>
      </div>
      {assignments.length === 0 ? <p className="page-note">Nothing due right now.</p> : (
        <div className="upcoming-list">
          {assignments.map((a) => {
            const due = new Date(a.dueAt);
            return (
              <Link className="upcoming-row" key={a._id} to={link}>
                <span className="date-tile date-assignment"><strong>{due.getDate()}</strong><small>{MONTHS[due.getMonth()]}</small></span>
                <span className="upcoming-info">
                  <strong>{a.title}</strong>
                  <small>{a.subject?.name} · due {due.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}{a.maxMarks ? ` · ${a.maxMarks} marks` : ''}</small>
                </span>
                <span className="kind-pill assignment"><Icon name="ClipboardList" size={11} />Assignment</span>
                <Icon name="ArrowRight" className="row-arrow" size={14} />
              </Link>
            );
          })}
        </div>
      )}
    </article>
  );
}
