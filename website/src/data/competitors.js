// Comparison pages (/compare and /compare/<slug>).
// Every competitor fact below was read on the vendor's own website (homepage
// and pricing page) on COMPARED_ON. Keep it factual: no claims from memory or
// third-party sites; null means "not stated on their site". Re-check each
// vendor and update COMPARED_ON before relying on it. Prices are the
// published USD list prices, monthly billing unless noted.
export const COMPARED_ON = '9 December 2026';

// Rows of the feature table: [key, label]
export const ROWS = [
  ['setup', 'How reviewers open the site'],
  ['noInstall', 'Nothing to install on the site or in the browser'],
  ['docs', 'PDFs and images in the same tool'],
  ['devInfo', 'Developer details on comments (console errors, browser)'],
  ['board', 'Task board with assignees'],
  ['integrations', 'Integrations'],
  ['free', 'Free plan'],
  ['from', 'Paid plans from'],
];

// Kommently's own column. {price}, {members}, {plan}, {freeProjects} and {freeMembers}
// in any text are filled from the live plans (/api/plans) by ComparePage; the
// fallbacks there match server/config/plans.js.
export const KOMMENTLY = {
  setup: 'Paste the URL; the site loads in Kommently',
  noInstall: true,
  docs: true,
  devInfo: 'Yes, on every plan: page, device, screenshot, console errors, failed requests',
  board: 'Kanban board, assignees and priorities ({plan} and up)',
  integrations: 'Slack, Jira, Discord, Microsoft Teams ({plan} and up)',
  free: '{freeProjects} projects, {freeMembers} members',
  from: '{price}/mo for up to {members} members',
};

