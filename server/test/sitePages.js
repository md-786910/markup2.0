// Landing page tests: default content in step with the website, admin API (auth,
// validation, conflicts, history), public changes, and the rendered pages
// (meta tags, structured data, embedded changes). Run by hand:
//
//   node test/sitePages.js
//   TEST_MONGODB_URI=mongodb://localhost:27017/kommently_site_test node test/sitePages.js
//
// The database is DROPPED before and after, so its name must end in "_test".
const http = require('http');
const path = require('path');

const SITE_PORT = Number(process.env.TEST_SITE_PORT) || 45871;
process.env.MONGODB_URI = process.env.TEST_MONGODB_URI || 'mongodb://localhost:27017/kommently_site_test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'site-test-secret-'.padEnd(48, 'x');
process.env.SENTRY_DSN = '';
process.env.REDIS_URL = '';
process.env.SITE_URL = `http://127.0.0.1:${SITE_PORT}`;
process.env.REACT_APP_SITE_URL = process.env.SITE_URL;
for (const k of ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']) process.env[k] = '';

const r = (m) => require(path.join(__dirname, '..', m));
const website = (m) => require(path.join(__dirname, '..', '..', 'website', 'scripts', m));
const mongoose = require('mongoose');

let pass = 0, fail = 0;
function check(name, cond, extra = '') {
  if (cond) pass++; else fail++;
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${!cond && extra ? `  [${extra}]` : ''}`);
}
const copy = (v) => JSON.parse(JSON.stringify(v));

// The website's built pages, made with its own build helpers
const seo = website('seo-build-utils.cjs');
let siteUp = true;
const site = http.createServer((req, res) => {
  const route = seo.metadata.routes.find((x) => `${x.path === '/' ? '' : x.path}/index.html` === req.url);
  if (!siteUp || !route) { res.statusCode = siteUp ? 404 : 500; return res.end('no'); }
  return res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8" />${seo.renderMeta(route)}\n${seo.renderJsonLd(route)}</head><body><div id="root">${seo.renderFallback(route)}</div><script src="/static/js/main.js"></script></body></html>`);
});

