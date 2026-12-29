import React, { useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLink, SiteLayout, Container, CTABand, CtaLink, Icon, Shot, SmartLink } from '../components/site';
import Accordion from '../components/Accordion';
import { usePlansData } from '../utils/livePlans';
import { COMPARE_SLUGS, useContents } from '../content/siteContent';
import hubDefaults from '../content/pages/compare.json';
import factDefaults from '../content/pages/compare-facts.json';
import pastel from '../content/pages/compare-pastel.json';
import ruttl from '../content/pages/compare-ruttl.json';
import bugherd from '../content/pages/compare-bugherd.json';
import markerIo from '../content/pages/compare-marker-io.json';
import feedbucket from '../content/pages/compare-feedbucket.json';
import webvizio from '../content/pages/compare-webvizio.json';
import zipboard from '../content/pages/compare-zipboard.json';
import atarim from '../content/pages/compare-atarim.json';

// /compare and /compare/<slug>. Content: content/pages/compare*.json, editable
// in the admin panel; compare-facts.json is shared by all of them.
// Keep it factual: every competitor fact was read on the vendor's own website
// (homepage and pricing page) on the date in compare-facts.json, never from
// memory or third-party sites; null means "not stated on their site". Re-check
// each vendor and update that date before relying on it. Prices are published
// USD list prices, monthly billing unless noted. Kommently only what it does.
// Styles: styles/compare.css (km-cv-*) and styles/company.css (km-cp-*).

const DEFAULTS = {
  compare: hubDefaults,
  'compare-facts': factDefaults,
  'compare-pastel': pastel,
  'compare-ruttl': ruttl,
  'compare-bugherd': bugherd,
  'compare-marker-io': markerIo,
  'compare-feedbucket': feedbucket,
  'compare-webvizio': webvizio,
  'compare-zipboard': zipboard,
  'compare-atarim': atarim,
};

// Kommently's facts come from the live plans (admin prices and limits), so the
// page never shows a stale price; the fallback matches server/config/plans.js.
const FALLBACK = { price: '$12', members: 25, plan: 'Starter', freeProjects: 2, freeMembers: 5 };

function useFacts() {
  const live = usePlansData();
  return useMemo(() => {
    if (!live || !live.plans) return FALLBACK;
    const paid = Object.values(live.plans)
      .filter((p) => p.enabled !== false && p.price > 0)
      .sort((a, b) => a.price - b.price)[0];
    const free = live.plans.free;
    const facts = { ...FALLBACK };
    if (paid && paid.limits) Object.assign(facts, { price: `$${paid.price}`, members: paid.limits.maxMembers, plan: paid.name || FALLBACK.plan });
    if (free && free.limits) Object.assign(facts, { freeProjects: free.limits.maxProjects, freeMembers: free.limits.maxMembers });
    return facts;
  }, [live]);
}

// Fills {price}, {members}, {plan}, {freeProjects}, {freeMembers} and {checkedOn}
// in every text of the content
function fill(value, facts) {
  if (typeof value === 'string') return value.replace(/\{(\w+)\}/g, (m, k) => (k in facts ? facts[k] : m));
  if (Array.isArray(value)) return value.map((v) => fill(v, facts));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fill(v, facts)]));
  return value;
}

function useCompare() {
  const contents = useContents(DEFAULTS);
  const live = useFacts();
  return useMemo(() => {
    const facts = { ...live, checkedOn: contents['compare-facts'].sources.checkedOn };
    const filled = fill(contents, facts);
    return {
      facts,
      hub: filled.compare,
      shared: filled['compare-facts'],
      rivals: COMPARE_SLUGS.map((slug) => ({ slug, ...filled[`compare-${slug}`] })),
    };
  }, [contents, live]);
}

// Section numbers ("01 · …") skip hidden sections
function numbers(content, keys) {
  let n = 0;
  return Object.fromEntries(keys.map((key) => [key, content[key].visible ? ++n : null]));
}

function useTop() {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
}

function Cell({ value, words }) {
  if (value === true) return <span className="km-cp-yes"><Icon name="check" size={16} stroke={2.4} />{words.yes}</span>;
  if (value === false) return <span className="km-cp-no"><Icon name="x" size={16} stroke={2.2} />{words.no}</span>;
  if (value == null) return <span className="km-cp-na">{words.unknown}</span>;
  return <span>{value}</span>;
}

