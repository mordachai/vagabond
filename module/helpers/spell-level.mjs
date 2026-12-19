/**
 * Spell Level — "Upcast: Your Level for the Cast increases by 1 per Mana spent to upcast." and "Crit: Your Level
 * for the Cast is doubled." (Alpha 5: Adhere, Beast, Hold, Kinesis, Polymorph, Raise, Sleep).
 *
 * The upcast Mana is the Cast's dice-scaling dice past the first (`system.usesDiceScaling`, label "Level": each
 * die past the first costs 1 Mana), read from the macro scope `spellDamageDice` or the Cast state `damageDice`.
 * A Crit doubles the Level after the upcast when the Spell has `system.critDoublesLevel`.
 * Rank = HD for an NPC, Level for anyone else (the same rank the Spells compare Targets by). Dependency-free.
 */
export class SpellLevel {

  /** HD of an NPC, Level of anyone else. */
  static rankOf(actor) {
    if (!actor) return 0;
    if (actor.type === 'npc') return Number(actor.system?.hd) || 0;
    return Number(actor.system?.attributes?.level?.value) || 0;
  }

  /** Mana spent to upcast: the dice-scaling dice past the first (0 with no dice). */
  static upcast(dice) {
    return Math.max(0, (Number(dice) || 1) - 1);
  }

  /**
   * The caster's Level for this Cast.
   * @param {Actor} caster
   * @param {Item|null} spell
   * @param {{dice?: number, isCritical?: boolean}} [cast]
   * @returns {number}
   */
  static castLevel(caster, spell, { dice = 1, isCritical = false } = {}) {
    const level = this.rankOf(caster) + this.upcast(dice);
    return isCritical && spell?.system?.critDoublesLevel ? level * 2 : level;
  }

  /** `castLevel` from a hit-macro scope (`actor`, `item`, `spellDamageDice`, `isCritical`). */
  static fromScope(scope, base = null) {
    const caster = scope?.actor ?? null;
    const spell = scope?.item?.type === 'spell' ? scope.item : null;
    const dice = scope?.spellDamageDice;
    const level = (base ?? this.rankOf(caster)) + this.upcast(dice);
    return scope?.isCritical && spell?.system?.critDoublesLevel ? level * 2 : level;
  }
}
