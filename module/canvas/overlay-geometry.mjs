/**
 * Pure geometry for the Move / Range overlay (no Foundry calls): cheapest-cost flood over a cell window,
 * Foundry diagonal rules, iso-distance outlines (marching squares + Chaikin smoothing), square contours, lit grid
 * edges and dashing.
 *
 * Coordinates: a "window" is a W x H block of grid cells; cell index = y * W + x. Polylines are returned in
 * cell units (x, y), where (0, 0) is the window's top-left corner; the caller scales them to pixels.
 */

/* -------------------------------------------- */
/*  Flood fill (Dijkstra)                       */
/* -------------------------------------------- */

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/** Binary min-heap of [cost, index]. */
class MinHeap {
  constructor() { this.c = []; this.i = []; }
  get size() { return this.c.length; }
  push(cost, index) {
    const c = this.c, ix = this.i;
    let n = c.length;
    c.push(cost); ix.push(index);
    while (n > 0) {
      const p = (n - 1) >> 1;
      if (c[p] <= c[n]) break;
      [c[p], c[n]] = [c[n], c[p]]; [ix[p], ix[n]] = [ix[n], ix[p]];
      n = p;
    }
  }
  pop() {
    const c = this.c, ix = this.i;
    const top = [c[0], ix[0]];
    const lastC = c.pop(), lastI = ix.pop();
    if (c.length) {
      c[0] = lastC; ix[0] = lastI;
      let n = 0;
      for (;;) {
        const l = 2 * n + 1, r = l + 1;
        let m = n;
        if (l < c.length && c[l] < c[m]) m = l;
        if (r < c.length && c[r] < c[m]) m = r;
        if (m === n) break;
        [c[m], c[n]] = [c[n], c[m]]; [ix[m], ix[n]] = [ix[n], ix[m]];
        n = m;
      }
    }
    return top;
  }
}

/**
 * Cheapest movement cost from `start` to every position of the window, never expanding past `maxCost`.
 * Diagonal steps cost what the Foundry diagonal rule (CONST.GRID_DIAGONALS) says; the alternating rules track
 * diagonal parity. With `sight`, a step may also go straight from the current position's parent when that
 * segment is clear, costing its true length (Theta*): open ground then gives true circles instead of octagons,
 * and walls still bend the front.
 * @param {number} W
 * @param {number} H
 * @param {number} start                         Start index
 * @param {number} maxCost                       Stop expanding beyond this cost
 * @param {(from:number, to:number, dist:number) => number} stepCost   Cost of one step of length `dist`
 *                                               (Infinity = blocked)
 * @param {{unit?: number, diagonals?: number, sight?: (from:number, to:number) => boolean}} [o]
 *                                               unit = length of a straight step; diagonals = rule; sight =
 *                                               straight segment clear (any-angle; not with alternating rules)
 * @returns {Float64Array}                       Cost per index (Infinity = unreachable)
 */
export function floodCosts(W, H, start, maxCost, stepCost, { unit = 1, diagonals = 0, sight = null } = {}) {
  const N = W * H;
  const alt = diagonals === 4 || diagonals === 5;
  const parent = sight && !alt ? new Int32Array(N).fill(-1) : null;
  const S = alt ? 2 : 1; // state = position (x parity of diagonals taken, alternating rules only)
  const diagCost = (parity) => {
    switch (diagonals) {
      case 1: return unit * Math.SQRT2;
      case 2: return unit * 1.5;
      case 3: return unit * 2;
      case 4: return parity ? unit * 2 : unit;
      case 5: return parity ? unit : unit * 2;
      case 6: return Infinity;
      default: return unit;
    }
  };
  const ds = new Float64Array(N * S).fill(Infinity);
  ds[start * S] = 0;
  if (parent) parent[start] = start;
  const open = new MinHeap();
  open.push(0, start * S);
  while (open.size) {
    const [c, si] = open.pop();
    if (c > ds[si]) continue;
    const ci = alt ? si >> 1 : si, parity = alt ? si & 1 : 0;
    const x = ci % W, y = (ci - x) / W;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const diag = !!(dx && dy);
      const dist = diag ? diagCost(parity) : unit;
      if (!Number.isFinite(dist)) continue;
      const ni = ny * W + nx;
      const step = stepCost(ci, ni, dist);
      if (!Number.isFinite(step)) continue;
      let nc = c + step, np = ci;
      // Any-angle shortcut from the parent, only over plain ground (step cost = its length)
      if (parent && Math.abs(step - dist) < 1e-9) {
        const pp = parent[ci];
        if (pp >= 0 && pp !== ci) {
          const px = pp % W, py = (pp - px) / W;
          const via = ds[pp] + Math.hypot(nx - px, ny - py) * unit;
          if (via < nc - 1e-9 && sight(pp, ni)) { nc = via; np = pp; }
        }
      }
      const ns = alt ? ni * 2 + (diag ? parity ^ 1 : parity) : ni;
      if (nc > maxCost + 1e-6 || nc >= ds[ns]) continue;
      ds[ns] = nc;
      if (parent) parent[ns] = np;
      open.push(nc, ns);
    }
  }
  if (!alt) return ds;
  const d = new Float64Array(N);
  for (let i = 0; i < N; i++) d[i] = Math.min(ds[2 * i], ds[2 * i + 1]);
  return d;
}

