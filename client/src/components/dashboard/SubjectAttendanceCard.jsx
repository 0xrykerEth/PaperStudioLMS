// Attendance percentage per subject (all marks so far), lowest first so problems stand out.
export default function SubjectAttendanceCard({ subjects }) {
  const list = [...subjects].sort((a, b) => (a.percent ?? 100) - (b.percent ?? 100));
  return (
    <article className="card highlight-card subject-attendance">
      <div className="highlight-top">
        <div><span className="eyebrow">BY SUBJECT · THIS TERM</span><h3>Attendance by subject</h3></div>
      </div>
      {list.length === 0 ? <p className="percentile">No attendance marked yet.</p> : (
        <div className="subject-bars">
          {list.map((s) => (
            <div className="subject-bar" key={s.subject._id}>
              <span className="subject-bar-label">{s.subject.name}</span>
              <span className="subject-bar-track"><span className={s.percent < 75 ? 'low' : ''} style={{ width: `${s.percent ?? 0}%` }} /></span>
              <strong className={s.percent < 75 ? 'low-text' : ''}>{Math.round(s.percent ?? 0)}%</strong>
            </div>
          ))}
        </div>
      )}
    </article>
  );
}
