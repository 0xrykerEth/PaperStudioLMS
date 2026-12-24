import { useEffect, useState } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import PageHeader from '../../components/PageHeader.jsx';
import Icon from '../../components/Icon.jsx';
import VideoEmbed from '../../components/VideoEmbed.jsx';
import { PageBody, ErrorNote, Empty, Loading } from '../../components/ui.jsx';
import { api } from '../../api/client.js';
import { LinkList } from './AssignmentsPage.jsx';

export const CHAPTER_STATUSES = [
  { value: 'not_started', label: 'Not started' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
];

export function SyllabusProgress({ chapters }) {
  const done = chapters.filter((c) => c.status === 'completed').length;
  const pct = chapters.length ? Math.round((done / chapters.length) * 100) : 0;
  return (
    <div className="syllabus-progress">
      <div className="progress-label"><span>{done} of {chapters.length} chapters completed</span><strong>{pct}%</strong></div>
      <div className="progress-track"><span className="progress-fill" style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

// /teacher/syllabus?class=<id>&subject=<id>
export default function TeacherSyllabusPage() {
  const [params, setParams] = useSearchParams();
  const classes = useQuery({ queryKey: ['teacher', 'classes'], queryFn: () => api('/teacher/classes') });
  const myClasses = classes.data?.classes || [];
  const cls = myClasses.find((c) => c._id === params.get('class')) || myClasses[0];
  const subject = cls?.subjects.find((s) => s._id === params.get('subject')) || cls?.subjects[0];
  const choose = (classId, subjectId) => setParams({ class: classId, subject: subjectId });

  const key = ['teacher', 'syllabus', cls?._id, subject?._id];
  const chapters = useQuery({
    queryKey: key,
    queryFn: () => api(`/teacher/syllabus?batch=${cls._id}&subject=${subject._id}`),
    enabled: Boolean(cls && subject),
  });
  const list = chapters.data?.chapters || [];
  const [newTitle, setNewTitle] = useState('');
  const [openId, setOpenId] = useState(null);
  const { open } = useOutletContext();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['teacher', 'syllabus'] });

  const add = useMutation({
    mutationFn: () => api('/teacher/syllabus', { method: 'POST', body: { batch: cls._id, subject: subject._id, title: newTitle } }),
    onSuccess: ({ chapter }) => { setNewTitle(''); setOpenId(chapter._id); refresh(); },
  });
  const reorder = useMutation({
    mutationFn: (ids) => api('/teacher/syllabus/order', { method: 'PUT', body: { batch: cls._id, subject: subject._id, ids } }),
    onMutate: (ids) => queryClient.setQueryData(key, { chapters: ids.map((id) => list.find((c) => c._id === id)) }),
    onSettled: refresh,
  });
  const move = (index, delta) => {
    const ids = list.map((c) => c._id);
    const [moved] = ids.splice(index, 1);
    ids.splice(index + delta, 0, moved);
    reorder.mutate(ids);
  };

  return (
    <>
      <PageHeader title="Syllabus" subtitle={cls && subject ? [cls.name, subject.name] : []} />
      <PageBody>
        {classes.data && !myClasses.length ? (
          <div className="card"><Empty title="No classes assigned yet">You can build a syllabus once the principal adds you to a class in the routine.</Empty></div>
        ) : !cls ? <Loading /> : (
          <>
            <div className="toolbar">
              <select className="input select" value={cls._id} aria-label="Class"
                onChange={(e) => { const next = myClasses.find((c) => c._id === e.target.value); choose(next._id, next.subjects[0]?._id); }}>
                {myClasses.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
              </select>
              {cls.subjects.length > 1 ? (
                <select className="input select" value={subject?._id} onChange={(e) => choose(cls._id, e.target.value)} aria-label="Subject">
                  {cls.subjects.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
                </select>
              ) : <span className={`chip tone-${subject?.tone}`}>{subject?.name}</span>}
              <span className="toolbar-spacer" />
              {list.length > 0 && <SyllabusProgress chapters={list} />}
            </div>
            <ErrorNote error={chapters.error || add.error || reorder.error} />
            {chapters.isPending ? <Loading /> : (
              <div className="chapter-list">
                {list.length === 0 && <div className="card"><Empty title="No chapters yet">Add the chapters in the order you'll teach them. Students of {cls.name} will see them.</Empty></div>}
                {list.map((chapter, i) => (
                  <ChapterEditor key={chapter._id} chapter={chapter} index={i} total={list.length}
                    isOpen={openId === chapter._id} onToggle={() => setOpenId(openId === chapter._id ? null : chapter._id)}
                    onMove={(delta) => move(i, delta)} onChanged={refresh} toast={open} />
                ))}
                <form className="card add-chapter" onSubmit={(e) => { e.preventDefault(); if (newTitle.trim()) add.mutate(); }}>
                  <span className="chapter-num">{list.length + 1}</span>
                  <input className="input" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="New chapter name, e.g. Light: reflection and refraction" />
                  <button className="button btn-primary" disabled={!newTitle.trim() || add.isPending}>Add chapter</button>
                </form>
              </div>
            )}
          </>
        )}
      </PageBody>
    </>
  );
}

function ChapterEditor({ chapter, index, total, isOpen, onToggle, onMove, onChanged, toast }) {
  const [editingTitle, setEditingTitle] = useState(false);
  const [title, setTitle] = useState(chapter.title);
  const [description, setDescription] = useState(chapter.description || '');
  const [topic, setTopic] = useState('');
  const [link, setLink] = useState({ url: '', title: '' });
  const [confirmDelete, setConfirmDelete] = useState(false);
  useEffect(() => { setTitle(chapter.title); setDescription(chapter.description || ''); }, [chapter.title, chapter.description]);

  const patch = useMutation({
    mutationFn: (body) => api(`/teacher/syllabus/${chapter._id}`, { method: 'PATCH', body }),
    onSuccess: onChanged,
  });
  const remove = useMutation({
    mutationFn: () => api(`/teacher/syllabus/${chapter._id}`, { method: 'DELETE' }),
    onSuccess: () => { toast('Chapter deleted'); onChanged(); },
  });
  const save = (body, after) => patch.mutate(body, { onSuccess: after });
  const resources = chapter.resources || [];
  const topics = chapter.topics || [];

  return (
    <article className={`card chapter status-${chapter.status}${isOpen ? ' open' : ''}`}>
      <div className="chapter-head">
        <span className="chapter-num">{index + 1}</span>
        {editingTitle ? (
          <form className="chapter-title-form" onSubmit={(e) => { e.preventDefault(); save({ title }, () => setEditingTitle(false)); }}>
            <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
            <button className="button btn-primary">Save</button>
            <button type="button" className="button btn-ghost" onClick={() => { setTitle(chapter.title); setEditingTitle(false); }}>Cancel</button>
          </form>
        ) : (
          <button className="chapter-title" onClick={onToggle} aria-expanded={isOpen}>
            <strong>{chapter.title}</strong>
            <small>{topics.length} topic{topics.length === 1 ? '' : 's'} · {resources.length} resource{resources.length === 1 ? '' : 's'}</small>
          </button>
        )}
        <select className={`input select status-select s-${chapter.status}`} value={chapter.status} aria-label="Chapter status"
          onChange={(e) => save({ status: e.target.value })}>
          {CHAPTER_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
        <div className="chapter-tools">
          <button className="icon-button" disabled={index === 0} onClick={() => onMove(-1)} aria-label="Move up" title="Move up"><Icon name="ArrowLeft" size={13} style={{ transform: 'rotate(90deg)' }} /></button>
          <button className="icon-button" disabled={index === total - 1} onClick={() => onMove(1)} aria-label="Move down" title="Move down"><Icon name="ArrowLeft" size={13} style={{ transform: 'rotate(-90deg)' }} /></button>
          <button className="icon-button" onClick={onToggle} aria-label={isOpen ? 'Collapse' : 'Expand'}><Icon name="ArrowRight" size={13} style={{ transform: isOpen ? 'rotate(90deg)' : 'none' }} /></button>
        </div>
      </div>

      {isOpen && (
        <div className="chapter-body">
          <div className="chapter-section">
            <span className="field-label">About this chapter (optional)</span>
            <textarea className="input textarea" rows={2} value={description} onChange={(e) => setDescription(e.target.value)}
              onBlur={() => description !== (chapter.description || '') && save({ description })} placeholder="What students will learn, exam weightage…" />
          </div>

          <div className="chapter-section">
            <span className="field-label">Important topics</span>
            {topics.length > 0 && (
              <ul className="topic-list">
                {topics.map((t, i) => (
                  <li key={`${t}-${i}`}>{t}<button className="icon-button" aria-label={`Remove ${t}`} onClick={() => save({ topics: topics.filter((_, j) => j !== i) })}><Icon name="X" size={11} /></button></li>
                ))}
              </ul>
            )}
            <form className="inline-form" onSubmit={(e) => { e.preventDefault(); if (topic.trim()) save({ topics: [...topics, topic] }, () => setTopic('')); }}>
              <input className="input" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. Balancing chemical equations" />
              <button className="button btn-ghost" disabled={!topic.trim()}>Add topic</button>
            </form>
          </div>

          <div className="chapter-section">
            <span className="field-label">Study material & videos</span>
            {resources.length > 0 && (
              <div className="resource-list">
                {resources.map((r, i) => (
                  <div className="resource" key={r._id || i}>
                    {r.kind === 'video' ? <VideoEmbed videoId={r.videoId} title={r.title} /> : <LinkList links={[{ url: r.url, label: r.title }]} />}
                    <button className="btn-link" onClick={() => save({ resources: resources.filter((_, j) => j !== i) })}>Remove</button>
                  </div>
                ))}
              </div>
            )}
            <form className="inline-form" onSubmit={(e) => { e.preventDefault(); if (link.url.trim()) save({ resources: [...resources, link] }, () => setLink({ url: '', title: '' })); }}>
              <input className="input" value={link.url} onChange={(e) => setLink({ ...link, url: e.target.value })} placeholder="Paste a YouTube or study link" />
              <input className="input input-short" value={link.title} onChange={(e) => setLink({ ...link, title: e.target.value })} placeholder="Title (optional)" />
              <button className="button btn-ghost" disabled={!link.url.trim()}>Add</button>
            </form>
            <p className="field-hint">YouTube links (public or unlisted) play inside the app. Other links open in a new tab.</p>
          </div>

          <div className="chapter-actions">
            <button className="btn-link" onClick={() => setEditingTitle(true)}>Rename chapter</button>
            {confirmDelete
              ? <><span className="field-hint">Delete this chapter and everything in it?</span><button className="button btn-danger-solid" onClick={() => remove.mutate()} disabled={remove.isPending}>Yes, delete</button><button className="btn-link" onClick={() => setConfirmDelete(false)}>Cancel</button></>
              : <button className="btn-link danger" onClick={() => setConfirmDelete(true)}>Delete chapter</button>}
          </div>
        </div>
      )}
      <ErrorNote error={patch.error || remove.error} />
    </article>
  );
}
