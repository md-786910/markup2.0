// Kommently design system for the marketing site, ported from
// kommently-design-system/source/components/bundle.js (marketing section) to
// React with react-router links. Styles: src/styles/kommently-site.css.
// Rules (source/marketing.md): one h1 per page, one primary button per
// section ("Start free trial"), alternate light / muted sections, a dark
// CTABand just above the footer, real facts only.
import React, { useEffect, useId, useRef, useState } from 'react';
import { TrialText } from '../../utils/livePlans';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { openCookieSettings } from '../CookieConsentManager';
import { ICON_PATHS } from './iconPaths';
import { PROVIDER_LOGOS, ProviderLogo } from './providerLogos';
import { BrandIcon } from './brandIcons';
import { usePageContent } from '../../content/siteContent';
import siteDefaults from '../../content/pages/site.json';

export const APP_URL = process.env.REACT_APP_APP_URL || 'http://localhost:3000';
export const TRIAL = { label: 'Start free trial', href: `${APP_URL}/onboarding` };

const cx = (...a) => a.filter(Boolean).join(' ');
const isInternal = (href) => typeof href === 'string' && href.startsWith('/') && !href.startsWith('//');

// "{app}" at the start of a link in the page content is the app's address
const resolveHref = (href) => (typeof href === 'string' ? href.replace(/^\{app\}/, APP_URL) : href);

// A link that uses the router for site pages and a plain <a> otherwise
export function SmartLink({ href: to, children, ...rest }) {
  const href = resolveHref(to);
  if (isInternal(href) && !href.includes('#')) return <Link to={href} {...rest}>{children}</Link>;
  return <a href={href} {...rest}>{children}</a>;
}

// ── Base components ─────────────────────────────────────────────────────────
export function Icon({ name, size = 18, stroke, className, style }) {
  const d = [].concat(ICON_PATHS[name] || []);
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke || (name === 'dots' ? 3 : 1.6)} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className} style={style}>
      {d.map((x, i) => <path key={i} d={x} />)}
    </svg>
  );
}

export function Logo({ size = 28, wordmark = false, onDark = false }) {
  const mark = (
    <svg width={size} height={size} viewBox="0 0 64 64" role={wordmark ? undefined : 'img'} aria-label={wordmark ? undefined : 'Kommently'} aria-hidden={wordmark ? 'true' : undefined}>
      <rect width="64" height="64" rx="15" fill="var(--brand-600)" />
      <path d="M18.5 16v33M18.5 36.5L39 19M25.1 31L39 49" stroke="var(--white)" strokeWidth="6.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <circle cx="40.5" cy="17.5" r="7.6" fill="var(--white)" />
      <circle cx="40.5" cy="17.5" r="3" fill="var(--brand-600)" />
    </svg>
  );
  if (!wordmark) return mark;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9, font: '700 15.5px/20px var(--font-display)', letterSpacing: '-.03em', color: onDark ? 'var(--on-brand)' : 'var(--text)' }}>
      {mark}Kommently
    </span>
  );
}

const STATUS = { review: 'In review', approved: 'Approved', changes: 'Changes requested' };
export function Badge({ status, tone, children }) {
  return <span className={cx('kc-st', tone || status || 'neutral')}><i />{children || STATUS[status]}</span>;
}

export function Tile({ name, tone = 'blue', size = 28 }) {
  return (
    <span className={cx('kc-tile', tone)} style={{ width: size, height: size, fontSize: Math.round(size * 0.45) }} aria-hidden="true">
      {String(name || '?')[0]}
    </span>
  );
}

// ── Primitives ──────────────────────────────────────────────────────────────
export function Container({ children, className = '', narrow }) {
  return <div className={cx('km-wrap', narrow && 'narrow', className)}>{children}</div>;
}

export function Section({ id, tone = 'light', children, className = '' }) {
  return (
    <section id={id} className={cx('km-sec', tone, className)}>
      <Container>{children}</Container>
    </section>
  );
}

export function SectionHeader({ eyebrow, title, lead, align = 'center', as: H = 'h2' }) {
  return (
    <div className={cx('km-sh', align)}>
      {eyebrow ? <div className="km-eyebrow">{eyebrow}</div> : null}
      <H className="km-h2">{title}</H>
      {lead ? <p className="km-lead">{lead}</p> : null}
    </div>
  );
}

