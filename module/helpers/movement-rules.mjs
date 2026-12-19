/**
 * Book movement / attack-reach reads for an actor, shared by the Move / Range overlay (and later the movement
 * budget and the Rush Action). Read-only: nothing here writes documents.
 *
 * - Speed (Move p.12): characters `system.speed.base`; NPCs `system.speed`, or their typed Speed (Speed Types
 *   p.13: Fly / Swim / Climb / Cling, `system.speedByType` = `speedValues` after Slowed / zeroing / crawl) for
 *   the token's movement action (`moveAction`: the token's own pick, else Fly while the Flying status is on and
 *   it has the Fly type). A type without its own value moves at the base Speed.
 * - Rush (Alpha 5 p.12-13): "Gain bonus Speed this Turn equal to your base Speed" = `rushFeet` = the current
 *   Speed, bonuses and penalties included (publisher answer, user 2026-12-18: Speed 30 + Swiftness I = 35,
 *   Rushes to 70; Slowed 30 - 5 = 25, Rushes to 50). Not possible at Fatigue 3+ (unless `system.rushIgnoresFatigue`, Endless Stamina), while
 *   Prone, or with full Inventory Slots. Taking it = RushHelper.
 * - Weapon Range (p.76): Range = max Distance of an attack. Close 5', Near 30', Far beyond. Long doubles the
 *   Range; Thrown can reach Near, or Far with Hinder (a melee Thrown weapon keeps its melee Range too);
 *   Ranged weapons (weapon skill `ranged`) are Hindered at Close. A distance instead of a band (Breath Attack
 *   "15' Cone") = `system.rangeFeet`. NPC actions (p.14 "Melee Attack: Assumes Close unless indicated. Ranged
 *   Attack: Assumes Far unless indicated.") use their own `range` / `rangeFeet` when the statblock indicates one,
 *   else their linked weapon, else their attack type (melee / castClose = Close, ranged / castRanged = Far), plus
 *   their `properties` (Thrown, Long). The note text is never parsed (free, translated text).
 */
export class MovementRules {
  /** Feet per Distance band. Far is unlimited ("visible within the Scene"). */
  static bandFeet() {
    return {
      close: CONFIG.VAGABOND.closeRangeFeet ?? 5,
      near: CONFIG.VAGABOND.nearRangeFeet ?? 30,
      far: Infinity,
    };
  }

  /**
   * Movement action the overlay measures a token with: the token's own pick (token HUD), else Fly for an NPC
   * with the Fly Speed Type while it has the Flying status (`NpcFlying` sets it on fly-only NPCs), else the
   * core default.
   * @param {Token|TokenDocument} token
   * @returns {string}
   */
  static moveAction(token) {
    const doc = token?.document ?? token;
    if (!doc) return 'walk';
    if (doc._source?.movementAction) return doc.movementAction;
    const actor = doc.actor;
    const flying = actor?.statuses?.has(CONFIG.specialStatusEffects.FLY);
    if (flying && actor.type === 'npc' && (actor.system?.speedTypes ?? []).includes('fly')) return 'fly';
    return doc.movementAction ?? 'walk';
  }

  /** Core movement action -> NPC Speed Types that move that way (Cling is Climb that also works on ceilings). */
  static ACTION_SPEED_TYPES = { fly: ['fly'], swim: ['swim'], climb: ['climb', 'cling'] };

  /**
   * Speed in feet for one Move.
   * @param {Actor} actor
   * @param {string} [action]   Token movement action (core keys: walk, fly, climb, swim, burrow, …)
   * @returns {number}
   */
  static speedFeet(actor, action = 'walk') {
    const sys = actor?.system;
    if (!sys) return 0;
    if (actor.type === 'npc') {
      const base = Math.max(0, Number(sys.speed) || 0);
      const types = this.ACTION_SPEED_TYPES[action] ?? [];
      // "Speed: 15' (Fly 30')" flies 30'; a type with no value of its own ("60' (Fly)") moves at the base Speed
      const typed = types.map((t) => Number(sys.speedByType?.[t] ?? sys.speedValues?.[t]) || 0).filter((v) => v > 0);
      return typed.length ? Math.max(...typed) : base;
    }
    if (actor.type === 'character') {
      const s = sys.speed;
      return Math.max(0, Number(typeof s === 'object' ? s?.base : s) || 0);
    }
    return 0;
  }

  /**
   * Rush bonus Speed in feet (Alpha 5 "base Speed") = the current Speed for that movement action, after every
   * bonus and penalty (publisher answer, user 2026-12-18). The one place Rush distance is read.
   * @param {Actor} actor
   * @param {string} [action]   Token movement action (NPC typed Speeds)
   * @returns {number}
   */
  static rushFeet(actor, action = 'walk') {
    return this.speedFeet(actor, action);
  }

  /**
   * Why the actor can't Rush right now, or null when it can.
   * @param {Actor} actor
   * @returns {'fatigue'|'prone'|'slots'|null}
   */
  static rushBlockReason(actor) {
    return this.rushBlockReasons(actor)[0] ?? null;
  }

  /**
   * Every reason the actor can't Rush right now (empty when it can).
   * @param {Actor} actor
   * @returns {Array<'fatigue'|'prone'|'slots'>}
   */
  static rushBlockReasons(actor) {
    const sys = actor?.system;
    if (!sys) return [];
    const out = [];
    // Endless Stamina: "Fatigue doesn't prevent you from taking the Rush Action"
    if ((Number(sys.fatigue) || 0) >= 3 && sys.rushIgnoresFatigue !== true) out.push('fatigue');
    if (actor.statuses?.has('prone')) out.push('prone');
    const inv = sys.inventory;
    if (actor.type === 'character' && inv && Number.isFinite(inv.availableSlots) && inv.availableSlots <= 0) out.push('slots');
    return out;
  }

