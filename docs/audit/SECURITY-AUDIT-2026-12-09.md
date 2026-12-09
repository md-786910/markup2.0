# Kommently: functional verification and security audit

**Date:** 9 December 2026
**Branch audited:** `blog-implementation` (working tree, incl. uncommitted changes)
**Scope:** `server/`, `client/`, `admin/`, `website/`, `cloudflare-relay/`, `deploy/` (Docker, nginx, backups)
**Rule followed:** read-only. No application code, configuration or data was changed during the audit. Tests ran against throwaway databases in separate containers, which were deleted afterwards.

---

## 1. Summary

The product is in good shape. All automated feature tests pass (about 830 checks across 13 suites), every app builds for production, and no secrets are committed. Tenant isolation, payments, admin roles, two-step sign-in, uploads and the SSRF guard held up under review: **no cross-organization data access, privilege escalation or payment bypass was found.**

The real risks sit in a few places:

| Severity | Count | Main themes |
|---|---|---|
| Critical | 0 | |
| High | 1 | All reviewed sites share one browser origin (the API host): one reviewed page can use another site's logins |
| Medium | 10 | Website proxy and relay abuse, revocation gaps, HTML injection in notification emails, a paid feature enforced only in the UI, account lockout, server dependencies with known DoS bugs, an uncommitted Docker change that would deploy dev mode |
| Low | 22 | Hardening, account enumeration, race conditions on plan limits, nginx/CSP details, backups |
| Info | 18 | Design notes and defence in depth |

**Fix first (before wider launch):** H1 (interim steps), M1, M2, M3, M4, M9 (do not commit the override), M10 (non-major socket.io/ws updates).

---

## 2. What was tested and how

### 2.1 Automated feature tests (server)

Run in an isolated container against a throwaway MongoDB and Redis (no access to dev data), with mailers stubbed by the suites.

| Suite | What it covers | Result |
|---|---|---|
| `test/smoke.js` (with Redis) | Tenancy, roles, guest links, proxy SSRF, billing, trials, limits, GDPR, integrations, invitations, sessions, admin roles | **433 passed, 0 failed** |
| `test/fileStorage.js` | Local + Cloudinary storage (stubbed) | **43 passed** (20 + 23) |
| `test/proxyPassthrough.js` | Status pass-through, pin capture, token scrubbing | **21 passed** |
| `test/emailLinks.js live` | Every email link targets real routes (live URLs) | **48 passed** |
| `test/emailLinks.js local` | Same, local URLs | **48 passed** |
| `test/blog.js` | Blog admin + public API, visibility, SEO | **72 passed** |
| `test/globalTrialSettings.js` | Admin trial settings | **15 passed** |
| `test/phase3DeveloperReports.js` | Console errors / failed requests on pins | **36 passed** |
| `test/phase4Deadlines.js` | Feedback deadlines | **12 passed** |
| `test/phase5Health.js` | Health/alerts | **26 passed** |
| `test/phase6Revenue.js` | Revenue reporting | **30 passed** |
| `test/phase7Hardening.js` | Security hardening checks | **17 passed** |
| `test/phase8Workflow.js` | Task board, assignees, guest sanitising | **26 passed** (first run stopped because the throwaway DB container exited; the rerun passed fully) |

Note: `blog.js` logs `fetch failed` for the website template, which is expected without the website at `SITE_URL`; all checks pass.

### 2.2 Production builds

| App | Result |
|---|---|
| client | Compiled. Only warnings: missing source maps inside the `browser-common` package (harmless). |
| admin | Compiled successfully. |
| website | Compiled successfully. |

### 2.3 Dependency audit (`npm audit --omit=dev`)

| App | Critical | High | Moderate | Low | Real runtime exposure |
|---|---|---|---|---|---|
| server | 0 | 5 | 3 | 1 | **Yes:** see M10 |
| client | 2 | 22 | 42 | 6 | Mostly build tooling (react-scripts); runtime: DOMPurify, socket.io-client, react-router, quill (see L22) |
| admin | 2 | 16 | 40 | 6 | Build tooling only (react-scripts), plus quill |
| website | 2 | 16 | 40 | 4 | Build tooling only (react-scripts) |
| cloudflare-relay | (no lockfile) | | | | Relay source is git-ignored (I14) |

The "critical" entries in the frontends (`cross-spawn`, `websocket-driver`) belong to the CRA build/dev server and do not ship to browsers.

