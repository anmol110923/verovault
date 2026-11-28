// Generates Chrome Web Store screenshots (1280x800) and the small promo tile (440x280)
// from the production build in dist/. Run: npm run store-assets
import { chromium } from '@playwright/test';
import { readFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = `${root}dist`;
const out = `${root}store`;
mkdirSync(out, { recursive: true });

const FORM_CSS = `
  body { font: 15px/1.5 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; background: #f8fafc; color: #0f172a; margin: 0; }
  h1 { max-width: 640px; margin: 40px auto 4px; font-size: 26px; }
  h1::after { content: "Acme Robotics · Austin, TX · Full-time"; display: block; font-size: 14px; font-weight: 400; color: #64748b; margin-top: 4px; }
  form { max-width: 640px; margin: 20px auto 120px; background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 28px 32px; display: grid; gap: 16px; }
  .field, fieldset { display: grid; gap: 6px; border: 0; padding: 0; margin: 0; }
  label, legend { font-weight: 600; font-size: 14px; }
  fieldset label { font-weight: 400; display: inline-flex; gap: 6px; margin-right: 16px; }
  input[type=text], select, textarea { font: inherit; padding: 9px 12px; border: 1px solid #cbd5e1; border-radius: 8px; background: #fff; }
  textarea { min-height: 90px; }
  button[type=submit] { font: inherit; font-weight: 600; background: #0f172a; color: #fff; border: 0; border-radius: 8px; padding: 10px 16px; justify-self: start; }
  .field button { justify-self: start; font: inherit; padding: 7px 12px; border-radius: 8px; border: 1px solid #cbd5e1; background: #fff; }
`;

const PROFILE = {
  personal: { firstName: 'Ada', lastName: 'Lovelace', email: 'ada@lovelace.dev', phone: '512 555 0100', phoneCountryCode: '+1' },
  address: { line1: '12 Engine Row', city: 'Austin', state: 'Texas', postalCode: '73301', country: 'United States' },
  work: { workAuthorization: 'Authorized to work in the US', requiresSponsorship: 'no', noticePeriod: '2 weeks', salaryExpectation: '$150,000' },
  links: { linkedin: 'https://linkedin.com/in/ada-lovelace', github: 'https://github.com/ada', website: 'https://ada.dev', portfolio: 'https://ada.dev/work' },
  experience: [{ id: 'e1', company: 'Analytical Engines Ltd', title: 'Senior Software Engineer', location: 'London', startDate: '2021-03', current: true, description: 'Led the team that built the first general-purpose computing programs.' }],
  education: [{ id: 'd1', school: 'University of London', degree: 'BSc', fieldOfStudy: 'Mathematics', startDate: '2014-09', endDate: '2018-06' }],
  skills: ['TypeScript', 'React', 'Rust', 'System design', 'Mentoring'],
};
const ANSWERS = [
  { title: 'Why do you want to work here?', questionVariants: ['Why do you want to work at this company?'], body: 'I have followed {{company}} since your first warehouse robots shipped, and I want to help make them safer and faster to deploy.' },
  { title: 'Tell me about yourself', questionVariants: ['Introduce yourself'], body: 'I am a software engineer who loves turning hard maths into reliable products. For the last five years I have led platform teams at Analytical Engines.' },
  { title: 'Why should we hire you?', questionVariants: [], body: 'I ship dependable systems, I mentor well, and I care about the people who use what I build.' },
  { title: 'What is your greatest strength?', questionVariants: [], body: 'Breaking ambiguous problems into small, testable steps.' },
];

const ctx = await chromium.launchPersistentContext('', {
  channel: 'chromium',
  headless: true,
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 1,
  colorScheme: 'light',
  args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
});
const sw = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'));
const id = new URL(sw.url()).host;
const ext = (p) => `chrome-extension://${id}/${p}`;
await sw.evaluate(() => chrome.storage.local.set({ 'vv.settings': { onboardingComplete: true } }));

// Seed the vault.
const seedPage = await ctx.newPage();
await seedPage.goto(ext('src/options/index.html#security'));
await seedPage.getByRole('heading', { name: 'Security' }).waitFor();
await seedPage.evaluate(async ({ profile, answers }) => {
  const db = await new Promise((res, rej) => {
    const r = indexedDB.open('verovault');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  const tx = db.transaction(['profile', 'answers', 'resumes', 'files', 'notes'], 'readwrite');
  const now = Date.now();
  tx.objectStore('profile').put({ id: 'main', data: profile });
  answers.forEach((a, i) => tx.objectStore('answers').put({ id: `a${i}`, data: { id: `a${i}`, shortBody: '', tags: [], usageCount: 4 - i, createdAt: now, updatedAt: now - i, ...a } }));
  [['Ada Lovelace: Engineering', 'Ada_Lovelace_Engineering.pdf', true], ['Ada Lovelace: Leadership', 'Ada_Lovelace_Leadership.pdf', false], ['One-page CV', 'Ada_CV_1page.pdf', false]].forEach(([name, fileName, isDefault], i) => {
    const bytes = new TextEncoder().encode('%PDF-1.4 ' + 'x'.repeat(180000 + i * 40000)).buffer;
    tx.objectStore('resumes').put({ id: `r${i}`, data: { id: `r${i}`, name, fileName, mime: 'application/pdf', tags: i === 0 ? ['engineering'] : i === 1 ? ['leadership'] : ['short'], size: bytes.byteLength, isDefault, createdAt: now - i * 86400000 * 9, updatedAt: now - i } });
    tx.objectStore('files').put({ id: `r${i}`, data: bytes });
  });
  [
    ['Recruiter contacts', 'Jane Park, Acme Robotics: jane.park@acme.example\nOmar Ali, Globex: omar@globex.example (prefers calls after 2pm)', true],
    ['Interview prep: Acme', 'Panel on Tuesday 3pm.\n- System design: fleet routing\n- Ask about on-call rotation\n- Bring portfolio link', false],
    ['Job links to apply', 'https://boards.greenhouse.io/acmerobotics\nhttps://jobs.lever.co/globex', false],
  ].forEach(([title, body, pinned], i) => tx.objectStore('notes').put({ id: `n${i}`, data: { id: `n${i}`, title, body, pinned, createdAt: now, updatedAt: now - i * 3600000 } }));
  await new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
}, { profile: PROFILE, answers: ANSWERS });
await seedPage.close();

const html = readFileSync(`${root}tests/fixtures/greenhouse.html`, 'utf8');
await ctx.route('https://boards.greenhouse.io/**', (r) => r.fulfill({ contentType: 'text/html', body: html }));

async function jobPage() {
  const p = await ctx.newPage();
  await p.goto('https://boards.greenhouse.io/acmerobotics/jobs/1');
  await p.addStyleTag({ content: FORM_CSS });
  await p.bringToFront();
  await p.waitForTimeout(1500);
  return p;
}

// 1. One-click autofill on a job application.
let p = await jobPage();
await p.screenshot({ path: `${out}/screenshot-1.png` }).catch(() => {});
await p.mouse.click(1280 - 70, 800 - 36); // the floating Autofill button
await p.waitForTimeout(900);
await p.evaluate(() => window.scrollTo(0, 0));
await p.screenshot({ path: `${out}/screenshot-1.png` });

// 2. Saved answer suggested inside the page.
await p.locator('#q_why').scrollIntoViewIfNeeded();
await p.evaluate(() => window.scrollBy(0, 120));
await p.locator('#q_why').focus();
await p.waitForTimeout(400);
const box = await p.locator('#q_why').boundingBox();
await p.mouse.click(box.x + box.width - 17, box.y + 17); // the V badge
await p.waitForTimeout(800);
await p.screenshot({ path: `${out}/screenshot-2.png` });
await p.close();

// 3–5. Dashboard pages.
const dash = await ctx.newPage();
for (const [hash, file] of [['profile', 3], ['resumes', 4], ['notes', 5]]) {
  await dash.goto(ext(`src/options/index.html#${hash}`));
  await dash.reload();
  await dash.waitForTimeout(700);
  await dash.screenshot({ path: `${out}/screenshot-${file}.png` });
}

// Promo tile.
const tile = await ctx.newPage();
await tile.setViewportSize({ width: 440, height: 280 });
const icon = readFileSync(`${root}public/icons/icon-128.png`).toString('base64');
await tile.setContent(`<!doctype html><html><body style="margin:0">
<div style="width:440px;height:280px;box-sizing:border-box;padding:34px 36px;background:linear-gradient(135deg,#4f46e5,#7c3aed);color:#fff;font-family:ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif;display:flex;flex-direction:column;justify-content:space-between">
  <div style="display:flex;align-items:center;gap:14px"><img src="data:image/png;base64,${icon}" width="56" height="56" style="border-radius:14px;box-shadow:0 6px 18px rgba(0,0,0,.25)"><span style="font-size:30px;font-weight:700;letter-spacing:-.01em">VeroVault</span></div>
  <div><div style="font-size:25px;font-weight:700;line-height:1.2">Fill once.<br>Forget forever.</div>
  <div style="margin-top:10px;font-size:14px;opacity:.9">One-click autofill · Resumes · Saved answers · Private by design</div></div>
</div></body></html>`);
await tile.screenshot({ path: `${out}/promo-small.png` });

await ctx.close();
console.log('Wrote store/screenshot-1..5.png and store/promo-small.png');
