const nodemailer = require('nodemailer');
const templates = require('./email/templates');
const { emailContent } = require('./siteContent/emailContent');
const { unsubscribeUrl } = require('./unsubscribe');

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;

  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.SMTP_PORT || '587', 10),
    secure: process.env.SMTP_SECURE === 'true' || parseInt(process.env.SMTP_PORT || '587', 10) === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
    // Fail in seconds, not minutes (nodemailer defaults to 2 min to connect):
    // OTP and password-reset requests wait for the send.
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 30000,
  });

  return transporter;
}

// "Kommently <noreply@…>" — keeps a display name SMTP_FROM already has.
function fromAddress() {
  const raw = process.env.SMTP_FROM || process.env.SMTP_USER || 'noreply@kommently.app';
  return raw.includes('<') ? raw : `Kommently <${raw}>`;
}

// Notification emails (opts.notification) get an unsubscribe link in the footer
// plus List-Unsubscribe / List-Unsubscribe-Post headers (one-click, RFC 8058),
// which Gmail and Yahoo require from bulk senders.
async function send(to, { subject, html, text }, { notification = false, replyTo } = {}) {
  const mail = {
    from: fromAddress(),
    to,
    subject: subject.replace(/[\r\n]+/g, ' '),
    html,
    text,
  };
  if (replyTo) mail.replyTo = replyTo;
  if (notification) {
    const url = unsubscribeUrl(to);
    // The layout puts the marker at the end of the footer's reason line
    // ("… Manage notifications · Unsubscribe")
    mail.html = html.replace(
      '<!--k-unsubscribe-->',
      ` &middot; <a href="${url}" style="color:#64748b;text-decoration:underline;">Unsubscribe</a>`,
    );
    mail.text = `${text}\nUnsubscribe from notification emails: ${url}`;
    mail.headers = {
      'List-Unsubscribe': `<${url}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    };
  }
  await getTransporter().sendMail(mail);
}

// An email with the texts admins gave it (admin panel → Emails)
async function render(name, data) {
  const [content, shared] = await Promise.all([emailContent(templates.KEYS[name]), emailContent(templates.SHARED_KEY)]);
  return templates[name](data, content, shared);
}

// ── Collaboration ───────────────────────────────────────────────────────────

async function sendInvitationEmail(toEmail, inviterName, projectName, signupUrl) {
  await send(toEmail, await render('invitation', { inviterName, projectName, signupUrl }));
}

// Collaboration emails can be turned off by the recipient (unsubscribe link + headers)
const NOTIFICATION = { notification: true };

async function sendPinNotificationEmail(toEmail, actorName, projectName, pinPageUrl, directLink, { pinNumber } = {}) {
  await send(toEmail, await render('newPin', { actorName, projectName, pageUrl: pinPageUrl, pinNumber, link: directLink }), NOTIFICATION);
}

async function sendCommentNotificationEmail(toEmail, actorName, projectName, commentBody, directLink, { pinNumber } = {}) {
  await send(toEmail, await render('comment', { actorName, projectName, commentBody, pinNumber, link: directLink }), NOTIFICATION);
}

async function sendMentionNotificationEmail(toEmail, actorName, projectName, commentBody, directLink, { pinNumber } = {}) {
  await send(toEmail, await render('mention', { actorName, projectName, commentBody, pinNumber, link: directLink }), NOTIFICATION);
}

async function sendPinStatusEmail(toEmail, actorName, projectName, newStatus, directLink, { pinNumber } = {}) {
  await send(toEmail, await render('pinStatus', { actorName, projectName, newStatus, pinNumber, link: directLink }), NOTIFICATION);
}

async function sendDigestEmail(toEmail, projectName, events) {
  await send(toEmail, await render('digest', { projectName, events }), NOTIFICATION);
}

// ── Account ─────────────────────────────────────────────────────────────────

// Website contact form: to the support inbox, answerable with Reply
async function sendSupportRequest(toEmail, request) {
  await send(toEmail, await render('supportRequest', request), { replyTo: { name: request.name, address: request.email } });
}

// Support tickets: to the support inbox (new request or customer reply)
async function sendSupportTicketToTeam(toEmail, data) {
  await send(toEmail, await render('supportTicketForTeam', data), { replyTo: { name: data.requesterName, address: data.requesterEmail } });
}

// Review decisions (client sign-off) to the project's managers

// Feedback deadline in 24 h (members and guest reviewers)
async function sendDeadlineReminderEmail(toEmail, data) {
  await send(toEmail, await render('deadlineReminder', data), { notification: true });
}

// Operational alerts to the team (utils/adminAlerts.js)
async function sendAdminAlertEmail(toEmail, alert) {
  await send(toEmail, await render('adminAlert', alert));
}

// Support tickets: our reply (or "resolved") to the customer
async function sendSupportReplyEmail(toEmail, data) {
  await send(toEmail, await render('supportReply', data));
}

async function sendPasswordResetEmail(toEmail, resetUrl, expiresIn, { admin = false } = {}) {
  await send(toEmail, await render(admin ? 'adminPasswordReset' : 'passwordReset', { resetUrl, expiresIn }));
}

async function sendAdminInviteEmail(toEmail, { name, inviterName, setPasswordUrl }) {
  await send(toEmail, await render('adminInvite', { name, inviterName, setPasswordUrl }));
}

async function sendEmailVerificationOtp(toEmail, otp) {
  await send(toEmail, await render('verificationOtp', { otp }));
}

// ── Billing (monthly invoicing flow) ────────────────────────────────────────
// Amounts are in the smallest currency unit (paise / cents). `currency`
// defaults to INR for callers that predate PayPal support.

async function sendInvoiceCreatedEmail(toEmail, orgName, planName, amount, dueAt, payUrl, currency = 'INR') {
  await send(toEmail, await render('invoiceCreated', { orgName, planName, amount, currency, dueAt, payUrl }));
}

async function sendPaymentReminderEmail(toEmail, orgName, daysLeft, amount, payUrl, currency = 'INR') {
  await send(toEmail, await render('paymentReminder', { orgName, daysLeft, amount, currency, payUrl }));
}

async function sendUrgentPaymentReminderEmail(toEmail, orgName, daysLeft, amount, payUrl, currency = 'INR') {
  await send(toEmail, await render('urgentPaymentReminder', { orgName, daysLeft, amount, currency, payUrl }));
}

async function sendOrgLockedEmail(toEmail, orgName, amount, payUrl, currency = 'INR') {
  await send(toEmail, await render('orgLocked', { orgName, amount, currency, payUrl }));
}

async function sendTrialEndingEmail(toEmail, orgName, daysLeft, endsAt, planUrl) {
  await send(toEmail, await render('trialEnding', { orgName, daysLeft, endsAt, planUrl }));
}

async function sendTrialExpiredEmail(toEmail, orgName, planUrl) {
  await send(toEmail, await render('trialExpired', { orgName, planUrl }));
}

async function sendPaymentReceiptEmail(toEmail, data) {
  await send(toEmail, await render('paymentReceipt', data));
}

async function sendPaymentFailedEmail(toEmail, orgName, amount, currency, payUrl) {
  await send(toEmail, await render('paymentFailed', { orgName, amount, currency, payUrl }));
}

async function sendSubscriptionCanceledEmail(toEmail, orgName, planName, endsAt, planUrl) {
  await send(toEmail, await render('subscriptionCanceled', { orgName, planName, endsAt, planUrl }));
}

module.exports = {
  getTransporter,
  sendSupportRequest,
  sendSupportTicketToTeam,
  sendSupportReplyEmail,
  sendAdminAlertEmail,
  sendDeadlineReminderEmail,
  sendInvitationEmail,
  sendPinNotificationEmail,
  sendCommentNotificationEmail,
  sendMentionNotificationEmail,
  sendPinStatusEmail,
  sendDigestEmail,
  sendPasswordResetEmail,
  sendAdminInviteEmail,
  sendInvoiceCreatedEmail,
  sendPaymentReminderEmail,
  sendUrgentPaymentReminderEmail,
  sendOrgLockedEmail,
  sendTrialEndingEmail,
  sendTrialExpiredEmail,
  sendPaymentReceiptEmail,
  sendPaymentFailedEmail,
  sendSubscriptionCanceledEmail,
  sendEmailVerificationOtp,
};
