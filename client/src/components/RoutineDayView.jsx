import { useState } from 'react';
import { Link } from 'react-router-dom';
import { DAY_NAMES, DAY_SHORT, isoWeekday } from '../utils/dates.js';

// Phone-friendly timetable: day tabs + that day's periods as a list.
// Used next to the weekly table (which is hidden on small screens).
// describe(slot) → { title, detail, tone, to? }
export default function RoutineDayView({ days, periods, slots, describe }) {
  const today = isoWeekday();
  const [day, setDay] = useState(days.includes(today) ? today : days[0]);
  const lessons = periods.map((p, i) => ({ timing: p, period: i + 1, slot: slots.find((s) => s.day === day && s.period === i + 1) }));
  const count = lessons.filter((l) => l.slot).length;

  return (
    <div className="day-view">
      <div className="day-tabs" role="tablist" aria-label="Day">
        {days.map((d) => (
          <button key={d} role="tab" aria-selected={d === day} className={d === day ? 'on' : ''} onClick={() => setDay(d)}>
            <span>{DAY_SHORT[d]}</span>
            {d === today && <i aria-label="today" />}
          </button>
        ))}
      </div>
      <div className="card day-list">
        <div className="day-list-head">
          <strong>{DAY_NAMES[day]}{day === today ? ' · Today' : ''}</strong>
          <span className="muted small">{count} period{count === 1 ? '' : 's'}</span>
        </div>
        {lessons.map(({ timing, period, slot }) => {
          const info = slot ? describe(slot) : null;
          const body = info ? (
            <span className={`schedule-class ${info.tone}`}>
              <strong>{info.title}</strong>
              {info.detail && <small>{info.detail}</small>}
            </span>
          ) : <span className="day-free">Free period</span>;
          return (
            <div className="day-row" key={period}>
              <span className="day-time"><strong>{timing.start}</strong><small>{timing.label}</small></span>
              {info?.to ? <Link to={info.to} className="day-link">{body}</Link> : body}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// Subject colour → schedule card colour class
export const TONE_CLASS = { purple: 'lavender', blue: 'blue', pink: 'pink', green: 'green', orange: 'orange' };