export function CTA({ href = '#', variant = 'primary', size = 'lg', icon, children, className }) {
  const cls = { primary: 'pri', secondary: 'sec', ghost: 'ghost' }[variant];
  return (
    <SmartLink href={href} className={cx('kc-btn', cls, size, className)}>
      {children}
      {icon ? <Icon name={icon} size={16} stroke={2} /> : null}
    </SmartLink>
  );
}

// Buttons from the page content, { label, href }: an empty label hides the button
export function CtaLink({ link, ...rest }) {
  return link?.label ? <CTA href={link.href} {...rest}>{link.label}</CTA> : null;
}
export function ArrowLink({ link }) {
  return link?.label ? (
    <SmartLink className="km-hb-link" href={link.href}>{link.label} <Icon name="arrow" size={16} stroke={2} /></SmartLink>
  ) : null;
}

export function PinNumber({ n, resolved, size = 28 }) {
  return (
    <span className={cx('km-pinnum', resolved && 'ok')} style={{ width: size, height: size }}>
      {resolved ? <Icon name="check" size={Math.round(size * 0.55)} stroke={3} /> : n}
    </span>
  );
}

// A real screenshot of the app in the design system's product frame
export function Shot({ src, alt, url, eager = false }) {
  return (
    <figure className="km-mock" style={{ margin: 0 }}>
      <div className="km-bar-top">
        <span className="km-dots" aria-hidden="true"><i /><i /><i /></span>
        {url ? <span className="km-url">{url}</span> : null}
      </div>
      <img src={src} alt={alt} width="1440" height="900" loading={eager ? 'eager' : 'lazy'} decoding="async" style={{ display: 'block', width: '100%', height: 'auto' }} />
    </figure>
  );
}

// ── Sections ────────────────────────────────────────────────────────────────
export function Hero({ eyebrow, title, lead, primary, secondary, note, visual }) {
  return (
    <section className="km-hero">
      <Container className="km-hero-in">
        <div className="km-hero-t">
          {eyebrow ? <div className="km-eyebrow">{eyebrow}</div> : null}
          <h1 className="km-h1">{title}</h1>
          <p className="km-lead">{lead}</p>
          <div className="km-actions">
            <CtaLink link={primary} icon={primary?.icon} />
            <CtaLink link={secondary} variant="secondary" />
          </div>
          {note ? <p className="km-note"><TrialText text={note} /></p> : null}
        </div>
        <div className="km-hero-v">{visual}</div>
      </Container>
    </section>
  );
}

export function CTABand({ visible = true, title, text, primary = TRIAL, secondary }) {
  if (!visible) return null;
  return (
    <section className="km-sec dark km-cta">
      <Container narrow>
        <h2 className="km-h2">{title}</h2>
        {text ? <p className="km-lead"><TrialText text={text} /></p> : null}
        <div className="km-actions center">
          <CtaLink link={primary} />
          {secondary?.label ? <SmartLink className="kc-btn lg km-on-dark" href={secondary.href}>{secondary.label}</SmartLink> : null}
        </div>
      </Container>
    </section>
  );
}

// items: { icon, title, text }
export function FeatureGrid({ id, visible = true, eyebrow, title, lead, items, cols = 3, tone = 'light', children }) {
  if (!visible) return null;
  return (
    <Section id={id} tone={tone}>
      {title ? <SectionHeader eyebrow={eyebrow} title={title} lead={lead} /> : null}
      <div className={`km-grid c${cols}`}>
        {items.map((f, i) => (
          <article key={i} className="km-feat">
            <span className="km-ico"><Icon name={f.icon} size={20} /></span>
            <h3 className="km-h3">{f.title}</h3>
            <p>{f.text}</p>
          </article>
        ))}
      </div>
      {children}
    </Section>
  );
}

export function FeatureSplit({
  id,
  eyebrow,
  pill,
  title,
  text,
  points = [],
  visual,
  actions,
  float,
  glow = false,
  reverse,
  tone = 'light',
}) {
  const pillText = typeof pill === 'string' ? pill : (pill ? eyebrow : null);
  return (
    <Section id={id} tone={tone}>
      <div className={cx('km-split', reverse && 'rev')}>
        <div className="km-split-t">
          {pillText ? (
            <div className="km-hx-pill"><span className="km-hx-dot" />{pillText}</div>
          ) : eyebrow ? (
            <div className="km-eyebrow">{eyebrow}</div>
          ) : null}
          <h2 className="km-h2 sm">{title}</h2>
          <p className="km-lead">{text}</p>
          {points.length ? (
            <ul className="km-points modern">
              {points.map((p, i) => (
                <li key={i}>
                  <span className="km-pt-box">
                    <Icon name="check" size={14} stroke={2.8} />
                  </span>
                  <span>{p}</span>
                </li>
              ))}
            </ul>
          ) : null}
          {actions ? <div className="km-hb-actions" style={{ marginTop: 24 }}>{actions}</div> : null}
        </div>
        <div className="km-split-v">
          {glow ? <div className="km-split-glow" aria-hidden="true" /> : null}
          <div className={glow ? 'km-split-stage' : undefined}>
            {visual}
            {float ? <div className="km-split-float">{float}</div> : null}
          </div>
        </div>
      </div>
    </Section>
  );
}