### 2.4 Code review

Five independent read-only reviews, each covering one area. Every High/Medium finding below was re-checked in the code before inclusion:

1. Authentication, sessions, admin sign-in, two-step sign-in, rate limits
2. Multi-tenancy, authorization, IDOR, guest links, sockets, live sync
3. Website proxy, SSRF, Cloudflare relay, uploads, file storage
4. Billing and payments, plan limits, admin API, blog, support, integrations, email templates
5. Frontends (XSS, tokens, postMessage), nginx, Docker, backups, secrets in git

### 2.5 Not covered (needs separate testing)

- The live server itself (TLS listeners added by certbot, the real `.env`, whether `RELAY_SECRET` is set on the worker, firewall).
- Manual click-through of every screen in a browser, load/stress testing, and email rendering in real mail clients.
- Findings marked "Needs runtime test" were confirmed in code but not exploited live.

---

## 3. Findings

Each finding lists: severity, confidence, location, the problem, a concrete scenario, and the recommended fix.

### HIGH

#### H1. Every reviewed site runs on the same origin, so one reviewed page can use another site's logins
- **Confidence:** Confirmed in code (this is the structural issue already listed under "Known issues" in `CLAUDE.md`; the audit shows a concrete abuse path).
- **Where:** `server/controllers/proxy.controller.js:745-774` (site cookies and `__markup_ls_` tokens are chosen by the *target* URL, not by the page making the request); `:562-574` (`guestRequestAllowed` trusts `Sec-Fetch-Site: same-origin`); `server/utils/proxyRewriter.js:1708` (`window.__markupRawCookie` exposed to page scripts).
- **Problem:** All proxied sites execute as JavaScript on `api.<domain>`. The browser attaches every stored `__mkc_*` site cookie to any same-origin request, and the server forwards the cookies that belong to whichever URL is requested. The `document.cookie` wrapper and localStorage mirroring are only conventions that page scripts can bypass.
- **Scenario:** An attacker starts a free trial, creates a project for `evil.example`, turns on its review link and sends a victim the link. Script on `evil.example` calls `fetch('/api/proxy?url=https://client-staging.example/account&projectId=<its project>&guest=true')`. That request is same-origin, so the victim's saved login cookies for `client-staging.example` (from an earlier review session) are sent upstream, and the attacker's script reads the response. Any third-party script (ads, analytics) on any reviewed site has the same reach. Page scripts can also read other sites' mirrored tokens from `localStorage` and write `__mkc_<othersite>__*` cookies (session fixation).
- **Fix:**
  - *Real fix:* serve each reviewed site from its own sandbox origin on a separate domain (for example `<hash(siteKey)>.review-content.<other-domain>`), so the browser isolates cookies and storage per site.
  - *Interim, small changes:*
    1. In the proxy, forward site cookies and `__markup_ls_` tokens only when the target's siteKey equals the siteKey of the page recorded in the `__markup_proxy_ctx` cookie (or the request is a top-level document navigation).
    2. Stop exposing `__markupRawCookie` on `window` (keep it in a closure).
    3. Refuse `Domain=` attributes in cookie writes from page scripts.
    4. Give site cookies a short lifetime (session cookies only) so stored logins don't persist for weeks.

### MEDIUM

#### M1. HTML injection into notification emails through a comment with an unclosed tag
- **Confidence:** Confirmed in code (rendering in mail clients needs a runtime test).
- **Where:** `server/utils/sanitizeComment.js:5,24-27` (a body without a complete tag is treated as plain text and stored unchanged); `server/utils/mentionHelper.js:155-158` (plain-text branch inserts the text into `<p>` without escaping); output goes into the email `quote` block (`server/utils/email/layout.js`).
- **Scenario:** A member (or a guest on an old comment-enabled link) posts `Please check <a href=https://evil.example/login style=color:#003dff`. There is no `>`, so it is "plain text". In the email, the template's next `>` closes the tag, and the rest of the Kommently-branded email becomes a link to the attacker: a convincing phishing email sent to every project member. `<img src=https://tracker…` works the same way for tracking.
- **Fix:** In `formatCommentForEmail`'s plain-text branch, HTML-escape the text before converting newlines to `<br/>`. Better: always run bodies through the sanitizer (for plain text that means escaping). Escape mention names in step 2 too.

