import { describe, expect, it, vi } from 'vitest';
import type { GroupRows, IconView, MemberView } from '../../src/panes/group-model';
import { type GroupInk, plan } from '../core/ui/group';

// Letters 0.6 em wide, as Hack's.
vi.stubGlobal('host', { measure: (_f: string, _b: boolean, _i: boolean, size: number, track: number, text: string) => text.length * (size * 0.60205 + track) });

const icon = (name: string, more: Partial<IconView> = {}): IconView => ({ icon: name as IconView['icon'], color: '#fff', title: name, tip: name, ...more });
const bar = (kind: string, num: string) => ({ kind, pct: 50, color: '#fff', est: false, title: '', tip: '', num }) as MemberView['bars'][number];
const member = (more: Partial<MemberView> = {}): MemberView => ({ key: 'm2', id: 2, title: 'Borin', name: 'Borin', player: true, marker: icon('player'), tag: null, nameTip: '', away: false, room: null, dim: false, tank: false, statuses: [], position: null, bars: [bar('hp', '1/2'), bar('mana', '1/2'), bar('mp', '1/2')], hp: 0.5, arc: '#fff', ...more });
const ink = (w: number): GroupInk => ({ w, cw: 10, ch: 18, px: 10 / 0.60205, dpr: 2, gold: '#fc0' }) as GroupInk;
const rows = (lines: 1 | 2 | 3, h: number, token: number, b: number): GroupRows => ({ step: 'two', lines, h, fight: null, shown: 1, more: 0, token, bar: b });

// The numbers are the web's own, read from its page.
describe('a Group row stands where the web has it', () => {
  it('two lines', () => {
    const p = plan(ink(540), member({ room: 'Here', tank: true, statuses: [icon('sanct', { ring: { frac: 0.5 }, time: '~4m' }), icon('poison')], position: icon('fighting') }), rows(2, 42, 34, 6), true);
    expect(p.name.x).toBeCloseTo(48);
    expect(p.name.w).toBeCloseTo(308.08, 1);
    expect(p.where!.x).toBeCloseTo(363.08, 1);
    expect(p.icons.map((q) => Math.round(q.b.x))).toEqual([420, 440, 489, 518]);
    expect(p.sep!.x).toBeCloseTo(512);
    expect(p.bars.map((q) => [q.b.x, q.b.y, q.b.w])).toEqual([[48, 27, 158], [213, 27, 158], [378, 27, 158]]);
  });
  it('three lines, a bar without a number only as high as itself', () => {
    const p = plan(ink(480), member(), rows(3, 81, 68, 9.5), true);
    expect(p.bars[0]!.b.y).toBeCloseTo(25.34, 1);
    expect(p.bars[0]!.b.w).toBeCloseTo(316);
    expect(p.bars[0]!.num!.x).toBeCloseTo(404);
    const q = plan(ink(480), member({ bars: [bar('hp', '1/2'), bar('mana', ''), bar('mp', '1/2')] }), rows(3, 81, 68, 9.5), true);
    expect(q.bars[0]!.b.y).toBeGreaterThan(p.bars[0]!.b.y);
  });
  it('one line, three icons and the rest as a number', () => {
    const p = plan(ink(240), member({ name: 'Grishnakh', statuses: ['sanct', 'blind', 'bashed', 'wound', 'hungry', 'thirsty'].map((q) => icon(q)) }), rows(1, 18, 14, 0), true);
    expect(p.nameText).toBe('Gris…');
    expect(p.more!.text).toBe('+3');
    expect(p.icons.map((q) => q.b.x.toFixed(0))).toEqual(['92', '109', '126']);
    expect(p.bars[0]!.b.w).toBeCloseTo(21.2, 1);
  });
  it('squeezed: the name and the room share the loss, and the first letter stays', () => {
    const p = plan(ink(130), member({ room: 'At the Gates', position: icon('standing') }), rows(3, 81, 68, 9.5), true);
    expect(p.nameText.length).toBeGreaterThan(0);
    expect(p.name.w + p.where!.w).toBeLessThan(40);
  });
});
