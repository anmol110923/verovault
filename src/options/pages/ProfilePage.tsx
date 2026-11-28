import { newId, type CustomField } from '../../shared/schema';
import { Card, PageHeader, TagInput, TextField } from '../../ui/form';
import { AutofillToggle, ListEditor, ProfileText, ProfileYesNo, SaveIndicator } from '../components';
import { isLikelyEmail } from '../lib';
import { useProfile } from '../state/profile';

const grid = 'grid gap-4 sm:grid-cols-2';

export function ProfilePage() {
  const { profile, update } = useProfile();
  const emailOk = isLikelyEmail(profile.personal.email);

  return (
    <div className="space-y-6">
      <PageHeader title="Profile" description="The details VeroVault fills into forms for you." aside={<SaveIndicator />} />

      <Card title="Personal">
        <div className={grid}>
          <ProfileText section="personal" field="firstName" label="First name" />
          <ProfileText section="personal" field="lastName" label="Last name" />
          <ProfileText section="personal" field="middleName" label="Middle name" />
          <ProfileText section="personal" field="preferredName" label="Preferred name" />
          <ProfileText
            section="personal"
            field="email"
            label="Email"
            type="email"
            inputMode="email"
            hint={emailOk ? undefined : <span className="text-amber-700">That doesn't look like an email address.</span>}
          />
          <div className="grid grid-cols-[8.5rem_1fr] gap-2">
            <ProfileText section="personal" field="phoneCountryCode" label="Code" placeholder="+1" inputMode="tel" />
            <ProfileText section="personal" field="phone" label="Phone" type="tel" inputMode="tel" />
          </div>
          <ProfileText section="personal" field="pronouns" label="Pronouns" placeholder="e.g. she/her" />
          <ProfileText
            section="personal"
            field="dateOfBirth"
            label="Date of birth"
            type="date"
            hint="Off for autofill by default. Most applications shouldn't ask."
          />
        </div>
      </Card>

      <Card title="Address">
        <div className={grid}>
          <ProfileText section="address" field="line1" label="Address line 1" className="sm:col-span-2" />
          <ProfileText section="address" field="line2" label="Address line 2" className="sm:col-span-2" />
          <ProfileText section="address" field="city" label="City" />
          <ProfileText section="address" field="state" label="State / province / region" />
          <ProfileText section="address" field="postalCode" label="Postal / ZIP code" />
          <ProfileText section="address" field="country" label="Country" />
        </div>
      </Card>

      <Card title="Work preferences" description="Common screening questions on job applications.">
        <div className={grid}>
          <ProfileText
            section="work"
            field="workAuthorization"
            label="Work authorization"
            placeholder="e.g. Authorized to work in the US"
            className="sm:col-span-2"
          />
          <ProfileYesNo field="requiresSponsorship" label="Requires visa sponsorship" />
          <ProfileYesNo field="willingToRelocate" label="Willing to relocate" />
          <ProfileText section="work" field="noticePeriod" label="Notice period" placeholder="e.g. 2 weeks" />
          <ProfileText section="work" field="salaryExpectation" label="Salary expectation" placeholder="e.g. $120,000" />
        </div>
      </Card>

      <Card title="Skills">
        <TagInput
          label="Skills"
          values={profile.skills}
          onChange={(skills) => update((p) => ({ ...p, skills }))}
          placeholder="e.g. TypeScript, Figma, SQL"
          hint="Press Enter or comma to add. Paste a comma-separated list to add many."
        />
      </Card>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">Languages</h2>
        <ListEditor
          items={profile.languages}
          onChange={(languages) => update((p) => ({ ...p, languages }))}
          create={() => ({ id: newId(), language: '', proficiency: '' })}
          itemLabel={(l, i) => l.language || `Language ${i + 1}`}
          addLabel="Add language"
          emptyTitle="No languages yet"
          render={(l, set) => (
            <div className={grid}>
              <TextField label="Language" value={l.language} onChange={(language) => set({ ...l, language })} />
              <TextField
                label="Proficiency"
                value={l.proficiency}
                onChange={(proficiency) => set({ ...l, proficiency })}
                placeholder="e.g. Native, Fluent, Conversational"
              />
            </div>
          )}
        />
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-base font-semibold">Custom fields</h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Anything else you get asked often. Aliases are other ways forms might phrase the label.
          </p>
        </div>
        <ListEditor<CustomField>
          items={profile.customFields}
          onChange={(customFields) => update((p) => ({ ...p, customFields }))}
          create={() => ({ id: newId(), label: '', value: '', aliases: [] })}
          itemLabel={(f, i) => f.label || `Custom field ${i + 1}`}
          addLabel="Add custom field"
          emptyTitle="No custom fields yet"
          emptyHint="e.g. “Driver's license class”, “Security clearance”, “T-shirt size”"
          render={(f, set) => (
            <div className={grid}>
              <TextField label="Label" value={f.label} onChange={(label) => set({ ...f, label })} />
              <TextField
                label="Value"
                value={f.value}
                onChange={(value) => set({ ...f, value })}
                aside={<AutofillToggle path={`custom.${f.id}`} />}
              />
              <TagInput
                label="Aliases"
                values={f.aliases}
                onChange={(aliases) => set({ ...f, aliases })}
                className="sm:col-span-2"
              />
            </div>
          )}
        />
      </section>
    </div>
  );
}