function CheckedNote({ text, sources }) {
  return (
    <p className="km-cp-checked">
      {text.before}
      {sources ? <> ({sources.map((s, i) => <React.Fragment key={i}>{i ? ', ' : ''}<a href={s} target="_blank" rel="noopener noreferrer">{s.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}</a></React.Fragment>)})</> : null}. {text.after}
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

function SplitHero({ title, lead, image, children }) {
  return (
    <section className="km-cv-hero">
      <Container className="km-cv-hero-in">
        <div className="km-cv-hero-copy">
          <h1 className="km-co-h1">{title}</h1>
          <p className="km-co-lead">{lead}</p>
          {children}
        </div>
        <div className="km-cv-hero-shot">
          <Shot {...image} eager />
        </div>
      </Container>
    </section>
  );
}

// Big-number cards: { big, title, text }
function StatCards({ items }) {
  return (
    <div className={`km-cv-stats n${items.length}`}>
      {items.map((s, i) => (
        <div key={i} className={`km-cv-stat t${i % 3}`}>
          <div className="km-cv-stat-big">{s.big}</div>
          <h3>{s.title}</h3>
          <p>{s.text}</p>
        </div>
      ))}
    </div>
  );
}

// FAQ: heading on the left, questions on the right
function FaqBlock({ n, c }) {
  if (!c.visible) return null;
  return (
    <section className="km-sec">
      <Container>
        <div className="km-cv-faq">
          <div className="km-cv-faq-head">
            <Step n={n}>{c.label}</Step>
            <h2 className="km-h2">{c.title}</h2>
          </div>
          <Accordion items={c.items} idPrefix="compare-faq" />
        </div>
      </Container>
    </section>
  );
}

// ── /compare ────────────────────────────────────────────────────────────────
export function CompareHubPage() {
  useTop();
  const { hub: c, shared, rivals } = useCompare();
  const n = numbers(c, ['why', 'table', 'cards', 'other', 'faq']);
  const cols = ['noInstall', 'docs', 'devInfo', 'from'];
  const words = shared.table;

  return (
    <SiteLayout>
      <SplitHero title={c.hero.title} lead={c.hero.lead} image={c.hero.image}>
        <ul className="km-cv-checks">
          {c.hero.checks.map((text, i) => <li key={i}><Icon name="check" size={16} stroke={2.4} />{text}</li>)}
        </ul>
        <div className="km-co-actions">
          <CtaLink link={c.hero.primary} icon="arrow" />
          <ArrowLink link={c.hero.secondary} />
        </div>
      </SplitHero>

      {c.why.visible ? <section className="km-sec muted">
        <Container>
          <Head n={n.why} label={c.why.label} title={c.why.title} />
          <StatCards items={c.why.items} />
        </Container>
      </section> : null}

      {c.table.visible ? <section className="km-sec" id="table">
        <Container>
          <Head n={n.table} label={c.table.label} title={c.table.title} />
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
                  <th scope="col">{c.table.columns.tool}</th>
                  {cols.map((key) => <th key={key} scope="col">{c.table.columns[key]}</th>)}
                  <th scope="col"><span className="kb-sr">Details</span></th>
                </tr>
              </thead>
              <tbody>
                <tr className="km-cp-us">
                  <th scope="row">Kommently</th>
                  {cols.map((key) => <td key={key}><Cell value={shared.table.kommently[key]} words={words} /></td>)}
                  <td>{c.table.pricingLink.label ? <SmartLink href={c.table.pricingLink.href} className="km-cp-more">{c.table.pricingLink.label}</SmartLink> : null}</td>
                </tr>
                {rivals.map((r) => (
                  <tr key={r.slug}>
                    <th scope="row">{r.tool.name}</th>
                    {cols.map((key) => <td key={key}><Cell value={r.tool.values[key]} words={words} /></td>)}
                    <td><Link to={`/compare/${r.slug}`} className="km-cp-more">{c.table.compareLink}<Icon name="arrow" size={14} stroke={2} /></Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <CheckedNote text={shared.sources} />
        </Container>
      </section> : null}

      {c.cards.visible ? <section className="km-sec muted">
        <Container>
          <Head n={n.cards} label={c.cards.label} title={c.cards.title} />
          <div className="km-cp-cards">
            {rivals.map((r) => (
              <Link key={r.slug} to={`/compare/${r.slug}`} className="km-cp-card km-cv-card">
                <div className="km-cv-card-top">
                  <span className="km-cv-ini" aria-hidden="true">{r.tool.name[0].toUpperCase()}</span>
                  <h3>{r.hero.title}</h3>
                </div>
                <p>{r.tool.summary}</p>
                <span className="km-co-go">{c.cards.linkText}<Icon name="arrow" size={16} stroke={2} /></span>
              </Link>
            ))}
          </div>
        </Container>
      </section> : null}

      {c.other.visible ? <section className="km-sec">
        <Container>
          <Head n={n.other} label={c.other.label} title={c.other.title} sub={c.other.text} />
          <div className="km-cp-other">
            {c.other.items.map((g, i) => (
              <div key={i} className="km-co-principle">
                <h3>{g.title}</h3>
                <p>{g.text}</p>
                <p className="km-cp-tools">{g.tools.join(' · ')}</p>
              </div>
            ))}
          </div>
        </Container>
      </section> : null}

      <FaqBlock n={n.faq} c={c.faq} />

      <CTABand {...c.cta} />
    </SiteLayout>
  );
}

// ── /compare/<slug> ─────────────────────────────────────────────────────────
export function CompetitorPage({ slug }) {
  useTop();
  const { facts, shared, rivals } = useCompare();
  const r = rivals.find((x) => x.slug === slug);
  if (!r) return null;
  const { name, values, sources } = r.tool;
  const n = numbers(r, ['why', 'table', 'pricing', 'faq']);
  const { lines, card, teamOf10 } = r.pricing;
  // The team-of-10 example only holds while the first paid plan covers 10 people
  const team = teamOf10.price && facts.members >= 10 ? teamOf10 : null;

  return (
    <SiteLayout>
      <SplitHero title={r.hero.title} lead={r.hero.lead} image={r.hero.image}>
        <div className="km-co-actions">
          <CtaLink link={r.hero.primary} icon="arrow" />
          <ArrowLink link={r.hero.secondary} />
        </div>
      </SplitHero>

      {r.why.visible ? <section className="km-sec muted">
        <Container>
          <Head n={n.why} label={r.why.label} title={r.why.title} />
          <StatCards items={r.why.items} />
        </Container>
      </section> : null}

      {r.table.visible ? <section className="km-sec">
        <Container>
          <Head n={n.table} label={r.table.label} title={r.table.title} sub={r.table.text} />
          <div className="km-cv-grid" role="table" aria-label={`Kommently and ${name} compared`}>
            <div className="km-cv-grid-row head" role="row">
              <div role="columnheader">{r.table.capabilityColumn}</div>
              <div role="columnheader" className="us">Kommently</div>
              <div role="columnheader">{name}</div>
            </div>
            {Object.entries(shared.table.labels).map(([key, label]) => (
              <div key={key} className="km-cv-grid-row" role="row">
                <div role="rowheader">{label}</div>
                <div role="cell" className="us"><Cell value={shared.table.kommently[key]} words={shared.table} /></div>
                <div role="cell"><Cell value={values[key]} words={shared.table} /></div>
              </div>
            ))}
          </div>
          <CheckedNote text={shared.sources} sources={sources} />
        </Container>
      </section> : null}

      {r.pricing.visible ? <section className="km-sec muted">
        <Container>
          <div className="km-cv-price">
            <div className="km-cv-price-copy">
              <Step n={n.pricing}>{r.pricing.label}</Step>
              <h2 className="km-h2">{r.pricing.title}</h2>
              <p className="km-co-sub">{r.pricing.text}</p>
              <ul className="km-cv-price-list">
                <li><b>{lines.tool}</b> {values.from}</li>
                {team ? <li><b>{lines.toolTeam}</b> {team.price} ({team.how})</li> : null}
                <li><b>{team ? lines.usTeam : lines.us}</b> {facts.price}/mo</li>
              </ul>
            </div>
            <div className="km-cv-price-card">
              {team ? (
                <>
                  <span className="km-cv-price-tag">{card.teamTitle}</span>
                  <div className="km-cv-price-row">
                    <b>{team.price}</b>
                    <span>{name}</span>
                  </div>
                  <div className="km-cv-price-row us">
                    <b>{facts.price}/mo</b>
                    <span>{card.title}</span>
                  </div>
                </>
              ) : (
                <>
                  <span className="km-cv-price-tag">{card.title}</span>
                  <div className="km-cv-price-row us">
                    <b>{facts.price}/mo</b>
                    <span>{card.priceText}</span>
                  </div>
                  <div className="km-cv-price-row">
                    <b>{card.freeTitle}</b>
                    <span>{card.freeText}</span>
                  </div>
                </>
              )}
              <p>{card.note}</p>
            </div>
          </div>
        </Container>
      </section> : null}

      <FaqBlock n={n.faq} c={r.faq} />

      {r.more.visible ? <section className="km-sec muted">
        <Container>
          <div className="km-co-head">
            {r.more.eyebrow ? <div className="km-eyebrow">{r.more.eyebrow}</div> : null}
            <h2 className="km-h2 sm">{r.more.title}</h2>
          </div>
          <div className="km-cp-links">
            {rivals.filter((x) => x.slug !== r.slug).map((x) => (
              <Link key={x.slug} to={`/compare/${x.slug}`}>{x.hero.title}<Icon name="arrow" size={14} stroke={2} /></Link>
            ))}
          </div>
        </Container>
      </section> : null}

      <CTABand {...r.cta} />
    </SiteLayout>
  );
}
