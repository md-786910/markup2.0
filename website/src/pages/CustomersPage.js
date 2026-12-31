import React, { useEffect } from 'react';
import { SiteLayout, Hero, Section, SectionHeader, CTABand, Icon, Badge } from '../components/site';
import OurBrands from '../components/site/ourBrands';
import { usePageContent } from '../content/siteContent';
import defaults from '../content/pages/use-cases.json';

// Text and links: content/pages/use-cases.json, editable in the admin panel.
// The access levels and roles match the app's access model (server/utils/access.js).

// Illustration of a review round (sample data, not customer numbers)
function ReviewHealth({ health, label }) {
  return (
    <div className="km-mock status" role="img" aria-label={label}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div>
          <div className="km-eyebrow" style={{ marginBottom: 2 }}>{health.eyebrow}</div>
          <div className="km-h3">{health.title}</div>
        </div>
        <Badge tone="approved">{health.status}</Badge>
      </div>
      {health.rows.map((row, i) => (
        <div key={i} className="km-statrow">
          <span className="km-ico" style={{ margin: 0, width: 32, height: 32 }}><Icon name="check" size={16} stroke={2} /></span>
          <div><b>{row.label}</b></div>
          <Badge tone={row.statusTone}>{row.status}</Badge>
        </div>
      ))}
    </div>
  );
}

function RoleList({ title, lead, rows }) {
  return (
    <article className="km-feat">
      <h3 className="km-h3">{title}</h3>
      <p>{lead}</p>
      <div className="km-table-wrap" style={{ width: '100%', marginTop: 8 }}>
        <table className="km-table">
          <tbody>
            {rows.map((row, i) => (
              <tr key={i}>
                <td style={{ width: 150 }}>{row.title}</td>
                <td>{row.text}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </article>
  );
}

export default function CustomersPage() {
  const c = usePageContent('use-cases', defaults);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <SiteLayout>
      <Hero
        eyebrow={c.hero.eyebrow}
        title={c.hero.title}
        lead={c.hero.lead}
        primary={{ ...c.hero.primary, icon: 'arrow' }}
        secondary={c.hero.secondary}
        visual={<ReviewHealth health={c.hero.health} label={c.hero.imageLabel} />}
      />

      {c.teams.visible ? <Section tone="muted">
        <SectionHeader eyebrow={c.teams.eyebrow} title={c.teams.title} lead={c.teams.lead} />
        <div className="km-grid c3">
          {c.teams.items.map((segment, i) => (
            <article key={i} className="km-feat">
              <span className="km-ico"><Icon name={segment.icon} size={20} /></span>
              <h3 className="km-h3">{segment.title}</h3>
              <p>{segment.text}</p>
              <ul className="km-points" style={{ marginTop: 12 }}>
                {segment.points.map((metric, j) => (
                  <li key={j}><Icon name="check" size={16} stroke={2.4} />{metric}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </Section> : null}

      {c.access.visible ? <Section tone="light">
        <SectionHeader eyebrow={c.access.eyebrow} title={c.access.title} lead={c.access.lead} />
        <div className="km-grid c2">
          <RoleList {...c.access.levels} />
          <RoleList {...c.access.roles} />
        </div>
      </Section> : null}

      <OurBrands tone="muted" copy={c.brands} />
      <CTABand {...c.cta} />
    </SiteLayout>
  );
}
