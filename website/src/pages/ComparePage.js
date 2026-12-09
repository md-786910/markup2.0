import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { SiteLayout, Container, CTA, CTABand, Icon, Shot, TRIAL } from '../components/site';
import { SHOTS } from '../components/site/heroes';
import Accordion from '../components/Accordion';
import { usePlansData } from '../utils/livePlans';
import { COMPARED_ON, KOMMENTLY, OTHER_TOOLS, RIVALS, ROWS } from '../data/competitors';

// /compare and /compare/<slug>. Facts and sources: data/competitors.js (only
// what each vendor publishes; Kommently only what the product does).
// Styles: styles/compare.css (km-cv-*) and styles/company.css (km-cp-*).

// Kommently's facts come from the live plans (admin prices and limits), so the
// page never shows a stale price; the fallback matches server/config/plans.js.
const FALLBACK = { price: '$12', members: 25, plan: 'Starter', freeProjects: 2, freeMembers: 5 };

function useFacts() {
  const live = usePlansData();
  if (!live || !live.plans) return FALLBACK;
  const paid = Object.values(live.plans)
    .filter((p) => p.enabled !== false && p.price > 0)
    .sort((a, b) => a.price - b.price)[0];
  const free = live.plans.free;
  const facts = { ...FALLBACK };
  if (paid && paid.limits) Object.assign(facts, { price: `$${paid.price}`, members: paid.limits.maxMembers, plan: paid.name || FALLBACK.plan });
  if (free && free.limits) Object.assign(facts, { freeProjects: free.limits.maxProjects, freeMembers: free.limits.maxMembers });
  return facts;
}

// {price}, {members}, {plan}, {freeProjects}, {freeMembers} in any text
function useKommently() {
  const facts = useFacts();
  const fill = (v) => (typeof v === 'string' ? v.replace(/\{(\w+)\}/g, (m, k) => (k in facts ? facts[k] : m)) : v);
  const values = Object.fromEntries(Object.entries(KOMMENTLY).map(([k, v]) => [k, fill(v)]));
  return { values, fill, facts };
}

function useTop() {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
}

// Short column headers for the overview table
const HUB_LABELS = {
  noInstall: 'Nothing to install',
  docs: 'PDFs and images',
  devInfo: 'Developer details',
  from: 'Paid plans from',
};

function Cell({ value }) {
  if (value === true) return <span className="km-cp-yes"><Icon name="check" size={16} stroke={2.4} />Yes</span>;
  if (value === false) return <span className="km-cp-no"><Icon name="x" size={16} stroke={2.2} />No</span>;
  if (value == null) return <span className="km-cp-na">Not stated on their site</span>;
  return <span>{value}</span>;
}

function CheckedNote({ sources }) {
  return (
    <p className="km-cp-checked">
      Checked on {COMPARED_ON} on each vendor&rsquo;s own website
      {sources ? <> ({sources.map((s, i) => <React.Fragment key={s}>{i ? ', ' : ''}<a href={s} target="_blank" rel="noopener noreferrer">{s.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}</a></React.Fragment>)})</> : null}.
      Prices are published list prices in USD. Products change, so check their site before you decide.
      Product names are trademarks of their owners; Kommently is not affiliated with them.
    </p>
  );
}

// ── Shared pieces ───────────────────────────────────────────────────────────

// Numbered section label: "01 · Why Kommently"
function Step({ n, children }) {
  return <div className="km-cv-step">{String(n).padStart(2, '0')} · {children}</div>;
}

function Head({ n, label, title, sub }) {
  return (
    <div className="km-co-head">
      <Step n={n}>{label}</Step>
      <h2 className="km-h2">{title}</h2>
      {sub ? <p className="km-co-sub">{sub}</p> : null}
    </div>
  );
}

// Each comparison page shows one of the product screens the site already
// uses (project view, task board, projects), varied from page to page.
const RIVAL_SHOT = {
  pastel: SHOTS.board,
  ruttl: SHOTS.projects,
  bugherd: SHOTS.review,
  'marker-io': SHOTS.board,
  feedbucket: SHOTS.projects,
  webvizio: SHOTS.review,
  zipboard: SHOTS.projects,
  atarim: SHOTS.board,
};

