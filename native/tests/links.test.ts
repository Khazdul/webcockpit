// What the window may give to the browser.

import { expect, it } from 'vitest';
import { linksOf, safeHref } from '../core/links';

it('takes http and https only, and nothing that has to be mended', () => {
  for (const ok of ['https://mume.org/a?b=c&d=%20#e', 'http://mume.org', 'HTTPS://mume.org:8080/~x/(y)']) expect(safeHref(ok)).toBe(ok);
  for (const no of [undefined, '', 'file:///etc/passwd', 'javascript:alert(1)', 'mume.org', ' https://mume.org', 'https://', 'https:///x', 'https://a b', 'https://a\nb', 'https://a/\u202e', 'https://a/"', 'https://a\\b', '--help', 'https:mume.org', `https://a/${'x'.repeat(2000)}`]) expect(safeHref(no), no).toBe(null);
});

it('gives a line its links in order', () => {
  const link = (start: number, end: number, href: string) => ({ tag: 'link', start, end, attrs: { href } });
  expect(linksOf({ text: 'plain', tags: [{ tag: 'room', start: 0, end: 5 }] })).toBe(null);
  expect(linksOf({ text: 'see here and there', tags: [link(13, 99, 'http://b'), link(4, 8, 'http://a'), link(6, 10, 'http://over'), link(0, 3, 'ftp://c'), link(3, 3, 'http://none')] })).toEqual([[4, 8, 'http://a'], [13, 18, 'http://b']]);
});
