/**
 * TypeDataModel for the `base` ActiveEffect type.
 *
 * Extends Foundry's ActiveEffectTypeDataModel (which owns `system.changes`) and supplies
 * `isSuppressed`, the v14 hook Foundry consults (`ActiveEffect#isSuppressed` →
 * `system.isSuppressed ?? duration.expired`) to decide whether an effect applies.
 *
 * Vagabond's `flags.vagabond.applicationMode`:
 *  - `permanent`     always applies
 *  - `when-equipped` applies only while the parent item is equipped (any hand state or 'worn')
 *  - `on-use`        never applies passively — applied manually per roll (Actor#getRollDataWithItemEffects)
 *  - `drink`         never applies from the item: using a Potion / Consumable copies it onto the drinker (PotionHelper)
 *  - `self`          changes its own item, never the bearer (`transfer: false`, VagabondItem#_applySelfEffects)
 *
 *
 * Independent of applicationMode, `flags.vagabond.minLevel` (number) suppresses the effect
 * while the owning actor's Level is lower — a level-gated class feature rides on ONE effect
 * (e.g. Barbarian Rip and Tear at 4+) and stays listed/dimmed until it unlocks.
 *
 * Returning `undefined` (not `false`) when nothing suppresses lets Foundry fall back to its
 * own expiry check, so expired temporary effects are still suppressed.
 */
export default class VagabondActiveEffectData extends foundry.data.ActiveEffectTypeDataModel {

  /**
   * Why this effect is suppressed by Vagabond logic, or null when it is not.
   * Used by the sheet to render a badge; `isSuppressed` derives from it.
   * @returns {'onUse'|'unequipped'|'unbound'|'level'|null}
   */
  get suppressionReason() {
    const effect = this.parent;
    const item = effect?.parent;

    // Relic bond gate (docs/crafting-plan.md §4.5): independent of applicationMode —
    // a permanent power effect is still suppressed while its Bound-requiring host
    // isn't bound to the wielder. Only meaningful on an actor-embedded item.
    if (item?.documentName === 'Item' && item.system?.relic?.requiresBond) {
      const actor = item.actor;
      const boundTo = item.system.relic.boundTo || '';
      if (actor && boundTo !== actor.uuid) {
        let bondSuppression = true;
        try {
          bondSuppression = game.settings.get('vagabond', 'craftingConfig')?.relics?.bondSuppression ?? true;
        } catch { /* setting not registered yet (very early load) — default stays true */ }
        if (bondSuppression) return 'unbound';
      }
    }

    // Level gate (class features): needs an owning actor to read the Level from
    const minLevel = Number(effect?.flags?.vagabond?.minLevel) || 0;
    if (minLevel > 0) {
      const owner = item?.documentName === 'Item' ? item.actor : (effect?.parent?.documentName === 'Actor' ? effect.parent : null);
      const level = owner?.system?.attributes?.level?.value;
      if (level !== undefined && level < minLevel) return 'level';
    }

    const mode = effect?.flags?.vagabond?.applicationMode ?? 'permanent';

    if (mode === 'on-use' || mode === 'drink') return 'onUse';

    if (mode === 'when-equipped') {
      const item = effect.parent;
      // Effects directly on an Actor have no equip state to check
      if (item?.documentName !== 'Item') return null;
      // system.equipped is a derived mirror of equipmentState (equipment only).
      // Items without the field (perks, classes…) are treated as always-on.
      const equipped = item.system?.equipped;
      if (equipped === undefined || equipped === null) return null;
      return equipped === true ? null : 'unequipped';
    }

    return null;
  }

  /** @override */
  get isSuppressed() {
    return this.suppressionReason ? true : undefined;
  }
}
