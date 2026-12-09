import React, { useMemo } from 'react';
import Modal from '../common/Modal';

// Preview of a post as the website lays it out, before it is saved or
// published. Rendered in a sandboxed frame (no scripts, its own origin), so the
// editor's unsaved HTML can't touch the admin panel.

const esc = (v = '') => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const CSS = `
  *{box-sizing:border-box}
  body{margin:0;font-family:Inter,system-ui,-apple-system,"Segoe UI",sans-serif;color:#0f172a;background:#fff;line-height:1.6}
  main{max-width:760px;margin:0 auto;padding:48px 24px 72px}
  .chip{display:inline-block;font-size:12px;font-weight:600;color:#003dff;background:#eef2ff;border-radius:999px;padding:3px 10px}
  h1.title{font-size:40px;line-height:1.15;letter-spacing:-0.02em;margin:14px 0 12px;font-weight:600}
  .excerpt{font-size:19px;color:#475569;margin:0 0 16px}
  .meta{font-size:14px;color:#64748b;margin:0 0 28px}
  .hero{margin:0 0 32px}
  .hero img{width:100%;border-radius:16px;display:block}
  .content{font-size:17px}
  .content h1,.content h2,.content h3,.content h4{line-height:1.25;font-weight:600;margin:1.8em 0 .6em}
  .content h1{font-size:32px}.content h2{font-size:26px}.content h3{font-size:21px}.content h4{font-size:18px}
  .content p{margin:0 0 1.1em}
  .content a{color:#003dff}
  .content img{max-width:100%;height:auto;border-radius:12px;display:block;margin:1.5em auto .5em}
  .content .blog-caption{font-size:14px;color:#64748b;text-align:center;margin-top:0}
  .content blockquote{margin:1.5em 0;padding:4px 0 4px 20px;border-left:3px solid #003dff;color:#334155}
  .content pre{background:#0f172a;color:#e2e8f0;padding:16px;border-radius:12px;overflow:auto;font-size:14px}
  .content code{font-family:"Geist Mono",ui-monospace,monospace;font-size:.9em}
  .content table{border-collapse:collapse;width:100%;margin:1.5em 0;font-size:15px}
  .content td,.content th{border:1px solid #e2e8f0;padding:8px 12px;text-align:left}
  .content ul,.content ol{padding-left:1.4em;margin:0 0 1.1em}
  .content .ql-align-center{text-align:center}.content .ql-align-right{text-align:right}.content .ql-align-justify{text-align:justify}
  .tags{margin-top:36px;display:flex;gap:8px;flex-wrap:wrap}
  .tags span{font-size:13px;color:#475569;background:#f1f5f9;border-radius:999px;padding:3px 10px}
  .note{background:#fffbeb;color:#92400e;font-size:13px;text-align:center;padding:8px}
`;

export default function BlogPreview({ post, onClose }) {
  const html = useMemo(() => {
    if (!post) return '';
    const date = post.date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><base target="_blank"><style>${CSS}</style></head><body>
      <div class="note">Preview. The website adds its header, footer, share links and related posts.</div>
      <main>
        ${post.category ? `<span class="chip">${esc(post.category)}</span>` : ''}
        <h1 class="title">${esc(post.title)}</h1>
        ${post.excerpt ? `<p class="excerpt">${esc(post.excerpt)}</p>` : ''}
        <p class="meta">${post.author ? `By ${esc(post.author.name)} · ` : ''}${esc(date)}</p>
        ${post.image?.url ? `<figure class="hero"><img src="${esc(post.image.url)}" alt="${esc(post.image.alt || '')}"></figure>` : ''}
        <div class="content">${post.content || '<p><em>No content yet.</em></p>'}</div>
        ${post.tags.length ? `<div class="tags">${post.tags.map((t) => `<span>#${esc(t)}</span>`).join('')}</div>` : ''}
      </main></body></html>`;
  }, [post]);

  return (
    <Modal isOpen={!!post} onClose={onClose} title="Preview" size="2xl" maxWidth="max-w-5xl">
      <iframe title="Post preview" sandbox="" srcDoc={html} className="h-[75vh] w-full rounded-lg border border-gray-200" />
    </Modal>
  );
}
