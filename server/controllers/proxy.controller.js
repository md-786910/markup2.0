const { isProjectShared } = require('../utils/sharing');
const axios = require("axios");
const dns = require("dns");
const http = require("http");
const https = require("https");

// Force IPv4-first DNS resolution (Node.js v22 defaults to IPv6 which causes timeouts with NAT64)
dns.setDefaultResultOrder('ipv4first');
const HttpsProxyAgent = require("https-proxy-agent");
const Project = require("../models/Project");
const {
  rewriteHtml,
  rewriteCssUrls,
  rewriteJsUrls,
  injectScript,
  siteKey,
  siteCookiePrefix,
} = require("../utils/proxyRewriter");
const asyncHandler = require("../utils/asyncHandler");
const { isPublicUrl, safeLookup, beforeRedirect } = require("../utils/ssrfGuard");
const { relayQuery } = require("../utils/relayToken");
const { SECURE_COOKIES } = require("../config/env");

// --- Outbound proxy for blocked connections ---
const OUTBOUND_PROXY = process.env.OUTBOUND_PROXY;
const proxyAgent = OUTBOUND_PROXY ? new HttpsProxyAgent(OUTBOUND_PROXY) : null;
if (proxyAgent) console.log("Outbound proxy configured"); // not its URL: it can hold a password

// --- Cloudflare Worker relay (fast fallback for blocked domains) ---
const FALLBACK_RELAY_URL = process.env.FALLBACK_RELAY_URL;
if (FALLBACK_RELAY_URL) console.log(`Fallback relay configured: ${FALLBACK_RELAY_URL}`);

// Map that evicts its oldest entry beyond `max`, so per-domain/per-project caches
// can't grow without bound on a long-running process.
class BoundedMap extends Map {
  constructor(max) {
    super();
    this.max = max;
  }
  set(key, value) {
    if (!this.has(key) && this.size >= this.max) this.delete(this.keys().next().value);
    return super.set(key, value);
  }
}

// Shared keep-alive connections. Pages pull dozens of assets from the same
// hosts; reusing open TCP/TLS connections avoids a new handshake per asset.
// The SSRF lookup still runs for every new connection.
const KEEP_ALIVE = { keepAlive: true, maxSockets: 64, maxFreeSockets: 16 };
const directHttpAgent = new http.Agent({ ...KEEP_ALIVE, family: 4, lookup: safeLookup });
const directHttpsAgent = new https.Agent({ ...KEEP_ALIVE, rejectUnauthorized: false, family: 4, lookup: safeLookup });
const relayHttpAgent = new http.Agent(KEEP_ALIVE);
const relayHttpsAgent = new https.Agent(KEEP_ALIVE);

// Upstream responses larger than this are refused (protects server memory)
const PROXY_MAX_BYTES = parseInt(process.env.PROXY_MAX_BYTES || String(50 * 1024 * 1024), 10);

// --- Domain failure cache (reduces console spam and skips known-bad domains) ---
const failedDomains = new BoundedMap(5000);
const DOMAIN_FAIL_TTL = 30000; // 30 seconds

// --- Fallback domain cache (skip direct attempt for domains that need fallback) ---
const fallbackDomains = new BoundedMap(5000);
const FALLBACK_DOMAIN_TTL = 300000; // 5 minutes

// --- Blocked domain cache (WAF / CDN blocked sites) ---
const blockedDomains = new BoundedMap(5000);
const BLOCKED_DOMAIN_TTL = 300000; // 5 minutes

// --- Relay-bypass domain cache (origins that rate-limit the CF Worker, e.g. Hostinger) ---
// Hostinger's CDN 429s bursts coming from Worker egress IPs but not from our server,
// so for these origins sub-resources are routed through Express instead of the Worker.
const relayBypassDomains = new BoundedMap(5000);
const RELAY_BYPASS_TTL = 3600000; // 1 hour

function isRelayBypassDomain(urlString) {
  const domain = getDomain(urlString);
  if (!domain) return false;
  const ts = relayBypassDomains.get(domain);
  if (!ts) return false;
  if (Date.now() - ts > RELAY_BYPASS_TTL) {
    relayBypassDomains.delete(domain);
    return false;
  }
  return true;
}

function markRelayBypass(urlString, reason) {
  const domain = getDomain(urlString);
  if (!domain || relayBypassDomains.has(domain)) return;
  relayBypassDomains.set(domain, Date.now());
  console.log(`Relay bypass enabled for ${domain} (${reason})`);
}

// --- Relay-first domain cache (origins that block or throttle our server's IP) ---
// Requests go direct first (fastest). When an origin blocks the server, the
// request is retried through the Cloudflare relay and the domain is remembered,
// so its next requests (and the page's assets) use the relay first.
const relayFirstDomains = new BoundedMap(5000);
const RELAY_FIRST_TTL = 3600000; // 1 hour

