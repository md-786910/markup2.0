import React, { useEffect } from 'react';
import PlanCards, { useTrialDays, usePlansData } from '../components/PlanCards';
import { SiteLayout, Section, SectionHeader, FAQ as FaqBlock, CTABand, Icon, SmartLink } from '../components/site';
import { TrialText } from '../utils/livePlans';
import OurBrands from '../components/site/ourBrands';
import { usePageContent } from '../content/siteContent';
import defaults from '../content/pages/pricing.json';

// Text and links, and the published prices of other tools: content/pages/pricing.json,
// editable in the admin panel. Those prices are monthly billing, read on each
// vendor's own pricing page: re-check them and update the date in the note.

// Same limits as server/config/plans.js
const COMPARE_PLANS = ['Free', 'Starter', 'Pro', 'Enterprise'];
// [label key in the content (tiers.labels), Free, Starter, Pro, Enterprise]
const FEATURES = [
  ['review', true, true, true, true],
  ['projects', '2', '15', 'Unlimited', 'Unlimited'],
  ['workspaces', '1', '3', 'Unlimited', 'Unlimited'],
  ['members', '5', '25', 'Unlimited', 'Unlimited'],
  ['guests', '2', '10', '50', 'Custom'],
  ['storage', '200 MB', '5 GB', '25 GB', '100 GB'],
  ['reviewLinks', false, true, true, true],
  ['integrations', false, true, true, true],
  ['activityLog', false, true, true, true],
  ['versionHistory', false, false, true, true],
];

// Kommently's own column of the price table until /api/plans answers
const KOMMENTLY = { name: 'Kommently', from: '$12/mo', includes: 'Starter: 25 members, 15 projects', free: '2 projects', trial: '30 days, no card', team10: '$12' };
// Live versions of the two tables, from /api/plans (admin prices, limits and feature switches)
const COMPARE_IDS = ['free', 'starter', 'pro', 'enterprise'];
const count = (n) => (n >= 999 ? 'Unlimited' : String(n));
const storage = (mb) => (mb >= 1024 ? `${+(mb / 1024).toFixed(1)} GB` : `${mb} MB`);
function liveFeatures(plans) {
  const l = COMPARE_IDS.map((id) => plans[id]?.limits);
  if (l.some((x) => !x)) return FEATURES;
  const row = (key, fn) => [key, ...l.map(fn)];
  return [
    FEATURES[0],
    row('projects', (x) => count(x.maxProjects)),
    row('workspaces', (x) => count(x.maxWorkspaces)),
    row('members', (x) => count(x.maxMembers)),
    row('guests', (x) => count(x.maxGuests)),
    row('storage', (x) => storage(x.maxStorageMB)),
    FEATURES[6],
    row('integrations', (x) => !!x.hasIntegrations),
    row('activityLog', (x) => !!x.hasActivityLogs),
    row('versionHistory', (x) => !!x.hasVersionHistory),
  ];
}
function liveKommently(plans, trialDays) {
  const paid = Object.values(plans)
    .filter((p) => p.enabled !== false && p.price > 0 && p.limits)
    .sort((a, b) => a.price - b.price);
  const first = paid[0];
  if (!first) return KOMMENTLY;
  const team = paid.find((p) => p.limits.maxMembers >= 10);
  const free = plans.free;
  return {
    ...KOMMENTLY,
    from: `$${first.price}/mo`,
    includes: `${first.name}: ${count(first.limits.maxMembers)} members, ${count(first.limits.maxProjects)} projects`,
    free: free && free.enabled !== false && free.limits ? `${count(free.limits.maxProjects)} projects` : 'No',
    trial: `${trialDays} days, no card`,
    team10: team ? `$${team.price}` : KOMMENTLY.team10,
  };
}

const COMPARE_ROWS = ['from', 'includes', 'model', 'free', 'trial', 'team10'];

