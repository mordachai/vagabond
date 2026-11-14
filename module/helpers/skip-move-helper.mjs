/**
 * Skip your Move (book p.12): "Some Abilities allow you to skip your Move to use them. You can only skip your
 * Move if you are capable of using your Move and haven't already used it. Doing so does not use your Speed."
 *
 * - Skipping = a temporary Active Effect "Skipped Move" (localized), no changes, identified by the flag
 *   `flags.vagabond.skipMove` (never by name; not a status); `origin` = the Ability that skipped it. Switching
 *   it off in the effect list = the Move is back (manual-first undo).
 * - It ends with the Turn, at the same choke points as the Rush Action (`MovementBudget` resets: Combat turn
 *   change / start / end, repeated activation, GM reset tool, Scene mode change).
 * - The Encounter budget reads it (`MovementBudget.budget`): no Move this Turn; only a Rush actually taken still
 *   moves the token (user ruling 2026-11-14: skipping the Move means not moving that Turn).
 * - Who skips: `MovementBudget.skipMove` (feature action buttons / weapons with `skipsMove`), which checks the
 *   book's "haven't already used it" first. This module only owns the effect.
 */
export class SkipMoveHelper {
  static ICON = 'icons/svg/anchor.svg';

  /** Skipped-Move effects on the actor (on or switched off). */
  static effectsOf(actor) {
    return actor?.effects?.filter((e) => e.getFlag?.('vagabond', 'skipMove')) ?? [];
  }

  /** @param {Actor} actor */
  static isSkipped(actor) {
    return this.effectsOf(actor).some((e) => e.active);
  }

  /**
   * Skip the Move this Turn (idempotent).
   * @param {Actor} actor
   * @param {Item|null} [source]  the Ability that skipped it (effect origin + tip)
   */
  static async skip(actor, source = null) {
    if (!actor?.isOwner || this.isSkipped(actor)) return;
    const off = this.effectsOf(actor)[0];
    if (off) {
      await off.update({ disabled: false, origin: source?.uuid ?? off.origin });
      return;
    }
    await actor.createEmbeddedDocuments('ActiveEffect', [{
      name: game.i18n.localize('VAGABOND.SkipMove.Name'),
      img: this.ICON,
      description: game.i18n.localize('VAGABOND.SkipMove.Description'),
      origin: source?.uuid ?? actor.uuid,
      disabled: false,
      transfer: false,
      // v14 tokens only draw effects set to ALWAYS when they have no duration
      showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS,
      system: { changes: [] },
      flags: { vagabond: { skipMove: true } },
    }]);
  }

  /** The Turn is over: the Move comes back. */
  static async end(actor) {
    if (!actor || !(actor.isOwner || game.user.isGM)) return;
    const ids = this.effectsOf(actor).map((e) => e.id);
    if (!ids.length) return;
    try {
      await actor.deleteEmbeddedDocuments('ActiveEffect', ids);
    } catch (err) {
      // Another client ended it first (GM turn reset vs the owner switching it off)
      if (this.effectsOf(actor).length) throw err;
    }
  }

  /** End it on several actors (each once; linked tokens share their actor). */
  static async endAll(actors) {
    const unique = new Map();
    for (const a of actors) if (a && this.effectsOf(a).length) unique.set(a.uuid, a);
    await Promise.all([...unique.values()].map((a) => this.end(a)));
  }
}