function SplitHero({ title, lead, shot = SHOTS.review, children }) {
  return (
    <section className="km-cv-hero">
      <Container className="km-cv-hero-in">
        <div className="km-cv-hero-copy">
          <h1 className="km-co-h1">{title}</h1>
          <p className="km-co-lead">{lead}</p>
          {children}
        </div>
        <div className="km-cv-hero-shot">
          <Shot {...shot} eager />
        </div>
      </Container>
    </section>
  );
}

// Big-number cards: { big, title, text }
function StatCards({ items, fill }) {
  return (
    <div className={`km-cv-stats n${items.length}`}>
      {items.map((s, i) => (
        <div key={s.title} className={`km-cv-stat t${i % 3}`}>
          <div className="km-cv-stat-big">{fill(s.big)}</div>
          <h3>{fill(s.title)}</h3>
          <p>{fill(s.text)}</p>
        </div>
      ))}
    </div>
  );
}

// FAQ: heading on the left, questions on the right. Answers about Kommently
// only, from what the product does.
function faqItems(facts, name) {
  return [
    {
      question: 'Do I need to install anything to use Kommently?',
      answer: 'No. Paste a website address and the site opens in Kommently, ready for pins. There is no script to add to the site and no browser extension, also for pages behind a login.',
    },
    {
      question: 'Can I review PDFs and images too?',
      answer: 'Yes. Upload PDFs and images to a project and pin comments on them the same way as on a website.',
    },
    {
      question: 'What does Kommently save with each comment?',
      answer: 'The page, the device size and a screenshot, and on websites the console errors and failed requests from that moment. Developers see exactly what the reviewer saw, on every plan.',
    },
    {
      question: 'How much does Kommently cost?',
      answer: `There is a free plan with ${facts.freeProjects} projects and ${facts.freeMembers} members. Paid plans start at ${facts.price}/mo for up to ${facts.members} members, with no price per user.`,
    },
    {
      question: 'Which integrations does Kommently have?',
      answer: `Slack, Discord and Microsoft Teams notifications for new pins and comments, and a Jira issue for each new pin, on ${facts.plan} and up.`,
    },
    {
      question: name ? `Where do the facts about ${name} come from?` : 'Where do the facts about other tools come from?',
      answer: `From each vendor’s own website, checked on ${COMPARED_ON}. Prices are published list prices in USD; products change, so check their site for the latest.`,
    },
  ];
}

function FaqBlock({ n, facts, name }) {
  return (
    <section className="km-sec">
      <Container>
        <div className="km-cv-faq">
          <div className="km-cv-faq-head">
            <Step n={n}>FAQ</Step>
            <h2 className="km-h2">{name ? <>Questions about Kommently vs {name}</> : 'Questions about Kommently'}</h2>
          </div>
          <Accordion items={faqItems(facts, name)} idPrefix="compare-faq" />
        </div>
      </Container>
    </section>
  );
}

