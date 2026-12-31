// Plain names and help for the fields of the landing pages and emails. A field is looked
// up by its path first (without list numbers), then by its last name.

const LABELS = {
  eyebrow: 'Small heading above the title', pill: 'Small heading above the title', lead: 'Introduction', text: 'Text', note: 'Small print',
  primary: 'Main button', secondary: 'Second button or link', image: 'Image', imageLabel: 'Description of the illustration',
  items: 'Items', points: 'Bullet points', card: 'Small card on the image', worksWith: 'Text before the integration logos',
  cta: 'Closing banner', faq: 'Questions and answers', hero: 'Top of the page', steps: 'Steps', features: 'Features', statusTone: 'Status colour', menuTone: 'Icon colour',
  kind: 'File type', url: 'Address shown', href: 'Goes to', percent: 'Progress bar, 0 to 100', people: 'Initials of the people', counts: 'Pin counts',
  legal: 'Legal links', name: 'Name', label: 'Label', title: 'Title', big: 'Large number or word', summary: 'Summary', sources: 'Where the facts come from',
  yes: 'Word for yes', no: 'Word for no', unknown: 'Words for “not stated”', tools: 'Tools', meta: 'Details',
  setup: 'How reviewers open the site', noInstall: 'Nothing to install', docs: 'PDFs and images', devInfo: 'Developer details', board: 'Task board', free: 'Free plan', from: 'Paid plans from',
  field: 'Name of the field', example: 'Example inside the field', hint: 'Hint under the field', step: 'Name in the list of steps', submit: 'Main button', busy: 'Main button while it is working', back: 'Back button', upload: 'Upload text', linkLabel: 'Text of the link', banner: 'Blue note',
  updated: 'Date line under the title', anchor: 'Address of the section',
  consent: 'Consent checkbox',
  linkedin: 'LinkedIn page', x: 'X (Twitter) page', facebook: 'Facebook page',
};