// A FeatureSplit from the page content: text, buttons, screenshot and the small
// card on it (green for a check mark, brand blue for any other icon)
export function ContentSplit({ c, ...rest }) {
  if (!c.visible) return null;
  const done = c.card.icon === 'check';
  return (
    <FeatureSplit
      {...rest}
      pill={c.pill}
      glow
      title={c.title}
      text={c.text}
      points={c.points}
      actions={
        <>
          <CtaLink link={c.primary} icon="arrow" />
          <ArrowLink link={c.secondary} />
        </>
      }
      float={c.card.title ? (
        <>
          <span className="km-split-widget-badge" style={done ? undefined : { background: 'var(--brand-600)', boxShadow: '0 2px 8px rgba(0,61,255,0.3)' }}>
            <Icon name={c.card.icon} size={16} stroke={done ? 3 : 2.4} />
          </span>
          <div className="km-split-widget-text">
            <b>{c.card.title}</b>
            <small>{c.card.text}</small>
          </div>
        </>
      ) : null}
      visual={<Shot {...c.image} />}
    />
  );
}

export function ModernSplitBanner(props) {
  return <FeatureSplit pill glow {...props} />;
}

// Numbers are comment pins, the product's own motif
export function StepList({ id, visible = true, eyebrow, title, lead, items: steps, tone = 'muted', center = true }) {
  if (!visible) return null;
  return (
    <Section id={id} tone={tone}>
      <SectionHeader eyebrow={eyebrow} title={title} lead={lead} />
      <ol className={`km-steps c${steps.length}${center ? ' center' : ''}`}>
        {steps.map((s, i) => (
          <li key={i}>
            <PinNumber n={i + 1} size={36} />
            <h3 className="km-h3">{s.title}</h3>
            <p>{s.text}</p>
          </li>
        ))}
      </ol>
    </Section>
  );
}

// The three review states, joined by arrows
export function StatusFlow({ eyebrow, title, lead, states, tone = 'light' }) {
  return (
    <Section tone={tone}>
      <SectionHeader eyebrow={eyebrow} title={title} lead={lead} />
      <div className="km-grid c3">
        {states.map((s, i) => (
          <article key={s.status} className="km-feat km-state">
            <Badge status={s.status} />
            <h3 className="km-h3">{s.title}</h3>
            <p>{s.text}</p>
            {i < states.length - 1 ? <span className="km-arrow" aria-hidden="true"><Icon name="arrow" size={18} /></span> : null}
          </article>
        ))}
      </div>
    </Section>
  );
}

// Providers with their real marks (providerLogos.js); a Tile initial for any other name
export function IntegrationGrid({ id, visible = true, eyebrow, title, lead, items, tone = 'muted' }) {
  if (!visible) return null;
  return (
    <Section id={id} tone={tone}>
      <SectionHeader eyebrow={eyebrow} title={title} lead={lead} />
      <div className="km-grid c4">
        {items.map((p, i) => (
          <article key={i} className="km-feat km-prov">
            {PROVIDER_LOGOS[p.name] ? <ProviderLogo name={p.name} size={40} /> : <Tile name={p.name} tone={p.tone} size={40} />}
            <h3 className="km-h3">{p.name}</h3>
            <p>{p.text}</p>
          </article>
        ))}
      </div>
    </Section>
  );
}