#### M2. The task workflow (paid feature) is enforced only in the UI
- **Confidence:** Confirmed in code.
- **Where:** `server/controllers/pin.controller.js:303-365` (`updatePin` accepts `assignee`, `priority`, `dueAt`, `labels`, `position`, custom `status`); `server/routes/pin.routes.js:21-22` (reorder, update). The only check of `hasTaskWorkflow` is `client/src/components/project/ProjectView.js:599`.
- **Scenario:** A Free organization calls `PATCH /api/projects/:id/pins/:pinId {assignee, priority, dueAt}` or `PATCH …/pins/reorder` directly and uses the Kanban workflow without paying.
- **Also:** `hasTaskWorkflow` is missing from `Organization.limits`, the admin plan editor (`server/controllers/admin.controller.js:705-716`) and the custom-limit keys (`:1163`), so admins can neither switch it per plan nor override it per organization.
- **Fix:** Add a `checkTaskWorkflowLimit` middleware (like the other limit checks) that refuses the workflow fields and the reorder route when the effective limit is false (403 `FEATURE_NOT_AVAILABLE`); add the key to the admin plan editor and custom limits.

#### M3. Anyone can lock a user out of login and password reset (customers and admins)
- **Confidence:** Confirmed in code.
- **Where:** `server/middleware/rateLimiters.js:87-101` (email limiter keyed on the email only); `server/routes/auth.routes.js:245,248,260`; `server/routes/adminAuth.routes.js:273,275`; `server/controllers/auth.controller.js:687-689`.
- **Problem / scenario:** 10 wrong passwords in 15 minutes for an email address blocks *all* logins for that email, including the right password, and one IP is enough to do it. An attacker who repeats this keeps the owner (or an admin; both apps share the `email-login` store) locked out indefinitely. The reset limiter (3/hour) can be exhausted the same way, and each `forgot-password` call overwrites the previous reset token, killing a link the victim already has.
- **Fix:** Key the login limiter on `email + IP`, and keep a much higher email-only ceiling (e.g. 100/hour) against distributed guessing; or use a CAPTCHA or growing delay instead of a hard block. For reset: don't replace a still-valid token issued in the last few minutes, and key on `email + IP`.

#### M4. The Cloudflare relay works as an open proxy for about a day for anyone who has opened a review page
- **Confidence:** Confirmed in code.
- **Where:** `server/utils/relayToken.js:1-30`; `cloudflare-relay/worker.js:41-73,120-133`.
- **Problem:** The relay token is an HMAC over an expiry only (~25 h), not bound to a URL, host, user or project, and it is embedded in rewritten asset URLs (`&rt=`) that every member and guest receives. With it, anyone can fetch any http(s) URL through the worker, which follows redirects and returns HTML with CSP and frame protections removed, `Set-Cookie` kept and `Access-Control-Allow-Origin: *`. Without `RELAY_SECRET` the relay is fully open. Risk: phishing or malware served from your worker domain, quota burn, and suspension of the Cloudflare account.
- **Fix:** Fail closed when `RELAY_SECRET` is missing; sign `relay:<exp>:<target host or URL>` and shorten the lifetime to about 1 hour; refuse `text/html` and non-GET requests in the worker (the server fetches pages itself); drop `Set-Cookie`; add `nosniff`. Check on the live worker that `RELAY_SECRET` is set.

#### M5. The server acts as a general web proxy for any trial user, and guest restrictions can be spoofed
- **Confidence:** Confirmed in code.
- **Where:** `server/controllers/proxy.controller.js:611-675`, `:562-574`.
- **Problem:** Signed-in members aren't limited to their project's site: any URL and any method, with bodies up to 10 MB, leave from the server's IP. For guests, the cross-site check relies on `Sec-Fetch-Site`, which any non-browser client can set (`curl -H 'Sec-Fetch-Site: same-origin'`). Limits are 6000 requests / 10 min per user and 2000 per IP.
- **Scenario:** Free-trial signups use the server to scrape, submit spam forms or attack other sites, damaging the server IP's reputation (and the relay's).
- **Fix:** Allow non-GET requests and HTML documents only for the project's siteKey plus hosts reached by navigation from it (tracked in a signed ctx cookie); lower the rate limits for trial organizations; log and alert on high proxy volume per organization.

