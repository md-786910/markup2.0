import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { SiteLayout, Container, CTA, CTABand, Icon, TRIAL } from '../components/site';
import { usePlansData } from '../utils/livePlans';
import { COMPARED_ON, KOMMENTLY, OTHER_TOOLS, RIVALS, ROWS } from '../data/competitors';

// /compare and /compare/<slug>. Facts and sources: data/competitors.js.
// Styles: styles/company.css (km-cp-*).

// Kommently's lowest paid price from /api/plans (admin prices)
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

function useKommently() {
  const facts = useFacts();
  const fill = (v) => (typeof v === 'string' ? v.replace(/\{(\w+)\}/g, (m, k) => (k in facts ? facts[k] : m)) : v);
  const values = Object.fromEntries(Object.entries(KOMMENTLY).map(([k, v]) => [k, fill(v)]));
  return { values, fill };
}

function Cell({ value }) {
  if (value === true) return <span className="km-cp-yes"><Icon name="check" size={16} stroke={2.4} />Yes</span>;
  if (value === false) return <span className="km-cp-no"><Icon name="x" size={16} stroke={2.2} />No</span>;
  if (value == null) return <span className="km-cp-na">Not stated on their site</span>;
  return <span>{value}</span>;
}

function useTop() {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
}

function Hero({ eyebrow, title, lead, children }) {
  return (
    <section className="km-co-hero center">
      <Container>
        <div className="km-co-hero-copy center">
          <div className="km-hx-pill"><span className="km-hx-dot" />{eyebrow}</div>
          <h1 className="km-co-h1">{title}</h1>
          <p className="km-co-lead">{lead}</p>
          {children}
        </div>
      </Container>
    </section>
  );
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

// /compare
export function CompareHubPage() {
  useTop();
  const { values: kommently } = useKommently();
  const cols = ['noInstall', 'docs', 'guestComment', 'from'];

  return (
    <SiteLayout>
      <Hero
        eyebrow="Compare"
        title="Kommently compared with other website feedback tools"
        lead="An honest side-by-side with other website feedback tools: how reviewers get in, what you can review, and what it costs. Including where another tool may suit you better."
      />

      <section className="km-sec muted">
        <Container>
          <div className="km-co-head">
            <div className="km-eyebrow">At a glance</div>
            <h2 className="km-h2">Website review tools side by side</h2>
          </div>
          <div className="km-table-wrap">
            <table className="km-table km-cp-table" style={{ minWidth: 860 }}>
              <thead>
                <tr>
                  <th scope="col">Tool</th>
                  {cols.map((key) => <th key={key} scope="col">{ROWS.find(([k]) => k === key)[1]}</th>)}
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

      <section className="km-sec">
        <Container>
          <div className="km-co-head">
            <div className="km-eyebrow">One by one</div>
            <h2 className="km-h2">Kommently vs&hellip;</h2>
          </div>
          <div className="km-cp-cards">
            {RIVALS.map((r) => (
              <Link key={r.slug} to={`/compare/${r.slug}`} className="km-cp-card">
                <h3>Kommently vs {r.name}</h3>
                <p>{r.summary}</p>
                <span className="km-co-go">Read the comparison<Icon name="arrow" size={16} stroke={2} /></span>
              </Link>
            ))}
          </div>
        </Container>
      </section>

      <section className="km-sec muted">
        <Container>
          <div className="km-co-head">
            <div className="km-eyebrow">Different jobs</div>
            <h2 className="km-h2">Looking for something else?</h2>
            <p className="km-co-sub">These tools solve a different problem than reviewing websites with your team and clients, so we don&rsquo;t compare them feature by feature.</p>
          </div>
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

      <CTABand
        title="Try Kommently on your own site"
        text="Paste a URL and start pinning comments on the live page. Nothing to install."
        secondary={{ label: 'Compare plans', href: '/pricing' }}
      />
    </SiteLayout>
  );
}

// /compare/<slug>
export function CompetitorPage({ slug }) {
  useTop();
  const { values: kommently, fill } = useKommently();
  const r = RIVALS.find((x) => x.slug === slug);
  if (!r) return null;

  return (
    <SiteLayout>
      <Hero eyebrow={<>Kommently vs {r.name}</>} title={`Kommently vs ${r.name}`} lead={r.summary}>
        <div className="km-co-actions center">
          <CTA href={TRIAL.href} icon="arrow">{TRIAL.label}</CTA>
          <Link className="km-hb-link" to="/compare">All comparisons <Icon name="arrow" size={16} stroke={2} /></Link>
        </div>
      </Hero>

      <section className="km-sec muted">
        <Container>
          <div className="km-cp-choose">
            <div className="km-cp-choose-card">
              <div className="km-eyebrow">{r.name}</div>
              <p><b>{r.chooseThem}</b></p>
            </div>
            <div className="km-cp-choose-card us">
              <div className="km-eyebrow">Kommently</div>
              <p><b>{fill(r.chooseUs)}</b></p>
            </div>
          </div>
        </Container>
      </section>

      <section className="km-sec">
        <Container>
          <div className="km-co-head">
            <div className="km-eyebrow">Feature by feature</div>
            <h2 className="km-h2">Kommently and {r.name} side by side</h2>
          </div>
          <div className="km-table-wrap">
            <table className="km-table km-cp-table" style={{ minWidth: 720 }}>
              <thead>
                <tr>
                  <th scope="col">&nbsp;</th>
                  <th scope="col" className="km-cp-us">Kommently</th>
                  <th scope="col">{r.name}</th>
                </tr>
              </thead>
              <tbody>
                {ROWS.map(([key, label]) => (
                  <tr key={key}>
                    <th scope="row">{label}</th>
                    <td className="km-cp-us"><Cell value={kommently[key]} /></td>
                    <td><Cell value={r.values[key]} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <CheckedNote sources={r.sources} />
        </Container>
      </section>

      <section className="km-sec muted">
        <Container>
          <div className="km-cp-wins">
            <div className="km-co-principle">
              <h3>Where {r.name} is stronger</h3>
              <ul>{r.theyWin.map((t) => <li key={t}><Icon name="check" size={16} stroke={2.2} />{t}</li>)}</ul>
            </div>
            <div className="km-co-principle us">
              <h3>Where Kommently is stronger</h3>
              <ul>{r.weWin.map((t) => <li key={t}><Icon name="check" size={16} stroke={2.2} />{fill(t)}</li>)}</ul>
            </div>
          </div>
        </Container>
      </section>

      <section className="km-sec">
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
        title={`Thinking about ${r.name}? Try Kommently too`}
        text="Paste a URL and start pinning comments on the live page. Nothing to install."
        secondary={{ label: 'Compare plans', href: '/pricing' }}
      />
    </SiteLayout>
  );
}
