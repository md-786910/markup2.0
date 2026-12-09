// Seeded blog posts 4–6. Product claims here must match what Kommently does.
module.exports = [
  {
    slug: 'website-annotation-tools',
    title: 'Website Annotation Tools: How to Comment Directly on Web Pages',
    excerpt: 'Website annotation tools let you mark up a live page instead of a screenshot. Learn how they work, what to annotate, and how to keep annotations useful for the people who fix them.',
    category: 'visual-review-tools',
    tags: ['Annotation', 'Visual feedback', 'Developers'],
    image: { file: 'website-annotation-tools.webp', alt: 'A web page with a dashed outline around a heading and numbered pins on the page elements' },
    publishedAt: '2026-11-20T09:00:00Z',
    seo: {
      metaTitle: 'Website Annotation Tools: Comment Directly on Web Pages',
      metaDescription: 'How website annotation tools work, what makes an annotation useful, and how to annotate live pages so developers and designers can act on every comment.',
      focusKeyword: 'website annotation tool',
      secondaryKeywords: ['annotate websites', 'web page annotation', 'comment on a website', 'website markup tool'],
      ogTitle: 'How to annotate live web pages',
      ogDescription: 'What a website annotation tool does and how to write annotations that get fixed.',
    },
    content: `
<p>For years, the standard way to give feedback on a website was to take a screenshot, draw an arrow on it and paste it into an email. It works, in the way that fax machines work. The screenshot is out of date as soon as someone changes the page, it says nothing about the screen size, and it ends up in an inbox that only one person reads.</p>
<p>A <strong>website annotation tool</strong> moves the arrow onto the page itself. This article explains how these tools work, what is worth annotating, and how to write annotations that people can act on.</p>

<h2>How website annotation works</h2>
<p>Annotation tools generally take one of two approaches.</p>
<h3>Screenshot-based annotation</h3>
<p>The tool captures an image of the page and lets you draw and comment on top of it. It is simple and works on any page you can see, but the annotation belongs to the image, not to the site. When the layout changes, the comment and the page drift apart.</p>
<h3>Live-page annotation</h3>
<p>The tool shows the real, working page and attaches each comment to an element in it, such as a heading, a button or an image. You can still scroll, open menus and follow links while you review. Because the comment knows which element it belongs to, it can stay in the right place when the page moves.</p>
<p>Most teams that review websites regularly prefer live-page annotation, because it shows what visitors will actually experience, including hover states, animations and responsive layouts.</p>

<h2>What to annotate</h2>
<p>Not everything needs a comment. Focus annotations on things that someone will change:</p>
<ul>
  <li><strong>Content errors:</strong> typos, wrong prices, outdated dates, placeholder text.</li>
  <li><strong>Layout problems:</strong> overlapping elements, uneven spacing, text that breaks onto a new line.</li>
  <li><strong>Behaviour:</strong> links that go to the wrong page, forms that fail, menus that do not close.</li>
  <li><strong>Device-specific issues:</strong> anything that only happens on a phone or tablet.</li>
  <li><strong>Questions:</strong> "Is this the final photo?" is a perfectly good annotation if someone can answer it.</li>
</ul>
<p>General impressions such as "I'm not sure about the overall feel" are better discussed in a call or a summary comment than spread across ten pins.</p>

<h2>Writing annotations that get fixed</h2>
<p>A good annotation answers three questions: what is wrong, where, and what you expected instead. Compare these two:</p>
<blockquote>"Header looks off."</blockquote>
<blockquote>"On tablet, the menu items wrap onto two lines. Could they fit on one, or move into the menu button like on mobile?"</blockquote>
<p>The second takes ten more seconds to write and saves a day of back and forth. A few habits help:</p>
<ol>
  <li><strong>Pin the exact element.</strong> If the problem is the button, put the comment on the button, not on the section around it.</li>
  <li><strong>Keep one issue per annotation.</strong> It can then be assigned, fixed and resolved on its own.</li>
  <li><strong>Mention the device</strong> when it matters, or better, leave the comment while viewing that device size.</li>
  <li><strong>Attach a reference</strong> such as the approved design or the correct text.</li>
</ol>

<h2>Annotations for developers</h2>
<p>Developers need more than a description. When a page misbehaves, they want to know the page address, the browser width, and whether anything went wrong in the browser at the time. Tools that record this automatically turn "the form doesn't work" into a report a developer can reproduce.</p>
<p>A useful annotation for a developer includes the element (or its CSS selector), any console errors, and any failed network requests. Reviewers do not need to know what those are; the tool should capture them in the background.</p>

<h2>Keeping annotations under control</h2>
<p>On a busy project, annotations multiply quickly. Agree on a simple lifecycle: every annotation is open until someone fixes it, then resolved. If the fix does not hold, reopen it rather than adding a new comment. Assign each open annotation to one person, and review the open list at the start of each working day.</p>

<h2>Annotating websites in Kommently</h2>
<p>Kommently uses live-page annotation. You open a website project, turn on Comment mode and click any element to drop a numbered pin on it. The pin is attached to that element and falls back to its position on the page if the element changes. You can switch between desktop, tablet and mobile widths while reviewing.</p>
<p>Each pin saves the page address, the device size and a screenshot of what you saw. For developers, it also records the element's selector, console errors and failed requests from the browser. The discussion happens in a thread on the pin, with mentions and file attachments, and pins can be assigned, prioritized and resolved. Learn more on the <a href="/website-review">website review</a> page.</p>

<h2>Conclusion</h2>
<p>Website annotation is simple: point at the thing you mean. The value comes from what surrounds the annotation: the context captured with it, the clarity of the comment, and a workflow that takes it from open to resolved. Choose a tool that handles the first and build habits for the other two.</p>
<p>Try annotating your own site with <a href="/pricing">Kommently's free plan</a>, and see <a href="/blog/website-review-vs-website-testing">how website review differs from website testing</a> to decide what each step of your launch should cover.</p>
`,
  },
  {
    slug: 'pdf-review-collaboration',
    title: 'PDF Review and Collaboration: A Better Way to Give Feedback on Documents',
    excerpt: 'Emailing PDFs back and forth creates version chaos. Learn how to run PDF reviews where every comment sits on the right page, every reviewer sees the same file, and nothing gets lost.',
    category: 'visual-review-tools',
    tags: ['PDF review', 'Visual feedback', 'Collaboration'],
    image: { file: 'pdf-review-collaboration.webp', alt: 'A stack of PDF pages with numbered comment pins and two comment cards, one marked resolved' },
    publishedAt: '2026-11-14T09:00:00Z',
    seo: {
      metaTitle: 'PDF Review and Collaboration: Better Document Feedback',
      metaDescription: 'How to run PDF reviews with your team and clients: one shared file, comments pinned to the right page, clear owners and a simple way to close each round.',
      focusKeyword: 'pdf review',
      secondaryKeywords: ['pdf collaboration', 'pdf feedback', 'review pdf online', 'document review'],
      ogTitle: 'How to run PDF reviews without version chaos',
      ogDescription: 'One shared file, comments on the right page, and a clear end to every review round.',
    },
    content: `
<p>Brochures, proposals, reports, menus, brand guidelines, print ads: a surprising amount of design work still ends as a PDF. And PDF feedback is still often handled the old way. Someone emails the file, three people add comments in three different PDF readers, and the designer receives "Brochure_v4_final_JS_comments.pdf" next to "Brochure_v4_final_edits2.pdf".</p>
<p>A good <strong>PDF review</strong> process fixes that with one simple rule: everyone comments on the same file, in the same place. Here is how to set it up.</p>

<h2>Why email-based PDF review breaks down</h2>
<ul>
  <li><strong>Multiple copies.</strong> Every reviewer edits their own copy, so comments have to be merged by hand.</li>
  <li><strong>Hidden conflicts.</strong> Two people ask for opposite changes on the same page and nobody notices until later.</li>
  <li><strong>No status.</strong> It is hard to tell which comments are done, which are questions, and which were rejected.</li>
  <li><strong>Tool differences.</strong> Highlights and sticky notes look different, or disappear, in different PDF readers.</li>
</ul>

<h2>Principles of a good PDF review</h2>
<h3>One shared file</h3>
<p>Upload the PDF once and invite everyone to the same project. Each reviewer sees the comments of the others, so they can agree with an existing comment instead of repeating it.</p>
<h3>Comments on the exact spot</h3>
<p>A comment should be pinned to the place it refers to on a specific page, not written as "page 7, second column, third line". This matters even more for designed documents, where layout is part of the feedback.</p>
<h3>Threads instead of new comments</h3>
<p>When someone disagrees, they should reply in the thread. The designer then sees the full discussion and the final decision in one place.</p>
<h3>A clear owner and status</h3>
<p>Each comment is open until someone acts on it. Assign comments to the person who will make the change and mark them resolved when done.</p>

<h2>A step-by-step PDF review</h2>
<ol>
  <li><strong>Prepare the file.</strong> Export a PDF that matches what will be printed or published. Remove old versions from the review so nobody comments on the wrong one.</li>
  <li><strong>Write a short brief.</strong> Say what to review ("text accuracy and image choice on pages 1 to 6") and by when.</li>
  <li><strong>Invite reviewers.</strong> Include the people who must approve the content, not everyone who might be interested.</li>
  <li><strong>Collect comments.</strong> Ask reviewers to pin one comment per issue and to reply to existing comments rather than duplicating them.</li>
  <li><strong>Triage.</strong> When the review closes, go through the comments: accept, discuss or decline each one, and reply so reviewers know why.</li>
  <li><strong>Revise and upload the new version.</strong> Resolve the comments that are fixed and ask reviewers to check the changes.</li>
</ol>

<h2>An example: a twelve-page product brochure</h2>
<p>A marketing team is preparing a printed brochure for a furniture collection. The product manager checks specifications, the sales lead checks prices, and the brand manager checks photography and tone.</p>
<p>In a shared review, the product manager pins a comment on a table dimension on page 4. The sales lead sees it, replies that the price on the same page also changed, and the designer gets both in one thread. On page 9, the brand manager asks for a different photo; the designer replies with two options as attachments. At the end of the week the designer has a single list of open comments, each with an owner and a decision, instead of three annotated PDFs to compare.</p>

<h2>Reviewing PDFs next to websites</h2>
<p>Many projects mix formats: a website launch comes with a PDF price list, a press kit and social images. Keeping those reviews in the same tool as the website review means one place for all feedback, one set of notifications and one list of what is still open.</p>

<h2>PDF review in Kommently</h2>
<p>In Kommently, a document project holds PDFs and images, up to ten files per project. Open a file, move between its pages and pin a comment on any spot. Each pin starts a thread where people reply, mention teammates and attach files.</p>
<p>Document feedback works like website feedback: pins can be assigned, prioritized and resolved, everyone sees new comments in real time, and notifications go out by email and in the app. Finished documents can be archived and restored later. You can also share a review link, with an optional password and end date, so a client can view the document and its comments without creating an account. More on the <a href="/document-review">document review</a> page.</p>

<h2>Conclusion</h2>
<p>PDF review does not need special software skills, just a shared file, comments in the right place and a clear end to each round. Move the conversation out of email and into the document, and the "final_final_v3" files disappear.</p>
<p>To try it with your next document, <a href="/pricing">see Kommently's plans</a>. If your documents are design work, read <a href="/blog/graphic-design-feedback">how to give useful graphic design feedback</a> as well.</p>
`,
  },
  {
    slug: 'graphic-design-feedback',
    title: 'Graphic Design Feedback: How to Give Comments Designers Can Use',
    excerpt: 'Vague design feedback costs time and goodwill. Learn how to give clear, specific and respectful graphic design feedback, with examples of comments that lead to better work.',
    category: 'design-collaboration',
    tags: ['Design review', 'Client feedback', 'Collaboration'],
    image: { file: 'graphic-design-feedback.webp', alt: 'A poster design on a dark background with three numbered comment pins on the image, headline and text' },
    publishedAt: '2026-11-08T09:00:00Z',
    seo: {
      metaTitle: 'Graphic Design Feedback: How to Give Useful Comments',
      metaDescription: 'How to give clear, specific graphic design feedback: start from the goal, describe the problem, suggest a direction and keep every comment in one place.',
      focusKeyword: 'graphic design feedback',
      secondaryKeywords: ['design feedback', 'how to give design feedback', 'feedback for designers', 'design critique'],
      ogTitle: 'How to give graphic design feedback designers can use',
      ogDescription: 'Examples of vague and useful design comments, and a simple process for each review round.',
    },
    content: `
<p>"Can you make it pop?" has become a joke among designers for a reason. Vague <strong>graphic design feedback</strong> leaves the designer guessing, produces another round of revisions, and slowly wears down a working relationship. Most people who give unclear feedback are not being difficult. They know something is not right, but they do not know how to say what.</p>
<p>This guide is for anyone who reviews design work: clients, marketers, product managers and other designers.</p>

<h2>Start with the goal, not your taste</h2>
<p>Every design has a job: sell a product, announce an event, explain a service. Before commenting, remind yourself what that job is and who the audience is. Then judge the design against it.</p>
<p>"I don't like green" is about taste. "Our audience is mostly retired customers, and the light green text on white is hard to read" is about the goal. The second gives the designer something to solve.</p>

<h2>Describe the problem, not only the solution</h2>
<p>It is tempting to jump straight to instructions: "make the logo bigger". Sometimes that is right, but often the designer can find a better fix if they understand the problem. Try this pattern:</p>
<ol>
  <li><strong>What you see:</strong> "When I look at the poster, my eye goes to the photo first and I miss the date."</li>
  <li><strong>Why it matters:</strong> "The date is the most important information for this event."</li>
  <li><strong>A possible direction:</strong> "Could the date be larger, or placed over the photo?"</li>
</ol>
<p>The designer may solve it differently, perhaps by changing contrast instead of size, and that is fine. The goal is met either way.</p>

<h2>Be specific about where</h2>
<p>"The text at the bottom" can mean four different things on a busy layout. Point at the exact element. In a shared review tool, that means pinning your comment to the spot, so the designer sees precisely what you mean.</p>

<h2>Examples: vague versus useful</h2>
<table>
  <thead>
    <tr><th>Vague</th><th>Useful</th></tr>
  </thead>
  <tbody>
    <tr><td>Make it pop.</td><td>The headline gets lost against the busy photo. Can we give it more contrast?</td></tr>
    <tr><td>It feels cluttered.</td><td>There are five different text sizes on this page. Could we use two or three?</td></tr>
    <tr><td>I don't like the font.</td><td>This script font is hard to read at small sizes, for example in the address line.</td></tr>
    <tr><td>Something is off with the colours.</td><td>The orange button is the same colour as the warning banner, so it reads like an error.</td></tr>
  </tbody>
</table>

<h2>Separate must-haves from preferences</h2>
<p>Not all feedback carries the same weight. A wrong phone number must be fixed; a preference for a slightly warmer photo is optional. Label your comments so the designer can prioritize. Simple words work: "must fix", "suggestion", "question".</p>

<h2>Consolidate before you send</h2>
<p>When several people review the same design, conflicting comments are common. The marketing lead wants a bigger logo, the sales lead wants more room for the offer. Agree on one decision maker who resolves conflicts before the designer starts revising. If everyone comments in one shared place, conflicts are visible immediately instead of surfacing after the next round.</p>

<h2>Keep rounds short and focused</h2>
<ul>
  <li>Agree on the number of revision rounds at the start of the project.</li>
  <li>Set a date by which all feedback for a round is in.</li>
  <li>Review the changes against the previous comments, not from scratch.</li>
  <li>Close comments that are done so the open list reflects reality.</li>
</ul>

<h2>Be human about it</h2>
<p>Designers put real thought into their work. Mention what works as well as what does not; it tells the designer what to keep. Ask questions when you are unsure ("What was the idea behind the diagonal layout?"). Often the answer changes your view, or reveals a misunderstanding in the brief.</p>

<h2>Design feedback in Kommently</h2>
<p>Kommently lets you review images and PDFs, such as posters, social graphics, brochures and design exports, with the same pins and threads used for websites. Click a spot on the design to pin a comment there. Teammates reply in the thread, mention each other and attach reference images.</p>
<p>The designer can assign pins, set a priority (useful for separating must-haves from suggestions), add labels and resolve comments as revisions are made. Everyone sees new comments in real time, so conflicting requests surface early. See the <a href="/document-review">document review</a> page for how it works.</p>

<h2>Conclusion</h2>
<p>Good graphic design feedback is specific, tied to the goal and honest about what is required versus preferred. Point at the exact spot, describe what you see and why it matters, and let the designer solve the problem. Better feedback leads to fewer rounds and better design.</p>
<p>Ready to try it with your next design review? <a href="/pricing">Start with Kommently's free plan</a>. For handling feedback from clients in particular, read <a href="/blog/client-feedback-management">our guide to client feedback management</a>.</p>
`,
  },
];
