import React, { useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import SEO from '../components/SEO';
import { CTABand, Icon, SiteLayout } from '../components/site';
import {
  blogFetch, blogRobots, breadcrumbSchema, formatDate, publisherSchema, takeEmbedded, useBlogData,
} from '../utils/blogApi';
import { absoluteUrl, site } from '../seo/seoUtils';
import { BRAND_PATHS } from '../components/site/brandIcons';

// The blog: listing (/blog), category and tag pages, and posts. Content comes
// from the API (published posts only). The API also renders these pages for
// the first load (server/utils/blog/renderPage.js) with the same markup.

const INTRO = 'Guides and notes on website feedback and design review from the Kommently team.';

function Breadcrumbs({ items }) {
  return (
    <nav className="kb-crumbs" aria-label="Breadcrumb">
      <ol>
        {items.map((item, i) => (i === items.length - 1
          ? <li key={item.path} aria-current="page">{item.name}</li>
          : <li key={item.path}><Link to={item.path}>{item.name}</Link></li>))}
      </ol>
    </nav>
  );
}

function PostCard({ post, featured = false }) {
  return (
    <article className={featured ? 'kb-featured' : 'kb-card'}>
      {post.featuredImage ? (
        <Link className="kb-card-media" to={post.url} tabIndex={-1} aria-hidden="true">
          <img src={featured ? post.featuredImage.url : post.featuredImage.card} alt={post.featuredImage.alt} loading={featured ? 'eager' : 'lazy'} />
        </Link>
      ) : (
        <Link className="kb-card-media blank" to={post.url} tabIndex={-1} aria-hidden="true"><Icon name="chat" size={28} /></Link>
      )}
      <div className="kb-card-body">
        {featured && <div className="kb-label">Featured</div>}
        {post.category && <Link className="kb-chip" to={post.category.url}>{post.category.name}</Link>}
        {featured
          ? <h2 className="kb-card-title"><Link to={post.url}>{post.title}</Link></h2>
          : <h3 className="kb-card-title"><Link to={post.url}>{post.title}</Link></h3>}
        <p className="kb-card-text">{post.excerpt}</p>
        <p className="kb-meta">
          {post.author ? `${post.author.name} · ` : ''}
          <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time>
          {` · ${post.readingMinutes} min read`}
        </p>
        <Link className="kb-more" to={post.url}>Read more<span className="kb-sr"> about {post.title}</span></Link>
      </div>
    </article>
  );
}

function pageHref(basePath, page, q) {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (page > 1) params.set('page', String(page));
  const s = params.toString();
  return s ? `${basePath}?${s}` : basePath;
}

function NotFound({ what = 'post' }) {
  return (
    <SiteLayout>
      <SEO route={{ path: '/blog', title: `Page Not Found | ${site.name}`, description: `This blog ${what} does not exist.`, robots: 'noindex, nofollow', canonical: null }} />
      <div className="kb">
        <header className="kb-head">
          <h1>{what === 'post' ? 'Post not found' : 'Nothing here'}</h1>
          <p className="kb-intro">This {what} may have moved or is no longer published.</p>
          <p className="kb-back" style={{ textAlign: 'left' }}><Link to="/blog">Go to the blog</Link></p>
        </header>
      </div>
    </SiteLayout>
  );
}

function LoadError() {
  return (
    <SiteLayout>
      <div className="kb">
        <header className="kb-head">
          <h1>The blog didn&rsquo;t load</h1>
          <p className="kb-intro">Check your connection and reload the page.</p>
        </header>
      </div>
    </SiteLayout>
  );
}

// /blog, /blog/category/:slug, /blog/tag/:slug
export function BlogListPage({ kind = 'blog' }) {
  const { slug } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const page = Math.max(1, parseInt(params.get('page'), 10) || 1);
  const q = (params.get('q') || '').trim().slice(0, 100);
  const basePath = kind === 'blog' ? '/blog' : `/blog/${kind}/${slug}`;
  const [search, setSearch] = useState(q);

  const initial = takeEmbedded(basePath, { page, q });
  const { status, data } = useBlogData(`${basePath}|${page}|${q}`, async () => {
    const query = new URLSearchParams({ page: String(page), limit: '9' });
    if (q) query.set('q', q);
    if (kind === 'category') query.set('category', slug);
    if (kind === 'tag') query.set('tag', slug);
    const [list, cats] = await Promise.all([blogFetch(`/posts?${query}`), blogFetch('/categories')]);
    if (!list) return null;
    const term = kind === 'category' ? list.category : kind === 'tag' ? list.tag : null;
    if (term && list.total === 0 && !q) return null;
    return { list, categories: cats?.categories || [], term };
  }, initial);

  if (status === 'notFound') return <NotFound what="page" />;
  if (status === 'error') return <LoadError />;

  const list = data?.list;
  const term = data?.term;
  const categories = data?.categories || [];
  const heading = kind === 'category' ? term?.name : kind === 'tag' ? (term ? `Posts tagged “${term.name}”` : '') : 'Blog';
  const intro = kind === 'blog' ? INTRO : term?.description || '';
  const crumbs = [{ name: 'Home', path: '/' }, { name: 'Blog', path: '/blog' }];
  if (term) crumbs.push({ name: term.name, path: basePath });

  const titleBase = kind === 'category' ? (term?.seoTitle || `${term?.name} | ${site.name} Blog`)
    : kind === 'tag' ? `${term?.name} | ${site.name} Blog` : `Blog | ${site.name}`;
  const seo = list && {
    path: basePath,
    title: page > 1 ? `${titleBase} (page ${page})` : titleBase,
    description: (kind === 'category' && term?.seoDescription) || intro || `Posts about ${term?.name} on the ${site.name} blog.`,
    canonical: q ? null : absoluteUrl(pageHref(basePath, page)),
    robots: q || list.total === 0 ? 'noindex, follow' : blogRobots(),
    jsonLd: [
      { '@context': 'https://schema.org', '@type': 'CollectionPage', name: heading, url: absoluteUrl(basePath), isPartOf: { '@type': 'WebSite', name: site.name, url: absoluteUrl('/') } },
      breadcrumbSchema(crumbs),
    ],
  };

  // The featured post leads the first page of the blog index
  const showFeatured = kind === 'blog' && page === 1 && !q && list?.posts?.length;
  const featured = showFeatured ? (list.posts.find((p) => p.featured) || null) : null;
  const rest = featured ? list.posts.filter((p) => p.id !== featured.id) : list?.posts || [];

  const submit = (e) => {
    e.preventDefault();
    navigate(pageHref(basePath, 1, search.trim()));
  };

  return (
    <SiteLayout>
      {seo && <SEO route={seo} />}
      <div className="kb" aria-busy={status === 'loading'}>
        <header className="kb-head">
          <Breadcrumbs items={crumbs} />
          <h1>{heading || ' '}</h1>
          {intro && <p className="kb-intro">{intro}</p>}
          <div className="kb-tools">
            {categories.length > 0 && (
              <nav className="kb-filters" aria-label="Categories">
                <Link to="/blog" aria-current={kind === 'blog' ? 'page' : undefined}>All</Link>
                {categories.map((c) => (
                  <Link key={c.slug} to={c.url} aria-current={kind === 'category' && c.slug === slug ? 'page' : undefined}>{c.name}</Link>
                ))}
              </nav>
            )}
            <form className="kb-search" role="search" onSubmit={submit}>
              <label className="kb-sr" htmlFor="kb-q">Search posts</label>
              <input id="kb-q" type="search" value={search} maxLength={100} placeholder="Search posts" onChange={(e) => setSearch(e.target.value)} />
              <button type="submit">Search</button>
            </form>
          </div>
        </header>

        {!list ? (
          <div className="kb-loading" />
        ) : (
          <>
            {q && (
              <p className="kb-result-note">
                {list.total} {list.total === 1 ? 'post matches' : 'posts match'} &ldquo;{q}&rdquo;. <Link to={basePath} onClick={() => setSearch('')}>Clear search</Link>
              </p>
            )}
            {featured && <PostCard post={featured} featured />}
            {rest.length > 0 ? (
              <>
                {featured && <h2 className="kb-section-title">Latest posts</h2>}
                <div className="kb-grid">{rest.map((p) => <PostCard key={p.id} post={p} />)}</div>
              </>
            ) : !featured && (
              <p className="kb-empty">{q ? 'No posts match your search. Try other words.' : 'No posts here yet. Check back soon.'}</p>
            )}
            {list.totalPages > 1 && (
              <nav className="kb-pages" aria-label="Pagination">
                {page > 1 && <Link rel="prev" to={pageHref(basePath, page - 1, q)}>Newer posts</Link>}
                <span>Page {page} of {list.totalPages}</span>
                {page < list.totalPages && <Link rel="next" to={pageHref(basePath, page + 1, q)}>Older posts</Link>}
              </nav>
            )}
          </>
        )}
      </div>
    </SiteLayout>
  );
}

// Same icons as the server-rendered page (server/utils/blog/renderPage.js)
const BrandIcon = ({ d }) => <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d={d} /></svg>;
const LineIcon = ({ children }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{children}</svg>
);

function ShareLinks({ post, url }) {
  const [copied, setCopied] = useState(false);
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(post.title);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* clipboard blocked: the other links still work */ }
  };
  return (
    <div className="kb-share">
      <span>Share</span>
      <a href={`https://www.linkedin.com/sharing/share-offsite/?url=${u}`} target="_blank" rel="noopener noreferrer" className="kb-share-linkedin" aria-label="Share on LinkedIn" title="LinkedIn"><BrandIcon d={BRAND_PATHS.linkedin} /></a>
      <a href={`https://twitter.com/intent/tweet?url=${u}&text=${t}`} target="_blank" rel="noopener noreferrer" className="kb-share-x" aria-label="Share on X" title="X"><BrandIcon d={BRAND_PATHS.x} /></a>
      <a href={`https://www.facebook.com/sharer/sharer.php?u=${u}`} target="_blank" rel="noopener noreferrer" className="kb-share-facebook" aria-label="Share on Facebook" title="Facebook"><BrandIcon d={BRAND_PATHS.facebook} /></a>
      <a href={`mailto:?subject=${t}&body=${u}`} className="kb-share-email" aria-label="Share by email" title="Email"><LineIcon><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3.5 7 8.5 6 8.5-6" /></LineIcon></a>
      <button type="button" onClick={copy} aria-label={copied ? 'Link copied' : 'Copy link'} title={copied ? 'Link copied' : 'Copy link'} className={copied ? 'kb-share-copy is-copied' : 'kb-share-copy'}>
        {copied
          ? <LineIcon><path d="M20 6 9 17l-5-5" /></LineIcon>
          : <LineIcon><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></LineIcon>}
      </button>
      <span className="kb-sr" aria-live="polite">{copied ? 'Link copied' : ''}</span>
    </div>
  );
}

