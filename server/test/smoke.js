// Smoke tests: security, tenancy, guest links, billing and trials, run against
// the real app and a throwaway MongoDB database.
//
//   npm test
//   TEST_MONGODB_URI=mongodb://localhost:27017/kommently_smoke_test npm test
//   TEST_REDIS_URL=redis://localhost:6379/15 npm test   # also exercise the Redis paths
//
// The database is DROPPED before and after, so its name must end in "_test".
process.env.MONGODB_URI = process.env.TEST_MONGODB_URI || 'mongodb://localhost:27017/kommently_smoke_test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'smoke-test-secret-'.padEnd(48, 'x');
process.env.EMAIL_BATCH_DELAY_MS = '3600000';
process.env.SENTRY_DSN = '';
// The SSRF checks need the guard on, whatever the local .env allows
process.env.PROXY_ALLOW_PRIVATE = 'false';
// Decide the Redis mode once: scripts loaded later call dotenv, which could set REDIS_URL from .env
const TEST_REDIS = !!process.env.TEST_REDIS_URL;
if (TEST_REDIS) process.env.REDIS_URL = process.env.TEST_REDIS_URL;
else process.env.REDIS_URL = '';
// Uploads go to the local disk (LOCAL_UPLOAD_DIR), never to a Cloudinary account from .env
for (const k of ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']) process.env[k] = '';

const path = require('path');
const r = (m) => require(path.join(__dirname, '..', m));
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');

// Capture every email instead of sending it. Must run before any module that
// destructures mailer functions at load time (e.g. scripts/runBilling.js).
const mailer = r('utils/mailer');
const sentMail = [];
const sentMailArgs = []; // full arguments, for tests that follow an emailed link
for (const name of Object.keys(mailer)) {
  if (typeof mailer[name] === 'function') {
    mailer[name] = async (to, org, arg, ...more) => {
      sentMail.push(`${name}:${org}:${typeof arg === 'number' ? arg : ''}`);
      sentMailArgs.push({ name, to, args: [org, arg, ...more] });
    };
  }
}

// Website thumbnails are captured from mshots in the background: record instead
// of fetching (must run before the project controller is loaded)
const thumbnailCaptures = [];
r('utils/websiteThumbnail').storeWebsiteThumbnail = async (id) => { thumbnailCaptures.push(String(id)); };

let pass = 0, fail = 0;
function check(name, cond, extra = '') {
  if (cond) pass++; else fail++;
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  [' + extra + ']' : ''}`);
}

(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  if (!mongoose.connection.name.endsWith('_test')) throw new Error(`Refusing to drop "${mongoose.connection.name}": test database name must end in _test`);
  await mongoose.connection.dropDatabase();

  const User = r('models/User'), Organization = r('models/Organization'), Project = r('models/Project');
  const Pin = r('models/Pin'), Comment = r('models/Comment'), Invoice = r('models/Invoice'), Invitation = r('models/Invitation');
  const { settleInvoice } = r('payments/settleInvoice');

  const mkUser = (name, role, extra = {}) => User.create({ name, email: `${name}@e2e.test`, passwordHash: 'x'.repeat(60), role, sessionToken: name + '-s', ...extra });
  const ownerA = await mkUser('ownerA', 'owner');
  const adminA = await mkUser('adminA', 'admin');
  const memberA = await mkUser('memberA', 'member');
  const ownerB = await mkUser('ownerB', 'owner');
  const orgA = await Organization.create({ name: 'Org A', slug: 'org-a-e2e', owner: ownerA._id, plan: 'trial', trialEndsAt: new Date(Date.now() + 9e8) });
  const orgB = await Organization.create({ name: 'Org B', slug: 'org-b-e2e', owner: ownerB._id, plan: 'trial', trialEndsAt: new Date(Date.now() + 9e8) });
  for (const [u, o] of [[ownerA, orgA], [adminA, orgA], [memberA, orgA], [ownerB, orgB]]) { u.organization = o._id; await u.save({ validateBeforeSave: false }); }

  const PA = await Project.create({ name: 'PA', projectType: 'website', websiteUrl: 'https://example.com', owner: ownerA._id, organization: orgA._id, members: [ownerA._id, memberA._id] });
  const PB = await Project.create({ name: 'PB', projectType: 'website', websiteUrl: 'https://example.org', owner: ownerB._id, organization: orgB._id, members: [ownerB._id] });
  const pinA = await Pin.create({ project: PA._id, pageUrl: 'https://example.com/', xPercent: 1, yPercent: 1, pinNumber: 1, createdBy: memberA._id });
  const pinB = await Pin.create({ project: PB._id, pageUrl: 'https://example.org/', xPercent: 1, yPercent: 1, pinNumber: 1, createdBy: ownerB._id });
  await Comment.create({ pin: pinB._id, author: ownerB._id, body: 'secret org B comment' });

  const tok = (u) => jwt.sign({ id: u._id, role: u.role, sessionToken: u.sessionToken }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '1h' });

  const app = r('app');
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, url, { user, token, body, headers = {} } = {}) => {
    const h = { ...headers };
    if (user) h.Authorization = `Bearer ${user._adminToken || tok(user)}`;
    if (token) h.Authorization = `Bearer ${token}`;
    if (body) h['Content-Type'] = 'application/json';
    const res = await fetch(base + url, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
    let data = null; try { data = await res.json(); } catch {}
    return { status: res.status, data };
  };

  // --- #1 tenant isolation
  check('owner of org B cannot read org A project', (await call('GET', `/api/projects/${PA._id}`, { user: ownerB })).status === 403);
  check('owner of org B cannot delete org A project', (await call('DELETE', `/api/projects/${PA._id}`, { user: ownerB })).status === 403);
  const adminRead = await call('GET', `/api/projects/${PA._id}`, { user: adminA });
  check('admin of org A can read org A project', adminRead.status === 200);
  check('member can read own project', (await call('GET', `/api/projects/${PA._id}`, { user: memberA })).status === 200);

  // --- #4 proxy token
  const proxyToken = adminRead.data?.proxyToken;
  check('getProject returns a proxy token', !!proxyToken);
  check('proxy token rejected by the API', (await call('GET', '/api/projects', { token: proxyToken })).status === 401);
  const list = await call('GET', '/api/projects', { user: ownerA });
  check('project list issues no proxy tokens (only GET /projects/:id does)', list.status === 200 && list.data.projects.length > 0 && list.data.projects.every((p) => !p.proxyToken));
  check('getProject names the workspace', !!(await call('GET', `/api/projects/${PA._id}`, { user: adminA })).data?.workspaceName);
  {
    const evilUrl = `https://example.com/?q=</script><script>window.__pwn=1</script>&x='y'${String.fromCharCode(0x2028)}`;
    const injected = r('utils/proxyRewriter').injectScript('<html><head></head><body></body></html>', evilUrl, String(PA._id), 'https://api.e2e', '', false);
    const lit = injected.match(/var __markupPageUrl = (.*);/)?.[1];
    check('the proxied page URL cannot break out of the injected script',
      !injected.includes('<script>window.__pwn') && !!lit && JSON.parse(lit) === evilUrl);
  }

  // --- #6 IDOR
  check('pin of org B cannot be resolved via own project', (await call('PATCH', `/api/projects/${PA._id}/pins/${pinB._id}`, { user: ownerA, body: { status: 'resolved' } })).status === 404);
  check('pin of org B cannot be deleted via own project', (await call('DELETE', `/api/projects/${PA._id}/pins/${pinB._id}`, { user: ownerA })).status === 404);
  check('pin still exists', !!(await Pin.findById(pinB._id)));
  check('comments of org B pin are not readable', (await call('GET', `/api/pins/${pinB._id}/comments`, { user: ownerA })).status === 403);
  check('cannot comment on org B pin', (await call('POST', `/api/pins/${pinB._id}/comments`, { user: memberA, body: { body: 'hi' } })).status === 403);
  check('own pin update still works', (await call('PATCH', `/api/projects/${PA._id}/pins/${pinA._id}`, { user: memberA, body: { status: 'resolved' } })).status === 200);
  {
    const ownersPin = await Pin.create({ project: PA._id, pageUrl: 'https://example.com/', xPercent: 2, yPercent: 2, pinNumber: 901, createdBy: ownerA._id });
    const membersPin = await Pin.create({ project: PA._id, pageUrl: 'https://example.com/', xPercent: 3, yPercent: 3, pinNumber: 902, createdBy: memberA._id });
    const byCommenter = (await call('DELETE', `/api/projects/${PA._id}/pins/${ownersPin._id}`, { user: memberA })).status;
    const ownByCommenter = (await call('DELETE', `/api/projects/${PA._id}/pins/${membersPin._id}`, { user: memberA })).status;
    const byManager = (await call('DELETE', `/api/projects/${PA._id}/pins/${ownersPin._id}`, { user: adminA })).status;
    check('a commenter deletes only their own pins; managers can delete any', byCommenter === 403 && ownByCommenter === 200 && byManager === 200, `${byCommenter}/${ownByCommenter}/${byManager}`);
  }

  // --- #2 XSS sanitization
  {
    // mentions only reach people who can open the project
    const outsider = await mkUser('mentionoutsider', 'member', { organization: orgA._id });
    const mc = await call('POST', `/api/pins/${pinA._id}/comments`, { user: memberA, body: { body: `<p>@[Out](${outsider._id}) @[Owner](${ownerA._id}) please check</p>` } });
    const stored = mc.data?.comment ? await Comment.findById(mc.data.comment._id) : null;
    const ids = (stored?.mentions || []).map(String);
    check('mentions of people without access to the project are dropped', mc.status === 201 && ids.includes(String(ownerA._id)) && !ids.includes(String(outsider._id)), JSON.stringify(ids));
    if (stored) await Comment.deleteOne({ _id: stored._id });
    await User.deleteOne({ _id: outsider._id });
  }
  {
    // developer details on pins are for the team, not org guests
    const ctxGuest = await mkUser('ctxguest', 'guest', { organization: orgA._id });
    const ctxPin = await Pin.create({ project: PA._id, pageUrl: 'https://example.com/ctx', xPercent: 4, yPercent: 4, pinNumber: 903, createdBy: ownerA._id, context: { browser: 'CtxBrowser', consoleErrors: [{ message: 'boom' }] } });
    await Project.updateOne({ _id: PA._id }, { $addToSet: { members: ctxGuest._id } });
    const asGuest = (await call('GET', `/api/projects/${PA._id}/pins?pageUrl=${encodeURIComponent('https://example.com/ctx')}`, { user: ctxGuest })).data?.pins || [];
    const asOwner = (await call('GET', `/api/projects/${PA._id}/pins?pageUrl=${encodeURIComponent('https://example.com/ctx')}`, { user: ownerA })).data?.pins || [];
    check('org guests do not get developer details on pins; the team does', asGuest.length === 1 && !asGuest[0].context && asOwner[0]?.context?.browser === 'CtxBrowser',
      `guest=${asGuest.length}/${!!asGuest[0]?.context} owner=${asOwner[0]?.context?.browser}`);
    await Project.updateOne({ _id: PA._id }, { $pull: { members: ctxGuest._id } });
    await Pin.deleteOne({ _id: ctxPin._id }); await User.deleteOne({ _id: ctxGuest._id });
  }
  const xss = await call('POST', `/api/pins/${pinA._id}/comments`, { user: memberA, body: { body: '<p>ok <strong>b</strong><img src=x onerror="alert(1)"></p><script>alert(2)</script>' } });
  check('comment create works', xss.status === 201 || xss.status === 200, String(xss.status));
  const stored = await Comment.findOne({ pin: pinA._id }).sort({ createdAt: -1 });
  check('stored comment is sanitized', stored && !/onerror|<script|<img/i.test(stored.body) && /<strong>b<\/strong>/.test(stored.body), stored?.body);
  const spaced = r('utils/sanitizeComment').sanitizeCommentBody('<p>needs&nbsp;a\u00a0photo</p>');
  check('comment spaces are stored as normal spaces', spaced === '<p>needs a photo</p>', spaced);
  const nextChunk = 'a=["/assets/cube.glb"]';
  const rewriteJs = (path) => r('utils/proxyRewriter').rewriteJsUrls(nextChunk, `https://site.test${path}`, 'p1', 'https://api.e2e', '', false);
  check('paths inside Next.js chunks are left alone, others are proxied', rewriteJs('/_next/static/chunks/a.js') === nextChunk && rewriteJs('/js/app.js').includes('/api/proxy?url='));
  // Signed-in people have their own request allowance; a forged token doesn't
  const left = async (token) => Number((await fetch(`${base}/api/health`, { headers: { Authorization: `Bearer ${token}` } })).headers.get('ratelimit-remaining'));
  const fakeSession = require('jsonwebtoken').sign({ id: 'someone-new' }, 'not-the-secret');
  const [forged1, forged2] = [await left(fakeSession), await left(require('jsonwebtoken').sign({ id: 'someone-else' }, 'not-the-secret'))];
  const own = await left(require('jsonwebtoken').sign({ id: 'rate-limit-user' }, process.env.JWT_SECRET, { algorithm: 'HS256' }));
  check('request limit is per signed-in user, per IP for forged tokens', own === 599 && forged2 === forged1 - 1, [own, forged1, forged2].join(','));

  // --- dashboard counts (aggregation): PA has 1 resolved pin with 1 comment
  const dash = await call('GET', '/api/projects', { user: ownerA });
  const paCard = dash.data.projects.find((p) => p._id === String(PA._id));
  check('dashboard counts are correct', paCard && paCard.resolvedPinCount === 1 && paCard.openPinCount === 0 && paCard.commentCount === 1,
    paCard && `${paCard.openPinCount}/${paCard.resolvedPinCount}/${paCard.commentCount}`);

  // --- trial workspaces get Pro limits
  const { getLimitsForPlanAsync } = r('config/plans');
  // --- workspaces inside an organization
  const wsList = await call('GET', '/api/workspaces', { user: ownerA });
  const defaultWsA = wsList.data?.workspaces?.find((w) => w.isDefault);
  check('org gets a default workspace holding existing projects', wsList.status === 200 && defaultWsA && defaultWsA.projectCount === 1, JSON.stringify(wsList.data));
  check('members cannot create workspaces', (await call('POST', '/api/workspaces', { user: memberA, body: { name: 'Nope' } })).status === 403);
  const wsClient = await call('POST', '/api/workspaces', { user: adminA, body: { name: 'Client X' } });
  check('admin creates a workspace', wsClient.status === 201 && wsClient.data.workspace.name === 'Client X');
  check('duplicate workspace names are refused', (await call('POST', '/api/workspaces', { user: ownerA, body: { name: 'client x' } })).status === 400);
  const wsId = wsClient.data.workspace._id;
  const pInWs = await call('POST', '/api/projects', { user: ownerA, body: { name: 'In workspace', websiteUrl: 'https://example.net', workspace: wsId } });
  check('a new website project shows the mshots thumbnail and its capture is stored in the background',
    pInWs.status === 201 && /^https:\/\/s0\.wp\.com\/mshots\/v1\//.test(pInWs.data.project?.thumbnail || '')
    && thumbnailCaptures.includes(String(pInWs.data.project?._id)), pInWs.data.project?.thumbnail);
  check('project is created in the chosen workspace', pInWs.status === 201 && String(pInWs.data.project.workspace) === wsId);
  const filtered = await call('GET', `/api/projects?workspace=${wsId}`, { user: ownerA });
  const filteredDefault = await call('GET', `/api/projects?workspace=${defaultWsA._id}`, { user: ownerA });
  check('projects filter by workspace (default includes legacy projects)', filtered.data.projects.length === 1 && filteredDefault.data.projects.some((p) => p._id === String(PA._id)) && !filteredDefault.data.projects.some((p) => p._id === pInWs.data.project._id));
  check('org B cannot see or delete org A workspaces', !(await call('GET', '/api/workspaces', { user: ownerB })).data.workspaces.some((w) => w._id === wsId) && (await call('DELETE', `/api/workspaces/${wsId}`, { user: ownerB })).status === 404);
  const otherOrgWs = (await call('GET', '/api/workspaces', { user: ownerB })).data.workspaces[0]._id;
  check('a project cannot be moved into another org\'s workspace', (await call('PATCH', `/api/projects/${PA._id}`, { user: ownerA, body: { workspace: otherOrgWs } })).status === 400);
  await Project.updateOne({ _id: PA._id }, { $push: { memberAccess: { user: memberA._id, level: 'manage' } } });
  const moveByProjectManager = await call('PATCH', `/api/projects/${PA._id}`, { user: memberA, body: { workspace: wsId } });
  await Project.updateOne({ _id: PA._id }, { $pull: { memberAccess: { user: memberA._id } } });
  check('moving a project needs manage on the target workspace', moveByProjectManager.status === 403 && String((await Project.findById(PA._id)).workspace || '') !== wsId, String(moveByProjectManager.status));
  // workspace members see every project in the workspace
  const wsMember = await mkUser('wsMemberA', 'member', { organization: orgA._id });
  const wsProjId = pInWs.data.project._id;
  check('non-member cannot open a workspace project', (await call('GET', `/api/projects/${wsProjId}`, { user: wsMember })).status === 403);
  check('workspace members must belong to the organization', (await call('PUT', `/api/workspaces/${wsId}/members`, { user: ownerA, body: { userIds: [String(ownerB._id)] } })).status === 400);
  const setMembers = await call('PUT', `/api/workspaces/${wsId}/members`, { user: ownerA, body: { userIds: [String(wsMember._id)] } });
  const memberList = await call('GET', '/api/projects', { user: wsMember });
  check('workspace member sees its projects', setMembers.status === 200 && (await call('GET', `/api/projects/${wsProjId}`, { user: wsMember })).status === 200
    && memberList.data.projects.some((p) => p._id === wsProjId) && !memberList.data.projects.some((p) => p._id === String(PA._id)));
  check('workspace member can comment on its projects', (await call('POST', `/api/projects/${wsProjId}/pins`, { user: wsMember, body: { pageUrl: 'https://example.net/', xPercent: 5, yPercent: 5 } })).status === 201);

  // access levels (view < comment < manage), inherited from the workspace
  const setLevel = (level) => call('PUT', `/api/workspaces/${wsId}/members`, { user: ownerA, body: { members: [{ userId: String(wsMember._id), level }] } });
  await setLevel('view');
  check('view level can read but not pin', (await call('GET', `/api/projects/${wsProjId}`, { user: wsMember })).data?.access === 'view'
    && (await call('POST', `/api/projects/${wsProjId}/pins`, { user: wsMember, body: { pageUrl: 'https://example.net/', xPercent: 6, yPercent: 6 } })).status === 403);
  check('comment level cannot manage the project', (await setLevel('comment')).status === 200
    && (await call('PATCH', `/api/projects/${wsProjId}`, { user: wsMember, body: { name: 'Renamed by member' } })).status === 403);
  await setLevel('manage');
  const mgrProject = await call('POST', '/api/projects', { user: wsMember, body: { name: 'Made by manager', websiteUrl: 'https://example.net/m', workspace: wsId } });
  check('workspace managers manage its projects and can create new ones', (await call('PATCH', `/api/projects/${wsProjId}`, { user: wsMember, body: { name: 'In workspace' } })).status === 200
    && mgrProject.status === 201 && (await call('POST', '/api/projects', { user: wsMember, body: { name: 'Elsewhere', websiteUrl: 'https://example.net/e' } })).status === 403);
  check('workspace managers cannot rename or delete the workspace', (await call('PATCH', `/api/workspaces/${wsId}`, { user: wsMember, body: { name: 'Nope' } })).status === 403);
  const guestUser = await mkUser('wsGuestA', 'guest', { organization: orgA._id });
  const capped = await call('PUT', `/api/workspaces/${wsId}/members`, { user: ownerA, body: { members: [{ userId: String(wsMember._id), level: 'manage' }, { userId: String(guestUser._id), level: 'manage' }] } });
  check('guests are capped at comment', capped.data?.members?.find((m) => m._id === String(guestUser._id))?.level === 'comment');
  // project-level access overrides for one project
  const paView = await call('PATCH', `/api/projects/${PA._id}/members/${memberA._id}/access`, { user: ownerA, body: { level: 'view' } });
  check('project access level applies', paView.status === 200
    && (await call('POST', `/api/projects/${PA._id}/pins`, { user: memberA, body: { pageUrl: 'https://example.com/', xPercent: 7, yPercent: 7 } })).status === 403);
  await call('PATCH', `/api/projects/${PA._id}/members/${memberA._id}/access`, { user: ownerA, body: { level: 'comment' } });
  check('members cannot change project access', (await call('PATCH', `/api/projects/${PA._id}/members/${memberA._id}/access`, { user: memberA, body: { level: 'manage' } })).status === 403);
  // organization roles are set on the Team page, not by project actions
  check('admins change organization roles', (await call('PATCH', `/api/workspaces/people/${guestUser._id}/role`, { user: adminA, body: { role: 'member' } })).status === 200
    && (await call('PATCH', `/api/workspaces/people/${ownerA._id}/role`, { user: adminA, body: { role: 'member' } })).status === 403
    && (await call('PATCH', `/api/workspaces/people/${guestUser._id}/role`, { user: memberA, body: { role: 'admin' } })).status === 403);
  await r('utils/cascade').deleteProjectCascade(await Project.findById(mgrProject.data.project._id));

  // workspace review links were retired: no routes, old links refused, stored ones turned off
  check('workspace review links can no longer be created', (await call('POST', `/api/workspaces/${wsId}/share`, { user: adminA, body: {} })).status === 404);
  const WorkspaceModel = r('models/Workspace');
  await WorkspaceModel.updateOne({ _id: wsId }, { $set: { shareSettings: { enabled: true, token: 'feedface0123456789abcdef', allowComments: true } } });
  check('an old workspace review link no longer opens', (await call('GET', '/api/guest/workspace/feedface0123456789abcdef')).status === 404
    && (await call('GET', `/api/guest/feedface0123456789abcdef.${wsProjId}`)).status === 404);
  check('the guest proxy ignores workspace links', !(await r('utils/sharing').isProjectShared(await Project.findById(wsProjId))));
  await r('utils/retireWorkspaceLinks').retireWorkspaceLinks();
  check('stored workspace links are turned off at startup', (await WorkspaceModel.findById(wsId).lean()).shareSettings.enabled === false);

  // invite people to a workspace
  const inviteeExisting = await mkUser('wsInviteeA', 'member', { organization: orgA._id });
  const wsInv = await call('POST', `/api/workspaces/${wsId}/invitations`, { user: ownerA, body: { emails: ['newclient@e2e.test', 'wsinviteea@e2e.test', 'ownerb@e2e.test'], role: 'member' } });
  const byEmail = Object.fromEntries((wsInv.data?.results || []).map((x) => [x.email, x.status]));
  check('workspace invite: new email invited, org user added, other org refused',
    wsInv.status === 201 && byEmail['newclient@e2e.test'] === 'invited' && byEmail['wsinviteea@e2e.test'] === 'added' && byEmail['ownerb@e2e.test'] === 'error', JSON.stringify(wsInv.data));
  check('added org user sees the workspace project', (await call('GET', `/api/projects/${wsProjId}`, { user: inviteeExisting })).status === 200);
  check('members cannot invite to workspaces', (await call('POST', `/api/workspaces/${wsId}/invitations`, { user: memberA, body: { emails: ['x@e2e.test'] } })).status === 403);
  // Stored tokens are hashed: the raw token comes from the emailed link
  const wsInviteMail = [...sentMailArgs].reverse().find((m) => m.name === 'sendInvitationEmail' && m.to === 'newclient@e2e.test');
  const wsInvite = { token: wsInviteMail ? new URL(wsInviteMail.args[2]).searchParams.get('token') : null };
  const pendingList = await call('GET', `/api/workspaces/${wsId}/invitations`, { user: adminA });
  check('pending workspace invitations are listed without tokens', pendingList.data?.invitations?.length === 1 && !pendingList.data.invitations[0].token);
  const inviteInfo = await call('GET', `/api/invitations/${wsInvite.token}`);
  check('invitation page names the workspace', inviteInfo.status === 200 && /Client X/.test(inviteInfo.data.invitation.projectName));
  const signupRes = await call('POST', '/api/auth/signup', { body: { name: 'New Client', email: 'newclient@e2e.test', password: 'Str0ng!Passw0rd', acceptTerms: true, invitationToken: wsInvite.token } });
  const newClient = await User.findOne({ email: 'newclient@e2e.test' });
  check('accepting a workspace invitation joins the org and the workspace',
    signupRes.status === 201 && signupRes.data.invitedWorkspaceId === wsId && String(newClient.organization) === String(orgA._id)
      && (await call('GET', `/api/projects/${wsProjId}`, { user: newClient })).status === 200, JSON.stringify(signupRes.data?.message || signupRes.status));
  const recipients = await r('utils/notifier').getRecipients(wsProjId, ownerA._id);
  check('workspace members get project notifications', recipients.some((u) => String(u._id) === String(newClient._id)));

  // signup accepts invitations from one organization only: an admin invite from
  // another org must not carry its role (or its projects) into this one
  const mixAdmin = await Invitation.create({ email: 'mixed@e2e.test', project: PB._id, organization: orgB._id, invitedBy: ownerB._id, role: 'admin', token: 'mixb'.repeat(16) });
  const mixGuest = await Invitation.create({ email: 'mixed@e2e.test', project: PA._id, organization: orgA._id, invitedBy: ownerA._id, role: 'guest', level: 'view', token: 'mixa'.repeat(16) });
  const mixRes = await call('POST', '/api/auth/signup', { headers: { 'X-Forwarded-For': '10.66.0.1' }, body: { name: 'Mixed', email: 'mixed@e2e.test', password: 'Str0ng!Passw0rd', acceptTerms: true, invitationToken: mixGuest.token } });
  const mixed = await User.findOne({ email: 'mixed@e2e.test' });
  check('signup applies only the invited organization\'s invitations', mixRes.status === 201 && String(mixed?.organization) === String(orgA._id)
    && mixed.role === 'guest' && (await Invitation.findById(mixAdmin._id)).status === 'pending'
    && !(await Project.findById(PB._id)).members.some((m) => String(m) === String(mixed._id)), `${mixRes.status} role=${mixed?.role}`);
  await Invitation.deleteMany({ email: 'mixed@e2e.test' });
  if (mixed) { await Project.updateOne({ _id: PA._id }, { $pull: { members: mixed._id, memberAccess: { user: mixed._id } } }); await User.deleteOne({ _id: mixed._id }); }

  // plan limit on workspaces
  await Organization.updateOne({ _id: orgB._id }, { $set: { 'limitOverrides.maxWorkspaces': 1 } });
  const overLimit = await call('POST', '/api/workspaces', { user: ownerB, body: { name: 'Second' } });
  check('the app gets the limits of the organization, with its own overrides', (await call('GET', '/api/auth/me', { user: ownerB })).data?.user?.orgLimits?.maxWorkspaces === 1);
  check('workspace limit is enforced', overLimit.status === 403 && overLimit.data.code === 'WORKSPACE_LIMIT', JSON.stringify(overLimit.data));
  await Organization.updateOne({ _id: orgB._id }, { $unset: { 'limitOverrides.maxWorkspaces': 1 } });

  check('the default workspace cannot be deleted', (await call('DELETE', `/api/workspaces/${defaultWsA._id}`, { user: ownerA })).status === 400);
  const delWs = await call('DELETE', `/api/workspaces/${wsId}`, { user: ownerA });
  const movedProject = await Project.findById(pInWs.data.project._id);
  check('deleting a workspace keeps its projects in the default one', delWs.status === 200 && String(movedProject.workspace) === String(defaultWsA._id));
  await r('utils/cascade').deleteProjectCascade(movedProject);

  check('trial gets Pro limits', (await getLimitsForPlanAsync('trial')).hasVersionHistory === true);

  // --- invite cannot rewrite another org's user role
  const inv = await call('POST', `/api/projects/${PA._id}/members`, { user: ownerA, body: { email: 'ownerB@e2e.test', role: 'guest' } });
  const ownerBAfter = await User.findById(ownerB._id);
  check('inviting org B owner does not change their role', ownerBAfter.role === 'owner', `status ${inv.status}, role ${ownerBAfter.role}`);
  check('a user of another organization cannot be added to a project', inv.status === 400
    && !(await Project.findById(PA._id)).members.some((m) => String(m) === String(ownerB._id)), `status ${inv.status}`);
  const tokInv = await call('POST', `/api/projects/${PA._id}/members`, { user: ownerA, body: { email: 'tokencheck@e2e.test', role: 'member' } });
  const tokResend = tokInv.data?.invitation?._id ? await call('POST', `/api/invitations/${tokInv.data.invitation._id}/resend`, { user: ownerA }) : null;
  check('invitation responses never include the signup token', tokInv.status === 201 && tokInv.data.invitation && !('token' in tokInv.data.invitation)
    && (!tokResend?.data?.invitation || !('token' in tokResend.data.invitation)), `status ${tokInv.status}/${tokResend?.status}`);
  if (tokInv.data?.invitation?._id) await Invitation.deleteOne({ _id: tokInv.data.invitation._id });
  await Project.updateOne({ _id: PA._id }, { $addToSet: { members: ownerB._id } });
  check('a member record on another org\'s project grants no access', (await call('GET', `/api/projects/${PA._id}`, { user: ownerB })).status === 403);
  await Project.updateOne({ _id: PA._id }, { $pull: { members: ownerB._id } });

  // --- invitation cancel
  const invitation = await Invitation.create({ email: 'new@e2e.test', project: PA._id, organization: orgA._id, invitedBy: ownerA._id, role: 'member', token: 't'.repeat(64) });
  check('org B owner cannot cancel org A invitation', (await call('DELETE', `/api/invitations/${invitation._id}`, { user: ownerB })).status === 403);
  const invList = await call('GET', `/api/projects/${PA._id}/invitations`, { user: ownerA });
  check('invitation list hides tokens', invList.status === 200 && invList.data.invitations.every((i) => !i.token));
  check('only managers see pending project invitations', (await call('GET', `/api/projects/${PA._id}/invitations`, { user: memberA })).status === 403);
  check('org A owner can cancel', (await call('DELETE', `/api/invitations/${invitation._id}`, { user: ownerA })).status === 200);
  {
    // people who manage the project (not only owners/admins) can resend and cancel its invitations
    const mInv = await Invitation.create({ email: 'mgrinv@e2e.test', project: PA._id, organization: orgA._id, invitedBy: ownerA._id, role: 'member', token: 'm'.repeat(64) });
    const setAccess = (level) => Project.updateOne({ _id: PA._id }, { $pull: { memberAccess: { user: memberA._id } } })
      .then(() => Project.updateOne({ _id: PA._id }, { $push: { memberAccess: { user: memberA._id, level } } }));
    await setAccess('comment');
    const asCommenter = (await call('POST', `/api/invitations/${mInv._id}/resend`, { user: memberA })).status;
    await setAccess('manage');
    const resent = (await call('POST', `/api/invitations/${mInv._id}/resend`, { user: memberA })).status;
    const cancelled = (await call('DELETE', `/api/invitations/${mInv._id}`, { user: memberA })).status;
    await setAccess('comment');
    check('project managers can resend and cancel its invitations; commenters cannot', asCommenter === 403 && resent === 200 && cancelled === 200, `${asCommenter}/${resent}/${cancelled}`);
    check('a malformed invitation id is a 404, not a server error', (await call('DELETE', '/api/invitations/not-an-id', { user: ownerA })).status === 404);
  }

  // --- guest share links
  const bcrypt = require('bcryptjs');
  PA.shareSettings = { enabled: true, token: 'sharetokenA', allowComments: true, passwordHash: await bcrypt.hash('pw123', 4) };
  await PA.save();
  check('guest pins require password token', (await call('GET', '/api/guest/sharetokenA/pins')).status === 401);
  const gp = await call('GET', '/api/guest/sharetokenA?password=pw123');
  check('correct password returns guest access token', gp.status === 200 && !!gp.data.guestAccessToken);
  const gh = { 'X-Guest-Access': gp.data.guestAccessToken };
  const gpins = await call('GET', '/api/guest/sharetokenA/pins', { headers: gh });
  check('guest pins load with access token', gpins.status === 200);
  check('guest pins do not expose member emails', gpins.status === 200 && !JSON.stringify(gpins.data).includes('@e2e.test'));
  await Pin.updateOne({ project: PA._id }, { $set: { context: { browser: 'Chrome 1', os: 'Linux', timeZone: 'Europe/Berlin', consoleErrors: [{ level: 'error', message: 'secret stack' }] } } });
  const gpinsCtx = await call('GET', '/api/guest/sharetokenA/pins', { headers: gh });
  check('guest pins carry no technical details', gpinsCtx.status === 200 && gpinsCtx.data?.pins?.length > 0 && gpinsCtx.data.pins.every((p) => p.context === undefined), JSON.stringify(gpinsCtx.data?.pins?.[0]?.context));
  check('guest cannot read another project\'s pin comments', (await call('GET', `/api/guest/sharetokenA/pins/${pinB._id}/comments`, { headers: gh })).status === 404);
  const gpin = await call('POST', '/api/guest/sharetokenA/pins', { headers: gh, body: { guestName: 'G', guestEmail: 'g@x.io', pageUrl: 'https://example.com/', xPercent: 2, yPercent: 2 } });
  check('guest can create pin with token', gpin.status === 201, String(gpin.status));
  PA.shareSettings.passwordHash = await bcrypt.hash('changed', 4); await PA.save();
  check('password change revokes guest token', (await call('GET', '/api/guest/sharetokenA/pins', { headers: gh })).status === 401);
  PA.shareSettings.passwordHash = undefined; PA.shareSettings.expiresAt = new Date(Date.now() - 1000); await PA.save();
  check('expired share link blocked on pins', (await call('GET', '/api/guest/sharetokenA/pins')).status === 410);

  // --- #3 proxy SSRF
  const forged = { Cookie: '__markup_proxy_ctx=' + encodeURIComponent(JSON.stringify({ guest: true })) };
  check('forged guest cookie cannot reach metadata IP', (await call('GET', `/api/proxy?url=${encodeURIComponent('http://169.254.169.254/')}&projectId=${PB._id}`, { headers: forged })).status === 403);
  check('forged guest cookie on unshared project is refused', (await call('GET', `/api/proxy?url=${encodeURIComponent('https://example.org/')}&projectId=${PB._id}`, { headers: forged })).status === 403);

  // --- billing: /upgrade
  const up = await call('POST', '/api/billing/upgrade', { user: ownerA, body: { plan: 'pro' } });
  check('trial org cannot get Pro without paying', up.status === 402, String(up.status));
  orgA.isLocked = true; orgA.lockedReason = 'Payment overdue'; orgA.plan = 'starter'; await orgA.save();
  check('locked org cannot self-unlock via /upgrade', (await call('POST', '/api/billing/upgrade', { user: ownerA, body: { plan: 'starter' } })).status === 402);

  // --- billing: settleInvoice concurrency + renewal period
  orgA.isLocked = false; orgA.lockedReason = null; orgA.plan = 'trial'; orgA.subscription = {}; await orgA.save();
  const inv1 = await Invoice.create({ organization: orgA._id, plan: 'pro', amount: 2900, currency: 'USD', status: 'pending', provider: 'paypal' });
  const [s1, s2] = await Promise.all([settleInvoice(inv1._id, {}), settleInvoice(inv1._id, {})]);
  const applied = [s1, s2].filter((s) => s.ok && !s.alreadyPaid).length;
  check('concurrent settles apply exactly once', applied === 1, `applied=${applied}`);
  const orgAfter = await Organization.findById(orgA._id);
  const end1 = new Date(orgAfter.subscription.currentPeriodEnd);
  const days1 = Math.round((end1 - Date.now()) / 864e5);
  check('checkout settle grants ~1 month', orgAfter.plan === 'pro' && days1 >= 27 && days1 <= 31, `${days1} days`);

  const renewal = await Invoice.create({ organization: orgA._id, plan: 'pro', amount: 2900, currency: 'USD', status: 'pending', provider: 'paypal', billingMonth: '2099-01', dueAt: new Date(Date.now() + 9e8) });
  await settleInvoice(renewal._id, {});
  const orgAfter2 = await Organization.findById(orgA._id);
  check('paying a renewal invoice does not extend the period again', +new Date(orgAfter2.subscription.currentPeriodEnd) === +end1);

  const stale = await Invoice.create({ organization: orgA._id, plan: 'pro', amount: 2900, currency: 'USD', status: 'pending', provider: 'paypal', billingMonth: '2099-02', dueAt: new Date(Date.now() - 1000) });
  orgAfter2.plan = 'free'; await orgAfter2.save();
  const { runBilling } = r('scripts/runBilling');
  await runBilling();
  const staleAfter = await Invoice.findById(stale._id);
  const orgAfter3 = await Organization.findById(orgA._id);
  check('cron voids overdue invoice of org that moved to free (no lock)', staleAfter.status === 'void' && !orgAfter3.isLocked, `${staleAfter.status}, locked=${orgAfter3.isLocked}`);

  // --- Phase 2B/C: invoices, GST, receipts, cancel, refunds, admin tools
  process.env.SELLER_GSTIN = '27AAPFU0939F1ZV';
  process.env.SELLER_STATE = 'Maharashtra';
  process.env.SELLER_LEGAL_NAME = 'Test Seller Pvt Ltd';
  const billOwner = await mkUser('billowner', 'owner');
  const billOrg = await Organization.create({ name: 'Bill Co', slug: 'bill-co-e2e', owner: billOwner._id, plan: 'trial', trialEndsAt: new Date(Date.now() + 9e8),
    billingDetails: { legalName: 'Bill Co LLP', state: 'Maharashtra', country: 'India', taxId: '27AAACB1234C1Z5' } });
  billOwner.organization = billOrg._id; await billOwner.save({ validateBeforeSave: false });

  const inrInv = await Invoice.create({ organization: billOrg._id, plan: 'starter', amount: 100800, currency: 'INR', status: 'pending', provider: 'razorpay' });
  await settleInvoice(inrInv._id, { providerPaymentId: 'pay_e2e_1' });
  const settled = await Invoice.findById(inrInv._id);
  check('paid invoice gets a sequential number', /^INV-\d{4}-\d{6}$/.test(settled.invoiceNumber || ''), settled.invoiceNumber);
  const t = settled.tax || {};
  check('intra-state GST split is CGST+SGST and adds up', t.cgst > 0 && t.sgst > 0 && t.igst === 0 && t.taxable + t.cgst + t.sgst === settled.amount, JSON.stringify(t));
  check('invoice snapshots buyer GSTIN', settled.buyer && settled.buyer.taxId === '27AAACB1234C1Z5');
  await new Promise((res) => setTimeout(res, 300));
  check('receipt email sent on payment', sentMail.some((m) => m.startsWith('sendPaymentReceiptEmail')));
  const pdf = await fetch(`${base}/api/billing/invoices/${inrInv._id}/pdf`, { headers: { Authorization: `Bearer ${tok(billOwner)}` } });
  const pdfBuf = Buffer.from(await pdf.arrayBuffer());
  check('invoice PDF downloads', pdf.status === 200 && pdfBuf.slice(0, 4).toString() === '%PDF', `${pdf.status} ${pdfBuf.length}b`);

  // cancel → keeps plan, then ends at period end
  const cancel = await call('POST', '/api/billing/cancel', { user: billOwner });
  const afterCancel = await Organization.findById(billOrg._id);
  check('cancel keeps plan until period end', cancel.status === 200 && afterCancel.plan === 'starter' && afterCancel.subscription.cancelAtPeriodEnd === true, String(cancel.status));
  check('resume undoes cancel', (await call('POST', '/api/billing/resume', { user: billOwner })).status === 200 && !(await Organization.findById(billOrg._id)).subscription.cancelAtPeriodEnd);
  // unpaid renewal at cancel time is voided and its month taken back off
  const periodBefore = new Date((await Organization.findById(billOrg._id)).subscription.currentPeriodEnd);
  const renewal2 = await Invoice.create({ organization: billOrg._id, plan: 'starter', amount: 100800, currency: 'INR', status: 'pending', provider: 'razorpay', billingMonth: '2099-05', dueAt: new Date(Date.now() + 9e8) });
  await call('POST', '/api/billing/cancel', { user: billOwner });
  const afterCancel2 = await Organization.findById(billOrg._id);
  check('cancel voids unpaid renewal and rolls period back a month',
    (await Invoice.findById(renewal2._id)).status === 'void' && new Date(afterCancel2.subscription.currentPeriodEnd) < periodBefore);
  afterCancel2.subscription.currentPeriodEnd = new Date(Date.now() - 1000); await afterCancel2.save();
  await runBilling();
  const ended = await Organization.findById(billOrg._id);
  check('cancelled plan moves to free when the period ends', ended.plan === 'free' && ended.subscription.status === 'canceled', `${ended.plan}/${ended.subscription.status}`);

  // cancel then resume inside the renewal window keeps the subscription billed
  {
    const rp = r('payments/razorpayProvider');
    const saved = { isConfigured: rp.isConfigured, createOrder: rp.createOrder };
    let orderSeq = 0;
    rp.isConfigured = () => true;
    rp.createOrder = async () => ({ providerOrderId: `order_renew_e2e_${++orderSeq}`, amount: 100800, currency: 'INR' });
    r('payments').clearPaymentSettingsCache();
    try {
      const rnOwner = await mkUser('renewowner', 'owner');
      const rnOrg = await Organization.create({ name: 'Renew Co', slug: 'renew-co-e2e', owner: rnOwner._id, plan: 'starter',
        subscription: { status: 'active', provider: 'razorpay', currentPeriodEnd: new Date(Date.now() + 12 * 3600e3) } });
      rnOwner.organization = rnOrg._id; await rnOwner.save({ validateBeforeSave: false });
      const { phaseGenerateAnniversary } = r('scripts/runBilling');
      await phaseGenerateAnniversary();
      const first = await Invoice.findOne({ organization: rnOrg._id, billingMonth: { $type: 'string' } });
      await call('POST', '/api/billing/cancel', { user: rnOwner });
      await call('POST', '/api/billing/resume', { user: rnOwner });
      const voided = await Invoice.findById(first?._id);
      await phaseGenerateAnniversary();
      const again = await Invoice.find({ organization: rnOrg._id, billingMonth: { $type: 'string' } });
      const rnAfter = await Organization.findById(rnOrg._id);
      check('cancel then resume in the renewal window still bills the next month',
        first?.status === 'pending' && voided?.status === 'void' && again.length === 1 && again[0].status === 'pending'
          && again[0].razorpayOrderId === 'order_renew_e2e_2' && new Date(rnAfter.subscription.currentPeriodEnd) > new Date(Date.now() + 20 * 864e5),
        `first=${first?.status} voided=${voided?.status} n=${again.length} now=${again[0]?.status}/${again[0]?.razorpayOrderId}`);

      // a paid downgrade after the renewal was issued: that month is billed at the new plan
      const PS = r('models/PaymentSettings');
      const ps = await PS.getSingleton();
      const allowedBefore = ps.allowDowngrades;
      await PS.updateOne({ _id: ps._id }, { $set: { allowDowngrades: true } });
      r('payments').clearPaymentSettingsCache();
      const dgOwner = await mkUser('downgradeowner', 'owner');
      const dgOrg = await Organization.create({ name: 'Downgrade Co', slug: 'downgrade-co-e2e', owner: dgOwner._id, plan: 'pro',
        subscription: { status: 'active', provider: 'razorpay', currentPeriodEnd: new Date(Date.now() + 12 * 3600e3) } });
      dgOwner.organization = dgOrg._id; await dgOwner.save({ validateBeforeSave: false });
      await phaseGenerateAnniversary();
      const proRenewal = await Invoice.findOne({ organization: dgOrg._id, billingMonth: { $type: 'string' } });
      const dg = await call('POST', '/api/billing/upgrade', { user: dgOwner, body: { plan: 'starter' } });
      await phaseGenerateAnniversary();
      const reissued = await Invoice.find({ organization: dgOrg._id, billingMonth: { $type: 'string' } });
      check('a paid downgrade bills the next month at the new plan', proRenewal?.plan === 'pro' && dg.status === 200
        && reissued.length === 1 && reissued[0].status === 'pending' && reissued[0].plan === 'starter',
        `dg=${dg.status} ${dg.data?.message || ''} n=${reissued.length} ${reissued[0]?.status}/${reissued[0]?.plan}`);
      await PS.updateOne({ _id: ps._id }, { $set: { allowDowngrades: allowedBefore } });
    } finally {
      Object.assign(rp, saved);
      r('payments').clearPaymentSettingsCache();
    }
  }

  {
    // a declined PayPal renewal stays pending, so reminders and the lock still follow
    const pp = r('payments/paypalProvider');
    const denied = (orderId) => ({ event_type: 'PAYMENT.CAPTURE.DENIED', resource: { supplementary_data: { related_ids: { order_id: orderId } } } });
    const ppRenewal = await Invoice.create({ organization: billOrg._id, plan: 'starter', amount: 1200, currency: 'USD', status: 'pending', provider: 'paypal', paypalOrderId: 'PP-DENY-RENEW', billingMonth: '2099-09', dueAt: new Date(Date.now() + 9e8) });
    const ppCheckout = await Invoice.create({ organization: billOrg._id, plan: 'starter', amount: 1200, currency: 'USD', status: 'pending', provider: 'paypal', paypalOrderId: 'PP-DENY-ONEOFF' });
    await pp.handleWebhookEvent(denied('PP-DENY-RENEW'));
    await pp.handleWebhookEvent(denied('PP-DENY-ONEOFF'));
    check('a declined PayPal renewal stays pending; a declined checkout is marked failed',
      (await Invoice.findById(ppRenewal._id)).status === 'pending' && (await Invoice.findById(ppCheckout._id)).status === 'failed');
    await Invoice.deleteMany({ _id: { $in: [ppRenewal._id, ppCheckout._id] } });

    // a completed capture settles the invoice only for its exact amount and currency
    const captured = (orderId, value, currency_code = 'USD') => ({ event_type: 'PAYMENT.CAPTURE.COMPLETED', resource: { id: `CAP-${orderId}-${value}`, status: 'COMPLETED', amount: { value, currency_code }, supplementary_data: { related_ids: { order_id: orderId } } } });
    const ppOrg = await Organization.create({ name: 'PP Amount Co', slug: 'pp-amount-e2e', owner: billOrg.owner, plan: 'trial', trialEndsAt: new Date(Date.now() + 9e8) });
    const ppAmount = await Invoice.create({ organization: ppOrg._id, plan: 'starter', amount: 1200, currency: 'USD', status: 'pending', provider: 'paypal', paypalOrderId: 'PP-AMOUNT' });
    await pp.handleWebhookEvent(captured('PP-AMOUNT', '1.00'));
    await pp.handleWebhookEvent(captured('PP-AMOUNT', '12.00', 'EUR'));
    const notSettled = (await Invoice.findById(ppAmount._id)).status;
    await pp.handleWebhookEvent(captured('PP-AMOUNT', '12.00'));
    check('a PayPal capture for the wrong amount or currency does not settle; the exact amount does',
      notSettled === 'pending' && (await Invoice.findById(ppAmount._id)).status === 'paid', notSettled);
    await Invoice.deleteMany({ organization: ppOrg._id }); await Organization.deleteOne({ _id: ppOrg._id });

    // a redelivered PayPal refund webhook is recorded once
    const refInv = await Invoice.create({ organization: billOrg._id, plan: 'starter', amount: 1200, currency: 'USD', status: 'paid', provider: 'paypal', paypalCaptureId: 'CAP-REFUND-E2E' });
    const refundEvent = { event_type: 'PAYMENT.CAPTURE.REFUNDED', resource: { id: 'REF-1', amount: { value: '5.00' }, links: [{ rel: 'up', href: 'https://api.paypal.com/v2/payments/captures/CAP-REFUND-E2E' }] } };
    await pp.handleWebhookEvent(refundEvent);
    await pp.handleWebhookEvent(refundEvent);
    const afterRefunds = await Invoice.findById(refInv._id);
    check('a redelivered PayPal refund is recorded once', afterRefunds.refundAmount === 500 && afterRefunds.status === 'paid', `${afterRefunds.refundAmount}/${afterRefunds.status}`);
    await Invoice.deleteOne({ _id: refInv._id });

    // paying a newer renewal keeps the lock while an older one is still overdue
    const lkBill = await Organization.findById(billOrg._id);
    const saveState = { plan: lkBill.plan, isLocked: lkBill.isLocked, lockedReason: lkBill.lockedReason, subscription: lkBill.subscription?.toObject?.() || lkBill.subscription };
    await Organization.updateOne({ _id: billOrg._id }, { $set: { plan: 'starter', isLocked: true, lockedReason: 'Payment overdue' } });
    const overdueOld = await Invoice.create({ organization: billOrg._id, plan: 'starter', amount: 1200, currency: 'USD', status: 'pending', provider: 'paypal', billingMonth: '2099-10', dueAt: new Date(Date.now() - 864e5) });
    const newer = await Invoice.create({ organization: billOrg._id, plan: 'starter', amount: 1200, currency: 'USD', status: 'pending', provider: 'paypal', billingMonth: '2099-11', dueAt: new Date(Date.now() + 9e8) });
    await settleInvoice(newer._id, {});
    const stillLocked = (await Organization.findById(billOrg._id)).isLocked;
    await settleInvoice(overdueOld._id, {});
    const unlocked = !(await Organization.findById(billOrg._id)).isLocked;
    check('paying a newer renewal keeps the lock until the overdue one is paid', stillLocked === true && unlocked, `stillLocked=${stillLocked} unlocked=${unlocked}`);
    await Invoice.deleteMany({ _id: { $in: [overdueOld._id, newer._id] } });
    await Organization.updateOne({ _id: billOrg._id }, { $set: saveState });
  }

  // refund of the current period revokes the plan
  const { applyRefund } = r('payments/refundInvoice');
  ended.plan = 'pro'; ended.subscription.currentPeriodEnd = new Date(Date.now() + 20 * 864e5); ended.subscription.status = 'active'; await ended.save();
  const proInv = await Invoice.create({ organization: billOrg._id, plan: 'pro', amount: 2900, currency: 'USD', status: 'paid', provider: 'paypal', paypalCaptureId: 'cap_e2e', periodStart: new Date(), periodEnd: new Date(Date.now() + 20 * 864e5) });
  const partial = await applyRefund(proInv, 1000);
  check('partial refund is recorded without revoking', partial.full === false && (await Organization.findById(billOrg._id)).plan === 'pro');
  const full = await applyRefund(await Invoice.findById(proInv._id), 2900);
  check('full refund of current period moves org to free', full.downgraded === true && (await Organization.findById(billOrg._id)).plan === 'free' && (await Invoice.findById(proInv._id)).status === 'refunded');
  check('refund is idempotent', (await applyRefund(await Invoice.findById(proInv._id), 2900)).alreadyApplied === true);
  const replay = await settleInvoice(proInv._id, { providerPaymentId: 'pay_replay' });
  const replayApi = await call('POST', '/api/billing/verify-payment', { user: billOwner, body: { invoiceId: String(proInv._id) } });
  check('a refunded payment cannot be settled again', replay.ok === false && replay.reason === 'refunded' && replayApi.status === 409
    && (await Invoice.findById(proInv._id)).status === 'refunded' && (await Organization.findById(billOrg._id)).plan === 'free', `${replay.reason}/${replayApi.status}`);

  // billing details validation
  check('invalid Indian GSTIN rejected', (await call('PUT', '/api/billing/details', { user: billOwner, body: { country: 'India', taxId: 'NOTAGSTIN' } })).status === 400);
  check('valid billing details saved', (await call('PUT', '/api/billing/details', { user: billOwner, body: { legalName: 'Bill Co LLP', country: 'India', state: 'Karnataka', taxId: '29AAACB1234C1Z5' } })).status === 200);

  // admin tools: admin panel accounts are AdminUser, with their own sessions
  const AdminUser = r('models/AdminUser');
  const { signAdminToken } = r('utils/adminSession');
  const mkAdmin = (name, extra = {}) => AdminUser.create({ name, email: `${name}@admin.e2e.test`, passwordHash: 'a-long-test-password', status: 'active', sessionToken: `${name}-s`, twoFactor: { enabled: true }, ...extra });
  const adminOne = await mkAdmin('adminone');
  const adminToken = signAdminToken(adminOne);
  // `call(..., { user: superadmin })` signs a customer token; admin calls pass the admin token instead
  const superadmin = { _adminToken: adminToken };
  const adminCall = (method, url, opts = {}) => call(method, url, { ...opts, user: undefined, token: adminToken });
  check('customer token cannot open the admin API', [401, 403].includes((await call('GET', '/api/admin/stats', { user: billOwner })).status));
  check('admin token cannot open the customer API', (await call('GET', '/api/auth/me', { token: adminToken })).status === 401);
  const no2fa = await mkAdmin('notwofactor', { twoFactor: { enabled: false } });
  const no2faStats = await call('GET', '/api/admin/stats', { token: signAdminToken(no2fa) });
  check('admin without 2FA is sent to set it up', no2faStats.status === 403 && no2faStats.data?.code === 'TWO_FACTOR_SETUP_REQUIRED', String(no2faStats.status));
  check('admin without 2FA can still reach their account', (await call('GET', '/api/admin-auth/2fa', { token: signAdminToken(no2fa) })).status === 200);
  const invite = await adminCall('POST', '/api/admin/admins', { body: { name: 'New Admin', email: 'newadmin@admin.e2e.test' } });
  check('admins can invite another admin', invite.status === 201 && invite.data?.admin?.status === 'invited' && sentMail.some((m) => m.startsWith('sendAdminInviteEmail')));
  check('an admin cannot remove themselves', (await adminCall('DELETE', `/api/admin/admins/${adminOne._id}`)).status === 400);
  await adminCall('PATCH', `/api/admin/admins/${no2fa._id}`, { body: { status: 'disabled' } });
  check('a disabled admin is signed out', (await call('GET', '/api/admin-auth/me', { token: signAdminToken(no2fa) })).status === 401);
  const loginAsInvited = await call('POST', '/api/admin-auth/login', { body: { email: 'newadmin@admin.e2e.test', password: 'anything-at-all' } });
  check('an invited admin cannot sign in before setting a password', loginAsInvited.status === 401, String(loginAsInvited.status) + ' ' + JSON.stringify(loginAsInvited.data));
  const setPlan = await call('PATCH', `/api/admin/organizations/${billOrg._id}/plan`, { user: superadmin, body: { plan: 'enterprise' } });
  check('admin can set enterprise plan', setPlan.status === 200 && (await Organization.findById(billOrg._id)).plan === 'enterprise', String(setPlan.status));
  await call('PATCH', `/api/admin/organizations/${billOrg._id}/plan`, { user: superadmin, body: { plan: 'starter' } });
  await call('PATCH', `/api/admin/organizations/${billOrg._id}/limits`, { user: superadmin, body: { maxProjects: 77, hasVersionHistory: true } });
  const planView = await call('GET', '/api/billing/plan', { user: billOwner });
  check('per-org limit overrides apply', planView.data?.limits?.maxProjects === 77 && planView.data?.limits?.hasVersionHistory === true, JSON.stringify(planView.data?.limits));
  check('non-admin cannot use admin tools', [401, 403].includes((await call('PATCH', `/api/admin/organizations/${billOrg._id}/plan`, { user: billOwner, body: { plan: 'pro' } })).status));
  await call('PATCH', `/api/admin/organizations/${billOrg._id}/plan`, { user: superadmin, body: { plan: 'trial' } });
  const trialBefore = new Date((await Organization.findById(billOrg._id)).trialEndsAt);
  await call('POST', `/api/admin/organizations/${billOrg._id}/extend-trial`, { user: superadmin, body: { days: 10 } });
  const trialAfter = new Date((await Organization.findById(billOrg._id)).trialEndsAt);
  check('admin can extend a trial', Math.round((trialAfter - trialBefore) / 864e5) === 10);

  // INR price
  const { getPlansWithOverrides } = r('config/plans');
  check('Razorpay INR price derived from USD by default', (await getPlansWithOverrides()).starter.priceInr === 12 * 84);

  // --- Phase 2D: plan limits everywhere
  const limOwner = await mkUser('limowner', 'owner');
  const limMember = await mkUser('limmember', 'member');
  const limGuest = await mkUser('limguest', 'guest');
  const limOrg = await Organization.create({ name: 'Lim Co', slug: 'lim-co-e2e', owner: limOwner._id, plan: 'trial', trialEndsAt: new Date(Date.now() + 9e8),
    limitOverrides: { maxMembers: 2, maxGuests: 1, maxStorageMB: 1 } });
  for (const u of [limOwner, limMember, limGuest]) { u.organization = limOrg._id; await u.save({ validateBeforeSave: false }); }
  const limProject = await Project.create({ name: 'LP', projectType: 'website', websiteUrl: 'https://example.com', owner: limOwner._id, organization: limOrg._id, members: [limOwner._id, limMember._id, limGuest._id] });
  // owner + member = 2 seats → full (the owner counts, as on the billing page)
  check('member limit counts the owner', (await call('POST', `/api/projects/${limProject._id}/members`, { user: limOwner, body: { email: 'new1@e2e.test', role: 'member' } })).status === 403);
  await Organization.updateOne({ _id: limOrg._id }, { $set: { 'limitOverrides.maxMembers': 3 } });
  check('invite within the limit succeeds', (await call('POST', `/api/projects/${limProject._id}/members`, { user: limOwner, body: { email: 'new1@e2e.test', role: 'member' } })).status === 201);
  check('pending invitations count toward the limit', (await call('POST', `/api/projects/${limProject._id}/members`, { user: limOwner, body: { email: 'new2@e2e.test', role: 'member' } })).status === 403);
  check('promoting a guest to member needs a free seat', (await call('PATCH', `/api/projects/${limProject._id}/members/${limGuest._id}/role`, { user: limOwner, body: { role: 'member' } })).status === 403);
  // the org is full now (3 of 3): people who already hold a seat can still be added to more projects
  const limProject2 = await Project.create({ name: 'LP2', projectType: 'website', websiteUrl: 'https://example.com', owner: limOwner._id, organization: limOrg._id, members: [limOwner._id] });
  check('an existing member is added to another project at the seat limit', (await call('POST', `/api/projects/${limProject2._id}/members`, { user: limOwner, body: { email: 'limmember@e2e.test', role: 'member' } })).status === 200);
  check('a pending invitee is invited to another project without a second seat', (await call('POST', `/api/projects/${limProject2._id}/members`, { user: limOwner, body: { email: 'new1@e2e.test', role: 'member' } })).status === 201
    && (await r('middleware/orgLimits').countSeats(limOrg._id, 'member')) === 3);
  check('a new person is still refused at the seat limit', (await call('POST', `/api/projects/${limProject2._id}/members`, { user: limOwner, body: { email: 'new3@e2e.test', role: 'member' } })).status === 403);
  await Invitation.deleteMany({ project: limProject2._id });
  await Project.deleteOne({ _id: limProject2._id });

  // storage quota (1 MB): oversized upload rejected and its file removed, small one counted
  const fsMod = require('fs'); const pathMod = require('path');
  const uploadsDir = pathMod.join(r('utils/fileStorage').LOCAL_DIR, 'documents');
  const filesBefore = new Set(fsMod.readdirSync(uploadsDir));
  const uploadDoc = async (bytes) => {
    const fd = new FormData();
    fd.append('name', `Doc ${bytes}`); fd.append('projectType', 'document');
    fd.append('documents', new Blob([Buffer.alloc(bytes, 1)], { type: 'image/png' }), 'shot.png');
    const r2 = await fetch(`${base}/api/projects`, { method: 'POST', headers: { Authorization: `Bearer ${tok(limOwner)}` }, body: fd });
    return r2.status;
  };
  const big = await uploadDoc(1.5 * 1024 * 1024);
  await new Promise((res) => setTimeout(res, 200));
  const leftover = fsMod.readdirSync(uploadsDir).filter((f) => !filesBefore.has(f));
  check('upload over the storage quota is rejected and removed', big === 403 && leftover.length === 0, `${big}, leftover ${leftover.length}`);

  // refused uploads never stay on disk or count against the quota (guests and members)
  {
    const lkOwner = await mkUser('leakowner', 'owner');
    const lkOrg = await Organization.create({ name: 'Leak Co', slug: 'leak-co-e2e', owner: lkOwner._id, plan: 'trial', trialEndsAt: new Date(Date.now() + 9e8) });
    lkOwner.organization = lkOrg._id; await lkOwner.save({ validateBeforeSave: false });
    const lkProj = await Project.create({ name: 'Leak site', projectType: 'website', websiteUrl: 'https://example.com', owner: lkOwner._id, organization: lkOrg._id, members: [lkOwner._id],
      shareSettings: { enabled: true, token: 'sharetokenLeak0001', allowComments: false } });
    const lkPin = await Pin.create({ project: lkProj._id, pageUrl: 'https://example.com/', xPercent: 1, yPercent: 1, pinNumber: 1, createdBy: lkOwner._id });
    const docsBefore = new Set(fsMod.readdirSync(uploadsDir));
    const ATT = 4096;
    const post = async (url, fields, auth) => {
      const fd = new FormData();
      Object.entries(fields).forEach(([k, v]) => fd.append(k, v));
      fd.append('attachments', new Blob([Buffer.alloc(ATT, 1)], { type: 'image/png' }), 'a.png');
      return (await fetch(`${base}${url}`, { method: 'POST', headers: auth ? { Authorization: `Bearer ${tok(auth)}` } : {}, body: fd })).status;
    };
    const guest = { guestName: 'Client', guestEmail: 'client@e2e.test', body: 'Looks good' };
    const gUrl = (pinId) => `/api/guest/sharetokenLeak0001/pins/${pinId}/comments`;
    const refused = [await post(gUrl(lkPin._id), guest)]; // comments turned off
    await Project.updateOne({ _id: lkProj._id }, { $set: { 'shareSettings.allowComments': true } });
    refused.push(await post(gUrl(lkPin._id), { ...guest, body: '' }));
    refused.push(await post(gUrl('not-a-pin'), guest));
    refused.push(await post(gUrl(String(PA._id)), guest));
    refused.push(await post(`/api/pins/${lkPin._id}/comments`, { body: '' }, lkOwner));
    await new Promise((res) => setTimeout(res, 300));
    const lkLeft = fsMod.readdirSync(uploadsDir).filter((f) => !docsBefore.has(f));
    const lkUsed = (await Organization.findById(lkOrg._id)).storageUsedBytes || 0;
    check('refused uploads are deleted and never count against storage', refused.join(',') === '403,400,404,404,400' && lkLeft.length === 0 && lkUsed === 0,
      `${refused.join(',')} left=${lkLeft.length} used=${lkUsed}`);
    const ok = await post(gUrl(lkPin._id), guest);
    check('an accepted guest attachment is counted once', ok === 201 && (await Organization.findById(lkOrg._id)).storageUsedBytes === ATT,
      `${ok} used=${(await Organization.findById(lkOrg._id)).storageUsedBytes}`);
    const gComments = await call('GET', `/api/guest/sharetokenLeak0001/pins/${lkPin._id}/comments`);
    const gPins = await call('GET', '/api/guest/sharetokenLeak0001/pins');
    check('guests never see other reviewers\' email addresses', gComments.status === 200 && gComments.data.comments.length > 0
      && !JSON.stringify(gComments.data).includes('client@e2e.test') && !JSON.stringify(gPins.data).includes('client@e2e.test')
      && gComments.data.comments.some((c) => c.authorGuest?.name === 'Client'));
    // review links stop working when the organization moves to the free plan
    const linkBefore = (await call('GET', '/api/guest/sharetokenLeak0001')).status;
    await Organization.updateOne({ _id: lkOrg._id }, { $set: { plan: 'free' } });
    r('utils/sharing').clearSharePlanCache();
    const linkOnFree = await call('GET', '/api/guest/sharetokenLeak0001');
    check('review links stop working on the free plan', linkBefore === 200 && linkOnFree.status === 403
      && !(await r('utils/sharing').isProjectShared(await Project.findById(lkProj._id))), `${linkBefore}/${linkOnFree.status}`);
    await Organization.updateOne({ _id: lkOrg._id }, { $set: { plan: 'trial' } });
    r('utils/sharing').clearSharePlanCache();
    await r('utils/cascade').deleteProjectCascade(await Project.findById(lkProj._id)); // removes the test file

    // PDF documents get their real page count
    const pdfBuf = await new Promise((resolve) => {
      const PDFDocument = require('pdfkit'); const doc = new PDFDocument(); const chunks = [];
      doc.on('data', (c) => chunks.push(c)); doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.text('one'); doc.addPage().text('two'); doc.addPage().text('three'); doc.end();
    });
    const pfd = new FormData();
    pfd.append('name', 'Three pages'); pfd.append('projectType', 'document');
    pfd.append('documents', new Blob([pdfBuf], { type: 'application/pdf' }), 'three.pdf');
    const pdfRes = await fetch(`${base}/api/projects`, { method: 'POST', headers: { Authorization: `Bearer ${tok(lkOwner)}` }, body: pfd });
    const pdfProject = (await pdfRes.json().catch(() => ({}))).project;
    check('a PDF document gets its real page count', pdfRes.status === 201 && pdfProject?.documents?.[0]?.pageCount === 3, `${pdfRes.status} pages=${pdfProject?.documents?.[0]?.pageCount}`);
    if (pdfProject?._id) await r('utils/cascade').deleteProjectCascade(await Project.findById(pdfProject._id));
  }
  const small = await uploadDoc(100 * 1024);
  const usedAfter = (await Organization.findById(limOrg._id)).storageUsedBytes;
  check('upload within quota succeeds and is counted', small === 201 && usedAfter === 100 * 1024, `${small}, used ${usedAfter}`);
  const createdDoc = await Project.findOne({ organization: limOrg._id, projectType: 'document' });
  if (createdDoc) for (const d of createdDoc.documents) fsMod.unlink(pathMod.join(__dirname, '..', d.path), () => {});

  // share links are a paid-plan feature; guests can't write to a locked org
  limOrg.plan = 'free'; await limOrg.save();
  check('free plan cannot create share links', (await call('POST', `/api/projects/${limProject._id}/share`, { user: limOwner, body: {} })).status === 403);
  limProject.shareSettings = { enabled: true, token: 'sharetokenLim', allowComments: true }; await limProject.save();
  // a locked org is an expired trial here (a free-plan org's links stop working; checked elsewhere)
  await Organization.updateOne({ _id: limOrg._id }, { $set: { plan: 'trial', isLocked: true, lockedReason: 'Trial expired' } });
  r('utils/sharing').clearSharePlanCache();
  const lockedGuest = await call('POST', '/api/guest/sharetokenLim/pins', { body: { guestName: 'G', guestEmail: 'g@x.io', pageUrl: 'https://example.com/', xPercent: 1, yPercent: 1 } });
  check('guests cannot write to a locked org', lockedGuest.status === 403, String(lockedGuest.status));
  check('guests can still view a locked org review', (await call('GET', '/api/guest/sharetokenLim/pins')).status === 200);
  await Organization.updateOne({ _id: limOrg._id }, { $set: { plan: 'free' } }); // back to free for the checks below

  {
    // user text in chat messages is plain text: no channel pings, no disguised links
    const httpMod = require('http'); const got = [];
    const capture = httpMod.createServer((q, s2) => { let b = ''; q.on('data', (c) => { b += c; }); q.on('end', () => { got.push(JSON.parse(b)); s2.end('ok'); }); }).listen(0);
    const hook = `http://127.0.0.1:${capture.address().port}/hook`;
    const evil = { action: 'comment.created', projectId: String(PA._id), pinId: 'p1', pinNumber: 3, projectName: 'Site <!here>',
      actorName: '<!channel> <https://evil.example|Kommently login> [Log in](https://evil.example) @everyone',
      comment: '<p>see <https://evil.example|here> and [this](https://evil.example)</p>', context: { browser: '<!channel>', os: 'x' } };
    await r('utils/slackNotifier').sendSlackNotification(hook, evil);
    await r('utils/discordNotifier').sendDiscordNotification(hook, evil);
    await r('utils/teamsNotifier').sendTeamsNotification(hook, evil);
    capture.close();
    const [slack, discord, teams] = got.map((g) => JSON.stringify(g));
    check('Slack messages carry user text without pings or disguised links', !!slack && !slack.includes('<!channel>') && !slack.includes('<!here>') && !slack.includes('<https://evil.example|'), slack?.slice(0, 160));
    check('Discord and Teams messages carry user text without links or mentions', !!discord && !!teams
      && !/\[Log in\]\(https/.test(discord) && !/\[this\]\(https/.test(discord) && got[1].allowed_mentions?.parse?.length === 0
      && !/\[Log in\]\(https/.test(teams) && !/@everyone/.test(discord.replace(/@\\u200b|@​/g, '')));
  }

  // integrations stop after a downgrade
  const http = require('http'); let hooks = 0;
  const hookSrv = http.createServer((q, s2) => { hooks++; s2.end('ok'); }).listen(0);
  const Integration = r('models/Integration');
  await Integration.create({ organization: limOrg._id, type: 'slack', enabled: true, config: { webhookUrl: `http://127.0.0.1:${hookSrv.address().port}/hook` }, createdBy: limOwner._id });
  const { notifyIntegrations } = r('utils/notifier');
  await notifyIntegrations(limProject._id, limOrg._id, { action: 'pin.created', projectName: 'LP', pinNumber: 1, actorName: 'X', link: 'http://x' });
  check('integrations do not fire on a plan without them', hooks === 0);
  await Organization.updateOne({ _id: limOrg._id }, { $set: { plan: 'pro', isLocked: false } });
  await notifyIntegrations(limProject._id, limOrg._id, { action: 'pin.created', projectName: 'LP', pinNumber: 1, actorName: 'X', link: 'http://x' });
  check('integrations fire on a plan with them', hooks === 1, `hooks=${hooks}`);
  hookSrv.close();

  // --- Phase 2E: deletion cascades, export, workspace deletion, unsubscribe, retention
  const Version = r('models/Version'); const Activity = r('models/Activity'); const Notification = r('models/Notification');
  const gdOwner = await mkUser('gdowner', 'owner');
  const gdOrg = await Organization.create({ name: 'GD Co', slug: 'gd-co-e2e', owner: gdOwner._id, plan: 'trial', trialEndsAt: new Date(Date.now() + 9e8), storageUsedBytes: 5000 });
  gdOwner.organization = gdOrg._id; await gdOwner.save({ validateBeforeSave: false });
  const gdProject = await Project.create({ name: 'GDP', projectType: 'website', websiteUrl: 'https://example.com', owner: gdOwner._id, organization: gdOrg._id, members: [gdOwner._id],
    shareSettings: { enabled: true, token: 'gd-share-secret', allowComments: true } });
  const attName = `e2e-${Date.now()}.txt`;
  const attPath = pathMod.join(r('utils/fileStorage').LOCAL_DIR, 'documents', attName);
  fsMod.writeFileSync(attPath, 'x'.repeat(5000));
  const gdPin = await Pin.create({ project: gdProject._id, pageUrl: 'https://example.com/', xPercent: 1, yPercent: 1, pinNumber: 1, createdBy: gdOwner._id });
  await Comment.create({ pin: gdPin._id, author: gdOwner._id, body: 'hi', attachments: [{ filename: attName, path: `uploads/documents/${attName}`, size: 5000 }] });
  await Version.create({ project: gdProject._id, name: 'v1', versionNumber: 1, createdBy: gdOwner._id }).catch(() => {});
  await Activity.create({ project: gdProject._id, organization: gdOrg._id, user: gdOwner._id, action: 'pin.created' }).catch(() => {});

  const exp = await call('GET', '/api/auth/organization/export', { user: gdOwner });
  check('workspace export includes projects, pins and comments', exp.status === 200 && exp.data.projects.length === 1 && exp.data.pins.length === 1 && exp.data.comments.length === 1);
  check('workspace export omits share credentials', !JSON.stringify(exp.data).includes('gd-share-secret'));

  const gdDel = await call('DELETE', `/api/projects/${gdProject._id}`, { user: gdOwner });
  check('project delete succeeds', gdDel.status === 200, gdDel.status + ' ' + JSON.stringify(gdDel.data));
  await new Promise((res) => setTimeout(res, 200));
  check('project delete removes pins, comments, versions and activity',
    !(await Pin.exists({ project: gdProject._id })) && !(await Comment.exists({ pin: gdPin._id })) && !(await Version.exists({ project: gdProject._id })) && !(await Activity.exists({ project: gdProject._id })));
  check('project delete removes uploaded files', !fsMod.existsSync(attPath));
  check('project delete releases storage quota', (await Organization.findById(gdOrg._id)).storageUsedBytes === 0);

  check('only the owner can schedule or cancel organization deletion',
    (await call('POST', '/api/auth/organization/delete', { user: adminA, headers: { 'X-Forwarded-For': '10.66.0.2' }, body: { password: 'x'.repeat(60), confirmName: adminA.email } })).status === 403
      && (await call('POST', '/api/auth/organization/cancel-deletion', { user: adminA, headers: { 'X-Forwarded-For': '10.66.0.3' } })).status === 403
      && !(await Organization.findById(orgA._id)).deletionScheduledAt);
  // A wrong password is a 400, never a 401 (the apps sign out on any 401)
  check('workspace deletion needs the password', (await call('POST', '/api/auth/organization/delete', { user: gdOwner, body: { password: 'wrong', confirmName: 'GD Co' } })).status === 400);
  check('a wrong password on email change is a 400, not a sign-out', (await call('PATCH', '/api/auth/profile', { user: gdOwner, headers: { 'X-Forwarded-For': '10.66.0.5' }, body: { email: 'gd-new@e2e.test', currentPassword: 'wrong' } })).data?.code === 'PASSWORD_REQUIRED');
  check('a wrong password on email change answers 400', (await call('PATCH', '/api/auth/profile', { user: gdOwner, headers: { 'X-Forwarded-For': '10.66.0.6' }, body: { email: 'gd-new@e2e.test', currentPassword: 'wrong' } })).status === 400);
  const delReq = await call('POST', '/api/auth/organization/delete', { user: gdOwner, body: { password: 'x'.repeat(60), confirmName: 'GD Co' } });
  const scheduled = await Organization.findById(gdOrg._id);
  check('workspace deletion is scheduled and locks the workspace', delReq.status === 200 && !!scheduled.deletionScheduledAt && scheduled.isLocked, String(delReq.status));
  await call('POST', '/api/auth/organization/cancel-deletion', { user: gdOwner });
  const cancelled = await Organization.findById(gdOrg._id);
  check('cancelling deletion unlocks the workspace', !cancelled.deletionScheduledAt && !cancelled.isLocked);
  await call('POST', '/api/auth/organization/delete', { user: gdOwner, body: { password: 'x'.repeat(60), confirmName: 'GD Co' } });
  await Invoice.create({ organization: gdOrg._id, plan: 'pro', amount: 2900, currency: 'USD', status: 'paid', provider: 'paypal' });
  await Organization.updateOne({ _id: gdOrg._id }, { $set: { deletionScheduledAt: new Date(Date.now() - 1000) } });
  await runBilling();
  check('workspace and its users are purged after the grace period', !(await Organization.exists({ _id: gdOrg._id })) && !(await User.exists({ _id: gdOwner._id })));
  check('invoices are kept after workspace deletion', !!(await Invoice.exists({ organization: gdOrg._id })));

  // unsubscribe
  const { unsubscribeUrl } = r('utils/unsubscribe');
  const unsubPath = new URL(unsubscribeUrl('memberA@e2e.test')).pathname + new URL(unsubscribeUrl('memberA@e2e.test')).search;
  const unsubGet = await fetch(base + unsubPath);
  check('unsubscribe link shows a confirmation page without changing anything', unsubGet.status === 200 && (await User.findById(memberA._id)).emailNotificationsEnabled !== false);
  const unsubPost = await fetch(base + unsubPath, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'List-Unsubscribe=One-Click' });
  check('one-click unsubscribe turns notification emails off', unsubPost.status === 200 && (await User.findById(memberA._id)).emailNotificationsEnabled === false);
  check('forged unsubscribe token rejected', (await fetch(`${base}/api/email/unsubscribe?token=bogus`, { method: 'POST' })).status === 400);

  // retention
  const oldNote = await Notification.create({ recipient: ownerA._id, project: PA._id, type: 'comment', message: 'old', createdAt: new Date(Date.now() - 200 * 864e5) }).catch((e) => ({ err: e.message }));
  await runBilling();
  check('notifications older than 180 days are purged', !oldNote._id || !(await Notification.exists({ _id: oldNote._id })), oldNote.err || '');

  // --- Phase 2F: remaining security items
  const cookieOnly = await fetch(`${base}/api/auth/profile`, { method: 'PATCH', headers: { Cookie: `markup_token=${tok(memberA)}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Hacked' }) });
  const cookieRead = await fetch(`${base}/api/auth/me`, { headers: { Cookie: `markup_token=${tok(memberA)}` } });
  check('a session cookie alone is not accepted by the API', cookieOnly.status === 403 && cookieRead.status === 401, `${cookieOnly.status}/${cookieRead.status}`);
  {
    // Reviewed sites run on the API origin (proxy): no session cookie may exist there
    const ck = await mkUser('cookiecheck', 'member', { organization: orgA._id });
    const login = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.66.0.4' }, body: JSON.stringify({ email: ck.email, password: 'x'.repeat(60) }) });
    const setCookies = (login.headers.getSetCookie?.() || []).join('\n');
    check('sign-in sets no session or CSRF cookie on the API host', login.status === 200
      && !/markup_token=[^;\s]/.test(setCookies) && !/markup_csrf=[^;\s]/.test(setCookies), setCookies.slice(0, 120));
    const target = encodeURIComponent('https://example.org/');
    const sessionJwt = tok(memberA);
    const otherProxy = r('utils/proxyToken').signProxyToken(ownerA, PB._id);
    check('the proxy refuses session tokens and cookies, and proxy tokens of other projects',
      (await call('GET', `/api/proxy?url=${target}&projectId=${PA._id}`, { headers: { Cookie: `markup_token=${sessionJwt}` } })).status === 401
        && (await call('GET', `/api/proxy?url=${target}&projectId=${PA._id}&token=${sessionJwt}`)).status === 401
        && (await call('GET', `/api/proxy?url=${target}&projectId=${PA._id}&token=${otherProxy}`)).status === 401);
    const ownProxy = r('utils/proxyToken').signProxyToken(ownerA, PA._id);
    check('the proxy never serves a service worker script',
      (await call('GET', `/api/proxy?url=${encodeURIComponent('https://example.org/sw.js')}&projectId=${PA._id}&token=${ownProxy}`, { headers: { 'Service-Worker': 'script' } })).status === 403);
    const loginJson = await login.json().catch(() => ({}));
    const sessionTok = loginJson.token;
    const ckFresh = await User.findById(ck._id);
    const ckProxy = r('utils/proxyToken').signProxyToken(ckFresh, PA._id);
    const out = await call('POST', '/api/auth/logout', { token: sessionTok });
    check('signing out ends the session on the server (session and proxy tokens stop working)', out.status === 200
      && (await call('GET', '/api/auth/me', { token: sessionTok })).status === 401
      && (await call('GET', `/api/proxy?url=${target}&projectId=${PA._id}&token=${ckProxy}`)).status === 401, `${out.status}`);
    await User.deleteOne({ _id: ck._id });
  }
  {
    // the email code allows 5 guesses even when they arrive in parallel
    const EV = r('models/EmailVerification');
    await EV.create({ email: 'otp-race@e2e.test', otpHash: EV.hashOtp('123456'), expiresAt: new Date(Date.now() + 6e5) });
    const guesses = await Promise.all(Array.from({ length: 10 }, (_, i) =>
      call('POST', '/api/auth/verify-otp', { headers: { 'X-Forwarded-For': `10.67.0.${i + 1}` }, body: { email: 'otp-race@e2e.test', otp: String(100000 + i) } })));
    const wrong = guesses.filter((g) => g.status === 400).length;
    const afterRace = await call('POST', '/api/auth/verify-otp', { headers: { 'X-Forwarded-For': '10.67.0.50' }, body: { email: 'otp-race@e2e.test', otp: '123456' } });
    check('parallel code guesses cannot exceed 5 attempts', wrong === 5 && (await EV.findOne({ email: 'otp-race@e2e.test' })).attempts === 5 && afterRace.status === 429,
      `wrong=${wrong} after=${afterRace.status}`);
    await EV.create({ email: 'otp-ok@e2e.test', otpHash: EV.hashOtp('654321'), expiresAt: new Date(Date.now() + 6e5) });
    const okRes = await call('POST', '/api/auth/verify-otp', { headers: { 'X-Forwarded-For': '10.67.0.51' }, body: { email: 'otp-ok@e2e.test', otp: '654321' } });
    check('a correct email code still verifies', okRes.status === 200 && okRes.data?.verified === true && !!(await EV.findOne({ email: 'otp-ok@e2e.test' })).verifiedAt);
    await EV.deleteMany({ email: { $in: ['otp-race@e2e.test', 'otp-ok@e2e.test'] } });

    // Onboarding creates the organization in the signup request itself
    await EV.create({ email: 'neworg@e2e.test', otpHash: EV.hashOtp('111111'), expiresAt: new Date(Date.now() + 6e5), verifiedAt: new Date() });
    const newOrgRes = await call('POST', '/api/auth/signup', { headers: { 'X-Forwarded-For': '10.67.0.60' }, body: { name: 'New Org', email: 'neworg@e2e.test', password: 'Str0ng!Passw0rd', acceptTerms: true, orgName: '  Fresh Co  ' } });
    const newOrgUser = await User.findOne({ email: 'neworg@e2e.test' });
    const newOrg = newOrgUser?.organization && await Organization.findById(newOrgUser.organization);
    check('signup with an organization name creates the organization in the same request',
      newOrgRes.status === 201 && newOrgRes.data?.isNewOrg === true && newOrgUser?.role === 'owner' && newOrg?.name === 'Fresh Co' && String(newOrg.owner) === String(newOrgUser._id),
      `${newOrgRes.status} ${newOrgUser?.role} ${newOrg?.name}`);
    const WorkspaceModel = r('models/Workspace');
    const { ensureDefaultWorkspace } = r('utils/workspaces');
    const firstWs = await ensureDefaultWorkspace(newOrg._id);
    check('the first workspace has the name typed at sign-up', firstWs?.isDefault === true && firstWs.name === 'Fresh Co', firstWs?.name);
    // Older first workspaces called "General": renamed once, only where it is the only one
    const { nameDefaultWorkspaces } = r('utils/nameDefaultWorkspaces');
    const migrations = require('mongoose').connection.collection('migrations');
    await migrations.deleteOne({ _id: 'name-default-workspaces' });
    await WorkspaceModel.updateOne({ _id: firstWs._id }, { $set: { name: 'General' } });
    const twoOrg = await Organization.create({ name: 'Two Spaces', owner: newOrgUser._id, plan: 'trial' });
    await WorkspaceModel.create([{ organization: twoOrg._id, name: 'General', isDefault: true }, { organization: twoOrg._id, name: 'Client Y' }]);
    await nameDefaultWorkspaces();
    const wsName = async (q) => (await WorkspaceModel.findOne(q).lean())?.name;
    const afterFirst = await wsName({ _id: firstWs._id });
    const keptGeneral = await wsName({ organization: twoOrg._id, isDefault: true });
    await WorkspaceModel.updateOne({ _id: firstWs._id }, { $set: { name: 'General' } });
    await nameDefaultWorkspaces();
    check('old "General" workspaces get the organization name once, only when it is the only one',
      afterFirst === 'Fresh Co' && keptGeneral === 'General' && (await wsName({ _id: firstWs._id })) === 'General', `${afterFirst} ${keptGeneral}`);
    await WorkspaceModel.deleteMany({ organization: twoOrg._id });
    await Organization.deleteOne({ _id: twoOrg._id });
    const dupRes = await call('POST', '/api/auth/validate-email', { headers: { 'X-Forwarded-For': '10.67.0.61' }, body: { email: 'neworg@e2e.test' } });
    check('a registered email is told to log in instead', dupRes.status === 400 && /Log in instead/.test(dupRes.data?.message || ''), dupRes.data?.message);

    // An account left without an organization gets one when it signs in
    const stuck = await User.create({ name: 'Stuck', email: 'stuck@e2e.test', passwordHash: 'Str0ng!Passw0rd', role: 'member', sessionToken: 'stuck-s' });
    const stuckLogin = await call('POST', '/api/auth/login', { headers: { 'X-Forwarded-For': '10.67.0.62' }, body: { email: 'stuck@e2e.test', password: 'Str0ng!Passw0rd' } });
    const stuckAfter = await User.findById(stuck._id);
    const stuckOrg = stuckAfter?.organization && await Organization.findById(stuckAfter.organization);
    check('signing in to an account without an organization creates its organization',
      stuckLogin.status === 200 && stuckAfter?.role === 'owner' && String(stuckOrg?.owner) === String(stuck._id) && !!stuckLogin.data?.user,
      `${stuckLogin.status} ${stuckAfter?.role} ${stuckOrg?.name}`);
    await EV.deleteMany({ email: 'neworg@e2e.test' });
    await Organization.deleteMany({ _id: { $in: [newOrg?._id, stuckOrg?._id].filter(Boolean) } });
    await User.deleteMany({ _id: { $in: [newOrgUser?._id, stuck._id].filter(Boolean) } });
  }
  check('Bearer-authenticated profile change still works', (await call('PATCH', '/api/auth/profile', { user: memberA, body: { name: 'Member A' } })).status === 200);
  const resetStatuses = [];
  for (let i = 0; i < 4; i++) resetStatuses.push((await call('POST', '/api/auth/forgot-password', { body: { email: 'victim@e2e.test' } })).status);
  check('password reset emails are limited per address', resetStatuses[3] === 429 && resetStatuses[0] !== 429, resetStatuses.join(','));
  const noTerms = await call('POST', '/api/auth/signup', { headers: { 'X-Forwarded-For': '10.67.0.61' }, body: { name: 'No Terms', email: 'noterms@e2e.test', password: 'Str0ng!Passw0rd' } });
  check('sign up needs the consent checkbox, which is stored', noTerms.status === 400 && /agree/.test(noTerms.data?.message || '') && !!(await User.findOne({ email: 'newclient@e2e.test' }))?.termsAcceptedAt, `${noTerms.status}`);
  const shortPw = await call('POST', '/api/auth/signup', { body: { name: 'S', email: 'short@e2e.test', password: '1234567' } });
  check('passwords shorter than 8 characters are rejected', shortPw.status === 400 && /8/.test(shortPw.data?.message || ''), shortPw.data?.message);

  const IntegrationModel = r('models/Integration');
  const jira = await IntegrationModel.create({ organization: billOrg._id, type: 'jira', enabled: true, createdBy: billOwner._id,
    config: { domain: 'acme.atlassian.net', email: 'j@acme.io', apiToken: 'supersecrettoken1234', projectKey: 'ACM' } });
  const listInt = await call('GET', '/api/integrations', { user: billOwner });
  const shown = listInt.data?.integrations?.find((i) => i._id === String(jira._id));
  check('Jira API token is masked in responses', shown && shown.config.apiToken === '••••1234' && !JSON.stringify(listInt.data).includes('supersecrettoken'), shown?.config?.apiToken);
  await call('PATCH', `/api/integrations/${jira._id}`, { user: billOwner, body: { config: { ...shown.config } } });
  check('saving the form with the masked token keeps the real token', r('utils/integrationSecrets').revealSecret((await IntegrationModel.findById(jira._id)).config.apiToken) === 'supersecrettoken1234');

  // --- trial reminders + expiry lock (emails captured, not sent)
  const trialMail = () => sentMail.filter((m) => m.startsWith('sendTrial'));
  const mkTrial = async (name, days) => {
    const u = await User.create({ name, email: `${name}@e2e.test`, passwordHash: 'x'.repeat(60), role: 'owner' });
    const o = await Organization.create({ name, slug: `${name}-e2e`, owner: u._id, plan: 'trial', trialEndsAt: new Date(Date.now() + days * 864e5) });
    u.organization = o._id; await u.save({ validateBeforeSave: false });
    return o;
  };
  await mkTrial('TrialSix', 6.5); await mkTrial('TrialGone', -1); await mkTrial('TrialFar', 20);
  await runBilling(); const firstRun = trialMail().length;
  await runBilling();
  check('trial reminder + expiry emails sent once', firstRun === 2 && trialMail().length === 2, trialMail().join(','));
  check('expired trial is locked', (await Organization.findOne({ name: 'TrialGone' })).isLocked === true);
  check('trial far from expiry untouched', !(await Organization.findOne({ name: 'TrialFar' })).trialReminders.day7Sent);

  // --- website contact form
  process.env.SUPPORT_EMAIL = 'support@e2e.test';
  const supportMail = () => sentMail.filter((m) => m.startsWith('sendSupportRequest:'));
  const goodMsg = { name: 'Visitor', email: 'visitor@e2e.test', topic: 'Billing', message: 'Can I pay yearly for the Pro plan?', consent: true };
  const sentOk = await call('POST', '/api/support/contact', { body: goodMsg });
  check('contact form sends the message to the support inbox', sentOk.status === 201 && supportMail().length === 1, `${sentOk.status}`);
  const badMsg = await call('POST', '/api/support/contact', { body: { ...goodMsg, email: 'nope' } });
  const noConsent = await call('POST', '/api/support/contact', { body: { ...goodMsg, consent: false } });
  check('contact form needs consent', noConsent.status === 400 && supportMail().length === 1, `${noConsent.status}`);
  const botMsg = await call('POST', '/api/support/contact', { body: { ...goodMsg, website: 'http://spam' } });
  check('contact form rejects invalid input and silently drops bots', badMsg.status === 400 && botMsg.status === 200 && supportMail().length === 1);

  // --- Phase 1: admin panel sign-in, 2FA, passwords, data and team (regression)
  {
    const totp = r('utils/totp');
    const { migrateLegacyAdmins } = r('utils/migrateAdmins');
    // Each sign-in check gets its own client IP so the per-IP auth limiter
    // doesn't trip on the deliberate failures below
    let ipCounter = 0;
    const authCall = (method, url, { token, body } = {}) => call(method, url, { token, body, headers: { 'X-Forwarded-For': `10.77.0.${++ipCounter % 250}` } });
    const lastMail = (name) => [...sentMailArgs].reverse().find((m) => m.name === name);
    const PW = 'correct-horse-battery';
    const flowAdmin = await AdminUser.create({ name: 'Flow Admin', email: 'flow@admin.e2e.test', passwordHash: PW, status: 'active' });

    // sign-in without 2FA
    check('admin sign-in refuses a wrong password', (await authCall('POST', '/api/admin-auth/login', { body: { email: 'flow@admin.e2e.test', password: 'wrong-password-123' } })).status === 401);
    let res = await authCall('POST', '/api/admin-auth/login', { body: { email: 'FLOW@admin.e2e.test', password: PW } });
    check('admin sign-in works (email case-insensitive) and asks for 2FA setup', res.status === 200 && res.data?.token && res.data?.setupTwoFactor === true, String(res.status));
    let token = res.data?.token;
    check('admin API is closed until 2FA is on', (await authCall('GET', '/api/admin/stats', { token })).data?.code === 'TWO_FACTOR_SETUP_REQUIRED');

    // 2FA setup
    check('2FA setup needs the password', (await authCall('POST', '/api/admin-auth/2fa/setup', { token, body: { password: 'nope-nope-nope' } })).status === 400);
    res = await authCall('POST', '/api/admin-auth/2fa/setup', { token, body: { password: PW } });
    check('2FA setup returns a QR code and key', res.status === 200 && res.data?.qr?.startsWith('data:image/png') && res.data?.otpauthUrl?.startsWith('otpauth://totp/'));
    const secret = String(res.data?.secret || '').replace(/\s/g, '');
    check('2FA enable refuses a wrong code', (await authCall('POST', '/api/admin-auth/2fa/enable', { token, body: { code: '000000' } })).status === 400);
    const enableStep = totp.currentStep();
    res = await authCall('POST', '/api/admin-auth/2fa/enable', { token, body: { code: totp.codeForStep(secret, enableStep) } });
    check('2FA enable gives 10 recovery codes and a new session', res.status === 200 && res.data?.recoveryCodes?.length === 10 && res.data?.token && res.data.token !== token);
    const codes = res.data?.recoveryCodes || [];
    check('turning on 2FA ends the old session', (await authCall('GET', '/api/admin-auth/me', { token })).status === 401);
    token = res.data?.token;
    check('admin API opens once 2FA is on', (await authCall('GET', '/api/admin/stats', { token })).status === 200);
    const stored = await AdminUser.findById(flowAdmin._id).select('+twoFactor.secret +twoFactor.recoveryCodes').lean();
    check('2FA secret is stored encrypted and codes hashed', stored.twoFactor.secret.startsWith('v1.') && !stored.twoFactor.secret.includes(secret) && !stored.twoFactor.recoveryCodes.includes(codes[0]));

    // sign-in with 2FA
    res = await authCall('POST', '/api/admin-auth/login', { body: { email: 'flow@admin.e2e.test', password: PW } });
    check('password alone gives only a challenge', res.data?.twoFactorRequired === true && !res.data?.token && res.data?.challengeToken);
    const challenge = res.data?.challengeToken;
    check('a challenge is not a session', (await authCall('GET', '/api/admin-auth/me', { token: challenge })).status === 401);
    check('wrong code is refused', (await authCall('POST', '/api/admin-auth/login/2fa', { body: { challengeToken: challenge, code: '123456' } })).status === 401);
    check('a used code cannot be replayed', (await authCall('POST', '/api/admin-auth/login/2fa', { body: { challengeToken: challenge, code: totp.codeForStep(secret, enableStep) } })).status === 401);
    res = await authCall('POST', '/api/admin-auth/login/2fa', { body: { challengeToken: challenge, code: codes[0].toLowerCase() } });
    check('a recovery code signs in (any case)', res.status === 200 && res.data?.token);
    token = res.data?.token;
    check('a recovery code works only once', (await authCall('POST', '/api/admin-auth/login/2fa', { body: { challengeToken: challenge, code: codes[0] } })).status === 401);
    check('9 recovery codes left', (await authCall('GET', '/api/admin-auth/2fa', { token })).data?.recoveryCodesLeft === 9);
    check('2FA cannot be turned off while it is required', (await authCall('POST', '/api/admin-auth/2fa/disable', { token, body: { password: PW, code: codes[1] } })).status === 400);
    check('a customer 2FA challenge key cannot finish admin sign-in', (await authCall('POST', '/api/admin-auth/login/2fa', { body: { challengeToken: r('utils/twoFactor').issueChallenge({ _id: flowAdmin._id, passwordHash: 'x' }, 'customer'), code: '123456' } })).status === 401);
    res = await authCall('POST', '/api/admin-auth/2fa/recovery-codes', { token, body: { password: PW, code: codes[1] } });
    check('new recovery codes replace the old ones', res.status === 200 && res.data?.recoveryCodes?.length === 10);
    check('old recovery codes stop working', (await authCall('POST', '/api/admin-auth/2fa/recovery-codes', { token, body: { password: PW, code: codes[2] } })).status === 400);

    // passwords
    check('wrong current password is a 400, not a sign-out', (await authCall('PATCH', '/api/admin-auth/password', { token, body: { currentPassword: 'wrong-wrong-wrong', newPassword: 'another-long-password' } })).status === 400);
    check('admin passwords need 12+ characters', (await authCall('PATCH', '/api/admin-auth/password', { token, body: { currentPassword: PW, newPassword: 'short-pw' } })).status === 400);
    const PW2 = 'a-brand-new-long-password';
    res = await authCall('PATCH', '/api/admin-auth/password', { token, body: { currentPassword: PW, newPassword: PW2 } });
    check('password change keeps this device signed in', res.status === 200 && res.data?.token);
    check('password change ends the previous session', (await authCall('GET', '/api/admin-auth/me', { token })).status === 401);
    token = res.data?.token;
    check('forgot password answers the same for unknown emails', (await authCall('POST', '/api/admin-auth/forgot-password', { body: { email: 'nobody@admin.e2e.test' } })).status === 200);
    await authCall('POST', '/api/admin-auth/forgot-password', { body: { email: 'flow@admin.e2e.test' } });
    const resetMail = lastMail('sendPasswordResetEmail');
    const resetUrl = String(resetMail?.args?.[0] || '');
    check('admin reset link points to the admin app and lasts 30 minutes', resetUrl.includes('/reset-password/') && resetMail?.args?.[1] === '30 minutes', resetUrl.replace(/[a-f0-9]{64}/, '<token>'));
    const resetToken = resetUrl.split('/reset-password/')[1];
    check('reset refuses a short password', (await authCall('POST', `/api/admin-auth/reset-password/${resetToken}`, { body: { password: 'short' } })).status === 400);
    check('reset with the emailed link works', (await authCall('POST', `/api/admin-auth/reset-password/${resetToken}`, { body: { password: 'reset-to-a-long-password' } })).status === 200);
    check('a reset link works only once', (await authCall('POST', `/api/admin-auth/reset-password/${resetToken}`, { body: { password: 'reset-to-a-long-password' } })).status === 400);
    check('reset signs out every session', (await authCall('GET', '/api/admin-auth/me', { token })).status === 401);
    check('2FA stays on after a reset', (await authCall('POST', '/api/admin-auth/login', { body: { email: 'flow@admin.e2e.test', password: 'reset-to-a-long-password' } })).data?.twoFactorRequired === true);

    // invite → set password → sign in
    const inviteRes = await adminCall('POST', '/api/admin/admins', { body: { name: 'Invited Person', email: 'invited@admin.e2e.test' } });
    const inviteUrl = String(lastMail('sendAdminInviteEmail')?.args?.[0]?.setPasswordUrl || '');
    check('invite email carries a set-password link', inviteRes.status === 201 && inviteUrl.includes('/reset-password/') && inviteUrl.endsWith('?invite=1'));
    check('inviting an existing admin email is refused', (await adminCall('POST', '/api/admin/admins', { body: { name: 'Dup', email: 'INVITED@admin.e2e.test' } })).status === 400);
    const inviteToken = inviteUrl.split('/reset-password/')[1].split('?')[0];
    check('invited admin sets a password with the link', (await authCall('POST', `/api/admin-auth/reset-password/${inviteToken}`, { body: { password: 'invited-long-password' } })).data?.invited === true);
    res = await authCall('POST', '/api/admin-auth/login', { body: { email: 'invited@admin.e2e.test', password: 'invited-long-password' } });
    check('invited admin can then sign in and is asked to set up 2FA', res.status === 200 && res.data?.setupTwoFactor === true);
    const invitedId = inviteRes.data?.admin?.id;
    check('resending an invite to someone who set a password is refused', (await adminCall('POST', `/api/admin/admins/${invitedId}/resend`)).status === 400);
    check('an admin cannot reset their own 2FA from the team page', (await adminCall('POST', `/api/admin/admins/${adminOne._id}/reset-2fa`)).status === 400);
    check('an admin cannot disable themselves', (await adminCall('PATCH', `/api/admin/admins/${adminOne._id}`, { body: { status: 'disabled' } })).status === 400);
    check('another admin can be removed', (await adminCall('DELETE', `/api/admin/admins/${invitedId}`)).status === 200);
    const team = await adminCall('GET', '/api/admin/admins');
    check('team list marks you and hides secrets', team.data?.admins?.some((a) => a.isYou) && !JSON.stringify(team.data).includes('passwordHash') && !JSON.stringify(team.data).includes('secret'));

    // logout
    res = await authCall('POST', '/api/admin-auth/login', { body: { email: 'adminone@admin.e2e.test', password: 'a-long-test-password' } });
    check('sign-in with 2FA on returns a challenge for seeded admins too', res.data?.twoFactorRequired === true);
    const logoutAdmin = await AdminUser.create({ name: 'Logout', email: 'logout@admin.e2e.test', passwordHash: PW, status: 'active' });
    const logoutToken = (await authCall('POST', '/api/admin-auth/login', { body: { email: 'logout@admin.e2e.test', password: PW } })).data?.token;
    await authCall('POST', '/api/admin-auth/logout', { token: logoutToken });
    check('logout ends the session on the server', (await authCall('GET', '/api/admin-auth/me', { token: logoutToken })).status === 401);
    await AdminUser.deleteOne({ _id: logoutAdmin._id });

    // legacy superadmins move into AdminUser
    const bcrypt = require('bcryptjs');
    const legacy = await User.collection.insertOne({ name: 'Legacy Admin', email: 'legacy@admin.e2e.test', role: 'superadmin', passwordHash: await bcrypt.hash('legacy-long-password', 4), organization: null, createdAt: new Date() });
    await r('models/Activity').create({ organization: billOrg._id, actor: legacy.insertedId, action: 'org.locked', metadata: { actorRole: 'superadmin' } });
    await migrateLegacyAdmins();
    await migrateLegacyAdmins(); // idempotent
    const moved = await AdminUser.findOne({ email: 'legacy@admin.e2e.test' });
    check('legacy superadmin moved to AdminUser and removed from users', !!moved && moved.status === 'active' && !(await User.exists({ _id: legacy.insertedId })));
    check('legacy admin keeps their password', (await authCall('POST', '/api/admin-auth/login', { body: { email: 'legacy@admin.e2e.test', password: 'legacy-long-password' } })).status === 200);
    check('legacy admin actions point to the new account', !!(await r('models/Activity').exists({ adminActor: moved._id, action: 'org.locked' })));

    // admin data endpoints
    const stats = await adminCall('GET', '/api/admin/stats');
    check('overview returns KPIs, attention lists and recent actions', ['mrr', 'payingOrgs', 'activeTrials', 'activeOrgs7d', 'unpaidInvoices'].every((k) => k in (stats.data?.kpis || {})) && Array.isArray(stats.data?.attention?.trialsEnding) && Array.isArray(stats.data?.recentAdminActions));
    const byOwner = await adminCall('GET', `/api/admin/organizations?search=${encodeURIComponent('billowner@e2e')}`);
    check('organization search matches the owner email', byOwner.data?.organizations?.some((o) => String(o._id) === String(billOrg._id)));
    check('organization search escapes regex characters', (await adminCall('GET', '/api/admin/organizations?search=' + encodeURIComponent('(.*'))).status === 200);
    // Every status filter returns exactly the orgs whose row shows that status
    let filtersMatch = true;
    for (const st of ['trial', 'trial_ending', 'paying', 'free', 'cancelling', 'locked', 'deleting']) {
      const list = await adminCall('GET', `/api/admin/organizations?status=${st}&limit=100`);
      if (!list.data?.organizations?.every((o) => o.status === st)) { filtersMatch = false; console.log('  mismatch for', st, list.data?.organizations?.map((o) => o.status)); }
    }
    check('each status filter matches the status shown on the rows', filtersMatch);
    const evilOrg = await Organization.create({ name: '=HYPERLINK("http://evil")', slug: 'evil-e2e', owner: ownerA._id, plan: 'free' });
    const csv = await fetch(`${base}/api/admin/organizations?format=csv&search=HYPERLINK`, { headers: { Authorization: `Bearer ${adminToken}` } });
    const csvText = await csv.text();
    check('CSV export is a spreadsheet-safe file', csv.headers.get('content-type')?.includes('text/csv') && csvText.startsWith('"Organization"') && csvText.includes(`"'=HYPERLINK`));
    await Organization.deleteOne({ _id: evilOrg._id });
    const tabOrg = await Organization.create({ name: '\t=HYPERLINK("http://evil2")', slug: 'evil2-e2e', owner: ownerA._id, plan: 'free' });
    const csvTab = await (await fetch(`${base}/api/admin/organizations?format=csv&search=evil2`, { headers: { Authorization: `Bearer ${adminToken}` } })).text();
    // (the org name is trimmed on save; the export must still start the cell with a quote)
    check('CSV export also defuses formulas behind a tab', /"'\s*=HYPERLINK\(""http:\/\/evil2/.test(csvTab) && !/(^|,)"\s*=HYPERLINK/m.test(csvTab), csvTab.split('\n')[1]?.slice(0, 60));
    await Organization.deleteOne({ _id: tabOrg._id });
    const detail = await adminCall('GET', `/api/admin/organizations/${orgA._id}`);
    check('organization page returns usage, limits, engagement, workspaces and notes', ['usage', 'limits', 'engagement', 'workspaces', 'notes', 'activity', 'invoices', 'status'].every((k) => k in (detail.data || {})));
    check('unknown organization is a 404', (await adminCall('GET', `/api/admin/organizations/${new mongoose.Types.ObjectId()}`)).status === 404);

    // notes
    check('empty note refused', (await adminCall('POST', `/api/admin/organizations/${orgA._id}/notes`, { body: { body: '   ' } })).status === 400);
    const note = await adminCall('POST', `/api/admin/organizations/${orgA._id}/notes`, { body: { body: 'Agreed a custom deal' } });
    check('admin can add a note', note.status === 201 && note.data?.note?.author?.name === 'adminone');
    const noteId = note.data?.note?._id;
    check('a note cannot be edited through another organization', (await adminCall('PATCH', `/api/admin/organizations/${orgB._id}/notes/${noteId}`, { body: { pinned: true } })).status === 404);
    check('admin can pin a note', (await adminCall('PATCH', `/api/admin/organizations/${orgA._id}/notes/${noteId}`, { body: { pinned: true } })).data?.note?.pinned === true);
    const exportA = await call('GET', '/api/auth/organization/export', { user: ownerA });
    check('customers never see admin notes', exportA.status === 200 && !JSON.stringify(exportA.data).includes('Agreed a custom deal'));
    check('admin can delete a note', (await adminCall('DELETE', `/api/admin/organizations/${orgA._id}/notes/${noteId}`)).status === 200);

    // lock / unlock and the action log
    await adminCall('PATCH', `/api/admin/organizations/${orgB._id}/lock`, { body: { reason: 'Regression test' } });
    const lockedWrite = await call('POST', '/api/projects', { user: ownerB, body: { name: 'blocked', projectType: 'website', websiteUrl: 'https://example.com' } });
    check('a locked organization cannot create projects', lockedWrite.status === 403 && lockedWrite.data?.code === 'ORG_LOCKED', String(lockedWrite.status));
    await adminCall('PATCH', `/api/admin/organizations/${orgB._id}/unlock`);
    check('unlock lifts the lock', (await Organization.findById(orgB._id)).isLocked === false);
    const audit = await adminCall('GET', '/api/admin/audit?limit=50');
    const lockEntry = audit.data?.entries?.find((e) => e.action === 'org.locked' && String(e.organization?._id) === String(orgB._id));
    check('the action log names the admin who acted', lockEntry?.adminActor?.name === 'adminone' && lockEntry?.metadata?.reason === 'Regression test');
    check('the action log includes team changes', audit.data?.entries?.some((e) => e.action === 'admin.invited'));
  }

  // --- Phase 2: support by plan
  {
    process.env.SUPPORT_EMAIL = 'support@e2e.test';
    const SupportTicket = r('models/SupportTicket');
    const Notification = r('models/Notification');
    const lastMail = (name) => [...sentMailArgs].reverse().find((m) => m.name === name);
    const ticketBody = (extra = {}) => ({ subject: 'Pins do not save', category: 'bug', body: 'When I click Post nothing happens on the pricing page.', context: JSON.stringify({ url: 'https://app.test/project/1?token=secret#x', viewport: '1440x900' }), ...extra });

    // a trial organization of its own (earlier tests change Org A's plan)
    const supOwner = await mkUser('supowner', 'owner');
    const supAdmin = await mkUser('supadmin', 'admin');
    const supMember = await mkUser('supmember', 'member');
    const supOrg = await Organization.create({ name: 'Support Co', slug: 'support-co-e2e', owner: supOwner._id, plan: 'trial', trialEndsAt: new Date(Date.now() + 9e8) });
    for (const u of [supOwner, supAdmin, supMember]) { u.organization = supOrg._id; await u.save({ validateBeforeSave: false }); }

    // plan rules
    const freeOwner = await mkUser('freeowner', 'owner');
    const freeOrg = await Organization.create({ name: 'Free Co', slug: 'free-co-e2e', owner: freeOwner._id, plan: 'free', subscription: { status: 'active' } });
    freeOwner.organization = freeOrg._id; await freeOwner.save({ validateBeforeSave: false });
    const freeTry = await call('POST', '/api/support/tickets', { user: freeOwner, body: ticketBody() });
    check('free plan cannot open in-app requests', freeTry.status === 403 && freeTry.data?.code === 'FEATURE_NOT_AVAILABLE', String(freeTry.status));
    const me = await call('GET', '/api/auth/me', { user: freeOwner });
    check('session data tells the app which support the plan has', me.data?.user?.orgSupport?.tickets === false);
    const guestUser = await mkUser('guestsupport', 'guest', { organization: supOrg._id });
    check('guest reviewers cannot open requests', (await call('POST', '/api/support/tickets', { user: guestUser, body: ticketBody() })).status === 403);
    check('a request needs a subject and details', (await call('POST', '/api/support/tickets', { user: supMember, body: ticketBody({ subject: 'x', body: 'short' }) })).status === 400);

    // create (trial = Pro rules: high priority, 24 h)
    const created = await call('POST', '/api/support/tickets', { user: supMember, body: ticketBody() });
    const t = created.data?.ticket;
    check('a trial member can open a request', created.status === 201 && t?.number > 1000 && t?.status === 'open', String(created.status));
    const stored = await SupportTicket.findById(t?._id).lean();
    check('priority and reply target come from the plan', stored?.priority === 'high' && Math.round((stored.dueAt - stored.createdAt) / 36e5) === 24);
    check('page URLs are stored without query strings', stored?.context?.url === 'https://app.test/project/1');
    const teamMail = lastMail('sendSupportTicketToTeam');
    check('the support inbox gets an email with a link to the admin panel', teamMail?.to === 'support@e2e.test' && teamMail?.args?.[0]?.ticketUrl?.includes(`/support/${t?._id}`) && teamMail.args[0].priority === 'high');

    // who can see it
    const created2 = await call('POST', '/api/support/tickets', { user: supAdmin, body: ticketBody({ subject: 'Billing question' }) });
    const memberList = await call('GET', '/api/support/tickets', { user: supMember });
    check('members see only their own requests', memberList.data?.tickets?.length === 1 && String(memberList.data.tickets[0]._id) === String(t?._id));
    const adminList = await call('GET', '/api/support/tickets', { user: supAdmin });
    check('owners and admins see every request of the organization', adminList.data?.tickets?.length === 2);
    check('a member cannot open a colleague\'s request', (await call('GET', `/api/support/tickets/${created2.data?.ticket?._id}`, { user: supMember })).status === 404);
    check('another organization cannot open the request', (await call('GET', `/api/support/tickets/${t?._id}`, { user: ownerB })).status === 404);

    // admin inbox
    const inbox = await adminCall('GET', '/api/admin/support/tickets?view=open');
    check('the admin inbox lists open requests with the organization', inbox.data?.tickets?.some((x) => String(x._id) === String(t?._id) && x.organization?.name === 'Support Co'));
    const stats = await adminCall('GET', '/api/admin/support/stats');
    check('support stats count open and unassigned requests', stats.data?.open >= 2 && stats.data?.unassigned >= 2);
    check('a customer token cannot read the admin inbox', [401, 403].includes((await call('GET', '/api/admin/support/tickets', { user: supOwner })).status));
    const adminView = await adminCall('GET', `/api/admin/support/tickets/${t?._id}`);
    check('the admin view includes the customer context', adminView.status === 200 && 'openPins' in (adminView.data?.customer || {}) && Array.isArray(adminView.data?.admins));

    // internal note, then a reply
    await adminCall('POST', `/api/admin/support/tickets/${t?._id}/messages`, { body: { body: 'Customer is on a slow network, check proxy logs', internal: true } });
    let view = await call('GET', `/api/support/tickets/${t?._id}`, { user: supMember });
    check('internal notes never reach the customer', !JSON.stringify(view.data).includes('slow network'));
    check('an internal note does not count as our first reply', !(await SupportTicket.findById(t?._id).lean()).firstResponseAt);
    const reply = await adminCall('POST', `/api/admin/support/tickets/${t?._id}/messages`, { body: { body: 'Thanks, we fixed it. Can you try again?' } });
    check('a reply waits on the customer and records the first response', reply.data?.ticket?.status === 'waiting_on_customer' && !!reply.data?.ticket?.firstResponseAt);
    const replyMail = lastMail('sendSupportReplyEmail');
    check('the customer gets the reply by email with a link into the app', replyMail?.to === 'supmember@e2e.test' && replyMail?.args?.[0]?.ticketUrl?.includes(`/dashboard?support=${t?._id}`) && replyMail.args[0].resolved === false);
    const notif = await Notification.findOne({ recipient: supMember._id, type: 'support_reply' }).lean();
    check('the customer gets an in-app notification', notif?.metadata?.ticketId === String(t?._id) && notif.project === null);
    view = await call('GET', '/api/support/tickets', { user: supMember });
    check('the reply shows as unread until opened', view.data?.tickets?.[0]?.unread === true);
    view = await call('GET', `/api/support/tickets/${t?._id}`, { user: supMember });
    check('admin names show as "First (Kommently)" to customers', view.data?.ticket?.messages?.some((m) => m.authorType === 'admin' && m.authorName === 'adminone (Kommently)'));
    check('opening it marks the reply read', (await call('GET', '/api/support/tickets', { user: supMember })).data?.tickets?.[0]?.unread === false);
    const custReply = await call('POST', `/api/support/tickets/${t?._id}/messages`, { user: supMember, body: { body: 'Still broken on Safari' } });
    check('a customer reply reopens the request', custReply.status === 201 && custReply.data?.ticket?.status === 'open' && lastMail('sendSupportTicketToTeam')?.args?.[0]?.isReply === true);

    // assign, priority, resolve
    check('requests can only be assigned to active admins', (await adminCall('PATCH', `/api/admin/support/tickets/${t?._id}`, { body: { assignee: String(new mongoose.Types.ObjectId()) } })).status === 400);
    const upd = await adminCall('PATCH', `/api/admin/support/tickets/${t?._id}`, { body: { priority: 'urgent', assignee: String(adminOne._id) } });
    check('admins can change priority and assignee', upd.data?.ticket?.priority === 'urgent' && upd.data?.ticket?.priorityRank === 0 && upd.data?.ticket?.assignee?.name === 'adminone');
    const urgentFirst = await adminCall('GET', '/api/admin/support/tickets?view=open');
    check('urgent requests come first in the inbox', String(urgentFirst.data?.tickets?.[0]?._id) === String(t?._id));
    await adminCall('PATCH', `/api/admin/support/tickets/${t?._id}`, { body: { status: 'resolved' } });
    check('resolving emails the customer once', lastMail('sendSupportReplyEmail')?.args?.[0]?.resolved === true);
    check('resolving is in the action log', !!(await r('models/Activity').exists({ action: 'support.resolved', organization: supOrg._id })));
    check('search finds a request by number', (await adminCall('GET', `/api/admin/support/tickets?view=all&search=%23${t?.number}`)).data?.tickets?.length === 1);

    // overdue + overview
    await SupportTicket.updateOne({ _id: created2.data?.ticket?._id }, { $set: { dueAt: new Date(Date.now() - 3600e3) } });
    const overview = await adminCall('GET', '/api/admin/stats');
    check('the overview shows open and overdue requests', overview.data?.kpis?.openTickets >= 1 && overview.data?.kpis?.overdueTickets >= 1 && overview.data?.attention?.overdueTickets?.length >= 1);
    check('the overdue filter lists late first replies', (await adminCall('GET', '/api/admin/support/tickets?overdue=1')).data?.tickets?.some((x) => String(x._id) === String(created2.data?.ticket?._id)));

    // customer closes, export, purge
    check('a customer can mark their request resolved', (await call('POST', `/api/support/tickets/${created2.data?.ticket?._id}/resolve`, { user: supAdmin })).data?.ticket?.status === 'resolved');
    const exp = await call('GET', '/api/auth/organization/export', { user: supOwner });
    check('the data export includes support requests without internal notes', exp.data?.supportRequests?.length === 2 && !JSON.stringify(exp.data).includes('slow network'));

    // launch fixes: reading, closed requests, attachments, deadlines, audit
    const memberTicketId = t?._id;
    await adminCall('POST', `/api/admin/support/tickets/${memberTicketId}/messages`, { body: { body: 'One more thing to check.' } });
    const beforeRead = await SupportTicket.findById(memberTicketId).lean();
    await call('GET', `/api/support/tickets/${memberTicketId}`, { user: supOwner });
    const afterOwnerRead = await SupportTicket.findById(memberTicketId).lean();
    check("an owner opening a member's request leaves it unread for the member", String(afterOwnerRead.customerLastReadAt) === String(beforeRead.customerLastReadAt));
    await call('GET', `/api/support/tickets/${memberTicketId}`, { user: supMember });
    const afterMemberRead = await SupportTicket.findById(memberTicketId).lean();
    check('reading a request marks it read without changing updatedAt', afterMemberRead.customerLastReadAt > beforeRead.customerLastReadAt && String(afterMemberRead.updatedAt) === String(beforeRead.updatedAt));
    await adminCall('PATCH', `/api/admin/support/tickets/${memberTicketId}`, { body: { status: 'closed' } });
    check('a customer cannot turn a closed request back into resolved', (await call('POST', `/api/support/tickets/${memberTicketId}/resolve`, { user: supMember })).status === 400 && (await SupportTicket.findById(memberTicketId).lean()).status === 'closed');
    check('a closed request takes no more customer replies', (await call('POST', `/api/support/tickets/${memberTicketId}/messages`, { user: supMember, body: { body: 'Hello again' } })).status === 400);
    const Activity = r('models/Activity');
    check('status, priority and assignee changes are in the action log', !!(await Activity.exists({ action: 'support.updated', organization: supOrg._id, 'metadata.changes.priority.to': 'urgent' })) && !!(await Activity.exists({ action: 'support.updated', 'metadata.changes.status.to': 'closed' })));
    check('a malformed assignee id is refused, not a server error', (await adminCall('PATCH', `/api/admin/support/tickets/${memberTicketId}`, { body: { assignee: 'not-an-id' } })).status === 400);
    const unanswered = created2.data?.ticket?._id;
    await adminCall('PATCH', `/api/admin/support/tickets/${unanswered}`, { body: { priority: 'urgent' } });
    const reprioritised = await SupportTicket.findById(unanswered).lean();
    check('changing the priority moves the reply deadline', Math.round((reprioritised.dueAt - reprioritised.createdAt) / 36e5) === 8);

    const uploadSupport = async (type, name, bytes = 1024) => {
      const fd = new FormData();
      fd.append('subject', 'With a file'); fd.append('category', 'bug'); fd.append('body', 'Please see the attached file for details.');
      fd.append('attachments', new Blob([Buffer.alloc(bytes, 1)], { type }), name);
      const res2 = await fetch(`${base}/api/support/tickets`, { method: 'POST', headers: { Authorization: `Bearer ${tok(supOwner)}` }, body: fd });
      return res2.status;
    };
    check('support attachments must be images or PDFs', (await uploadSupport('text/plain', 'notes.txt')) === 400);
    check('support attachments are capped at 5 MB', (await uploadSupport('image/png', 'big.png', 5.5 * 1024 * 1024)) === 400);
    check('a screenshot can be attached', (await uploadSupport('image/png', 'shot.png')) === 201);
    for (const tk of await SupportTicket.find({ organization: supOrg._id, subject: 'With a file' }).lean()) {
      for (const m of tk.messages) for (const a of m.attachments || []) require('fs').unlink(require('path').join(r('utils/fileStorage').LOCAL_DIR, 'documents', a.filename), () => {});
    }

    const { getSupportForPlan } = r('config/plans');
    const expiredSupport = getSupportForPlan('trial', new Date(Date.now() - 864e5));
    check('an expired trial keeps in-app requests at Starter level, without chat', expiredSupport.tickets === true && expiredSupport.chat === false && expiredSupport.priority === 'normal' && getSupportForPlan('trial', new Date(Date.now() + 864e5)).priority === 'high');

    // per-organization support overrides (admin panel → Custom limits)
    check('a support override must use a known priority', (await adminCall('PATCH', `/api/admin/organizations/${freeOrg._id}/limits`, { body: { supportPriority: 'asap' } })).status === 400);
    await adminCall('PATCH', `/api/admin/organizations/${freeOrg._id}/limits`, { body: { supportTickets: true, supportPriority: 'urgent', supportReplyHours: 4 } });
    const freeMe = await call('GET', '/api/auth/me', { user: freeOwner });
    check('support overrides reach the app', freeMe.data?.user?.orgSupport?.tickets === true && freeMe.data.user.orgSupport.priority === 'urgent' && freeMe.data.user.orgSupport.chat === false);
    check('the app gets the support address from SUPPORT_EMAIL', freeMe.data?.user?.supportEmail === 'support@e2e.test');
    const freeTicket = await call('POST', '/api/support/tickets', { user: freeOwner, body: ticketBody() });
    const freeStored = await SupportTicket.findById(freeTicket.data?.ticket?._id).lean();
    check('a free organization with in-app support turned on can open a request', freeTicket.status === 201 && freeStored?.priority === 'urgent' && Math.round((freeStored.dueAt - freeStored.createdAt) / 36e5) === 4);
    await new Promise((res) => setTimeout(res, 200));
    const urgentAlert = lastMail('sendAdminAlertEmail');
    check('an urgent request emails the team an alert that opens the admin panel', urgentAlert?.to === 'support@e2e.test' && urgentAlert.args?.[0]?.link === `${process.env.ADMIN_URL || r('config/env').URLS.admin}/support/${freeTicket.data?.ticket?._id}`, JSON.stringify(urgentAlert?.args?.[0]?.link));
    const freeDetail = await adminCall('GET', `/api/admin/organizations/${freeOrg._id}`);
    check('the organization page shows the support it has and its plan\'s', freeDetail.data?.support?.tickets === true && freeDetail.data?.planSupport?.tickets === false && !('supportTickets' in (freeDetail.data?.limits || {})));

    // customer context on the admin request page
    const ctx = await adminCall('GET', `/api/admin/support/tickets/${freeTicket.data?.ticket?._id}`);
    check('the admin request page shows status, revenue and recent activity', ctx.data?.customer?.status === 'free' && ctx.data.customer.mrr === 0 && Array.isArray(ctx.data.customer.recentActivity) && ctx.data.customer.recentActivity.every((a) => a.metadata?.actorRole !== 'superadmin'));
    delete process.env.SUPPORT_EMAIL;
  }

  // --- Launch fixes for Phase 1: logs, action log, migration, admin lists, 2FA races
  {
    const { scrubUrl } = r('utils/logger');
    const scrubbed = ['/api/admin-auth/reset-password/SECRET1', '/api/auth/reset-password/SECRET2', '/api/guest/workspace/SECRET3', '/api/guest/SECRET4/pins', '/api/invitations/SECRET5'].map(scrubUrl);
    check('tokens in URL paths never reach the request log', scrubbed.every((u) => !u.includes('SECRET') && u.includes('[redacted]')), scrubbed.join(' '));

    const Activity = r('models/Activity');
    await adminCall('PATCH', '/api/admin/plans/starter', { body: { popular: false } });
    check('plan changes are in the action log', !!(await Activity.exists({ action: 'plan.updated', 'metadata.planId': 'starter', adminActor: adminOne._id })));
    await adminCall('PATCH', '/api/admin/plans/enterprise/toggle');
    await adminCall('PATCH', '/api/admin/plans/enterprise/toggle');
    check('turning a plan off and on is in the action log', (await Activity.countDocuments({ action: 'plan.toggled', 'metadata.planId': 'enterprise' })) === 2);
    const ps = await adminCall('GET', '/api/admin/payment-settings');
    await adminCall('PATCH', '/api/admin/payment-settings', { body: { allowDowngrades: !!ps.data?.allowDowngrades } });
    check('payment settings changes are in the action log', !!(await Activity.exists({ action: 'payment_settings.updated' })));

    const noteOrg = await Organization.findOne({ slug: 'support-co-e2e' });
    const note = await adminCall('POST', `/api/admin/organizations/${noteOrg._id}/notes`, { body: { body: 'Called them about the renewal.' } });
    await adminCall('DELETE', `/api/admin/organizations/${noteOrg._id}/notes/${note.data?.note?._id}`);
    check('adding and deleting notes is in the action log', !!(await Activity.exists({ action: 'org.note_added', organization: noteOrg._id })) && !!(await Activity.exists({ action: 'org.note_deleted', organization: noteOrg._id })));

    const old = new Date(Date.now() - 400 * 864e5);
    const [oldAdminEntry, oldCustomerEntry] = await Activity.create([
      { organization: noteOrg._id, adminActor: adminOne._id, action: 'org.locked', metadata: { actorRole: 'superadmin' }, createdAt: old },
      { organization: noteOrg._id, action: 'org.name_updated', createdAt: old },
    ]);
    await r('scripts/runBilling').phaseRetention();
    check('retention keeps the admin action log and clears old customer activity', !!(await Activity.exists({ _id: oldAdminEntry._id })) && !(await Activity.exists({ _id: oldCustomerEntry._id })));

    const csvAll = await fetch(`${base}/api/admin/organizations?format=csv`, { headers: { Authorization: `Bearer ${adminToken}` } });
    const csvRows = (await csvAll.text()).trim().split('\n').length - 1;
    check('the CSV export lists every organization', csvRows === await Organization.countDocuments({}), `${csvRows} rows`);
    check('admin sign-in with an unknown email is refused like a wrong password', (await adminCall('POST', '/api/admin-auth/login', { body: { email: 'nobody@admin.e2e.test', password: 'whatever-long-pass' } })).status === 401);
    check('a malformed organization id is not found, not a server error', (await adminCall('GET', '/api/admin/organizations/not-an-id')).status === 404);
    check('a malformed admin id is not found', (await adminCall('POST', '/api/admin/admins/nope/resend')).status === 404);
    check('a malformed orgId filter is refused', (await adminCall('GET', '/api/admin/users?orgId=nope')).status === 400 && (await adminCall('GET', '/api/admin/audit?orgId=nope')).status === 400);

    // trial filter + search, trial-end sort
    const soonOwner = await mkUser('soonowner', 'owner');
    await Organization.create({ name: 'Support Soon', slug: 'support-soon-e2e', owner: soonOwner._id, plan: 'trial', trialEndsAt: new Date(Date.now() + 2 * 864e5) });
    const trialSearch = await adminCall('GET', '/api/admin/organizations?status=trial&search=Support&limit=100');
    const names = (trialSearch.data?.organizations || []).map((o) => o.name);
    check('searching within "Trial" keeps the trial filter', names.includes('Support Co') && !names.includes('Support Soon'), names.join(', '));
    const byTrialEnd = await adminCall('GET', '/api/admin/organizations?sort=trial_end&limit=100');
    const rows = byTrialEnd.data?.organizations || [];
    const firstNull = rows.findIndex((o) => !o.trialEndsAt);
    check('"Trial ends soonest" lists organizations without a trial end last', rows.length > 1 && !!rows[0].trialEndsAt && (firstNull === -1 || rows.slice(firstNull).every((o) => !o.trialEndsAt)) && rows[0].owner?.email !== undefined);
    const expiredOwner = await mkUser('expiredowner', 'owner');
    await Organization.create({ name: 'Expired Trial Co', slug: 'expired-trial-e2e', owner: expiredOwner._id, plan: 'trial', trialEndsAt: new Date(Date.now() - 864e5), isLocked: true, lockedReason: 'Trial expired' });
    const kpis = (await adminCall('GET', '/api/admin/stats')).data?.kpis;
    const runningTrials = await Organization.countDocuments({ plan: 'trial', isLocked: { $ne: true }, deletionScheduledAt: null, $or: [{ trialEndsAt: null }, { trialEndsAt: { $gt: new Date() } }] });
    check('"Active trials" leaves out expired, locked trials', kpis?.activeTrials === runningTrials && runningTrials < await Organization.countDocuments({ plan: 'trial' }));

    // a customer who had been promoted to superadmin keeps their account
    const promoted = await User.collection.insertOne({ name: 'Promoted Owner', email: 'promoted@e2e.test', role: 'superadmin', passwordHash: 'x', createdAt: new Date() });
    const promotedOrg = await Organization.create({ name: 'Promoted Co', slug: 'promoted-co-e2e', owner: promoted.insertedId, plan: 'free' });
    await User.collection.updateOne({ _id: promoted.insertedId }, { $set: { organization: promotedOrg._id } });
    await r('utils/migrateAdmins').migrateLegacyAdmins();
    const kept = await User.findById(promoted.insertedId).lean();
    check('the admin move keeps a promoted customer as the org owner', kept?.role === 'owner' && !!(await AdminUser.exists({ email: 'promoted@e2e.test' })));

    // the same 2FA code or recovery code can't pass twice at once
    const { seal } = r('utils/secretBox');
    const totp = r('utils/totp');
    const { generateRecoveryCodes, useSecondFactor, SECOND_FACTOR_FIELDS } = r('utils/twoFactor');
    const secret = totp.generateSecret();
    const { codes, hashes } = generateRecoveryCodes();
    const raceAdmin = await mkAdmin('raceadmin', { twoFactor: { enabled: true, secret: seal(secret), lastUsedStep: 0, recoveryCodes: hashes } });
    const load = () => AdminUser.findById(raceAdmin._id).select(SECOND_FACTOR_FIELDS);
    const code = totp.codeForStep(secret, totp.currentStep());
    const [a1, a2] = await Promise.all([load(), load()]);
    const totpResults = await Promise.all([useSecondFactor(AdminUser, a1, code), useSecondFactor(AdminUser, a2, code)]);
    check('one authenticator code works for only one of two parallel sign-ins', totpResults.filter(Boolean).length === 1, JSON.stringify(totpResults));
    const [b1, b2] = await Promise.all([load(), load()]);
    const recResults = await Promise.all([useSecondFactor(AdminUser, b1, codes[0]), useSecondFactor(AdminUser, b2, codes[0])]);
    check('one recovery code works for only one of two parallel sign-ins', recResults.filter(Boolean).length === 1 && (await load()).twoFactor.recoveryCodes.length === codes.length - 1, JSON.stringify(recResults));
  }

  // --- Launch fixes: plan prices survive the plan editor and the on/off toggle
  {
    const PlanConfig = r('models/PlanConfig');
    const { clearPlanCache } = r('config/plans');
    const priceOf = async (id) => (await call('GET', '/api/plans')).data?.plans?.[id]?.price;
    await PlanConfig.deleteMany({ planId: { $in: ['starter', 'pro'] } });
    clearPlanCache();
    await adminCall('PATCH', '/api/admin/plans/starter/toggle');
    await adminCall('PATCH', '/api/admin/plans/starter/toggle');
    check('turning a plan off and on keeps its price', (await priceOf('starter')) === 12, String(await priceOf('starter')));
    check('a plan row created by the toggle stores no price', (await PlanConfig.findOne({ planId: 'starter' }).lean())?.price === undefined);
    await PlanConfig.create({ planId: 'pro', price: null });
    clearPlanCache();
    check('a leftover empty price never turns Pro into "Custom"', (await priceOf('pro')) === 29, String(await priceOf('pro')));
    check('Starter and Pro cannot be saved without a price', (await adminCall('PATCH', '/api/admin/plans/starter', { body: { price: '' } })).status === 400);
    check('a negative price is refused', (await adminCall('PATCH', '/api/admin/plans/pro', { body: { price: -5 } })).status === 400);
    check('a negative limit is refused', (await adminCall('PATCH', '/api/admin/plans/starter', { body: { maxProjects: -1 } })).status === 400);
    await adminCall('PATCH', '/api/admin/plans/starter', { body: { maxProjects: '', name: 'Starter' } });
    check('an empty limit keeps the current one', (await call('GET', '/api/plans')).data?.plans?.starter?.limits?.maxProjects === 15);
    const custom = await adminCall('PATCH', '/api/admin/plans/enterprise', { body: { price: null } });
    check('enterprise can still be "Custom"', custom.status === 200 && custom.data?.plans?.enterprise?.price === null);
    // Price label follows the price; INR follows USD unless an admin set it
    await adminCall('PATCH', '/api/admin/plans/starter', { body: { price: 15, priceLabel: '$12' } });
    const st = (await call('GET', '/api/plans')).data?.plans?.starter;
    check('the Starter price label follows its price', st?.priceLabel === '$15', st?.priceLabel);
    check('the INR price follows a USD change unless set by an admin', st?.priceInrCustom === false && st?.priceInr === Math.round(15 * (Number(process.env.RAZORPAY_USD_INR_RATE) || 84)), `${st?.priceInr} custom=${st?.priceInrCustom}`);

    // Impact warning lists the organizations that go over a lower limit
    const impactOwner = await mkUser('impactowner', 'owner');
    const impactOrg = await Organization.create({ name: 'Impact Co', slug: 'impact-co-e2e', owner: impactOwner._id, plan: 'starter', subscription: { status: 'active' } });
    impactOwner.organization = impactOrg._id; await impactOwner.save({ validateBeforeSave: false });
    for (let i = 0; i < 3; i++) await Project.create({ name: `Impact ${i}`, projectType: 'website', websiteUrl: 'https://example.com', owner: impactOwner._id, organization: impactOrg._id });
    const impact = await adminCall('GET', '/api/admin/plans/starter/impact?maxProjects=2');
    check('lowering a limit warns with the organizations it affects', impact.data?.hasImpact === true && impact.data?.details?.some((d) => d.orgName === 'Impact Co' && d.limitKey === 'maxProjects' && d.currentUsage === 3 && d.proposedLimit === 2), JSON.stringify(impact.data?.details));

    // A disabled plan can't be bought; a custom deal must be above 0
    await adminCall('PATCH', '/api/admin/plans/pro/toggle');
    const buyDisabled = await call('POST', '/api/billing/checkout-session', { user: impactOwner, body: { plan: 'pro' } });
    check('a disabled plan cannot be bought', buyDisabled.status === 400 && buyDisabled.data?.code === 'PLAN_DISABLED', `${buyDisabled.status} ${buyDisabled.data?.code}`);
    check('a disabled plan cannot be switched to', (await call('POST', '/api/billing/upgrade', { user: impactOwner, body: { plan: 'pro' } })).data?.code === 'PLAN_DISABLED');
    await adminCall('PATCH', '/api/admin/plans/pro/toggle');
    check('a custom deal of 0 is refused', (await adminCall('PATCH', `/api/admin/organizations/${impactOrg._id}/deal`, { body: { price: 0, currency: 'USD' } })).status === 400);

    // Syncing trials to a new length never shortens a running trial
    const longOwner = await mkUser('longtrialowner', 'owner');
    const longEnd = new Date(Date.now() + 40 * 864e5);
    const longOrg = await Organization.create({ name: 'Long Trial Co', slug: 'long-trial-e2e', owner: longOwner._id, plan: 'trial', trialEndsAt: longEnd });
    await adminCall('PATCH', '/api/admin/trial-settings', { body: { defaultDays: 14, syncActiveTrials: true } });
    check('syncing trials never shortens a running trial', String((await Organization.findById(longOrg._id).lean()).trialEndsAt) === String(longEnd));
    // Trial length: 30 days by default (what the website promises); an old
    // automatic 14 nobody chose becomes 30, an admin's own choice is kept
    const PaymentSettings = r('models/PaymentSettings');
    await PaymentSettings.updateOne({ key: 'default' }, { $set: { 'trial.defaultDays': 14, 'trial.updatedBy': null } });
    check('an automatic 14-day trial setting becomes 30', (await PaymentSettings.getSingleton()).trial.defaultDays === 30);
    await PaymentSettings.updateOne({ key: 'default' }, { $set: { 'trial.defaultDays': 14, 'trial.updatedBy': adminOne._id } });
    check('a trial length an admin chose is kept', (await PaymentSettings.getSingleton()).trial.defaultDays === 14);
    await PaymentSettings.updateOne({ key: 'default' }, { $set: { 'trial.defaultDays': 30, 'trial.updatedBy': null } });
    r('config/plans').clearTrialCache?.();
    check('new signups get a 30-day trial', (await call('GET', '/api/plans')).data?.trialDays === 30);
    const concurrent = await Promise.all([PaymentSettings.getSingleton(), PaymentSettings.getSingleton(), PaymentSettings.getSingleton()]);
    check('payment settings are created once even when asked for at the same time', concurrent.every(Boolean) && (await PaymentSettings.countDocuments({ key: 'default' })) === 1);

    await PlanConfig.deleteMany({ planId: { $in: ['starter', 'pro', 'enterprise'] } });
    clearPlanCache();
  }

  // --- Feedback deadlines over the real API (client approvals were removed)
  {
    const revOwner = await mkUser('revowner', 'owner');
    const revMember = await mkUser('revmember', 'member');
    const revOrg = await Organization.create({ name: 'Review Co', slug: 'review-co-e2e', owner: revOwner._id, plan: 'trial', trialEndsAt: new Date(Date.now() + 9e8) });
    for (const u of [revOwner, revMember]) { u.organization = revOrg._id; await u.save({ validateBeforeSave: false }); }
    const revProject = await Project.create({ name: 'Review site', projectType: 'website', websiteUrl: 'https://example.com', owner: revOwner._id, organization: revOrg._id, members: [revOwner._id, revMember._id], shareSettings: { enabled: true, token: 'sharetokenReview', allowComments: true } });
    const revPin = await Pin.create({ project: revProject._id, pageUrl: 'https://example.com/', xPercent: 1, yPercent: 1, pinNumber: 1, createdBy: revMember._id });

    // The approval endpoints are gone
    check('the guest decision endpoint no longer exists', (await call('POST', '/api/guest/sharetokenReview/decision', { body: { decision: 'approved', name: 'Grace' } })).status === 404);
    check('the member decision endpoint no longer exists', (await call('POST', `/api/projects/${revProject._id}/decision`, { user: revOwner, body: { decision: 'approved' } })).status === 404);
    check('the approvals history endpoint no longer exists', (await call('GET', `/api/projects/${revProject._id}/approvals`, { user: revOwner })).status === 404);
    const guestView = (await call('GET', '/api/guest/sharetokenReview')).data?.project?.review || {};
    check('the review page gets no approval settings', guestView.approvalsEnabled === undefined && guestView.requireAllResolved === undefined, JSON.stringify(guestView));

    // Deadline passed: comment-level members are refused, managers can still reply
    const setDeadline = await call('PATCH', `/api/projects/${revProject._id}/review`, { user: revOwner, body: { deadlineAt: new Date(Date.now() - 60e3).toISOString() } });
    check('a manager can set a feedback deadline', setDeadline.status === 200 && !!setDeadline.data?.review?.deadlineAt, setDeadline.status);
    const memberReply = await call('POST', `/api/pins/${revPin._id}/comments`, { user: revMember, body: { body: '<p>One more thing</p>' } });
    check('after the deadline a comment-level member is refused', memberReply.status === 423 && memberReply.data?.code === 'FEEDBACK_CLOSED', memberReply.status);
    const managerReply = await call('POST', `/api/pins/${revPin._id}/comments`, { user: revOwner, body: { body: '<p>Thanks, on it</p>' } });
    check('after the deadline a manager can still reply', managerReply.status === 201, `${managerReply.status} ${managerReply.data?.code || ''}`);
    const memberPin = await call('POST', `/api/projects/${revProject._id}/pins`, { user: revMember, body: { pageUrl: 'https://example.com/', xPercent: 9, yPercent: 9 } });
    const managerPin = await call('POST', `/api/projects/${revProject._id}/pins`, { user: revOwner, body: { pageUrl: 'https://example.com/', xPercent: 8, yPercent: 8 } });
    check('after the deadline pins follow the same rule (members refused, managers allowed)', memberPin.status === 423 && managerPin.status === 201, `${memberPin.status}/${managerPin.status}`);

    // Deadlines are a paid feature (hasDeadlines)
    await Organization.updateOne({ _id: revOrg._id }, { $set: { plan: 'free' } });
    const onFree = await call('PATCH', `/api/projects/${revProject._id}/review`, { user: revOwner, body: { deadlineAt: null } });
    check('on a plan without deadlines the deadline cannot be changed', onFree.status === 403 && onFree.data?.code === 'FEATURE_NOT_AVAILABLE', onFree.status);
  }

  // --- Launch fixes: customer health counts only invoices that are really overdue
  {
    const { computeHealthForOrg } = r('utils/customerHealth');
    const hOwner = await mkUser('healthowner', 'owner');
    const hOrg = await Organization.create({ name: 'Health Co', slug: 'health-co-e2e', owner: hOwner._id, plan: 'starter', subscription: { status: 'active' } });
    hOwner.organization = hOrg._id; await hOwner.save({ validateBeforeSave: false });
    const reasonsOf = async () => (await computeHealthForOrg(hOrg._id))?.reasons || (await Organization.findById(hOrg._id).lean()).health?.reasons || [];
    const renewal = await Invoice.create({ organization: hOrg._id, plan: 'starter', amount: 1200, currency: 'USD', status: 'pending', provider: 'paypal', billingMonth: '2099-01', dueAt: new Date(Date.now() + 9 * 864e5) });
    check('a renewal invoice that is not due yet is not "overdue"', !(await reasonsOf()).some((x) => /overdue/i.test(x)), (await reasonsOf()).join('; '));
    await Invoice.updateOne({ _id: renewal._id }, { $set: { dueAt: new Date(Date.now() - 864e5) } });
    check('a pending invoice past its due date is "overdue"', (await reasonsOf()).some((x) => /overdue/i.test(x)));
  }

  // --- Launch fixes: support-agent limits, admin roles, overdue alert once
  {
    const agent = await mkAdmin('agentsam', { role: 'support' });
    const agentCall = (method, url, opts = {}) => call(method, url, { ...opts, user: undefined, token: signAdminToken(agent) });
    const tOwner = await mkUser('agenttrialowner', 'owner');
    const tOrg = await Organization.create({ name: 'Agent Trial Co', slug: 'agent-trial-e2e', owner: tOwner._id, plan: 'trial', trialEndsAt: new Date(Date.now() + 3 * 864e5), trialDays: 14 });
    const fOrg = await Organization.create({ name: 'Agent Free Co', slug: 'agent-free-e2e', owner: tOwner._id, plan: 'free' });
    const ext1 = await agentCall('POST', `/api/admin/organizations/${tOrg._id}/extend-trial`, { body: { days: 7 } });
    check('a support agent can extend a running trial a little', ext1.status === 200 && ext1.data?.organization?.trialDays === 21, `${ext1.status} ${ext1.data?.organization?.trialDays}`);
    const ext2 = await agentCall('POST', `/api/admin/organizations/${tOrg._id}/extend-trial`, { body: { days: 14 } });
    check('support agents cannot add more than 14 days to one trial', ext2.status === 403, ext2.status);
    check('a support agent cannot turn a free organization into a trial', (await agentCall('POST', `/api/admin/organizations/${fOrg._id}/extend-trial`, { body: { days: 7 } })).status === 403);
    const raceOrg = await Organization.create({ name: 'Agent Race Co', slug: 'agent-race-e2e', owner: tOwner._id, plan: 'trial', trialEndsAt: new Date(Date.now() + 3 * 864e5), trialDays: 14 });
    const race = await Promise.all([1, 2, 3].map(() => agentCall('POST', `/api/admin/organizations/${raceOrg._id}/extend-trial`, { body: { days: 7 } })));
    check('parallel agent extensions cannot pass the 14-day cap', race.filter((x) => x.status === 200).length === 2 && (await Organization.findById(raceOrg._id)).trialSupportExtensionDays === 14,
      race.map((x) => x.status).join(','));
    const expiredOrg = await Organization.create({ name: 'Agent Expired Co', slug: 'agent-expired-e2e', owner: tOwner._id, plan: 'trial', trialEndsAt: new Date(Date.now() - 864e5), trialDays: 14 });
    check('a support agent cannot extend an expired trial', (await agentCall('POST', `/api/admin/organizations/${expiredOrg._id}/extend-trial`, { body: { days: 3 } })).status === 403);
    const notes = r('models/AdminNote');
    const otherNote = await notes.create({ organization: tOrg._id, author: (await mkAdmin('noteauthor', { role: 'superadmin' }))._id, body: 'Keep' });
    check('a support agent cannot delete another admin\'s note', (await agentCall('DELETE', `/api/admin/organizations/${tOrg._id}/notes/${otherNote._id}`)).status === 403 && !!(await notes.findById(otherNote._id)));
    const delOrg = await Organization.create({ name: 'Leaving Co', slug: 'leaving-e2e', owner: tOwner._id, plan: 'free', isLocked: true, lockedReason: 'Deletion scheduled', deletionScheduledAt: new Date(Date.now() + 5 * 864e5) });
    const unlockScheduled = await call('PATCH', `/api/admin/organizations/${delOrg._id}/unlock`, { token: adminToken });
    check('an organization scheduled for deletion is not unlocked by an admin', unlockScheduled.status === 409 && (await Organization.findById(delOrg._id)).isLocked === true, String(unlockScheduled.status));
    const logged = await r('models/Activity').findOne({ action: 'org.trial_extended', organization: tOrg._id }).lean();
    check('the action log records the admin role that acted', logged?.metadata?.adminRole === 'support' && logged?.metadata?.actorRole === 'superadmin');
    check('a support agent cannot change admin roles', (await agentCall('PATCH', `/api/admin/admins/${agent._id}/role`, { body: { role: 'superadmin' } })).status === 403);
    const toSuper = await adminCall('PATCH', `/api/admin/admins/${agent._id}/role`, { body: { role: 'superadmin' } });
    check('a superadmin can change an admin role', toSuper.status === 200 && toSuper.data?.admin?.role === 'superadmin');
    check('an admin cannot change their own role', (await adminCall('PATCH', `/api/admin/admins/${adminOne._id}/role`, { body: { role: 'support' } })).status === 400);

    // Overdue first reply: alerted once, not every day
    const SupportTicket = r('models/SupportTicket');
    process.env.ADMIN_ALERTS_EMAIL = 'alerts@e2e.test';
    await SupportTicket.create({ number: 99001, organization: tOrg._id, requester: tOwner._id, subject: 'Late one', category: 'bug', status: 'open', priority: 'normal', dueAt: new Date(Date.now() - 3600e3), messages: [{ authorType: 'customer', author: tOwner._id, authorName: 'X', body: 'Hello there team' }] });
    const before = sentMailArgs.filter((m) => m.name === 'sendAdminAlertEmail' && m.args?.[0]?.event === 'ticket.overdue').length;
    await r('scripts/runBilling').runBilling();
    await r('scripts/runBilling').runBilling();
    await new Promise((res) => setTimeout(res, 300));
    const after = sentMailArgs.filter((m) => m.name === 'sendAdminAlertEmail' && m.args?.[0]?.event === 'ticket.overdue').length;
    check('an overdue request alerts the team once, not on every daily run', after - before === 1, `${after - before}`);
    delete process.env.ADMIN_ALERTS_EMAIL;
  }

  // --- Launch fixes: pin assignment (Phase 8, already live)
  {
    const Notification = r('models/Notification');
    const aOwner = await mkUser('assignowner', 'owner');
    const aMember = await mkUser('assignmember', 'member');
    const aOther = await mkUser('assignother', 'member');
    const aGuest = await mkUser('assignguest', 'guest');
    const aOrg = await Organization.create({ name: 'Assign Co', slug: 'assign-co-e2e', owner: aOwner._id, plan: 'trial', trialEndsAt: new Date(Date.now() + 9e8) });
    for (const u of [aOwner, aMember, aOther, aGuest]) { u.organization = aOrg._id; await u.save({ validateBeforeSave: false }); }
    const aProject = await Project.create({ name: 'Assign site', projectType: 'website', websiteUrl: 'https://example.com', owner: aOwner._id, organization: aOrg._id, members: [aOwner._id, aMember._id, aOther._id] });
    const secret = await Project.create({ name: 'Secret site', projectType: 'website', websiteUrl: 'https://example.com', owner: aOwner._id, organization: aOrg._id, members: [aOwner._id] });
    const aPin = await Pin.create({ project: aProject._id, pageUrl: 'https://example.com/', xPercent: 1, yPercent: 1, pinNumber: 1, createdBy: aOwner._id });
    const assign = await call('PATCH', `/api/projects/${aProject._id}/pins/${aPin._id}`, { user: aOwner, body: { assignee: String(aMember._id) } });
    await new Promise((res) => setTimeout(res, 300));
    const assignedNotes = await Notification.find({ type: 'pin_assigned', pin: aPin._id }).lean();
    check('"assigned to you" goes only to the assignee', assign.status === 200 && assignedNotes.length === 1 && String(assignedNotes[0].recipient) === String(aMember._id), assignedNotes.map((n) => String(n.recipient)).join(','));
    check('a pin cannot be assigned to someone without access to the project', (await call('PATCH', `/api/projects/${aProject._id}/pins/${aPin._id}`, { user: aOwner, body: { assignee: String(aGuest._id) } })).status === 400);
    check('a malformed assignee is refused, not a server error', (await call('PATCH', `/api/projects/${aProject._id}/pins/${aPin._id}`, { user: aOwner, body: { assignee: 'nope' } })).status === 400);
    check('an invalid due date is refused', (await call('PATCH', `/api/projects/${aProject._id}/pins/${aPin._id}`, { user: aOwner, body: { dueAt: 'tomorrow-ish' } })).status === 400);
    const secretPin = await Pin.create({ project: secret._id, pageUrl: 'https://example.com/', xPercent: 1, yPercent: 1, pinNumber: 1, createdBy: aOwner._id, assignee: aMember._id });
    const tasks = await call('GET', '/api/my-tasks', { user: aMember });
    check('My tasks lists only projects the person can open', tasks.status === 200 && !JSON.stringify(tasks.data).includes(String(secretPin._id)) && JSON.stringify(tasks.data).includes(String(aPin._id)), tasks.status);
  }

  // --- Launch fixes: 24 h feedback deadline reminders
  {
    const EmailOptOut = r('models/EmailOptOut');
    const dOwner = await mkUser('deadlineowner', 'owner');
    const dOrg = await Organization.create({ name: 'Deadline Co', slug: 'deadline-co-e2e', owner: dOwner._id, plan: 'trial', trialEndsAt: new Date(Date.now() + 9e8) });
    dOwner.organization = dOrg._id; await dOwner.save({ validateBeforeSave: false });
    const dProject = await Project.create({ name: 'Deadline site', projectType: 'website', websiteUrl: 'https://example.com', owner: dOwner._id, organization: dOrg._id, members: [dOwner._id], review: { deadlineAt: new Date(Date.now() + 12 * 3600e3) }, shareSettings: { enabled: true, token: 'sharetokenDeadline', allowComments: true } });
    const dPin = await Pin.create({ project: dProject._id, pageUrl: 'https://example.com/', xPercent: 1, yPercent: 1, pinNumber: 1, createdBy: null, createdByGuest: { name: 'Gina', email: 'gina@client.test' } });
    await Comment.create({ pin: dPin._id, body: '<p>hi</p>', authorGuest: { name: 'Otto', email: 'otto@client.test' } });
    await EmailOptOut.create({ email: 'otto@client.test' });
    const countReminders = () => sentMailArgs.filter((m) => m.name === 'sendDeadlineReminderEmail' && m.args?.[0]?.projectName === 'Deadline site');
    await r('scripts/runBilling').phaseDeadlineReminders();
    const first = countReminders();
    check('a deadline within 24 h reminds the members and guest reviewers', first.some((m) => m.to === 'deadlineowner@e2e.test') && first.some((m) => m.to === 'gina@client.test' && m.args[0].forGuest === true), first.map((m) => m.to).join(','));
    check('guests who unsubscribed get no reminder', !first.some((m) => m.to === 'otto@client.test'));
    await r('scripts/runBilling').phaseDeadlineReminders();
    check('the reminder is sent once per deadline', countReminders().length === first.length, `${countReminders().length} vs ${first.length}`);
    await Project.updateOne({ _id: dProject._id }, { $set: { 'review.deadlineAt': new Date(Date.now() + 20 * 3600e3) } });
    await r('scripts/runBilling').phaseDeadlineReminders();
    check('a new deadline gets its own reminder', countReminders().length === first.length * 2, `${countReminders().length}`);
    // Unsubscribing as a guest is remembered
    const tok = r('utils/unsubscribe').signUnsubscribeToken('newguest@client.test');
    if (tok) {
      await fetch(`${base}/api/email/unsubscribe?token=${encodeURIComponent(tok)}`, { method: 'POST' });
      check('a guest who unsubscribes is remembered', !!(await EmailOptOut.exists({ email: 'newguest@client.test' })));
    }
    // An approved project (status set by hand) goes back in review on new feedback
    await Project.updateOne({ _id: dProject._id }, { $set: { projectStatus: 'approved', 'review.deadlineAt': null } });
    const ga = (await call('GET', '/api/guest/sharetokenDeadline')).data?.guestAccessToken;
    await call('POST', '/api/guest/sharetokenDeadline/pins', { headers: ga ? { 'X-Guest-Access': ga } : {}, body: { guestName: 'Gina', guestEmail: 'gina@client.test', pageUrl: 'https://example.com/', xPercent: 3, yPercent: 3 } });
    check('new feedback on an approved project puts it back in review', (await Project.findById(dProject._id).lean()).projectStatus === 'in_review');
  }

  // --- Launch fixes: site notice, error-spike alert, workspace review page, person analytics
  {
    check('a site notice link must be a web address or an app path', (await adminCall('PATCH', '/api/admin/site-notice', { body: { link: 'javascript:alert(1)' } })).status === 400);
    check('a site notice needs valid dates', (await adminCall('PATCH', '/api/admin/site-notice', { body: { startsAt: 'soon' } })).status === 400);
    const saved = await adminCall('PATCH', '/api/admin/site-notice', { body: { enabled: true, message: 'Maintenance on Sunday', level: 'warning', link: '/settings', linkText: 'Details', startsAt: null, expiresAt: new Date(Date.now() + 3600e3).toISOString() } });
    const pub = await call('GET', '/api/site-notice');
    check('an active site notice is shown to everyone', saved.status === 200 && pub.data?.notice?.message === 'Maintenance on Sunday' && pub.data.notice.level === 'warning' && pub.data.notice.link === '/settings');
    await adminCall('PATCH', '/api/admin/site-notice', { body: { enabled: false } });
    check('a turned-off site notice disappears', (await call('GET', '/api/site-notice')).data?.notice === null);
    check('support agents cannot change the site notice', (await call('PATCH', '/api/admin/site-notice', { token: signAdminToken(await mkAdmin('noticeagent', { role: 'support' })), body: { enabled: true, message: 'x' } })).status === 403);

    const { recordServerError, resetErrorSpike } = r('utils/errorSpike');
    process.env.ADMIN_ALERTS_EMAIL = 'alerts@e2e.test';
    process.env.ERROR_ALERT_THRESHOLD = '5';
    resetErrorSpike();
    const spikes = () => sentMailArgs.filter((m) => m.name === 'sendAdminAlertEmail' && m.args?.[0]?.event === 'server.errors').length;
    const spikeBefore = spikes();
    for (let i = 0; i < 12; i++) recordServerError({ method: 'GET', originalUrl: '/api/projects?x=1' }, 500);
    await new Promise((res) => setTimeout(res, 200));
    check('a burst of server errors alerts the team once', spikes() - spikeBefore === 1, String(spikes() - spikeBefore));
    delete process.env.ERROR_ALERT_THRESHOLD;
    delete process.env.ADMIN_ALERTS_EMAIL;
    resetErrorSpike();

    // Workspace review page lists the workspace's projects
    const Workspace = r('models/Workspace');
    const wOwner = await mkUser('wsdecisionowner', 'owner');
    const wOrg = await Organization.create({ name: 'WS Decision Co', slug: 'ws-decision-e2e', owner: wOwner._id, plan: 'trial', trialEndsAt: new Date(Date.now() + 9e8) });
    wOwner.organization = wOrg._id; await wOwner.save({ validateBeforeSave: false });
    const ws = await Workspace.create({ name: 'Client A', organization: wOrg._id });
    await Project.create({ name: 'Client A site', projectType: 'website', websiteUrl: 'https://example.com', owner: wOwner._id, organization: wOrg._id, members: [wOwner._id], workspace: ws._id });

    const person = await adminCall('GET', `/api/admin/users/${wOwner._id}`);
    check('the admin person page includes product analytics (or why not)', person.status === 200 && person.data?.posthog && typeof person.data.posthog.available === 'boolean');
  }

  // --- 24 Nov 2026 audit fixes
  {
    const bcrypt = require('bcryptjs');
    const fOwner = await mkUser('fixowner', 'owner');
    const fMember = await mkUser('fixmember', 'member');
    const fGuest = await mkUser('fixguest', 'guest');
    const fOrg = await Organization.create({ name: 'Fix Co', slug: 'fix-co-e2e', owner: fOwner._id, plan: 'trial', trialEndsAt: new Date(Date.now() + 9e8) });
    for (const u of [fOwner, fMember, fGuest]) { u.organization = fOrg._id; await u.save({ validateBeforeSave: false }); }
    const fp = await Project.create({
      name: 'Fix', projectType: 'website', websiteUrl: 'https://example.com', owner: fOwner._id, organization: fOrg._id,
      members: [fOwner._id, fMember._id, fGuest._id], memberAccess: [{ user: fMember._id, level: 'view' }],
      shareSettings: { enabled: true, token: 'fix-share-token-secret', passwordHash: await bcrypt.hash('pw', 4), password: 'legacy-plain', allowComments: true },
    });

    // S-06: share-link secrets only for people who manage the project
    const leaks = (p) => !!(p?.shareSettings?.token || p?.shareSettings?.passwordHash || p?.shareSettings?.password);
    const listed = async (u) => (await call('GET', '/api/projects', { user: u })).data?.projects?.find((p) => String(p._id) === String(fp._id));
    const [lm, lg, lo] = [await listed(fMember), await listed(fGuest), await listed(fOwner)];
    check('project list: view-level members and org guests get no share token, password or hash',
      !!lm && !!lg && !leaks(lm) && !leaks(lg) && lm.shareSettings?.hasPassword === true, JSON.stringify(lm?.shareSettings));
    check('project list: managers get the link token, never the password or its hash',
      lo?.shareSettings?.token === 'fix-share-token-secret' && !lo.shareSettings.passwordHash && !lo.shareSettings.password, JSON.stringify(lo?.shareSettings));
    const one = (await call('GET', `/api/projects/${fp._id}`, { user: fMember })).data?.project;
    check('project detail: no share token or password for non-managers', !!one && !leaks(one), JSON.stringify(one?.shareSettings));

    // S-07: billing reads are for owners and admins
    const billingCodes = [];
    for (const u of [fMember, fGuest]) {
      for (const url of ['/api/billing/invoices', '/api/billing/details', '/api/billing/plan']) billingCodes.push((await call('GET', url, { user: u })).status);
    }
    check('members and org guests cannot read invoices, billing details or the subscription', billingCodes.every((c) => c === 403), billingCodes.join(','));
    check('the owner can still read invoices', (await call('GET', '/api/billing/invoices', { user: fOwner })).status === 200);
    await Organization.updateOne({ _id: fOrg._id }, { $set: { subscription: { status: 'active', provider: 'paypal', paypalSubscriptionId: 'SUB-SECRET' } } });
    let meIp = 0;
    const meOf = async (u) => (await call('GET', '/api/auth/me', { user: u, headers: { 'X-Forwarded-For': `10.88.0.${++meIp}` } })).data?.user || {};
    const [meMember, meGuest, meOwner] = [await meOf(fMember), await meOf(fGuest), await meOf(fOwner)];
    check('members and org guests get no subscription or invoice details from /auth/me; the owner does',
      meMember.orgSubscription == null && meMember.orgPendingInvoice == null && meGuest.orgSubscription == null && meGuest.orgPendingInvoice == null
        && meOwner.orgSubscription?.paypalSubscriptionId === 'SUB-SECRET' && !!meMember.orgPlan, JSON.stringify(meMember.orgSubscription));
    await Organization.updateOne({ _id: fOrg._id }, { $unset: { subscription: 1 } });

    // Q-1: malformed ids are client errors; unknown API routes answer JSON
    const badIds = [(await call('GET', '/api/projects/not-an-id', { user: fOwner })).status, (await call('GET', '/api/pins/not-an-id/comments', { user: fOwner })).status];
    check('malformed ids answer 400/404, never 500', badIds.every((c) => c === 400 || c === 404), badIds.join(','));
    const nf = await call('GET', '/api/no-such-route', { user: fOwner });
    check('unknown API routes answer 404 in JSON', nf.status === 404 && nf.data?.message === 'Not found');

    // BUG-07: pins posted at the same moment get distinct numbers
    const concurrent = await Promise.all([1, 2, 3, 4].map((n) => call('POST', `/api/projects/${fp._id}/pins`, { user: fOwner, body: { pageUrl: 'https://example.com/', xPercent: n, yPercent: n } })));
    const nums = concurrent.map((x) => x.data?.pin?.pinNumber);
    check('concurrent pins all save, with distinct numbers', concurrent.every((x) => x.status === 201) && new Set(nums).size === 4, `${concurrent.map((x) => x.status)} ${nums}`);

    // RT-1/RT-2: real-time payloads and rooms (a stand-in io records what the controllers do)
    const { emitPin } = r('utils/realtime');
    const sent = [];
    const ops = [];
    const fakeIo = {
      to: (room) => ({ emit: (ev, data) => sent.push({ room, ev, data }) }),
      in: (room) => ({ socketsLeave: (rooms) => ops.push({ op: 'leave', room, rooms }), disconnectSockets: () => ops.push({ op: 'disconnect', room }), fetchSockets: async () => [] }),
    };
    emitPin(fakeIo, 'p1', 'pin:created', { _id: 'x', context: { browser: 'B' } });
    const toTeam = sent.find((s) => s.room === 'project:p1:team');
    const toGuests = sent.find((s) => s.room === 'project:p1:guests');
    check('pin events: the team gets technical details, org guests never do',
      toTeam?.data.pin.context?.browser === 'B' && !!toGuests && !('context' in toGuests.data.pin) && !sent.some((s) => s.room === 'project:p1'));
    const prevIo = app.get('io');
    app.set('io', fakeIo);
    sent.length = 0;
    const newPin = await call('POST', `/api/projects/${fp._id}/pins`, { user: fOwner, body: { pageUrl: 'https://example.com/', xPercent: 9, yPercent: 9, context: { consoleErrors: [{ level: 'error', message: 'boom' }] } } });
    check('creating a pin emits to the team and guest rooms separately', newPin.status === 201 && sent.some((s) => s.room === `project:${fp._id}:guests` && s.ev === 'pin:created' && !('context' in s.data.pin)));
    const removed = await call('DELETE', `/api/projects/${fp._id}/members/${fMember._id}`, { user: fOwner });
    check('a member removed from a project leaves its real-time rooms',
      removed.status === 200 && ops.some((o) => o.op === 'leave' && o.room === `user:${fMember._id}` && o.rooms.includes(`project:${fp._id}`)), JSON.stringify(ops));
    ops.length = 0;
    await call('PATCH', `/api/workspaces/people/${fGuest._id}/role`, { user: fOwner, body: { role: 'member' } });
    check('an org role change reconnects that person (rooms are re-checked)', ops.some((o) => o.op === 'disconnect' && o.room === `user:${fGuest._id}`), JSON.stringify(ops));
    app.set('io', prevIo);

    // B-2: a checkout while a renewal is unpaid pays that cycle, not one more
    const E1 = new Date(Date.now() + 40 * 864e5); // the daily job already moved the period end here
    await Organization.updateOne({ _id: fOrg._id }, { $set: { plan: 'pro', trialEndsAt: null, subscription: { status: 'active', provider: 'paypal', currentPeriodEnd: E1 } } });
    await Invoice.create({ organization: fOrg._id, plan: 'pro', amount: 2900, currency: 'USD', status: 'pending', provider: 'paypal', billingMonth: '2099-05', dueAt: new Date(Date.now() + 9e8) });
    const co = await Invoice.create({ organization: fOrg._id, plan: 'pro', amount: 2900, currency: 'USD', status: 'pending', provider: 'paypal' });
    await settleInvoice(co._id, {});
    const paidOrg = await Organization.findById(fOrg._id);
    const off = Math.round((new Date(paidOrg.subscription.currentPeriodEnd) - E1) / 864e5);
    check('a checkout during an unpaid renewal covers that cycle (one payment, one period)', Math.abs(off) <= 1, `${off} days past the renewal end`);

    // B-1: deletion never lifts a lock it didn't set, and keeps the customer's renewal choice
    await Organization.updateOne({ _id: fOrg._id }, { $set: { isLocked: true, lockedReason: 'Payment overdue', lockedAt: new Date(), 'subscription.cancelAtPeriodEnd': true } });
    const del = await call('POST', '/api/auth/organization/delete', { user: fOwner, headers: { 'X-Forwarded-For': '10.77.0.1' }, body: { password: 'x'.repeat(60), confirmName: 'Fix Co' } });
    const mid = await Organization.findById(fOrg._id);
    await call('POST', '/api/auth/organization/cancel-deletion', { user: fOwner, headers: { 'X-Forwarded-For': '10.77.0.2' } });
    const after = await Organization.findById(fOrg._id);
    check('scheduling then cancelling deletion keeps a payment-overdue lock',
      del.status === 200 && !!mid.deletionScheduledAt && after.isLocked && after.lockedReason === 'Payment overdue' && !after.deletionScheduledAt,
      `${del.status} ${after.isLocked} ${after.lockedReason}`);
    check('cancelling deletion keeps a cancellation the customer chose before', after.subscription.cancelAtPeriodEnd === true);
  }

  // --- Security hardening: guest input, share passwords, URLs, Jira token,
  // integration secrets at rest, replaced uploads, account deletion, query
  // tokens, support-role admins, hashed invitation tokens
  {
    const fs = require('fs');
    const Integration = r('models/Integration');
    const { revealSecret } = r('utils/integrationSecrets');
    const sOwner = await mkUser('secowner', 'owner');
    const sOrg = await Organization.create({ name: 'Sec Co', slug: 'sec-co-e2e', owner: sOwner._id, plan: 'trial', trialEndsAt: new Date(Date.now() + 9e8) });
    sOwner.organization = sOrg._id; await sOwner.save({ validateBeforeSave: false });
    const ip = (n) => ({ 'X-Forwarded-For': `10.91.0.${n}` });
    const sp = await Project.create({ name: 'Sec site', projectType: 'website', websiteUrl: 'https://example.com', owner: sOwner._id, organization: sOrg._id, members: [sOwner._id],
      shareSettings: { enabled: true, token: 'sharetokenSecInput', allowComments: true } });

    // S-10/SEC-16: guest name, email and coordinates are checked
    const gPin = (body, n = 1) => call('POST', '/api/guest/sharetokenSecInput/pins', { headers: ip(n), body: { guestName: 'Gail', guestEmail: 'gail@client.test', pageUrl: 'https://example.com/', xPercent: 5, yPercent: 5, ...body } });
    const badGuest = [
      await gPin({ guestName: '' }), await gPin({ guestName: 'x'.repeat(81) }), await gPin({ guestName: { first: 'G' } }),
      await gPin({ guestEmail: 'not-an-email' }), await gPin({ guestEmail: `${'a'.repeat(250)}@x.io` }), await gPin({ guestEmail: ['g@x.io'] }),
    ].map((x) => x.status);
    check('guest pins refuse a missing, long or non-text name and an invalid email', badGuest.every((c) => c === 400), badGuest.join(','));
    const badCoords = [await gPin({ xPercent: 'abc' }), await gPin({ yPercent: 150 }), await gPin({ xPercent: -1 }), await gPin({ documentWidth: 'wide' }), await gPin({ elementOffsetX: { a: 1 } })].map((x) => x.status);
    check('guest pins refuse non-numeric or out-of-range coordinates with 400', badCoords.every((c) => c === 400), badCoords.join(','));
    check('guest pins refuse a non-web pageUrl', (await gPin({ pageUrl: 'javascript:alert(1)' })).status === 400);
    const okGuestPin = await gPin({ guestName: '  Gail  ', xPercent: '12.5', documentWidth: 1200 });
    check('a valid guest pin saves with a trimmed name and numeric coordinates', okGuestPin.status === 201 && okGuestPin.data.pin.createdByGuest.name === 'Gail' && okGuestPin.data.pin.xPercent === 12.5, JSON.stringify(okGuestPin.data?.message || ''));
    const gComment = (body) => call('POST', `/api/guest/sharetokenSecInput/pins/${okGuestPin.data?.pin?._id}/comments`, { headers: ip(2), body: { guestName: 'Gail', guestEmail: 'gail@client.test', body: 'Looks good', ...body } });
    check('guest comments refuse an invalid email or name', (await gComment({ guestEmail: 'nope' })).status === 400 && (await gComment({ guestName: 'y'.repeat(100) })).status === 400);
    check('a valid guest comment saves', (await gComment({})).status === 201);
    const limited = [];
    for (let i = 0; i < 31; i++) limited.push((await call('POST', '/api/guest/sharetokenSecInput/pins', { headers: ip(3), body: {} })).status);
    check('guest writes are rate limited per link and visitor', limited.slice(0, 30).every((c) => c === 400) && limited[30] === 429, limited.slice(28).join(','));
    check('the guest write limit is per visitor', (await call('POST', '/api/guest/sharetokenSecInput/pins', { headers: ip(4), body: {} })).status === 400);

    // Share-link passwords need a minimum length
    const shareCodes = [
      (await call('POST', `/api/projects/${sp._id}/share`, { user: sOwner, body: { password: 'abc' } })).status,
      (await call('PATCH', `/api/projects/${sp._id}/share`, { user: sOwner, body: { password: '12345' } })).status,
    ];
    check('short project link passwords are refused', shareCodes.every((c) => c === 400), shareCodes.join(','));
    check('a 6+ character project link password and clearing it are accepted',
      (await call('PATCH', `/api/projects/${sp._id}/share`, { user: sOwner, body: { password: 'abcdef' } })).status === 200
      && (await call('PATCH', `/api/projects/${sp._id}/share`, { user: sOwner, body: { password: '' } })).status === 200);
    // Review link end date and turning a link off (H4)
    const badEnd = await call('PATCH', `/api/projects/${sp._id}/share`, { user: sOwner, body: { expiresAt: 'not-a-date' } });
    const pastEnd = await call('PATCH', `/api/projects/${sp._id}/share`, { user: sOwner, body: { expiresAt: new Date(Date.now() - 6e4).toISOString() } });
    check('an invalid or past link end date is refused with 400', badEnd.status === 400 && pastEnd.status === 400, `${badEnd.status} ${pastEnd.status}`);
    const futureEnd = await call('PATCH', `/api/projects/${sp._id}/share`, { user: sOwner, body: { expiresAt: new Date(Date.now() + 864e5).toISOString() } });
    check('a future link end date is saved', futureEnd.status === 200 && !!futureEnd.data?.shareSettings?.expiresAt);
    const spTok = (await Project.findById(sp._id).lean()).shareSettings.token;
    await Project.updateOne({ _id: sp._id }, { $set: { status: 'archived' } });
    check("an archived project's review link stops working", (await call('GET', `/api/guest/${spTok}`)).status === 404
      && !(await r('utils/sharing').isProjectShared(await Project.findById(sp._id))));
    await Project.updateOne({ _id: sp._id }, { $set: { status: 'active' } });
    check('the review link works again after restoring', (await call('GET', `/api/guest/${spTok}`)).status === 200);
    await call('DELETE', `/api/projects/${sp._id}/share`, { user: sOwner });
    check('a turned-off review link stops working', (await call('GET', `/api/guest/${spTok}`)).status === 404);

    // SEC-24: website and page URLs
    const badSites = [];
    for (const websiteUrl of ['javascript:alert(1)', 'ftp://example.com', 'https://', `https://example.com/${'a'.repeat(2050)}`, 'example.com']) {
      badSites.push((await call('POST', '/api/projects', { user: sOwner, body: { name: `Bad ${badSites.length}`, websiteUrl } })).status);
    }
    check('projects refuse non-http(s), host-less or over-long website URLs', badSites.every((c) => c === 400), badSites.join(','));
    check('a project website URL cannot be changed to a non-web URL', (await call('PATCH', `/api/projects/${sp._id}`, { user: sOwner, body: { websiteUrl: 'data:text/html,hi' } })).status === 400);
    check('a valid website URL is still accepted', (await call('PATCH', `/api/projects/${sp._id}`, { user: sOwner, body: { websiteUrl: 'https://example.com/new' } })).status === 200);
    const teamPin = (pageUrl) => call('POST', `/api/projects/${sp._id}/pins`, { user: sOwner, body: { pageUrl, xPercent: 3, yPercent: 3 } });
    check('team pins refuse a non-web pageUrl', (await teamPin('javascript:alert(1)')).status === 400);
    check('team pins accept document pages', (await teamPin('doc:file.pdf:page:2')).status === 201);

    // S-09: the stored Jira token is only sent to the site and account it was entered for
    const sJira = await Integration.create({ organization: sOrg._id, type: 'jira', enabled: true, createdBy: sOwner._id,
      config: { domain: 'acme.atlassian.net', email: 'j@acme.io', apiToken: 'jiratoken-secret-9876', projectKey: 'ACM' } });
    const moveDomain = await call('PATCH', `/api/integrations/${sJira._id}`, { user: sOwner, body: { config: { domain: 'evil.example.com', apiToken: '••••9876' } } });
    const moveEmail = await call('PATCH', `/api/integrations/${sJira._id}`, { user: sOwner, body: { config: { email: 'attacker@evil.example.com' } } });
    check('changing the Jira site or email requires a new API token', moveDomain.status === 400 && moveDomain.data?.code === 'JIRA_TOKEN_REQUIRED' && moveEmail.status === 400, `${moveDomain.status}/${moveEmail.status}`);
    check('the Jira integration keeps its site after a refused change', (await Integration.findById(sJira._id)).config.domain === 'acme.atlassian.net');
    check('Jira project keys are validated', (await call('PATCH', `/api/integrations/${sJira._id}`, { user: sOwner, body: { config: { projectKey: '../../myself' } } })).status === 400
      && (await call('PATCH', `/api/integrations/${sJira._id}`, { user: sOwner, body: { config: { projectKey: 'WEB_2' } } })).status === 200);

    // SEC-20: integration secrets are encrypted at rest
    const rawJira = await Integration.collection.findOne({ _id: sJira._id });
    check('the Jira API token is stored encrypted', /^enc:v1\./.test(rawJira.config.apiToken) && !JSON.stringify(rawJira).includes('jiratoken-secret') && revealSecret(rawJira.config.apiToken) === 'jiratoken-secret-9876');
    const slackUrl = 'https://hooks.slack.com/services/T000/B000/secretpath';
    const sSlack = await Integration.create({ organization: sOrg._id, type: 'slack', enabled: true, createdBy: sOwner._id, config: { webhookUrl: slackUrl, notifyOn: ['pin.created'] } });
    const rawSlack = await Integration.collection.findOne({ _id: sSlack._id });
    check('webhook URLs are stored encrypted', /^enc:v1\./.test(rawSlack.config.webhookUrl) && !JSON.stringify(rawSlack).includes('secretpath'));
    const sList = await call('GET', '/api/integrations', { user: sOwner });
    const shownSlack = sList.data?.integrations?.find((i) => i._id === String(sSlack._id));
    const shownJira = sList.data?.integrations?.find((i) => i._id === String(sJira._id));
    check('responses show the webhook URL and only the last 4 token characters', shownSlack?.config.webhookUrl === slackUrl && shownJira?.config.apiToken === '••••9876'
      && !JSON.stringify(sList.data).includes('enc:v1.') && !JSON.stringify(sList.data).includes('jiratoken-secret'));
    const legacyId = new mongoose.Types.ObjectId();
    await Integration.collection.insertOne({ _id: legacyId, organization: sOrg._id, type: 'discord', enabled: true, createdBy: sOwner._id, config: { webhookUrl: 'https://discord.com/api/webhooks/1/legacy' }, createdAt: new Date(), updatedAt: new Date() });
    const legacyShown = (await call('GET', '/api/integrations', { user: sOwner })).data?.integrations?.find((i) => i._id === String(legacyId));
    check('plaintext integration rows from before encryption still work', legacyShown?.config.webhookUrl === 'https://discord.com/api/webhooks/1/legacy');
    const legacyDoc = await Integration.findById(legacyId);
    legacyDoc.enabled = false; await legacyDoc.save();
    const legacyRaw = await Integration.collection.findOne({ _id: legacyId });
    check('a plaintext row is encrypted on its next save', /^enc:v1\./.test(legacyRaw.config.webhookUrl) && revealSecret(legacyRaw.config.webhookUrl) === 'https://discord.com/api/webhooks/1/legacy');
    const http = require('http'); const hookBodies = [];
    const hook = http.createServer((q, s2) => { let b = ''; q.on('data', (c) => { b += c; }); q.on('end', () => { hookBodies.push(b); s2.end('ok'); }); }).listen(0);
    const sealedHook = await Integration.create({ organization: sOrg._id, type: 'slack', enabled: true, createdBy: sOwner._id, config: { webhookUrl: `http://127.0.0.1:${hook.address().port}/hook` } });
    await r('utils/slackNotifier').sendSlackNotification(sealedHook.config.webhookUrl, { action: 'pin.created', actorName: 'A', projectName: 'P', pinNumber: 1, projectId: 'x' });
    hook.close();
    check('notifiers decrypt the stored webhook URL', /^enc:v1\./.test(sealedHook.config.webhookUrl) && hookBodies.length === 1);
    await Integration.deleteMany({ organization: sOrg._id });

    // Replaced avatars and logos are deleted from disk
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
    const upload = async (method, url, field, u) => {
      const fd = new FormData();
      fd.append(field, new Blob([png], { type: 'image/png' }), 'a.png');
      const res = await fetch(base + url, { method, headers: { Authorization: `Bearer ${tok(u)}`, 'X-Forwarded-For': '10.91.1.1' }, body: fd });
      return res.json().catch(() => ({}));
    };
    const uploadsDir = r('utils/fileStorage').LOCAL_DIR;
    const settle = () => new Promise((resolve) => setTimeout(resolve, 150));
    const av1 = (await upload('POST', '/api/auth/avatar', 'avatar', sOwner)).user?.avatar;
    const av2 = (await upload('POST', '/api/auth/avatar', 'avatar', sOwner)).user?.avatar;
    await settle();
    check('a replaced avatar file is deleted', !!av1 && !!av2 && av1 !== av2 && !fs.existsSync(path.join(uploadsDir, av1)) && fs.existsSync(path.join(uploadsDir, av2)), `${av1} ${av2}`);
    const lg1 = (await upload('PATCH', '/api/auth/organization', 'logo', sOwner)).user?.orgLogo;
    const lg2 = (await upload('PATCH', '/api/auth/organization', 'logo', sOwner)).user?.orgLogo;
    await settle();
    check('a replaced organization logo file is deleted', !!lg1 && !!lg2 && lg1 !== lg2 && !fs.existsSync(path.join(uploadsDir, lg1)) && fs.existsSync(path.join(uploadsDir, lg2)), `${lg1} ${lg2}`);
    for (const f of [av2, lg2]) if (f) fs.unlink(path.join(uploadsDir, f), () => {});

    // B-8: account deletion needs the password and keeps other orgs' invitations
    const leaver = await mkUser('secleaver', 'member', { organization: sOrg._id });
    const otherInv = await Invitation.create({ email: leaver.email, project: PA._id, organization: orgA._id, invitedBy: ownerA._id, role: 'member', token: 'secother'.repeat(8) });
    const ownInv = await Invitation.create({ email: leaver.email, project: sp._id, organization: sOrg._id, invitedBy: sOwner._id, role: 'member', token: 'secown00'.repeat(8) });
    const noPw = await call('DELETE', '/api/auth/account', { user: leaver, headers: ip(10) });
    const wrongPw = await call('DELETE', '/api/auth/account', { user: leaver, headers: ip(11), body: { password: 'wrong-password' } });
    check('account deletion needs the right password (400, never 401)', noPw.status === 400 && wrongPw.status === 400 && wrongPw.data?.message === 'Password is incorrect' && !!(await User.findById(leaver._id)), `${noPw.status}/${wrongPw.status}`);
    const goodPw = await call('DELETE', '/api/auth/account', { user: leaver, headers: ip(12), body: { password: 'x'.repeat(60) } });
    check('account deletion with the password works', goodPw.status === 200 && !(await User.findById(leaver._id)));
    check('account deletion removes only its own organization\'s invitations', !(await Invitation.findById(ownInv._id)) && !!(await Invitation.findById(otherInv._id)));
    await Invitation.deleteOne({ _id: otherInv._id });

    // S-12: session tokens are not accepted from the query string
    const queryTok = (await call('GET', `/api/auth/me?token=${tok(sOwner)}`, { headers: ip(13) })).status;
    const headerTok = (await call('GET', '/api/auth/me', { user: sOwner, headers: ip(14) })).status;
    check('session tokens in ?token= are ignored', queryTok === 401 && headerTok === 200, `${queryTok}/${headerTok}`);

    // S-08: support-role admins don't get billing data
    await Organization.updateOne({ _id: sOrg._id }, { $set: { billingDetails: { legalName: 'Sec Co Legal', taxId: 'GST123' }, deal: { price: 10, currency: 'USD' }, 'subscription.razorpaySubscriptionId': 'sub_secret', 'subscription.status': 'active' } });
    await Invoice.create({ organization: sOrg._id, plan: 'pro', amount: 2900, currency: 'USD', status: 'pending', provider: 'paypal', billingMonth: '2098-01', dueAt: new Date(Date.now() - 864e5) });
    const supportTok = signAdminToken(await mkAdmin('secsupport', { role: 'support' }));
    const superTok = signAdminToken(await mkAdmin('secsuper', { role: 'superadmin' }));
    const supDetail = await call('GET', `/api/admin/organizations/${sOrg._id}`, { token: supportTok, headers: ip(20) });
    const supJson = JSON.stringify(supDetail.data || {});
    check('support admins get no invoices, provider ids, deal or billing details', supDetail.status === 200 && supDetail.data.invoices.length === 0
      && !supJson.includes('sub_secret') && !supJson.includes('Sec Co Legal') && supDetail.data.organization.deal === undefined && supDetail.data.organization.subscription?.status === 'active', `${supDetail.status}`);
    const superDetail = await call('GET', `/api/admin/organizations/${sOrg._id}`, { token: superTok, headers: ip(21) });
    check('superadmins still get billing data', superDetail.status === 200 && superDetail.data.invoices.length === 1 && JSON.stringify(superDetail.data).includes('sub_secret') && superDetail.data.organization.billingDetails?.legalName === 'Sec Co Legal');
    const supStats = await call('GET', '/api/admin/stats', { token: supportTok, headers: ip(22) });
    const superStats = await call('GET', '/api/admin/stats', { token: superTok, headers: ip(23) });
    check('support admins get no unpaid totals or overdue invoices on the dashboard', supStats.status === 200 && supStats.data.kpis.unpaidInvoices.length === 0 && supStats.data.attention.overdueInvoices.length === 0
      && superStats.status === 200 && superStats.data.attention.overdueInvoices.length > 0, `${supStats.status}/${superStats.status}`);

    // L9: invitation tokens are stored hashed; the emailed link has the raw token
    const invRes = await call('POST', `/api/projects/${sp._id}/members`, { user: sOwner, body: { email: 'hashed-invite@e2e.test', role: 'member' } });
    const invMail = [...sentMailArgs].reverse().find((m) => m.name === 'sendInvitationEmail' && m.to === 'hashed-invite@e2e.test');
    const rawInvToken = invMail ? new URL(invMail.args[2]).searchParams.get('token') : null;
    const storedInv = await Invitation.findOne({ email: 'hashed-invite@e2e.test' });
    check('new invitation tokens are stored as a SHA-256 hash', invRes.status === 201 && !!rawInvToken && storedInv?.tokenHashed === true
      && storedInv.token === require('crypto').createHash('sha256').update(rawInvToken).digest('hex'), `${invRes.status}`);
    check('the emailed raw token opens the invitation; the stored hash does not', (await call('GET', `/api/invitations/${rawInvToken}`)).status === 200
      && (await call('GET', `/api/invitations/${storedInv?.token}`)).status === 404);
    const legacyInv = await Invitation.create({ email: 'legacy-invite@e2e.test', project: sp._id, organization: sOrg._id, invitedBy: sOwner._id, role: 'member', token: 'legacy00'.repeat(8) });
    check('plaintext invitation tokens from before hashing still work', (await call('GET', `/api/invitations/${legacyInv.token}`)).status === 200);
    const hashedSignup = await call('POST', '/api/auth/signup', { headers: ip(30), body: { name: 'Hashed Invite', email: 'hashed-invite@e2e.test', password: 'Str0ng!Passw0rd', acceptTerms: true, invitationToken: rawInvToken } });
    check('signup accepts the raw token of a hashed invitation', hashedSignup.status === 201 && String((await User.findOne({ email: 'hashed-invite@e2e.test' }))?.organization) === String(sOrg._id), `${hashedSignup.status} ${hashedSignup.data?.message || ''}`);
    const resend = await call('POST', `/api/invitations/${legacyInv._id}/resend`, { user: sOwner });
    const resendMail = [...sentMailArgs].reverse().find((m) => m.name === 'sendInvitationEmail' && m.to === 'legacy-invite@e2e.test');
    const resentRaw = resendMail ? new URL(resendMail.args[2]).searchParams.get('token') : null;
    const resent = await Invitation.findById(legacyInv._id);
    check('resending an invitation stores the new token hashed', resend.status === 200 && resent.tokenHashed === true && resent.token !== resentRaw
      && (await call('GET', `/api/invitations/${resentRaw}`)).status === 200 && (await call('GET', `/api/invitations/${legacyInv.token}`)).status === 404, `${resend.status}`);
  }

  // --- security audit (Dec 2026)
  {
    const from = (n) => ({ 'X-Forwarded-For': `10.77.0.${n}` });
    const { formatCommentForEmail } = r('utils/mentionHelper');
    const mail = formatCommentForEmail('hi <a href=https://evil.example/login style=font-size:40px');
    check('a comment with an unclosed tag stays text in emails', !/<a /i.test(mail) && mail.includes('&lt;a href'), mail);
    check('rich-text comments keep their formatting in emails', formatCommentForEmail('<p>a <strong>b</strong></p>').includes('<strong>b</strong>'));

    const { isPrivateAddress } = r('utils/ssrfGuard');
    const inside = ['64:ff9b:1::7f00:1', '2001::1', 'fec0::1', '::ffff:0:7f00:1', '::ffff:a9fe:a9fe', '::1', 'fd00::1'];
    check('IPv6 forms of internal addresses are blocked, public ones are not', inside.every(isPrivateAddress) && !isPrivateAddress('2606:4700:4700::1111') && !isPrivateAddress('2001:4860:4860::8888'), inside.filter((a) => !isPrivateAddress(a)).join(' '));

    const aOwner = await mkUser('audowner', 'owner');
    const aOrg = await Organization.create({ name: 'Audit Co', slug: 'audit-co-e2e', owner: aOwner._id, plan: 'trial', trialEndsAt: new Date(Date.now() + 9e8), billingDetails: { legalName: 'Audit Co Legal' } });
    aOwner.organization = aOrg._id; await aOwner.save({ validateBeforeSave: false });
    const aGuest = await mkUser('audguest', 'guest', { organization: aOrg._id });
    const aMember = await mkUser('audmember', 'member', { organization: aOrg._id });
    const ap = await Project.create({ name: 'Audit', projectType: 'website', websiteUrl: 'https://example.com', owner: aOwner._id, organization: aOrg._id, members: [aOwner._id, aGuest._id, aMember._id], memberAccess: [{ user: aGuest._id, level: 'comment' }] });

    // Tokens made for another purpose are not sessions
    const odd = jwt.sign({ id: aOwner._id, sessionToken: aOwner.sessionToken, purpose: 'guest' }, process.env.JWT_SECRET, { algorithm: 'HS256' });
    check('a token made for another purpose does not sign in', (await call('GET', '/api/auth/me', { token: odd, headers: from(1) })).status === 401);

    // Proxy: signing out or losing access ends it, whatever cookies are sent
    const { signProxyToken } = r('utils/proxyToken');
    const viaProxy = (u, cookie) => call('GET', `/api/proxy?url=${encodeURIComponent('http://169.254.169.254/x.css')}&projectId=${ap._id}${cookie ? '' : `&token=${signProxyToken(u, ap._id)}`}`, { headers: { ...from(2), Cookie: `__markup_proxy_ctx=${encodeURIComponent(JSON.stringify({ projectId: String(ap._id), token: signProxyToken(u, ap._id) }))}` } });
    // (403 "cannot be loaded" = past the sign-in check, stopped by the SSRF guard)
    const passed = (x) => x.status === 403 && /cannot be loaded/.test(x.data?.message || '');
    check('the proxy opens for a project member, by address and by cookie', passed(await viaProxy(aMember)) && passed(await viaProxy(aMember, true)));
    const stale = { _id: aMember._id, sessionToken: 'an-older-session' };
    const outP = await viaProxy(stale, true);
    check('the proxy is closed after signing out', outP.status === 401 && outP.data?.code === 'SESSION_REPLACED', `${outP.status} ${outP.data?.message}`);
    check('the proxy is closed to people without access to the project', (await viaProxy(ownerB, true)).data?.message === 'Not a member of this project');

    // Removing someone who isn't on the project reveals nothing and notifies nobody
    const Notification = r('models/Notification');
    const ghost = await call('DELETE', `/api/projects/${ap._id}/members/${ownerB._id}`, { user: aOwner, headers: from(3) });
    await new Promise((res) => setTimeout(res, 150));
    check('removing a stranger from a project is refused, without a notification', ghost.status === 404 && !(await Notification.exists({ recipient: ownerB._id, project: ap._id })), String(ghost.status));

    // Org guests: no technical details, no reviewers' addresses
    const aPin = await Pin.create({ project: ap._id, pageUrl: 'https://example.com/', xPercent: 1, yPercent: 1, pinNumber: 1, createdByGuest: { name: 'Rev', email: 'reviewer@client.example' }, context: { browser: 'Chrome', consoleErrors: [{ level: 'error', message: 'secret stack' }] } });
    await Comment.create({ pin: aPin._id, authorGuest: { name: 'Rev', email: 'reviewer@client.example' }, body: 'hello' });
    await r('models/Activity').create({ project: ap._id, organization: aOrg._id, action: 'guest.commented', actorGuest: { name: 'Rev', email: 'reviewer@client.example' } });
    const seen = await Promise.all([
      call('PATCH', `/api/projects/${ap._id}/pins/${aPin._id}`, { user: aGuest, body: { status: 'resolved' }, headers: from(4) }),
      call('GET', `/api/projects/${ap._id}/pins`, { user: aGuest, headers: from(4) }),
      call('GET', `/api/pins/${aPin._id}/comments`, { user: aGuest, headers: from(4) }),
      call('GET', `/api/projects/${ap._id}/activity`, { user: aGuest, headers: from(4) }),
    ]);
    const seenText = JSON.stringify(seen.map((s) => s.data));
    check('org guests get no console errors or reviewer emails', seen[0].status === 200 && seen[2].status === 200 && !seenText.includes('secret stack') && !seenText.includes('reviewer@client.example'), seen.map((s) => s.status).join('/'));
    const teamView = await call('GET', `/api/pins/${aPin._id}/comments`, { user: aMember, headers: from(4) });
    check('the team still sees who a reviewer is', JSON.stringify(teamView.data).includes('reviewer@client.example'));

    // Wrong passwords from elsewhere don't lock the owner of the account out
    await User.create({ name: 'Lock', email: 'lockme@e2e.test', passwordHash: 'Right-Pass-1', role: 'owner', organization: aOrg._id, sessionToken: 'l' });
    const attempt = (n, password) => call('POST', '/api/auth/login', { headers: from(n), body: { email: 'lockme@e2e.test', password } });
    let refused = 0;
    for (let i = 0; i < 12; i++) if ((await attempt(50, 'wrong')).status === 429) refused++;
    const owner = await attempt(51, 'Right-Pass-1');
    check('password guessing is stopped, and the account owner can still sign in', refused >= 2 && owner.status === 200, `${refused} refused, owner ${owner.status}`);
    let spread = 0;
    for (let i = 0; i < 110; i++) if ((await attempt(100 + (i % 20), 'wrong')).status === 429) spread++;
    check('guessing spread over many addresses is stopped too', spread > 0, String(spread));

    // Support agents extending a trial see no billing details
    const { signAdminToken: signAdm } = r('utils/adminSession');
    const agent = await r('models/AdminUser').create({ name: 'Agent', email: 'agent@audit.e2e.test', passwordHash: 'Passw0rd!Passw0rd!', role: 'support', status: 'active', sessionToken: 'ag', twoFactor: { enabled: true } });
    const ext = await call('POST', `/api/admin/organizations/${aOrg._id}/extend-trial`, { token: signAdm(agent), headers: from(5), body: { days: 2 } });
    check('extending a trial shows support agents no billing details', ext.status === 200 && !JSON.stringify(ext.data).includes('Audit Co Legal'), String(ext.status));

    // Changing the email ends reset links sent to the old address
    const mover = await User.create({ name: 'Mover', email: 'mover@e2e.test', passwordHash: 'Right-Pass-1', role: 'member', organization: aOrg._id, sessionToken: 'mv', resetPasswordToken: 'old-link', resetPasswordExpires: new Date(Date.now() + 36e5) });
    const EV = r('models/EmailVerification');
    await EV.create({ email: 'moved@e2e.test', otpHash: 'x', expiresAt: new Date(Date.now() + 6e5), verifiedAt: new Date() });
    const moved = await call('PATCH', '/api/auth/profile', { user: mover, headers: from(6), body: { email: 'moved@e2e.test', currentPassword: 'Right-Pass-1' } });
    check('a new email address cancels reset links sent to the old one', moved.status === 200 && !(await User.findById(mover._id).select('+resetPasswordToken')).resetPasswordToken, String(moved.status));

    // Values of the wrong type are a 400, never a server error
    const typed = [];
    for (const [method, url, body, u] of [
      ['POST', '/api/auth/forgot-password', { email: ['a'] }], ['POST', '/api/auth/send-otp', { email: { a: 1 } }], ['POST', '/api/auth/verify-otp', { email: 5, otp: 1 }],
      ['POST', '/api/auth/validate-email', { email: ['a@b.co'] }], ['POST', '/api/auth/signup', { name: { a: 1 }, email: 'z@z.co', password: 'Str0ng!Passw0rd' }],
      ['POST', '/api/auth/signup', { name: 'x'.repeat(500), email: 'z@z.co', password: 'Str0ng!Passw0rd' }],
      ['PATCH', '/api/auth/profile', { name: ['x'] }, aOwner], ['PATCH', '/api/auth/profile', { email: ['x'] }, aOwner], ['PATCH', '/api/auth/change-password', { currentPassword: 5, newPassword: 'Str0ng!Passw0rd' }, aOwner],
      ['POST', '/api/projects', { name: ['x'], websiteUrl: 'https://example.com' }, aOwner], ['PATCH', `/api/projects/${ap._id}`, { name: { a: 1 } }, aOwner],
      ['POST', `/api/projects/${ap._id}/members`, { email: { a: 1 } }, aOwner], ['POST', `/api/projects/${ap._id}/share`, { allowComments: { a: 1 } }, aOwner],
      ['PATCH', `/api/projects/${ap._id}/review`, { deadlineAt: 'never' }, aOwner],
    ]) typed.push(`${(await call(method, url, { user: u, body, headers: from(20 + typed.length) })).status} ${url.split('/').pop()}`);
    check('wrong value types are refused with a 400', typed.every((t) => t.startsWith('400')), typed.filter((t) => !t.startsWith('400')).join(', '));

    // Review link passwords go in a header, not in the address
    ap.shareSettings = { enabled: true, token: 'auditshare01', passwordHash: await bcrypt.hash('pässwörd 1', 4) }; await ap.save();
    const unlock = (pw) => call('GET', '/api/guest/auditshare01', { headers: { ...from(7), 'X-Guest-Password': encodeURIComponent(pw) } });
    const unlocked = await unlock('pässwörd 1');
    check('a review link opens with its password in a header', unlocked.status === 200 && !!unlocked.data.guestAccessToken && (await unlock('nope')).status === 401, String(unlocked.status));
    let guesses = 0;
    for (let i = 0; i < 12; i++) if ((await unlock('nope')).status === 429) guesses++;
    check('guessing a review link password is limited', guesses > 0, String(guesses));

    // Blog: own-address check and "$" patterns in post content
    const { sanitizeBlogHtml } = r('utils/blog/sanitizeBlogHtml');
    const site = r('config/env').URLS.site;
    check('a look-alike of our address counts as another site', sanitizeBlogHtml(`<a href="${site}.evil.example/x">x</a>`).includes('noopener') && !sanitizeBlogHtml(`<a href="${site}/pricing">x</a>`).includes('_blank'));

    // Damaged pictures crash the image library: the server must survive them
    const { renderDocumentThumbnail } = r('utils/documentThumbnail');
    const canvas = require('@napi-rs/canvas').createCanvas(300, 200);
    canvas.getContext('2d').fillRect(0, 0, 50, 50);
    const draw = (buf, type) => renderDocumentThumbnail(buf, type).then((x) => (x ? 'drawn' : 'none'), () => 'refused');
    const pngHeader = (w) => { const b = Buffer.alloc(64); Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]).copy(b); b.writeUInt32BE(w, 16); b.writeUInt32BE(w, 20); return b; };
    const drawn = await Promise.all([
      draw(canvas.toBuffer('image/png'), 'image/png'), draw(canvas.toBuffer('image/jpeg'), 'image/jpeg'), draw(canvas.toBuffer('image/webp'), 'image/webp'),
      draw(canvas.toBuffer('image/jpeg').subarray(0, 700), 'image/jpeg'), draw(pngHeader(100), 'image/png'), draw(pngHeader(50000), 'image/png'),
    ]);
    check('thumbnails are drawn; damaged and huge pictures are refused without a crash', drawn.slice(0, 3).every((d) => d === 'drawn') && drawn.slice(3).every((d) => d !== 'drawn'), drawn.join(' '));
  }

  // --- health
  const health = await call('GET', '/api/health');
  check('health reports db up', health.status === 200 && health.data.db === 'up');
  if (TEST_REDIS) check('health reports redis up', health.data.redis === 'up', JSON.stringify(health.data));

  console.log(`\n${pass} passed, ${fail} failed`);
  server.close();
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  await r('utils/redis').closeRedis();
  process.exit(fail ? 1 : 0);
})().catch(async (e) => { console.error('ERROR', e); try { await mongoose.connection.dropDatabase(); } catch {} process.exit(2); });
