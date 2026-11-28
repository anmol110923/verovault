import { newId } from '../../shared/schema';
import { Card, PageHeader, TextField } from '../../ui/form';
import { ListEditor, ProfileText, SaveIndicator } from '../components';
import { isLikelyUrl, normalizeUrl } from '../lib';
import { useProfile } from '../state/profile';

const BAD_URL = <span className="text-amber-700">That doesn't look like a web address.</span>;

export function LinksPage() {
  const { profile, update } = useProfile();
  const { links } = profile;
  const hint = (v: string) => (isLikelyUrl(v) ? undefined : BAD_URL);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Links"
        description="Bare domains get https:// added when you leave the field."
        aside={<SaveIndicator />}
      />
      <Card>
        <div className="grid gap-4">
          <ProfileText section="links" field="linkedin" label="LinkedIn" type="url" inputMode="url" placeholder="linkedin.com/in/you" onBlurNormalize={normalizeUrl} hint={hint(links.linkedin)} />
          <ProfileText section="links" field="github" label="GitHub" type="url" inputMode="url" placeholder="github.com/you" onBlurNormalize={normalizeUrl} hint={hint(links.github)} />
          <ProfileText section="links" field="portfolio" label="Portfolio" type="url" inputMode="url" onBlurNormalize={normalizeUrl} hint={hint(links.portfolio)} />
          <ProfileText section="links" field="website" label="Personal website" type="url" inputMode="url" onBlurNormalize={normalizeUrl} hint={hint(links.website)} />
          <ProfileText section="links" field="twitter" label="X / Twitter" type="url" inputMode="url" onBlurNormalize={normalizeUrl} hint={hint(links.twitter)} />
        </div>
      </Card>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">Other links</h2>
        <ListEditor
          items={links.other}
          onChange={(other) => update((p) => ({ ...p, links: { ...p.links, other } }))}
          create={() => ({ id: newId(), label: '', url: '' })}
          itemLabel={(l, i) => l.label || `Link ${i + 1}`}
          addLabel="Add link"
          emptyTitle="No other links"
          emptyHint="e.g. Dribbble, Behance, Google Scholar, Stack Overflow"
          render={(l, set) => (
            <div className="grid gap-4 sm:grid-cols-[12rem_1fr]">
              <TextField label="Label" value={l.label} onChange={(label) => set({ ...l, label })} />
              <TextField
                label="URL"
                type="url"
                inputMode="url"
                value={l.url}
                onChange={(url) => set({ ...l, url })}
                onBlur={() => {
                  const url = normalizeUrl(l.url);
                  if (url !== l.url) set({ ...l, url });
                }}
                hint={hint(l.url)}
              />
            </div>
          )}
        />
      </section>
    </div>
  );
}