// Sections, and fields whose last name says too little
const PATH_LABELS = {
  brands: 'Our brands', 'brands.items.name': 'Brand name', 'brands.items.image': 'Logo', 'brands.items.href': 'Website',
  board: 'Task board', projects: 'Projects and workspaces', pricing: 'Pricing', integrations: 'Integrations', providers: 'Integrations', story: 'Story', principles: 'Principles', promises: 'Promises',
  talk: 'Get in touch', surfaces: 'Kinds of pages you can review', devices: 'Screen sizes', tasks: 'Tasks', workflow: 'Workflow', states: 'Review statuses', deadlines: 'Deadlines', clients: 'Client workspaces',
  events: 'What is sent', teams: 'Teams', access: 'Access levels and roles', plans: 'Plan cards', tiers: 'Plan comparison table', market: 'Price comparison with other tools', options: 'Ways to get help', contact: 'Contact form',
  tool: 'About the other tool', why: 'Reasons', table: 'Comparison table', cards: 'Links to the comparisons', other: 'Tools for other jobs', more: 'Links to other comparisons', sources: 'Note under the comparison tables',
  nav: 'Header', footer: 'Footer', contents: 'Table of contents', sections: 'Text of the page',

  login: 'Log in form', signup: 'Line under the form', invite: 'Form', email: 'Email', form: 'Form', under: 'Line under the form', sent: 'After sending: check your email', done: 'After the reset', panel: 'Picture and slogan', organization: 'Step 1: organization', account: 'Step 2: account', plan: 'Step 3: plan',
  'email.subject': 'Subject', 'email.preheader': 'Preview line in the inbox', 'email.pill': 'Word at the top right', 'email.subtitle': 'Line under the title', 'email.more': 'Second text', 'email.callout': 'Coloured box', 'email.line': 'Line above the comment', 'email.caption': 'Text under the code', 'email.status': 'Word for the status', 'email.sender': 'Words after the name', 'email.monthly': 'Plan in the table', 'email.submit': 'Button', 'email.note': 'Small print', 'email.reason': 'Why they get this email', 'email.rows': 'Names in the table',
  'email.since': 'Line under the number', 'email.what': 'Words for the updates', 'email.what.comment': 'One comment', 'email.what.comments': 'Several comments', 'email.what.mention': 'One mention', 'email.what.mentions': 'Several mentions', 'email.what.pin': 'One pin', 'email.what.pins': 'Several pins', 'email.what.status': 'One status change', 'email.what.statuses': 'Several status changes', 'email.what.update': 'One update', 'email.what.updates': 'Several updates of different kinds',
  'email.lines': 'Lines in the list', 'email.lines.pin': 'New pin', 'email.lines.comment': 'Comment', 'email.lines.mention': 'Mention', 'email.lines.resolved': 'Pin resolved', 'email.lines.reopened': 'Pin opened again', 'email.levels': 'Word at the top right', 'email.levels.critical': 'Urgent alerts', 'email.levels.warning': 'Warnings', 'email.levels.info': 'Other alerts',
  'email.prefs': 'Title of the box', 'email.mute': 'Button in the box', 'email.manage': 'Link after it', 'email.linkHelp': 'Text above the plain link', 'email.tagline': 'Text after “© Kommently”',
  'login.forgot': 'Forgot password link', 'under.text': 'Text before the link', 'form.linkLabel': 'Link under the form', 'form.confirm': 'Password again', 'done.linkLabel': 'Button', 'signup.text': 'Text before the link', 'panel.title': 'Slogan', 'panel.copyright': 'Name after the © year', 'organization.login': 'Line under the form', 'organization.login.text': 'Text before the link', 'organization.name': 'Workspace name', 'account.photo': 'Profile photo', 'account.confirm': 'Password again',
  'plan.trial': 'Free trial card', 'plan.trial.title': 'Name of the trial', 'plan.popular': 'Badge on the popular plan', 'plan.trialButton': 'Button for the free trial', 'plan.freeButton': 'Button for the free plan', 'plan.paidButton': 'Button for a paid plan', 'plan.trialNote': 'Small print for the free trial', 'plan.freeNote': 'Small print for the free plan', 'plan.paidNote': 'Small print for a paid plan',

  'why.label': 'Small heading above the title', 'table.label': 'Small heading above the title', 'pricing.label': 'Small heading above the title', 'faq.label': 'Small heading above the title', 'cards.label': 'Small heading above the title', 'other.label': 'Small heading above the title',

  'nav.productLabel': 'Name of the product menu', 'nav.products': 'Pages in the product menu', 'nav.products.label': 'Name in the menu', 'nav.products.text': 'Short description', 'nav.links': 'Other menu links', 'nav.links.label': 'Name in the menu', 'nav.login': 'Log in link', 'nav.primary': 'Main button',
  'footer.tagline': 'Text under the logo', 'footer.social': 'Social profiles', 'footer.email': 'Email address', 'footer.columns': 'Link columns', 'footer.columns.title': 'Column title', 'footer.columns.links': 'Links', 'footer.columns.links.label': 'Link text', 'footer.legal.label': 'Link text', 'footer.copyright': 'Name after the © year', 'footer.cookieSettings': 'Cookie settings button',

  'hero.slackCard': 'Slack message on the image', 'hero.slackCard.title': 'Channel', 'hero.slackCard.meta': 'Sender and time', 'hero.slackCard.pin': 'What happened', 'hero.slackCard.project': 'On which project', 'hero.slackCard.quote': 'Comment', 'hero.slackCard.button': 'Button text',
  'hero.before': 'Example email (the old way)', 'hero.before.questions': 'Questions in the reply', 'hero.after': 'Example pin (with Kommently)', 'hero.after.button': 'Text on the button', 'hero.after.device': 'Screen size', 'hero.after.screenshot': 'Screenshot label', 'hero.after.assigned': 'Assigned to',
  'hero.project': 'Example project card', 'hero.project.name': 'Project name', 'hero.activityTitle': 'Title of the activity list', 'hero.activity': 'Example activity', 'hero.activity.initials': 'Initials', 'hero.activity.text': 'What they did',
  'hero.filesTitle': 'Title of the file list', 'hero.files': 'Example files', 'hero.files.name': 'File name', 'hero.files.pins': 'Number of pins',
  'hero.events': 'Example events', 'hero.checks': 'Points with a check mark', 'hero.callouts': 'Notes around the image', 'hero.callouts.element': 'Note about the element', 'hero.callouts.device': 'Note about the device', 'hero.callouts.screenshot': 'Note about the screenshot', 'hero.callouts.thread': 'Example comment thread',
  'hero.workspaces': 'Example workspaces', 'hero.access': 'Example access list', 'hero.access.items.level': 'Access level', 'hero.link': 'Example review link', 'hero.members': 'Example team', 'hero.members.people': 'Initials of the people', 'hero.members.more': 'How many more', 'hero.health': 'Example status list', 'hero.health.rows': 'Rows',

  'story.quote': 'Highlighted quote', 'story.paragraphs': 'Paragraphs', 'talk.emailTitle': 'Title above the email address', 'talk.email': 'Email address', 'talk.form': 'Link to the contact form',
  'states.columns': 'Statuses', 'states.columns.cards': 'Example projects', 'deadlines.card': 'Example deadline', 'deadlines.card.steps': 'Steps', 'deadlines.reminder': 'Example reminder',
  'devices.desktop': 'Computer', 'devices.tablet': 'Tablet', 'devices.mobile': 'Phone', 'access.levels': 'Access levels', 'access.roles': 'Roles', 'access.levels.rows': 'Levels', 'access.roles.rows': 'Roles',

  'plans.badge': 'Badge on the featured plan', 'plans.free': 'Free plan', 'plans.starter': 'Starter plan', 'plans.pro': 'Pro plan', 'plans.enterprise': 'Enterprise plan', 'tiers.featureColumn': 'Heading of the first column', 'tiers.labels': 'Row names',
  'market.labels': 'Row names', 'market.labels.model': 'Pricing model', 'market.labels.includes': 'What is included', 'market.labels.team10': 'A team of 10, per month', 'market.ourModel': 'Kommently’s pricing model', 'market.tools': 'Other tools', 'market.tools.href': 'Their pricing page', 'market.tools.model': 'Pricing model', 'market.tools.includes': 'What is included', 'market.tools.team10': 'A team of 10, per month', 'market.sourcesNote': 'Text before the source links',
  'faq.more': 'Text under the questions', 'faq.moreLink': 'Link under the questions', 'faq.stillStuck': 'Box under the questions',

  'tool.values': 'What it offers', 'tool.name': 'Name of the tool', 'table.capabilityColumn': 'Heading of the first column', 'table.columns': 'Column headings', 'table.columns.tool': 'Tool', 'table.pricingLink': 'Link for Kommently’s prices', 'table.compareLink': 'Text of the links to each comparison', 'table.labels': 'Row names', 'table.kommently': 'What Kommently offers',
  'pricing.teamOf10': 'Example: a team of 10 on the other tool', 'pricing.teamOf10.how': 'How it is calculated', 'pricing.lines': 'Words before the prices', 'pricing.lines.tool': 'Before the other tool’s price', 'pricing.lines.toolTeam': 'Before the other tool’s price for a team of 10', 'pricing.lines.usTeam': 'Before our price for a team of 10', 'pricing.lines.us': 'Before our price', 'pricing.card': 'Small price card', 'pricing.card.teamTitle': 'Title for the team price', 'pricing.card.priceText': 'Text next to the price', 'pricing.card.freeTitle': 'Title for the free plan', 'pricing.card.freeText': 'Text for the free plan',
  'cards.linkText': 'Text of each link', 'sources.checkedOn': 'Date the facts were checked', 'sources.before': 'Text before the source links', 'sources.after': 'Text after the source links',

  'options.chat': 'Chat', 'options.email': 'Email', 'options.form': 'Contact form', 'options.email.email': 'Email address', 'contact.email': 'Email address', 'contact.form': 'Fields of the form', 'contact.form.name': 'Name field', 'contact.form.email': 'Email field', 'contact.form.topic': 'Topic field', 'contact.form.message': 'Message field', 'contact.form.placeholder': 'Example inside the message field', 'contact.form.button': 'Send button', 'contact.form.sending': 'Button while sending', 'contact.form.success': 'Message after sending',
};

