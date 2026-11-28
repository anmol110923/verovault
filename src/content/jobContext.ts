/**
 * Best guess at the company and role an application page is for, used to fill
 * {{company}} and {{role}} in Saved Answers. The user can edit both before inserting.
 */

const ATS_PATH = /(?:greenhouse\.io|lever\.co|ashbyhq\.com|workable\.com|recruitee\.com|smartrecruiters\.com|breezy\.hr|bamboohr\.com)$/;

function titleCaseSlug(slug: string): string {
  return slug
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

export function guessJobContext(doc: Document = document, url: string = location.href): { company: string; role: string } {
  let company = '';
  let role = '';
  const u = new URL(url);
  const host = u.hostname.replace(/^www\./, '');

  // Company slug from well-known applicant-tracking URLs (a fallback: slugs lose spaces and case).
  let slug = '';
  const firstSegment = u.pathname.split('/').filter(Boolean)[0] ?? '';
  if (ATS_PATH.test(host) && firstSegment && !/^(jobs?|embed|v\d|o|apply)$/i.test(firstSegment)) slug = titleCaseSlug(firstSegment);
  const workday = /^([a-z0-9-]+)\.wd\d+\.myworkdayjobs\.com$/.exec(host);
  if (!slug && workday) slug = titleCaseSlug(workday[1]!);

  const og = doc.querySelector<HTMLMetaElement>('meta[property="og:site_name"]')?.content?.trim() ?? '';
  const ogTitle = doc.querySelector<HTMLMetaElement>('meta[property="og:title"]')?.content?.trim();
  const title = (ogTitle || doc.title || '').trim();

  const at = /(?:job application for |apply for |application for )?(.+?) at (.+?)(?:\s[-|–—]\s.*)?$/i.exec(title);
  if (at) {
    role = at[1]!.replace(/^(job application for|apply for|application for)\s+/i, '').trim();
    company = at[2]!.trim();
  } else {
    const parts = title.split(/\s[-|–—]\s/).map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
      const known = (slug || og).toLowerCase();
      if (known && parts[0]!.toLowerCase() === known) {
        company = parts[0]!;
        role = parts[1]!;
      } else if (known && parts[parts.length - 1]!.toLowerCase() === known) {
        company = parts[parts.length - 1]!;
        role = parts.slice(0, -1).filter((p) => !/^apply$/i.test(p)).join(' - ');
      } else {
        role = parts[0]!;
        company = parts[1]!;
      }
    }
  }
  company ||= slug || og;
  const h1 = doc.querySelector('h1')?.textContent?.trim();
  if (!role && h1 && h1.length < 80) role = h1;
  return { company: company.slice(0, 80), role: role.slice(0, 80) };
}
