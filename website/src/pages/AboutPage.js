import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { SiteLayout, Container, CTA, Icon, PinNumber, SmartLink, TRIAL } from '../components/site';
import CtaSection from '../components/CtaSection';
import { TrialText } from '../utils/livePlans';

// Only claims the product backs: no invented team, numbers or customers.
// Styles: styles/company.css (km-co-*).
const SUPPORT_EMAIL = 'hello@kommently.app';

const PRINCIPLES = [
  {
    icon: 'chat',
    title: 'Feedback belongs on the work',
    text: 'A comment means most when it sits on the exact spot it is about, with the page, the device size and a screenshot attached. No more "the button near the top, on mobile, I think".',
  },
  {
    icon: 'zap',
    title: 'Nothing to install',
    text: 'Paste a link and start. No script on your site and no browser extension. The faster a review starts, the faster it ends.',
  },
  {
    icon: 'eye',
    title: 'Clients always know where things stand',
    text: 'Share a view-only review link, with an optional password and end date, so clients see every pin and its status without an account. Or invite them with the access level they need.',
  },
  {
    icon: 'shield',
    title: 'Your work stays yours',
    text: 'Access is explicit: workspaces, levels and password-protected links. You can export everything or delete your organization from settings at any time.',
  },
];

const PROMISES = [
  { icon: 'check', title: 'Free to start', text: 'A free plan and a 30-day Pro trial, no credit card.' },
  { icon: 'card', title: 'Clear prices', text: 'Prices on the website, monthly, cancel any time.' },
  { icon: 'lock', title: 'No tracking by default', text: 'No tracking cookies unless you allow them.' },
  { icon: 'mail', title: 'Real people', text: 'A person answers support, usually within one business day.' },
];

// Hero visual: the old way (a vague email) next to the Kommently way (a pin
// on the exact element, with its context)
function BeforeAfter() {
  return (
    <div className="km-co-ba" aria-hidden="true">
      <div className="km-co-mail">
        <div className="km-co-mail-head">
          <Icon name="mail" size={15} />
          <span>Re: Fwd: website changes (v3 final)</span>
        </div>
        <p>&ldquo;The button near the top looks off on mobile, I think? Also the photo on the other page.&rdquo;</p>
        <div className="km-co-mail-foot">
          <span>Which button?</span><span>Which page?</span>
        </div>
      </div>

      <div className="km-co-arrow"><Icon name="arrow" size={18} stroke={2} /></div>

      <div className="km-co-page">
        <div className="km-co-page-bar"><i /><i /><i /><span>example.com/pricing</span></div>
        <div className="km-co-page-body">
          <span className="km-co-line w60" />
          <span className="km-co-line w40" />
          <span className="km-co-btn">Start now<PinNumber n={1} size={24} /></span>
          <div className="km-co-cols"><span /><span /><span /></div>
        </div>
        <div className="km-co-note">
          <div className="km-co-note-top"><PinNumber n={1} size={20} /><b>Make the button say what happens next</b></div>
          <div className="km-co-tags">
            <span><Icon name="phone" size={13} />Mobile 375</span>
            <span><Icon name="image" size={13} />Screenshot</span>
            <span><Icon name="user" size={13} />Assigned</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AboutPage() {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <SiteLayout>
      <section className="km-co-hero">
        <Container className="km-co-hero-in">
          <div className="km-co-hero-copy">
            <div className="km-hx-pill"><span className="km-hx-dot" />About Kommently</div>
            <h1 className="km-co-h1">We make website feedback clear, fast and finished</h1>
            <p className="km-co-lead">
              Kommently is a visual feedback tool for agencies, product teams and everyone who reviews websites,
              PDFs and images with their clients.
            </p>
            <div className="km-co-actions">
              <CTA href={TRIAL.href} icon="arrow">{TRIAL.label}</CTA>
              <SmartLink className="km-hb-link" href="#talk">Talk to us <Icon name="arrow" size={16} stroke={2} /></SmartLink>
            </div>
          </div>
          <BeforeAfter />
        </Container>
      </section>

      <section className="km-sec muted">
        <Container>
          <div className="km-co-story">
            <div>
              <div className="km-eyebrow">Why we built it</div>
              <h2 className="km-h2 sm">Reviews shouldn&rsquo;t live in screenshots and email threads</h2>
              <blockquote className="km-co-quote">
                &ldquo;By the third round nobody is sure which comment is still open, or which page it was about.&rdquo;
              </blockquote>
            </div>
            <div className="km-co-story-text">
              <p>
                Anyone who has shipped a website knows the routine: a client sends a screenshot with a red circle, a
                teammate replies in a chat, someone else forwards an email with &ldquo;a few small changes&rdquo;.
                Every message is reasonable on its own. Together they become a pile that someone has to sort.
              </p>
              <p>
                We built Kommently so the feedback stays on the work itself. Open the live site or the PDF, click the
                spot you mean and write your note. Everyone sees the same thread, with the context attached, and the
                comment is resolved when the fix is live.
              </p>
              <p>
                Everything else follows from that: a workspace for every client, clear access for each person,
                view-only review links for clients, and the integrations your team already uses.
              </p>
            </div>
          </div>
        </Container>
      </section>

      <section className="km-sec">
        <Container>
          <div className="km-co-head">
            <div className="km-eyebrow">What we believe</div>
            <h2 className="km-h2">Four ideas behind every feature</h2>
          </div>
          <div className="km-co-principles">
            {PRINCIPLES.map((p, i) => (
              <article key={p.title} className="km-co-principle">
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
      </section>

      <section className="km-sec dark km-co-promises">
        <Container>
          <div className="km-co-head">
            <div className="km-eyebrow">How we work with you</div>
            <h2 className="km-h2">Straightforward, from the first click to the invoice</h2>
            <p className="km-co-sub">No sales call to get started and no surprises later.</p>
          </div>
          <div className="km-co-promise-grid">
            {PROMISES.map((p) => (
              <div key={p.title} className="km-co-promise">
                <span className="km-co-promise-ico"><Icon name={p.icon} size={18} stroke={2} /></span>
                <h3>{p.title}</h3>
                <p><TrialText text={p.text} /></p>
              </div>
            ))}
          </div>
        </Container>
      </section>

      <section id="talk" className="km-sec">
        <Container>
          <div className="km-co-talk">
            <div>
              <div className="km-eyebrow">Talk to us</div>
              <h2 className="km-h2 sm">Questions, product feedback or a partnership idea?</h2>
              <p className="km-co-sub">We read every message and reply by email.</p>
            </div>
            <div className="km-co-talk-cards">
              <a className="km-co-talk-card" href={`mailto:${SUPPORT_EMAIL}`}>
                <span className="km-ico"><Icon name="mail" size={20} /></span>
                <span><b>Email us</b><small>{SUPPORT_EMAIL}</small></span>
                <Icon name="arrow" size={16} stroke={2} />
              </a>
              <Link className="km-co-talk-card" to="/support#contact">
                <span className="km-ico"><Icon name="edit" size={20} /></span>
                <span><b>Contact form</b><small>On the support page</small></span>
                <Icon name="arrow" size={16} stroke={2} />
              </Link>
            </div>
          </div>
        </Container>
      </section>

      <CtaSection />
    </SiteLayout>
  );
}
