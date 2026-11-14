import { MoveRangeOverlay } from './move-range-overlay.mjs';
import { MovementBudget } from '../helpers/movement-budget.mjs';

/**
 * System Token placeable (`CONFIG.Token.objectClass`, set in `init` before modules wrap or patch it).
 * Drag start / end feed the Move overlay; `constrainMovementPath` cuts player movement at the movement budget.
 * Keep overrides thin and always call super: modules (Isometric Perspective mixin, Bar Brawl / Item Piles
 * prototype patches) build on this class.
 */
export class VagabondToken extends foundry.canvas.placeables.Token {
  /** @inheritDoc */
  _initializeDragLeft(event) {
    super._initializeDragLeft(event);
    try {
      const clones = event.interactionData?.clones ?? [];
      MoveRangeOverlay.onDragStart(clones.map((c) => c._original).filter(Boolean));
    } catch (err) {
      console.error('Vagabond | Move overlay drag start failed', err);
    }
  }

  /** @inheritDoc */
  _finalizeDragLeft(event) {
    try { MoveRangeOverlay.onDragEnd(); } catch (err) { console.error('Vagabond | Move overlay drag end failed', err); }
    super._finalizeDragLeft(event);
  }

  /**
   * The cut (MovementBudget.cutFor): a player's movement stops where the budget runs out. Core measures the
   * history + the path against `maxCost` and drops the first waypoint past it, so the path is first split into
   * one intermediate waypoint per grid space (the token stops at the last space it can pay for, not at the
   * previous explicit waypoint). Every caller goes through here: the drag preview (`findMovementPath`, core
   * then draws the rest dashed as unreachable) and the movement update itself (drop, keyboard, API).
   * @inheritDoc
   */
  constrainMovementPath(waypoints, options = {}) {
    let limit = null;
    try { limit = options.ignoreCost ? null : MovementBudget.cutFor(this.document); } catch (err) {
      console.error('Vagabond | Movement budget failed', err);
    }
    if (limit === null || !waypoints.length) return super.constrainMovementPath(waypoints, options);
    // The drag preview passes no history: measure against the recorded one, like the update does
    const history = options.history ?? true;
    if (MovementBudget.countsDistance(this.document)) return this.#constrainByDistance(waypoints, options, history, limit);
    const maxCost = Math.min(limit, options.maxCost ?? Infinity);
    return super.constrainMovementPath(this.#perGridSpace(waypoints), { ...options, maxCost, history });
  }

  /**
   * Travel cut (MovementBudget.countsDistance): walls etc. by core, then the path stops at the exact point where
   * the distance left runs out, part-way into a space if need be (unsnapped; the next Shift goes on from there).
   * @returns {[object[], boolean]} like core: the path and whether it was constrained
   */
  #constrainByDistance(waypoints, options, history, limit) {
    const [path, constrained] = super.constrainMovementPath(waypoints, options);
    const doc = this.document;
    const grid = doc.parent?.grid;
    if (!grid || path.length < 2) return [path, constrained];
    const past = Array.isArray(history) ? history : (history ? doc.movementHistory : []);
    let left = limit - MovementBudget.pathDistance(doc, past);
    const out = [path[0]];
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i];
      const d = CONFIG.Token.movement?.actions?.[b.action]?.teleport ? 0 : MovementBudget.stepDistance(grid, a, b);
      if (d <= left + 1e-6) { out.push(b); left -= d; continue; }
      const t = Math.max(0, left) / d;
      const x = Math.round(a.x + (b.x - a.x) * t), y = Math.round(a.y + (b.y - a.y) * t);
      if (x !== a.x || y !== a.y) {
        out.push({
          ...b, x, y,
          elevation: a.elevation + ((b.elevation ?? a.elevation) - a.elevation) * t,
          terrain: b.terrain?.clone?.() ?? b.terrain ?? null,
          snapped: false, explicit: false, checkpoint: false, intermediate: false,
        });
      }
      // Like core: the last waypoint must not be intermediate
      const last = out.at(-1);
      if (last.intermediate) { last.intermediate = false; last.explicit = false; }
      return [out, true];
    }
    return [out, constrained];
  }

  /**
   * Waypoints with one intermediate waypoint per grid space in between (square / hex: the core direct path;
   * gridless: every grid size). Teleport segments and explicit waypoints are kept as they are.
   */
  #perGridSpace(waypoints) {
    const grid = canvas.grid;
    if (!grid || waypoints.length < 2) return waypoints;
    const out = [waypoints[0]];
    const src = this.document._source;
    // Missing (or undefined) coordinates carry over from the previous waypoint, like core does
    const at = (w, p) => ({ x: w.x ?? p.x, y: w.y ?? p.y, elevation: w.elevation ?? p.elevation, action: w.action ?? p.action });
    let prev = at(waypoints[0], { x: src.x, y: src.y, elevation: src.elevation, action: this.document.movementAction });
    for (let i = 1; i < waypoints.length; i++) {
      const next = at(waypoints[i], prev);
      const action = next.action;
      const teleport = CONFIG.Token.movement?.actions?.[action]?.teleport;
      const steps = teleport ? [] : this.#between(grid, prev, next);
      for (const { x, y, t } of steps) {
        out.push({
          ...waypoints[i],
          x, y,
          elevation: prev.elevation + ((next.elevation ?? prev.elevation) - prev.elevation) * t,
          terrain: waypoints[i].terrain?.clone?.() ?? waypoints[i].terrain ?? null,
          explicit: false, checkpoint: false, intermediate: true,
        });
      }
      out.push(waypoints[i]);
      prev = next;
    }
    return out;
  }

  /**
   * Token positions strictly between a and b, one per grid space crossed: `{x, y, t}` (t = fraction of the
   * segment, for elevation). On a grid each one keeps a's offset inside its space (snapped stays snapped).
   */
  #between(grid, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y;
    if (!dx && !dy) return [];
    if (grid.isGridless) {
      const n = Math.ceil(Math.hypot(dx, dy) / grid.size);
      if (n <= 1 || n > 1000) return [];
      return Array.from({ length: n - 1 }, (_, k) => {
        const t = (k + 1) / n;
        return { x: Math.round(a.x + dx * t), y: Math.round(a.y + dy * t), t };
      });
    }
    const from = grid.getOffset({ x: a.x + 1, y: a.y + 1 }), to = grid.getOffset({ x: b.x + 1, y: b.y + 1 });
    const path = grid.getDirectPath([from, to]);
    const n = path.length - 1;
    if (n <= 1 || n > 1000) return [];
    const origin = grid.getTopLeftPoint(from);
    const ox = a.x - origin.x, oy = a.y - origin.y;
    return path.slice(1, -1).map((offset, k) => {
      const p = grid.getTopLeftPoint(offset);
      return { x: Math.round(p.x + ox), y: Math.round(p.y + oy), t: (k + 1) / n };
    });
  }
}
