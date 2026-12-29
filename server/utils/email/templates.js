/**
 * Email templates. Each function takes the data of one email and returns
 * { subject, html, text } — no sending, so templates can be previewed with
 * `node scripts/previewEmails.js`.
 *
 * The wording is not here: it is in content/emails.json, and admins can change
 * it (admin panel → Emails). mailer.js passes the current texts as `content`
 * and `shared` (footers); without them the original ones are used. A text can
 * hold {placeholders}, listed under `vars` in emails.json, and **bold**.
 */
const { renderEmail, clientOrigin, esc, formatDayTime } = require('./layout');
const { formatCommentForEmail, stripHtmlAndMentions } = require('../mentionHelper');
const ORIGINAL = Object.fromEntries(require('../../content/emails.json').map((e) => [e.key, e.content]));

const SHARED_KEY = 'email-shared';
// Template → its texts in content/emails.json
const KEYS = {
  invitation: 'email-invitation',
  verificationOtp: 'email-verification',
  passwordReset: 'email-password-reset',
  newPin: 'email-new-pin',
  comment: 'email-comment',
  mention: 'email-mention',
  pinStatus: 'email-pin-status',
  digest: 'email-digest',
  deadlineReminder: 'email-deadline',
  trialEnding: 'email-trial-ending',
  trialExpired: 'email-trial-ended',
  invoiceCreated: 'email-invoice',
  paymentReminder: 'email-payment-reminder',
  urgentPaymentReminder: 'email-payment-urgent',
  orgLocked: 'email-locked',
  paymentReceipt: 'email-receipt',
  paymentFailed: 'email-payment-failed',
  subscriptionCanceled: 'email-cancelled',
  supportReply: 'email-support-reply',
  supportRequest: 'email-contact-form',
  supportTicketForTeam: 'email-support-team',
  adminAlert: 'email-alert',
  adminInvite: 'email-admin-invite',
  adminPasswordReset: 'email-admin-reset',
};

// ── Formatting helpers ──────────────────────────────────────────────────────

function pinRef(pinNumber) {
  return pinNumber ? `#${pinNumber}` : '';
}

