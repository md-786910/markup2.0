import React from 'react';
import { TrialText } from '../../utils/livePlans';
import { ArrowLink, CTA, Container, CtaLink, Icon, Shot, TRIAL } from './index';
import { ProviderLogo } from './providerLogos';

// The home hero, built for selling: the outcome, the value, trust facts,
// a primary "Start free trial", and the product itself: the app's real project
// review screen (public/images/product/hero-review.webp, captured at 2x from the
// client's ProjectView with sample data), with a Slack notification on it. Copy states only
// what the product does today.

const TITLE = 'Point at the page. Say what to change.';
const LEAD = 'Your team and clients drop numbered pins on live websites and PDFs. Every comment lands on the exact spot, with its own thread and a clear status, so feedback rounds finish faster.';
const TRUST = ['30-day Pro trial', 'No credit card', 'Nothing to install on your site', 'Clients review without an account'];
const PROVIDERS = ['Slack', 'Jira', 'Discord', 'Microsoft Teams'];

function Trust({ center }) {
  return (
    <ul className={`km-hx-trust${center ? ' center' : ''}`}>
      {TRUST.map((t) => <li key={t}><Icon name="check" size={16} stroke={2.4} /><TrialText text={t} /></li>)}
    </ul>
  );
}

function WorksWith({ center, label = 'Works with' }) {
  return (
    <div className={`km-hx-works${center ? ' center' : ''}`}>
      <span>{label}</span>
      {PROVIDERS.map((p) => <ProviderLogo key={p} name={p} size={32} />)}
    </div>
  );
}

// A Slack notification floating on the product screenshot
function SlackToast() {
  return (
    <div className="km-hx-card km-hx-toast" aria-hidden="true">
      <ProviderLogo name="Slack" size={30} />
      <div>
        <b>New pin #2 on example.com redesign</b>
        <small>Sent to #design-reviews</small>
      </div>
    </div>
  );
}

function Stage({ wide }) {
  return (
    <div className={`km-hx-stage${wide ? ' wide' : ''}`}>
      <Shot
        src="/images/product/hero-review.webp"
        alt="The Kommently project view: a client homepage with numbered pins and an open pin thread with status, priority, comments and a mention"
        eager
      />
      <SlackToast />
    </div>
  );
}

const Actions = ({ center }) => (
  <div className={`km-actions${center ? ' center' : ''}`}>
    <CTA href={TRIAL.href} icon="arrow">{TRIAL.label}</CTA>
    <CTA href="#how" variant="secondary">See how it works</CTA>
  </div>
);

// Centered headline, value line, trial CTA and trust facts, then a wide product stage
export function HeroCentered() {
  return (
    <section className="km-hero km-hx km-hx-a">
      <Container>
        <div className="km-hx-top">
          <div className="km-hx-pill"><span className="km-hx-dot" />Website and document review</div>
          <h1 className="km-h1 km-hx-h1">{TITLE}</h1>
          <p className="km-lead">{LEAD}</p>
          <Actions center />
          <Trust center />
        </div>
        <Stage wide />
        <WorksWith center />
      </Container>
    </section>
  );
}

// Real product screens (captured at 2x from the client app with sample data)
export const SHOTS = {
  review: { src: '/images/product/hero-review.webp', alt: 'The Kommently project view: a client homepage with numbered pins and an open pin thread with status, priority, assignee, due date, labels and comments' },
  board: { src: '/images/product/app-board.webp', alt: 'The Kommently task board: feedback cards in Open, In progress, In review and Resolved columns with priority, labels, due dates and assignees' },
  projects: { src: '/images/product/app-projects.webp', alt: 'The Kommently Projects page: project cards with review status, open and resolved counts, filtered by view and type' },
};

// The Slack message that floats on the hero screenshot
export function SlackCard({ card }) {
  return (
    <div className="km-hx-card km-hb-float" aria-hidden="true">
      <div className="km-hb-float-h">
        <ProviderLogo name="Slack" size={30} />
        <div><b>{card.title}</b><small>{card.meta}</small></div>
      </div>
      <p><b>{card.pin}</b> {card.project}</p>
      <p className="q">{card.quote}</p>
      <span className="km-hb-float-btn">{card.button}</span>
    </div>
  );
}

// Editorial layout: a very large left-aligned headline, the lead and actions
// below it on the left, the product screenshot on the right bleeding off the
// edge of the screen with the Slack message on its left edge, a soft brand
// wash behind the top right, and the "Works with" logos.
// Content: `hero` in content/pages/home.json.
export function HeroEditorial({ title, lead, primary, secondary, note, image, slackCard, worksWith, bg }) {
  return (
    <section className={`km-hb${bg ? ` bg-${bg}` : ''}`}>
      <div className="km-hb-wash" aria-hidden="true" />
      <Container className="km-hb-in">
        <h1 className="km-hb-h1">{title}</h1>
        <div className="km-hb-body">
          <div className="km-hb-copy">
            <p className="km-hb-lead">{lead}</p>
            <div className="km-hb-actions">
              <CtaLink link={primary} icon="arrow" />
              <ArrowLink link={secondary} />
            </div>
            {note ? <p className="km-hb-note"><TrialText text={note} /></p> : null}
            {worksWith ? <WorksWith label={worksWith} /> : null}
          </div>
          <div className="km-hb-visual">
            <div className="km-hb-shot">
              <Shot src={image.src} alt={image.alt} eager />
            </div>
            {slackCard.title ? <SlackCard card={slackCard} /> : null}
          </div>
        </div>
      </Container>
    </section>
  );
}
