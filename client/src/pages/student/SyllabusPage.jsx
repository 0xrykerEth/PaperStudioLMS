import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import PageHeader from '../../components/PageHeader.jsx';
import Icon from '../../components/Icon.jsx';
import VideoEmbed from '../../components/VideoEmbed.jsx';
import { PageBody, ErrorNote, Empty, Loading } from '../../components/ui.jsx';
import { useViewedStudent, ParentBanner, NoChildLinked } from '../../hooks/useViewedStudent.jsx';
import { api } from '../../api/client.js';
import { shortDate } from '../../utils/dates.js';
import { LinkList } from '../teacher/AssignmentsPage.jsx';
import { SyllabusProgress, CHAPTER_STATUSES } from '../teacher/SyllabusPage.jsx';

const statusLabel = Object.fromEntries(CHAPTER_STATUSES.map((s) => [s.value, s.label]));

// /student/syllabus and /parent/syllabus
export default function StudentSyllabusPage() {
  const viewed = useViewedStudent();
  const { data, error, isPending } = useQuery({
    queryKey: ['student', viewed.studentId, 'syllabus'],
    queryFn: () => api(`/students/${viewed.studentId}/syllabus`),
    enabled: Boolean(viewed.studentId),
  });
  const [subjectId, setSubjectId] = useState(null);
  const [openId, setOpenId] = useState(null);
  const subjects = data?.subjects || [];
  const current = subjects.find((s) => s.subject._id === subjectId) || subjects[0];
  if (viewed.isParent && !viewed.studentId) return <><PageHeader title="Syllabus" /><NoChildLinked /></>;

  return (
    <>
      <PageHeader title={viewed.isParent ? `${viewed.firstName}'s syllabus` : 'Syllabus'} subtitle={[data?.student?.batch?.name, current?.subject.name]} />
      <PageBody>
        <ParentBanner viewed={viewed} what="syllabus" />
        <ErrorNote error={error} />
        {isPending ? <Loading /> : subjects.length === 0 ? (
          <div className="card"><Empty title="No syllabus yet">Your teachers will add chapters, notes and videos here.</Empty></div>
        ) : (
          <>
            <div className="toolbar">
              <div className="chip-row">
                {subjects.map((s) => (
                  <button key={s.subject._id} className={s === current ? `chip chip-toggle tone-${s.subject.tone} on` : 'chip chip-toggle'}
                    onClick={() => { setSubjectId(s.subject._id); setOpenId(null); }}>
                    {s.subject.name} · {s.completed}/{s.chapters.length}
                  </button>
                ))}
              </div>
              <span className="toolbar-spacer" />
              <SyllabusProgress chapters={current.chapters} />
            </div>
            {current.teacher && <p className="page-note">Updated by {current.teacher}</p>}
            <div className="chapter-list">
              {current.chapters.map((c, i) => {
                const isOpen = openId === c._id;
                const hasContent = c.description || c.topics?.length || c.resources?.length;
                return (
                  <article key={c._id} className={`card chapter status-${c.status}${isOpen ? ' open' : ''}`}>
                    <button className="chapter-head chapter-head-button" onClick={() => setOpenId(isOpen ? null : c._id)} aria-expanded={isOpen}>
                      <span className="chapter-num">{c.status === 'completed' ? <Icon name="Check" size={12} /> : i + 1}</span>
                      <span className="chapter-title">
                        <strong>{c.title}</strong>
                        <small>{[c.topics?.length && `${c.topics.length} topics`, c.resources?.length && `${c.resources.length} resources`].filter(Boolean).join(' · ') || 'No material yet'}</small>
                      </span>
                      <span className={`status-pill ${c.status === 'completed' ? 'ok' : c.status === 'in_progress' ? 'warn' : 'off'}`}>
                        {c.status === 'completed' && c.completedOn ? `Completed ${shortDate(c.completedOn)}` : statusLabel[c.status]}
                      </span>
                      <Icon name="ArrowRight" size={13} className="chapter-caret" />
                    </button>
                    {isOpen && (
                      <div className="chapter-body">
                        {!hasContent && <p className="page-note">Your teacher hasn't added material for this chapter yet.</p>}
                        {c.description && <p className="assignment-text">{c.description}</p>}
                        {c.topics?.length > 0 && (
                          <div className="chapter-section">
                            <span className="field-label">Important topics</span>
                            <ul className="topic-list readonly">{c.topics.map((t, j) => <li key={j}>{t}</li>)}</ul>
                          </div>
                        )}
                        {c.resources?.length > 0 && (
                          <div className="chapter-section">
                            <span className="field-label">Study material & videos</span>
                            <div className="resource-list">
                              {c.resources.map((r, j) => (
                                <div className="resource" key={r._id || j}>
                                  {r.kind === 'video' ? <VideoEmbed videoId={r.videoId} title={r.title} /> : <LinkList links={[{ url: r.url, label: r.title }]} />}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </>
        )}
      </PageBody>
    </>
  );
}
