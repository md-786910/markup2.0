export function stripHtmlForEdit(html) {
  if (!html) return '';
  if (!/<[a-z][\s\S]*>/i.test(html)) return html;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('span.mention').forEach((span) => {
    const id = span.dataset.id;
    const value = span.dataset.value;
    if (id && value) span.replaceWith(`@[${value}](${id})`);
  });
  return (doc.body.innerText || doc.body.textContent || '').trim();
}

// A comment body as one line of plain text, for search and previews
export function commentPlainText(body) {
  if (!body) return '';
  return body
    .replace(/@\[([^\]]+)\]\([a-fA-F\d]+\)/g, '@$1')
    .replace(/<br\s*\/?>|<\/(p|div|li|blockquote|pre)>/gi, ' ')
    .replace(/<[a-z/][^>]*>/gi, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}
