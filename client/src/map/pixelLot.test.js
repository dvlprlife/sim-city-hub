import { describe, it, expect } from 'vitest';
import { buildPixelLot, gableRoof, gableDoor, GABLE, TS, SOIL_H } from './pixelLot.js';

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

describe('the crop field', () => {
  const COUNTS = Array.from({ length: 20 }, (_, n) => n);
  const overlaps = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
  const cell = (s) => ({ x0: s.x, x1: s.x + TS, y0: s.y, y1: s.y + SOIL_H });

  it.each(COUNTS)('%i citizens: inside the fence, clear of the building, path and trees', (n) => {
    const lot = buildPixelLot(n);
    const fx = lot.fence.map((f) => f.tx), fy = lot.fence.map((f) => f.ty);
    const inside = { x0: (Math.min(...fx) + 1) * TS, x1: Math.max(...fx) * TS, y0: (Math.min(...fy) + 1) * TS, y1: Math.max(...fy) * TS };
    const b = lot.building;
    const building = { x0: b.x, x1: b.x + b.w, y0: b.y, y1: b.y + b.h };
    const path = { x0: lot.path.tx * TS, x1: (lot.path.tx + 1) * TS, y0: lot.path.ty0 * TS, y1: (lot.path.ty1 + 1) * TS };
    // a tree sprite is ~2 tiles wide and ~2 tall, standing on its anchor
    const trees = lot.trees.map((t) => ({ x0: t.x - TS, x1: t.x + TS, y0: t.y - 2 * TS, y1: t.y }));
    expect(lot.farm.soil.length).toBeGreaterThan(0);
    for (const s of lot.farm.soil) {
      const c = cell(s);
      expect(c.x0 >= inside.x0 && c.x1 <= inside.x1 && c.y0 >= inside.y0 && c.y1 <= inside.y1, `soil ${s.x},${s.y} inside fence`).toBe(true);
      expect(overlaps(c, building), `soil ${s.x},${s.y} vs building`).toBe(false);
      expect(overlaps(c, path), `soil ${s.x},${s.y} vs path`).toBe(false);
      for (const t of trees) expect(overlaps(c, t), `soil ${s.x},${s.y} vs tree`).toBe(false);
    }
  });

  it.each(COUNTS)('%i citizens: distinct spots, each facing a crop it can water', (n) => {
    const { farm } = buildPixelLot(n);
    // every third citizen farms (roster positions 0, 3, 6, …), up to the field's 16
    expect(farm.spots.length).toBe(Math.min(Math.ceil(n / 3), 16));
    expect(new Set(farm.spots.map((s) => `${s.x},${s.y}`)).size).toBe(farm.spots.length);
    const cropAt = (x, y) => farm.crops.some((c) => c.x === x && c.y === y);
    const soilAt = (x, y) => farm.soil.some((s) => s.x + TS / 2 === x && Math.abs(s.y + SOIL_H * 0.9 - y) < 1e-9);
    for (const s of farm.spots) {
      expect(soilAt(s.x, s.y), `spot ${s.x},${s.y} on soil`).toBe(true);
      expect(cropAt(s.x, s.y), `spot ${s.x},${s.y} not on a crop`).toBe(false);
      expect(cropAt(s.x + (s.flip ? -TS : TS), s.y), `spot ${s.x},${s.y} faces a crop`).toBe(true);
    }
  });

  it('flanks the path just under the front wall, facing it', () => {
    for (const n of [1, 2, 5]) {
      const lot = buildPixelLot(n);
      const pathX = lot.path.tx * TS + TS / 2;
      expect(lot.farm.y0).toBe(lot.building.y + lot.building.h + TS / 2);
      expect(lot.farm.soil.some((s) => s.x < pathX)).toBe(true);
      expect(lot.farm.soil.some((s) => s.x > pathX)).toBe(true);
      // everyone faces the path: left of it faces right (no flip), right of it faces left
      for (const s of lot.farm.spots) expect(s.flip).toBe(s.x > pathX);
    }
  });
});

describe('idle jobs', () => {
  const COUNTS = Array.from({ length: 20 }, (_, n) => n);

  it.each(COUNTS)('%i citizens: one job each, cycling farm / sit / house', (n) => {
    const { jobs, farm, chores } = buildPixelLot(n);
    expect(jobs.length).toBe(n);
    const want = (i) => ['farm', 'sit', 'house'][i % 3];
    let houses = 0;
    jobs.forEach((j, i) => {
      // housework falls back to sitting only once the chore spots run out
      if (want(i) === 'house') expect(j.kind).toBe(houses++ < chores.length ? 'house' : 'sit');
      else expect(j.kind).toBe(want(i));
    });
    // farmers take the field's spots in order
    expect(jobs.filter((j) => j.kind === 'farm').map(({ x, y, flip }) => ({ x, y, flip }))).toEqual(farm.spots);
    if (n >= 2) expect(new Set(jobs.map((j) => j.kind)).size).toBeGreaterThan(1);
  });

  it('sends farmers past the field and housekeepers past the chore spots to their chairs', () => {
    const n = 52;                               // 18 farmers for 16 spots, 17 housekeepers for 4
    const { jobs, desks, farm, chores } = buildPixelLot(n);
    expect(farm.spots.length).toBe(16);
    const farmers = jobs.filter((_, i) => i % 3 === 0);
    const keepers = jobs.filter((_, i) => i % 3 === 2);
    expect(farmers.filter((j) => j.kind === 'farm').length).toBe(16);
    expect(keepers.filter((j) => j.kind === 'house').length).toBe(chores.length);
    jobs.forEach((j, i) => {
      if (j.kind === 'sit') expect(j.x).toBe(desks[i].x + TS);
    });
    expect(new Set(jobs.map((j) => `${j.x},${j.y}`)).size).toBe(n);
  });

  it.each(COUNTS)('%i citizens: sitters on their own chair, housekeepers on open floor', (n) => {
    const { jobs, desks, building: b, shelves } = buildPixelLot(n);
    const deskBoxes = desks.map((d) => ({ x0: d.x, x1: d.x + 2 * TS, y0: d.y, y1: d.y + 3 * TS })); // desk + chair
    const seen = new Set();
    jobs.forEach((j, i) => {
      const key = `${j.x},${j.y}`;
      expect(seen.has(key), `job ${i} shares a spot`).toBe(false);
      seen.add(key);
      if (j.kind === 'sit') {
        // centred on the chair (drawn at d.x + TS/2, one tile wide), on its seat
        expect(j.x).toBe(desks[i].x + TS);
        expect(j.y).toBeGreaterThan(desks[i].y + 2 * TS);
        expect(j.y).toBeLessThan(desks[i].y + 3 * TS);
      }
      if (j.kind === 'house') {
        // inside the walls, in the row between the shelves and the first desks
        expect(j.x - TS / 2).toBeGreaterThanOrEqual(b.inX);
        expect(j.x + TS / 2).toBeLessThanOrEqual(b.inX + b.inW);
        expect(j.y).toBeGreaterThan(shelves[0].y + TS);
        expect(j.y).toBeLessThanOrEqual(b.inY + 2 * TS);
        // in an aisle: the body (about a tile wide) never lines up over a desk
        // column, so it stays clear of the desks whichever row they're in
        const body = { x0: j.x - TS / 2, x1: j.x + TS / 2 };
        for (const d of deskBoxes) {
          expect(body.x0 < d.x1 && d.x0 < body.x1, `housekeeper ${i} over a desk column`).toBe(false);
        }
      }
    });
  });
});