// Logos of the brands we work with. items: { name, image: {src}, href }; without a
// logo the name is shown, without an address the logo is no link.
export function BrandWall({ id, visible = true, eyebrow, title, lead, items, tone = 'light' }) {
  if (!visible) return null;
  return (
    <Section id={id} tone={tone} className="km-brands">
      <SectionHeader eyebrow={eyebrow} title={title} lead={lead} />
      <ul className="km-brands-list">
        {items.map((b, i) => {
          const logo = b.image.src ? <img src={b.image.src} alt={b.name} loading="lazy" decoding="async" /> : <span>{b.name}</span>;
          return (
            <li key={i}>
              {b.href ? <a href={b.href} target="_blank" rel="noopener noreferrer">{logo}</a> : <div>{logo}</div>}
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

// plans: { name, tagline, features, cta: {label, href}, price?, period?, badge?, featured? }
export function PricingCards({ plans }) {
  return (
    <div className={`km-plans c${Math.min(plans.length, 3)}${plans.length >= 4 ? ' c4' : ''}`}>
      {plans.map((p) => (
        <article key={p.name} className={cx('km-plan', p.featured && 'featured')}>
          {p.badge ? <span className="km-plan-badge">{p.badge}</span> : null}
          <h3 className="km-h3">{p.name}</h3>
          {p.price ? (
            <div className="km-price">
              {p.price}
              {p.period ? <span className="km-price-period">{p.period}</span> : null}
            </div>
          ) : null}
          <p className="km-plan-tag">{p.tagline}</p>
          <ul className="km-points">
            {p.features.map((f, i) => <li key={i}><Icon name="check" size={16} stroke={2.4} />{f}</li>)}
          </ul>
          <CtaLink link={p.cta} variant={p.featured ? 'primary' : 'secondary'} />
        </article>
      ))}
    </div>
  );
}

// items: { q, a }. One answer open at a time.
export function FAQ({ id, title = 'Questions', lead, items, tone = 'muted', children }) {
  const [open, setOpen] = useState(0);
  const base = useId();
  return (
    <Section id={id} tone={tone}>
      <SectionHeader title={title} lead={lead} />
      <div className="km-faq">
        {items.map((q, i) => (
          <div key={i} className={cx('km-q', open === i && 'on')}>
            <h3>
              <button type="button" aria-expanded={open === i} aria-controls={`${base}-${i}`} onClick={() => setOpen(open === i ? -1 : i)}>
                {q.q}
                <Icon name={open === i ? 'x' : 'plus'} size={18} />
              </button>
            </h3>
            {open === i ? <p id={`${base}-${i}`}>{q.a}</p> : null}
          </div>
        ))}
      </div>
      {children}
    </Section>
  );
}

// ── Nav and footer ──────────────────────────────────────────────────────────
function useCloseOn(ref, open, close) {
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!ref.current?.contains(e.target)) close(); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [ref, open, close]);
}

// Sticky 64px header: logo, Product menu, the site's pages, Log in, Start free trial
export function SiteNav() {
  const { nav } = usePageContent('site', siteDefaults);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [menu, setMenu] = useState(false);
  const [mobile, setMobile] = useState(false);
  const menuRef = useRef(null);
  const timeoutRef = useRef(null);

  const handleMouseEnter = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setMenu(true);
  };
  const handleMouseLeave = () => {
    timeoutRef.current = setTimeout(() => {
      setMenu(false);
    }, 180);
  };
  useEffect(() => () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
  }, []);

  const close = React.useCallback(() => setMenu(false), []);
  useCloseOn(menuRef, menu, close);
  useEffect(() => { setMenu(false); setMobile(false); }, [pathname]);
  useEffect(() => {
    if (!mobile) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setMobile(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [mobile]);

  const productCurrent = nav.products.find((l) => pathname === l.href);
  const isOn = (href) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <>
      <a href="#main-content" className="skip-link">Skip to content</a>
      <header className="km-nav">
        <Container className="km-nav-in">
          <Link to="/" className="km-brand" aria-label="Kommently home"><Logo size={28} wordmark /></Link>
          <nav className="km-links" aria-label="Main">
            <span
              className="km-pop-anchor"
              ref={menuRef}
              onMouseEnter={handleMouseEnter}
              onMouseLeave={handleMouseLeave}
            >
              <button
                type="button"
                className={cx('km-link', (productCurrent || menu) && 'on')}
                aria-haspopup="menu"
                aria-expanded={menu}
                onClick={() => setMenu(!menu)}
              >
                {nav.productLabel} <Icon name="down" size={14} />
              </button>
              {menu ? (
                <div className="km-dd">
                  <div className="km-mega-menu" role="menu" aria-label={nav.productLabel}>
                    {nav.products.map((l, i) => (
                      <button
                        key={i}
                        type="button"
                        role="menuitem"
                        className={cx('km-mega-item', productCurrent?.href === l.href && 'on')}
                        onClick={() => {
                          setMenu(false);
                          if (isInternal(l.href)) navigate(l.href);
                          else window.location.assign(resolveHref(l.href));
                        }}
                      >
                        <span className={`km-mega-ico ${l.menuTone || 'blue'}`}>
                          <Icon name={l.icon} size={20} stroke={2} />
                        </span>
                        <div className="km-mega-content">
                          <span className="km-mega-title">{l.label}</span>
                          <span className="km-mega-desc">{l.text}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </span>
            {nav.links.map((l, i) => (
              <SmartLink key={i} href={l.href} className={cx('km-link', isOn(l.href) && 'on')} aria-current={isOn(l.href) ? 'page' : undefined}>{l.label}</SmartLink>
            ))}
          </nav>
          <span className="sp" />
          {nav.login.label ? <SmartLink className="km-link km-hide-sm" href={nav.login.href}>{nav.login.label}</SmartLink> : null}
          <span className="km-hide-sm"><CtaLink link={nav.primary} size="" /></span>
          <button type="button" className="kc-icb km-show-sm" aria-label={mobile ? 'Close menu' : 'Open menu'} aria-expanded={mobile} onClick={() => setMobile(!mobile)}>
            <Icon name={mobile ? 'x' : 'menu'} />
          </button>
        </Container>
        {mobile ? (
          <div className="km-mobile">
            {[...nav.products, ...nav.links].map((l, i) => <SmartLink key={i} href={l.href} className={cx('km-link', isOn(l.href) && 'on')}>{l.label}</SmartLink>)}
            {nav.login.label ? <SmartLink href={nav.login.href} className="km-link">{nav.login.label}</SmartLink> : null}
            <CtaLink link={nav.primary} />
          </div>
        ) : null}
      </header>
    </>
  );
}

// Social profiles as icons (an empty link hides its icon) and the contact email.
// The defaults in content/pages/site.json are placeholders: set the real
// profile links in the admin panel (Landing pages → Header and footer).
const SOCIAL = [['linkedin', 'LinkedIn'], ['x', 'X'], ['facebook', 'Facebook']];

function SocialLinks({ social, email }) {
  return (
    <div className="km-foot-social" aria-label="Kommently elsewhere">
      {SOCIAL.filter(([key]) => social[key]).map(([key, label]) => (
        <a key={key} href={social[key]} className={`km-social-${key}`} target="_blank" rel="noopener noreferrer" aria-label={`Kommently on ${label}`} title={label}>
          <BrandIcon name={key} />
        </a>
      ))}
      {email ? (
        <a href={`mailto:${email}`} className="km-social-email" aria-label={`Email ${email}`} title="Email">
          <Icon name="mail" size={16} stroke={1.8} />
        </a>
      ) : null}
    </div>
  );
}

// Logo, promise and social links, three link columns; legal links in the bottom row
export function SiteFooter() {
  const { footer } = usePageContent('site', siteDefaults);
  const year = new Date().getFullYear();
  return (
    <footer className="km-foot">
      <Container>
        <div className="km-foot-g c4">
          <div>
            <Logo size={28} wordmark />
            <p>{footer.tagline}</p>
            <SocialLinks social={footer.social} email={footer.email} />
          </div>
          {footer.columns.map((column, i) => (
            <nav key={i} aria-label={column.title}>
              <h4>{column.title}</h4>
              {column.links.map((l, j) => <SmartLink key={j} href={l.href}>{l.label}</SmartLink>)}
            </nav>
          ))}
        </div>
        <div className="km-foot-b">
          <span>&copy; {year} {footer.copyright}</span>
          <nav className="km-foot-legal" aria-label="Legal">
            {footer.legal.map((l, i) => <SmartLink key={i} href={l.href}>{l.label}</SmartLink>)}
            <button type="button" onClick={openCookieSettings}>{footer.cookieSettings}</button>
          </nav>
        </div>
      </Container>
    </footer>
  );
}

// Every marketing page: SiteNav, the page in <main>, SiteFooter
export function SiteLayout({ children }) {
  return (
    <div className="kc km">
      <SiteNav />
      <main id="main-content">{children}</main>
      <SiteFooter />
    </div>
  );
}

// ── Product illustration (design system ProductMock) ────────────────────────
// Redraws the app's own UI: `web` (browser frame, pins, an open comment),
// `doc` (a document page with pins and a comment list), `status` (three
// projects with their review badges). Sample content only, never customer data.
function Bars({ w = [100], h = 8, gap = 8, tone = 'var(--slate-200)' }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap }}>
      {w.map((x, i) => <i key={i} className="km-bar" style={{ width: `${x}%`, height: h, background: tone }} />)}
    </div>
  );
}

function MockAvatar({ name, tone }) {
  const initials = String(name).trim().split(/\s+/).slice(0, 2).map((x) => x[0]).join('').toUpperCase();
  return <span className={cx('kc-av', tone)} title={name}>{initials}</span>;
}

function Pop({ style, name = 'Dana Lee', tone = 'green', when = '12 min ago', text, pin = 4 }) {
  return (
    <div className="km-pop" style={style}>
      <div className="km-pop-h">
        <PinNumber n={pin} size={22} />
        <MockAvatar name={name} tone={tone} />
        <div><b>{name}</b><small>{when}</small></div>
      </div>
      <p>{text}</p>
      <div className="km-pop-f">
        <span className="kc-link">Reply</span>
        <span className="kc-btn sec sm"><Icon name="check" size={14} stroke={2} />Resolve</span>
      </div>
    </div>
  );
}

export function ProductMock({ kind = 'web', url = 'example.com/pricing', comment }) {
  if (kind === 'status') {
    const rows = [
      ['review', 'example.com redesign', '12 open · 18 resolved'],
      ['changes', 'Pricing page v3', '5 open · 9 resolved'],
      ['approved', 'Brand guidelines.pdf', '0 open · 14 resolved'],
    ];
    return (
      <div className="km-mock status" role="img" aria-label="Three projects with their review status">
        {rows.map(([s, n, c], i) => (
          <div key={n} className="km-statrow" style={{ marginLeft: i * 18 }}>
            <Icon name={n.endsWith('.pdf') ? 'doc' : 'globe'} size={18} />
            <div><b>{n}</b><small>{c}</small></div>
            <Badge status={s} />
          </div>
        ))}
      </div>
    );
  }
  if (kind === 'doc') {
    return (
      <div className="km-mock" role="img" aria-label="A document with comment pins and a list of comments">
        <div className="km-bar-top">
          <Icon name="doc" size={14} /><span>Brand guidelines.pdf</span><span className="sp" /><Badge status="review" />
        </div>
        <div className="km-doc">
          <div className="km-page">
            <Bars w={[46]} h={12} tone="var(--slate-400)" />
            <div style={{ height: 14 }} />
            <Bars w={[100, 94, 98, 62]} />
            <div className="km-hl">
              <Bars w={[100, 88]} tone="var(--brand-100)" />
              <span className="km-pin-abs" style={{ right: -13, top: -6 }}><PinNumber n={2} /></span>
            </div>
            <Bars w={[96, 100, 70]} />
            <div className="km-fig" />
            <div className="km-hl2">
              <Bars w={[84]} tone="var(--brand-100)" />
              <span className="km-pin-abs" style={{ right: -13, top: -8 }}><PinNumber n={1} /></span>
            </div>
          </div>
          <div className="km-side">
            <div className="km-side-i"><PinNumber n={1} size={20} /><div><b>Marco</b><small>Use the primary blue here.</small></div></div>
            <div className="km-side-i"><PinNumber n={2} size={20} /><div><b>Dana Lee</b><small>Add the logo clear space.</small></div></div>
            <div className="km-side-i"><PinNumber resolved size={20} /><div><b>Priya</b><small>Resolved</small></div></div>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="km-mock" role="img" aria-label="A website with numbered comment pins and an open comment">
      <div className="km-bar-top">
        <span className="km-dots"><i /><i /><i /></span>
        <span className="km-url">{url}</span>
      </div>
      <div className="km-web">
        <div className="km-wnav"><Bars w={[100]} h={8} /><span style={{ width: 120 }}><Bars w={[100]} h={8} /></span></div>
        <div className="km-whero">
          <Bars w={[62, 48]} h={16} tone="var(--slate-300)" />
          <div style={{ height: 10 }} />
          <Bars w={[70]} h={8} />
          <span className="km-wbtn" />
        </div>
        <div className="km-wcards"><i /><i /><i /></div>
        <span className="km-pin-abs" style={{ left: '8%', top: '30%' }}><PinNumber n={4} /></span>
        <span className="km-pin-abs" style={{ left: '52%', top: '58%' }}><PinNumber n={7} /></span>
        <span className="km-pin-abs" style={{ left: '24%', top: '74%' }}><PinNumber resolved /></span>
        <Pop style={{ left: '58%', top: '12%' }} text={comment || 'Can the button say what happens next?'} pin={7} />
      </div>
    </div>
  );
}
