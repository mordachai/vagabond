import {
  floodCosts, isoLines, contourLines, gridEdges, circleLine, strokeLines, topRun,
} from './overlay-geometry.mjs';
import { MovementRules } from '../helpers/movement-rules.mjs';
import { MovementBudget } from '../helpers/movement-budget.mjs';

/**
 * Move / Range overlay: client-side neon drawing (no documents) of how far a token can Move (Speed, then Rush
 * dimmer + dashed; walls block, Region movement cost counts) or attack (weapon Range, line of sight). The two
 * lenses are independent: Move never includes weapon Range, Range never includes movement.
 *
 * Look (client settings): Shape Square = the book (every diagonal 5'), Round (default) = a true circle like
 * Foundry's templates (squares whose center is within distance + half the token, any-angle around walls); lit
 * squares, fill, grid fade and outline all follow it. Grid lines (`moveRangeOverlayGridOpacity`, 0 = none) fade
 * from the token out to 5% at the edge; Grid Fill is a hatch in a brighter tint of the same hue
 * (`moveRangeOverlayFill` opacity, Rush half); a Hindered Close band is a cross-hatch dead zone at Fill % + 10 points
 * with dashed grid lines and a thin dashed edge without glow. The outline always follows the path around walls
 * (no setting, user ruling 2026-11-13). Glow is fixed (`GLOW`, user ruling 2026-11-13). Distance Tags
 * (`moveRangeOverlayMoreInfo`) label each area (no "attack after Move" outline: dropped by the user 2026-11-13).
 * Color = the owning player's user color. The whole drawing is composited once over the map with General Opacity
 * (`moveRangeOverlayOpacity`), normal blend (labels stay plain and readable).
 *
 * Who / when: every token you can see. A token whose real overlay you may not see (an NPC, for a player, unless the
 * world setting `moveRangeOverlayPlayersSeeNpcs` is on) gets the Distance lens instead: plain Close / Near rings, no
 * Speed or weapon revealed (the book bands every player knows). Triggers:
 * - hold the overlay key (H) + hover a token on the canvas -> that token's Move (always works, no setting);
 * - hold the overlay key + hover a weapon on a sheet / HUD -> that one weapon's Range on its holder's tokens
 *   (always works); a melee Thrown weapon shows its melee Range and, dimmer + dashed, its thrown Range;
 *   an NPC action (NPC sheet / HUD) -> its Range (linked weapon, else attack type: Close or Far);
 * - current Combat turn -> Move; own drag -> Move; API `game.vagabond.moveRange` -> Move.
 * Square grids get the full look; other grids get plain circles. The Move lens shows what is left of the token's
 * movement budget (MovementBudget: Scene movement mode, spent movement history); Free = full Speed + Rush.
 */
export class MoveRangeOverlay {
  /** @type {PIXI.Container|null} */
  static #root = null;
  /** tokenId -> {lens, sig, container} */
  static #shown = new Map();
  /** token ids shown by the API */
  static #pinned = new Set();
  /** token ids I am dragging */
  static #dragging = new Set();
  /** overlay key held */
  static #held = false;
  /** canvas token under the pointer (id) or null */
  static #hoveredToken = null;
  /** weapon / NPC action hovered on a sheet / HUD: {key, option, tokenIds: Set} or null (option = MovementRules Range option) */
  static #hover = null;
  /** bumped when walls / regions change */
  static #sceneVersion = 0;
  static #refreshSoon = foundry.utils.debounce(() => this.refresh(), 40);

  /** move = Speed + Rush, range = one weapon's Range, bands = Close / Near only (tokens whose real overlay is hidden). */
  static LENSES = ['move', 'range', 'bands'];

  /** Glow strength (fixed; the player-facing setting was removed, user ruling 2026-11-13). */
  static GLOW = 0.7;


  /* -------------------------------------------- */
  /*  Settings                                    */
  /* -------------------------------------------- */

