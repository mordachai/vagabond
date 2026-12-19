import { MovementRules } from './movement-rules.mjs';
import { PartySpeeds } from './party-speeds.mjs';
import { RushHelper } from './rush-helper.mjs';
import { SkipMoveHelper } from './skip-move-helper.mjs';

/**
 * Movement budget per Scene movement mode (book Move p.12-13, Crawl p.16, Travel p.17 / 21). Read by the Move
 * overlay (what is left), `VagabondToken#constrainMovementPath` (the cut) and `VagabondTokenDocument`
 * (recording movement history outside Combat).
 *
 * - Mode = Scene flag `flags.vagabond.movementMode` (GM, Token scene controls): `auto` (default) | `free` |
 *   `encounter` | `crawl` | `travel`. Auto = Encounter while a started Combat has a combatant on the Scene,
 *   Travel when the grid units are miles / km (`CONFIG.VAGABOND.travelGridUnits`), else Free. A running Combat
 *   overrides a Crawl / Travel pick too (Encounter until it ends); only Free stays Free.
 * - Budgets, in scene grid units: Encounter = Speed per Turn + Rush (base Speed, `MovementRules.rushFeet`): while Rushing
 *   (RushHelper), or while the actor can Rush when world setting `enforceRushAction` is off (default);
 *   Crawl = Crawl Speed per Scene; Travel = Travel Speed miles per Shift (party
 *   token: Navigator / Pace / Hazardous via PartySpeeds; km maps convert). Free = no budget.
 * - In an Encounter with a running Combat only its combatants have a budget (others move freely).
 * - Spent = core movement history cost (no storage of our own); Travel = the history's distance instead, so
 *   a token can stop part-way into a hex (`countsDistance`). Resets: the token's turn starts
 *   (`VagabondCombat`), Combat starts, the GM changes the mode, or the GM reset tool (New Round / Next Scene /
 *   Next Shift) clears every token on the Scene. Each of these also ends the Rush Action (RushHelper) and a
 *   skipped Move (SkipMoveHelper).
 * - Skip your Move (p.12, `moveState` / `skipMove`): an Ability with `skipsMove` (feature action, weapon) used in
 *   an Encounter spends the Turn's Move: no Speed left, only a Rush actually taken still moves the token. The
 *   Move counts as used once the token moved this Turn, skipped it, or has no Speed; the buttons dim then
 *   (still clickable, nothing skipped). Outside an Encounter nothing is tracked.
 * - The cut: world setting `cutPlayerMovement` (default on) cuts non-GM movement at the budget; the GM is
 *   never cut. Off = the overlay still shows what is left (manual-first).
 */
export class MovementBudget {
  static MODES = ['auto', 'free', 'encounter', 'crawl', 'travel'];

  /** Font Awesome icon per resolved mode (scene control). */
  static ICONS = {
    free: 'fa-solid fa-person-walking',
    encounter: 'fa-solid fa-swords',
    crawl: 'fa-solid fa-dungeon',
    travel: 'fa-solid fa-route',
  };

  /* -------------------------------------------- */
  /*  Mode                                        */
  /* -------------------------------------------- */

  /** The GM's pick for a Scene (`auto` when unset). */
  static storedMode(scene) {
    const mode = scene?.getFlag?.('vagabond', 'movementMode');
    return this.MODES.includes(mode) ? mode : 'auto';
  }

  /** A started Combat with a combatant on this Scene (encounters are unlinked from Scenes by default). */
  static runningCombat(scene) {
    if (!scene) return null;
    return game.combats?.find((c) => c.started && c.combatants.some((cb) => (cb.sceneId ?? cb.token?.parent?.id) === scene.id)) ?? null;
  }

  /** `mi` / `km` when the Scene's grid units name one of `CONFIG.VAGABOND.travelGridUnits`, else null. */
  static travelUnits(scene) {
    const raw = String(scene?.grid?.units ?? '');
    const units = raw.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim().replace(/\.$/, '');
    if (!units) return null;
    for (const [kind, list] of Object.entries(CONFIG.VAGABOND.travelGridUnits ?? {})) if (list.includes(units)) return kind;
    return null;
  }

