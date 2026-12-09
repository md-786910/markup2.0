// Seeded blog posts 7–9. Product claims here must match what Kommently does.
module.exports = [
  {
    slug: 'client-feedback-management',
    title: 'Client Feedback Management: A Practical System for Agencies and Freelancers',
    excerpt: 'Client feedback arrives by email, chat, calls and screenshots. Here is a simple system to collect it in one place, turn it into tasks and close every round without losing anything.',
    category: 'project-management',
    tags: ['Client feedback', 'Agencies', 'Workflow'],
    image: { file: 'client-feedback-management.webp', alt: 'Three columns of feedback cards labelled open, in progress and resolved, with numbered pins' },
    publishedAt: '2026-11-02T09:00:00Z',
    seo: {
      metaTitle: 'Client Feedback Management: A System for Agencies',
      metaDescription: 'A practical client feedback management system for agencies and freelancers: one place for feedback, clear owners, review rounds and a simple way to close each one.',
      focusKeyword: 'client feedback management',
      secondaryKeywords: ['manage client feedback', 'client feedback process', 'agency client feedback', 'collect client feedback'],
      ogTitle: 'A practical system for managing client feedback',
      ogDescription: 'Collect client feedback in one place, turn it into tasks and close every round.',
    },
    content: `
<p>Ask any agency what slows projects down and "waiting for feedback" and "making sense of feedback" will be near the top of the list. Clients send notes by email, mention changes on calls, forward screenshots from their phone and reply to old threads with new requests. Each message is reasonable on its own. Together they become a pile that someone has to sort, interpret and track.</p>
<p><strong>Client feedback management</strong> is the system that turns that pile into a list of clear tasks. This guide describes a simple one that works for small agencies and freelancers alike.</p>

<h2>Why client feedback gets messy</h2>
<ul>
  <li><strong>Too many channels.</strong> Feedback is spread across email, chat, calls and documents.</li>
  <li><strong>Unclear references.</strong> "The image on the services page" may mean one of six images.</li>
  <li><strong>Several voices.</strong> Different people on the client side want different things.</li>
  <li><strong>No visible status.</strong> The client cannot see what has been done, so they repeat requests.</li>
  <li><strong>Open-ended rounds.</strong> Feedback keeps arriving after the round should have closed.</li>
</ul>

<h2>The four parts of a feedback system</h2>
<h3>1. One place for feedback</h3>
<p>Choose a single home for all feedback on a project and say so at kickoff. When a client sends a note by email, copy it into that place yourself and reply with a link. Within a few rounds, most clients will start there on their own.</p>
<h3>2. Feedback tied to the work</h3>
<p>Feedback should sit on the thing it is about: a pin on the page, a comment on a specific spot in a PDF. This removes the guessing about which image or which paragraph the client meant.</p>
<h3>3. Every item has an owner and a status</h3>
<p>Each piece of feedback becomes a task with one person responsible. It is open, then resolved when done. If something is declined, reply with the reason and resolve it, so nothing stays in limbo.</p>
<h3>4. Rounds with a start and an end</h3>
<p>Group feedback into review rounds. Announce when a round opens, set a date when it closes, and send a short summary when you have worked through it.</p>

<h2>Setting expectations at kickoff</h2>
<p>Most feedback problems can be prevented in the first meeting. Agree on:</p>
<ul>
  <li><strong>Who gives feedback</strong> and who makes the final decision when opinions differ.</li>
  <li><strong>How many review rounds</strong> are included in the project.</li>
  <li><strong>Where feedback goes</strong> and how the client can see progress.</li>
  <li><strong>How long each round lasts</strong>, for example five working days.</li>
  <li><strong>What counts as a change request</strong> outside the agreed scope.</li>
</ul>
<p>Write these down in a short project guide and share it with everyone on the client side, not only your main contact.</p>

<h2>Handling conflicting feedback</h2>
<p>When the marketing director asks for a bigger headline and the CEO asks for a smaller one, do not choose between them yourself. Reply in the thread, tag both people and the agreed decision maker, and wait for a decision. Keeping that discussion next to the work means the decision is recorded where the next person will look.</p>

<h2>Turning feedback into tasks</h2>
<p>Not all feedback is equal. When triaging a round:</p>
<ol>
  <li>Group duplicates and reply that they are covered by an existing item.</li>
  <li>Mark urgent items, such as wrong prices or legal text, as high priority.</li>
  <li>Assign each item to the designer, developer or copywriter who will make the change.</li>
  <li>Add due dates where the timeline matters.</li>
  <li>Flag anything that is out of scope and discuss it separately.</li>
</ol>

<h2>An example week</h2>
<p>On Monday the agency opens review round two of a client website and sends the client a link. By Wednesday, the client team has left feedback on the homepage, the pricing page and the contact form. On Thursday the project manager triages it: two duplicates merged, one out-of-scope request moved to a separate quote, everything else assigned. By Friday most items are resolved, and the client receives a short note listing what was changed and what is still open. Round three opens the following Monday with a clean list.</p>

<h2>Managing client feedback in Kommently</h2>
<p>Kommently is built around this kind of workflow. You can create a workspace for each client to keep their projects together, and add websites, PDFs and images as projects. Feedback is pinned on the page or document, and each pin has a thread where people reply, mention teammates and attach files.</p>
<p>Pins can be assigned, given a priority, a due date and labels, and moved from open to resolved, with a task board to see everything at a glance. A project status (In review, Changes requested or Approved) shows where each project stands. On paid plans you can save versions to separate review rounds and set a feedback deadline, with a reminder sent the day before. To keep the client informed, share a view-only review link, with an optional password and end date, so they can see the pins and progress without an account. See <a href="/pricing">plans and pricing</a> for what each plan includes.</p>

<h2>Conclusion</h2>
<p>Good client feedback management is less about software and more about agreements: one place, feedback tied to the work, clear owners and rounds that end. A tool that supports those agreements makes them easy to keep.</p>
<p>For the step-by-step process behind each round, read <a href="/blog/website-review-workflow">how to build a website review workflow</a>, or <a href="/pricing">try Kommently free</a> on your next client project.</p>
`,
  },
  {
    slug: 'visual-website-collaboration',
    title: 'Visual Website Collaboration: How Teams Review Sites Together',
    excerpt: 'Visual collaboration means discussing a website on the website itself. Learn how it changes the way designers, developers, marketers and clients work together on a site.',
    category: 'website-feedback',
    tags: ['Visual feedback', 'Collaboration', 'Remote teams'],
    image: { file: 'visual-website-collaboration.webp', alt: 'A browser window with pins on the page and avatars of three teammates reviewing it together' },
    publishedAt: '2026-10-27T09:00:00Z',
    seo: {
      metaTitle: 'Visual Website Collaboration: Review Sites Together',
      metaDescription: 'What visual website collaboration is, why it beats long email threads, and how to set it up so designers, developers, marketers and clients review sites together.',
      focusKeyword: 'visual website collaboration',
      secondaryKeywords: ['visual collaboration', 'collaborate on a website', 'website collaboration tool', 'team website review'],
      ogTitle: 'How teams collaborate visually on websites',
      ogDescription: 'Discuss a website on the website itself, and keep every decision next to the work.',
    },
    content: `
<p>A website is built by many people. A designer shapes the layout, a copywriter writes the text, a developer builds it, a marketer worries about conversions and a client has the final say. Yet the conversation about the site usually happens somewhere else: in email, chat, meetings and documents that describe the site in words.</p>
<p><strong>Visual website collaboration</strong> brings the conversation onto the site itself. Instead of describing what you mean, you point at it.</p>

<h2>What visual collaboration means</h2>
<p>Visual collaboration is a way of working where comments, questions and decisions are attached to the thing they are about. For websites, that means comments pinned to elements on the live page, visible to everyone working on the project, with the discussion kept next to the pin.</p>
<p>It sounds like a small change. In practice it removes most of the translation work that happens when someone turns an email into a list of changes.</p>

<h2>Why it works better than text alone</h2>
<h3>Less ambiguity</h3>
<p>"Make the button stand out" leaves room for interpretation. A pin on the exact button, on the exact page, at the exact screen width, does not.</p>
<h3>Shared context</h3>
<p>Everyone sees the same comments on the same page. A developer reading a designer's note sees the element it refers to, and the copywriter sees that someone already flagged a heading before writing the same comment twice.</p>
<h3>Decisions where you will look for them</h3>
<p>Six weeks after launch, someone asks why the pricing table has three columns instead of four. If the discussion happened on the pin, the answer is still there.</p>
<h3>Easier for non-technical people</h3>
<p>Clients and stakeholders do not need to learn project management software. Clicking on what you want to comment on is intuitive for anyone.</p>

<h2>Who takes part and what they need</h2>
<ul>
  <li><strong>Designers</strong> want to check that the build matches the design, at every screen size.</li>
  <li><strong>Developers</strong> need precise, reproducible reports with technical details.</li>
  <li><strong>Copywriters</strong> need to see text in context, including how it wraps on small screens.</li>
  <li><strong>Marketers</strong> focus on messages, calls to action and forms.</li>
  <li><strong>Clients</strong> want to see progress and know that their feedback has been handled.</li>
</ul>
<p>A good collaboration setup serves all of them from the same page, without forcing everyone into the same level of detail.</p>

<h2>Synchronous and asynchronous collaboration</h2>
<p>Some reviews happen live: a designer and developer looking at a page together, or a walkthrough with the client. Most happen asynchronously, with people leaving comments whenever they have time, often in different time zones.</p>
<p>Visual collaboration supports both. In a live session, people see new pins appear as others add them and can discuss on the spot. Asynchronously, the pins and threads wait for the next person, with notifications to bring them back when something needs their attention.</p>

<h2>Setting up visual collaboration on your team</h2>
<ol>
  <li><strong>Pick one place</strong> for all comments on a site and agree to use it.</li>
  <li><strong>Decide who can do what.</strong> Some people should be able to comment, others only view.</li>
  <li><strong>Agree on a status flow</strong>, at minimum open and resolved.</li>
  <li><strong>Tune notifications</strong> so people hear about comments that concern them without being flooded.</li>
  <li><strong>Connect your chat tool</strong> if your team lives in one, so new feedback shows up where people already are.</li>
</ol>

<h2>An example: a product launch page</h2>
<p>A software company is launching a new feature page. The product marketer pins a comment on the headline asking for a shorter version. The copywriter replies in the thread with two options. The designer pins a note on the hero image on the mobile view, where it crops awkwardly, and assigns it to the developer. The developer opens the pin, sees the screen width and the element, fixes it and resolves the pin. The head of marketing checks the page on Thursday, sees three pins left, and approves the rest. Nobody wrote an email.</p>

<h2>Visual website collaboration in Kommently</h2>
<p>In Kommently, the whole team reviews the real website together. Pins sit on page elements and can be viewed at desktop, tablet and mobile widths. Each pin has a thread with mentions and attachments, and can be assigned, prioritized and resolved.</p>
<p>Changes appear in real time for everyone with the project open, and you can see who else is viewing it. Notifications arrive in the app and by email, with digests and per-project muting, and new pins and comments can be posted to Slack, Discord or Microsoft Teams. Each person gets an access level per workspace or project: Can manage, Can comment or Can view. Learn more on the <a href="/website-review">website review</a> and <a href="/teams">teams</a> pages.</p>

<h2>Conclusion</h2>
<p>Visual website collaboration replaces descriptions with pointing. It makes feedback clearer, keeps decisions next to the work and lets every role contribute in the way that suits them. If your team still discusses websites mostly in email, moving the conversation onto the page is one of the simplest improvements you can make.</p>
<p>Read about <a href="/blog/real-time-team-collaboration">real-time team collaboration</a> for distributed teams, or <a href="/pricing">try Kommently free</a>.</p>
`,
  },
  {
    slug: 'website-review-workflow',
    title: 'How to Build a Website Review Workflow That Actually Finishes',
    excerpt: 'A website review workflow turns scattered opinions into a predictable process. Here is a step-by-step workflow with roles, rounds, deadlines and a clear definition of done.',
    category: 'project-management',
    tags: ['Workflow', 'Website feedback', 'Agencies'],
    image: { file: 'website-review-workflow.webp', alt: 'A horizontal workflow of four connected steps from first review to launch, each with a small status marker' },
    publishedAt: '2026-10-21T09:00:00Z',
    seo: {
      metaTitle: 'Website Review Workflow: A Step-by-Step Process',
      metaDescription: 'Build a website review workflow that finishes: clear roles, review rounds, feedback deadlines, triage, fixes and a simple definition of done before launch.',
      focusKeyword: 'website review workflow',
      secondaryKeywords: ['website review process', 'website feedback workflow', 'review rounds', 'website launch process'],
      ogTitle: 'A website review workflow that actually finishes',
      ogDescription: 'Roles, rounds, deadlines and a definition of done for every website review.',
    },
    content: `
<p>Many website projects do not slow down during design or development. They slow down in review. Feedback trickles in, new reviewers appear late, old comments resurface, and the launch date moves. The cause is rarely the people involved. It is the lack of a shared <strong>website review workflow</strong>.</p>
<p>This article lays out a workflow you can adapt for your team or agency, from the first review to launch.</p>

<h2>What a review workflow defines</h2>
<p>A workflow answers five questions before the review starts:</p>
<ul>
  <li><strong>Who</strong> reviews, and who decides?</li>
  <li><strong>What</strong> is being reviewed in this round?</li>
  <li><strong>Where</strong> does feedback go?</li>
  <li><strong>When</strong> does the round close?</li>
  <li><strong>How</strong> do we know we are done?</li>
</ul>

<h2>Step 1: Define roles</h2>
<p>Keep the list of roles short:</p>
<ul>
  <li><strong>Reviewers</strong> give feedback within the round.</li>
  <li><strong>The decision maker</strong> resolves conflicts and signs off on the round.</li>
  <li><strong>The coordinator</strong> (often a project manager) triages feedback and assigns it.</li>
  <li><strong>Makers</strong> (designers, developers, writers) make the changes and resolve the items.</li>
</ul>
<p>One person can hold several roles on a small team. What matters is that everyone knows who decides.</p>

<h2>Step 2: Plan the rounds</h2>
<p>Split the review into rounds with a clear focus. A common pattern for a new site:</p>
<ol>
  <li><strong>Round 1, structure and design:</strong> layouts, navigation, visual design on desktop.</li>
  <li><strong>Round 2, content and responsiveness:</strong> final text and images, tablet and mobile views.</li>
  <li><strong>Round 3, final check:</strong> forms, links, small details, and confirmation that earlier feedback was fixed.</li>
</ol>
<p>Saying "this round is about structure" stops reviewers from spending their time on typos in placeholder text.</p>

<h2>Step 3: Open the round</h2>
<p>Send reviewers a short message with the link, the focus of the round, the deadline and a reminder of how to leave feedback: one comment per issue, pinned on the exact element, with the device size if it matters.</p>

<h2>Step 4: Collect feedback in one place</h2>
<p>All feedback goes into the review tool. When someone sends feedback another way, the coordinator moves it in and replies with a link. This keeps a single list of everything that has been asked for.</p>

<h2>Step 5: Close the round and triage</h2>
<p>When the deadline passes, the coordinator works through the feedback:</p>
<ul>
  <li>Merge duplicates.</li>
  <li>Send conflicts to the decision maker.</li>
  <li>Set priorities: launch blockers first.</li>
  <li>Assign each item to a maker.</li>
  <li>Move out-of-scope requests to a separate list.</li>
</ul>
<p>Feedback that arrives after the deadline goes into the next round, unless it is a blocker.</p>

<h2>Step 6: Fix, resolve and verify</h2>
<p>Makers fix their items and mark them resolved, adding a short note when the fix is not obvious. The person who raised an item checks it in the next round and reopens it if the problem remains. Reopening, rather than adding a new comment, keeps the history together.</p>

<h2>Step 7: Define done</h2>
<p>A review is done when:</p>
<ul>
  <li>There are no open high-priority items.</li>
  <li>Remaining items are consciously moved to after launch.</li>
  <li>The decision maker has confirmed the site is ready.</li>
</ul>
<p>Write this definition down at the start. It prevents the endless "one more thing" that pushes launches back.</p>

<h2>Common mistakes</h2>
<ul>
  <li><strong>Inviting everyone to every round.</strong> More reviewers means more conflicts. Invite the people who need to see that round.</li>
  <li><strong>No deadline.</strong> Without an end date, a round never closes.</li>
  <li><strong>Reviewing a moving target.</strong> If the site changes during the round, reviewers comment on different versions.</li>
  <li><strong>Silent declines.</strong> If you decide not to make a change, say so in the thread.</li>
</ul>

<h2>Running this workflow in Kommently</h2>
<p>Kommently maps onto these steps. Create a website project from the site's address and invite the team; each person gets Can manage, Can comment or Can view access. Reviewers pin feedback on elements at desktop, tablet or mobile size, and each pin records the page, a screenshot and technical details for developers.</p>
<p>The coordinator can assign pins, set priority, due dates and labels, and follow progress on a task board; makers resolve pins and reviewers can reopen them. The project status shows In review, Changes requested or Approved. On paid plans, saving a version marks the end of a round, so you can view each round's pins separately, and a feedback deadline closes the round with a reminder the day before. Details are on the <a href="/website-review">website review</a> page.</p>

<h2>Conclusion</h2>
<p>A website review workflow does not need to be complicated. Define who decides, split the review into focused rounds, give each round a deadline and agree on what done means. The result is fewer surprises, fewer rounds and launches that happen on the planned date.</p>
<p>Use our <a href="/blog/website-design-review-checklist">website design review checklist</a> for what to check in each round, and <a href="/pricing">start a free trial</a> to run your next review in Kommently.</p>
`,
  },
];