  static #get(key) {
    try { return game.settings.get('vagabond', key); } catch { return undefined; }
  }

  static #num(key, def, min, max) {
    const n = Number(this.#get(key) ?? def);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
  }

  static #look() {
    return {
      outline: this.#get('moveRangeOverlayOutline') !== false,
      grid: this.#num('moveRangeOverlayGridOpacity', 0.7, 0, 1),
      shape: this.#get('moveRangeOverlayShape') === 'square' ? 'square' : 'round',
      more: this.#get('moveRangeOverlayMoreInfo') !== false,
      fill: this.#num('moveRangeOverlayFill', 0.2, 0, 0.4),
      opacity: this.#num('moveRangeOverlayOpacity', 0.7, 0.2, 1),
    };
  }

  /** Distance in cells for a (gx, gy) offset: Round = true length, Square = the book (Chebyshev). */
  static #metric(look) {
    return look.shape === 'round' ? (gx, gy) => Math.hypot(gx, gy) : (gx, gy) => Math.max(gx, gy);
  }

  /**
   * Extra distance a square may lie past the limit and still count, in cells: Round counts a square whose
   * center is inside the circle (radius = distance + half a square), like Foundry's template highlight.
   */
  static #slack(look) {
    return look.shape === 'round' ? 0.5 : 0;
  }

  /* -------------------------------------------- */
  /*  Lifecycle                                   */
  /* -------------------------------------------- */

  static onCanvasReady() {
    this.onTearDown();
    // canvas.grid is the grid geometry; the GridLayer (interface group, above the map) is canvas.interface.grid
    const layer = canvas?.interface?.grid;
    if (!layer || !canvas.grid) return;
    this.#root = new PIXI.Container();
    this.#root.eventMode = 'none';
    this.#root.name = 'vagabond-move-range-overlay';
    layer.addChild(this.#root);
    this.refresh();
  }

  static onTearDown() {
    for (const entry of this.#shown.values()) entry.container.destroy({ children: true });
    this.#shown.clear();
    this.#dragging.clear();
    if (this.#root && !this.#root.destroyed) this.#root.destroy({ children: true });
    this.#root = null;
  }

  /** Walls / regions changed: everything must be recomputed. */
  static sceneChanged() {
    this.#sceneVersion++;
    this.#refreshSoon();
  }

  static refreshSoon() { this.#refreshSoon(); }

  /**
   * Zoom changed (core `canvasPan`): the glow blur works in screen pixels, so rescale it to stay the same size
   * on the map. Unscaled, zooming out let the glow of the grid lines fill the small squares.
   */
  static onZoom() {
    const zoom = canvas?.stage?.scale?.x || 1;
    for (const { container } of this.#shown.values()) {
      const glow = container.vagabondGlow;
      if (glow && glow.zoom !== zoom) { glow.filter.blur = glow.base * zoom; glow.zoom = zoom; }
      const fade = container.vagabondFade;
      if (fade) fade.filter.padding = fade.base * zoom;
    }
  }

  /* -------------------------------------------- */
  /*  Triggers                                    */
  /* -------------------------------------------- */

  /** @param {Token[]} tokens */
  static onDragStart(tokens) {
    if (this.#get('moveRangeOverlayOnDrag') === false) return;
    for (const t of tokens) if (t?.document?.id) this.#dragging.add(t.document.id);
    this.refresh();
  }

  static onDragEnd() {
    if (!this.#dragging.size) return;
    this.#dragging.clear();
    this.refresh();
  }

  static hold() {
    if (this.#held) return;
    this.#held = true;
    this.refresh();
  }

  static release() {
    if (!this.#held) return;
    this.#held = false;
    this.refresh();
  }

  /** Canvas token hover (core `hoverToken` hook). */
  static hoverToken(token, hovered) {
    const id = token?.document?.id ?? null;
    if (hovered) this.#hoveredToken = id;
    else if (this.#hoveredToken === id) this.#hoveredToken = null;
    else return;
    if (this.#held) this.refresh();
  }

  /**
   * Track the weapon under the pointer (sheet / HUD). Its Range shows on its holder's tokens while the overlay
   * key is held.
   * @param {Item|null} item   weapon item; null clears
   */
  static hoverWeapon(item) {
    if (!item) { this.clearHover(); return; }
    this.#hoverRange(item.parent, item.uuid, () => MovementRules.weaponOption(item));
  }

  /**
   * Track the NPC action under the pointer (NPC sheet / HUD): its Range (linked weapon, else attack type).
   * @param {Actor|null} actor
   * @param {number} index   index in `actor.system.actions`
   */
  static hoverNpcAction(actor, index) {
    const action = actor?.system?.actions?.[index];
    if (!action) { this.clearHover(); return; }
    this.#hoverRange(actor, `${actor.uuid}.action.${index}`, () => MovementRules.npcActionOption(action));
  }

  static #hoverRange(actor, key, optionFn) {
    if (actor?.documentName !== 'Actor') { this.clearHover(); return; }
    if (this.#hover?.key === key) return;
    const tokens = canvas?.ready ? actor.getActiveTokens(true) : []; // tokens on the viewed scene
    if (!tokens.length) { this.clearHover(); return; }
    this.#hover = { key, option: optionFn(), tokenIds: new Set(tokens.map((t) => t.document.id)) };
    this.refresh();
  }

  static clearHover() {
    if (!this.#hover) return;
    this.#hover = null;
    this.refresh();
  }

  /* -------------------------------------------- */
  /*  API                                         */
  /* -------------------------------------------- */

  static #resolveTokens(ref) {
    if (ref === undefined || ref === null) return canvas?.tokens?.controlled ?? [];
    const list = Array.isArray(ref) ? ref : [ref];
    return list.map((r) => {
      if (typeof r === 'string') return canvas.tokens?.get(r) ?? fromUuidSync(r)?.object;
      if (r?.object && r.documentName === 'Token') return r.object;
      if (r?.documentName === 'Actor') return r.getActiveTokens(true)[0];
      return r;
    }).filter((t) => t?.document);
  }

  /** Public API (game.vagabond.moveRange). */
  static api = {
    /** Show the Move overlay for tokens (default: controlled) until hidden. @param {*} [tokens] */
    show: (tokens) => {
      for (const t of this.#resolveTokens(tokens)) this.#pinned.add(t.document.id);
      this.refresh();
    },
    /** Hide API-shown overlays (default: all of them). */
    hide: (tokens) => {
      if (tokens === undefined) this.#pinned.clear();
      else for (const t of this.#resolveTokens(tokens)) this.#pinned.delete(t.document.id);
      this.refresh();
    },
    /** Toggle API-shown overlays (default: controlled tokens). */
    toggle: (tokens) => {
      const list = this.#resolveTokens(tokens);
      const allShown = list.length && list.every((t) => this.#pinned.has(t.document.id));
      if (allShown) this.api.hide(list);
      else this.api.show(list);
    },
    /** Read-only: which tokens show which lens right now. */
    shown: () => Object.fromEntries([...this.#shown].map(([id, e]) => [id, e.lens])),
    refresh: () => this.refresh({ redraw: true }),
  };

  /* -------------------------------------------- */
  /*  Who is shown                                */
  /* -------------------------------------------- */

  /** May this client see this token's overlay at all? */
  static #allowed(token) {
    const actor = token?.actor;
    if (!actor || !token.document) return false;
    if (game.user.isGM || token.isOwner) return true;
    if (!token.visible) return false;
    if (!actor.hasPlayerOwner && !this.#get('moveRangeOverlayPlayersSeeNpcs')) return false;
    return true;
  }

  /** Lens for a token shown by the key / Current Turn / API: its Move, Close / Near only, or nothing. */
  static #lensFor(token) {
    if (!token?.actor || !token.document) return null;
    if (this.#allowed(token)) return 'move';
    return token.visible ? 'bands' : null;
  }

  /** Map tokenId -> lens that should be on screen now. */
  static #desired() {
    const want = new Map();
    const add = (t, lens) => {
      if (!lens || !t?.document?.id || want.has(t.document.id)) return;
      want.set(t.document.id, lens);
    };
    const auto = (t) => add(t, this.#lensFor(t));
    const byId = (id) => canvas.tokens?.get(id);

    for (const id of this.#dragging) add(byId(id), 'move');
    if (this.#hover && this.#held) for (const id of this.#hover.tokenIds) add(byId(id), 'range');
    // The overlay key always works, on any token you can see (Close / Near only when its overlay is hidden)
    if (this.#held && this.#hoveredToken) auto(byId(this.#hoveredToken));
    for (const id of this.#pinned) auto(byId(id));
    if (this.#get('moveRangeOverlayCurrentTurn')) {
      // Encounters are unlinked from Scenes by default (v12+): match the combatant's token Scene, not combat.scene
      const combat = game.combat;
      const tokenDoc = combat?.started ? combat.combatant?.token : null;
      if (tokenDoc && tokenDoc.parent?.id === canvas.scene?.id) auto(tokenDoc.object);
    }
    return want;
  }

  /* -------------------------------------------- */
  /*  Refresh                                     */
  /* -------------------------------------------- */

  /**
   * Bring the drawn overlays in line with what should be shown. Unchanged overlays are kept.
   * @param {{redraw?: boolean}} [options]   redraw = rebuild every overlay (look settings changed)
   */
  static refresh({ redraw = false } = {}) {
    if (!this.#root || this.#root.destroyed || !canvas?.ready) return;
    const want = this.#desired();
    const look = this.#look();
    for (const [id, entry] of this.#shown) {
      if (want.get(id) === entry.lens && !redraw) continue;
      entry.container.destroy({ children: true });
      this.#shown.delete(id);
    }
    for (const [id, lens] of want) {
      const token = canvas.tokens.get(id);
      if (!token) continue;
      const sig = this.#signature(token, lens, look);
      const entry = this.#shown.get(id);
      if (entry?.sig === sig) continue;
      entry?.container.destroy({ children: true });
      this.#shown.delete(id);
      let container = null;
      try {
        container = this.#build(token, lens, look);
      } catch (err) {
        console.error('Vagabond | Move / Range overlay failed for', token.name, err);
      }
      if (!container) continue;
      this.#root.addChild(container);
      this.#shown.set(id, { lens, sig, container });
    }
  }

  /** Everything the drawing depends on, as a string. */
  static #signature(token, lens, look) {
    const d = token.document;
    let rules;
    if (lens === 'move') rules = this.#moveRings(token).map((r) => [r.limit, r.label, !!r.dim]);
    else if (lens === 'bands') rules = Object.values(MovementRules.bandFeet());
    else rules = [this.#hoveredKey(token), Object.values(this.#rangeFor(token) ?? {})];
    return JSON.stringify([d.x, d.y, d.elevation, d.width, d.height, d.level, MovementRules.moveAction(token), lens, rules,
      look, this.#colorFor(token), this.#sceneVersion, canvas.grid.size]);
  }

  /* -------------------------------------------- */
  /*  Color                                       */
  /* -------------------------------------------- */

  /** Owning player's color; NPCs use the viewing GM (or first GM) color. */
  static #colorFor(token) {
    const actor = token.actor;
    const users = game.users;
    const owner = users.find((u) => !u.isGM && u.character?.id === actor?.id)
      ?? users.find((u) => !u.isGM && u.active && actor?.testUserPermission(u, 'OWNER'))
      ?? users.find((u) => !u.isGM && actor?.testUserPermission(u, 'OWNER'))
      ?? (game.user.isGM ? game.user : users.find((u) => u.isGM))
      ?? game.user;
    try { return Number(foundry.utils.Color.from(owner.color)); } catch { return 0x33d6f0; }
  }

  /* -------------------------------------------- */
  /*  Compute                                     */
  /* -------------------------------------------- */

  /**
   * Cell window around a token on a square grid.
   * @returns {{W, H, ox, oy, fx, fy, fw, fh, i0, j0, size}}  fx/fy = footprint top-left in the window,
   *   ox/oy = pixel top-left of the window
   */
  static #window(token, radiusCells) {
    const grid = canvas.grid, size = grid.size, d = token.document;
    const fw = Math.max(1, Math.round(d.width)), fh = Math.max(1, Math.round(d.height));
    const tl = grid.getOffset({ x: d.x + 1, y: d.y + 1 });
    const sr = canvas.dimensions.sceneRect;
    const min = grid.getOffset({ x: sr.x + 1, y: sr.y + 1 });
    const max = grid.getOffset({ x: sr.x + sr.width - 1, y: sr.y + sr.height - 1 });
    const i0 = Math.max(min.i, Math.min(tl.i, tl.i - radiusCells));
    const j0 = Math.max(min.j, Math.min(tl.j, tl.j - radiusCells));
    const i1 = Math.min(max.i, Math.max(tl.i + fh - 1, tl.i + fh - 1 + radiusCells));
    const j1 = Math.min(max.j, Math.max(tl.j + fw - 1, tl.j + fw - 1 + radiusCells));
    const o = grid.getTopLeftPoint({ i: i0, j: j0 });
    return {
      W: Math.max(1, j1 - j0 + 1), H: Math.max(1, i1 - i0 + 1), ox: o.x, oy: o.y,
      fx: tl.j - j0, fy: tl.i - i0, fw, fh, i0, j0, size,
    };
  }

  static #feetPerSquare() {
    return canvas.grid.distance || (CONFIG.VAGABOND.closeRangeFeet ?? 5);
  }

  /**
   * Move lens limits, outermost first, in scene grid units. Budgeted (MovementBudget.remaining): Encounter = Speed
   * left + Rush left (dimmer + dashed), Crawl = Crawl left, Travel = miles (km) left; nothing left = a 0 tag on
   * the token. Free: full Speed + Rush.
   * @returns {Array<{limit: number, label: string, dim?: boolean, dash?: boolean}>}
   */
  static #moveRings(token) {
    const L = 'VAGABOND.MoveRangeOverlay.Label';
    const left = MovementBudget.remaining(token.document);
    const rings = [];
    if (!left) {
      const speed = MovementRules.speedFeet(token.actor, MovementRules.moveAction(token));
      if (speed <= 0) return rings;
      const rush = MovementRules.canRush(token.actor) ? MovementRules.rushFeet(token.actor, MovementRules.moveAction(token)) : 0;
      if (rush > 0) rings.push({ limit: speed + rush, dim: true, dash: true, label: game.i18n.format(`${L}.Rush`, { feet: speed + rush }) });
      rings.push({ limit: speed, label: `${speed}'` });
      return rings;
    }
    if (left.mode === 'encounter') {
      if (left.rushLeft > 0 && left.left > left.speedLeft) rings.push({ limit: left.left, dim: true, dash: true, label: game.i18n.format(`${L}.Rush`, { feet: left.left }) });
      if (left.speedLeft > 0) rings.push({ limit: left.speedLeft, label: `${left.speedLeft}'` });
    } else if (left.left > 0) {
      const label = left.mode === 'crawl' ? game.i18n.format(`${L}.Crawl`, { feet: left.left }) : `${left.left}${left.units}`;
      rings.push({ limit: left.left, label });
    }
    if (!rings.length) rings.push({ limit: 0, dim: true, label: game.i18n.format(`${L}.NoMoveLeft`, { units: left.units }) });
    return rings;
  }

  /** Move lens geometry: path cost per position (book squares, or true any-angle length for Round). */
  static #computeMove(token, look) {
    const d = token.document;
    const moveRings = this.#moveRings(token);
    if (!moveRings.length) return null;
    const total = Math.max(...moveRings.map((r) => r.limit));
    const fps = this.#feetPerSquare();
    const win = this.#window(token, Math.ceil(total / fps) + 3);
    const { W, H, ox, oy, fx, fy, fw, fh, size } = win;
    if (fx < 0 || fy < 0 || fx + fw > W || fy + fh > H) return null; // token outside the scene area
    const N = W * H;
    const start = fy * W + fx;

    // Position centers (top-left cell index -> token center in pixels)
    const centerOf = (p) => {
      const x = p % W, y = (p - x) / W;
      return { x: ox + (x + fw / 2) * size, y: oy + (y + fh / 2) * size, elevation: d.elevation };
    };
    const offsetOf = (p) => { const x = p % W; return { i: win.i0 + (p - x) / W, j: win.j0 + x }; };

    // Walls (directed, cached across both floods)
    const blocked = new Map();
    const isBlocked = (a, b) => {
      const k = a * N + b;
      let v = blocked.get(k);
      if (v === undefined) {
        try { v = !!token.checkCollision(centerOf(b), { origin: centerOf(a), type: 'move', mode: 'any' }); }
        catch { v = false; }
        blocked.set(k, v);
      }
      return v;
    };

    // Terrain (Region movement cost behaviors) + movement action cost, at the destination position
    const stepCostFn = this.#terrainCost(token, centerOf, offsetOf);

    const fits = (p) => { const x = p % W, y = (p - x) / W; return x + fw <= W && y + fh <= H; };
    const step = (a, b, dist) => ((!fits(b) || isBlocked(a, b)) ? Infinity : stepCostFn(a, b, dist));
    // One flood drives lit squares, fill and outline (a margin past the limit for the iso outline)
    const round = look.shape === 'round';
    const costs = floodCosts(W, H, start, total + 2 * fps, step, {
      unit: fps, diagonals: round ? 1 : 0, sight: round ? (a, b) => fits(b) && !isBlocked(a, b) : null,
    });
    const slackFeet = this.#slack(look) * fps;

    // Lit cells for a limit = union of the footprints of every position reachable within it
    const litFor = (limit) => {
      const cells = new Uint8Array(N);
      for (let p = 0; p < N; p++) {
        if (!(costs[p] <= limit + slackFeet + 1e-6)) continue;
        const x = p % W, y = (p - x) / W;
        for (let dy = 0; dy < fh; dy++) for (let dx = 0; dx < fw; dx++) cells[(y + dy) * W + x + dx] = 1;
      }
      return cells;
    };
    // Path distance per cell = cheapest position covering it
    const field = new Float64Array(N).fill(Infinity);
    for (let p = 0; p < N; p++) {
      const c = costs[p];
      if (!Number.isFinite(c)) continue;
      const x = p % W, y = (p - x) / W;
      for (let dy = 0; dy < fh; dy++) for (let dx = 0; dx < fw; dx++) {
        const ci = (y + dy) * W + x + dx;
        if (ci < N && c < field[ci]) field[ci] = c;
      }
    }

    const rings = moveRings.map((ring) => ({ ...ring, cells: litFor(ring.limit) }));
    return { win, fps, rings, field: (x, y) => field[y * W + x] };
  }

  /**
   * Step cost into position b: core TerrainData + movement action cost functions, so Region "movement cost"
   * behaviors and action multipliers (crawl, climb, …) count the same way the core ruler does.
   */
  static #terrainCost(token, centerOf, offsetOf) {
    const d = token.document;
    const action = MovementRules.moveAction(token);
    const actionConfig = CONFIG.Token.movement?.actions?.[action];
    const TerrainData = CONFIG.Token.movement?.TerrainData;
    const segment = { width: d.width, height: d.height, depth: d.depth, shape: d.shape, level: d.level, action, preview: false };
    const regions = [];
    for (const region of canvas.scene?.regions ?? []) {
      if (region.hidden) continue;
      if (typeof region.includedInLevel === 'function' && !region.includedInLevel(d.level)) continue;
      const effects = [];
      for (const behavior of region.behaviors ?? []) {
        if (behavior.disabled) continue;
        try { effects.push(...(behavior.system?._getTerrainEffects?.(d, segment, {}) ?? [])); } catch { /* ignore */ }
      }
      if (effects.length) regions.push({ region, effects });
    }
    let terrainFn, actionFn;
    try { terrainFn = TerrainData?.getMovementCostFunction(d, {}); } catch { terrainFn = null; }
    try { actionFn = actionConfig?.getCostFunction?.(d, {}); } catch { actionFn = null; }
    if (!regions.length && !actionFn) return (a, b, dist) => dist;

    const terrainCache = new Map();
    const terrainAt = (p) => {
      if (terrainCache.has(p)) return terrainCache.get(p);
      let terrain = null;
      if (regions.length) {
        const pt = centerOf(p);
        const effects = [];
        for (const { region, effects: fx } of regions) if (region.testPoint(pt)) effects.push(...fx);
        if (effects.length) {
          try { terrain = TerrainData.resolveTerrainEffects(effects, {}); } catch { terrain = null; }
        }
      }
      terrainCache.set(p, terrain);
      return terrain;
    };
    return (a, b, dist) => {
      const seg = { ...segment, terrain: terrainAt(b), actionConfig };
      const from = offsetOf(a), to = offsetOf(b);
      let cost = dist;
      try {
        if (terrainFn) cost = terrainFn(from, to, dist, seg);
        if (actionFn) cost = actionFn(cost, from, to, dist, seg);
      } catch { cost = dist * (seg.terrain?.difficulty ?? 1); }
      return Number.isFinite(cost) ? cost : Infinity;
    };
  }

  /** Key of the weapon / NPC action hovered for this token, if any. */
  static #hoveredKey(token) {
    return this.#hover?.tokenIds.has(token.document.id) ? this.#hover.key : null;
  }

  /** Range shown for a token: the hovered weapon's / NPC action's, or null. */
  static #rangeFor(token) {
    return this.#hover?.tokenIds.has(token.document.id) ? this.#hover.option : null;
  }

  /**
   * Straight-distance geometry from the token's edge (Range and Distance lenses).
   * @param {number} maxFeet          farthest limit drawn
   * @param {boolean} [sight=true]    only squares in line of sight from the token
   * @returns {{win, fps, lit: (feet: number) => Uint8Array, field}|null}
   */
  static #distanceGrid(token, look, maxFeet, sight = true) {
    const fps = this.#feetPerSquare();
    const win = this.#window(token, Math.floor(maxFeet / fps) + 3);
    const { W, H, ox, oy, fx, fy, fw, fh, size } = win;
    if (fx < 0 || fy < 0 || fx + fw > W || fy + fh > H) return null; // token outside the scene area
    const N = W * H;
    const metric = this.#metric(look), slack = this.#slack(look);
    const fx1 = fx + fw - 1, fy1 = fy + fh - 1;
    const gaps = (x, y) => [Math.max(0, fx - x, x - fx1), Math.max(0, fy - y, y - fy1)];

    const los = new Int8Array(N).fill(-1);
    const seen = (x, y) => {
      if (!sight) return true;
      const c = y * W + x;
      if (los[c] === -1) {
        const [gx, gy] = gaps(x, y);
        if (!gx && !gy) los[c] = 1;
        else {
          const pt = { x: ox + (x + 0.5) * size, y: oy + (y + 0.5) * size, elevation: token.document.elevation };
          let hit = false;
          try { hit = !!token.checkCollision(pt, { type: 'sight', mode: 'any' }); } catch { hit = false; }
          los[c] = hit ? 0 : 1;
        }
      }
      return los[c] === 1;
    };

    const lit = (feet) => {
      const cellsOut = Math.floor(feet / fps);
      const cells = new Uint8Array(N);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const [gx, gy] = gaps(x, y);
        if (metric(gx, gy) <= cellsOut + slack + 1e-6 && seen(x, y)) cells[y * W + x] = 1;
      }
      return cells;
    };
    const field = (x, y) => {
      if (!seen(x, y)) return null;
      const [gx, gy] = gaps(x, y);
      return metric(gx, gy) * fps;
    };
    return { win, fps, lit, field };
  }

  /** Range lens geometry: squares within Range and line of sight. */
  static #computeRange(token, look) {
    const range = this.#rangeFor(token);
    if (!range) return null;
    const near = MovementRules.bandFeet().near;
    const shownFeet = Number.isFinite(range.feet) ? range.feet : near;
    const thrownFeet = range.thrownFeet ?? 0;
    const grid = this.#distanceGrid(token, look, Math.max(shownFeet, thrownFeet));
    if (!grid) return null;
    const { win, lit, field } = grid;

    const farHindered = game.i18n.localize('VAGABOND.MoveRangeOverlay.Label.FarHindered');
    const tail = Number.isFinite(range.feet)
      ? (range.farHinder && !thrownFeet ? farHindered : '')
      : game.i18n.localize('VAGABOND.MoveRangeOverlay.Label.FarBeyond');
    const rings = [{ limit: shownFeet, cells: lit(shownFeet), label: `${shownFeet}'${tail}` }];
    // Melee Thrown weapon: its thrown Range as a second limit
    if (thrownFeet > shownFeet) {
      rings.unshift({ limit: thrownFeet, cells: lit(thrownFeet), dim: true, dash: true,
        label: `${game.i18n.format('VAGABOND.MoveRangeOverlay.Label.Thrown', { feet: thrownFeet })}${range.farHinder ? farHindered : ''}` });
    }
    const close = MovementRules.bandFeet().close;
    if (range.hinderClose && shownFeet > close) {
      // Hindered dead zone: cross-hatch, thin dashed edge, no glow (single hatch = attack normally)
      rings.push({ limit: close, cells: lit(close), hinder: true,
        label: game.i18n.format('VAGABOND.MoveRangeOverlay.Label.HinderedClose', { feet: close }) });
    }
    return { win, fps: grid.fps, rings, field };
  }

  /** Distance lens rings: Near (Far beyond, dimmer + dashed) around Close. */
  static #bandRings() {
    const { close, near } = MovementRules.bandFeet();
    const L = 'VAGABOND.MoveRangeOverlay.Label';
    return [
      { limit: near, dim: true, dash: true, label: `${game.i18n.format(`${L}.Near`, { feet: near })}${game.i18n.localize(`${L}.FarBeyond`)}` },
      { limit: close, label: game.i18n.format(`${L}.Close`, { feet: close }) },
    ];
  }

  /** Distance lens geometry: plain distance from the token's edge, no walls (nothing about the token is revealed). */
  static #computeBands(token, look) {
    const rings = this.#bandRings();
    const grid = this.#distanceGrid(token, look, rings[0].limit, false);
    if (!grid) return null;
    for (const ring of rings) ring.cells = grid.lit(ring.limit);
    return { win: grid.win, fps: grid.fps, rings, field: grid.field };
  }

  /* -------------------------------------------- */
  /*  Draw                                        */
  /* -------------------------------------------- */

  /** @returns {PIXI.Container|null} */
  static #build(token, lens, look) {
    if (!canvas.grid.isSquare) return this.#buildSimple(token, lens, look);
    const result = lens === 'range' ? this.#computeRange(token, look)
      : lens === 'bands' ? this.#computeBands(token, look)
        : this.#computeMove(token, look);
    if (!result?.rings.length) return null;
    const { win, fps, rings, field } = result;
    const { W, H, ox, oy, fx, fy, fw, fh, size } = win;
    const toPx = (lines) => lines.map(({ pts, closed }) => ({ pts: pts.map(([x, y]) => [ox + x * size, oy + y * size]), closed }));
    const cx = ox + (fx + fw / 2) * size, cy = oy + (fy + fh / 2) * size;
    const half = Math.max(fw, fh) / 2;

    const pen = this.#pen(this.#colorFor(token), look, size);
    const byLimit = [...rings].sort((a, b) => a.limit - b.limit);
    if (look.fill > 0) {
      // Each square filled once, by the smallest ring holding it (dim rings at half opacity)
      const taken = new Uint8Array(W * H);
      for (const ring of byLimit) {
        const own = new Uint8Array(W * H);
        for (let c = 0; c < own.length; c++) if (ring.cells[c] && !taken[c]) { own[c] = 1; taken[c] = 1; }
        pen.fillCells(own, W, H, ox, oy, this.#fillAlpha(ring, look), ring.hinder);
      }
    }
    if (look.grid > 0) {
      // Feathered: full color at the token, fading linearly to 5% at the outermost limit. An edge takes the
      // dash of the smallest ring holding one of its two cells.
      const union = new Uint8Array(W * H);
      for (const ring of rings) for (let c = 0; c < union.length; c++) if (ring.cells[c]) union[c] = 1;
      const ringOf = (i) => (i < 0 ? null : byLimit.find((r) => r.cells[i]) ?? null);
      const metric = this.#metric(look);
      const maxFeet = byLimit[byLimit.length - 1].limit || fps;
      const fx1 = fx + fw, fy1 = fy + fh;
      const groups = new Map();
      for (const e of gridEdges(W, H, union)) {
        const ring = ringOf(e.a) ?? ringOf(e.b);
        const other = ringOf(e.b);
        const owner = ring && other && other.limit < ring.limit ? other : (ring ?? other);
        const mx = (e.x1 + e.x2) / 2, my = (e.y1 + e.y2) / 2;
        const gx = Math.max(0, fx - mx, mx - fx1), gy = Math.max(0, fy - my, my - fy1);
        const feet = metric(gx, gy) * fps;
        const alpha = 1 - 0.95 * Math.min(1, feet / maxFeet);
        const key = `${Math.round(alpha * 20)}|${owner?.dash || owner?.hinder ? 1 : 0}`;
        let list = groups.get(key);
        if (!list) groups.set(key, (list = []));
        list.push({ pts: [[ox + e.x1 * size, oy + e.y1 * size], [ox + e.x2 * size, oy + e.y2 * size]], closed: false });
      }
      for (const [key, lines] of groups) {
        const [a, dash] = key.split('|');
        pen.stroke(lines, 1.6, 0.6, dash === '1' ? [size * 0.18, size * 0.12] : null, (Number(a) / 20) * look.grid);
      }
    }
    if (look.outline) {
      for (const ring of rings) {
        // The outline always follows the path around walls and slow ground
        const lines = look.shape === 'round'
          ? toPx(isoLines(W, H, field, ring.limit + fps / 2))
          : toPx(contourLines(W, H, ring.cells));
        if (ring.hinder) pen.stroke(lines, 1.4, 0, [size * 0.16, size * 0.12], 0.85);
        else pen.stroke(lines, 2.2, 1, ring.dash ? [size * 0.3, size * 0.2] : null, ring.dim ? 0.6 : 1);
      }
    }
    if (look.more) {
      for (const ring of rings) {
        // The area is irregular (walls), so the pill sits on its own top edge, near the top-left corner
        const top = topRun(W, H, ring.cells);
        if (top) pen.label(ring.label, ox + top.x0 * size, ox + top.x1 * size, oy + top.y * size);
        else {
          const r = (ring.limit / fps + half) * size;
          pen.label(ring.label, cx, cx, cy - r);
        }
      }
    }
    return pen.container;
  }

  /** Gridless / hex: plain circles from the token center, no lit squares. */
  static #buildSimple(token, lens, look) {
    const d = token.document;
    const size = canvas.grid.size, dist = canvas.grid.distance || 5;
    const { width, height } = d.getSize();
    const c = token.center, half = Math.max(width, height) / 2;
    const rings = [];
    if (lens === 'move') {
      rings.push(...this.#moveRings(token));
      if (!rings.length) return null;
    } else if (lens === 'bands') {
      rings.push(...this.#bandRings());
    } else {
      const range = this.#rangeFor(token);
      if (!range) return null;
      const shown = Number.isFinite(range.feet) ? range.feet : MovementRules.bandFeet().near;
      if (range.thrownFeet > shown) rings.push({ limit: range.thrownFeet, dim: true, dash: true, label: game.i18n.format('VAGABOND.MoveRangeOverlay.Label.Thrown', { feet: range.thrownFeet }) });
      rings.push({ limit: shown, label: `${shown}'` });
      const close = MovementRules.bandFeet().close;
      if (range.hinderClose && shown > close) rings.push({ limit: close, hinder: true, label: game.i18n.format('VAGABOND.MoveRangeOverlay.Label.HinderedClose', { feet: close }) });
    }
    const pen = this.#pen(this.#colorFor(token), look, size);
    if (look.fill > 0) {
      let inner = 0;
      for (const ring of [...rings].sort((a, b) => a.limit - b.limit)) {
        const r = half + (ring.limit / dist) * size;
        pen.fillRing(c.x, c.y, r, inner, this.#fillAlpha(ring, look), ring.hinder);
        inner = r;
      }
    }
    for (const ring of rings) {
      const r = half + (ring.limit / dist) * size;
      const line = [circleLine(c.x, c.y, r)];
      if (ring.hinder) pen.stroke(line, 1.4, 0, [size * 0.16, size * 0.12], 0.85);
      else pen.stroke(line, 2.2, 1, ring.dash ? [size * 0.3, size * 0.2] : null, ring.dim ? 0.6 : 1);
      if (look.more) pen.label(ring.label, c.x, c.x, c.y - r);
    }
    return pen.container;
  }

  /** Fill alpha of a ring: Fill %, half for Rush / thrown, +10 points for the Hindered cross-hatch (user ruling 2026-11-13). */
  static #fillAlpha(ring, look) {
    if (look.fill <= 0) return 0;
    if (ring.hinder) return Math.min(1, look.fill + 0.1);
    return look.fill * (ring.dim ? 0.5 : 1);
  }

  /** Repeating white hatch tiles (tinted when drawn), kept for the session: single = in Range, cross = Hindered. */
  static #hatch = {};

  static #hatchTexture(cross = false) {
    const key = cross ? 'cross' : 'single';
    const cached = this.#hatch[key];
    if (cached && !cached.destroyed && cached.baseTexture && !cached.baseTexture.destroyed) return cached;
    const s = 32;
    const cv = document.createElement('canvas');
    cv.width = cv.height = s;
    const ctx = cv.getContext('2d');
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = s * (cross ? 0.11 : 0.16);
    for (const o of [-s, 0, s]) { ctx.beginPath(); ctx.moveTo(o, s); ctx.lineTo(o + s, 0); ctx.stroke(); }
    if (cross) for (const o of [-s, 0, s]) { ctx.beginPath(); ctx.moveTo(o, 0); ctx.lineTo(o + s, s); ctx.stroke(); }
    const tex = PIXI.Texture.from(cv);
    tex.baseTexture.wrapMode = PIXI.WRAP_MODES.REPEAT;
    this.#hatch[key] = tex;
    return tex;
  }

  /** Brighter tint of a color, same hue: lightness raised toward white, saturation kept. */
  static #brighter(color) {
    try {
      const [h, s, l] = foundry.utils.Color.from(color).hsl;
      return Number(foundry.utils.Color.fromHSL([h, s, Math.min(0.85, l + (1 - l) * 0.45)]));
    } catch { return color; }
  }

  /**
   * Neon pen: hatch fill under a blurred wide glow layer under a crisp core line, plus label pills on top.
   * Fill, glow and lines sit in one `art` layer composited over the map with the look's opacity
   * (one pass, so overlapping glow and line don't stack); labels stay outside it, plain and readable.
   * Widths are mockup pixels at a 45px square, scaled to the grid size.
   */
  static #pen(color, look, size) {
    const container = new PIXI.Container();
    container.eventMode = 'none';
    const art = new PIXI.Container();
    container.addChild(art);
    const unit = size / 45;
    const zoom = canvas?.stage?.scale?.x || 1;
    const glow = this.GLOW;
    const fillColor = this.#brighter(color);
    if (look.opacity < 1) {
      const filter = new PIXI.AlphaFilter(look.opacity);
      filter.resolution = canvas?.app?.renderer?.resolution ?? 1;
      // Padding (screen px) so the outer glow is not clipped at the layer bounds; rescaled in onZoom
      const base = 12 * unit;
      filter.padding = base * zoom;
      art.filters = [filter];
      container.vagabondFade = { filter, base };
    }
    // Hatch tile = a quarter square on the map
    const patternMatrix = new PIXI.Matrix().scale(size / 4 / 32, size / 4 / 32);
    const beginFill = (alpha, cross = false) => fillG.beginTextureFill({
      texture: this.#hatchTexture(cross), color: fillColor, alpha, matrix: patternMatrix,
    });
    const fillG = new PIXI.Graphics();
    art.addChild(fillG);
    const glowG = new PIXI.Graphics();
    const coreG = new PIXI.Graphics();
    const labels = new PIXI.Container();
    if (glow > 0) {
      // Blur strength is in screen pixels: scaled by the zoom (and again in onZoom) so it keeps its map size
      const base = Math.max(1, 5 * glow * unit);
      const blur = new PIXI.BlurFilter(base * zoom);
      blur.quality = 3;
      glowG.filters = [blur];
      art.addChild(glowG);
      container.vagabondGlow = { filter: blur, base, zoom };
    }
    art.addChild(coreG);
    container.addChild(labels);
    labels.alpha = Math.max(0.6, look.opacity);
    const cap = PIXI.LINE_CAP.ROUND, join = PIXI.LINE_JOIN.ROUND;
    return {
      container,
      /** Fill flagged cells of a W x H window (row runs merged); cross = Hindered cross-hatch. */
      fillCells(cells, W, H, ox, oy, alpha, cross = false) {
        if (alpha <= 0) return;
        beginFill(alpha, cross);
        for (let y = 0; y < H; y++) {
          let x = 0;
          while (x < W) {
            if (!cells[y * W + x]) { x++; continue; }
            const x0 = x;
            while (x < W && cells[y * W + x]) x++;
            fillG.drawRect(ox + x0 * size, oy + y * size, (x - x0) * size, size);
          }
        }
        fillG.endFill();
      },
      /** Fill a disc (inner = 0) or an annulus. */
      fillRing(x, y, r, inner, alpha, cross = false) {
        if (alpha <= 0) return;
        beginFill(alpha, cross).drawCircle(x, y, r);
        if (inner > 0) fillG.beginHole().drawCircle(x, y, inner).endHole();
        fillG.endFill();
      },
      /** @param {number} width mockup px  @param {number} glowK glow factor  @param {number[]|null} dash  @param {number} alpha */
      stroke(lines, width, glowK, dash, alpha) {
        const g = glow * glowK;
        if (g > 0) {
          glowG.lineStyle({ width: width * 3.5 * unit, color, alpha: Math.min(1, 0.45 * g * alpha), cap, join });
          strokeLines(glowG, lines, dash);
        }
        coreG.lineStyle({ width: Math.max(1, width * unit), color, alpha, cap, join });
        strokeLines(coreG, lines, dash);
      },
      /** Pill on y, near the left of the [x0, x1] span (centered on it when the span is too short). */
      label(text, x0, x1, y) {
        const style = CONFIG.canvasTextStyle.clone();
        style.fontSize = Math.max(12, Math.round(size * 0.26));
        style.fill = 0xf1f3f5;
        style.fontFamily = 'Signika, sans-serif';
        const t = new foundry.canvas.containers.PreciseText(text, style);
        t.anchor.set(0.5);
        const w = t.width + size * 0.24, h = t.height + size * 0.06;
        const inset = size * 0.25;
        const x = x1 - x0 >= w + 2 * inset ? x0 + inset + w / 2 : (x0 + x1) / 2;
        const bg = new PIXI.Graphics();
        bg.lineStyle({ width: Math.max(1, 1.5 * unit), color, alpha: 1 });
        bg.beginFill(0x0a0c0f, 0.9).drawRoundedRect(x - w / 2, y - h / 2, w, h, h / 2).endFill();
        t.position.set(x, y);
        labels.addChild(bg, t);
      },
    };
  }
}