function needsRelay(urlString) {
  const domain = getDomain(urlString);
  if (!domain) return false;
  const ts = relayFirstDomains.get(domain);
  if (!ts) return false;
  if (Date.now() - ts > RELAY_FIRST_TTL) {
    relayFirstDomains.delete(domain);
    return false;
  }
  return true;
}

function markNeedsRelay(urlString, reason) {
  const domain = getDomain(urlString);
  if (!domain || relayFirstDomains.has(domain)) return;
  relayFirstDomains.set(domain, Date.now());
  console.log(`Relay first for ${domain} (${reason})`);
}

// Upstream answers on assets that mean "this server is being refused", worth a relay retry
const ASSET_RETRY_STATUSES = new Set([403, 429, 503]);
// Network errors the relay can't fix (the site doesn't exist, or we refused it)
const NO_RELAY_ERRORS = new Set(['ENOTFOUND', 'ECONNREFUSED', 'EBLOCKEDADDRESS', 'ERR_FR_REDIRECTION_FAILURE', 'ERR_FR_TOO_MANY_REDIRECTS']);

// The relay worker itself is unreachable (e.g. not deployed at
// FALLBACK_RELAY_URL): Cloudflare then answers with its own error (error
// 1042 "No Workers script was found", 1101, ...), which must never be shown
// as the reviewed site. While the relay is down, nothing is sent through it.
const RELAY_DOWN_TTL = 10 * 60 * 1000;
let relayDownUntil = 0;
let relayDownLogged = 0;

function relayIsDown() {
  return Date.now() < relayDownUntil;
}

function isRelayPlatformError(resp) {
  if (!resp || resp.status < 400) return false;
  let text = '';
  try { text = Buffer.from(resp.data || '').subarray(0, 4096).toString('utf8'); } catch { return false; }
  return /"cloudflare_error"\s*:\s*true/.test(text)
    || /error code:\s*1\d{3}/i.test(text)
    || /cf-error-details|workers_dev_script_not_found/i.test(text);
}

function markRelayDown(url) {
  relayDownUntil = Date.now() + RELAY_DOWN_TTL;
  const domain = getDomain(url);
  if (domain) relayFirstDomains.delete(domain);
  if (Date.now() - relayDownLogged > RELAY_DOWN_TTL) {
    relayDownLogged = Date.now();
    console.error('[proxy] The Cloudflare relay answered with a Cloudflare error (worker missing or failing). Check FALLBACK_RELAY_URL and deploy cloudflare-relay. Loading sites directly for the next 10 minutes.');
  }
}

// Fetch through the Cloudflare relay. ok: usable response; blocked: relay got a bot wall.
async function fetchViaRelay(url, isPageRequest) {
  if (relayIsDown()) return { ok: false, blocked: false };
  try {
    const resp = await axios({
      method: 'GET',
      url: `${FALLBACK_RELAY_URL}/?url=${encodeURIComponent(url)}${relayQuery()}`,
      responseType: 'arraybuffer',
      maxContentLength: PROXY_MAX_BYTES,
      timeout: 15000,
      validateStatus: () => true,
      httpAgent: relayHttpAgent,
      httpsAgent: relayHttpsAgent,
    });
    if (isRelayPlatformError(resp)) {
      markRelayDown(url);
      return { ok: false, blocked: false };
    }
    if (resp.status === 429 || resp.status >= 500) {
      // Relay quota exhausted / origin rate-limits the edge IPs / relay error
      if (resp.status === 429) markRelayBypass(url, 'relay got 429');
      return { ok: false, blocked: false };
    }
    if (isPageRequest && isBlockedResponse(resp.status, resp.headers['content-type'], resp.data)) {
      return { ok: false, blocked: true };
    }
    return { ok: true, resp };
  } catch (err) {
    console.log(`Relay fetch failed for ${url}: ${err.message}`);
    return { ok: false, blocked: false };
  }
}

function isRelayThrottlingOrigin(headers = {}) {
  return headers['platform'] === 'hostinger' || !!headers['x-hcdn-request-id'];
}

function getBlockedDomain(urlString) {
  const domain = getDomain(urlString);
  if (!domain) return null;
  const ts = blockedDomains.get(domain);
  if (!ts) return null;
  if (Date.now() - ts > BLOCKED_DOMAIN_TTL) {
    blockedDomains.delete(domain);
    return null;
  }
  return true;
}

// --- Project existence cache (avoids DB lookup on every sub-resource) ---
const projectCache = new BoundedMap(2000);
const PROJECT_CACHE_TTL = 60000; // 60 seconds

function getCachedProject(projectId) {
  const entry = projectCache.get(projectId);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > PROJECT_CACHE_TTL) {
    projectCache.delete(projectId);
    return null;
  }
  return entry.project;
}