  /**
   * Resolved mode of a Scene: `free` | `encounter` | `crawl` | `travel`. A running Combat on the Scene always
   * means Encounter (a fight in a Crawl is Speed per Turn), unless the GM picked Free; back to the pick when
   * it ends (core clears the combatants' history on Combat end).
   */
  static sceneMode(scene) {
    const stored = this.storedMode(scene);
    if (stored === 'auto') return this.autoMode(scene);
    if (stored !== 'free' && this.runningCombat(scene)) return 'encounter';
    return stored;
  }

  /** What Auto resolves to on a Scene right now. */
  static autoMode(scene) {
    if (this.runningCombat(scene)) return 'encounter';
    if (this.travelUnits(scene)) return 'travel';
    return 'free';
  }

  /** GM: set a Scene's mode; a new mode starts every token on it fresh. */
  static async setMode(scene, mode) {
    if (!game.user.isGM || !scene || !this.MODES.includes(mode)) return;
    const before = this.sceneMode(scene);
    await scene.setFlag('vagabond', 'movementMode', mode);
    if (this.sceneMode(scene) !== before) await this.reset(scene, { notify: false });
  }

  /* -------------------------------------------- */
  /*  Budget                                      */
  /* -------------------------------------------- */

  /**
   * The movement budget of a token, or null when it moves freely.
   * @param {TokenDocument} doc
   * @returns {{mode: string, speed: number, rush: number, limit: number, units: string, base?: number, skipped?: boolean}|null}
   *   speed = the main allowance (0 once the Move is skipped), rush = the extra Rush allowance (Encounter only),
   *   limit = speed + rush, all in scene grid units; units = the label after a number (`'` for feet);
   *   Encounter only: base = Speed, skipped = the Move was skipped this Turn.
   */
  static budget(doc) {
    const scene = doc?.parent;
    const actor = doc?.actor;
    if (!scene || !actor) return null;
    const mode = this.sceneMode(scene);
    if (mode === 'free') return null;
    if (mode === 'encounter') {
      const combat = this.runningCombat(scene);
      if (combat && !combat.combatants.some((c) => c.tokenId === doc.id)) return null;
      const base = this.#speedFeet(doc, actor);
      if (base === null) return null;
      // Rush taken = + Speed (Alpha 5 "base Speed" = current Speed, MovementRules.rushFeet); not taken = the same while it could be taken,
      // unless the world enforces the Action. A skipped Move leaves only a Rush actually taken.
      const rushing = RushHelper.isRushing(actor);
      const skipped = SkipMoveHelper.isSkipped(actor);
      const rushFeet = MovementRules.rushFeet(actor, MovementRules.moveAction(doc));
      const rush = base > 0 && (rushing || (!skipped && !RushHelper.enforced() && MovementRules.canRush(actor))) ? rushFeet : 0;
      const speed = skipped ? 0 : base;
      return { mode, speed, rush, limit: speed + rush, units: "'", base, skipped };
    }
    if (mode === 'crawl') {
      const crawl = this.#crawlFeet(doc, actor);
      if (crawl === null) return null;
      return { mode, speed: crawl, rush: 0, limit: crawl, units: "'" };
    }
    // Travel: miles per Shift, in the Scene's units (km maps convert; a feet map counts 5280' a mile)
    const miles = this.#travelMiles(actor);
    if (miles === null) return null;
    const kind = this.travelUnits(scene);
    const perMile = kind === 'km' ? (CONFIG.VAGABOND.kmPerMile ?? 1.609344) : (kind === 'mi' ? 1 : 5280);
    const limit = Math.round(miles * perMile * 100) / 100;
    const units = kind ? ` ${scene.grid.units}` : "'";
    return { mode, speed: limit, rush: 0, limit, units };
  }

