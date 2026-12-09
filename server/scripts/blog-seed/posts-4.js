// Seeded blog posts 10–12. Product claims here must match what Kommently does.
module.exports = [
  {
    slug: 'real-time-team-collaboration',
    title: 'Real-Time Team Collaboration for Remote Design and Web Teams',
    excerpt: 'Remote teams need to work together without being online at the same time. Learn how to combine real-time and asynchronous collaboration so design and web projects keep moving.',
    category: 'productivity',
    tags: ['Remote teams', 'Collaboration', 'Workflow'],
    image: { file: 'real-time-team-collaboration.webp', alt: 'Four teammate avatars connected around a shared page with a live comment appearing' },
    publishedAt: '2026-10-15T09:00:00Z',
    seo: {
      metaTitle: 'Real-Time Team Collaboration for Remote Web Teams',
      metaDescription: 'How remote design and web teams combine real-time and asynchronous collaboration: shared context, live updates, sensible notifications and clear ownership.',
      focusKeyword: 'real-time team collaboration',
      secondaryKeywords: ['remote team collaboration', 'real-time collaboration', 'asynchronous collaboration', 'collaboration for web teams'],
      ogTitle: 'Real-time collaboration for remote web teams',
      ogDescription: 'Combine live and asynchronous work so design and web projects keep moving.',
    },
    content: `
<p>Remote and hybrid work changed how design and web teams collaborate. The designer might be in Lisbon, the developer in Bangalore and the client in Toronto. Meetings that include everyone are hard to schedule, and long email threads move slowly. Teams need <strong>real-time team collaboration</strong> when they are online together, and good asynchronous habits for the rest of the time.</p>
<p>This article looks at how to combine the two, specifically for teams reviewing websites and design work.</p>

<h2>Real-time versus asynchronous</h2>
<p>Real-time collaboration means people work on the same thing at the same moment and see each other's changes immediately. Asynchronous collaboration means people contribute when they are available, and the work waits for them in between.</p>
<p>Neither is better on its own. Real-time work is fast for decisions and unblocking. Asynchronous work respects time zones and focus time. The best remote teams use the same tool for both, so nothing has to be copied from one place to another.</p>

<h2>What real-time collaboration needs</h2>
<h3>Live updates</h3>
<p>When someone adds a comment, others on the same project should see it without refreshing. During a live review, this keeps everyone looking at the same state.</p>
<h3>Presence</h3>
<p>Knowing who else is looking at the project right now tells you whether to ask a quick question in the thread or wait.</p>
<h3>Shared context</h3>
<p>Everyone should see the same page, the same comments and the same status. Screenshots shared in chat break this: each person sees a different snapshot.</p>

<h2>What asynchronous collaboration needs</h2>
<h3>Self-explanatory comments</h3>
<p>An asynchronous comment must make sense without a conversation. It should say what, where and why, and carry enough context for someone in another time zone to act on it.</p>
<h3>Clear ownership</h3>
<p>If nobody owns a comment, everyone assumes someone else will handle it. Assign each item to one person.</p>
<h3>Notifications that respect attention</h3>
<p>People need to hear about mentions and assignments without being interrupted by every reply. Digests and per-project muting help.</p>
<h3>Status at a glance</h3>
<p>When someone comes online, they should see what changed and what is still open in seconds, not by reading a long thread.</p>

<h2>Practical habits for remote web teams</h2>
<ul>
  <li><strong>Hand over at the end of the day.</strong> Leave a short note on open items so the next time zone can continue.</li>
  <li><strong>Use mentions deliberately.</strong> Mention the person who needs to act, not everyone who might be interested.</li>
  <li><strong>Resolve as you go.</strong> An accurate open list is worth more than a long one.</li>
  <li><strong>Hold short live reviews for decisions.</strong> Use async for collecting feedback and live time for resolving conflicts.</li>
  <li><strong>Bring updates to your chat tool</strong> if your team lives there, rather than asking people to check another app.</li>
</ul>

<h2>An example: a distributed agency</h2>
<p>A small agency has a designer in Europe and two developers in Asia. The designer reviews the staging site in the morning, pinning issues on the pages and assigning them. The developers start their day with a digest of new assignments, fix them and resolve the pins with short notes. On Wednesdays, the three meet for thirty minutes, open the project together and go through the pins that need discussion, watching replies appear live. The client checks progress through a view-only link whenever they like. Nobody waits for an email.</p>

<h2>Real-time collaboration in Kommently</h2>
<p>Kommently updates projects in real time: new pins, comments and status changes appear for everyone with the project open, and you can see who else is viewing it. That makes live reviews easy, while the same pins and threads carry the asynchronous work.</p>
<p>Pins can be assigned with a priority and due date, and mentions notify the right people. Notifications arrive in the app and by email, grouped into a digest when there are several, and you can mute a project's emails. New pins and comments can be posted to Slack, Discord or Microsoft Teams, and new pins can create Jira issues. See the <a href="/integrations">integrations</a> and <a href="/teams">teams</a> pages.</p>

<h2>Conclusion</h2>
<p>Remote collaboration works when live and asynchronous work happen in the same place. Live updates and presence make real-time sessions effective; clear comments, owners and calm notifications make the time in between productive.</p>
<p>For the human side of handovers, read <a href="/blog/designer-developer-communication">how designers and developers can communicate better</a>, or <a href="/pricing">try Kommently free</a> with your team.</p>
`,
  },
  {
    slug: 'designer-developer-communication',
    title: 'Designer and Developer Communication: Closing the Gap Between Design and Build',
    excerpt: 'Most friction between designers and developers comes from missing context, not bad intentions. Learn practical ways to hand over designs, report issues and agree on what done means.',
    category: 'productivity',
    tags: ['Developers', 'Design review', 'Collaboration'],
    image: { file: 'designer-developer-communication.webp', alt: 'A design mockup on the left and code on the right, connected by a speech bubble with a pin' },
    publishedAt: '2026-10-09T09:00:00Z',
    seo: {
      metaTitle: 'Designer and Developer Communication: Close the Gap',
      metaDescription: 'Practical ways for designers and developers to communicate better: clear handovers, precise bug reports, shared definitions of done and feedback on the real build.',
      focusKeyword: 'designer developer communication',
      secondaryKeywords: ['design handoff', 'designer developer collaboration', 'design to development', 'bug reports for developers'],
      ogTitle: 'How designers and developers can communicate better',
      ogDescription: 'Clear handovers, precise reports and feedback on the real build.',
    },
    content: `
<p>The tension between designers and developers is an old story. Designers feel their work is not built as intended. Developers feel designs ignore technical constraints and that feedback arrives as vague lists. Both are usually right, and both usually want the same outcome: a product that looks good and works well.</p>
<p>Most of the friction comes from missing context. Better <strong>designer and developer communication</strong> is mostly about passing that context along at the right moments.</p>

<h2>Where communication breaks down</h2>
<ul>
  <li><strong>At handover:</strong> the design shows the happy path, but not empty states, errors or long text.</li>
  <li><strong>During the build:</strong> the developer makes reasonable choices that the designer never sees until review.</li>
  <li><strong>In review:</strong> the designer reports issues in words or screenshots that are hard to reproduce.</li>
  <li><strong>At the end:</strong> nobody agreed on what "matches the design" means, so the last details drag on.</li>
</ul>

<h2>Better handovers</h2>
<h3>Design the edge cases</h3>
<p>A handover should include more than the ideal screen. Show what happens with a long name, an empty list, an error, a loading state and a narrow screen. If not every case is designed, agree on general rules ("long text wraps, never truncates").</p>
<h3>Explain the intent</h3>
<p>A short note on why a layout works the way it does helps the developer make good decisions when reality differs from the mockup. "The price must always be visible without scrolling on mobile" is more useful than a pixel value.</p>
<h3>Agree on components</h3>
<p>Shared building blocks, such as buttons, form fields and cards, reduce the number of decisions per page. When designer and developer use the same names for them, conversations get shorter.</p>

<h2>Better issue reports</h2>
<p>When a designer finds a problem in the build, the report decides how fast it gets fixed. A good report contains:</p>
<ol>
  <li><strong>The exact place:</strong> page address and the element concerned.</li>
  <li><strong>The context:</strong> screen width or device, and the steps that led to the problem.</li>
  <li><strong>What happens</strong> and <strong>what should happen</strong>, ideally with the design as reference.</li>
  <li><strong>Technical details</strong> if available, such as browser errors.</li>
</ol>
<p>Compare "the cards look weird" with "On the pricing page at tablet width, the third card drops below the others. In the design all three sit in one row." The second can be fixed without a meeting.</p>

<h2>Review the real build, not screenshots</h2>
<p>Reviewing static screenshots of a live site hides the very things that often go wrong: hover states, animations, responsive breakpoints and real content. Review the build itself, at the screen sizes that matter, and attach feedback to the elements on the page. The developer then sees exactly what the designer saw.</p>

<h2>Agree on what done means</h2>
<p>"Pixel perfect" is rarely a realistic goal across browsers and devices. Agree on what matters instead: spacing scale, type sizes, colours, alignment and behaviour. Small differences that do not affect those can be left. Write the agreement down so it does not have to be renegotiated on every project.</p>

<h2>Keep the conversation in one place</h2>
<p>When the discussion about a component is split between chat, email and a task tracker, decisions get lost. Keep discussion about a specific issue next to that issue. If it needs a call, write the outcome back into the thread.</p>

<h2>An example</h2>
<p>A designer reviews a new signup flow on staging. On the mobile view, the password hint overlaps the input. She pins a comment on the field, writes what she expected, and assigns it to the developer. The developer opens the pin, sees the screen width, the element's selector and a console error that was logged at the same moment. It turns out the hint is positioned by a script that failed. He fixes it, replies with a short note and resolves the pin. The designer checks it the next morning. The exchange takes two comments.</p>

<h2>How Kommently helps</h2>
<p>Kommently lets designers review the real website at desktop, tablet and mobile widths and pin feedback on the exact element. Each pin automatically saves the page, the device size and a screenshot, plus developer details: the element's selector, console errors and failed requests captured in the browser.</p>
<p>Threads keep the discussion next to the issue, with mentions and attachments for reference designs. Pins can be assigned, prioritized, labelled and resolved, and new pins can create Jira issues automatically if your developers work there. See the <a href="/website-review">website review</a> and <a href="/integrations">integrations</a> pages.</p>

<h2>Conclusion</h2>
<p>Designers and developers communicate well when context travels with the work: edge cases and intent at handover, precise reports in review and a shared definition of done. Put feedback on the real build and keep each conversation next to its issue, and much of the old friction disappears.</p>
<p>To decide what belongs in design review and what in QA, read <a href="/blog/website-review-vs-website-testing">website review vs website testing</a>, or <a href="/pricing">try Kommently free</a>.</p>
`,
  },
  {
    slug: 'website-review-vs-website-testing',
    title: 'Website Review vs Website Testing: What Is the Difference?',
    excerpt: 'Website review and website testing are often confused, but they answer different questions. Learn what each covers, who does it, when it happens and how they work together before launch.',
    category: 'website-testing',
    tags: ['QA testing', 'Website feedback', 'Workflow'],
    image: { file: 'website-review-vs-website-testing.webp', alt: 'Two panels side by side: a page with comment pins for review and a checklist with ticks for testing' },
    publishedAt: '2026-10-03T09:00:00Z',
    seo: {
      metaTitle: 'Website Review vs Website Testing: The Difference',
      metaDescription: 'Website review checks whether a site is right; website testing checks whether it works. Learn what each covers, who does it, and how to combine them before launch.',
      focusKeyword: 'website review vs website testing',
      secondaryKeywords: ['website testing', 'website QA', 'website review', 'pre-launch website checks'],
      ogTitle: 'Website review vs website testing',
      ogDescription: 'What each one covers, who does it, and how they fit together before launch.',
    },
    content: `
<p>"Has the site been tested?" and "Has the site been reviewed?" sound like the same question. They are not. <strong>Website review</strong> and <strong>website testing</strong> answer different questions, involve different people and catch different problems. Teams that treat them as one step tend to miss things in both.</p>
<p>This article explains the difference and how to combine the two before a launch.</p>

<h2>The short version</h2>
<p><strong>Website review</strong> asks: is this the right website? Does it look as intended, say the right things and serve its goals?</p>
<p><strong>Website testing</strong> asks: does this website work? Do forms submit, links resolve, pages load and features behave correctly across browsers and devices?</p>

<h2>Side by side</h2>
<table>
  <thead>
    <tr><th></th><th>Website review</th><th>Website testing</th></tr>
  </thead>
  <tbody>
    <tr><td>Main question</td><td>Is it right?</td><td>Does it work?</td></tr>
    <tr><td>Typical people</td><td>Designers, copywriters, marketers, clients, stakeholders</td><td>QA testers, developers</td></tr>
    <tr><td>Looks at</td><td>Design, content, brand, layout, user experience</td><td>Functions, compatibility, performance, security, accessibility</td></tr>
    <tr><td>Method</td><td>Human judgment, comments on pages</td><td>Test cases, checklists, automated tests, tools</td></tr>
    <tr><td>Typical output</td><td>Feedback and decisions</td><td>Bug reports and pass/fail results</td></tr>
    <tr><td>When</td><td>Throughout design and build, in rounds</td><td>During development and before each release</td></tr>
  </tbody>
</table>

<h2>What website review covers</h2>
<ul>
  <li><strong>Visual design:</strong> does the build match the approved design at each screen size?</li>
  <li><strong>Content:</strong> is the text correct, on-brand and free of placeholders?</li>
  <li><strong>Messaging:</strong> are the headlines and calls to action right for the audience?</li>
  <li><strong>Experience:</strong> is the page easy to understand and navigate?</li>
  <li><strong>Stakeholder agreement:</strong> are the people who own the site happy with it?</li>
</ul>
<p>Review is subjective by nature. Two reviewers can disagree, and that is why review needs discussion, a decision maker and a clear record of decisions.</p>

<h2>What website testing covers</h2>
<ul>
  <li><strong>Functional testing:</strong> forms, search, checkout, logins and other features behave as specified.</li>
  <li><strong>Cross-browser and device testing:</strong> the site works in the browsers and devices your audience uses.</li>
  <li><strong>Performance testing:</strong> pages load quickly and hold up under traffic.</li>
  <li><strong>Accessibility testing:</strong> the site can be used with a keyboard and screen reader and meets contrast guidelines.</li>
  <li><strong>Security testing:</strong> forms and accounts are protected against common attacks.</li>
  <li><strong>Regression testing:</strong> new changes have not broken existing features.</li>
</ul>
<p>Testing aims to be objective: a test passes or fails. Much of it can be automated.</p>

<h2>Where they overlap</h2>
<p>The line is not always sharp. A reviewer clicking through a page will notice a broken link, and a tester will notice an obviously misaligned button. That is fine. What matters is that each activity has an owner, and that findings from both end up where the people who fix them will see them.</p>
<p>A useful rule: if a finding needs an opinion or a decision, treat it as review feedback. If it has a clear right answer, treat it as a bug.</p>

<h2>How to combine them before launch</h2>
<ol>
  <li><strong>Review early and in rounds.</strong> Start design and content review as soon as pages exist on a staging site.</li>
  <li><strong>Test continuously.</strong> Developers run automated tests as they build; QA tests features as they are finished.</li>
  <li><strong>Freeze content before final testing.</strong> Large content changes after testing can break layouts and features.</li>
  <li><strong>Run a final review and a final test pass.</strong> Review confirms that earlier feedback was handled; testing confirms that nothing broke.</li>
  <li><strong>Agree on launch criteria</strong> for both: no open blockers in review, no failing critical tests.</li>
</ol>

<h2>An example</h2>
<p>An online shop is relaunching its product pages. Over three weeks, the marketing team and the client review the pages on staging, leaving feedback on product descriptions, photos and the layout on mobile. In parallel, the developers run automated tests for the cart and checkout, and a tester works through a checklist on several browsers. When a reviewer notices that a size selector does nothing on one phone, they pin it with the device size, and the tester turns it into a test case so it is checked on every future release. On launch day, both lists are clear.</p>

<h2>Where Kommently fits</h2>
<p>Kommently is a website review tool. It is designed for the review side: designers, writers, marketers and clients leave feedback pinned to elements on the live page, at desktop, tablet and mobile widths, and discuss it in threads. Project status (In review, Changes requested or Approved) shows where each project stands.</p>
<p>It also helps testers and developers who report issues visually. Each pin saves a screenshot, the page and device size, and developer details such as console errors and failed requests, and new pins can create Jira issues. Kommently does not run automated tests, performance checks or security scans; keep your testing tools for those. More on the <a href="/website-review">website review</a> page.</p>

<h2>Conclusion</h2>
<p>Website review makes sure the site is right; website testing makes sure it works. Both are needed, they involve different people and they catch different problems. Give each an owner, run them in parallel and agree on launch criteria for both.</p>
<p>For the review side, follow our <a href="/blog/website-review-workflow">website review workflow</a> and <a href="/blog/website-design-review-checklist">design review checklist</a>, or <a href="/pricing">try Kommently free</a>.</p>
`,
  },
];
