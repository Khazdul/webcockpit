// The drop zones of a dock (ADR 0179 "Dropping a pane", stage 83 part I2).
import { describe, expect, it } from 'vitest';
import { EDGE_BAND, GAME_BAND, SIDE_BIAS, edgeBandCells, gameSide, gameStripReach, paneZone } from '../../src/layout/drop-zones';

describe('paneZone', () => {
  // A pane of the right dock: 330 × 200 px at (870, 200). The game is to its left.
  const box = { x: 870, y: 200, w: 330, h: 200 };
  const plain = { game: true, edge: false };
  const both = { game: true, edge: true };

  it('names the side of each dock that faces the game', () => {
    expect([gameSide('right'), gameSide('left'), gameSide('top'), gameSide('bottom')]).toEqual(['left', 'right', 'bottom', 'top']);
  });

  it('cuts a pane into its halves along the dock and its side toward the game', () => {
    expect(paneZone(1100, 210, box, 'right', plain)).toBe('before');
    expect(paneZone(1100, 299, box, 'right', plain)).toBe('before');
    expect(paneZone(1100, 300, box, 'right', plain)).toBe('after');
    expect(paneZone(1100, 399, box, 'right', plain)).toBe('after');
    // At mid height the game side reaches a third of the pane in.
    expect(GAME_BAND).toBeCloseTo(1 / 3);
    expect(paneZone(871, 300, box, 'right', plain)).toBe('game');
    const tall = { x: 870, y: 0, w: 330, h: 600 };
    expect(paneZone(979, 300, tall, 'right', plain)).toBe('game');
    expect(paneZone(981, 300, tall, 'right', plain)).toBe('after');
  });

  it('gives the corners to the nearer edge: the side wins while it is nearer than both ends', () => {
    expect(SIDE_BIAS).toBe(1);
    // 20 px under the top edge: the side reaches 20 px in.
    expect(paneZone(885, 220, box, 'right', plain)).toBe('game');
    expect(paneZone(895, 220, box, 'right', plain)).toBe('before');
    // 20 px over the bottom edge: the same, and the rest is the second half.
    expect(paneZone(885, 380, box, 'right', plain)).toBe('game');
    expect(paneZone(895, 380, box, 'right', plain)).toBe('after');
    // At mid height (100 px from both ends) the side ends where the ends are as near.
    expect(paneZone(969, 300, box, 'right', plain)).toBe('game');
    // On the very first px row there is no side region.
    expect(paneZone(871, 200, box, 'right', plain)).toBe('before');
  });

  it('offers the side toward the screen edge only when asked (a pane inside a split), a quarter of the pane', () => {
    expect(EDGE_BAND).toBe(0.25);
    expect(paneZone(1190, 300, box, 'right', plain)).toBe('after');
    expect(paneZone(1190, 300, box, 'right', both)).toBe('edge');
    expect(paneZone(1120, 300, box, 'right', both)).toBe('edge');
    expect(paneZone(1115, 300, box, 'right', both)).toBe('after');
    expect(paneZone(871, 300, box, 'right', both)).toBe('game');
    // Neither side offered: only the halves.
    expect(paneZone(871, 300, box, 'right', { game: false, edge: false })).toBe('after');
  });

  it('is mirrored in the left dock', () => {
    const left = { x: 0, y: 200, w: 330, h: 200 };
    expect(paneZone(329, 300, left, 'left', plain)).toBe('game');
    expect(paneZone(5, 300, left, 'left', plain)).toBe('after');
    expect(paneZone(5, 300, left, 'left', both)).toBe('edge');
  });

  it('is turned in the top and bottom docks: the halves run left to right, the game is above or below', () => {
    // A pane of the bottom dock: 600 × 200 px at (0, 800). The game is above it.
    const b = { x: 0, y: 800, w: 600, h: 200 };
    expect(paneZone(100, 900, b, 'bottom', plain)).toBe('before');
    expect(paneZone(500, 900, b, 'bottom', plain)).toBe('after');
    expect(paneZone(300, 810, b, 'bottom', plain)).toBe('game');
    expect(paneZone(300, 866, b, 'bottom', plain)).toBe('game');
    expect(paneZone(300, 868, b, 'bottom', plain)).toBe('after');
    expect(paneZone(300, 990, b, 'bottom', both)).toBe('edge');
    expect(paneZone(300, 990, b, 'bottom', plain)).toBe('after');
    // The top dock: the game is below.
    const t = { x: 0, y: 0, w: 600, h: 200 };
    expect(paneZone(300, 190, t, 'top', plain)).toBe('game');
    expect(paneZone(300, 10, t, 'top', plain)).toBe('after');
    expect(paneZone(300, 10, t, 'top', both)).toBe('edge');
  });
});

describe("the dock's own bands", () => {
  it('the band at the screen edge is two columns of a side dock, one of a narrow one', () => {
    expect(edgeBandCells('right', 33)).toBe(2);
    expect(edgeBandCells('left', 20)).toBe(2);
    expect(edgeBandCells('right', 19)).toBe(1);
    expect(edgeBandCells('left', 10)).toBe(1);
  });

  it('is a row of the bottom dock, half a row of a low one and of the top dock', () => {
    expect(edgeBandCells('bottom', 10)).toBe(1);
    expect(edgeBandCells('bottom', 5)).toBe(0.5);
    expect(edgeBandCells('top', 10)).toBe(0.5);
  });

  it('the strip toward the game reaches a column beyond a side dock\'s gap, half a row in the top and bottom docks', () => {
    expect([gameStripReach('left'), gameStripReach('right'), gameStripReach('top'), gameStripReach('bottom')]).toEqual([1, 1, 0.5, 0.5]);
  });
});