// Drop a project from the cache when its review link or status changes, so
// guests see the change at once (called by the project controller)
function forgetProject(projectId) {
  if (projectId) projectCache.delete(String(projectId));
}
exports.forgetProject = forgetProject;

// --- Rewrite cache for CSS/JS (avoids re-fetching + re-rewriting identical resources) ---
const rewriteCache = new Map();
const REWRITE_CACHE_TTL = 300000; // 5 minutes
const REWRITE_CACHE_MAX = 500;
// Total size budget for cached CSS/JS, and the largest single file worth caching
const REWRITE_CACHE_MAX_BYTES = parseInt(process.env.PROXY_REWRITE_CACHE_BYTES || String(64 * 1024 * 1024), 10);
const REWRITE_CACHE_ITEM_MAX_BYTES = 4 * 1024 * 1024;
let rewriteCacheBytes = 0;

function rewriteCacheSet(key, value) {
  const size = Buffer.byteLength(value);
  if (size > REWRITE_CACHE_ITEM_MAX_BYTES) return;
  const existing = rewriteCache.get(key);
  if (existing) {
    rewriteCacheBytes -= existing.size;
    rewriteCache.delete(key);
  }
  // Evict oldest entries until both the count and byte budgets fit
  while (rewriteCache.size && (rewriteCache.size >= REWRITE_CACHE_MAX || rewriteCacheBytes + size > REWRITE_CACHE_MAX_BYTES)) {
    const oldestKey = rewriteCache.keys().next().value;
    rewriteCacheBytes -= rewriteCache.get(oldestKey).size;
    rewriteCache.delete(oldestKey);
  }
  rewriteCache.set(key, { value, size, timestamp: Date.now() });
  rewriteCacheBytes += size;
}

const errorMessages = {
  ENOTFOUND: 'Domain not found — the website address may be incorrect or the site no longer exists.',
  ETIMEDOUT: 'Connection timed out — the website took too long to respond.',
  ECONNREFUSED: 'Connection refused — the website is not accepting connections.',
  ECONNRESET: 'Connection was reset — the website closed the connection unexpectedly.',
  ERR_TLS_CERT_ALTNAME_INVALID: 'SSL certificate error — the website has an invalid certificate.',
};

function getDomain(urlString) {
  try { return new URL(urlString).hostname; } catch { return null; }
}

function getFailedDomain(urlString) {
  const domain = getDomain(urlString);
  if (!domain) return null;
  const entry = failedDomains.get(domain);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > DOMAIN_FAIL_TTL) {
    failedDomains.delete(domain);
    return null;
  }
  return entry;
}

function isFallbackDomain(urlString) {
  const domain = getDomain(urlString);
  if (!domain) return false;
  const ts = fallbackDomains.get(domain);
  if (!ts) return false;
  if (Date.now() - ts > FALLBACK_DOMAIN_TTL) {
    fallbackDomains.delete(domain);
    return false;
  }
  return true;
}

// 1x1 transparent PNG
const TRANSPARENT_PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64'
);

// --- WAF / CDN block detection ---
const WAF_MARKERS = [
  'access denied', 'attention required', 'just a moment',
  'checking your browser', 'cf-error', 'cf-error-details',
  'akamai', 'reference #', "you don't have permission",
  'automated access', 'web server is returning an unknown error',
];

function isBlockedResponse(status, contentType, body) {
  if (![403, 451, 503].includes(status)) return false;
  if (!contentType || !contentType.toLowerCase().includes('text/html')) return false;
  const snippet = (Buffer.isBuffer(body)
    ? body.toString('utf-8', 0, Math.min(body.length, 4096))
    : String(body).slice(0, 4096)
  ).toLowerCase();
  return WAF_MARKERS.some((m) => snippet.includes(m));
}

const escHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Error page shown inside the review frame. It also tells the app
// (MARKUP_BLOCKED) so it can turn off commenting and offer alternatives.
function proxyErrorPage({ kind, domain, title, message }) {
  const payload = JSON.stringify({ type: 'MARKUP_BLOCKED', kind, domain: String(domain || '') }).replace(/</g, '\\u003c');
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>${escHtml(title)}</title>
<style>
  body { font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    display: flex; align-items: center; justify-content: center; min-height: 100vh;
    margin: 0; background: #f8fafc; color: #334155; }
  .card { text-align: center; max-width: 480px; padding: 2.5rem 2rem; }
  h1 { font-size: 1.2rem; margin: 0 0 0.5rem; color: #0f172a; }
  p { color: #64748b; font-size: 0.95rem; line-height: 1.6; margin: 0.25rem 0; }
  code { background: #e2e8f0; padding: 2px 8px; border-radius: 4px; font-size: 0.85rem; }
</style></head>
<body><div class="card">
  <h1>${escHtml(title)}</h1>
  <p><code>${escHtml(domain)}</code></p>
  <p>${escHtml(message)}</p>
</div>
<script>try { parent.postMessage(${payload}, '*'); } catch (e) {}</script>
</body></html>`;
}

function sendContentAwareError(req, res, url, domain, reason) {
  const lowerUrl = url.toLowerCase();
  const accept = (req.headers.accept || '').toLowerCase();

  // Remove X-Frame-Options so error pages render in iframe
  res.removeHeader('X-Frame-Options');

  // Image requests → transparent pixel
  if (/\.(png|jpg|jpeg|gif|webp|svg|ico|bmp|avif)(\?|$)/.test(lowerUrl) ||
      (accept.includes('image/') && !accept.includes('text/html'))) {
    res.setHeader('Content-Type', 'image/png');
    return res.status(502).send(TRANSPARENT_PIXEL);
  }

  // CSS requests → empty stylesheet
  if (/\.css(\?|$)/.test(lowerUrl) || accept.includes('text/css')) {
    res.setHeader('Content-Type', 'text/css');
    return res.status(502).send(`/* proxy error: ${domain} unreachable */`);
  }

  // JS requests → empty script
  if (/\.(js|mjs)(\?|$)/.test(lowerUrl) || accept.includes('application/javascript') || accept.includes('text/javascript')) {
    res.setHeader('Content-Type', 'application/javascript');
    return res.status(502).send(`/* proxy error: ${domain} unreachable */`);
  }

  // Font requests → 404 empty body
  if (/\.(woff2?|ttf|otf|eot)(\?|$)/.test(lowerUrl) || accept.includes('font/')) {
    return res.status(404).send('');
  }

  // Default: styled HTML error page (for document/page requests)
  const errorHtml = proxyErrorPage({ kind: 'unreachable', domain, title: 'Unable to load site', message: reason });
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  return res.status(502).send(errorHtml);
}

function sendBlockedError(req, res, url, domain) {
  res.removeHeader('X-Frame-Options');
  const errorHtml = proxyErrorPage({
    kind: 'blocked',
    domain,
    title: 'This site can\u2019t be loaded',
    message: 'This website uses firewall protection (Cloudflare, Akamai, etc.) that blocks automated access, so it can\u2019t be shown for review here.',
  });
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  return res.status(502).send(errorHtml);
}

// Shared response processing: rewrite HTML/CSS/JS and forward headers
// The __markup_proxy_ctx cookie set with the last proxied page (or {}).
function proxyContext(req) {
  try {
    return (req.cookies && req.cookies.__markup_proxy_ctx && JSON.parse(req.cookies.__markup_proxy_ctx)) || {};
  } catch {
    return {};
  }
}

// The project proxy token for this request: from the URL, else the one kept in
// the context cookie for the same project (links inside a page carry none).
function proxyTokenFor(req, projectId) {
  if (req.query.token) return req.query.token;
  const ctx = proxyContext(req);
  return ctx.projectId === projectId && ctx.token ? ctx.token : '';
}

async function processResponse(req, res, response, url, projectId, serverBase, workerBase) {
  // CORS: allow cross-origin access for fonts/assets loaded from Worker-served CSS
  res.setHeader('Access-Control-Allow-Origin', '*');
  // Behave like the site: our global nosniff (helmet) would block scripts a site
  // serves as text/plain, which browsers run on the real site. The site's own
  // nosniff header, if any, is copied back below with its other headers.
  res.removeHeader('X-Content-Type-Options');

  // Origins that throttle the Worker: rewrite this response's sub-resources to Express
  if (workerBase && (isRelayBypassDomain(url) || isRelayThrottlingOrigin(response.headers))) {
    markRelayBypass(url, 'origin throttles relay');
    workerBase = null;
  }

  const contentType = (response.headers["content-type"] || "").toLowerCase();

  // Rewrite upstream Set-Cookie headers so browser stores them for localhost
  const upstreamSetCookies = response.headers['set-cookie'];
  if (upstreamSetCookies) {
    const setCookies = (Array.isArray(upstreamSetCookies) ? upstreamSetCookies : [upstreamSetCookies])
      // Never let the proxied site set or overwrite our own cookies (session, CSRF, proxy ctx)
      .filter(c => !/^\s*(markup_|__markup_)/i.test(c));
    // Served under /api/proxy on our host: drop Domain/Secure/SameSite and widen
    // Path so the cookie is sent back with every proxied request. Every reviewed
    // site shares this host, so the name gets the site's prefix: the cookie is
    // only ever forwarded back to the same site (see the direct fetch below).
    let prefix = null;
    try { prefix = siteCookiePrefix(new URL(url).hostname); } catch {}
    const rewritten = (prefix ? setCookies : []).map(c =>
      prefix + c.replace(/^\s+/, '').replace(/;\s*Domain=[^;]*/gi, '')
       .replace(/;\s*Secure/gi, '')
       .replace(/;\s*SameSite=[^;]*/gi, '')
       .replace(/;\s*Path=[^;]*/gi, '')
      + '; Path=/; SameSite=Lax'
    );
    if (rewritten.length) res.setHeader('Set-Cookie', rewritten);
  }

  // Page and form redirects (e.g. login: POST /login -> 302 /dashboard) go back
  // to the browser, rewritten into the proxy, so the cookies set above are
  // stored and the page loads at its real address. The target is checked by
  // the SSRF guard when the browser requests it.
  const location = response.headers.location;
  if (response.status >= 300 && response.status < 400 && location) {
    let target = null;
    try { target = new URL(location, url); } catch {}
    if (target && (target.protocol === 'http:' || target.protocol === 'https:')) {
      let proxied = `/api/proxy?url=${encodeURIComponent(target.href)}&projectId=${encodeURIComponent(projectId)}`;
      const token = proxyTokenFor(req, projectId);
      if (token) proxied += `&token=${encodeURIComponent(token)}`;
      if (req.query.guest === 'true' || proxyContext(req).guest === true) proxied += '&guest=true';
      res.setHeader('Cache-Control', 'no-store');
      return res.redirect(response.status, proxied);
    }
  }

  const headersToSkip = new Set([
    "x-frame-options", "content-security-policy", "content-security-policy-report-only",
    "content-length", "content-encoding", "transfer-encoding", "connection",
    "keep-alive", "strict-transport-security", "set-cookie",
    "cache-control", "expires", "pragma",
    // A reviewed site must never widen a service worker's scope on the API
    // origin or wipe its storage
    "service-worker-allowed", "clear-site-data",
    // Keep our no-referrer policy: the proxied URL carries the project proxy token
    "referrer-policy",
    // These would apply to the whole API origin, not to the reviewed site:
    // error reporting to the site's server, other hosts for our address, and
    // which sites may read or embed the response
    "nel", "report-to", "reporting-endpoints", "alt-svc", "set-cookie2",
    "cross-origin-opener-policy", "cross-origin-opener-policy-report-only",
    "cross-origin-embedder-policy", "cross-origin-embedder-policy-report-only",
    "cross-origin-resource-policy", "origin-agent-cluster",
    "access-control-allow-origin", "access-control-allow-credentials",
  ]);
  Object.entries(response.headers).forEach(([key, value]) => {
    if (!headersToSkip.has(key.toLowerCase())) {
      try { res.setHeader(key, value); } catch {}
    }
  });

  // --- Cache-Control headers based on content type ---
  if (contentType.includes("text/html")) {
    res.setHeader('Cache-Control', 'no-cache');
  } else if (contentType.includes("text/css") || contentType.includes("javascript")) {
    res.setHeader('Cache-Control', 'public, max-age=3600');
  } else if (/image\/|font\/|application\/font|application\/x-font|audio\/|video\//.test(contentType) ||
             /\.(woff2?|ttf|otf|eot|png|jpe?g|gif|webp|svg|ico|avif|bmp|mp4|webm)(\?|$)/i.test(url)) {
    res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
  }

  const isGetRequest = req.method === 'GET';

  // Fetched with the reviewer's sign-in on that site: nobody else may get this copy
  const personal = !!res.locals.siteCredentials;
  if (personal && /^public/.test(res.getHeader('Cache-Control') || '')) {
    res.setHeader('Cache-Control', res.getHeader('Cache-Control').replace('public', 'private'));
  }

  // Pass the site's own status through (a 404 or 401 from its API must stay one:
  // site code checks response.ok, and failed requests are captured on pins)
  if (response.status >= 200 && response.status < 600) res.status(response.status);

  // Guest mode is sticky: query param on the initial iframe load, then cookie
  // on every subsequent sub-resource request. The cookie only counts for a
  // request without a signed-in user (proxyAuth sets req.user from a member's
  // token), so a member's own page never turns into a guest page.
  let isGuest = req.query.guest === 'true';
  if (!isGuest && !req.user && req.cookies && req.cookies.__markup_proxy_ctx) {
    try {
      const ctx = JSON.parse(req.cookies.__markup_proxy_ctx);
      if (ctx.guest === true) isGuest = true;
    } catch {}
  }

  if (isGetRequest && contentType.includes("text/html")) {
    try {
      const pageOrigin = new URL(url).origin;
      const ctxPayload = { origin: pageOrigin, projectId, token: proxyTokenFor(req, projectId) };
      if (isGuest) ctxPayload.guest = true;
      res.cookie('__markup_proxy_ctx', JSON.stringify(ctxPayload), { httpOnly: true, sameSite: 'lax', secure: SECURE_COOKIES, maxAge: 24 * 60 * 60 * 1000 });
    } catch {}
    const html = response.data.toString("utf-8");
    let rewritten = rewriteHtml(html, url, projectId, serverBase, workerBase, isGuest);
    rewritten = injectScript(rewritten, url, projectId, serverBase, workerBase, isGuest);
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.send(rewritten);
  }

  const isCssUrl = /\.css(\?|$)/i.test(url);
  if (isGetRequest && (contentType.includes("text/css") || (isCssUrl && !contentType.includes("javascript") && !contentType.includes("text/html")))) {
    const cacheKey = `css:${url}:${projectId}:${serverBase}:${workerBase || ''}:${isGuest ? 'g' : 'u'}`;
    const cached = personal ? null : rewriteCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < REWRITE_CACHE_TTL) {
      res.setHeader("Content-Type", "text/css; charset=utf-8");
      return res.send(cached.value);
    }
    const css = response.data.toString("utf-8");
    const rewritten = rewriteCssUrls(css, url, projectId, serverBase, workerBase, isGuest);
    if (response.status < 300 && !personal) rewriteCacheSet(cacheKey, rewritten);
    res.setHeader("Content-Type", "text/css; charset=utf-8");
    return res.send(rewritten);
  }

  if (isGetRequest && (contentType.includes("javascript") || contentType.includes("text/javascript") ||
      contentType.includes("application/x-javascript"))) {
    const cacheKey = `js:${url}:${projectId}:${serverBase}:${workerBase || ''}:${isGuest ? 'g' : 'u'}`;
    const cached = personal ? null : rewriteCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < REWRITE_CACHE_TTL) {
      res.setHeader("Content-Type", contentType);
      return res.send(cached.value);
    }
    const js = response.data.toString("utf-8");
    const rewritten = rewriteJsUrls(js, url, projectId, serverBase, workerBase, isGuest);
    if (response.status < 300 && !personal) rewriteCacheSet(cacheKey, rewritten);
    res.setHeader("Content-Type", contentType);
    return res.send(rewritten);
  }

  res.setHeader("Content-Type", contentType);
  return res.send(response.data);
}

// Same reviewed site as the project (siteKey keeps platform subdomains apart)
function onProjectSite(url, project) {
  try {
    return !!project.websiteUrl && siteKey(new URL(url).hostname) === siteKey(new URL(project.websiteUrl).hostname);
  } catch {
    return false;
  }
}

// Guest (share link) proxy requests: the project's own site, or a request the
// browser marks as coming from a proxied page. Without Sec-Fetch-Site (not a
// current browser) only asset GETs may leave the site.
function guestRequestAllowed(req, url, project) {
  if (onProjectSite(url, project)) return true;
  const site = String(req.headers['sec-fetch-site'] || '').toLowerCase();
  if (site === 'same-origin') return true;
  if (site) return false;
  if (req.method !== 'GET' && req.method !== 'HEAD') return false;
  const accept = String(req.headers.accept || '').toLowerCase();
  return !accept.includes('text/html');
}

// Try secondary fallback proxies for a blocked/failed domain.
// Returns a raw axios response object (caller must call processResponse), or null.
// Skips CF Worker relay since it's already the primary path in proxyPage().
async function tryFallback(url) {
  // Fallback 1: Outbound HTTP proxy (if configured)
  if (proxyAgent) {
    try {
      const proxyResp = await axios({
        method: 'GET', url, responseType: 'arraybuffer', timeout: 30000,
        maxContentLength: PROXY_MAX_BYTES,
        httpsAgent: proxyAgent, httpAgent: proxyAgent,
        // The outbound proxy resolves DNS itself, so the SSRF lookup can't run:
        // follow no redirects (a site could bounce us to an internal address)
        maxRedirects: 0,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        },
        validateStatus: () => true,
      });
      if (!isBlockedResponse(proxyResp.status, proxyResp.headers['content-type'], proxyResp.data)) {
        fallbackDomains.set(getDomain(url), Date.now());
        return proxyResp;
      }
      console.log(`Outbound proxy also blocked for ${url} (HTTP ${proxyResp.status})`);
    } catch (proxyErr) {
      console.error(`Outbound proxy failed for ${url}: ${proxyErr.message}`);
    }
  }

  return null;
}

exports.proxyPage = asyncHandler(async (req, res) => {
  // Handle CORS preflight for cross-origin font/asset requests
  if (req.method === 'OPTIONS') {
    res.removeHeader('X-Frame-Options');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS, POST, PUT, DELETE');
    res.setHeader('Access-Control-Allow-Headers', '*');
    return res.status(204).send('');
  }

  const { url, projectId } = req.query;

  if (!url || !projectId) {
    return res
      .status(400)
      .json({ message: "url and projectId query params are required" });
  }

  if (!require('mongoose').isValidObjectId(projectId)) {
    return res.status(404).json({ message: "Project not found" });
  }

  // SSRF guard: only public http(s) destinations may be proxied
  if (!(await isPublicUrl(url))) {
    return res.status(403).json({ message: "This address cannot be loaded through the proxy" });
  }

  // Verify project exists (cache-first to avoid DB lookup on every sub-resource)
  let project = getCachedProject(projectId);
  if (!project) {
    project = await Project.findById(projectId);
    if (!project) {
      return res.status(404).json({ message: "Project not found" });
    }
    projectCache.set(projectId, { project, timestamp: Date.now() });
  }

  // Unauthenticated (guest) proxy requests: verify the project has an active share link.
  // Keyed on req.user (set by proxyAuth) rather than the query/cookie flag, so a
  // forged guest cookie can't skip this check.
  const isGuestRequest = req.query.guest === 'true' || !req.user;
  if (isGuestRequest) {
    // Its own review link. The cached copy can be up to a minute old (and is
    // per worker process), so check the database before refusing: a link
    // that was just created or turned back on works at once.
    let shared = await isProjectShared(project);
    if (!shared && getCachedProject(projectId)) {
      const fresh = await Project.findById(projectId);
      if (fresh) {
        project = fresh;
        projectCache.set(projectId, { project, timestamp: Date.now() });
        shared = await isProjectShared(project);
      }
    }
    if (!shared) {
      return res.status(403).json({ message: 'Sharing is not enabled for this project' });
    }
    // A share link opens the project's own site. Other sites load only from
    // inside a proxied page (its links, embeds and forms are same-origin
    // requests); a request that starts elsewhere (a link in an email, another
    // site, a script outside the browser) may not use the link as a proxy
    if (!guestRequestAllowed(req, url, project)) {
      return res.status(403).json({ message: 'This address is not part of the shared project' });
    }
  }

  // Remove X-Frame-Options set by Helmet so iframe can display proxy content
  res.removeHeader('X-Frame-Options');

  const serverBase = `${req.protocol}://${req.get('host')}`;
  // CF Worker for sub-resources (null = all through Express, also while the relay is down)
  const workerBase = (FALLBACK_RELAY_URL && !relayIsDown()) ? FALLBACK_RELAY_URL : null;

  // Early exit: if this domain recently failed completely, skip the request
  const cachedFailure = getFailedDomain(url);
  if (cachedFailure) {
    const domain = getDomain(url) || url;
    return sendContentAwareError(req, res, url, domain, cachedFailure.message);
  }

  // Early exit: if this domain is known to be WAF-blocked, skip the full chain
  if (getBlockedDomain(url)) {
    const domain = getDomain(url) || url;
    return sendBlockedError(req, res, url, domain);
  }

  // Determine if this is a page request (vs sub-resource like CSS/JS/image)
  // WAF block detection only runs for page requests to avoid false positives
  const accept = (req.headers.accept || '').toLowerCase();
  const isPageRequest = accept.includes('text/html') ||
    /\/$/.test(new URL(url, 'http://localhost').pathname) ||
    !/\.\w{1,5}(\?|$)/.test(url);

  // The relay can be used for GETs when configured and the origin doesn't throttle it
  const relayAvailable = !!workerBase && req.method === 'GET' && !isRelayBypassDomain(url);
  let relayTried = false;
  let workerBlocked = false;

  // Origins known to block our server go through the relay first
  if (relayAvailable && needsRelay(url)) {
    const relayed = await fetchViaRelay(url, isPageRequest);
    if (relayed.ok) return processResponse(req, res, relayed.resp, url, projectId, serverBase, workerBase);
    relayTried = true;
    workerBlocked = relayed.blocked;
  }

  // Assets of a page fetched directly are proxied through this server too;
  // pages that needed the relay keep their assets on the relay.
  const assetBase = () => (needsRelay(url) ? workerBase : null);

  // --- Direct connection (primary path) ---
  try {
    const axiosConfig = {
      method: req.method,
      url: url,
      responseType: "arraybuffer",
      maxContentLength: PROXY_MAX_BYTES,
      maxBodyLength: PROXY_MAX_BYTES,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.5",
      },
      // Pages and form posts: redirects go back to the browser (processResponse)
      maxRedirects: isPageRequest || req.method !== 'GET' ? 0 : 5,
      beforeRedirect,
      timeout: 10000,
      validateStatus: () => true,
      httpAgent: directHttpAgent,
      httpsAgent: directHttpsAgent,
    };

    // Forward only this site's own cookies (stored under its prefix, see
    // processResponse and the page's cookie script); never our own or another
    // reviewed site's
    let cookiePrefix = null;
    try { cookiePrefix = siteCookiePrefix(new URL(url).hostname); } catch {}
    const upstreamCookies = cookiePrefix ? Object.entries(req.cookies || {})
      .filter(([name]) => name.startsWith(cookiePrefix) && name.length > cookiePrefix.length)
      .map(([name, value]) => `${name.slice(cookiePrefix.length)}=${encodeURIComponent(value)}`)
      .join('; ') : '';
    if (upstreamCookies) {
      axiosConfig.headers['Cookie'] = upstreamCookies;
    }

    // Forward Authorization header from proxied app's requests
    if (req.headers['authorization']) {
      axiosConfig.headers['Authorization'] = req.headers['authorization'];
    }

    // Check for mirrored localStorage auth tokens. The injected script names
    // them __markup_ls_<site>__<key>: a token is only ever sent back to the
    // site that stored it, never to another reviewed site.
    if (!axiosConfig.headers['Authorization']) {
      let lsPrefix = null;
      try { lsPrefix = `__markup_ls_${siteKey(new URL(url).hostname)}__`; } catch {}
      const lsAuth = lsPrefix && Object.entries(req.cookies || {})
        .find(([name]) => name.startsWith(lsPrefix) && /token|auth|jwt|access/i.test(name.slice(lsPrefix.length)));
      if (lsAuth) {
        axiosConfig.headers['Authorization'] = 'Bearer ' + lsAuth[1];
      }
    }

    res.locals.siteCredentials = !!(axiosConfig.headers['Cookie'] || axiosConfig.headers['Authorization']);

    // Forward raw body for non-GET/HEAD requests (body is a Buffer from express.raw())
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.body && req.body.length > 0) {
      axiosConfig.data = req.body;
      if (req.headers['content-type']) {
        axiosConfig.headers['Content-Type'] = req.headers['content-type'];
      }
    }

    let response;
    try {
      response = await axios(axiosConfig);
    } catch (err) {
      // A kept-alive connection the site had just closed: retry a GET once on a new one
      if (err.code !== 'ECONNRESET' || req.method !== 'GET') throw err;
      response = await axios(axiosConfig);
    }

    const pageBlocked = isPageRequest && isBlockedResponse(response.status, response.headers['content-type'], response.data);
    const assetRefused = !isPageRequest && ASSET_RETRY_STATUSES.has(response.status);

    // The origin refuses this server: retry through the relay and remember the domain
    if ((pageBlocked || assetRefused) && relayAvailable && !relayTried) {
      const relayed = await fetchViaRelay(url, isPageRequest);
      relayTried = true;
      if (relayed.ok) {
        markNeedsRelay(url, pageBlocked ? 'direct blocked' : `direct HTTP ${response.status}`);
        return processResponse(req, res, relayed.resp, url, projectId, serverBase, workerBase);
      }
      workerBlocked = relayed.blocked;
    }

    // Check if the direct response is also WAF-blocked
    if (pageBlocked) {
      console.log(`Direct response also blocked by WAF for ${url} (HTTP ${response.status}), trying fallbacks...`);
      const fallbackResp = await tryFallback(url);
      if (fallbackResp) {
        return processResponse(req, res, fallbackResp, url, projectId, serverBase, workerBase);
      }
      // All methods blocked — cache domain and show error
      const domain = getDomain(url) || url;
      blockedDomains.set(domain, Date.now());
      return sendBlockedError(req, res, url, domain);
    }

    return processResponse(req, res, response, url, projectId, serverBase, assetBase());
  } catch (err) {
    console.log(`Direct proxy failed: code=${err.code} msg=${err.message} url=${url}`);

    // Timeouts / resets can be an IP block: retry through the relay
    if (relayAvailable && !relayTried && !NO_RELAY_ERRORS.has(err.code)) {
      const relayed = await fetchViaRelay(url, isPageRequest);
      relayTried = true;
      if (relayed.ok) {
        markNeedsRelay(url, `direct ${err.code || 'error'}`);
        return processResponse(req, res, relayed.resp, url, projectId, serverBase, workerBase);
      }
      workerBlocked = relayed.blocked;
    }

    // If worker was also blocked and direct threw a network error, try remaining fallbacks
    if (workerBlocked) {
      const fallbackResp = await tryFallback(url);
      if (fallbackResp) {
        return processResponse(req, res, fallbackResp, url, projectId, serverBase, workerBase);
      }
      const domain = getDomain(url) || url;
      blockedDomains.set(domain, Date.now());
      return sendBlockedError(req, res, url, domain);
    }

    const domain = getDomain(url) || url;
    const domainErrors = ['ENOTFOUND', 'ETIMEDOUT', 'ECONNREFUSED', 'ECONNRESET', 'ERR_TLS_CERT_ALTNAME_INVALID'];

    if (domainErrors.includes(err.code) && getDomain(url)) {
      const alreadyCached = failedDomains.has(getDomain(url));
      failedDomains.set(getDomain(url), {
        timestamp: Date.now(),
        errorCode: err.code,
        message: errorMessages[err.code] || err.message,
      });
      if (!alreadyCached) {
        console.error(`Proxy error for domain ${domain} (${err.code}): ${err.message}`);
      }
    } else {
      console.error(`Proxy error for ${url}: ${err.message}`);
    }

    const reason = errorMessages[err.code] || `Could not load the page (${err.message}).`;
    return sendContentAwareError(req, res, url, domain, reason);
  }
});