// "https://acme.com/pricing" → "acme.com/pricing"; "doc:spec.pdf:page:3" → "spec.pdf · Page 3"
function pageLabel(pageUrl) {
  if (!pageUrl) return '';
  const doc = /^doc:(.+):page:(\d+)$/.exec(pageUrl);
  if (doc) return `${doc[1]} · Page ${doc[2]}`;
  return pageUrl.replace(/^https?:\/\//, '').replace(/\/$/, '') || pageUrl;
}

function formatAmount(amount, currency = 'INR') {
  const value = (amount || 0) / 100;
  const code = (currency || 'INR').toUpperCase();
  try {
    return new Intl.NumberFormat(code === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency', currency: code, minimumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${code} ${value.toFixed(2)}`;
  }
}

function formatDate(date) {
  return new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function plural(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

function truncate(text, max) {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

// ── Texts ───────────────────────────────────────────────────────────────────

// Puts the values into a text. A value that is missing goes together with the
// small word before it: "commented on {pin} in Acme" → "commented in Acme".
function fill(text, values) {
  let out = text;
  for (const [name, value] of Object.entries(values)) {
    if (value === undefined || value === null || value === '') {
      out = out.replace(new RegExp(`\\s*(?:\\b(?:on|pin|in|at)\\s+)?(\\*\\*)?\\{${name}\\}\\1`, 'g'), '');
    }
  }
  return out.replace(/\{(\w+)\}/g, (all, name) => (Object.hasOwn(values, name) ? String(values[name]) : all));
}

// Subjects, titles and buttons have no bold
const line = (text, values = {}) => fill(plain(text), values);

// Blocks; an emptied text is left out
const p = (text, values = {}, opts) => text && { type: 'p', text: fill(text, values), ...opts };
const note = (text, values = {}) => text && { type: 'note', text: fill(text, values) };
const callout = (tone, text, values = {}) => text && { type: 'callout', tone, text: fill(text, values) };
const button = (label, url, opts) => ({ type: 'button', label: line(label), url, ...opts });
// `values`: { row: [value, opts] }; a row without a name or value is left out
function details(names, values) {
  const rows = Object.entries(values).filter(([k, [value]]) => names[k] && value).map(([k, [value, opts]]) => [names[k], value, opts]);
  return rows.length > 0 && { type: 'details', rows };
}

// `c`: the texts of this email; `opts`: the rest of what renderEmail takes
function build(c, values, shared, opts) {
  return {
    subject: line(c.subject, values),
    ...renderEmail({
      preheader: line(c.preheader || '', values),
      eyebrow: line(c.pill || '', values),
      title: line(c.title || '', values),
      subtitle: c.subtitle && fill(c.subtitle, values),
      tagline: shared.emailEvery.tagline,
      ...opts,
    }),
  };
}

const dashboardUrl = () => `${clientOrigin()}/dashboard`;
const billingUrl = () => `${clientOrigin()}/settings?tab=billing`;
const notificationsUrl = () => `${clientOrigin()}/settings?tab=notifications`;
const supportTicketUrl = (ticketId) => `${dashboardUrl()}?support=${ticketId}`;

// Project activity emails: project name in the header pill, the "Too many
// emails?" card (Settings → Notifications mutes one project) and the footer.
// `reason`: "why am I getting this", when it is not being a member.
function projectFooter(shared, project, reason) {
  const c = shared.emailProject;
  return {
    badge: project,
    prefs: { title: c.prefs, links: c.mute ? [{ label: line(c.mute, { project }), url: notificationsUrl() }] : [] },
    reason: reason || fill(c.reason, { project }),
    manage: { label: c.manage, url: notificationsUrl() },
  };
}

const billingFooter = (shared, workspace) => ({
  reason: fill(shared.emailBilling.reason, { workspace }),
  manage: { label: shared.emailBilling.manage, url: billingUrl() },
});

// ── Collaboration ───────────────────────────────────────────────────────────

const INVITATION_LASTS = '5 days'; // Invitation.expiresAt

function invitation({ inviterName, projectName, signupUrl }, { email: c }, shared) {
  const v = { inviter: inviterName, project: projectName, expires: INVITATION_LASTS };
  return build(c, v, shared, {
    blocks: [
      p(c.text, v),
      p(c.more, v, { muted: true }),
      button(c.submit, signupUrl, { fallback: shared.emailEvery.linkHelp }),
      note(c.note, v),
    ],
  });
}

function newPin({ actorName, projectName, pageUrl, pinNumber, link }, { email: c }, shared) {
  const v = { actor: actorName || 'Someone', project: projectName, pin: pinRef(pinNumber), page: pageLabel(pageUrl) };
  return build(c, v, shared, {
    blocks: [
      details(c.rows, { pin: [v.pin, { strong: true }], page: [v.page], addedBy: [v.actor] }),
      button(c.submit, link),
    ],
    ...projectFooter(shared, projectName),
  });
}

function commentEmail({ actorName, projectName, commentBody, pinNumber, link }, c, shared) {
  const v = { actor: actorName || 'Someone', project: projectName, pin: pinRef(pinNumber), comment: stripHtmlAndMentions(commentBody) };
  return build(c, v, shared, {
    preheader: truncate(line(c.preheader, v), 110),
    blocks: [
      { type: 'quote', author: v.actor, line: fill(c.line, v), html: formatCommentForEmail(commentBody), text: v.comment },
      button(c.submit, link),
    ],
    ...projectFooter(shared, projectName, c.reason && fill(c.reason, v)),
  });
}

const comment = (data, { email }, shared) => commentEmail(data, email, shared);
const mention = (data, { email }, shared) => commentEmail(data, email, shared);

function pinStatus({ actorName, projectName, newStatus, pinNumber, link }, content, shared) {
  const resolved = newStatus === 'resolved';
  const c = resolved ? content.email : content.emailReopened;
  const ref = pinRef(pinNumber);
  const v = { actor: actorName || 'Someone', project: projectName, pin: ref };
  return build({ ...c, subject: aPin(c.subject, ref, 'feedback'), preheader: aPin(c.preheader, ref) }, v, shared, {
    blocks: [
      p(aPin(c.text, ref), v),
      details(c.rows, { pin: [ref, { strong: true }], status: [c.status, { strong: true, tone: resolved ? 'success' : 'warning' }], updatedBy: [v.actor] }),
      button(c.submit, link),
    ],
    ...projectFooter(shared, projectName),
  });
}

// Old pins have no number: "resolved pin **{pin}**" → "resolved a pin"
const aPin = (text, ref, words = 'a pin') => (ref ? text : text.replace(/(?:\bpin )?(\*\*)?\{pin\}\1/g, words));

function digest({ projectName, events }, { email: c }, shared) {
  const items = events.map((ev) => {
    const kind = ev.type === 'status' ? (ev.pinStatus === 'resolved' ? 'resolved' : 'reopened') : ev.type;
    if (!c.lines[kind]) return null;
    const ref = pinRef(ev.pinNumber);
    const actor = ev.actorName || 'Someone';
    return {
      actor, url: ev.link, at: ev.at,
      text: fill(ev.type === 'status' ? aPin(c.lines[kind], ref) : c.lines[kind], { actor, pin: ref, page: pageLabel(ev.pinPageUrl) }),
      preview: ['comment', 'mention'].includes(ev.type) && ev.commentBody ? truncate(stripHtmlAndMentions(ev.commentBody), 90) : '',
    };
  }).filter(Boolean);
  // "2 new comments" when every item is the same kind, else "3 new updates"
  const kinds = [...new Set(events.map((e) => e.type))];
  const [one, many] = { comment: ['comment', 'comments'], mention: ['mention', 'mentions'], status: ['status', 'statuses'], pin: ['pin', 'pins'] }[kinds.length === 1 && kinds[0]] || ['update', 'updates'];
  const what = c.what[items.length === 1 ? one : many];
  const firstAt = events.map((e) => e.at).filter(Boolean).sort()[0];
  const v = { count: items.length, what, project: projectName, time: firstAt && formatDayTime(firstAt) };
  return build(c, v, shared, {
    preheader: truncate(items.map((i) => plain(i.text) + (i.preview ? `: ${i.preview}` : '')).join(' · '), 110),
    hero: { number: String(items.length), label: what, sub: firstAt ? line(c.since, v) : `on ${projectName}` },
    blocks: [{ type: 'digest', items }, button(c.submit, events[0]?.link || dashboardUrl())],
    ...projectFooter(shared, projectName),
  });
}

function deadlineReminder({ projectName, deadlineAt, url, forGuest = false, deadlineMessage = '' }, content, shared) {
  const c = forGuest ? content.emailGuest : content.email;
  const v = {
    project: projectName,
    deadline: new Date(deadlineAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC', timeZoneName: 'short' }),
  };
  return build(c, v, shared, {
    blocks: [
      p(c.text, v),
      deadlineMessage && { type: 'callout', tone: 'neutral', text: deadlineMessage },
      button(c.submit, url),
    ],
    // Guests have no account (no settings to mute in): only the unsubscribe link
    ...(forGuest ? { badge: projectName, reason: fill(c.reason, v) } : projectFooter(shared, projectName)),
  });
}

function plain(text) {
  return String(text).replace(/\*\*(.+?)\*\*/g, '$1');
}

// ── Account ─────────────────────────────────────────────────────────────────

function adminInvite({ name, inviterName, setPasswordUrl }, { email: c }, shared) {
  const v = { name, inviter: inviterName, expires: '72 hours' };
  return build(c, v, shared, {
    blocks: [p(c.text, v), button(c.submit, setPasswordUrl, { fallback: shared.emailEvery.linkHelp }), note(c.note, v)],
  });
}

function passwordReset({ resetUrl, expiresIn = '1 hour' }, { email: c }, shared) {
  const v = { expires: expiresIn };
  return build(c, v, shared, {
    blocks: [p(c.text, v), button(c.submit, resetUrl, { fallback: shared.emailEvery.linkHelp }), note(c.note, v)],
  });
}

// The admin panel's own accounts
const adminPasswordReset = (data, content, shared) => passwordReset({ expiresIn: '30 minutes', ...data }, content, shared);

function verificationOtp({ otp }, { email: c }, shared) {
  const v = { code: otp, expires: '10 minutes' };
  return build(c, v, shared, {
    blocks: [p(c.text, v), { type: 'code', value: otp, caption: line(c.caption, v) }, note(c.note, v)],
  });
}

// ── Support ─────────────────────────────────────────────────────────────────

const messageHtml = (message) => esc(message).replace(/\n/g, '<br>');

// Website contact form → support inbox (reply goes to the sender)
function supportRequest({ name, email, topic, message }, { email: c }, shared) {
  const v = { name, email, topic };
  return build(c, v, shared, {
    blocks: [
      details(c.rows, { from: [name], email: [email], topic: [topic] }),
      { type: 'quote', author: name, meta: email, html: messageHtml(message), text: message },
      note(c.note, v),
    ],
  });
}

const CATEGORY_LABELS = { question: 'Question', bug: 'Something is broken', billing: 'Billing', feature: 'Feature idea', account: 'Account' };
const PRIORITY_LABELS = { normal: 'Normal', high: 'High', urgent: 'Urgent' };

// To the support inbox: a new request, or the customer's reply to one
function supportTicketForTeam({ number, subject, category, priority, orgName, planName, requesterName, requesterEmail, message, isReply, ticketUrl, dueAt }, content, shared) {
  const c = isReply ? content.emailReply : content.email;
  const v = { number, topic: subject, name: requesterName, workspace: orgName };
  const email = build(c, v, shared, {
    blocks: [
      details(c.rows, {
        request: [`#${number}`],
        from: [`${requesterName} · ${requesterEmail}`],
        organization: [`${orgName} (${planName})`],
        category: [CATEGORY_LABELS[category] || category],
        priority: [PRIORITY_LABELS[priority] || priority],
        replyBy: [dueAt && !isReply && formatDate(dueAt)],
      }),
      { type: 'quote', author: requesterName, meta: orgName, html: messageHtml(message), text: message },
      button(c.submit, ticketUrl),
      note(c.note, v),
    ],
  });
  const tag = priority === 'urgent' ? '[Urgent] ' : priority === 'high' ? '[High] ' : '';
  return { ...email, subject: tag + email.subject };
}

// To the customer: our reply, or a note that the request is resolved
function supportReply({ number, subject, adminName, message, resolved, ticketUrl }, content, shared) {
  const c = resolved ? content.emailResolved : content.email;
  const v = { number, topic: subject, name: adminName };
  return build(c, v, shared, {
    blocks: [
      message && { type: 'quote', author: adminName, meta: c.sender, html: messageHtml(message), text: message },
      p(c.text, v),
      button(c.submit, ticketUrl),
    ],
  });
}

// ── Billing ─────────────────────────────────────────────────────────────────

function invoiceCreated({ orgName, planName, amount, currency, dueAt, payUrl }, { email: c }, shared) {
  const v = { workspace: orgName, plan: planName, amount: formatAmount(amount, currency), date: formatDate(dueAt) };
  return build(c, v, shared, {
    blocks: [
      p(c.text, v),
      details(c.rows, { workspace: [orgName], plan: [line(c.monthly, v)], dueDate: [v.date], amountDue: [v.amount, { strong: true }] }),
      button(c.submit, payUrl),
      note(c.note, v),
    ],
    ...billingFooter(shared, orgName),
  });
}

function paymentReminder({ orgName, daysLeft, amount, currency, payUrl }, { email: c }, shared) {
  const v = { workspace: orgName, days: plural(daysLeft, 'day'), amount: formatAmount(amount, currency) };
  return build(c, v, shared, {
    blocks: [
      p(c.text, v),
      details(c.rows, { workspace: [orgName], timeLeft: [v.days, { tone: 'warning', strong: true }], amountDue: [v.amount, { strong: true }] }),
      button(c.submit, payUrl),
      note(c.note, v),
    ],
    ...billingFooter(shared, orgName),
  });
}

function urgentPaymentReminder({ orgName, daysLeft, amount, currency, payUrl }, { email: c }, shared) {
  const v = { workspace: orgName, days: plural(daysLeft, 'day'), amount: formatAmount(amount, currency) };
  return build(c, v, shared, {
    blocks: [
      callout('danger', c.callout, v),
      p(c.text, v),
      details(c.rows, { workspace: [orgName], timeLeft: [v.days, { tone: 'danger', strong: true }], amountDue: [v.amount, { strong: true }] }),
      button(c.submit, payUrl, { tone: 'danger' }),
    ],
    ...billingFooter(shared, orgName),
  });
}

function orgLocked({ orgName, amount, currency, payUrl }, { email: c }, shared) {
  const v = { workspace: orgName, amount: formatAmount(amount, currency) };
  return build(c, v, shared, {
    blocks: [
      callout('danger', c.callout, v),
      p(c.text, v),
      details(c.rows, { workspace: [orgName], status: [c.status, { tone: 'danger', strong: true }], amountOverdue: [v.amount, { strong: true }] }),
      button(c.submit, payUrl, { tone: 'danger' }),
    ],
    ...billingFooter(shared, orgName),
  });
}

function paymentReceipt({ orgName, planName, amount, currency, invoiceNumber, periodEnd, invoicesUrl }, { email: c }, shared) {
  const v = { workspace: orgName, plan: planName, amount: formatAmount(amount, currency), date: formatDate(periodEnd) };
  return build(c, v, shared, {
    blocks: [
      p(c.text, v),
      details(c.rows, { invoice: [invoiceNumber || '—'], plan: [line(c.monthly, v)], paidUntil: [v.date], amountPaid: [v.amount, { strong: true }] }),
      button(c.submit, invoicesUrl),
    ],
    ...billingFooter(shared, orgName),
  });
}

function paymentFailed({ orgName, amount, currency, payUrl }, { email: c }, shared) {
  const v = { workspace: orgName, amount: formatAmount(amount, currency) };
  return build(c, v, shared, {
    blocks: [p(c.text, v), button(c.submit, payUrl), note(c.note, v)],
    ...billingFooter(shared, orgName),
  });
}

function subscriptionCanceled({ orgName, planName, endsAt, planUrl }, { email: c }, shared) {
  const v = { workspace: orgName, plan: planName, date: formatDate(endsAt) };
  return build(c, v, shared, {
    blocks: [p(c.text, v), button(c.submit, planUrl), note(c.note, v)],
    ...billingFooter(shared, orgName),
  });
}

// ── Trial ───────────────────────────────────────────────────────────────────

function trialEnding({ orgName, daysLeft, endsAt, planUrl }, content, shared) {
  const lastDay = daysLeft <= 1;
  const c = lastDay ? content.emailLastDay : content.email;
  const v = { workspace: orgName, days: plural(daysLeft, 'day'), date: formatDate(endsAt) };
  return build(c, v, shared, {
    blocks: [
      p(c.text, v),
      details(c.rows, { workspace: [orgName], trialEnds: [v.date, { tone: lastDay ? 'warning' : undefined, strong: true }] }),
      button(c.submit, planUrl),
      note(c.note, v),
    ],
    ...billingFooter(shared, orgName),
  });
}

function trialExpired({ orgName, planUrl }, { email: c }, shared) {
  const v = { workspace: orgName };
  return build(c, v, shared, {
    blocks: [callout('danger', c.callout, v), p(c.text, v), button(c.submit, planUrl, { tone: 'danger' })],
    ...billingFooter(shared, orgName),
  });
}

// ── Operational alerts to the team (utils/adminAlerts.js) ───────────────────

// What happened is written by the code that reports it
function adminAlert({ event, title, summary, details: facts = {}, link, severity = 'info' }, { email: c }, shared) {
  const v = { alert: title, event };
  return build(c, v, shared, {
    preheader: summary,
    eyebrow: c.levels[severity] ?? c.levels.info,
    title,
    blocks: [
      { type: 'p', text: summary },
      Object.keys(facts).length > 0 && { type: 'details', rows: Object.entries(facts).map(([k, value]) => [k, String(value ?? '')]) },
      link && button(c.submit, link),
      note(c.note, v),
    ],
  });
}

const templates = {
  invitation, newPin, comment, mention, pinStatus, digest, deadlineReminder,
  adminInvite, passwordReset, adminPasswordReset, verificationOtp,
  supportRequest, supportTicketForTeam, supportReply,
  invoiceCreated, paymentReminder, urgentPaymentReminder, orgLocked, paymentReceipt, paymentFailed, subscriptionCanceled,
  trialEnding, trialExpired, adminAlert,
};

module.exports = {
  ...Object.fromEntries(Object.entries(templates).map(([name, render]) => [
    name,
    (data, content = ORIGINAL[KEYS[name]], shared = ORIGINAL[SHARED_KEY]) => render(data, content, shared),
  ])),
  KEYS,
  SHARED_KEY,
  supportTicketUrl,
  formatAmount,
};
