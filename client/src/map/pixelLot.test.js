import { describe, it, expect } from 'vitest';
import { buildPixelLot, gableRoof, gableDoor, GABLE } from './pixelLot.js';

// Every building size the lot layout can actually produce (widths 9 / 12 / 15),
// plus a couple of taller ones.
const SHAPES = [...new Set(
  Array.from({ length: 20 }, (_, n) => {
    const b = buildPixelLot(n).building;
    return `${b.tw}x${b.th}`;
  }).concat(['9x7', '12x7', '15x10', '15x13']),
)].map((s) => s.split('x').map(Number));

describe('gableRoof', () => {
  it('covers widths 9, 12 and 15 from the real layout', () => {
    expect(new Set(SHAPES.map(([w]) => w))).toEqual(new Set([9, 12, 15]));
  });

  it.each(SHAPES)('%i x %i: odd width that overhangs the walls on both sides', (bw, bh) => {
    const r = gableRoof(bw, bh);
    expect(r.w % 2).toBe(1);
    expect(r.w).toBeGreaterThan(bw);
    expect(r.dx).toBe(-(r.w - bw) / 2);
    expect(r.dy).toBe(-r.rise);
    expect(r.h).toBe(bh + r.rise);
    expect(r.rise).toBeGreaterThan(0);
  });

  it.each(SHAPES)('%i x %i: every cell is in bounds', (bw, bh) => {
    const r = gableRoof(bw, bh);
    for (const c of r.cells) {
      expect(c.tx).toBeGreaterThanOrEqual(0); expect(c.tx).toBeLessThan(r.w);
      expect(c.ty).toBeGreaterThanOrEqual(0); expect(c.ty).toBeLessThan(r.h);
      expect(Number.isInteger(c.id) && c.id > 0).toBe(true);
    }
  });

  it.each(SHAPES)('%i x %i: no empty tile anywhere over the building footprint', (bw, bh) => {
    const r = gableRoof(bw, bh);
    const filled = new Set(r.cells.map((c) => `${c.tx},${c.ty}`));
    const x0 = Math.ceil(-r.dx), x1 = Math.floor(-r.dx + bw);   // whole tiles under the walls
    for (let ty = r.rise; ty < r.h; ty += 1) {
      for (let tx = x0; tx < x1; tx += 1) expect(filled.has(`${tx},${ty}`), `${tx},${ty}`).toBe(true);
    }
  });

  it.each(SHAPES)('%i x %i: mirror-symmetric about the ridge', (bw, bh) => {
    const r = gableRoof(bw, bh);
    const half = (r.w - 1) / 2;
    const key = (c) => `${c.tx},${c.ty},${c.id},${c.mir}`;
    const all = new Set(r.cells.map(key));
    for (const c of r.cells) {
      if (c.tx === half) continue;
      expect(all.has(key({ tx: r.w - 1 - c.tx, ty: c.ty, id: c.id, mir: !c.mir })), key(c)).toBe(true);
    }
  });

  // The eave must be built from WHOLE two-column steps, each one row lower than
  // the last, with the flank capped on the row of the last step's lower course —
  // the arrangement room1's hall uses. An even half-width breaks this (a lone
  // half-step beside the flank), which presence/symmetry checks cannot see.
  it.each(SHAPES)('%i x %i: back eave is whole steps ending in the flank cap', (bw, bh) => {
    const r = gableRoof(bw, bh);
    const half = (r.w - 1) / 2;
    expect(half % 2).toBe(1);
    const at = (tx, ty) => r.cells.filter((c) => c.tx === tx && c.ty === ty).map((c) => c.id);
    const steps = (half - 1) / 2;
    for (let k = 0; k < steps; k += 1) {
      const inner = half - 1 - 2 * k, outer = inner - 1;     // left half
      expect(at(outer, k), `step ${k} upper`).toEqual([GABLE.topOut[0]]);
      expect(at(inner, k)).toEqual([GABLE.topIn[0]]);
      expect(at(outer, k + 1), `step ${k} lower`).toEqual([GABLE.topOut[1]]);
      expect(at(inner, k + 1)).toEqual([GABLE.topIn[1]]);
    }
    expect(at(0, steps), 'flank cap on the last step\'s lower row').toEqual([GABLE.edgeCap]);
    expect(r.rise, 'one clear row above the wall line').toBe(steps + 1);
  });

  it.each(SHAPES)('%i x %i: apex on the top row, and every column reaches the bottom row', (bw, bh) => {
    const r = gableRoof(bw, bh);
    const half = (r.w - 1) / 2;
    // the top row is the apex cap plus the first eave step either side of it
    const top = r.cells.filter((c) => c.ty === 0);
    expect(top.find((c) => c.tx === half)?.id).toBe(GABLE.peak);
    for (const c of top) expect(Math.abs(c.tx - half)).toBeLessThanOrEqual(2);
    // put() drops out-of-range rows silently, so check the bottom row is intact
    for (let tx = 0; tx < r.w; tx += 1) {
      expect(r.cells.some((c) => c.tx === tx && c.ty === r.h - 1), `column ${tx}`).toBe(true);
    }
  });

  it('puts the door on the bottom row, within half a tile of the ridge', () => {
    for (const n of [0, 1, 2, 5, 9]) {
      const lot = buildPixelLot(n);
      const r = gableRoof(lot.building.tw, lot.building.th);
      const half = (r.w - 1) / 2;
      for (const c of gableDoor(r, lot.building, lot.door)) expect(c.ty).toBe(r.h - 1);
      const [frame] = gableDoor(r, lot.building, lot.door);
      expect(Math.abs(frame.tx - half)).toBeLessThanOrEqual(0.5);
    }
  });
});