  /** @param {Actor} actor */
  static canRush(actor) {
    return this.rushBlockReasons(actor).length === 0;
  }

  /**
   * Sheet / HUD read of the Rush block (marks Speed): `tip` lists every reason, '' when the actor can Rush.
   * @param {Actor} actor
   * @returns {{blocked: boolean, tip: string}}
   */
  static rushBlockInfo(actor) {
    const reasons = this.rushBlockReasons(actor);
    return {
      blocked: reasons.length > 0,
      tip: reasons.map((r) => game.i18n.localize(`VAGABOND.Rush.Blocked.${r}`)).join(' · '),
    };
  }

  /**
   * Attack Range from equipped weapons (characters) or actions (NPCs). No weapon = Close (unarmed).
   * @param {Actor} actor
   * @returns {{feet: number, hinderClose: boolean, farHinder: boolean, meleeFeet: number}}
   *   feet = longest unhindered Range (Infinity = Far); hinderClose = every option is Hindered at Close;
   *   farHinder = Far is reachable only with Hinder (Thrown); meleeFeet = longest melee Range (Close band, Long
   *   included; 0 = none). Near / Far / thrown Ranges never count as melee.
   */
  static attackRange(actor) {
    const options = actor?.type === 'npc' ? this.#npcOptions(actor) : this.#weaponOptions(actor);
    if (!options.length) options.push({ feet: this.bandFeet().close, hinderClose: false, farHinder: false, melee: true });
    const feet = Math.max(...options.map((o) => Math.max(o.feet, o.thrownFeet ?? 0)));
    const farHinder = !Number.isFinite(feet) ? false : options.some((o) => o.farHinder);
    const hinderClose = options.every((o) => o.hinderClose);
    const melee = options.filter((o) => o.melee && !o.hinderClose).map((o) => o.feet);
    return { feet, hinderClose, farHinder, meleeFeet: melee.length ? Math.max(...melee) : 0 };
  }

  /**
   * One Range option for a weapon item. A melee weapon with Thrown has two Ranges: its melee Range (`feet`,
   * Close, or 10' with Long) and its thrown Range (`thrownFeet` = Near, Far with Hinder).
   * @returns {{feet: number, hinderClose: boolean, farHinder: boolean, thrownFeet: number|null, melee: boolean}}
   *   melee = the weapon's Range band is Close (a melee attack)
   */
  static weaponOption(item) {
    const bands = this.bandFeet();
    const band = item.system?.range in bands ? item.system.range : 'close';
    const customFeet = Number(item.system?.rangeFeet) || 0;
    return this.#rangeOption({
      band,
      customFeet,
      props: item.system?.properties ?? [],
      hinderClose: item.system?.weaponSkill === 'ranged',
      melee: band === 'close' && !(customFeet > 0),
    });
  }

  /**
   * Shared Range math for weapons and NPC actions: `customFeet` (> 0) beats the band, Long doubles it, Thrown
   * adds Near (Far with Hinder) when the Range is shorter.
   */
  static #rangeOption({ band, customFeet, props, hinderClose, melee }) {
    const bands = this.bandFeet();
    let feet = customFeet > 0 ? customFeet : bands[band];
    if (props.includes('Long') && Number.isFinite(feet)) feet *= 2;
    const thrown = props.includes('Thrown');
    const thrownFeet = thrown && feet < bands.near ? bands.near : null;
    return { feet, hinderClose, farHinder: thrown && Number.isFinite(thrownFeet ?? feet), thrownFeet, melee };
  }

  static #weaponOptions(actor) {
    if (!actor?.items) return [];
    return actor.items
      .filter((i) => i.type === 'equipment' && i.system?.equipmentType === 'weapon' && i.system?.equipped)
      .map((i) => this.weaponOption(i));
  }

  /**
   * One Range option for an NPC action. The action's own Range (`range` band / `rangeFeet`, set when the
   * statblock indicates one) wins; else its linked weapon's Range; else its attack type per the book (Melee /
   * Cast Close = Close, Ranged / Cast Ranged = Far). The action's `properties` (Thrown, Long) apply like a
   * weapon's (a linked weapon brings its own). Same shape as `weaponOption`.
   * @param {object} action   an entry of `actor.system.actions`
   */
  static npcActionOption(action) {
    const bands = this.bandFeet();
    const customFeet = Number(action?.rangeFeet) || 0;
    const ownBand = action?.range in bands ? action.range : null;
    const weapon = action?.weaponId ? fromUuidSync(action.weaponId) : null;
    if (!ownBand && !(customFeet > 0) && weapon?.system?.equipmentType === 'weapon') return this.weaponOption(weapon);
    const meleeType = !action?.attackType || action.attackType === 'melee';
    const closeType = meleeType || action.attackType === 'castClose';
    const band = ownBand ?? (closeType ? 'close' : 'far');
    const props = [...(action?.properties ?? []), ...(weapon?.system?.properties ?? [])];
    const option = this.#rangeOption({ band, customFeet, props, hinderClose: false, melee: false });
    option.melee = meleeType && option.feet < bands.near;
    return option;
  }

  static #npcOptions(actor) {
    return (actor.system?.actions ?? []).map((a) => this.npcActionOption(a));
  }
}