/* -------------------------------------------- */
/*  Outlines                                    */
/* -------------------------------------------- */

/**
 * Smooth outline where `field` reaches `level`: marching squares over cell centers, then two Chaikin passes.
 * Cells with a null field value (walls, no line of sight, outside the window) pin the line to the cell edge.
 * @param {number} W
 * @param {number} H
 * @param {(x:number, y:number) => number|null} field
 * @param {number} level
 * @returns {{pts: number[][], closed: boolean}[]}
 */
export function isoLines(W, H, field, level) {
  const GW = W + 2, GH = H + 2, v = new Array(GW * GH);
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const border = i === 0 || j === 0 || i === GW - 1 || j === GH - 1;
    const f = border ? null : field(i - 1, j - 1);
    v[j * GW + i] = Number.isFinite(f) ? f : null;
  }
  const ins = (i, j) => { const a = v[j * GW + i]; return a !== null && a <= level; };
  const cross = (i1, j1, i2, j2) => {
    const a = v[j1 * GW + i1], b = v[j2 * GW + i2];
    let t = (a === null || b === null || a === b) ? 0.5 : (level - a) / (b - a);
    t = Math.max(0, Math.min(1, t));
    // Grid point (i, j) is the center of window cell (i - 1, j - 1) => cell units (i - 0.5, j - 0.5)
    return [i1 + (i2 - i1) * t - 0.5, j1 + (j2 - j1) * t - 0.5];
  };
  const segs = [];
  for (let j = 0; j < GH - 1; j++) for (let i = 0; i < GW - 1; i++) {
    const code = (ins(i, j) ? 8 : 0) | (ins(i + 1, j) ? 4 : 0) | (ins(i + 1, j + 1) ? 2 : 0) | (ins(i, j + 1) ? 1 : 0);
    if (code === 0 || code === 15) continue;
    const T = () => cross(i, j, i + 1, j), Rt = () => cross(i + 1, j, i + 1, j + 1);
    const B = () => cross(i, j + 1, i + 1, j + 1), Lf = () => cross(i, j, i, j + 1);
    const table = {
      1: [[Lf, B]], 2: [[B, Rt]], 3: [[Lf, Rt]], 4: [[T, Rt]], 5: [[T, Rt], [Lf, B]], 6: [[T, B]], 7: [[T, Lf]],
      8: [[T, Lf]], 9: [[T, B]], 10: [[T, Lf], [B, Rt]], 11: [[T, Rt]], 12: [[Lf, Rt]], 13: [[B, Rt]], 14: [[Lf, B]],
    };
    for (const [p, q] of table[code]) segs.push([p(), q()]);
  }
  return chain(segs).map(({ pts, closed }) => smooth(pts, closed));
}

/** Join loose segments that share endpoints into polylines. */
function chain(segs) {
  const key = (p) => p[0].toFixed(4) + ':' + p[1].toFixed(4);
  const at = new Map();
  segs.forEach((s, n) => s.forEach((p) => {
    const k = key(p);
    if (!at.has(k)) at.set(k, []);
    at.get(k).push(n);
  }));
  const used = new Uint8Array(segs.length), lines = [];
  const next = (p, from) => (at.get(key(p)) || []).find((n) => n !== from && !used[n]);
  for (let n = 0; n < segs.length; n++) {
    if (used[n]) continue;
    used[n] = 1;
    const line = [segs[n][0], segs[n][1]];
    for (let end = 0; end < 2; end++) {
      let cur = n;
      for (;;) {
        const tip = end === 0 ? line[line.length - 1] : line[0];
        const m = next(tip, cur);
        if (m === undefined) break;
        used[m] = 1; cur = m;
        const s = segs[m], far = key(s[0]) === key(tip) ? s[1] : s[0];
        if (end === 0) line.push(far); else line.unshift(far);
      }
    }
    const closed = line.length > 2 && key(line[0]) === key(line[line.length - 1]);
    lines.push({ pts: closed ? line.slice(0, -1) : line, closed });
  }
  return lines;
}