(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  if (!mongoose.connection.name.endsWith('_test')) throw new Error(`Refusing to drop "${mongoose.connection.name}": test database name must end in _test`);
  await mongoose.connection.dropDatabase();
  await new Promise((ok) => site.listen(SITE_PORT, '127.0.0.1', ok));

  const AdminUser = r('models/AdminUser');
  const BlogMedia = r('models/BlogMedia');
  const Activity = r('models/Activity');
  const SitePage = r('models/SitePage');
  const { signAdminToken } = r('utils/adminSession');
  await SitePage.init();
  const mkAdmin = (name, role) => AdminUser.create({ name, email: `${name}@admin.site.test`, passwordHash: 'a-long-test-password', status: 'active', role, sessionToken: `${name}-s`, twoFactor: { enabled: true } });
  const superadmin = await mkAdmin('sitesuper', 'superadmin');
  const agent = await mkAdmin('siteagent', 'support');

  const server = r('app').listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, url, { token = signAdminToken(superadmin), body } = {}) => {
    const res = await fetch(base + url, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
    const text = await res.text();
    let data = null; try { data = JSON.parse(text); } catch { /* html */ }
    return { status: res.status, data, text, headers: res.headers };
  };
  const get = async (key) => (await call('GET', `/api/admin/site-pages/${key}`)).data;
  // Loads a page, lets `change` edit it, saves it
  const save = async (key, change, extra = {}) => {
    const base = key.startsWith('email-') ? 'emails' : 'site-pages';
    const { page } = (await call('GET', `/api/admin/${base}/${key}`)).data;
    const body = { version: page.version, content: copy(page.content), seo: copy(page.seo) };
    change(body);
    return call('PUT', `/api/admin/${base}/${key}`, { body, ...extra });
  };
  const embedded = (html) => JSON.parse(/id="kommently-site-content">(.*?)<\/script>/s.exec(html)[1]).pages;

  try {
    // --- defaults
    const { buildSiteContent } = website('sync-site-content.cjs');
    check('server/content/siteContent.json is in step with the website (npm run content:sync)', JSON.stringify(buildSiteContent()) === JSON.stringify(r('content/siteContent.json')));

    // --- access
    check('no token: 401', (await call('GET', '/api/admin/site-pages', { token: null })).status === 401);
    check('support agents can edit pages', (await call('GET', '/api/admin/site-pages', { token: signAdminToken(agent) })).status === 200);
    check('unknown page: 404', (await call('GET', '/api/admin/site-pages/nope')).status === 404);
    const list = (await call('GET', '/api/admin/site-pages')).data.pages;
    check('every page of the index is listed, none changed', list.length === r('content/siteContent.json').pages.length && list.every((p) => !p.changed));
    const icons = require('fs').readFileSync(path.join(__dirname, '..', '..', 'website/src/components/site/iconPaths.js'), 'utf8');
    check('every icon choice exists on the website', r('utils/siteContent').OPTIONS.icon.every((i) => new RegExp(`^\\s+${i}:`, 'm').test(icons)));

    const paths = (file) => { const t = require('fs').readFileSync(path.join(__dirname, '..', '..', file), 'utf8').replace(/\r/g, ''); return t.slice(t.indexOf('export const')); };
    check('the admin form draws the same icons', paths('admin/src/components/site/iconPaths.js') === paths('website/src/components/site/iconPaths.js'));

    const file = (f) => require('fs').readFileSync(path.join(__dirname, '..', '..', f), 'utf8').replace(/\r/g, '');
    check('the app and the website have the same preview.js', file('client/src/content/preview.js') === file('website/src/content/preview.js'));

    // --- unchanged pages
    for (const p of list) {
      const res = await save(p.key, () => {});
      check(`${p.key}: the default content passes validation and stores nothing`, res.status === 200 && JSON.stringify((await SitePage.findOne({ key: p.key }).lean()).content) === '{}', res.text.slice(0, 200));
    }
    check('no changes: nothing public', JSON.stringify((await call('GET', '/api/site-content', { token: null })).data.pages) === '{}');
    const built = await (await fetch(`${process.env.SITE_URL}/pricing/index.html`)).text();
    const plain = (await call('GET', '/api/site-page/pricing', { token: null }));
    const cheerio = require('cheerio');
    const metaOf = (h) => cheerio.load(h)('title, meta, link[rel="canonical"]').toArray().map((el) => cheerio.load(h).html(el)).join();
    check('an unchanged page keeps the built page\'s meta tags', plain.status === 200 && metaOf(plain.text) === metaOf(built));

    // --- the whole page as readable text
    const mainOf = async (p) => cheerio.load((await call('GET', `/api/site-page${p}`, { token: null })).text)('#root main');
    // Not use-cases: it must stay unread for the last check (website files unavailable)
    for (const p of list.filter((x) => x.path && x.key !== 'use-cases')) {
      const main = await mainOf(p.path);
      const titles = Object.entries(p.content).filter(([k, c]) => k !== 'hero' && k !== 'tool' && c.title && c.visible !== false).map(([, c]) => c.title);
      const h2 = main.find('h2').toArray().map((el) => cheerio.load(el).text());
      const text = main.text();
      check(`${p.key}: one h1, every section's title, the links to all pages, nothing unfilled`, main.length === 1 && main.find('h1').length === 1 && titles.every((t) => h2.some((x) => x === t || t.includes('{'))) && main.find('nav a').length > 10 && !/undefined|\[object|\{\w+\}/.test(text), JSON.stringify(titles.filter((t) => !h2.includes(t))));
    }
    const versus = await mainOf('/compare/pastel');
    check('comparison pages have their table', versus.find('tr').length === 9 && versus.find('table').text().includes('Pastel'));
    check('the pages of the list say whether search engines may come', (await call('GET', '/api/admin/site-pages')).data.indexing === false);

    // --- live prices
    const offersOf = (h) => [...h.matchAll(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs)].map((m) => JSON.parse(m[1])).find((x) => x['@type'] === 'SoftwareApplication').offers;
    check('structured data has the plans\' prices', offersOf(plain.text).some((o) => o.name === 'Starter' && o.price === '12'));
    const raised = await r('utils/siteContent/renderPage').renderSitePage(r('utils/siteContent').PAGES.get('compare-pastel'), {}, { plans: { starter: { name: 'Starter', price: 15, limits: { maxMembers: 30 } } }, trialDays: 14 });
    check('a changed price, limit and trial length reach the text', raised.includes('Paid plans start at $15/mo for up to 30 members') && raised.includes('14-day Pro trial') && !raised.includes('30-day Pro trial'));

    // --- sitemap
    const map = await call('GET', '/api/site-sitemap', { token: null });
    check('the sitemap lists every page, dated by its last change', map.status === 200 && /xml/.test(map.headers.get('content-type')) && list.filter((p) => p.path).every((p) => map.text.includes(`<loc>${process.env.SITE_URL}${p.path}</loc><lastmod>`)) && map.text.includes('<loc>'), map.text.slice(0, 300));

    // --- the search phrase
    const phrased = await save('teams', (b) => { b.phrase = '  client  review tool '; });
    check('the search phrase is kept for admins', phrased.status === 200 && phrased.data.page.phrase === 'client review tool' && (await get('about')).others.find((o) => o.name === phrased.data.page.name).phrase === 'client review tool');
    check('and is not public', !(await call('GET', '/api/site-content', { token: null })).text.includes('client review tool') && !(await call('GET', '/api/site-page/teams', { token: null })).text.includes('client review tool'));
    check('a save without it keeps it, a long or odd one is refused', (await save('teams', () => {})).data.page.phrase === 'client review tool' && (await save('teams', (b) => { b.phrase = 'x'.repeat(81); })).status === 400 && (await save('teams', (b) => { b.phrase = { $gt: '' }; })).status === 400);
    check('the page may run the site\'s scripts', !plain.headers.get('content-security-policy') && /text\/html/.test(plain.headers.get('content-type')));

    // --- editing
    const home = await save('home', (b) => {
      b.content.hero.title = 'New <b>headline</b> & more';
      b.content.hero.primary = { label: 'Try it', href: '{app}/onboarding' };
      b.content.integrations.visible = false;
      b.content.steps.items.push({ title: 'Four', text: 'A fourth step' });
      b.content.unknown = 'x';
      b.seo.title = 'New "title" </title><script>alert(1)</script>';
      b.seo.description = 'New description';
    });
    check('saving a change', home.status === 200 && home.data.page.content.hero.title === 'New <b>headline</b> & more', home.text.slice(0, 200));
    const stored = await SitePage.findOne({ key: 'home' }).lean();
    check('only the differences are stored', JSON.stringify(Object.keys(stored.content).sort()) === '["hero","integrations","steps"]' && !('lead' in stored.content.hero));
    const pub = (await call('GET', '/api/site-content', { token: null })).data.pages;
    check('the public changes have it, without admin data', pub.home.content.integrations.visible === false && !JSON.stringify(pub).includes('sitesuper'));
    const html = (await call('GET', '/api/site-page/', { token: null })).text;
    const $ = cheerio.load(html);
    check('a hidden section is not in the readable text', !$('#root main').text().includes(list.find((p) => p.key === 'home').content.integrations.title) && $('#root main h3').toArray().some((el) => $(el).text() === 'Four'));
    check('title, og:title and twitter:title change and can\'t add markup', [$('title').text(), $('meta[property="og:title"]').attr('content'), $('meta[name="twitter:title"]').attr('content')].every((t) => t === 'New "title" </title><script>alert(1)</script>') && $('script').toArray().every((el) => !$(el).text().startsWith('alert')));
    check('all three descriptions change', (html.match(/content="New description"/g) || []).length === 3);
    check('the readable h1 changes, escaped', html.includes('<h1>New &lt;b&gt;headline&lt;/b&gt; &amp; more</h1>'));
    check('canonical, robots and other pages stay', html.includes(`rel="canonical" href="${process.env.SITE_URL}/"`) && html.includes('content="noindex, nofollow"') && !(await call('GET', '/api/site-page/about', { token: null })).text.includes('<title>New'));
    check('changes are embedded in every page', embedded((await call('GET', '/api/site-page/about', { token: null })).text).home.content.hero.primary.label === 'Try it');

    // --- legal pages
    const facts = { plans: { starter: { name: 'Starter', price: 15, limits: { maxMembers: 30 } }, pro: { name: 'Pro', price: 40, limits: {} } }, trialDays: 14 };
    const termsHtml = await r('utils/siteContent/renderPage').renderSitePage(r('utils/siteContent').PAGES.get('terms'), {}, facts);
    check('terms: today\'s prices and trial length, every section, no marks left', termsHtml.includes('<strong>Starter:</strong> $15/month') && termsHtml.includes('<strong>Pro:</strong> $40/month') && termsHtml.includes('14-day free trial') && ['1. Acceptance of Terms', '16. Contact us'].every((t) => termsHtml.includes(`<h2>${t}</h2>`)) && !/\*\*|\]\(|## |\{\w+\}/.test(cheerio.load(termsHtml)('#root main').text()));
    const policy = await save('privacy', (b) => { b.content.hero.updated = 'Last updated: May 1, 2027'; b.content.sections.items[0].text = '## Sub <i>\n- One **two**\n- Three\nAsk [us](mailto:a@b.co) & [here](/terms) within a 30-day period'; b.content.sections.items.push({ title: '12. New', anchor: '', text: 'Added' }); });
    const policyHtml = (await call('GET', '/api/site-page/privacy', { token: null })).text;
    check('a policy can be edited, with subheadings, bullets, bold and links, escaped', policy.status === 200 && policyHtml.includes('<h3>Sub &lt;i&gt;</h3><ul><li>One <strong>two</strong></li><li>Three</li></ul><p>Ask <a href="mailto:a@b.co">us</a> &amp; <a href="/terms">here</a> within a 30-day period</p>') && policyHtml.includes('Last updated: May 1, 2027') && policyHtml.includes('<h2>12. New</h2><p>Added</p>'), policy.text.slice(0, 200));
    for (const [name, change, word] of [
      ['a javascript: link', (b) => { b.content.sections.items[0].text = 'See [x](javascript:alert(1))'; }, 'address'],
      ['a link without an address', (b) => { b.content.sections.items[0].text = 'See [x](https://)'; }, 'address'],
      ['an unknown placeholder', (b) => { b.content.sections.items[0].text = 'Costs {starterprice}'; }, '{starterPrice}'],
      ['a section address with spaces', (b) => { b.content.sections.items[0].anchor = 'Your rights'; }, 'dashes'],
      ['a policy without a date', (b) => { b.content.hero.updated = ''; }, 'empty'],
    ]) { const x = await save('terms', change); check(`${name} is refused`, x.status === 400 && x.data.reason.includes(word) && !!x.data.field, x.text.slice(0, 200)); }
    const links = (await get('home')).fields.links.map((l) => l.value);
    check('the list of link targets has every page once', new Set(links).size === links.length && ['/privacy', '/terms', '/cookie-policy', '/blog'].every((l) => links.includes(l)));
    const conf = file('deploy/nginx/kommently.conf').match(/location ~ (\^\/\(use-cases\S+) \{/)[1];
    check('nginx sends every landing page to the API', list.filter((p) => p.path).every((p) => new RegExp(conf).test(p.path)));

    // --- the app's log in and sign up screens
    const login = await save('app-login', (b) => { b.content.login.title = 'Good to see you'; });
    check('log in texts are saved and public', login.status === 200 && (await call('GET', '/api/site-content', { token: null })).data.pages['app-login'].content.login.title === 'Good to see you' && login.data.page.previewUrl.endsWith('/login?admin-preview=1') && !login.data.page.previewUrl.startsWith(process.env.SITE_URL));
    check('they are not sent with the website\'s pages', !(await call('GET', '/api/site-page/about', { token: null })).text.includes('Good to see you'));
    for (const [name, key, change] of [
      ['a button', 'app-login', (b) => { b.content.login.submit = ' '; }],
      ['a field', 'app-signup', (b) => { b.content.account.email.field = ''; }],
      ['the reset button', 'app-reset', (b) => { b.content.form.submit = ''; }],
      ['a link', 'app-login', (b) => { b.content.signup.linkLabel = ''; }],
    ]) check(`${name} of these screens can't lose its text`, (await save(key, change)).data.reason === 'can’t be empty.');
    check('the consent text keeps its links', (await save('app-signup', (b) => { b.content.account.consent = 'I agree'; })).data.reason?.includes('{terms}') && (await save('support', (b) => { b.content.contact.form.consent = ''; })).data.reason === 'can’t be empty.');
    check('the blue note can be emptied', (await save('app-signup', (b) => { b.content.organization.banner = ''; })).status === 200);

    // --- the password reset email
    const nodemailer = require('nodemailer');
    const mails = []; const realTransport = nodemailer.createTransport;
    nodemailer.createTransport = () => ({ sendMail: async (m) => { mails.push(m); } });
    const cust = await r('models/User').create({ name: 'Cust', email: 'cust@site.test', passwordHash: 'Passw0rd!x', role: 'owner' });
    const EMAIL = 'email-password-reset';
    const ask = () => call('POST', '/api/auth/forgot-password', { token: null, body: { email: cust.email } });
    await ask();
    check('unedited: the original email', mails[0]?.subject === 'Reset your Kommently password' && mails[0].html.includes('This link expires in <strong'), JSON.stringify(mails[0]?.subject));
    const mailSave = await save(EMAIL, (b) => { Object.assign(b.content.email, { subject: 'New\nsubject', title: 'Hi <img src=x>', text: 'Works for **{expires}**', submit: 'Go', note: '', preheader: '' }); });
    check('its texts can be changed', mailSave.status === 200 && mailSave.data.page.email === true && mailSave.data.page.seo == null && mailSave.data.page.content.email.subject === 'New subject', mailSave.text.slice(0, 200));
    await ask();
    check('the next email has them, escaped, with a working link', mails[1]?.subject === 'New subject' && mails[1].html.includes('Hi &lt;img src=x&gt;') && /Works for <strong[^>]*>1 hour</.test(mails[1].html) && !mails[1].html.includes("didn&#39;t request") && /\/reset-password\/[a-f0-9]{64}/.test(mails[1].html) && /Go: http\S+\/reset-password\/[a-f0-9]{64}/.test(mails[1].text));
    check('email texts are not public', !(await call('GET', '/api/site-content', { token: null })).text.includes('New subject') && !(await call('GET', '/api/site-page/about', { token: null })).text.includes('New subject'));
    check('an email without a subject or button is refused', (await save(EMAIL, (b) => { b.content.email.subject = ''; })).data.field === 'email.subject' && (await save(EMAIL, (b) => { b.content.email.submit = ''; })).data.field === 'email.submit');
    const see = async (key, section, content, extra = {}) => call('POST', `/api/admin/emails/${key}/preview`, { body: { section, content }, ...extra });
    const look = await see(EMAIL, 'email', { email: { title: 'Typing', subject: 5 } });
    check('preview: the typed texts, marked with their field, wrong types ignored', look.status === 200 && look.data.html.includes(`<span data-key="${EMAIL}" data-path="email.title">Typing</span></h1>`) && look.data.subject === 'Reset your Kommently password' && look.data.preheader.includes('1 hour'));
    const refused = [(await see(EMAIL, 'email', {}, { token: null })).status, (await see('home', 'email', {})).status, (await call('GET', '/api/admin/emails/home')).status, (await call('GET', `/api/admin/site-pages/${EMAIL}`)).status];
    check('emails and landing pages are kept apart; previews need an admin', refused.join() === '403,404,404,404', refused.join());

    // --- every other email
    const mailer = r('utils/mailer'); const T = r('utils/email/templates'); const emailList = (await call('GET', '/api/admin/emails')).data.emails;
    check('every email is listed with when it is sent', emailList.length === r('content/emails.json').length && emailList.every((e) => e.name && e.when && e.group) && Object.values(T.KEYS).every((k) => emailList.some((e) => e.key === k)));
    let shown = 0;
    for (const e of r('content/emails.json')) {
      for (const section of Object.keys(e.content)) {
        const { data } = await see(e.key, section, e.content);
        if (data.section === section && data.html.includes(`data-key="${e.key}" data-path="${section}.`) && !/\{\w+\}|[\uE000-\uE002]/.test(data.subject + data.preheader + data.html.split('</style>')[1])) shown += 1;
        else console.log('     preview:', e.key, section);
      }
    }
    check('every email and variant has a preview with all values filled in', shown === r('content/emails.json').reduce((n, e) => n + Object.keys(e.content).length, 0));
    const last = async (fn) => { mails.length = 0; await fn(); return mails[0]; };
    await save('email-invitation', (b) => { b.content.email.subject = '{project}: {inviter} asks you'; b.content.email.text = 'Line one\n**{inviter}** <b>'; });
    const inv = await last(() => mailer.sendInvitationEmail('x@site.test', 'Ann {project} $&', 'Acme', 'https://app.test/signup?token=1'));
    check('invitation: edited, values taken literally, line breaks kept', inv.subject === 'Acme: Ann {project} $& asks you' && /Line one<br><strong[^>]*>Ann \{project\} \$&amp;<\/strong> &lt;b&gt;/.test(inv.html), inv.subject);
    await save('email-verification', (b) => { b.content.email.subject = 'Your code'; b.content.email.title = '**Hello**'; });
    const code = await last(() => mailer.sendEmailVerificationOtp('x@site.test', '482913'));
    check('verification: edited, always with the code', code.subject === 'Your code' && code.html.includes('>482913</div>') && code.html.includes('>Hello</h1>') && code.text.includes('482913'));
    await save('email-pin-status', (b) => { b.content.emailReopened.title = 'Open again: {pin}'; });
    const status = [await last(() => mailer.sendPinStatusEmail('x@site.test', 'Ann', 'Acme', 'resolved', 'https://app.test/p', { pinNumber: 7 })), await last(() => mailer.sendPinStatusEmail('x@site.test', 'Ann', 'Acme', 'pending', 'https://app.test/p', { pinNumber: 7 }))];
    check('variants are separate', status[0].html.includes('>Feedback #7 resolved</h1>') && status[1].html.includes('>Open again: #7</h1>'));
    await save('email-shared', (b) => { b.content.emailProject.reason = 'You are on **{project}**.'; b.content.emailProject.mute = ''; b.content.emailBilling.manage = 'Plans'; });
    const foot = await last(() => mailer.sendCommentNotificationEmail('x@site.test', 'Ann', 'Acme', '<p>Hi</p>', 'https://app.test/p', {}));
    const bill = await last(() => mailer.sendTrialExpiredEmail('x@site.test', 'Acme', 'https://app.test/b'));
    check('footers change in every email that has them, unsubscribe stays', /You are on <strong[^>]*>Acme</.test(foot.html) && !foot.html.includes('Too many emails?') && foot.html.includes('>Unsubscribe</a>') && !!foot.headers['List-Unsubscribe'] && bill.html.includes('>Plans</a>'));
    const adminReset = await last(() => mailer.sendPasswordResetEmail('x@site.test', 'https://admin.test/r', '30 minutes', { admin: true }));
    check('the admin panel\u2019s own reset email has texts of its own', adminReset.subject === 'Reset your Kommently password' && adminReset.html.includes('30 minutes'));
    const no = async (key, change) => { const x = await save(key, change); return x.status === 400 ? `${x.data.field}` : x.status; };
    check('unknown placeholders are refused', await no('email-invoice', (b) => { b.content.email.text = 'For {wrkspace}'; }) === 'email.text' && await no('email-invoice', (b) => { b.content.email.submit = 'Pay {amount}'; }) === 'email.submit' && await no('email-digest', (b) => { b.content.email.subject = '{actor}'; }) === 'email.subject');
    check('texts an email can\u2019t do without are refused when empty', await no('email-digest', (b) => { b.content.email.lines.pin = ' '; }) === 'email.lines.pin' && await no('email-shared', (b) => { b.content.emailProject.reason = ''; }) === 'emailProject.reason' && await no('email-deadline', (b) => { b.content.emailGuest.submit = ''; }) === 'emailGuest.submit');
    check('rows and small print can be emptied', (await save('email-invoice', (b) => { b.content.email.rows.plan = ''; b.content.email.note = ''; })).status === 200 && !(await last(() => mailer.sendInvoiceCreatedEmail('x@site.test', 'Acme', 'Pro', 2900, new Date(), 'https://app.test/b', 'USD'))).html.includes('Monthly'));
    check('no email text is public', !/email-|asks you/.test((await call('GET', '/api/site-content', { token: null })).text));
    const SitePageModel = r('models/SitePage'); const realFind = SitePageModel.findOne;
    SitePageModel.findOne = () => { throw new Error('database away'); };
    const fallback = await last(() => mailer.sendEmailVerificationOtp('x@site.test', '111222'));
    SitePageModel.findOne = realFind;
    check('database away: the original texts are sent', fallback.subject === '111222 is your Kommently verification code');
    nodemailer.createTransport = realTransport;

    // --- structured data
    await save('pricing', (b) => { b.content.faq.items = [{ question: 'Q <one>?', answer: 'A </script> one' }]; });
    const pricing = (await call('GET', '/api/site-page/pricing', { token: null })).text;
    const ld = [...pricing.matchAll(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs)].map((m) => JSON.parse(m[1]));
    const faqLd = ld.find((x) => x['@type'] === 'FAQPage');
    check('the FAQ in the structured data is the one on the page', faqLd?.mainEntity.length === 1 && faqLd.mainEntity[0].acceptedAnswer.text === 'A </script> one' && ld.length === 3);
    check('the FAQ in the readable text too', pricing.includes('<h3>Q &lt;one&gt;?</h3>') && !pricing.includes('outgrow our plan?</h3>'));

    // --- validation
    const bad = async (name, key, change, word) => {
      const res = await save(key, change);
      check(name, res.status === 400 && res.data.code === 'VALIDATION' && res.data.message.includes(word) && !!res.data.field && !!res.data.reason, res.text.slice(0, 200));
    };
    await bad('javascript: links are refused', 'home', (b) => { b.content.hero.primary.href = 'javascript:alert(1)'; }, 'not a link');
    await bad('protocol-relative links are refused', 'home', (b) => { b.content.hero.primary.href = '//evil.test'; }, 'not a link');
    await bad('a label without a link is refused', 'home', (b) => { b.content.hero.primary.href = ''; }, 'goes');
    await bad('social links are checked', 'site', (b) => { b.content.footer.social.x = 'javascript:1'; }, 'not a link');
    await bad('sources are checked', 'compare-pastel', (b) => { b.content.tool.sources = ['data:text/html,x']; }, 'not a link');
    await bad('images from elsewhere are refused', 'home', (b) => { b.content.hero.image.src = 'https://evil.test/x.png'; }, 'media library');
    await bad('an image path can\'t climb', 'home', (b) => { b.content.hero.image.src = '/images/../x.png'; }, 'media library');
    await bad('an empty headline is refused', 'home', (b) => { b.content.hero.title = ' '; }, 'empty');
    await bad('wrong types are refused', 'home', (b) => { b.content.hero.title = { $gt: '' }; }, 'text');
    await bad('unknown icons are refused', 'home', (b) => { b.content.features.items[0].icon = 'nope'; }, 'choices');
    await bad('lists keep the size the layout is made for', 'home', (b) => { b.content.steps.items = b.content.steps.items.slice(0, 1); }, '2 to 4');
    await bad('an empty SEO title is refused', 'home', (b) => { b.seo.title = ''; }, 'empty');
    const ok = await save('site', (b) => { b.content.footer.social.x = ''; b.content.nav.links[0] = { label: 'Help', href: 'https://example.com/a?b=1' }; });
    check('a social link can be emptied, a menu link can go elsewhere', ok.status === 200, ok.text.slice(0, 200));
    const cells = await save('compare-pastel', (b) => { b.content.tool.values.docs = false; b.content.tool.values.setup = null; b.content.tool.values.devInfo = 'Some'; });
    check('table cells take yes, no, text and "not stated"', cells.status === 200 && cells.data.page.content.tool.values.docs === false && cells.data.page.content.tool.values.setup === null && cells.data.page.content.tool.values.devInfo === 'Some');

    // --- images
    const media = await BlogMedia.create({ path: 'uploads/11111111-2222-3333-4444-555555555555.png', mimetype: 'image/png', size: 10 });
    const img = await save('about', (b) => { b.seo.ogImage = media.path; });
    check('an uploaded image is stored by path', img.status === 200 && img.data.page.seo.ogImage === media.path, img.text.slice(0, 200));
    await save('home', (b) => { b.content.hero.image = { src: media.path, alt: 'Alt' }; });
    check('the public content has its full address', /^https?:\/\/.+\/uploads\/1111/.test((await call('GET', '/api/site-content', { token: null })).data.pages.home.content.hero.image.src));
    // Our brands: logos from the media library, no logo = the name, in the readable text
    const brands = await save('home', (b) => { b.content.brands.items = [{ name: 'Acme & Co', image: { src: media.path }, href: 'https://acme.test/' }, { name: 'No logo', image: { src: '' }, href: '' }]; });
    const wall = (await call('GET', '/api/site-content', { token: null })).data.pages.home?.content.brands?.items;
    check('brands can be changed, a logo and an address are optional', brands.status === 200 && wall?.length === 2 && /^https?:.+\/uploads\/1111/.test(wall[0].image.src) && wall[1].image.src === '', brands.text.slice(0, 200));
    check('brand names are in the readable text', (await call('GET', '/api/site-page/', { token: null })).text.includes('<li>Acme &amp; Co</li><li>No logo</li>'));
    check('the other pages show the same brands', (await call('GET', '/api/site-page/pricing', { token: null })).text.includes('<li>Acme &amp; Co</li><li>No logo</li>'));
    await bad('a brand needs a name', 'home', (b) => { b.content.brands.items[0].name = ''; }, 'empty');
    await bad('brand links are checked', 'home', (b) => { b.content.brands.items[0].href = 'javascript:alert(1)'; }, 'not a link');
    await bad('logos from elsewhere are refused', 'home', (b) => { b.content.brands.items[0].image.src = 'https://evil.test/x.png'; }, 'media library');
    await bad('at most 60 brands', 'home', (b) => { b.content.brands.items = Array(61).fill(b.content.brands.items[0]); }, '1 to 60');
    const about = (await call('GET', '/api/site-page/about', { token: null })).text;
    check('og:image and twitter:image change', (about.match(/content="https?:\/\/[^"]+\/uploads\/1111[^"]*"/g) || []).length === 2 && !about.includes('og:image:width'));
    check('an image a landing page uses can\'t be deleted', (await call('DELETE', `/api/admin/blog/media/${media._id}`)).status === 409);

    // --- conflicts and history
    const { page } = await get('home');
    const stale = await call('PUT', '/api/admin/site-pages/home', { body: { version: page.version - 1, content: page.content, seo: page.seo } });
    check('saving over someone else\'s change: 409', stale.status === 409 && stale.data.code === 'EDIT_CONFLICT');
    const both = await Promise.all([1, 2].map((n) => call('PUT', '/api/admin/site-pages/home', { body: { version: page.version, content: { ...page.content, hero: { ...page.content.hero, title: `Race ${n}` } }, seo: page.seo } })));
    check('two saves at once: one wins', both.map((x) => x.status).sort().join() === '200,409');
    const history = (await get('home')).history;
    const old = await call('GET', '/api/admin/site-pages/home/versions/2');
    check('earlier versions can be read back', history.length === 5 && old.data.content.hero.title === 'New <b>headline</b> & more' && old.data.content.hero.lead.length > 10);
    check('unknown version: 404', (await call('GET', '/api/admin/site-pages/home/versions/99')).status === 404);
    const { defaults } = await get('home');
    await save('home', (b) => { b.content = defaults.content; b.seo = defaults.seo; });
    check('back to the original: nothing left', !(await call('GET', '/api/site-content', { token: null })).data.pages.home);
    await new Promise((ok2) => setTimeout(ok2, 200));
    check('changes are in the action log', (await Activity.countDocuments({ action: 'site_page.updated' })) > 0 && (await Activity.countDocuments({ action: 'email.updated' })) > 0);

    // --- stored data the code has moved on from
    await SitePage.updateOne({ key: 'teams' }, { $set: { content: { hero: { title: 5, gone: 'x', lead: 'Kept' }, features: { items: [{ title: 'Only a title' }] } } } });
    const teams = (await call('GET', '/api/site-content', { token: null })).data.pages.teams.content;
    check('fields that changed type or are gone are left out, missing ones filled', !('title' in teams.hero) && !('gone' in teams.hero) && teams.hero.lead === 'Kept' && typeof teams.features.items[0].icon === 'string');

    // --- errors
    check('unknown path: 404', (await call('GET', '/api/site-page/compare/nope', { token: null })).status === 404);
    siteUp = false;
    check('website files unavailable: 503, nginx then serves the built file', (await call('GET', '/api/site-page/use-cases', { token: null })).status === 503);
  } finally {
    await mongoose.connection.dropDatabase();
    server.close();
    site.close();
    await mongoose.disconnect();
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((err) => { console.error(err); process.exit(1); });