export default function PricingPage() {
  const c = usePageContent('pricing', defaults);
  const trialDays = useTrialDays();
  const live = usePlansData();
  const features = live ? liveFeatures(live.plans) : FEATURES;
  const tools = c.market.tools;
  const competitors = [{ ...(live ? liveKommently(live.plans, trialDays) : KOMMENTLY), model: c.market.ourModel, us: true }, ...tools];
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <SiteLayout>
      {/* Plans */}
      <Section tone="light" className="km-pricing-top">
        <SectionHeader
          as="h1"
          eyebrow={c.hero.eyebrow}
          title={c.hero.title}
          lead={c.hero.lead ? <TrialText text={c.hero.lead} /> : null}
        />
        <PlanCards copy={c.plans} />
        {c.hero.note ? <p className="km-note km-center" style={{ marginTop: 24 }}><TrialText text={c.hero.note} /></p> : null}
      </Section>

      {/* What changes by tier */}
      {c.tiers.visible ? <Section tone="muted">
        <SectionHeader eyebrow={c.tiers.eyebrow} title={c.tiers.title} lead={c.tiers.lead} />
        <div className="km-table-wrap">
          <table className="km-table" style={{ minWidth: 640 }}>
            <thead>
              <tr>
                <th scope="col">{c.tiers.featureColumn}</th>
                {COMPARE_PLANS.map((name) => <th key={name} scope="col">{name}</th>)}
              </tr>
            </thead>
            <tbody>
              {features.map(([feature, ...values]) => (
                <tr key={feature}>
                  <td>{c.tiers.labels[feature]}</td>
                  {values.map((value, index) => (
                    <td key={`${feature}-${index}`}>
                      {typeof value === 'string' ? value : value
                        ? <span style={{ color: 'var(--brand-600)', display: 'inline-flex' }} title="Included"><Icon name="check" size={16} stroke={2.4} /><span className="sr-only">Included</span></span>
                        : <span style={{ color: 'var(--slate-400)', display: 'inline-flex' }} title="Not included"><Icon name="x" size={16} /><span className="sr-only">Not included</span></span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section> : null}

      {/* How we compare */}
      {c.market.visible ? <Section tone="light">
        <SectionHeader eyebrow={c.market.eyebrow} title={c.market.title} lead={c.market.lead} />
        <div className="km-table-wrap">
          <table className="km-table" style={{ minWidth: 760 }}>
            <thead>
              <tr>
                <th scope="col"><span className="sr-only">Compare</span></th>
                {competitors.map((t, i) => (
                  <th key={i} scope="col" style={t.us ? { background: 'var(--brand-50)', color: 'var(--brand-600)' } : undefined}>{t.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {COMPARE_ROWS.map((key) => (
                <tr key={key}>
                  <th scope="row" style={{ background: 'var(--surface)', fontWeight: 500, whiteSpace: 'normal' }}>{c.market.labels[key]}</th>
                  {competitors.map((t, i) => (
                    <td key={i} style={t.us ? { background: 'var(--brand-50)', color: 'var(--text)', fontWeight: 600 } : undefined}>{t[key]}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="km-note km-center" style={{ maxWidth: 820, margin: '16px auto 0' }}>
          {c.market.sourcesNote}{' '}
          {tools.map((t, i, list) => (
            <React.Fragment key={i}>
              <a href={t.href} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'underline' }}>{t.name}</a>
              {i < list.length - 1 ? ', ' : ''}
            </React.Fragment>
          ))}
          . {c.market.note}
        </p>
      </Section> : null}

      <FaqBlock
        title={c.faq.title}
        items={c.faq.items.map(({ question, answer }) => ({ q: question, a: answer.replace(/\b30-day\b/g, `${trialDays}-day`) }))}
      >
        <p className="km-note km-center" style={{ marginTop: 20 }}>
          {c.faq.more} <SmartLink href={c.faq.moreLink.href} className="kc-link">{c.faq.moreLink.label}</SmartLink>.
        </p>
      </FaqBlock>

      <OurBrands tone="light" copy={c.brands} />
      <CTABand {...c.cta} />
    </SiteLayout>
  );
}