#### M6. Response headers are copied by denylist, so a reviewed site can set reporting headers on the API origin
- **Confidence:** Confirmed in code; impact needs a runtime test.
- **Where:** `server/controllers/proxy.controller.js:463-478`.
- **Problem / scenario:** Any upstream header not in the skip list is passed on: `NEL`, `Report-To`, `Reporting-Endpoints`, `Link` (preload), `Origin-Trial`, `Accept-CH`, `Access-Control-Allow-*`. A reviewed site can send `NEL` + `Report-To` pointing at its own server. Chrome then reports request URLs on the API host to the attacker for up to a year, and those URLs can include proxy tokens and share tokens.
- **Fix:** Switch to an allowlist (`content-type`, `content-language`, `last-modified`, `etag`, `vary`, `content-disposition`, `accept-ranges`; `location` already handled separately).

#### M7. Proxy tokens keep working for up to 24 hours after logout, removal from the project, or account deletion
- **Confidence:** Confirmed in code (reported by three reviews).
- **Where:** `server/middleware/proxyAuth.js:35-58`.
- **Problem:** When any `__markup_proxy_ctx` cookie is present, the "sub-resource fast path" checks only the JWT signature and project id: no `sessionToken` comparison and no project-access check. The cookie is unsigned, so a client can simply send `Cookie: __markup_proxy_ctx={}`. A signed-out or removed user, or anyone holding a leaked token (it sits in iframe URLs that page scripts can read), keeps proxy access to that project, including the reviewed site's stored logins, until the token expires. This contradicts the comment in `auth.controller.js:472-476` that logout revokes proxy tokens.
- **Fix:** On the fast path, compare `decoded.sessionToken` against a short-lived (30-60 s) cache of the user's current session token and re-check project access (`resolveAccessAsync`) with the same cache; sign the ctx cookie with an HMAC; consider dropping `sessionToken` from the proxy JWT in favour of a `jti`, and shorten the token lifetime.

#### M8. A project or workspace manager can pull an account that has no organization into their own organization
- **Confidence:** Confirmed in code (reported by two reviews).
- **Where:** `server/controllers/project.controller.js:513-517`; `server/controllers/workspace.controller.js:248-254`.
- **Problem / scenario:** If an existing user has `organization: null` (an unfinished signup without an organization name; `auth.controller.js:388-389`), anyone with manage access on any project can invite that email. The account is attached to the inviter's organization at once, with the inviter's chosen role, without the user accepting anything. At their next login they land in that organization, and its owner/admins see everything they create.
- **Fix:** Never attach existing accounts directly. Create a pending `Invitation` they accept while signed in, or refuse emails of existing accounts that have no organization.

#### M9. The uncommitted `docker-compose.override.yml` would run production in development mode
- **Confidence:** Confirmed (working tree differs from HEAD; every production service is commented out).
- **Where:** `docker-compose.override.yml` (local change); `docker-compose.yml:109,115`.
- **Problem:** If committed and pulled on the server, `docker compose up -d --build` runs the base file's dev setup: `NODE_ENV=development`, `PROXY_ALLOW_PRIVATE=true`, nodemon and CRA dev servers as root with source mounted, and the billing cron off (no renewals, reminders or trial locks). The SSRF guard still holds only because `API_URL` is HTTPS.
- **Fix:** Don't commit this change. For local work, use a separate `docker-compose.override.local.yml` via `COMPOSE_FILE`, or comment services out in a git-ignored file. Make the base file safe by default (move `PROXY_ALLOW_PRIVATE=true` into a dev-only file) and refuse to start when `PROXY_ALLOW_PRIVATE=true` and `API_URL` isn't localhost.

#### M10. Server dependencies with known high-severity bugs
- **Confidence:** Confirmed (`npm audit`).
- **Where:** `server/package-lock.json`.
- **Details:**
  - `engine.io` 6.6.11 / `ws` 8.x / `socket.io-adapter` (via socket.io 4.8.4): denial of service through memory exhaustion and unhandled upgrade errors (GHSA-v775-f652-7rv6, GHSA-c8pq-854x-25q2, GHSA-37g9-w4hg-h9qr). **A fix is available without a major upgrade.** Anyone can open a WebSocket to the API, so this is remotely reachable.
  - `nodemailer` 8.0.11: high advisories (GHSA-p6gq-j5cr-w38f, GHSA-8m3c-c648-2xjj) about the `raw` option and `resolveContent()` bypassing file/URL access restrictions. The app doesn't pass user input into those options (low practical risk), but the fix needs the major upgrade already deferred in `CLAUDE.md`.
  - `geoip-lite` pulls in `ip-address` (high: XSS in HTML helpers and an SSRF-relevant octal parsing quirk), `glob`, `rimraf`; also deferred (major).
  - `minimatch` (low), fix available.
