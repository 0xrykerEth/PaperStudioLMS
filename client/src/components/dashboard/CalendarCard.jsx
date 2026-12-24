import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../Icon.jsx';

const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const dateKey = (year, month, day) => `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
export const monthKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

// Controlled: the parent decides which month is shown (and loads its data).
// attendanceByDate: { '2026-12-01': 'present' | 'absent' | 'partial' }, eventsByDate: { '2026-12-18': 'assignment' }
export default function CalendarCard({ month, onMonthChange, selectedDate, attendanceByDate = {}, eventsByDate = {}, link, loading }) {
  const year = month.getFullYear();
  const m = month.getMonth();
  const days = useMemo(() => {
    const offset = (new Date(year, m, 1).getDay() + 6) % 7;
    const count = new Date(year, m + 1, 0).getDate();
    return [...Array(offset).fill(null), ...Array.from({ length: count }, (_, i) => i + 1)];
  }, [year, m]);

  return (
    <article className={loading ? 'card calendar-card is-loading' : 'card calendar-card'}>
      <div className="calendar-header">
        <div><span className="eyebrow">YOUR MONTH AT A GLANCE</span><h3>{monthNames[m]} <span>{year}</span></h3></div>
        <div className="month-controls">
          <button onClick={() => onMonthChange(new Date(year, m - 1, 1))} aria-label="Previous month"><Icon name="ArrowLeft" size={14} /></button>
          <button onClick={() => onMonthChange(new Date(year, m + 1, 1))} aria-label="Next month"><Icon name="ArrowRight" size={14} /></button>
        </div>
      </div>
      <div className="calendar-caption">
        <span>Attendance &amp; assignment due dates</span>
        {link && <Link to={link}>Details <Icon name="ArrowRight" size={11} /></Link>}
      </div>
      <div className="weekdays">{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={`${d}-${i}`}>{d}</span>)}</div>
      <div className="calendar-days">
        {days.map((day, index) => {
          if (!day) return <span key={`blank-${index}`} />;
          const key = dateKey(year, m, day);
          const status = key === selectedDate ? 'selected' : attendanceByDate[key] || '';
          return (
            <span key={day} className={`calendar-day ${status}`} title={attendanceByDate[key] ? `${key}: ${attendanceByDate[key]}` : key}>
              {day}
              {eventsByDate[key] && <i className="event-dot" />}
            </span>
          );
        })}
      </div>
      <div className="calendar-legend">
        <span><i className="legend-dot present-dot" />Present</span>
        <span><i className="legend-dot absent-dot" />Absent</span>
        <span><i className="legend-dot partial-dot" />Partly present</span>
        <span><i className="legend-dot assignment-dot" />Assignment due</span>
      </div>
    </article>
  );
}
