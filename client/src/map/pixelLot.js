// Deterministic layout for the pixel-art CITIZENS view — one building's lot seen
// from above, the counterpart to pixelTown.js (which lays out the whole village).
// World-space geometry only, in the same pre-scaled world pixels pixelTown uses
// (one 16px tile renders at TS world px); the renderer draws it under a pan/zoom
// camera. Theme-confined: holds positions, not art.

export const TS = 48;              // one tile in world px (16px art at scale 3)
// A citizen sprite is 64px of art drawn at scale 3 = 192 world px tall, rising
// from its feet. The stroll route runs 2 tiles outside the walls, so the yard
// needs more than 4 tiles above the building or walkers on the top edge are
// clipped off the top of the world.
const YARD = 7;                    // tiles of yard on each side of the building
const DRIVE = 4;                   // tiles of driveway below the lot
const PITCH = 3;                   // tiles between desks (desk + aisle)

// Desks sit on a grid inside the building; the LAST cell is the "add citizen"
// lot, so an empty building still has somewhere to click.
export function buildPixelLot(count, { perRow = 4 } = {}) {
  const items = Math.max(0, count | 0);
  const total = items + 1;
  const cols = Math.min(perRow, Math.max(2, total));
  const rows = Math.ceil(total / cols);

  // Interior in tiles: a margin row at the top for shelves, then the desk grid.
  const inW = cols * PITCH + 1;
  const inH = rows * PITCH + 2;
  const bW = inW + 2;                       // + the wall ring
  const bH = inH + 2;

  const lotW = bW + YARD * 2;
  const lotH = bH + YARD * 2 + DRIVE;
  const worldW = lotW * TS;
  const worldH = lotH * TS;

  const bx = YARD, by = YARD;               // building's top-left, in tiles
  const building = {
    tx: bx, ty: by, tw: bW, th: bH,
    x: bx * TS, y: by * TS, w: bW * TS, h: bH * TS,
    inX: (bx + 1) * TS, inY: (by + 1) * TS, inW: inW * TS, inH: inH * TS,
  };

  // Desk cells, in tiles, relative to the interior's top-left.
  const cells = [];
  for (let k = 0; k < total; k += 1) {
    const c = k % cols, r = Math.floor(k / cols);
    cells.push({ tx: bx + 1 + 1 + c * PITCH, ty: by + 1 + 2 + r * PITCH });
  }
  const toWorld = (c) => ({ x: c.tx * TS, y: c.ty * TS, tx: c.tx, ty: c.ty });
  const desks = cells.slice(0, items).map(toWorld);
  const addDesk = toWorld(cells[items]);

  // Shelves line the free row just inside the top wall.
  const shelves = [];
  for (let c = 0; c < cols; c += 1) shelves.push(toWorld({ tx: bx + 2 + c * PITCH, ty: by + 1 }));

  // Front door, centred on the bottom wall, with a path down to the road.
  const doorTx = bx + Math.floor(bW / 2);
  const door = { tx: doorTx, ty: by + bH - 1, x: doorTx * TS, y: (by + bH - 1) * TS };
  const path = { tx: doorTx, ty0: by + bH, ty1: lotH - 1 };

  // Fence around the lot, with a gate where the path crosses the front line.
  const fx0 = 1, fy0 = 1, fx1 = lotW - 2, fy1 = lotH - DRIVE;
  const fence = [];
  for (let x = fx0; x <= fx1; x += 1) {
    fence.push({ tx: x, ty: fy0, dir: 'h' });
    if (x !== doorTx) fence.push({ tx: x, ty: fy1, dir: 'h' });
  }
  for (let y = fy0 + 1; y < fy1; y += 1) {
    fence.push({ tx: fx0, ty: y, dir: 'v' });
    fence.push({ tx: fx1, ty: y, dir: 'v' });
  }

  // Trees on the grass, clear of the building, the path and the stroll route.
  const trees = [];
  const treeCells = [
    [fx0 + 1, fy0 + 1], [fx1 - 1, fy0 + 1], [fx0 + 1, fy1 - 2], [fx1 - 1, fy1 - 2],
    [fx0 + 1, by + Math.floor(bH / 2)], [fx1 - 1, by + Math.floor(bH / 2)],
  ];
  for (const [tx, ty] of treeCells) {
    if (tx === doorTx && ty >= by + bH) continue;
    trees.push({ x: tx * TS + TS / 2, y: ty * TS + TS, kind: (tx + ty) % 2 ? 'tree1' : 'tree2' });
  }

  // The stroll route: a closed rectangle in the grass around the building, set
  // between the walls and the fence so nobody clips either.
  const m = 2;
  const rx0 = (bx - m) * TS, ry0 = (by - m) * TS;
  const rx1 = (bx + bW + m) * TS, ry1 = (by + bH + m) * TS;
  const route = [
    { x: rx0, y: ry0 }, { x: rx1, y: ry0 }, { x: rx1, y: ry1 }, { x: rx0, y: ry1 },
  ];

  return { worldW, worldH, lotW, lotH, building, desks, addDesk, shelves, door, path, fence, trees, route };
}

