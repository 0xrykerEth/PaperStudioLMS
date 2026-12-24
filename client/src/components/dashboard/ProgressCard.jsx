import { Link } from 'react-router-dom';
import Icon from '../Icon.jsx';

// subjects: [{ subject: { name, tone }, completed, total }] — chapters completed per subject
export default function ProgressCard({ subjects, link }) {
  return (
    <article className="card progress-card">
      <div className="section-heading">
        <div><span className="eyebrow">KEEP IT UP</span><h3>Syllabus progress</h3></div>
        <Link className="icon-button" aria-label="View syllabus" to={link}><Icon name="ArrowRight" size={15} /></Link>
      </div>
      {subjects.length === 0 ? <p className="page-note">Teachers haven't added chapters yet.</p> : (
        <div className="progress-list">
          {subjects.map(({ subject, completed, total }) => {
            const pct = total ? Math.round((completed / total) * 100) : 0;
            return (
              <div className="progress-item" key={subject._id}>
                <div className="progress-label"><span>{subject.name}</span><strong>{completed}/{total} · {pct}%</strong></div>
                <div className="progress-track"><span className={`progress-fill ${subject.tone || 'purple'}`} style={{ width: `${pct}%` }} /></div>
              </div>
            );
          })}
        </div>
      )}
    </article>
  );
}