export const RIVALS = [
  {
    slug: 'pastel',
    name: 'Pastel',
    site: 'https://usepastel.com/',
    sources: ['https://usepastel.com/', 'https://usepastel.com/plans'],
    summary: 'Pastel is a website annotation tool for agencies and marketing teams. It layers comments on live websites through a shared link.',
    values: {
      setup: 'Share a link; Pastel layers comments on the live site through its proxy',
      noInstall: true,
      docs: true,
      devInfo: null,
      board: 'Assignees, labels and deadlines',
      integrations: 'Trello, Asana, Jira, ClickUp, Monday, Zapier (Team plan)',
      free: '1 user, 1 canvas',
      from: '$35/mo (2 users, 3 canvases); $29/mo billed yearly',
    },
    weWin: [
      'A lower starting price: {price}/mo covers up to {members} members, where Pastel Pro covers 2 users.',
      'Developer details saved with each pin on every plan: console errors and failed requests, not only a screenshot.',
      'New pins and comments in Slack, Discord or Microsoft Teams, and Jira issues on Starter.',
    ],
    chooseUs: 'Choose Kommently if you want developer details on every comment and a lower price for the whole team.',
    stats: [
      { big: '{price}', title: 'One price for up to {members} members', text: 'Pastel Pro is $35/mo for 2 users. Its Team plan starts at $119/mo for 5 users, then $24 for each extra user.' },
      { big: 'Every plan', title: 'Developer details on every pin', text: 'Each comment saves the page, device, a screenshot, console errors and failed requests, on every Kommently plan, the free plan included.' },
      { big: '4', title: 'Chat and issue-tracker integrations', text: 'Slack, Discord and Microsoft Teams notifications and Jira issues on {plan} and up. Pastel lists its project-tool integrations on its Team plan.' },
    ],
    // Published monthly prices for a team of 10
    teamOf10: { price: '$239/mo', how: 'Pastel Team: $119/mo for 5 users, plus 5 × $24' },
  },
  {
    slug: 'ruttl',
    name: 'Ruttl',
    site: 'https://ruttl.com/',
    sources: ['https://ruttl.com/', 'https://ruttl.com/pricing', 'https://ruttl.com/features/comment-on-website'],
    summary: 'Ruttl is a feedback tool for live websites, web apps, mobile apps, images and PDFs.',
    values: {
      setup: 'Paste the URL when creating a project',
      noInstall: 'For websites; mobile apps need an npm package',
      docs: true,
      devInfo: null,
      board: true,
      integrations: 'Trello, Slack, Asana, Jira, ClickUp, Zapier',
      free: 'Up to 5 users, 1 project, 5 pages, 10 comments',
      from: '$18 per user/mo',
    },
    weWin: [
      'One price for the team (up to {members} members on {plan}) instead of a price per user.',
      'Developer details on every plan: console errors and failed requests.',
      'A free plan without a cap on pages or comments.',
    ],
    chooseUs: 'Choose Kommently if you want one price for the team and developer details on every comment.',
    stats: [
      { big: '{price}', title: 'For the team, not per person', text: 'Ruttl Pro is $18 per user per month, so the price grows with each person. Kommently {plan} covers up to {members} members.' },
      { big: 'Every plan', title: 'Developer details on every pin', text: 'Each comment saves the page, device, a screenshot, console errors and failed requests, on every Kommently plan, the free plan included.' },
      { big: 'Free', title: 'No page or comment caps on the free plan', text: 'The free plan has {freeProjects} projects and {freeMembers} members, with no limit on pages or comments. Ruttl’s free plan allows 5 pages and 10 comments.' },
    ],
    // Published monthly prices for a team of 10
    teamOf10: { price: '$180/mo', how: 'Ruttl Pro: 10 × $18 per user' },
  },
  {
    slug: 'bugherd',
    name: 'BugHerd',
    site: 'https://bugherd.com/',
    sources: ['https://bugherd.com/', 'https://bugherd.com/pricing'],
    summary: 'BugHerd is a website feedback and bug tracker for agencies. It runs from a JavaScript snippet on the site or a browser extension.',
    values: {
      setup: 'A JavaScript snippet on the site, or a browser extension',
      noInstall: false,
      docs: true,
      devInfo: 'Browser, OS and screen size; console logs and session replay on Premium',
      board: true,
      integrations: 'Slack, Teams, Trello, GitHub and more; Jira, Asana, ClickUp on Premium',
      free: 'No (7-day trial)',
      from: '$50/mo (5 members); $42/mo billed yearly',
    },
    weWin: [
      'Nothing to install: no snippet on the site and no browser extension.',
      'A free plan, and paid plans from a fraction of the price.',
      'Console errors and failed requests on every plan, not only the top tier.',
    ],
    chooseUs: 'Choose Kommently if you can’t or don’t want to install anything on client sites, and want developer details on every plan.',
    stats: [
      { big: '0', title: 'Nothing to install', text: 'No snippet on client sites and no browser extension. Paste a URL and review, even pages behind a login.' },
      { big: '{price}', title: 'Paid plans from {price}/mo', text: 'For up to {members} members, plus a free plan. BugHerd starts at $50/mo for 5 members, with a 7-day trial.' },
      { big: 'Every plan', title: 'Console errors on every plan', text: 'BugHerd includes console logs on its Premium plan. Kommently saves console errors and failed requests with every pin, on every plan.' },
    ],
    // Published monthly prices for a team of 10
    teamOf10: { price: '$80/mo', how: 'BugHerd Studio: $80/mo for 10 members' },
  },
  {
    slug: 'marker-io',
    name: 'Marker.io',
    site: 'https://marker.io/',
    sources: ['https://marker.io/', 'https://marker.io/pricing'],
    summary: 'Marker.io is a website feedback and monitoring tool. Clients and QA testers report issues from the live or staging site through an embedded widget or a browser extension.',
    values: {
      setup: 'A few lines of code on the site, or a browser extension',
      noInstall: false,
      docs: null,
      devInfo: 'Browser, OS, screen size; console logs and session replay from Team',
      board: 'Statuses and assignees',
      integrations: 'Trello, Asana, ClickUp, GitHub, Linear and more; Jira from Team',
      free: 'No (15-day trial)',
      from: '$59/mo (3 members); $39/mo billed yearly',
    },
    weWin: [
      'Nothing to install on the site or in the browser.',
      'PDFs and images reviewed in the same projects as websites.',
      'A free plan, and Jira on every paid plan instead of from the Team plan.',
    ],
    chooseUs: 'Choose Kommently if you review sites and documents with a team, without installing a widget, at a lower price.',
    stats: [
      { big: '0', title: 'Nothing to install', text: 'No snippet on client sites and no browser extension. Paste a URL and review, even pages behind a login.' },
      { big: '3', title: 'Websites, PDFs and images', text: 'Review PDFs and images in the same projects as websites, with the same pins and comment threads.' },
      { big: '{price}', title: 'Jira from {price}/mo', text: 'Kommently connects Jira on {plan} and up. On Marker.io the Jira integration is on the Team plan, $199/mo billed monthly.' },
    ],
    // Published monthly prices for a team of 10
    teamOf10: { price: '$101/mo', how: 'Marker.io Starter: $59/mo for 3 members, plus 7 × $6' },
  },
  {
    slug: 'feedbucket',
    name: 'Feedbucket',
    site: 'https://www.feedbucket.app/',
    sources: ['https://www.feedbucket.app/', 'https://www.feedbucket.app/pricing'],
    summary: 'Feedbucket is a website feedback tool for agencies. A script tag or WordPress plugin on the site lets clients leave feedback from their normal browser, synced with your project tool.',
    values: {
      setup: 'A script tag in the page head, or the WordPress plugin',
      noInstall: false,
      docs: 'Feedback on images',
      devInfo: 'Device, browser, viewport; console logs on Business',
      board: 'Statuses synced with your project tool',
      integrations: 'Asana, Jira, ClickUp, Trello, Slack, Linear, GitHub and more',
      free: 'No (14-day trial)',
      from: '$49/mo (2 team members)',
    },
    weWin: [
      'Nothing to add to the site: no script and no plugin.',
      'PDF review, and a free plan.',
      'Up to {members} members on the first paid plan, where Feedbucket Pro includes 2 team members.',
    ],
    chooseUs: 'Choose Kommently if you review sites you can’t change, plus PDFs, at a lower price.',
    stats: [
      { big: '0', title: 'Nothing to add to the site', text: 'No script tag and no WordPress plugin, so you can review sites you can’t change.' },
      { big: '{members}', title: 'Members on the first paid plan', text: 'Kommently {plan} is {price}/mo for up to {members} members. Feedbucket Pro is $49/mo for 2 team members.' },
      { big: 'Free', title: 'A free plan, and PDF review', text: 'Start free with {freeProjects} projects, and review PDFs as well as websites and images.' },
    ],
  },
  {
    slug: 'webvizio',
    name: 'Webvizio',
    site: 'https://webvizio.com/',
    sources: ['https://webvizio.com/', 'https://webvizio.com/pricing/'],
    summary: 'Webvizio is a feedback and bug reporting tool for websites. You paste a URL for public sites and use its Chrome extension for pages behind a login and for bug reports with technical data.',
    values: {
      setup: 'Paste the URL; Chrome extension for logged-in pages',
      noInstall: 'For public pages; the extension for logged-in pages and bug reports',
      docs: 'PDFs, images and Figma files',
      devInfo: 'Console and network logs with the extension',
      board: true,
      integrations: 'Trello, Jira, ClickUp, Slack, Zapier, Figma',
      free: 'No (7-day trial)',
      from: '$8/mo (Solo, no guests); $28/mo with guests',
    },
    weWin: [
      'Pages behind a login and developer details without a browser extension.',
      'A free plan.',
      'Discord and Microsoft Teams notifications.',
    ],
    chooseUs: 'Choose Kommently if nobody should install anything, even for logged-in pages.',
    stats: [
      { big: '0', title: 'No extension, even behind a login', text: 'Pages behind a login open in Kommently without a browser extension. Webvizio uses its Chrome extension for logged-in pages.' },
      { big: 'Every plan', title: 'Developer details without an extension', text: 'Console errors and failed requests are saved with each pin, with nothing installed in the browser.' },
      { big: '4', title: 'Slack, Jira, Discord and Teams', text: 'New pins and comments in Slack, Discord or Microsoft Teams, and a Jira issue for each new pin, on {plan} and up.' },
    ],
  },
  {
    slug: 'zipboard',
    name: 'zipBoard',
    site: 'https://zipboard.co/',
    sources: ['https://zipboard.co/', 'https://zipboard.co/pricing/'],
    summary: 'zipBoard is a review and approval tool for documents, drawings, eLearning courses and websites.',
    values: {
      setup: 'One shared link, in the browser',
      noInstall: true,
      docs: 'PDFs, drawings, images, eLearning courses',
      devInfo: 'Browser, OS and screen size',
      board: true,
      integrations: 'Jira, Slack, Microsoft Teams, Wrike, Procore, Zapier (Agency plan)',
      free: 'No (14-day trial)',
      from: '$99/mo (20 content pieces)',
    },
    weWin: [
      'A much lower price, set per team instead of per content piece.',
      'Console errors and failed requests captured on website pins.',
      'Made for web teams: desktop, tablet and mobile views, pages behind a login, Discord alerts.',
    ],
    chooseUs: 'Choose Kommently if you mostly review websites and want a lower price.',
    stats: [
      { big: '{price}', title: 'Priced per team, not per content piece', text: 'Kommently {plan} is {price}/mo for up to {members} members. zipBoard starts at $99/mo for up to 20 content pieces.' },
      { big: 'Every pin', title: 'Console errors and failed requests', text: 'Website pins save console errors and failed requests as well as the page, device and a screenshot.' },
      { big: '3', title: 'Desktop, tablet and mobile views', text: 'Switch a live site between desktop, tablet and mobile widths, and review pages behind a login.' },
    ],
  },
  {
    slug: 'atarim',
    name: 'Atarim',
    site: 'https://atarim.io/',
    sources: ['https://atarim.io/', 'https://atarim.io/pricing/'],
    summary: 'Atarim describes itself as an AI agency that does client work for agencies, with a feedback toolbar on live client sites, approvals and rollback.',
    values: {
      setup: 'A toolbar on the live site',
      noInstall: 'Toolbar; works with WordPress',
      docs: null,
      devInfo: 'Console log on escalations',
      board: true,
      integrations: 'WordPress, an MCP bridge to other tools',
      free: '200 credits once, 1 site',
      from: '$67/mo (credits-based)',
    },
    weWin: [
      'A focused review tool with simple monthly plans, no credits.',
      'PDFs and images next to websites.',
      'Slack, Jira, Discord and Microsoft Teams integrations.',
    ],
    chooseUs: 'Choose Kommently if you want a straightforward review tool your team controls, at a predictable price.',
    stats: [
      { big: '{price}', title: 'Simple monthly plans, no credits', text: 'Kommently is {price}/mo for up to {members} members. Atarim Pro is $67/mo with a monthly credit allowance.' },
      { big: '3', title: 'Websites, PDFs and images', text: 'Review PDFs and images in the same projects as websites, with the same pins and comment threads.' },
      { big: '4', title: 'Slack, Jira, Discord and Teams', text: 'New pins and comments in Slack, Discord or Microsoft Teams, and a Jira issue for each new pin, on {plan} and up.' },
    ],
  },
];

// Tools for other jobs: listed on /compare without a page of their own
export const OTHER_TOOLS = [
  {
    title: 'Creative proofing and approvals',
    text: 'Approval workflows for creative files and campaigns, priced for marketing and creative operations teams.',
    tools: [
      ['Filestage', 'https://filestage.io/'],
      ['Ziflow', 'https://www.ziflow.com/'],
      ['PageProof', 'https://pageproof.com/'],
      ['ReviewStudio', 'https://www.reviewstudio.com/'],
      ['Frame.io', 'https://frame.io/'],
      ['Wipster', 'https://www.wipster.io/'],
    ],
  },
  {
    title: 'Product feedback and bug capture',
    text: 'Feedback platforms, widgets and bug-recording extensions that collect feedback and bug reports from the users and testers of a software product.',
    tools: [
      ['Usersnap', 'https://usersnap.com/'],
      ['Userback', 'https://userback.io/'],
      ['Jam', 'https://jam.dev/'],
    ],
  },
  {
    title: 'Surveys and customer experience',
    text: 'On-site surveys, NPS and sentiment analysis for website visitors and app users.',
    tools: [
      ['Mopinion', 'https://mopinion.com/'],
      ['Qualaroo', 'https://qualaroo.com/'],
    ],
  },
];