// /blog/:slug
export function BlogPostPage() {
  const { slug } = useParams();
  const { pathname } = useLocation();
  const initial = takeEmbedded(pathname);
  const { status, data } = useBlogData(slug, () => blogFetch(`/posts/${encodeURIComponent(slug)}`), initial);

  if (status === 'notFound') return <NotFound />;
  if (status === 'error') return <LoadError />;
  if (!data?.post) {
    return <SiteLayout><div className="kb kb-post"><div className="kb-loading" aria-busy="true" /></div></SiteLayout>;
  }

  const { post, related = [] } = data;
  const url = absoluteUrl(post.url);
  const crumbs = [{ name: 'Home', path: '/' }, { name: 'Blog', path: '/blog' }];
  if (post.category) crumbs.push({ name: post.category.name, path: post.category.url });
  crumbs.push({ name: post.title, path: post.url });

  const seo = {
    path: post.url,
    title: post.seo.title,
    description: post.seo.description,
    canonical: post.seo.canonical,
    robots: blogRobots({ index: post.seo.index, follow: post.seo.follow }),
    ogTitle: post.seo.ogTitle,
    ogDescription: post.seo.ogDescription,
    ogType: 'article',
    ogImage: post.seo.ogImage || undefined,
    ogImageAlt: post.featuredImage?.alt || post.title,
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'BlogPosting',
        headline: post.title,
        description: post.seo.description,
        url,
        mainEntityOfPage: { '@type': 'WebPage', '@id': post.seo.canonical },
        datePublished: post.publishedAt,
        dateModified: post.updatedAt || post.publishedAt,
        author: post.author ? { '@type': 'Person', name: post.author.name, ...(post.author.role ? { jobTitle: post.author.role } : {}) } : publisherSchema(),
        publisher: publisherSchema(),
        ...(post.seo.ogImage ? { image: [post.seo.ogImage] } : {}),
        ...(post.category ? { articleSection: post.category.name } : {}),
        ...(post.seo.keywords?.length ? { keywords: post.seo.keywords.join(', ') } : {}),
      },
      breadcrumbSchema(crumbs),
    ],
  };

  return (
    <SiteLayout>
      <SEO route={seo} />
      <div className="kb kb-post">
        <article>
          <header className="kb-head">
            <Breadcrumbs items={crumbs} />
            {post.category && <Link className="kb-chip" to={post.category.url}>{post.category.name}</Link>}
            <h1>{post.title}</h1>
            <p className="kb-meta">
              {post.author ? `By ${post.author.name} · ` : ''}
              <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time>
              {` · ${post.readingMinutes} min read`}
            </p>
          </header>
          {post.featuredImage && (
            <figure className="kb-hero"><img src={post.featuredImage.url} alt={post.featuredImage.alt} /></figure>
          )}
          {/* Sanitized on the server when saved (server/utils/blog/sanitizeBlogHtml.js) */}
          <div className="kb-content" dangerouslySetInnerHTML={{ __html: post.content }} />
          <footer className="kb-post-foot">
            {post.tags.length > 0 && (
              <ul className="kb-tags" aria-label="Tags">
                {post.tags.map((t) => <li key={t.slug}><Link to={t.url}>#{t.name}</Link></li>)}
              </ul>
            )}
            {post.showShare !== false && <ShareLinks post={post} url={url} />}
            {post.author && (
              <div className="kb-author">
                {post.author.photo
                  ? <img src={post.author.photo} alt="" width="48" height="48" />
                  : <span className="kb-avatar" aria-hidden="true">{post.author.name.trim()[0]?.toUpperCase()}</span>}
                <div>
                  <p className="kb-author-name">{post.author.name}</p>
                  {post.author.role && <p className="kb-author-role">{post.author.role}</p>}
                  {post.author.bio && <p className="kb-author-bio">{post.author.bio}</p>}
                </div>
              </div>
            )}
          </footer>
        </article>
        {related.length > 0 && (
          <section className="kb-related" aria-labelledby="kb-related-h">
            <h2 id="kb-related-h">Related posts</h2>
            <div className="kb-grid">{related.map((p) => <PostCard key={p.id} post={p} />)}</div>
          </section>
        )}
        <p className="kb-back"><Link to="/blog">All posts</Link></p>
      </div>
      <CTABand title="Review your next website with Kommently" text="Pin comments on the live page and keep every round of feedback in one place." />
    </SiteLayout>
  );
}
