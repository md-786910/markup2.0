import React, { Fragment, useEffect, useMemo } from 'react';
import { SiteLayout, Section, SectionHeader, SmartLink } from './site';
import { usePageContent } from '../content/siteContent';
import { splitMarker } from '../content/preview';
import { usePlansData, useTrialDays } from '../utils/livePlans';
import { PLANS } from '../data/pricing';

// Privacy policy, terms and cookie policy. Their text is in
// content/pages/<key>.json, editable in the admin panel. The text of a section
// is written with a few marks, one block per line:
//
//   ## Subheading      - Bullet point      **bold**      [link text](address)
//
// The server reads the same marks (server/utils/siteContent/legalText.js).

const INLINE = /(\*\*[^*\n]+\*\*|\[[^\]\n]+\]\([^\s()]+\))/;

function inline(text) {
  return text.split(INLINE).map((part, i) => {
    if (i % 2 === 0) return part;
    if (part.startsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>;
    const at = part.indexOf('](');
    return <SmartLink key={i} href={part.slice(at + 2, -1)}>{part.slice(1, at)}</SmartLink>;
  });
}

function LegalText({ text: marked, facts }) {
  // In the admin's preview, every block leads to the field the text came from
  const [text, marker] = splitMarker(marked);
  const filled = text.replace(/\{(\w+)\}/g, (m, k) => (k in facts ? facts[k] : m));
  const blocks = [];
  for (const line of filled.split('\n').map((l) => l.trim()).filter(Boolean)) {
    const [, mark, words] = /^(?:(##(?=[^#])|[-•](?=\s))\s*)?(.*)$/.exec(line);
    const last = blocks[blocks.length - 1];
    if (mark === '##') blocks.push({ heading: words });
    else if (!mark) blocks.push({ paragraph: words });
    else if (last?.points) last.points.push(words);
    else blocks.push({ points: [words] });
  }
  return blocks.map((b, i) => {
    if (b.heading) return <h3 key={i}>{b.heading}{marker}</h3>;
    if (b.points) return <ul key={i} className="list-disc pl-6">{b.points.map((p, j) => <li key={j}>{inline(p)}{marker}</li>)}</ul>;
    return <p key={i}>{inline(b.paragraph)}{marker}</p>;
  });
}

const slug = (title) => title.toLowerCase().replace(/^[\d.\s]+/, '').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Where the table of contents leads: a section's own address, else one made from its title
function withIds(items) {
  const used = new Set();
  return items.map((item, i) => {
    let id = item.anchor || slug(splitMarker(item.title)[0]) || `section-${i + 1}`;
    if (used.has(id)) id = `${id}-${i + 1}`;
    used.add(id);
    return { ...item, id };
  });
}

// Prices and trial length in the texts are always today's
function useFacts() {
  const plans = usePlansData()?.plans;
  const trialDays = useTrialDays();
  const price = (id) => `$${plans?.[id]?.price > 0 ? plans[id].price : PLANS.find((p) => p.id === id).price}`;
  return { starterPrice: price('starter'), proPrice: price('pro'), trialDays };
}

export default function LegalPage({ pageKey, defaults }) {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  const { hero, contents, sections } = usePageContent(pageKey, defaults);
  const facts = useFacts();
  const items = useMemo(() => withIds(sections.items), [sections]);

  return (
    <SiteLayout>
      <Section tone="light">
        <SectionHeader as="h1" title={hero.title} lead={hero.updated} />
        <div className="km-prose">
          {contents.visible ? (
            <nav className="km-feat" aria-label={contents.title} style={{ marginBottom: 48 }}>
              <h2 style={{ margin: '0 0 4px' }}>{contents.title}</h2>
              <ol className="list-decimal pl-6" style={{ margin: 0 }}>
                {items.map((section) => (
                  <li key={section.id}>
                    <a href={`#${section.id}`}>{splitMarker(section.title)[0].replace(/^\d+\.\s/, '')}</a>
                  </li>
                ))}
              </ol>
            </nav>
          ) : null}
          {items.map((section) => (
            <Fragment key={section.id}>
              <h2 id={section.id}>{section.title}</h2>
              <LegalText text={section.text} facts={facts} />
            </Fragment>
          ))}
        </div>
      </Section>
    </SiteLayout>
  );
}
