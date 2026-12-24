import { Link } from 'react-router-dom';
import Icon from '../Icon.jsx';

// lesson: { whenLabel, subject, teacher, room, timing: { label, start, end } } or null
export default function SessionHero({ lesson, syllabusLink }) {
  if (!lesson) {
    return (
      <article className="hero">
        <div className="hero-copy">
          <div className="eyebrow">NEXT CLASS</div>
          <h2>No classes scheduled</h2>
          <p>The timetable for your class hasn't been set up yet.</p>
        </div>
      </article>
    );
  }
  return (
    <article className="hero">
      <div className="hero-copy">
        <div className="eyebrow"><span className="live-dot" />{lesson.whenLabel === 'NOW' ? 'IN CLASS NOW' : 'NEXT CLASS'} <span>·</span> {lesson.whenLabel === 'NOW' ? lesson.timing?.label?.toUpperCase() : lesson.whenLabel}</div>
        <h2>{lesson.subject.name}{lesson.timing && <> <span>—</span> {lesson.timing.label}</>}</h2>
        <p>{lesson.timing ? `${lesson.timing.start} – ${lesson.timing.end}` : ''}{lesson.room && <><i /> {lesson.room}</>}{lesson.teacher && <><i /> {lesson.teacher}</>}</p>
        <Link className="button button-primary" to={syllabusLink}>View syllabus <Icon name="ArrowRight" size={13} /></Link>
      </div>
      <div className="hero-art" aria-hidden="true">
        <div className="hero-glow" />
        <div className="hero-sheet"><div /><div /><div /><div /><div /></div>
        <span className="spark spark-one">✳</span><span className="spark spark-two">✦</span>
      </div>
    </article>
  );
}