// ---- the gabled roof ------------------------------------------------------
// Tile ids of the Sunnyside front-gable kit, RED band. This is the kit room1's
// big blue hall is built from (blue band); the red band sits 1536 ids later with
// the same layout for every piece used here. NOT every band matches: the orange
// band's diagonal pieces differ, so this is deliberately not a colour parameter.
// Ids are for the LEFT half; the right half is the same tile mirrored.
export const GABLE = {
  peak: 919,                 // beige ridge cap at the apex (colourless)
  ridge: 2194,               // light X-lattice strip down the ridge
  ridgeEnd: 2264,            // ridge meets the front eave (transparent top: needs ridge under it)
  ridgeFoot: 2320,           // vent under the front apex
  topIn: [2454, 2518],       // back eave, the step's column nearer the ridge (upper, lower)
  topOut: [2453, 2517],      //   ...and its outer column
  fill: 2261,                // plain slope
  frontIn: [2262, 2326],     // front eave, step column nearer the ridge (upper, lower)
  frontOut: [2261, 2325],    //   ...and its outer column
  edgeCap: 988,              // beige cap where the back eave meets the side (colourless)
  edge: 2268,                // side eave, running down the roof's flank
  edgeEnd: 2324,             // side eave meets the front eave
  wall: 2327,                // gable-end wall planks under the front eave
  doorFrame: 2384,           // the hall's 848 frame, red band (848 carries a cyan lintel)
  door: 1767, doorPost: 1423, // the door + its posts are not banded; used as the hall has them
};

// A front gable — the ridge runs front-to-back — sized to a building `bw` x `bh`
// tiles. The eave diagonals fall one row per two columns (the kit's pitch), so
// the apex rises `rise` rows above the wall line and the front eave leaves a
// gable-end wall below it, where the door goes.
//
// Width rules, all three load-bearing:
//  - the ridge is one column, so the width is odd;
//  - the eave is built from WHOLE two-column steps with the flank after them (as
//    on room1's hall), so the columns either side of the ridge (`half`) must be
//    odd — an even `half` strands a lone half-step beside the flank;
//  - the side-eave art is a narrow strip, so the flank column must sit wholly
//    OUTSIDE the walls (a half-tile overhang left a sliver of wall showing).
// So the roof overhangs at least one tile each side (1.5 on an even building),
// widened by a further tile each side when that would leave `half` even: 9 → 11,
// 12 → 15, 15 → 19. The overhang is also what gives the roof eaves.
//
// Returns tile cells in PAINT ORDER ({ tx, ty, id, mir }, relative to the roof's
// own top-left), its size in tiles, and where that top-left sits relative to the
// building's top-left (`dx` may be fractional — the half-tile overhang).
export function gableRoof(bw, bh) {
  let w = bw % 2 === 0 ? bw + 3 : bw + 2;
  if (((w - 1) / 2) % 2 === 0) w += 2;
  const half = (w - 1) / 2;                 // columns either side of the ridge (odd)
  const steps = (half - 1) / 2;             // whole two-column eave steps, apex to flank
  // Rows the roof rises above the wall line: the steps, plus one so the back
  // eave clears the top wall everywhere — otherwise the wall's corner tiles peek
  // out above the eave just inside each flank.
  const rise = steps + 1;
  const h = bh + rise;
  // Row where the front eave meets the ridge. Each step outward drops a row, so
  // the outermost step lands its lower course on the bottom row.
  const front = h - steps - 2;
  const cells = [];
  const put = (tx, ty, id, mir = false) => { if (ty >= 0 && ty < h) cells.push({ tx, ty, id, mir }); };

  // the ridge column
  put(half, 0, GABLE.peak);
  for (let r = 1; r <= front; r += 1) put(half, r, GABLE.ridge);
  put(half, front, GABLE.ridgeEnd);
  put(half, front + 1, GABLE.ridgeFoot);
  for (let r = front + 2; r < h; r += 1) put(half, r, GABLE.wall);

  // the two slopes, built outward from the ridge
  for (let d = 1; d <= half; d += 1) {
    const k = Math.floor((d - 1) / 2);      // which two-column eave step
    const inner = d % 2 === 1;
    for (const [tx, mir] of [[half - d, false], [half + d, true]]) {
      if (d === half) {                     // the flank: a side eave, capped both ends
        put(tx, k, GABLE.edgeCap, !mir);
        for (let r = k + 1; r < front + k + 1; r += 1) put(tx, r, GABLE.edge, !mir);
        put(tx, front + k + 1, GABLE.edgeEnd, mir);
        continue;
      }
      const [backU, backL] = inner ? GABLE.topIn : GABLE.topOut;
      const [frontU, frontL] = inner ? GABLE.frontIn : GABLE.frontOut;
      put(tx, k, backU, mir); put(tx, k + 1, backL, mir);
      for (let r = k + 2; r < front + k; r += 1) put(tx, r, GABLE.fill, mir);
      put(tx, front + k, frontU, mir); put(tx, front + k + 1, frontL, mir);
      for (let r = front + k + 2; r < h; r += 1) put(tx, r, GABLE.wall, mir);
    }
  }
  return { w, h, rise, dx: -(w - bw) / 2, dy: -rise, cells };
}

// The door on the gable wall, in roof-tile coordinates. Drawn where the lot's
// path actually arrives (the layout's door tile), which on an even-width
// building is half a tile off the ridge — so it is placed separately.
export function gableDoor(roof, building, door) {
  const tx = door.tx - building.tx - roof.dx;  // may be fractional (half-tile overhang)
  const ty = roof.h - 1;
  return [
    { tx, ty, id: GABLE.doorFrame, mir: false },
    { tx, ty, id: GABLE.door, mir: false },
    { tx: tx - 1, ty, id: GABLE.doorPost, mir: false },
    { tx: tx + 1, ty, id: GABLE.doorPost, mir: true },
  ];
}
