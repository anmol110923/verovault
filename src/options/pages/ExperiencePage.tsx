import { newId, type Education, type Experience } from '../../shared/schema';
import { Checkbox, PageHeader, TextAreaField, TextField } from '../../ui/form';
import { ListEditor, SaveIndicator } from '../components';
import { dateRange } from '../lib';
import { useProfile } from '../state/profile';

const grid = 'grid gap-4 sm:grid-cols-2';

export function ExperiencePage() {
  const { profile, update } = useProfile();
  return (
    <div>
      <PageHeader
        title="Experience"
        description="Most recent first. The top entry fills “current company” and “current title”."
        aside={<SaveIndicator />}
      />
      <ListEditor<Experience>
        items={profile.experience}
        onChange={(experience) => update((p) => ({ ...p, experience }))}
        create={() => ({ id: newId(), company: '', title: '', location: '', startDate: '', endDate: '', current: false, description: '' })}
        itemLabel={(x, i) =>
          [x.title, x.company].filter(Boolean).join(' at ') || `Position ${i + 1}`
        }
        addLabel="Add position"
        emptyTitle="No experience added yet"
        emptyHint="Add your roles once and reuse them on every application."
        render={(x, set) => (
          <div className={grid}>
            <TextField label="Job title" value={x.title} onChange={(title) => set({ ...x, title })} />
            <TextField label="Company" value={x.company} onChange={(company) => set({ ...x, company })} />
            <TextField label="Location" value={x.location} onChange={(location) => set({ ...x, location })} placeholder="e.g. Remote, Berlin" />
            <div className="flex items-end pb-2">
              <Checkbox
                label="I currently work here"
                checked={x.current}
                onChange={(current) => set({ ...x, current, endDate: current ? '' : x.endDate })}
              />
            </div>
            <TextField label="Start" type="month" value={x.startDate} onChange={(startDate) => set({ ...x, startDate })} />
            <TextField
              label="End"
              type="month"
              value={x.endDate}
              disabled={x.current}
              onChange={(endDate) => set({ ...x, endDate })}
              hint={dateRange(x.startDate, x.endDate, x.current) || undefined}
            />
            <TextAreaField
              label="Description"
              value={x.description}
              onChange={(description) => set({ ...x, description })}
              rows={5}
              counter
              className="sm:col-span-2"
              placeholder="Responsibilities and achievements. One per line works well."
            />
          </div>
        )}
      />
    </div>
  );
}

export function EducationPage() {
  const { profile, update } = useProfile();
  return (
    <div>
      <PageHeader title="Education" description="Most recent first." aside={<SaveIndicator />} />
      <ListEditor<Education>
        items={profile.education}
        onChange={(education) => update((p) => ({ ...p, education }))}
        create={() => ({ id: newId(), school: '', degree: '', fieldOfStudy: '', startDate: '', endDate: '', gpa: '' })}
        itemLabel={(e, i) => e.school || `School ${i + 1}`}
        addLabel="Add education"
        emptyTitle="No education added yet"
        render={(e, set) => (
          <div className={grid}>
            <TextField label="School" value={e.school} onChange={(school) => set({ ...e, school })} className="sm:col-span-2" />
            <TextField label="Degree" value={e.degree} onChange={(degree) => set({ ...e, degree })} placeholder="e.g. B.Sc." />
            <TextField
              label="Field of study"
              value={e.fieldOfStudy}
              onChange={(fieldOfStudy) => set({ ...e, fieldOfStudy })}
              placeholder="e.g. Computer Science"
            />
            <TextField label="Start" type="month" value={e.startDate} onChange={(startDate) => set({ ...e, startDate })} />
            <TextField
              label="End (or expected)"
              type="month"
              value={e.endDate}
              onChange={(endDate) => set({ ...e, endDate })}
            />
            <TextField label="GPA / grade" value={e.gpa} onChange={(gpa) => set({ ...e, gpa })} placeholder="e.g. 3.8 / 4.0" />
          </div>
        )}
      />
    </div>
  );
}
