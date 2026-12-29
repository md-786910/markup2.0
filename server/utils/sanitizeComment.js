const sanitizeHtml = require('sanitize-html');

// Same test the client uses to decide whether a body is rich text (rendered as HTML)
// or plain text (rendered as React text, so it needs no escaping).
const HAS_HTML_TAG = /<[a-z][\s\S]*>/i;

// Allowlist matching what the Quill comment editor produces
// (bold, italic, underline, code, blockquote, list, link, mention).
const OPTIONS = {
  allowedTags: ['p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'code', 'pre', 'blockquote', 'ol', 'ul', 'li', 'a', 'span'],
  allowedAttributes: {
    a: ['href', 'target', 'rel'],
    li: ['data-list'],
    span: ['class', 'contenteditable', 'data-id', 'data-value', 'data-index', 'data-denotation-char', 'data-mention-id', 'data-user-id'],
  },
  allowedClasses: { span: ['mention', 'ql-ui'] },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowProtocolRelative: false,
  transformTags: {
    a: sanitizeHtml.simpleTransform('a', { target: '_blank', rel: 'noopener noreferrer nofollow' }),
  },
};

// Returns a safe comment body. The Quill editor writes every space as a
// non-breaking one, which breaks search and line wrapping: store normal spaces.
function sanitizeCommentBody(rawBody) {
  if (typeof rawBody !== 'string') return '';
  const body = rawBody.replace(/&nbsp;|\u00a0/g, ' ');
  if (!HAS_HTML_TAG.test(body)) return body;
  return sanitizeHtml(body, OPTIONS);
}

module.exports = { sanitizeCommentBody };