// ── /compare ────────────────────────────────────────────────────────────────
export function CompareHubPage() {
  useTop();
  const { values: kommently, fill, facts } = useKommently();
  const cols = ['noInstall', 'docs', 'devInfo', 'from'];
  const checks = ['Nothing to install', 'Websites, PDFs and images', 'Developer details on every plan', `From ${facts.price}/mo for up to ${facts.members} members`];
  const strengths = [
    { big: '0', title: 'Nothing to install', text: 'Paste a URL and the site opens in Kommently. No script on the site and no browser extension, even for pages behind a login.' },
    { big: '3', title: 'Websites, PDFs and images', text: 'Review live pages, PDFs and images in the same projects, with the same pins and comment threads.' },
    { big: 'Every plan', title: 'Developer details on every pin', text: 'Page, device, screenshot, console errors and failed requests are saved with each comment.' },
    { big: '{price}', title: 'For up to {members} members', text: 'One monthly price for the team on {plan}, and a free plan with {freeProjects} projects and {freeMembers} members.' },
  ];

  return (
    <SiteLayout>
      <SplitHero
        title="Kommently compared with other website feedback tools"
        lead="See how Kommently compares on setup, what you can review, developer details and price. Every fact about another tool comes from its own website."
      >
        <ul className="km-cv-checks">
          {checks.map((c) => <li key={c}><Icon name="check" size={16} stroke={2.4} />{c}</li>)}
        </ul>
        <div className="km-co-actions">
          <CTA href={TRIAL.href} icon="arrow">{TRIAL.label}</CTA>
          <a className="km-hb-link" href="#table">See the comparison <Icon name="arrow" size={16} stroke={2} /></a>
        </div>
      </SplitHero>

      <section className="km-sec muted">
        <Container>
          <Head n={1} label="Why Kommently" title="Four reasons teams pick Kommently" />
          <StatCards items={strengths} fill={fill} />
        </Container>
      </section>

      <section className="km-sec" id="table">
        <Container>
          <Head n={2} label="At a glance" title="Website review tools side by side" />
          <div className="km-table-wrap">
            <table className="km-table km-cp-table km-cp-hub" style={{ minWidth: 960 }}>
              <colgroup>
                <col style={{ width: '11%' }} />
                <col style={{ width: '15%' }} />
                <col style={{ width: '15%' }} />
                <col style={{ width: '27%' }} />
                <col style={{ width: '22%' }} />
                <col style={{ width: '10%' }} />
              </colgroup>
              <thead>
                <tr>
                  <th scope="col">Tool</th>
                  {cols.map((key) => <th key={key} scope="col">{HUB_LABELS[key]}</th>)}
                  <th scope="col"><span className="kb-sr">Details</span></th>
                </tr>
              </thead>
              <tbody>
                <tr className="km-cp-us">
                  <th scope="row">Kommently</th>
                  {cols.map((key) => <td key={key}><Cell value={kommently[key]} /></td>)}
                  <td><Link to="/pricing" className="km-cp-more">Pricing</Link></td>
                </tr>
                {RIVALS.map((r) => (
                  <tr key={r.slug}>
                    <th scope="row">{r.name}</th>
                    {cols.map((key) => <td key={key}><Cell value={r.values[key]} /></td>)}
                    <td><Link to={`/compare/${r.slug}`} className="km-cp-more">Compare<Icon name="arrow" size={14} stroke={2} /></Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <CheckedNote />
        </Container>
      </section>

      <section className="km-sec muted">
        <Container>
          <Head n={3} label="One by one" title="Pick a comparison" />
          <div className="km-cp-cards">
            {RIVALS.map((r) => (
              <Link key={r.slug} to={`/compare/${r.slug}`} className="km-cp-card km-cv-card">
                <div className="km-cv-card-top">
                  <span className="km-cv-ini" aria-hidden="true">{r.name[0].toUpperCase()}</span>
                  <h3>Kommently vs {r.name}</h3>
                </div>
                <p>{r.summary}</p>
                <span className="km-co-go">Read the comparison<Icon name="arrow" size={16} stroke={2} /></span>
              </Link>
            ))}
          </div>
        </Container>
      </section>

      <section className="km-sec">
        <Container>
          <Head
            n={4}
            label="Different jobs"
            title="Looking for something else?"
            sub="These tools solve a different problem than reviewing websites with your team and clients, so we don’t compare them feature by feature."
          />
          <div className="km-cp-other">
            {OTHER_TOOLS.map((g) => (
              <div key={g.title} className="km-co-principle">
                <h3>{g.title}</h3>
                <p>{g.text}</p>
                <p className="km-cp-tools">
                  {g.tools.map(([name, url], i) => (
                    <React.Fragment key={name}>{i ? ' · ' : ''}<a href={url} target="_blank" rel="noopener noreferrer">{name}</a></React.Fragment>
                  ))}
                </p>
              </div>
            ))}
          </div>
        </Container>
      </section>

      <FaqBlock n={5} facts={facts} />

      <CTABand
        title="Review your next page with pins"
        text="Start your 30-day Pro trial and add your first project in minutes. No credit card needed."
        secondary={{ label: 'See pricing', href: '/pricing' }}
      />
    </SiteLayout>
  );
}

// ── /compare/<slug> ─────────────────────────────────────────────────────────
export function CompetitorPage({ slug }) {
  useTop();
  const { values: kommently, fill, facts } = useKommently();
  const r = RIVALS.find((x) => x.slug === slug);
  if (!r) return null;
  // The team-of-10 example only holds while the first paid plan covers 10 people
  const team = r.teamOf10 && facts.members >= 10 ? r.teamOf10 : null;

  return (
    <SiteLayout>
      <SplitHero title={`Kommently vs ${r.name}`} lead={`${r.summary} ${fill(r.chooseUs)}`} shot={RIVAL_SHOT[r.slug] || SHOTS.board}>
        <div className="km-co-actions">
          <CTA href={TRIAL.href} icon="arrow">{TRIAL.label}</CTA>
          <Link className="km-hb-link" to="/compare">All comparisons <Icon name="arrow" size={16} stroke={2} /></Link>
        </div>
      </SplitHero>

      <section className="km-sec muted">
        <Container>
          <Head n={1} label="Why Kommently" title={`Where Kommently stands out against ${r.name}`} />
          <StatCards items={r.stats} fill={fill} />
        </Container>
      </section>

      <section className="km-sec">
        <Container>
          <Head n={2} label="Feature comparison" title="How they compare" sub={`Feature by feature, from Kommently and ${r.name}’s own websites.`} />
          <div className="km-cv-grid" role="table" aria-label={`Kommently and ${r.name} compared`}>
            <div className="km-cv-grid-row head" role="row">
              <div role="columnheader">Capability</div>
              <div role="columnheader" className="us">Kommently</div>
              <div role="columnheader">{r.name}</div>
            </div>
            {ROWS.map(([key, label]) => (
              <div key={key} className="km-cv-grid-row" role="row">
                <div role="rowheader">{label}</div>
                <div role="cell" className="us"><Cell value={kommently[key]} /></div>
                <div role="cell"><Cell value={r.values[key]} /></div>
              </div>
            ))}
          </div>
          <CheckedNote sources={r.sources} />
        </Container>
      </section>

      <section className="km-sec muted">
        <Container>
          <div className="km-cv-price">
            <div className="km-cv-price-copy">
              <Step n={3}>Pricing</Step>
              <h2 className="km-h2">One price for the whole team</h2>
              <p className="km-co-sub">
                Kommently {facts.plan} is {facts.price}/mo for up to {facts.members} members, with no price per user.
                {' '}There is also a free plan with {facts.freeProjects} projects and {facts.freeMembers} members.
              </p>
              <ul className="km-cv-price-list">
                <li><b>{r.name}:</b> {r.values.from}</li>
                {team ? <li><b>A team of 10 on {r.name}:</b> {team.price} ({team.how})</li> : null}
                <li><b>{team ? 'A team of 10' : `Up to ${facts.members} members`} on Kommently:</b> {facts.price}/mo</li>
              </ul>
            </div>
            <div className="km-cv-price-card">
              {team ? (
                <>
                  <span className="km-cv-price-tag">Monthly price for a team of 10</span>
                  <div className="km-cv-price-row">
                    <b>{team.price}</b>
                    <span>{r.name}</span>
                  </div>
                  <div className="km-cv-price-row us">
                    <b>{facts.price}/mo</b>
                    <span>Kommently {facts.plan}</span>
                  </div>
                </>
              ) : (
                <>
                  <span className="km-cv-price-tag">Kommently {facts.plan}</span>
                  <div className="km-cv-price-row us">
                    <b>{facts.price}/mo</b>
                    <span>for up to {facts.members} members</span>
                  </div>
                  <div className="km-cv-price-row">
                    <b>Free</b>
                    <span>{facts.freeProjects} projects, {facts.freeMembers} members</span>
                  </div>
                </>
              )}
              <p>Published monthly list prices in USD, checked on {COMPARED_ON}.</p>
            </div>
          </div>
        </Container>
      </section>

      <FaqBlock n={4} facts={facts} name={r.name} />

      <section className="km-sec muted">
        <Container>
          <div className="km-co-head">
            <div className="km-eyebrow">More comparisons</div>
            <h2 className="km-h2 sm">See how Kommently compares with other tools</h2>
          </div>
          <div className="km-cp-links">
            {RIVALS.filter((x) => x.slug !== r.slug).map((x) => (
              <Link key={x.slug} to={`/compare/${x.slug}`}>Kommently vs {x.name}<Icon name="arrow" size={14} stroke={2} /></Link>
            ))}
          </div>
        </Container>
      </section>

      <CTABand
        title={`Thinking about ${r.name}? Try Kommently on your own site`}
        text="Start your 30-day Pro trial and add your first project in minutes. No credit card needed."
        secondary={{ label: 'See pricing', href: '/pricing' }}
      />
    </SiteLayout>
  );
}
