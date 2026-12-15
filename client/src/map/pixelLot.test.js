import { describe, it, expect } from 'vitest';
import { buildPixelLot, gableRoof, gableDoor } from './pixelLot.js';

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

  it('puts the door on the bottom row, under the layout\'s door tile', () => {
    for (const n of [0, 1, 2, 5, 9]) {
      const lot = buildPixelLot(n);
      const r = gableRoof(lot.building.tw, lot.building.th);
      const door = gableDoor(r, lot.building, lot.door);
      expect(door[0].ty).toBe(r.h - 1);
      // back in building tiles, the door cell sits exactly on the path's tile
      expect(door[0].tx + r.dx + lot.building.tx).toBe(lot.door.tx);
    }
  });
});