- **Fix:** Update socket.io / engine.io / ws / socket.io-adapter / minimatch within their current major versions now (`npm audit fix` without `--force`), run the test suite, then plan the nodemailer and geoip-lite major upgrades. (Per project rules, these upgrades need your approval.)

### LOW

| ID | Finding | Where | Fix |
|---|---|---|---|
| L1 | **Account enumeration:** signup, `validate-email` and `send-otp` say "This email already has a Kommently account" without proof of owning the inbox; only the per-IP limit slows bulk harvesting. | `server/controllers/auth.controller.js:201-204, 841-846, 869-872` | Always answer `{sent:true}` for send-otp and email "you already have an account"; check existence only after OTP. |
| L2 | **forgot-password reveals accounts by timing and a 500:** existing users wait for SMTP (up to 10 s) and get a 500 if it fails; unknown emails answer instantly. The admin version already avoids this. | `auth.controller.js:693-703` | Send without awaiting (or via the email queue) and always return the same 200. |
| L3 | **Email change** keeps old reset links valid, doesn't rotate the session and doesn't notify the old address. | `auth.controller.js:510-536` | Clear reset fields, rotate `sessionToken` (return a new token), email the old address. |
| L4 | **TLS certificates not verified** on direct upstream proxy requests (`rejectUnauthorized: false`): logins typed into reviewed pages could be intercepted on the network path. | `proxy.controller.js:51` | Verify by default; show the certificate-error page, with an explicit per-project opt-in for broken certificates. |
| L5 | **Race conditions on plan count limits:** limits are counted, then created separately, so parallel requests can exceed `maxProjects`, `maxWorkspaces`, `maxMembers`, `maxGuests`. (Storage is reserved atomically and is fine.) | `server/middleware/orgLimits.js:45-58, 124-156` | Reserve atomically (counter on Organization with a capped `findOneAndUpdate`, like `reserveStorage`) or re-count after insert and roll back. |
| L6 | **Blog render bug with `$` patterns:** `String.replace` with a string interprets `` $` ``, `$'`, `$&`; a post containing them (e.g. about regex or shell) splices template HTML into escaped attributes and the JSON data, breaking the page and possibly attributes. Needs a blog admin. | `server/utils/blog/renderPage.js:212-213` | Use function replacements: `.replace('</head>', () => …)`. |
| L7 | **A leaked review link can't be rotated:** turning a link off and on reuses the same token. | `project.controller.js:817-835` | Add "Reset link" (new random token); consider a new token whenever a link is re-enabled. |
| L8 | **External reviewers' emails visible to view-level and org-guest users** via project activity, the `comment:created` socket event and member pin/comment lists. | `project.controller.js:771`; `server/utils/activityLogger.js:64`; `server/controllers/guest.controller.js:445` | Strip guest emails unless the viewer manages the project; emit guest comments without email to the `:guests` room. |
| L9 | **Admins can demote or permanently delete other admins** (deletion can't be undone). | `workspace.controller.js:388`, `updateOrgRole`; `project.controller.js:602` | Only the owner may change or remove an admin. |
| L10 | **Review-link password sent in the query string** (`GET /api/guest/:token?password=`): ends up in nginx logs, browser history, Sentry breadcrumbs. | `guest.controller.js:124` | `POST /api/guest/:token/unlock` with the password in the body. |
| L11 | **PayPal webhook has no rate limit** and costs two PayPal API calls per request; junk requests can exhaust the PayPal API quota. | `server/app.js:103-106`; `server/payments/paypalProvider.js:176-244` | Small rate limiter on webhook routes; cache the OAuth token until expiry. |
| L12 | **Old or voided checkout orders stay payable at their old price** (settlement accepts `void` invoices; Razorpay orders don't expire). | `billing.controller.js:146-149`; `server/payments/settleInvoice.js:247` | Refuse to settle voided invoices older than N days (refund instead) or give orders an expiry. |
| L13 | **Image/PDF decompression bombs** when generating document thumbnails: no pixel limit on images, pdf.js runs in the main process without a timeout. | `server/utils/documentThumbnail.js:33-56`; `project.controller.js:168-173` | Read image dimensions first (reject > ~50 MP); run thumbnailing in a worker thread with timeout and memory cap. |
| L14 | **Personalised CSS/JS cached across members:** the rewrite cache key ignores the forwarded cookies/Authorization, and responses are marked `Cache-Control: public`. | `proxy.controller.js:484, 524, 539` | Don't cache when cookies/auth were forwarded or upstream sends `Vary: Cookie` / `private`. |
| L15 | **Type confusion gives 500s instead of 400s:** string methods on body fields without type checks (`email.toLowerCase()`, `name.trim()`, bcrypt on non-strings); multipart bodies bypass `mongoSanitize` (no exploitable query found, but objects reach handlers). Pollutes Sentry and error-spike alerts. | `auth.controller.js:503-511, 523, 674, 841, 863, 925, 1099, 1103`; `server/app.js:130`; `/api/integrations/:id`, `/billing/invoices/:id/pdf` | Check `typeof === 'string'` and lengths at the top of handlers; run the sanitizer after multer; validate ObjectIds. |
| L16 | **Password policy:** length only, no maximum (bcrypt silently ignores bytes after 72); `User.name` has no `maxlength`. | `server/utils/passwordPolicy.js:7-16`; `server/models/User.js:5` | Cap at 72 bytes; optional breached-password check; add `maxlength`. |
| L17 | **API is the default nginx server** and the proxy builds absolute links from the `Host` header; requests with any Host reach Express. Not exploitable today (cache keys include it). | `deploy/nginx/kommently.conf:53-56`; `proxy.controller.js:680` | Add a `default_server` that returns 444 / rejects TLS handshakes; build links from `URLS.api`. |
| L18 | **App CSP allows wildcard script hosts** (`*.paypal.com`, `*.paypalobjects.com`, `*.posthog.com`), possible CSP-bypass gadgets. JWTs are in localStorage, so any XSS would mean account takeover. | `kommently.conf:117`; `client/src/contexts/AuthContext.js:47,54,73` | Pin `script-src` to exact hosts. |
| L19 | **Google Analytics cookies likely set on `.kommently.info`**, so they also reach `api.kommently.info`, where reviewed third-party pages run (needs runtime check). | `website/src/utils/cookieConsent.js:73-77` | `gtag('config', id, { cookie_domain: 'kommently.info' })` or `'none'`. |
| L20 | **Server-rendered `/blog` routes skip nginx's API rate limit.** | `kommently.conf:207-242` | Add `limit_req` to both blog locations. |
| L21 | **Backups:** stored on the same host as the data; Mongo root password in the container environment and the `mongodump --uri` command line; `openssl enc -aes-256-cbc` is unauthenticated; Redis password on the command line. | `docker-compose.yml:65, 79-93`; `deploy/backup/backup-loop.sh:17,35` | Off-site copies; dedicated `backup`-role user via a config file; authenticated encryption (age/gpg or HMAC); Redis password via config file or Docker secret. |
| L22 | **Frontend runtime packages outdated:** DOMPurify 3.4.17 (advisory affects `SAFE_FOR_TEMPLATES`, which the app doesn't use), `socket.io-client`/`ws`, `react-router` (SSR/turbo-stream advisories, not used here), `quill` (HTML export XSS, low). Remaining frontend advisories are CRA build tooling. | `client/package-lock.json`, `admin/package-lock.json` | Update DOMPurify, react-router, socket.io-client within their majors; long term, move off Create React App (unmaintained). |

### INFO (design notes and defence in depth)

| ID | Note | Where |
|---|---|---|
| I1 | Session, proxy, guest-access and unsubscribe JWTs share `JWT_SECRET`; auth rejects only `purpose:'proxy'`; others fail only because they lack `id`. Use an allowlist or one key per purpose. | `server/middleware/auth.js:60` |
| I2 | Unsubscribe tokens never expire. | `server/utils/unsubscribe.js:10` |
| I3 | Customers (incl. owners with billing and deletion rights) have no two-step sign-in option. | |
| I4 | The very first signup on an empty database becomes owner without an OTP (only a fresh-deploy race). | `auth.controller.js:227` |
| I5 | `authLimiter` counts every 4xx under `/api/auth` (incl. expired `/me`), so users behind one NAT can lock each other out. | `rateLimiters.js` |
| I6 | The raw SMTP error message is returned to the client when an invitation email fails. | `project.controller.js:596` |
| I7 | With `OUTBOUND_PROXY` set, DNS rebinding between the check and the outbound proxy's own lookup is possible. | `proxy.controller.js:581-609` |
| I8 | Guests see internal mention markup (`@[Name](userId)`) with team members' names and ids. | guest pins/comments |
| I9 | Notification recipients from `Project.members` aren't filtered by organization (not exploitable today). | `server/utils/notifier.js:50-58` |
| I10 | Support agents can read `GET /admin/plans` and `/admin/trial-settings`; `getUserDetail` shows `lastLoginIp`. | admin routes |
| I11 | Action-log gaps: pinning an admin note, ticket replies without a status change; `extendTrial` reason has no length cap. | admin controller |
| I12 | Blog sanitizer allows any `class` on some tags (UI spoofing with site classes); `href.startsWith(URLS.site)` also matches `kommently.info.evil.com` (treated as internal, no `noopener`). Needs a blog admin. | `server/utils/blog/sanitizeBlogHtml.js` |
| I13 | An active Pro organization can buy Starter through checkout and lose its remaining Pro time (no proration); `POST /billing/resume` doesn't check that a paid period exists (harmless today). | `settleInvoice.js:298`; `billing.controller.js:485` |
| I14 | The Cloudflare relay source is git-ignored, so it isn't versioned or reviewed with the rest. | `.gitignore:1` |
| I15 | Trial abuse: every new email gets a new 30-day Pro trial without a card (by design). | `auth.controller.js:32-48` |
| I16 | A reviewed site's own scripts can send fake `MARKUP_*` messages (they run in the same window as the injected script); shape validation is the right mitigation and is in place. | `client/src/hooks/useIframeMessages.js` |
| I17 | Guest proxy access doesn't check the share password (already a known issue); in cluster mode a disabled link keeps working for up to 60 s on other workers. | `proxy.controller.js:651-667` |
| I18 | Frontend build containers run as root and the repo lives under `/root`, which needs `chmod o+x /root` for nginx. | `deploy/docker/spa.Dockerfile` |

---

## 4. Areas checked and found sound

**Authentication and sessions**
- JWT: HS256 pinned, secret length enforced (≥ 32), 7-day expiry, Bearer header only (query tokens ignored, verified by a test).
- One active session per user; `sessionToken` rotated on login, logout, password change and reset; sockets closed on session change and JWT expiry; user and org loaded fresh on each request (immediate revocation).
- Login: dummy bcrypt for unknown emails and a single error message. Password reset: 32-byte token stored as SHA-256, 1 h expiry (admins 30 min), single use. Email OTP: `crypto.randomInt`, hashed, 10 min, 5 attempts, timing-safe.
- Admin accounts separate from customers, separate signing key, 2FA required by default; TOTP (RFC 6238) with replay protection, hashed single-use recovery codes, scoped 5-minute challenges bound to the password hash; 2FA secrets encrypted with AES-256-GCM.
- Invitations: hashed tokens, 5-day expiry, bound to the email, never returned to the inviter, rotated on resend; other organizations' users refused.
- CSRF: no auth cookies are issued (Bearer only), so the exemptions carry no CSRF risk. CORS: exact origin allowlist.

**Tenancy and authorization**
- No IDOR found: every child lookup (pins, comments, versions, notifications, tickets, integrations, invitations) is scoped to the authorized parent; project access is derived server-side and other organizations are refused even with stale member records.
- Role changes: no self-change, owner protected, no escalation above your own role, guests capped at comment, ownership transfer needs owner + password (atomic).
- Mass assignment: create/update controllers build explicit objects; `organization`, `owner`, `pinNumber`, `createdBy`, share tokens and roles can't be set by clients.
- The custom `mongoSanitize` works under Express 5; regex inputs are escaped; no ReDoS found.
- Guest links: token format, enabled, archived, expiry, plan and password checks; guest access JWT bound to the project and password; pin `context`, assignees and internal fields stripped for guests.
- socket.io: handshake checks the session, `join:project` re-checks access, rooms re-checked after role or membership changes; live sync sends topic names only.
- GDPR export: owner/admin only, own organization only, no hashes or tokens.

**Proxy, SSRF and uploads**
- SSRF guard: IP literal tricks (decimal, octal, hex, IPv4-mapped IPv6), NAT64/6to4/ULA/link-local blocked; the check runs on every connection and every redirect; `PROXY_ALLOW_PRIVATE` ignored in production or with an HTTPS `API_URL`.
- Response size caps, bounded caches; sites can't set `markup_*` cookies; the proxy context cookie is HttpOnly; service workers blocked; injected values safely escaped.
- postMessage: the frame posts only to the app's origin and accepts commands only from its parent; the app checks origin, the exact iframe window and the message shape; the iframe sandbox has no top navigation or popups.
- Uploads: extension from the MIME type (never the file name), so no `.html`/`.svg`; `nosniff`, `CORP`, sandbox CSP and download for non-image/PDF; traversal blocked; deletes only through validated paths; storage quota reserved atomically; Cloudinary redirect not an open redirect; website thumbnails fetched from a fixed mshots prefix only.

**Billing, admin, blog, support, integrations**
- Razorpay: HMAC over the raw body with a timing-safe comparison; client verification checks the organization. PayPal: server-side capture, amount and currency checked, webhooks verified, refunds de-duplicated.
- Clients can't choose amount, currency, organization or an arbitrary plan; only the owner checks out; settlement is atomic and idempotent; trials can't get a paid plan free; the downgrade switch is enforced.
- Seat counts include pending invitations; integrations, deadlines, activity log and version history are enforced on the server.
- Every sensitive admin route requires the superadmin role; the support agents' 14-day trial-extension cap is atomic; support agents don't see billing data; CSV exports neutralise formulas.
- Blog: drafts and scheduled posts hidden on every public path and in the sitemap; strict slugs; escaped search; JSON-LD and embedded data escaped; HTML sanitized (no `javascript:`/`data:` URLs, `svg`, `iframe`, `style`).
- Support: tickets scoped by organization and requester; internal notes never leave the admin API; contact form honeypot, rate limit, header-injection safe.
- Integrations: webhook URLs must be public HTTPS, Jira domain validated and public, outbound calls protected against DNS rebinding, secrets encrypted at rest, Jira token masked.
- Email templates escape their content (apart from M1).

**Frontends, deployment and secrets**
- One `dangerouslySetInnerHTML` in the app (comment bodies), with a strict DOMPurify allowlist; blog preview in a fully sandboxed iframe; login return paths restricted to same-app paths.
- nginx: HSTS, nosniff, `X-Frame-Options: DENY`, COOP, Permissions-Policy, `frame-ancestors 'none'`; no inline scripts allowed; strict admin CSP; `server_tokens off`; body limits match the app; real client IP via `trust proxy 1` with the API bound to 127.0.0.1.
- Docker: MongoDB with auth and a separate app user, Redis with a password, both on 127.0.0.1 and a private network; the production API image runs as `node` with production dependencies only.
- **Secrets:** no real secrets in tracked files or in git history; `.env`, `*.pem`, `*.key`, backups and uploads are ignored; `.env.example` has empty values; build arguments carry only public `REACT_APP_*` values; source maps disabled in production builds.

---

## 5. Recommended order of work

1. **Now (small, high value):**
   - M9: keep the commented-out `docker-compose.override.yml` out of git.
   - M1: escape plain-text comments in emails.
   - M2: server-side check for the task workflow + admin plan-editor key.
   - M10: in-major updates of socket.io / engine.io / ws (needs your approval for dependency updates).
   - M4: confirm `RELAY_SECRET` is set on the live worker; make the worker refuse HTML and fail closed.
2. **Next:**
   - H1 interim steps (cookie forwarding tied to the requesting page's site, hide `__markupRawCookie`, session-only site cookies).
   - M3 (lockout), M7 (proxy token revocation), M6 (header allowlist), M8 (org-less invites), M5 (proxy scope and trial limits).
3. **Then:** the Low items, starting with L4, L5, L6, L7, L13, L21.
4. **Planned project:** move reviewed sites to a separate sandbox domain (the real fix for H1, M6 and L19), then the deferred major upgrades (nodemailer, geoip-lite) and a move off Create React App.

---

## 6. How to re-run the checks

- Server tests (isolated, no dev data): start a throwaway MongoDB/Redis container, then run each suite with `TEST_MONGODB_URI=mongodb://<host>/kommently_<name>_test` (the suites drop their database and refuse names not ending in `_test`); `TEST_REDIS_URL` also exercises the Redis paths.
- Builds: `npx react-scripts build` in `client` (with `DISABLE_ESLINT_PLUGIN=true`), `admin` and `website`.
- Dependencies: `npm audit --omit=dev` in each app.
