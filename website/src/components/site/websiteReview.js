import React from 'react';
import { TrialText } from '../../utils/livePlans';
import { ArrowLink, Container, CtaLink, Icon } from './index';

// Website review page sections: the anatomy of a pin (hero), the pages you can
// review, and one page at three screen sizes. Images: public/images/product/
// acme-{desktop,tablet,mobile}.webp (a sample client page, 2x).
// Styles: styles/website-review.css. Content: content/pages/website-review.json.

function Pin({ n, x, y, resolved }) {
  return (
    <span className={`wr-pin${resolved ? ' ok' : ''}`} style={{ left: `${x}%`, top: `${y}%` }} aria-hidden="true">
      {resolved ? <Icon name="check" size={12} stroke={3} /> : n}
    </span>
  );
}

function Browser({ url, children, className = '' }) {
  return (
    <div className={`wr-browser ${className}`}>
      <div className="wr-bar"><span className="km-dots"><i /><i /><i /></span>{url ? <span className="km-url">{url}</span> : null}</div>
      <div className="wr-view">{children}</div>
    </div>
  );
}

// Hero: what one pin captures, called out around a real page
export function HeroAnatomy({ eyebrow, title, lead, primary, secondary, note, image, imageLabel, callouts }) {
  return (
    <section className="wr-hero">
      <Container className="wr-hero-in">
        <div className="wr-hero-copy">
          {eyebrow ? <div className="km-hx-pill"><span className="km-hx-dot" />{eyebrow}</div> : null}
          <h1 className="wr-h1">{title}</h1>
          <p className="km-hb-lead">{lead}</p>
          <div className="km-hb-actions">
            <CtaLink link={primary} icon="arrow" />
            <ArrowLink link={secondary} />
          </div>
          {note ? <p className="km-hb-note"><TrialText text={note} /></p> : null}
        </div>
        <div className="wr-anatomy" role="img" aria-label={imageLabel}>
          <Browser>
            <img src={image.src} alt={image.alt} width="1440" height="900" />
            <Pin n={1} x={40} y={41.5} />
            <span className="wr-ring" style={{ left: '40%', top: '41.5%' }} aria-hidden="true" />
          </Browser>
          <div className="wr-call c1"><span className="k">{callouts.element.label}</span><b>{callouts.element.text}</b></div>
          <div className="wr-call c2"><span className="k">{callouts.device.label}</span><b>{callouts.device.text}</b></div>
          <div className="wr-call c3"><span className="k">{callouts.screenshot.label}</span><b>{callouts.screenshot.text}</b></div>
          <div className="wr-call c4">
            <span className="k">{callouts.thread.label}</span>
            <b>{callouts.thread.text}</b>
            <span className="wr-tags"><span className="kc-st changes"><i />{callouts.thread.status}</span><span className="kc-st danger"><i />{callouts.thread.priority}</span></span>
          </div>
        </div>
      </Container>
    </section>
  );
}

// The pages you can review: production, staging, behind a login
export function Surfaces({ visible, eyebrow, title, lead, items }) {
  if (!visible) return null;
  return (
    <section className="km-sec muted">
      <Container>
        <div className="km-sh center">
          {eyebrow ? <div className="km-eyebrow">{eyebrow}</div> : null}
          <h2 className="km-h2">{title}</h2>
          {lead ? <p className="km-lead">{lead}</p> : null}
        </div>
        <div className="wr-surfaces">
          {items.map((s, i) => (
            <article key={i} className="wr-surface">
              <div className="wr-mini">
                <div className="wr-mini-bar">
                  {s.icon === 'lock' ? <Icon name="lock" size={12} /> : null}
                  <span>{s.url}</span>
                </div>
                <div className="wr-mini-page">
                  <i style={{ width: '45%' }} /><i className="hero" /><i style={{ width: '70%' }} />
                  <span className="wr-pin sm" style={{ left: `${[30, 64, 46][i]}%`, top: `${[46, 38, 58][i]}%` }}>{i + 1}</span>
                </div>
              </div>
              <div className="wr-surface-t">
                <span className="km-ico"><Icon name={s.icon} size={20} /></span>
                <h3 className="km-h3">{s.title}</h3>
                <p>{s.text}</p>
              </div>
            </article>
          ))}
        </div>
      </Container>
    </section>
  );
}

// One page at three screen sizes, each with its own pins
export function Devices({ visible, eyebrow, title, lead, imageLabel, desktop, tablet, mobile }) {
  if (!visible) return null;
  return (
    <section className="km-sec light">
      <Container>
        <div className="km-sh center">
          {eyebrow ? <div className="km-eyebrow">{eyebrow}</div> : null}
          <h2 className="km-h2">{title}</h2>
          {lead ? <p className="km-lead">{lead}</p> : null}
        </div>
        <div className="wr-devices" role="img" aria-label={imageLabel}>
          <figure className="wr-dev desk">
            <Browser><img src={desktop.image.src} alt={desktop.image.alt} width="1440" height="900" /><Pin n={1} x={40} y={41.5} /><Pin n={2} x={24.5} y={65} /></Browser>
            <figcaption><Icon name="monitor" size={16} />{desktop.label}<span>{desktop.pins}</span></figcaption>
          </figure>
          <figure className="wr-dev tab">
            <div className="wr-tablet"><img src={tablet.image.src} alt={tablet.image.alt} width="768" height="1024" /><Pin n={7} x={93} y={3.5} /><Pin n={8} x={56} y={43} /></div>
            <figcaption><Icon name="tablet" size={16} />{tablet.label}<span>{tablet.pins}</span></figcaption>
          </figure>
          <figure className="wr-dev mob">
            <div className="wr-phone"><img src={mobile.image.src} alt={mobile.image.alt} width="390" height="844" /><Pin n={9} x={75} y={25.5} /></div>
            <figcaption><Icon name="phone" size={16} />{mobile.label}<span>{mobile.pins}</span></figcaption>
          </figure>
        </div>
      </Container>
    </section>
  );
}
