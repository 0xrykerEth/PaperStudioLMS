import { useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import PageHeader from '../../components/PageHeader.jsx';
import Icon from '../../components/Icon.jsx';
import { PageBody, ErrorNote, Empty, SubjectChip, Loading } from '../../components/ui.jsx';
import { api } from '../../api/client.js';

export default function ClassesPage() {
  return (
    <>
      <PageHeader title="Classes & subjects" subtitle={['Set these up before building the routine']} />
      <PageBody>
        <div className="two-col">
          <ClassesCard />
          <SubjectsCard />
        </div>
      </PageBody>
    </>
  );
}

function ClassesCard() {
  const { open } = useOutletContext();
  const queryClient = useQueryClient();
  const { data, error, isPending } = useQuery({ queryKey: ['principal', 'classes'], queryFn: () => api('/principal/classes') });
  const [grade, setGrade] = useState('');
  const [sections, setSections] = useState('A');

  const add = useMutation({
    mutationFn: () => api('/principal/classes', { method: 'POST', body: { grade, sections } }),
    onSuccess: ({ created, skipped }) => {
      queryClient.invalidateQueries({ queryKey: ['principal'] });
      open(created.length ? `Added ${created.map((c) => c.name).join(', ')}${skipped.length ? ` (already had ${skipped.join(', ')})` : ''}` : 'Those sections already exist');
      setSections('A');
    },
  });
  const remove = useMutation({
    mutationFn: (cls) => api(`/principal/classes/${cls._id}`, { method: 'DELETE' }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['principal'] }); open('Section removed'); },
  });

  // Group sections under their class: { "Class 9": [A, B], "Class 10": [A] }
  const groups = [];
  for (const cls of data?.classes || []) {
    const group = groups.find((g) => g.grade === cls.grade);
    if (group) group.sections.push(cls); else groups.push({ grade: cls.grade, sections: [cls] });
  }

  return (
    <section className="card panel">
      <div className="panel-head"><h3>Classes &amp; sections</h3><span className="muted">{data?.classes.length || 0} sections</span></div>
      <form className="inline-form" onSubmit={(e) => { e.preventDefault(); add.mutate(); }}>
        <input className="input" list="grade-options" placeholder="Class, e.g. Class 6" value={grade} onChange={(e) => setGrade(e.target.value)} />
        <datalist id="grade-options">{groups.map((g) => <option key={g.grade} value={g.grade} />)}</datalist>
        <input className="input input-short" placeholder="Sections: A, B" value={sections} onChange={(e) => setSections(e.target.value)} />
        <button className="button btn-primary" disabled={add.isPending}>Add</button>
      </form>
      <ErrorNote error={add.error || remove.error || error} />
      {isPending ? <Loading /> : groups.length === 0 ? <Empty title="No classes yet">Add one above, e.g. "Class 1" with sections "A, B".</Empty> : (
        <div className="class-list">
          {groups.map((g) => (
            <div className="class-row" key={g.grade}>
              <strong>{g.grade}</strong>
              <div className="chip-row">
                {g.sections.map((cls) => (
                  <span className="section-chip" key={cls._id}
                    title={cls.teachers.length ? `Teachers: ${cls.teachers.map((t) => t.name).join(', ')}` : 'No teachers assigned in the routine yet'}>
                    <Link to={`../students?class=${cls._id}`}><b>{cls.section}</b></Link>
                    <small>{cls.studentCount} students · {cls.periodsPerWeek} periods</small>
                    <button type="button" aria-label={`Remove ${cls.name}`}
                      onClick={() => window.confirm(`Remove ${cls.name}?`) && remove.mutate(cls)}><Icon name="X" size={10} /></button>
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function SubjectsCard() {
  const { open } = useOutletContext();
  const queryClient = useQueryClient();
  const { data, error, isPending } = useQuery({ queryKey: ['principal', 'subjects'], queryFn: () => api('/principal/subjects') });
  const [name, setName] = useState('');

  const add = useMutation({
    mutationFn: () => api('/principal/subjects', { method: 'POST', body: { name } }),
    onSuccess: ({ subject }) => { queryClient.invalidateQueries({ queryKey: ['principal'] }); open(`Added ${subject.name}`); setName(''); },
  });
  const remove = useMutation({
    mutationFn: (subject) => api(`/principal/subjects/${subject._id}`, { method: 'DELETE' }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['principal'] }); open('Subject removed'); },
  });

  return (
    <section className="card panel">
      <div className="panel-head"><h3>Subjects</h3><span className="muted">{data?.subjects.length || 0} subjects</span></div>
      <form className="inline-form" onSubmit={(e) => { e.preventDefault(); add.mutate(); }}>
        <input className="input" placeholder="Subject name, e.g. Biology" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="button btn-primary" disabled={add.isPending}>Add</button>
      </form>
      <ErrorNote error={add.error || remove.error || error} />
      {isPending ? <Loading /> : data.subjects.length === 0 ? <Empty title="No subjects yet" /> : (
        <div className="chip-row chip-row-loose">
          {data.subjects.map((s) => (
            <SubjectChip key={s._id} subject={s} onRemove={() => window.confirm(`Remove ${s.name}?`) && remove.mutate(s)} />
          ))}
        </div>
      )}
    </section>
  );
}
