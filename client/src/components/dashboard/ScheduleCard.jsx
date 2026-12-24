import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../Icon.jsx';

const TONE = { purple: 'lavender', blue: 'blue', pink: 'pink', green: 'green', orange: 'orange' };

// lessons: [{ period, timing: { start }, subject: { name, tone }, teacher, room }]
export default function ScheduleCard({ dateLabel, lessons, isWorkingDay, link }) {
  // The list scrolls inside the card; open it at the period that's on now (or next)
  const listRef = useRef(null);
  const now = new Date().toTimeString().slice(0, 5);
  const currentIndex = lessons.findIndex((l) => l.timing && l.timing.end > now);
  useEffect(() => {
    const list = listRef.current;
    const row = currentIndex > 0 ? list?.children[currentIndex] : null;
    if (list && row) list.scrollTop = row.offsetTop - list.offsetTop - 4;
  }, [currentIndex, lessons.length]);

  return (
    <article className="card schedule-card">
      <div className="section-heading">
        <div><span className="eyebrow">{dateLabel}</span><h3>Today's schedule</h3></div>
        <Link className="icon-button" aria-label="Open full schedule" to={link}><Icon name="ArrowRight" size={15} /></Link>
      </div>
      {!isWorkingDay ? <p className="page-note">No school today.</p> : lessons.length === 0 ? <p className="page-note">No classes today.</p> : (
        <div className="schedule-list" ref={listRef}>
          {lessons.map((l, i) => (
            <div className={i === currentIndex ? 'schedule-row is-current' : 'schedule-row'} key={l.period}>
              <span className="schedule-time">{l.timing?.start}</span>
              <span className={`schedule-class ${TONE[l.subject?.tone] || 'lavender'}`}>
                <strong>{l.subject?.name}</strong><small>{[l.teacher, l.room].filter(Boolean).join(' · ') || l.timing?.label}</small>
              </span>
            </div>
          ))}
        </div>
      )}
    </article>
  );
}
