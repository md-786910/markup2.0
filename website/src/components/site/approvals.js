import React from 'react';
import { TrialText } from '../../utils/livePlans';
import { ArrowLink, Container, CtaLink, Icon } from './index';

// Approvals page sections: a project's status story (hero), projects sorted by
// review status, and feedback deadlines. Everything shown is a real feature:
// the three project statuses, the activity log ("resolved Pin #3", "changed
// status to approved"), and deadlines that close feedback with a 24 h reminder.
// Styles: styles/approvals.css. Content: content/pages/approvals.json.

const AV_TONES = { AD: '', DL: 'green', DR: 'amber', PS: 'rose' };
const Av = ({ i }) => <span className={`kc-av ${AV_TONES[i] || ''}`}>{i}</span>;
const Badge = ({ tone, children }) => <span className={`kc-st ${tone}`}><i />{children}</span>;

export function HeroStory({ eyebrow, title, lead, primary, secondary, note, imageLabel, project, activityTitle, activity }) {
  return (
    <section className="ap-hero">
      <Container className="ap-hero-in">
        <div>
          {eyebrow ? <div className="km-hx-pill"><span className="km-hx-dot" />{eyebrow}</div> : null}
          <h1 className="ap-h1">{title}</h1>
          <p className="km-hb-lead">{lead}</p>
          <div className="km-hb-actions">
            <CtaLink link={primary} icon="arrow" />
            <ArrowLink link={secondary} />
          </div>
          {note ? <p className="km-hb-note"><TrialText text={note} /></p> : null}
        </div>
        <div className="ap-story" role="img" aria-label={imageLabel}>
          <div className="ap-card">
            <div className="ap-card-top">
              <span className="ap-card-ico"><Icon name="globe" size={18} /></span>
              <div><b>{project.name}</b><small>{project.workspace}</small></div>
              <Badge tone="approved">{project.status}</Badge>
            </div>
            <div className="ap-meter"><i style={{ width: '100%' }} /></div>
            <div className="ap-card-foot"><span>{project.counts}</span><span className="kc-avs">{project.people.map((x, i) => <Av key={i} i={x} />)}</span></div>
          </div>
          <div className="ap-log">
            <div className="ap-log-h"><Icon name="activity" size={15} />{activityTitle}</div>
            {activity.map((s, i) => (
              <div key={i} className="ap-log-row">
                <span className="ap-log-dot">{s.status ? null : <Icon name="check" size={12} stroke={3} />}</span>
                <Av i={s.initials} />
                <p><b>{s.name}</b> {s.text} {s.status ? <Badge tone={s.statusTone}>{s.status}</Badge> : null}</p>
                <small>{s.time}</small>
              </div>
            ))}
          </div>
        </div>
      </Container>
    </section>
  );
}

const COLUMN_TONES = ['review', 'changes', 'approved'];

export function StatusColumns({ visible, eyebrow, title, lead, imageLabel, columns }) {
  if (!visible) return null;
  return (
    <section className="km-sec muted">
      <Container>
        <div className="km-sh center">
          {eyebrow ? <div className="km-eyebrow">{eyebrow}</div> : null}
          <h2 className="km-h2">{title}</h2>
          {lead ? <p className="km-lead">{lead}</p> : null}
        </div>
        <div className="ap-cols" role="img" aria-label={imageLabel}>
          {columns.map((c, ci) => (
            <div key={ci} className={`ap-col ${COLUMN_TONES[ci]}`}>
              <div className="ap-col-h"><Badge tone={COLUMN_TONES[ci]}>{c.label}</Badge><span className="ap-n">{c.cards.length}</span></div>
              <p className="ap-col-note">{c.text}</p>
              {c.cards.map(({ name, counts, percent, people }, i) => (
                <div key={i} className="ap-mini">
                  <b><Icon name={name.endsWith('.pdf') ? 'doc' : 'globe'} size={15} />{name}</b>
                  <div className={`ap-meter ${COLUMN_TONES[ci]}`}><i style={{ width: `${percent}%` }} /></div>
                  <div className="ap-card-foot"><span>{counts}</span><span className="kc-avs">{people.map((x, j) => <Av key={j} i={x} />)}</span></div>
                </div>
              ))}
              {ci < columns.length - 1 ? <span className="ap-col-arrow" aria-hidden="true"><Icon name="arrow" size={18} /></span> : null}
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}

export function Deadlines({ tone = 'light', visible, eyebrow, title, text, points, imageLabel, card, reminder }) {
  if (!visible) return null;
  return (
    <section className={`km-sec ${tone}`}>
      <Container className="ap-dl-in">
        <div className="ap-dl-t">
          {eyebrow ? <div className="km-eyebrow">{eyebrow}</div> : null}
          <h2 className="km-h2 sm">{title}</h2>
          <p className="km-lead">{text}</p>
          <ul className="km-points">
            {points.map((p, i) => <li key={i}><Icon name="check" size={16} stroke={2.4} />{p}</li>)}
          </ul>
        </div>
        <div className="ap-dl-v" role="img" aria-label={imageLabel}>
          <div className="ap-dl-card">
            <div className="ap-dl-h"><Icon name="calendar" size={18} /><div><b>{card.title}</b><small>{card.project}</small></div></div>
            <div className="ap-dl-date">{card.date}</div>
            <div className="ap-dl-steps">
              <div className="done"><span><Icon name="check" size={12} stroke={3} /></span><p><b>{card.steps[0].title}</b><small>{card.steps[0].text}</small></p></div>
              <div className="now"><span /><p><b>{card.steps[1].title}</b><small>{card.steps[1].text}</small></p></div>
              <div><span /><p><b>{card.steps[2].title}</b><small>{card.steps[2].text}</small></p></div>
            </div>
          </div>
          <div className="ap-dl-toast"><Icon name="mail" size={16} /><span><b>{reminder.label}</b> {reminder.text}</span></div>
        </div>
      </Container>
    </section>
  );
}
