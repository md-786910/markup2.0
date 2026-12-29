import { PLAN_LABELS } from '../config/plans';
import { formatDate, formatMoney } from './formatters';

const plan = (p) => PLAN_LABELS[p] || p;

// Who did it: an admin panel user, a customer, or a guest reviewer
export function actorName(a, fallback = 'Someone') {
  return a.adminActor?.name || a.metadata?.adminName || a.actor?.name || a.actorGuest?.name || fallback;
}

// Plain-language description of an Activity entry, without the actor's name
export function describeAction(a) {
  const m = a.metadata || {};
  switch (a.action) {
    case 'org.plan_set_by_admin': return `changed the plan from ${plan(m.from)} to ${plan(m.to)}`;
    case 'org.trial_extended': return `extended the trial by ${m.days} days${m.trialEndsAt ? ` (until ${formatDate(m.trialEndsAt)})` : ''}`;
    case 'org.limits_overridden': {
      const keys = Object.keys(m.overrides || {});
      return keys.length ? `set custom limits (${keys.length})` : 'cleared custom limits';
    }
    case 'org.deal_updated': {
      const d = m.after;
      if (!d || d.price == null) return 'removed the custom deal';
      return `set a custom deal of ${formatMoney(d.price * 100, d.currency || 'USD')}/month${d.until ? ` until ${formatDate(d.until)}` : ''}`;
    }
    case 'org.locked': return `locked the organization${m.reason ? `: ${m.reason}` : ''}`;
    case 'org.unlocked': return 'unlocked the organization';
    case 'org.invoice_refunded': return `refunded ${formatMoney(m.amount, m.currency)}`;
    case 'org.plan_upgraded': return `upgraded to ${plan(m.to || m.plan)}`;
    case 'org.plan_downgraded': return `downgraded to ${plan(m.to || m.plan)}`;
    case 'org.subscription_canceled': return 'cancelled the subscription';
    case 'org.subscription_resumed': return 'resumed the subscription';
    case 'billing.payment_succeeded': return 'paid an invoice';
    case 'org.name_updated': return 'renamed the organization';
    case 'org.logo_updated': return 'changed the logo';
    case 'org.logo_removed': return 'removed the logo';
    case 'org.data_exported': return 'exported the organization data';
    case 'org.deletion_scheduled': return 'scheduled the organization for deletion';
    case 'org.deletion_cancelled': return 'cancelled the deletion';
    case 'project.created': return 'created a project';
    case 'project.archived': return 'archived a project';
    case 'project.unarchived': return 'restored a project';
    case 'pin.created': return 'added a pin';
    case 'pin.resolved': return 'resolved a pin';
    case 'pin.reopened': return 'reopened a pin';
    case 'pin.deleted': return 'deleted a pin';
    case 'comment.created': return 'commented';
    case 'member.invited': return 'invited a member';
    case 'member.joined': return 'joined';
    case 'member.removed': return 'removed a member';
    case 'member.role_changed': return "changed a member's access";
    case 'project.updated': return 'updated a project';
    case 'project.status_changed': return 'changed a project status';
    case 'comment.deleted': return 'deleted a comment';
    case 'share.enabled': return 'turned on a review link';
    case 'share.disabled': return 'turned off a review link';
    case 'guest.commented': return 'commented as a guest';
    case 'guest.pin_created': return 'added a pin as a guest';
    case 'workspace.created': return 'created a workspace';
    case 'workspace.renamed': return 'renamed a workspace';
    case 'workspace.deleted': return 'deleted a workspace';
    case 'workspace.members_updated': return 'changed workspace members';
    case 'workspace.share_enabled': return 'turned on a workspace review link';
    case 'workspace.share_disabled': return 'turned off a workspace review link';
    case 'integration.connected': return `connected ${m.type || 'an integration'}`;
    case 'integration.disconnected': return `disconnected ${m.type || 'an integration'}`;
    case 'admin.invited': return `invited ${m.name || m.email} to the admin team`;
    case 'admin.disabled': return `disabled the admin account of ${m.name || m.email}`;
    case 'admin.enabled': return `turned the admin account of ${m.name || m.email} back on`;
    case 'admin.removed': return `removed ${m.name || m.email} from the admin team`;
    case 'admin.two_factor_reset': return `reset two-step sign-in for ${m.name || m.email}`;
    case 'admin.site_notice_updated': return m.enabled ? 'turned on a site notice' : 'turned off the site notice';
    case 'admin.trial_settings_updated': return `set the trial length to ${m.defaultDays} days`;
    case 'admin.role_changed': return `made ${m.name || m.email} ${m.to === 'support' ? 'a support agent' : 'a superadmin'}`;
    case 'blog.post_created': return `created the blog post "${m.title}"`;
    case 'blog.post_updated': return `edited the blog post "${m.title}"`;
    case 'blog.post_status_changed': return `changed the blog post "${m.title}" from ${m.from} to ${m.to}`;
    case 'blog.post_deleted': return `deleted the blog post "${m.title}"`;
    case 'blog.category_saved': return `${m.created ? 'created' : 'edited'} the blog category "${m.name}"`;
    case 'blog.category_deleted': return `deleted the blog category "${m.name}"`;
    case 'blog.tag_saved': return `${m.created ? 'created' : 'edited'} the blog tag "${m.name}"`;
    case 'blog.tag_deleted': return `deleted the blog tag "${m.name}"`;
    case 'blog.author_saved': return `${m.created ? 'added' : 'edited'} the blog author "${m.name}"`;
    case 'blog.author_deleted': return `removed the blog author "${m.name}"`;
    case 'blog.media_uploaded': return `uploaded the blog image "${m.name}"`;
    case 'blog.media_deleted': return `deleted the blog image "${m.name}"`;
    case 'email.updated': return `edited the email "${m.name}"`;
    case 'site_page.updated': return `edited the landing page "${m.name}"`;
    case 'admin.invite_resent': return `sent the admin invitation to ${m.name || m.email} again`;
    case 'plan.updated': return `changed the ${plan(m.planId)} plan`;
    case 'plan.toggled': return `${m.enabled ? 'turned on' : 'turned off'} the ${plan(m.planId)} plan`;
    case 'payment_settings.updated': return 'changed the payment settings';
    case 'org.note_added': return 'added an internal note';
    case 'org.note_deleted': return 'deleted an internal note';
    case 'support.resolved': return `resolved support request${m.number ? ` #${m.number}` : ''}`;
    case 'support.updated': return `updated support request${m.number ? ` #${m.number}` : ''}`;
    default: return a.action.replace(/[._]/g, ' ');
  }
}
