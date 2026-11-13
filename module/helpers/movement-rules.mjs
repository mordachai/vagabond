/**
 * Book movement / attack-reach reads for an actor, shared by the Move / Range overlay (and later the movement
 * budget and the Rush Action). Read-only: nothing here writes documents.
 *
 * - Speed (Move p.12): characters `system.speed.base`; NPCs `system.speed`, or the `speedValues` entry
 *   matching the token's movement action (fly, climb, …) when it has one.
 * - Rush (p.12-13): "extra Move this Turn equal to your Speed"; not possible at Fatigue 3+, while Prone,
 *   or with full Inventory Slots.
 * - Weapon Range (p.76): Range = max Distance of an attack. Close 5', Near 30', Far beyond. Long doubles the
 *   Range; Thrown can reach Near, or Far with Hinder (a melee Thrown weapon keeps its melee Range too);
 *   Ranged weapons (weapon skill `ranged`) are Hindered at Close. NPC actions use their linked weapon, else their attack type (melee / castClose = Close, else Far).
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
   * Speed in feet for one Move.
   * @param {Actor} actor
   * @param {string} [action]   Token movement action (core keys: walk, fly, climb, swim, burrow, …)
   * @returns {number}
   */
  static speedFeet(actor, action = 'walk') {
    const sys = actor?.system;
    if (!sys) return 0;
    if (actor.type === 'npc') {
      const typed = Number(sys.speedValues?.[action]);
      if (action !== 'walk' && typed > 0) return typed;
      return Math.max(0, Number(sys.speed) || 0);
    }
    if (actor.type === 'character') {
      const s = sys.speed;
      return Math.max(0, Number(typeof s === 'object' ? s?.base : s) || 0);
    }
    return 0;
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
    if ((Number(sys.fatigue) || 0) >= 3) out.push('fatigue');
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
    const props = item.system?.properties ?? [];
    const band = item.system?.range in bands ? item.system.range : 'close';
    let feet = bands[band];
    if (props.includes('Long') && Number.isFinite(feet)) feet *= 2;
    const thrown = props.includes('Thrown');
    const thrownFeet = thrown && feet < bands.near ? bands.near : null;
    return {
      feet,
      hinderClose: item.system?.weaponSkill === 'ranged',
      farHinder: thrown && Number.isFinite(thrownFeet ?? feet),
      thrownFeet,
      melee: band === 'close',
    };
  }

  static #weaponOptions(actor) {
    if (!actor?.items) return [];
    return actor.items
      .filter((i) => i.type === 'equipment' && i.system?.equipmentType === 'weapon' && i.system?.equipped)
      .map((i) => this.weaponOption(i));
  }

  static #npcOptions(actor) {
    const bands = this.bandFeet();
    const out = [];
    for (const action of actor.system?.actions ?? []) {
      const weapon = action.weaponId ? fromUuidSync(action.weaponId) : null;
      if (weapon?.system?.equipmentType === 'weapon') { out.push(this.weaponOption(weapon)); continue; }
      const close = !action.attackType || action.attackType === 'melee' || action.attackType === 'castClose';
      out.push({ feet: close ? bands.close : bands.far, hinderClose: false, farHinder: false, melee: close });
    }
    return out;
  }
}
