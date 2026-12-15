/**
 * Cleans rich-text HTML, such as a model's description, before it goes on the page.
 *
 * Descriptions are written by people in DataSpace, so their HTML is untrusted: a
 * script, an event handler or a `javascript:` link in one would run in the browser
 * of whoever opens it, signed in as them. Only the formatting a text editor makes
 * survives: paragraphs and line breaks, bold, italic, underline, strike-through,
 * sub- and superscript, headings, lists, quotes, code, and links. Any other tag
 * (images, forms, frames, …) is removed and its text kept, except where the
 * contents could run or restyle the page (scripts, styles, frames, SVG): those go
 * entirely.
 *
 * Links keep an address only when it is http(s), mailto or tel. Inline styles are
 * dropped, and of an element's classes only the editor's own (`ql-…`, alignment and
 * indent) are kept, so a description can't restyle or cover the page with the
 * app's layout classes.
 *
 * Browser only: DOMPurify needs a page to parse into. Without one (server
 * rendering) this returns an empty string, never the HTML untouched.
 */
import DOMPurify, { type DOMPurify as Purifier } from 'dompurify';

const ALLOWED_TAGS = [
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'strike',
  'sub',
  'sup',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'ol',
  'ul',
  'li',
  'blockquote',
  'pre',
  'code',
  'a',
  'span',
];
const ALLOWED_ATTR = ['href', 'target', 'rel', 'class'];
// Not addresses: without this DOMPurify would test their values (`_blank`, `noopener`) as links and drop them
const NON_ADDRESS_ATTR = ['target', 'rel'];
const SAFE_LINK = /^(?:https?:|mailto:|tel:)/i;
const EDITOR_CLASS = /^ql-[a-z0-9-]+$/;

let purifier: Purifier | null = null;

// Its own instance, so the class filter never touches any other use of DOMPurify
function getPurifier(): Purifier | null {
  if (typeof window === 'undefined') return null;
  if (!purifier) {
    purifier = DOMPurify(window);
    purifier.addHook('afterSanitizeAttributes', (node) => {
      if (!node.hasAttribute('class')) return;
      const kept = (node.getAttribute('class') ?? '')
        .split(/\s+/)
        .filter((name) => EDITOR_CLASS.test(name));
      if (kept.length) node.setAttribute('class', kept.join(' '));
      else node.removeAttribute('class');
    });
  }
  return purifier.isSupported ? purifier : null;
}

export function sanitizeRichText(html: string): string {
  const cleaner = getPurifier();
  if (!cleaner || !html) return '';
  return cleaner.sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOWED_URI_REGEXP: SAFE_LINK,
    ADD_URI_SAFE_ATTR: NON_ADDRESS_ATTR,
  });
}