const HELP = {
  eyebrow: 'Leave empty to hide it.', pill: 'Leave empty to hide it.',
  primary: 'The blue button. Empty the text to hide it.',
  secondary: 'Empty the text to hide it.',
  consent: 'People must tick this before they can send the form.',
  imageLabel: 'Read aloud to visitors who can’t see the picture. Not shown on the page.',
};
const PATH_HELP = {
  'hero.title': 'The main headline. Search engines read it too, so say what the page is about.',
  'brands.lead': 'Leave empty to hide it. The logos are the same on every page: change them on the Home page, under Our brands.',
  'brands.items.image': 'Without a logo, the brand name is shown.', 'brands.items.href': 'Opens in a new tab. Leave empty to show the logo without a link.',
  'hero.updated': 'Change the date when you change what the page says.',
  'contents.title': 'The list under it is made from the section titles.',
  sections: 'Click a section to change it. The numbers are part of the titles: adjust them when you add, move or remove a section.',
  'sections.items.anchor': 'For links straight to this section, such as /privacy#your-rights. Leave it as it is so old links keep working; for a new section you can leave it empty.',
  'panel.title': 'Shown next to the form on computers.', 'panel.image': 'Shown next to the form on computers, not on phones.', plan: 'Names, prices and features of the paid plans come from Plans & pricing.',
  'email.subject': 'Say clearly what the email is for. Words like “free” or “urgent”, or all capitals, can land it in spam.', 'email.preheader': 'Shown after the subject in most inboxes, not in the email itself.', 'email.rows': 'Leave a name empty to hide that row.', 'email.mute': 'Leave empty to hide the box.', 'email.callout': 'Leave empty to hide it.', 'email.caption': 'Leave empty to hide it.', 'email.tagline': 'Leave empty to hide it.', 'email.what': 'Used in the subject and next to the large number.', 'email.linkHelp': 'Shown when an email has a link people must be able to open, such as an invitation.', 'email.manage': 'Goes to their settings.',
  'sent.text': 'Reset links always work for 1 hour. Don’t say here whether the account exists: that would tell strangers who has one.',
  'organization.banner': 'Shown while new accounts start with a trial. Leave empty to hide it.', 'account.banner': 'Shown while new accounts start with a trial. Leave empty to hide it.',
  'footer.social': 'Leave one empty to hide its icon.',
  'pricing.teamOf10': 'Leave the price empty to hide this.',
  'tool.values': 'Only state what the vendor publishes on its own website.',
  'market.tools': 'Only prices the vendors publish on their own pricing pages.',
  'sources.checkedOn': 'Change this only after checking every tool’s website again.',
};
const EXAMPLE = 'Sample text inside the picture. It is only there to show how Kommently looks.';

