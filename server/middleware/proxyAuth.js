const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Project = require('../models/Project');
const { isProxyToken } = require('../utils/proxyToken');
const { resolveAccessAsync } = require('./projectAccess');

// Only a project-scoped proxy token (issued by GET /projects[/:id] to someone
// with access to that project) opens the proxy, and only for its own project.
// Session tokens are refused here: they would sit in a URL the proxied site can
// read, and they would open the proxy for any projectId.
function projectMismatch(decoded, req) {
  return !isProxyToken(decoded) || decoded.projectId !== String(req.query.projectId || '');
}

// A token lives for a day, so its session and project access are checked too:
// after signing out, a sign-in elsewhere, a password change or removal from the
// project it stops working. A page pulls dozens of assets, so a successful
// check is remembered for a short time; only successes are, and pages
// themselves are always checked.
const CHECK_TTL_MS = 30 * 1000;
const CHECK_MAX = 5000;
const checked = new Map();

// null when the token's user may still open the project, else { status, body }
async function accessProblem(decoded, { fresh }) {
  const key = `${decoded.id}:${decoded.projectId}:${decoded.sessionToken}`;
  if (!fresh && Date.now() - (checked.get(key) || 0) < CHECK_TTL_MS) return null;

  const user = await User.findById(decoded.id).select('_id sessionToken role organization');
  if (!user) return { status: 401, body: { message: 'User not found' } };
  if (!user.sessionToken || decoded.sessionToken !== user.sessionToken) {
    return { status: 401, body: { message: 'Session expired', code: 'SESSION_REPLACED' } };
  }
  const project = await Project.findById(decoded.projectId);
  if (!project) return { status: 404, body: { message: 'Project not found' } };
  if (!(await resolveAccessAsync(user, project)).allowed) {
    return { status: 403, body: { message: 'Not a member of this project' } };
  }

  checked.delete(key);
  if (checked.size >= CHECK_MAX) checked.delete(checked.keys().next().value);
  checked.set(key, Date.now());
  return null;
}

function contextCookie(req) {
  try { return JSON.parse(req.cookies?.__markup_proxy_ctx || 'null') || {}; } catch { return {}; }
}

// Guest proxy requests (guest=true) skip auth — project share validation
// happens in the proxy controller instead.
module.exports = async (req, res, next) => {
  // Allow guest proxy requests through without a token.
  if (req.query && req.query.guest === 'true') {
    req.user = null;
    return next();
  }

  // A request that brings its own token (the member's iframe src) is checked
  // on that token: a guest cookie left by an earlier review link must not
  // turn a member's own project into a guest view or lock them out of it.
  const header = req.headers.authorization;
  const explicitToken = (req.query && req.query.token)
    || (header && header.startsWith('Bearer ') ? header.split(' ')[1] : null);
  const ctx = contextCookie(req);
  if (ctx.guest === true && !explicitToken) {
    req.user = null;
    return next();
  }

  // Assets the server rewrote into the page carry no token in their URL; the
  // page's proxy token is kept in the cookie of the last proxied page.
  const token = explicitToken || ctx.token;
  if (!token) return res.status(401).json({ message: 'No token provided' });

  let decoded;
  try {
    decoded = jwt.verify(String(token), process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    return res.status(401).json({ message: 'Invalid token' });
  }
  if (projectMismatch(decoded, req)) return res.status(401).json({ message: 'Invalid token' });

  try {
    const fresh = ['document', 'iframe', 'frame'].includes(req.headers['sec-fetch-dest']);
    const problem = await accessProblem(decoded, { fresh });
    if (problem) return res.status(problem.status).json(problem.body);
  } catch (err) {
    return next(err);
  }
  req.user = { _id: decoded.id };
  return next();
};
