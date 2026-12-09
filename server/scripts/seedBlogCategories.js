/**
 * Adds the blog's starting categories. Safe to run more than once: a category
 * whose slug already exists is left as it is (edit it in the admin panel,
 * Blog → Categories).
 * Usage: node scripts/seedBlogCategories.js
 */

require('../config/env');
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const BlogCategory = require('../models/BlogCategory');

// name, slug, description, SEO title (≤70), SEO description (≤170)
const CATEGORIES = [
  {
    name: 'Website Feedback',
    slug: 'website-feedback',
    description: 'How to collect, organize and act on feedback about live websites and staging sites.',
    seoTitle: 'Website Feedback: Guides and Workflows | Kommently Blog',
    seoDescription: 'Practical guides to collecting and managing website feedback: review rounds, comments on live pages and getting from notes to fixes.',
  },
  {
    name: 'Design Collaboration',
    slug: 'design-collaboration',
    description: 'Working with designers, developers and clients on the same work without long email threads.',
    seoTitle: 'Design Collaboration Tips for Teams and Clients | Kommently Blog',
    seoDescription: 'How designers, developers and clients can review work together: clear comments, fewer meetings and shorter feedback rounds.',
  },
  {
    name: 'Visual Review Tools',
    slug: 'visual-review-tools',
    description: 'Commenting and annotating directly on web pages, PDFs and images.',
    seoTitle: 'Visual Review and Annotation Tools Explained | Kommently Blog',
    seoDescription: 'What visual review tools do, how pinned comments on pages, PDFs and images work, and when they beat screenshots and email.',
  },
  {
    name: 'Project Management',
    slug: 'project-management',
    description: 'Keeping track of feedback, assigning work and closing review rounds on time.',
    seoTitle: 'Managing Feedback and Review Projects | Kommently Blog',
    seoDescription: 'Ways to track feedback as tasks, assign comments, set deadlines and keep review projects moving to sign-off.',
  },
  {
    name: 'Website Testing',
    slug: 'website-testing',
    description: 'QA and pre-launch checks for websites, across devices and screen sizes.',
    seoTitle: 'Website Testing and QA Checklists | Kommently Blog',
    seoDescription: 'Website QA workflows and pre-launch checks: testing on desktop, tablet and mobile, reporting bugs with context and verifying fixes.',
  },
  {
    name: 'Productivity',
    slug: 'productivity',
    description: 'Habits and workflows that save review time for agencies and product teams.',
    seoTitle: 'Productivity for Agencies and Product Teams | Kommently Blog',
    seoDescription: 'Workflow ideas that cut review time for agencies, freelancers and product teams, from fewer status meetings to clearer handoffs.',
  },
  {
    name: 'Comparisons',
    slug: 'comparisons',
    description: 'Side-by-side looks at website review and collaboration tools.',
    seoTitle: 'Website Review Tool Comparisons | Kommently Blog',
    seoDescription: 'Comparisons of website review and visual feedback tools: features, pricing and which kind of team each one suits.',
  },
];

async function main() {
  await connectDB();
  let added = 0;
  for (const c of CATEGORIES) {
    // eslint-disable-next-line no-await-in-loop
    const res = await BlogCategory.updateOne({ slug: c.slug }, { $setOnInsert: c }, { upsert: true });
    if (res.upsertedCount) {
      added += 1;
      console.log(`Added     ${c.name}`);
    } else {
      console.log(`Kept      ${c.name} (already exists)`);
    }
  }
  console.log(`\n${added} added, ${CATEGORIES.length - added} already there.`);
  await mongoose.disconnect();
}

if (require.main === module) {
  main().catch(async (err) => {
    console.error(err.message);
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
  });
}

module.exports = { CATEGORIES };
