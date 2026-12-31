import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLink, SiteLayout, Container, CTABand, CtaLink, Icon, PinNumber } from '../components/site';
import { TrialText } from '../utils/livePlans';
import OurBrands from '../components/site/ourBrands';
import { usePageContent } from '../content/siteContent';
import defaults from '../content/pages/about.json';

// Only claims the product backs: no invented team, numbers or customers.
// Styles: styles/company.css (km-co-*). Text and links: content/pages/about.json,
// editable in the admin panel.

// Hero visual: the old way (a vague email) next to the Kommently way (a pin
// on the exact element, with its context)
function BeforeAfter({ before, after }) {
  return (
    <div className="km-co-ba" aria-hidden="true">
      <div className="km-co-mail">
        <div className="km-co-mail-head">
          <Icon name="mail" size={15} />
          <span>{before.subject}</span>
        </div>
        <p>{before.quote}</p>
        <div className="km-co-mail-foot">
          {before.questions.map((q, i) => <span key={i}>{q}</span>)}
        </div>
      </div>

      <div className="km-co-arrow"><Icon name="arrow" size={18} stroke={2} /></div>

      <div className="km-co-page">
        <div className="km-co-page-bar"><i /><i /><i /><span>{after.url}</span></div>
        <div className="km-co-page-body">
          <span className="km-co-line w60" />
          <span className="km-co-line w40" />
          <span className="km-co-btn">{after.button}<PinNumber n={1} size={24} /></span>
          <div className="km-co-cols"><span /><span /><span /></div>
        </div>
        <div className="km-co-note">
          <div className="km-co-note-top"><PinNumber n={1} size={20} /><b>{after.comment}</b></div>
          <div className="km-co-tags">
            <span><Icon name="phone" size={13} />{after.device}</span>
            <span><Icon name="image" size={13} />{after.screenshot}</span>
            <span><Icon name="user" size={13} />{after.assigned}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AboutPage() {
  const c = usePageContent('about', defaults);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  // The router keeps the #contact position of a page of the site
  const formHref = c.talk.form.href;
  const FormLink = formHref.startsWith('/') ? Link : 'a';
  const formLink = formHref.startsWith('/') ? { to: formHref } : { href: formHref };

  return (
    <SiteLayout>
      <section className="km-co-hero">
        <Container className="km-co-hero-in">
          <div className="km-co-hero-copy">
            {c.hero.eyebrow ? <div className="km-hx-pill"><span className="km-hx-dot" />{c.hero.eyebrow}</div> : null}
            <h1 className="km-co-h1">{c.hero.title}</h1>
            <p className="km-co-lead">{c.hero.lead}</p>
            <div className="km-co-actions">
              <CtaLink link={c.hero.primary} icon="arrow" />
              <ArrowLink link={c.hero.secondary} />
            </div>
          </div>
          <BeforeAfter before={c.hero.before} after={c.hero.after} />
        </Container>
      </section>

      {c.story.visible ? <section className="km-sec muted">
        <Container>
          <div className="km-co-story">
            <div>
              {c.story.eyebrow ? <div className="km-eyebrow">{c.story.eyebrow}</div> : null}
              <h2 className="km-h2 sm">{c.story.title}</h2>
              {c.story.quote ? <blockquote className="km-co-quote">{c.story.quote}</blockquote> : null}
            </div>
            <div className="km-co-story-text">
              {c.story.paragraphs.map((text, i) => <p key={i}>{text}</p>)}
            </div>
          </div>
        </Container>
      </section> : null}

      {c.principles.visible ? <section className="km-sec">
        <Container>
          <div className="km-co-head">
            {c.principles.eyebrow ? <div className="km-eyebrow">{c.principles.eyebrow}</div> : null}
            <h2 className="km-h2">{c.principles.title}</h2>
          </div>
          <div className="km-co-principles">
            {c.principles.items.map((p, i) => (
              <article key={i} className="km-co-principle">
                <div className="km-co-principle-top">
                  <span className="km-ico"><Icon name={p.icon} size={20} /></span>
                  <span className="km-co-num">{String(i + 1).padStart(2, '0')}</span>
                </div>
                <h3>{p.title}</h3>
                <p>{p.text}</p>
              </article>
            ))}
          </div>
        </Container>
      </section> : null}

      {c.promises.visible ? <section className="km-sec dark km-co-promises">
        <Container>
          <div className="km-co-head">
            {c.promises.eyebrow ? <div className="km-eyebrow">{c.promises.eyebrow}</div> : null}
            <h2 className="km-h2">{c.promises.title}</h2>
            {c.promises.text ? <p className="km-co-sub">{c.promises.text}</p> : null}
          </div>
          <div className="km-co-promise-grid">
            {c.promises.items.map((p, i) => (
              <div key={i} className="km-co-promise">
                <span className="km-co-promise-ico"><Icon name={p.icon} size={18} stroke={2} /></span>
                <h3>{p.title}</h3>
                <p><TrialText text={p.text} /></p>
              </div>
            ))}
          </div>
        </Container>
      </section> : null}

      {c.talk.visible ? <section id="talk" className="km-sec">
        <Container>
          <div className="km-co-talk">
            <div>
              {c.talk.eyebrow ? <div className="km-eyebrow">{c.talk.eyebrow}</div> : null}
              <h2 className="km-h2 sm">{c.talk.title}</h2>
              {c.talk.text ? <p className="km-co-sub">{c.talk.text}</p> : null}
            </div>
            <div className="km-co-talk-cards">
              <a className="km-co-talk-card" href={`mailto:${c.talk.email}`}>
                <span className="km-ico"><Icon name="mail" size={20} /></span>
                <span><b>{c.talk.emailTitle}</b><small>{c.talk.email}</small></span>
                <Icon name="arrow" size={16} stroke={2} />
              </a>
              <FormLink className="km-co-talk-card" {...formLink}>
                <span className="km-ico"><Icon name="edit" size={20} /></span>
                <span><b>{c.talk.form.title}</b><small>{c.talk.form.text}</small></span>
                <Icon name="arrow" size={16} stroke={2} />
              </FormLink>
            </div>
          </div>
        </Container>
      </section> : null}

      <OurBrands tone="muted" copy={c.brands} />
      <CTABand {...c.cta} />
    </SiteLayout>
  );
}
