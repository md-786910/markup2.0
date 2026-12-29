const { URLS } = require('../../config/env');
const { mapTexts } = require('../siteContent');
const templates = require('./templates');

// Example data for every email in content/emails.json and each of its variants:
// the preview in the admin panel and `npm run preview:emails`. Nothing is sent.

const APP = URLS.app;
const ADMIN = URLS.admin;
const inDays = (n) => new Date(Date.now() + n * 86400000);
const project = 'Acme website';
const org = 'Acme Inc';
const link = `${APP}/project/example`;
const billing = `${APP}/settings?tab=billing`;
const comment = { actorName: 'Riya Kapoor', projectName: project, pinNumber: 19, link, commentBody: '<p>The headline wraps awkwardly on tablets. Can we shorten it to <strong>“Ship feedback faster”</strong>?</p>' };
const payment = { orgName: org, planName: 'Pro', amount: 2900, currency: 'USD', payUrl: billing, planUrl: billing };
const ticket = { number: 1042, subject: 'Pins do not save on the pricing page', message: 'When I click Post nothing happens.\nIt works on the home page.' };
const teamTicket = { ...ticket, category: 'bug', priority: 'normal', orgName: org, planName: 'Pro', requesterName: 'Maya Patel', requesterEmail: 'maya@example.com', ticketUrl: `${ADMIN}/support/example` };

// key → variant → [template, data]
const samples = () => ({
  'email-invitation': { email: ['invitation', { inviterName: 'Riya Kapoor', projectName: project, signupUrl: `${APP}/signup?token=example` }] },
  'email-verification': { email: ['verificationOtp', { otp: '482913' }] },
  'email-password-reset': { email: ['passwordReset', { resetUrl: `${APP}/reset-password/example` }] },
  'email-new-pin': { email: ['newPin', { ...comment, pageUrl: 'https://acme.example/pricing' }] },
  'email-comment': { email: ['comment', comment] },
  'email-mention': { email: ['mention', comment] },
  'email-pin-status': { email: ['pinStatus', { ...comment, newStatus: 'resolved' }], emailReopened: ['pinStatus', { ...comment, newStatus: 'pending' }] },
  'email-digest': {
    email: ['digest', {
      projectName: project,
      events: [
        { ...comment, type: 'mention' },
        { ...comment, type: 'comment', actorName: 'Daniel Ortiz', commentBody: '<p>Agreed, it is too long.</p>' },
        { type: 'pin', actorName: 'Daniel Ortiz', pinPageUrl: 'https://acme.example/pricing', pinNumber: 20, link },
        { type: 'status', actorName: 'Maya Patel', pinStatus: 'resolved', pinNumber: 12, link },
        { type: 'status', actorName: 'Maya Patel', pinStatus: 'pending', pinNumber: 9, link },
      ].map((e, i) => ({ ...e, at: new Date(Date.now() - (10 - i) * 60000).toISOString() })),
    }],
  },
  'email-deadline': {
    email: ['deadlineReminder', { projectName: project, deadlineAt: inDays(0.8), url: link }],
    emailGuest: ['deadlineReminder', { projectName: project, deadlineAt: inDays(0.8), url: `${APP}/review/example`, forGuest: true }],
  },
  'email-trial-ending': { email: ['trialEnding', { ...payment, daysLeft: 7, endsAt: inDays(7) }], emailLastDay: ['trialEnding', { ...payment, daysLeft: 1, endsAt: inDays(1) }] },
  'email-trial-ended': { email: ['trialExpired', payment] },
  'email-invoice': { email: ['invoiceCreated', { ...payment, dueAt: inDays(10) }] },
  'email-payment-reminder': { email: ['paymentReminder', { ...payment, daysLeft: 6 }] },
  'email-payment-urgent': { email: ['urgentPaymentReminder', { ...payment, daysLeft: 1 }] },
  'email-locked': { email: ['orgLocked', payment] },
  'email-receipt': { email: ['paymentReceipt', { ...payment, invoiceNumber: 'INV-0042', periodEnd: inDays(30), invoicesUrl: billing }] },
  'email-payment-failed': { email: ['paymentFailed', payment] },
  'email-cancelled': { email: ['subscriptionCanceled', { ...payment, endsAt: inDays(12) }] },
  'email-support-reply': {
    email: ['supportReply', { ...ticket, adminName: 'Leo', message: 'Thanks Maya, we fixed it. Can you try again?', ticketUrl: templates.supportTicketUrl('example') }],
    emailResolved: ['supportReply', { ...ticket, adminName: 'Leo', message: 'Great that it works now.', resolved: true, ticketUrl: templates.supportTicketUrl('example') }],
  },
  'email-contact-form': { email: ['supportRequest', { name: 'Maya Patel', email: 'maya@example.com', topic: 'Billing', message: 'Can we pay once a year?' }] },
  'email-support-team': { email: ['supportTicketForTeam', { ...teamTicket, dueAt: inDays(1) }], emailReply: ['supportTicketForTeam', { ...teamTicket, message: 'It works now, thank you!', isReply: true }] },
  'email-alert': { email: ['adminAlert', { event: 'payment.failed', title: `Payment failed: ${org}`, summary: `A payment of $29.00 by ${org} did not go through.`, details: { Organization: org, Plan: 'Pro' }, link: `${ADMIN}/organizations`, severity: 'warning' }] },
  'email-admin-invite': { email: ['adminInvite', { name: 'Leo', inviterName: 'Riya Kapoor', setPasswordUrl: `${ADMIN}/reset-password/example?invite=1` }] },
  'email-admin-reset': { email: ['adminPasswordReset', { resetUrl: `${ADMIN}/reset-password/example` }] },
  // Each footer on an email that has it
  [templates.SHARED_KEY]: { emailProject: ['comment', comment], emailBilling: ['trialExpired', payment], emailEvery: ['invitation', { inviterName: 'Riya Kapoor', projectName: project, signupUrl: `${APP}/signup?token=example` }] },
});

// Texts go through the template between marks (private-use characters), which
// become <span data-key data-path>: the preview knows which field a text is
const mark = (key, content) => mapTexts(content, (text, path) => (text ? `\uE000${key} ${path}\uE001${text}\uE002` : text));
const unmark = (s) => s.replace(/\uE000[^\uE001]*\uE001|\uE002/g, '');
const toSpans = (s) => s.replace(/\uE000(\S+) (\S+?)\uE001/g, '<span data-key="$1" data-path="$2">').replace(/\uE002/g, '</span>');

/** { subject, preheader, html } of a variant with these texts; every text of the html is marked. */
function renderSample(key, section, content, shared) {
  const [name, data] = samples()[key][section];
  const marked = key === templates.SHARED_KEY ? undefined : mark(key, content);
  const { subject, html } = templates[name](data, marked, mark(templates.SHARED_KEY, shared));
  // The title and the hidden inbox line come before the visible part
  const start = html.indexOf('<table');
  const preheader = /<div style="display:none[^>]*>([\s\S]*?)&#8199;/.exec(html)[1];
  return {
    subject: unmark(subject),
    preheader: unmark(preheader).replace(/&(amp|lt|gt|quot|#39);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[e]),
    html: unmark(html.slice(0, start)) + toSpans(html.slice(start)),
  };
}

module.exports = { samples, renderSample };
