// Stage 106 (ADR 0214): the desktop app on the start page, and the install pages' links.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { appHref, systemOf } from '../../src/chrome/start-apps';
import { START_LETTERS } from '../../src/chrome/frames/start-menu-model';

const read = (f: string): string => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');

describe('the visitor\'s system', () => {
  it.each([
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0.0.0 Safari/537.36', 'windows'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15', 'mac'],
    ['Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0', 'linux'],
    ['Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 Chrome/140.0.0.0 Safari/537.36', null],
    ['Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/140.0.0.0 Mobile Safari/537.36', null],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15', null],
  ])('%s', (ua, system) => expect(systemOf(ua)).toBe(system));

  it('D is no row\'s letter', () => expect(Object.values(START_LETTERS)).not.toContain('d'));
});

describe('the install pages', () => {
  const release = read('.github/workflows/native-release.yml');
  it.each([
    ['windows', 'MUME-Cockpit-setup.exe'],
    ['mac', 'MUME-Cockpit-macos-arm64.dmg'],
  ] as const)('%s: its file has no version in its name, and the release puts it there', (page, file) => {
    expect(appHref(page)).toBe(`/${page}.html`);
    const html = read(`public/${page}.html`);
    expect(html).toContain(`class="get" href="https://github.com/Khazdul/webcockpit/releases/download/native-latest/${file}"`);
    expect(release).toContain(`:${file}`);
    expect(html).not.toMatch(/\b0\.\d+\.\d+\b/);
    expect(html).not.toContain('<script');
    for (const [, ref] of html.matchAll(/(?:href|src)="([^":]+\.[a-z0-9]+)"/g)) {
      expect(existsSync(new URL(`../../public/${ref}`, import.meta.url)), ref).toBe(true);
    }
  });
});