/** Two Chaikin corner-cutting passes. */
function smooth(pts, closed) {
  for (let it = 0; it < 2; it++) {
    const out = [], n = pts.length;
    if (n < 2) break;
    if (!closed) out.push(pts[0]);
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const p = pts[i], q = pts[(i + 1) % n];
      out.push([p[0] * 0.75 + q[0] * 0.25, p[1] * 0.75 + q[1] * 0.25], [p[0] * 0.25 + q[0] * 0.75, p[1] * 0.25 + q[1] * 0.75]);
    }
    if (!closed) out.push(pts[n - 1]);
    pts = out;
  }
  return { pts, closed };
}

/**
 * Outer edges of a cell set (book squares), joined into polylines.
 * @param {number} W
 * @param {number} H
 * @param {Uint8Array} cells   1 = in the set
 */
export function contourLines(W, H, cells) {
  const has = (x, y) => x >= 0 && y >= 0 && x < W && y < H && cells[y * W + x] === 1;
  const segs = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!has(x, y)) continue;
    if (!has(x, y - 1)) segs.push([[x, y], [x + 1, y]]);
    if (!has(x, y + 1)) segs.push([[x, y + 1], [x + 1, y + 1]]);
    if (!has(x - 1, y)) segs.push([[x, y], [x, y + 1]]);
    if (!has(x + 1, y)) segs.push([[x + 1, y], [x + 1, y + 1]]);
  }
  return chain(segs);
}

/**
 * Every grid edge touching a lit cell, once, as a one-cell segment with the indices of the two cells it
 * separates (-1 = outside the window). Unmerged so each edge can get its own fade.
 * @returns {{a: number, b: number, x1: number, y1: number, x2: number, y2: number}[]}
 */
export function gridEdges(W, H, cells) {
  const at = (x, y) => (x >= 0 && y >= 0 && x < W && y < H ? y * W + x : -1);
  const lit = (i) => i >= 0 && cells[i] === 1;
  const out = [];
  for (let y = 0; y <= H; y++) for (let x = 0; x < W; x++) {
    const a = at(x, y - 1), b = at(x, y);
    if (lit(a) || lit(b)) out.push({ a, b, x1: x, y1: y, x2: x + 1, y2: y });
  }
  for (let x = 0; x <= W; x++) for (let y = 0; y < H; y++) {
    const a = at(x - 1, y), b = at(x, y);
    if (lit(a) || lit(b)) out.push({ a, b, x1: x, y1: y, x2: x, y2: y + 1 });
  }
  return out;
}

/**
 * The leftmost run of lit cells on the topmost lit row: where an area's label pill sits (its top edge,
 * near the top-left corner). Cell units; null when nothing is lit.
 * @returns {{x0: number, x1: number, y: number}|null}
 */
export function topRun(W, H, cells) {
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!cells[y * W + x]) continue;
    let x1 = x;
    while (x1 < W && cells[y * W + x1]) x1++;
    return { x0: x, x1, y };
  }
  return null;
}

/** Closed polygon approximating a circle (pixel units). */
export function circleLine(cx, cy, r, steps = 96) {
  const pts = [];
  for (let k = 0; k < steps; k++) {
    const a = (k / steps) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return { pts, closed: true };
}

/* -------------------------------------------- */
/*  Stroking                                    */
/* -------------------------------------------- */

/**
 * Stroke polylines into a PIXI.Graphics (line style already set), optionally dashed.
 * @param {PIXI.Graphics} g
 * @param {{pts: number[][], closed: boolean}[]} lines   Pixel units
 * @param {number[]|null} dash                           [on, off] in pixels
 */
export function strokeLines(g, lines, dash) {
  for (const { pts, closed } of lines) {
    if (pts.length < 2) continue;
    const path = closed ? [...pts, pts[0]] : pts;
    if (!dash) {
      g.moveTo(path[0][0], path[0][1]);
      for (let i = 1; i < path.length; i++) g.lineTo(path[i][0], path[i][1]);
      continue;
    }
    const [on, off] = dash;
    let drawing = true, left = on;
    g.moveTo(path[0][0], path[0][1]);
    for (let i = 1; i < path.length; i++) {
      let [x0, y0] = path[i - 1];
      const [x1, y1] = path[i];
      let segLen = Math.hypot(x1 - x0, y1 - y0);
      while (segLen > 0) {
        const step = Math.min(left, segLen);
        const t = step / segLen;
        const nx = x0 + (x1 - x0) * t, ny = y0 + (y1 - y0) * t;
        if (drawing) g.lineTo(nx, ny); else g.moveTo(nx, ny);
        x0 = nx; y0 = ny; segLen -= step; left -= step;
        if (left <= 1e-6) { drawing = !drawing; left = drawing ? on : off; }
      }
    }
  }
}
