import React, { useEffect, useState } from 'react';
import Accordion from '../components/Accordion';
import Select from '../components/Select';
import { chatAvailable, openChat } from '../utils/supportChat';
import { SiteLayout, Container, Icon } from '../components/site';
import { usePageContent } from '../content/siteContent';
import defaults from '../content/pages/support.json';

// Text: content/pages/support.json, editable in the admin panel. Its questions are
// the ones support gets most; the app's Help & support panel has its own copy
// (client/src/components/support/supportFaq.js). The form's topics are fixed: the
// API knows only these (server/routes/support.routes.js).
const TOPICS = ['Product support', 'Billing', 'Integrations', 'Security', 'Sales', 'Other'];
const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000';
const EMPTY_FORM = { name: '', email: '', topic: TOPICS[0], message: '', website: '', consent: false };

// The consent text, with {privacy} as a link to the privacy policy
function ConsentText({ text }) {
  const [before, ...after] = text.split('{privacy}');
  if (!after.length) return text;
  return <>{before}<a href="/privacy" target="_blank" rel="noopener">Privacy policy</a>{after.join('')}</>;
}

export default function SupportPage() {
  const c = usePageContent('support', defaults);
  const { chat, email, form: formOption } = c.options;
  const labels = c.contact.form;
  const [form, setForm] = useState(EMPTY_FORM);
  const [status, setStatus] = useState({ state: 'idle', message: '' }); // idle | sending | sent | error

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const handleChat = async () => {
    try {
      if (await openChat()) return;
    } catch {
      // fall through to the form
    }
    document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setStatus({ state: 'sending', message: '' });
    try {
      const response = await fetch(`${API_URL}/api/support/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || 'We could not send your message.');
      setStatus({ state: 'sent', message: '' });
      setForm(EMPTY_FORM);
    } catch (err) {
      setStatus({ state: 'error', message: err.message || 'We could not send your message.' });
    }
  };

  // Styles: styles/company.css (km-co-*)
  const contactOptions = [
    chatAvailable && {
      icon: 'chat',
      title: chat.title,
      meta: chat.meta,
      copy: chat.text,
      label: chat.button,
      onClick: handleChat,
    },
    {
      icon: 'mail',
      title: email.title,
      meta: email.email,
      copy: email.text,
      label: email.button,
      href: `mailto:${email.email}`,
    },
    {
      icon: 'edit',
      title: formOption.title,
      meta: formOption.meta,
      copy: formOption.text,
      label: formOption.button,
      href: '#contact',
    },
  ].filter(Boolean);

  return (
    <SiteLayout>
      <section className="km-co-hero center">
        <Container>
          <div className="km-co-hero-copy center">
            {c.hero.eyebrow ? <div className="km-hx-pill"><span className="km-hx-dot" />{c.hero.eyebrow}</div> : null}
            <h1 className="km-co-h1">{c.hero.title}</h1>
            <p className="km-co-lead">{c.hero.lead}</p>
          </div>
          <div className={`km-co-options c${contactOptions.length}`}>
            {contactOptions.map(({ icon, title, meta, copy, label, href, onClick }) => {
              const inner = (
                <>
                  <span className="km-ico"><Icon name={icon} size={20} /></span>
                  <h2>{title}</h2>
                  <p className="km-co-meta">{meta}</p>
                  <p>{copy}</p>
                  <span className="km-co-go">{label}<Icon name="arrow" size={16} stroke={2} /></span>
                </>
              );
              return onClick
                ? <button key={icon} type="button" className="km-co-option" onClick={onClick}>{inner}</button>
                : <a key={icon} className="km-co-option" href={href}>{inner}</a>;
            })}
          </div>
        </Container>
      </section>

      {c.faq.visible ? <section className="km-sec muted">
        <Container>
          <div className="km-co-faq">
            <div className="km-co-faq-side">
              {c.faq.eyebrow ? <div className="km-eyebrow">{c.faq.eyebrow}</div> : null}
              <h2 className="km-h2 sm">{c.faq.title}</h2>
              {c.faq.text ? <p className="km-co-sub">{c.faq.text}</p> : null}
              <a className="km-co-still" href="#contact">
                <span className="km-ico"><Icon name="help" size={18} /></span>
                <span><b>{c.faq.stillStuck.title}</b><small>{c.faq.stillStuck.text}</small></span>
                <Icon name="arrow" size={16} stroke={2} />
              </a>
            </div>
            <Accordion items={c.faq.items} idPrefix="help" className="km-co-acc" />
          </div>
        </Container>
      </section> : null}

      <section id="contact" className="km-sec">
        <Container>
          <div className="km-co-contact">
            <div className="km-co-contact-side">
              {c.contact.eyebrow ? <div className="km-eyebrow">{c.contact.eyebrow}</div> : null}
              <h2 className="km-h2 sm">{c.contact.title}</h2>
              <p>{c.contact.text}</p>
              <ul>
                {c.contact.points.map(({ icon, text }, i) => (
                  <li key={i}><span><Icon name={icon} size={16} stroke={2} /></span>{text}</li>
                ))}
              </ul>
              <a className="km-co-contact-mail" href={`mailto:${c.contact.email}`}><Icon name="mail" size={16} />{c.contact.email}</a>
            </div>

          <form onSubmit={handleSubmit} className="km-co-form">
            <div className="km-grid c2" style={{ gap: 16 }}>
              <div className="kc-field">
                <label htmlFor="support-name">{labels.name}</label>
                <input
                  id="support-name"
                  required
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  className="kc-input"
                />
              </div>
              <div className="kc-field">
                <label htmlFor="support-email">{labels.email}</label>
                <input
                  id="support-email"
                  type="email"
                  required
                  value={form.email}
                  onChange={(event) => setForm({ ...form, email: event.target.value })}
                  className="kc-input"
                />
              </div>
            </div>
            <div className="kc-field">
              <label htmlFor="support-topic">{labels.topic}</label>
              <Select
                id="support-topic"
                value={form.topic}
                onChange={(event) => setForm({ ...form, topic: event.target.value })}
              >
                {TOPICS.map((topic) => <option key={topic}>{topic}</option>)}
              </Select>
            </div>
            <div className="kc-field">
              <label htmlFor="support-message">{labels.message}</label>
              <textarea
                id="support-message"
                required
                rows="5"
                value={form.message}
                onChange={(event) => setForm({ ...form, message: event.target.value })}
                className="kc-textarea"
                placeholder={labels.placeholder}
              />
            </div>
            <label className="km-co-consent">
              <input
                type="checkbox"
                name="consent"
                required
                checked={form.consent}
                onChange={(event) => setForm({ ...form, consent: event.target.checked })}
              />
              <span><ConsentText text={labels.consent} /></span>
            </label>
            {/* Honeypot: hidden from people, filled by bots */}
            <input
              type="text"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              value={form.website}
              onChange={(event) => setForm({ ...form, website: event.target.value })}
              style={{ position: 'absolute', left: -9999, width: 0, height: 0, opacity: 0 }}
            />
            <button type="submit" disabled={status.state === 'sending'} className="kc-btn pri lg block">
              {status.state === 'sending' ? labels.sending : labels.button}
              <Icon name="arrow" size={16} stroke={2} />
            </button>
            {status.state === 'sent' ? (
              <p role="status" style={{ margin: 0, padding: '12px 16px', borderRadius: 'var(--radius-lg)', background: 'var(--success-50)', color: 'var(--success-700)', fontWeight: 500 }}>
                {labels.success}
              </p>
            ) : null}
            {status.state === 'error' ? (
              <p role="alert" style={{ margin: 0, padding: '12px 16px', borderRadius: 'var(--radius-lg)', background: 'var(--danger-50)', color: 'var(--danger-600)', fontWeight: 500 }}>
                {status.message} You can also email <a style={{ textDecoration: 'underline' }} href={`mailto:${c.contact.email}`}>{c.contact.email}</a>.
              </p>
            ) : null}
          </form>
          </div>
        </Container>
      </section>
    </SiteLayout>
  );
}
