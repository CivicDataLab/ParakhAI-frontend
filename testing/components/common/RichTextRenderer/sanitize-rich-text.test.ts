import { describe, expect, it } from 'vitest';
import { sanitizeRichText } from '@/components/common/RichTextRenderer/sanitize-rich-text';

describe('sanitizeRichText', () => {
  it('keeps the formatting an editor produces', () => {
    const html =
      '<h2>Overview</h2><p><strong>Bold</strong>, <em>italic</em>, <u>under</u>, <s>gone</s>, H<sub>2</sub>O</p>' +
      '<ul><li>one</li></ul><ol><li>two</li></ol><blockquote>quote</blockquote><pre><code>x = 1</code></pre>';
    expect(sanitizeRichText(html)).toBe(html);
  });

  it('keeps plain text as it is', () => {
    expect(sanitizeRichText('No description available.')).toBe('No description available.');
  });

  it('keeps web, email and phone links', () => {
    const html =
      '<p><a href="https://example.org/docs" target="_blank" rel="noopener noreferrer">docs</a> ' +
      '<a href="mailto:team@example.org">mail</a> <a href="tel:+911234567890">call</a></p>';
    expect(sanitizeRichText(html)).toBe(html);
  });

  it('removes scripts with their code', () => {
    expect(sanitizeRichText('<p>hi</p><script>alert(1)</script>')).toBe('<p>hi</p>');
  });

  it('removes event handlers', () => {
    expect(sanitizeRichText('<p onclick="alert(1)" onmouseover="alert(2)">x</p>')).toBe('<p>x</p>');
    expect(sanitizeRichText('<img src="x" onerror="alert(1)">')).toBe('');
  });

  it.each([
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    '/relative',
  ])('drops a link address that is not web, email or phone: %s', (href) => {
    expect(sanitizeRichText(`<a href="${href}">x</a>`)).toBe('<a>x</a>');
  });

  it('removes frames, styles, forms and SVG', () => {
    expect(sanitizeRichText('<iframe src="https://evil.example"></iframe><p>a</p>')).toBe(
      '<p>a</p>'
    );
    expect(sanitizeRichText('<style>body{display:none}</style><p>a</p>')).toBe('<p>a</p>');
    expect(
      sanitizeRichText('<form action="https://evil.example"><input name="password"></form><p>a</p>')
    ).toBe('<p>a</p>');
    expect(sanitizeRichText('<svg><script>alert(1)</script></svg><p>a</p>')).toBe('<p>a</p>');
  });

  it('keeps the text of a tag it removes', () => {
    expect(sanitizeRichText('<div><font color="red">note</font></div>')).toBe('note');
  });

  it('drops inline styles', () => {
    expect(sanitizeRichText('<p style="position:fixed;inset:0">x</p>')).toBe('<p>x</p>');
  });

  it("keeps only the editor's own classes, so the page's layout classes can't be used", () => {
    expect(sanitizeRichText('<p class="ql-align-center fixed inset-0 z-50">x</p>')).toBe(
      '<p class="ql-align-center">x</p>'
    );
    expect(sanitizeRichText('<p class="fixed inset-0">x</p>')).toBe('<p>x</p>');
  });

  it('gives an empty string for empty input', () => {
    expect(sanitizeRichText('')).toBe('');
  });
});