// What one item of a list is called, for its buttons
const ITEM = {
  'brands.items': 'brand', 'faq.items': 'question', 'sections.items': 'section', points: 'bullet point', 'nav.products': 'page', 'nav.links': 'link', 'footer.columns.links': 'link', 'footer.legal': 'link', 'market.tools': 'tool', 'tool.sources': 'address', people: 'person',
  'steps.items': 'step', 'features.items': 'feature', 'why.items': 'reason', 'story.paragraphs': 'paragraph', 'hero.files': 'file', 'other.items.tools': 'tool', 'hero.checks': 'point', 'hero.before.questions': 'question',
};

const OPTION_LABELS = {
  okc: 'Check in a circle', gear: 'Settings', doc: 'Document', team: 'People', userplus: 'Add person', clip: 'Paperclip', zap: 'Lightning', warn: 'Warning', card: 'Credit card', chat: 'Speech bubble', activity: 'Activity line',
  none: 'No status', review: 'In review (blue)', changes: 'Changes requested (amber)', approved: 'Approved (green)', pdf: 'PDF', img: 'Image',
};

const sentence = (s) => s.charAt(0).toUpperCase() + s.slice(1);
// The variants of an email (email, emailReopened, …) have the same fields
const lookup = (path) => cleanPath(path).replace(/^email[A-Z]\w*\./, 'email.');
const last = (path) => path.slice(path.lastIndexOf('.') + 1);

/** "features.items.2.title" -> "features.items.title" */
export const cleanPath = (path) => path.replace(/\.\d+(?=\.|$)/g, '');
export const labelOf = (path) => {
  const clean = lookup(path);
  const key = last(clean);
  if (key === 'items' && ITEM[clean]) return `${sentence(ITEM[clean])}s`;
  return PATH_LABELS[clean] || LABELS[key] || sentence(key.replace(/([A-Z])/g, ' $1').toLowerCase());
};
export const helpOf = (path) => {
  const clean = lookup(path);
  if (PATH_HELP[clean]) return PATH_HELP[clean];
  if (/Example|on the image/.test(PATH_LABELS[clean] || '') || last(clean) === 'card') return EXAMPLE;
  return HELP[last(clean)];
};
export const itemName = (path) => ITEM[cleanPath(path)] || ITEM[last(cleanPath(path))] || 'item';
export const optionLabel = (o) => OPTION_LABELS[o] || sentence(o);

/** The text of a section of a legal page: written with marks for subheadings, bullets, bold and links. */
export const isRichText = (path) => /^sections\.items\.\d+\.text$/.test(path);

/** Notes about words in a text that the website fills in by itself. */
const TOKENS = { terms: 'a link to the Terms of service', privacy: 'a link to the Privacy policy', starterPrice: 'the price of Starter', proPrice: 'the price of Pro', price: 'our lowest paid price', members: 'its team members', plan: 'its plan name', freeProjects: 'projects on the free plan', freeMembers: 'members on the free plan', checkedOn: 'the date in Comparison facts', trial: 'the length of the trial', trialDays: 'the number of trial days', organization: 'the workspace name they entered', inviter: 'who invited them', project: 'the project or workspace' };
export function filledIn(text, path = '') {
  const words = [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].filter((w) => TOKENS[w]);
  if (words.length) return `Filled in automatically, keep as written: ${words.map((w) => `{${w}} = ${TOKENS[w]}`).join(', ')}.`;
  if (/\b30-day\b/.test(text) && !isRichText(path)) return '“30-day” changes by itself when the trial length does.';
  return null;
}