  /** Speed (feet) for an Encounter Move: null = this actor type has no Speed. */
  static #speedFeet(doc, actor) {
    if (actor.type === 'character' || actor.type === 'npc') return MovementRules.speedFeet(actor, MovementRules.moveAction(doc));
    if (actor.type === 'party') return PartySpeeds.speeds(actor).speed || null;
    if (actor.type === 'construct') return Number(actor.system.speed) > 0 ? Number(actor.system.speed) : null;
    return null;
  }

  /** Crawl Speed (feet per Scene): Characters' derived Crawl, NPCs 3 x Speed, parties / constructs their Crawl. */
  static #crawlFeet(doc, actor) {
    if (actor.type === 'character') return Math.max(0, Number(actor.system.speed?.crawl) || 0);
    if (actor.type === 'npc') return MovementRules.speedFeet(actor, MovementRules.moveAction(doc)) * 3;
    if (actor.type === 'party') return PartySpeeds.speeds(actor).crawl || null;
    if (actor.type === 'construct') return Number(actor.system.crawl) > 0 ? Number(actor.system.crawl) : null;
    return null;
  }

  /** Travel miles per Shift: a party's (Navigator x Pace x Hazardous), else the actor's own Travel Speed. */
  static #travelMiles(actor) {
    if (actor.type === 'party') return PartySpeeds.travelMiles(actor) || null;
    if (actor.type === 'construct') return Number(actor.system.travel) > 0 ? Number(actor.system.travel) : null;
    if (actor.type === 'character' || actor.type === 'npc') return PartySpeeds.memberTravel(actor) ?? 0;
    return null;
  }

  /**
   * Travel counts real distance, not grid spaces (user ruling 2026-11-14): a party slower than one hex per
   * Shift (Slow Pace, a Navigator under 30') stops part-way into the hex and goes on from there next Shift.
   * Core cost counts whole spaces (a move inside a hex costs 0, entering one costs a full hex), so Travel
   * measures the straight-line grid distance of each step instead (no Region terrain cost; teleports count 0).
   */
  static countsDistance(doc) {
    return this.sceneMode(doc?.parent) === 'travel';
  }

  /** Grid distance (scene units) between two token positions; fractional inside a space. */
  static stepDistance(grid, a, b) {
    if (!grid || (a.x === b.x && a.y === b.y)) return 0;
    return grid.measurePath([{ x: a.x, y: a.y }, { x: b.x, y: b.y }]).distance;
  }

  /** Distance along waypoints (history or a path), teleport steps excluded. */
  static pathDistance(doc, waypoints) {
    const grid = doc?.parent?.grid;
    let total = 0, prev = null;
    for (const w of waypoints ?? []) {
      const p = { x: w.x ?? prev?.x, y: w.y ?? prev?.y };
      if (prev && !CONFIG.Token.movement?.actions?.[w.action]?.teleport) total += this.stepDistance(grid, prev, p);
      prev = p;
    }
    return total;
  }

  /** Movement spent since the last reset (core movement history cost; Travel: distance), scene units. */
  static spent(doc) {
    const history = doc?.movementHistory ?? [];
    if (!history.length) return 0;
    try {
      if (this.countsDistance(doc)) return this.pathDistance(doc, history);
      const cost = doc.measureMovementPath(history).cost;
      return Number.isFinite(cost) ? Math.max(0, cost) : Infinity;
    } catch { return 0; }
  }

  /**
   * What is left of a token's budget, or null when it moves freely.
   * @returns {{mode, units, spent: number, speedLeft: number, rushLeft: number, left: number, budget: object}|null}
   *   speedLeft = what is left of the main allowance, left = everything left (Rush included)
   */
  static remaining(doc) {
    const budget = this.budget(doc);
    if (!budget) return null;
    const spent = this.spent(doc);
    const round = (v) => Math.max(0, Math.round(v * 100) / 100);
    return {
      mode: budget.mode, units: budget.units, spent, budget,
      speedLeft: round(budget.speed - spent),
      rushLeft: round(budget.limit - Math.max(spent, budget.speed)),
      left: round(budget.limit - spent),
    };
  }

  /** Record movement history for this token (outside Combat too) because its Scene mode budgets it. */
  static records(doc) {
    return !!this.budget(doc);
  }

  /**
   * Max total movement cost (history included) this client may move the token to, or null for no cut.
   * The GM is never cut; world setting `cutPlayerMovement` off = no cut.
   */
  static cutFor(doc) {
    if (game.user.isGM) return null;
    let cut = true;
    try { cut = game.settings.get('vagabond', 'cutPlayerMovement') !== false; } catch { /* not registered yet */ }
    if (!cut) return null;
    return this.budget(doc)?.limit ?? null;
  }

  /* -------------------------------------------- */
  /*  Skip your Move                              */
  /* -------------------------------------------- */

  /** The actor's token with an Encounter budget (current Scene first), or null. */
  static encounterToken(actor) {
    if (!actor) return null;
    const docs = actor.isToken && actor.token ? [actor.token] : (actor.getActiveTokens?.(false, true) ?? []);
    docs.sort((a, b) => (b.parent?.id === canvas?.scene?.id) - (a.parent?.id === canvas?.scene?.id));
    return docs.find((d) => this.budget(d)?.mode === 'encounter') ?? null;
  }

  /**
   * The Turn's Move for the skip-Move buttons, or null when no Encounter budgets the actor (never dimmed then).
   * @param {Actor} actor
   * @returns {{used: boolean, skipped: boolean, tip: string}|null}  used = can't skip it any more (moved this
   *   Turn, skipped it, or no Speed: book p.12); tip = why, for the button tooltip ('' while it is free)
   */
  static moveState(actor) {
    const doc = this.encounterToken(actor);
    const left = doc && this.remaining(doc);
    if (!left) return null;
    const { skipped, base } = left.budget;
    const key = skipped ? 'Skipped' : (left.spent > 0 ? 'Moved' : (base > 0 ? '' : 'NoSpeed'));
    return { used: !!key, skipped: !!skipped, tip: key ? game.i18n.localize(`VAGABOND.SkipMove.Used.${key}`) : '' };
  }

  /**
   * An Ability that skips the Move was used: in an Encounter, spend the Turn's Move unless it is already used
   * (then the Ability took the Action, nothing changes). Never blocks the Ability (manual-first).
   * @param {Actor} actor
   * @param {Item|null} [source]
   * @returns {Promise<boolean>} the Move was skipped now
   */
  static async skipMove(actor, source = null) {
    const state = this.moveState(actor);
    if (!state || state.used || !actor.isOwner) return false;
    // Agile Maneuver: once per Round on your Turn the Ability keeps the Move
    if (await SkipMoveHelper.waive(actor, source)) return false;
    await SkipMoveHelper.skip(actor, source);
    return true;
  }

  /* -------------------------------------------- */
  /*  Reset                                       */
  /* -------------------------------------------- */

  /** Label of the GM reset tool for a resolved mode (New Round / Next Scene / Next Shift). */
  static resetLabel(mode) {
    const key = { crawl: 'NextScene', travel: 'NextShift' }[mode] ?? 'NewRound';
    return game.i18n.localize(`VAGABOND.MovementMode.Reset.${key}`);
  }

  /** GM: clear the movement history of every token on the Scene (fresh budgets), end every Rush / skipped Move. */
  static async reset(scene = canvas?.scene, { notify = true } = {}) {
    if (!game.user.isGM || !scene) return;
    const ids = scene.tokens.filter((t) => t._source._movementHistory?.length).map((t) => ({ _id: t.id }));
    if (ids.length) await scene.updateEmbeddedDocuments('Token', ids, { diff: false, noHook: true, _clearMovementHistory: true });
    const actors = scene.tokens.map((t) => t.actor);
    await this.#endTurnEffects(actors);
    // No Combat: New Round = Agile Maneuver counts again (in a Combat its count is keyed to the Round)
    await SkipMoveHelper.clearWaived(actors);
    if (notify) ui.notifications.info(game.i18n.format('VAGABOND.MovementMode.Reset.Done', { label: this.resetLabel(this.sceneMode(scene)) }));
  }

  /** Active GM: a combatant's turn starts -> its token moves fresh, its last Turn's Rush / skipped Move is over. */
  static async resetCombatant(combatant) {
    if (!combatant) return;
    await this.#endTurnEffects([combatant.actor]);
    if (combatant.token?._source?._movementHistory?.length) await combatant.token.clearMovementHistory();
  }

  /** Active GM: a Combat turn changed, started or ended -> Rush / skipped Move (one Turn) end for every combatant. */
  static async endCombatTurn(combat) {
    await this.#endTurnEffects((combat?.combatants ?? []).map((c) => c.actor));
  }

  /** What lasts one Turn: the Rush Action and a skipped Move. */
  static async #endTurnEffects(actors) {
    await Promise.all([RushHelper.endAll(actors), SkipMoveHelper.endAll(actors)]);
  }
}
