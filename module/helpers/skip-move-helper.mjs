import { NoticeChatCards } from './notice-chat-cards.mjs';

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
 * - Keeping the Move (`waive`, Rogue Agile Maneuver: "Once per Round during your Turn, you can use an Action or
 *   Ability that would skip your Move without skipping your Move"): AE-set `system.skipMoveWaivers` (times per
 *   Round, cleared by the Class Automation mode). `MovementBudget.skipMove` asks `waive` first; a use is counted
 *   in `flags.vagabond.skipMoveWaived = { key, n }`. In a started Combat only on the actor's own Turn, key = the
 *   Round; with no Combat (Encounter mode picked by the GM) there is no Turn to check and the GM reset tool (New
 *   Round) clears the count (`clearWaived`). A card says the Move was kept.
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

  /**
   * The started Combat the actor is in and whether it is the actor's Turn, or null with no such Combat.
   * Ids only, never `combatant.actor` (unlinked tokens).
   */
  static #combatOf(actor) {
    const combat = game.combats?.active;
    if (!combat?.started) return null;
    const mine = (c) => (actor.isToken ? c?.tokenId === actor.token?.id : c?.actorId === actor.id);
    if (!combat.combatants.some(mine)) return null;
    return { combat, myTurn: mine(combat.combatant) };
  }

  /**
   * An Ability would skip the Move: keep it instead when the actor has a waiver left this Round (Agile Maneuver).
   * @param {Actor} actor
   * @param {Item|null} [source]
   * @returns {Promise<boolean>} the Move was kept (do not skip it)
   */
  static async waive(actor, source = null) {
    const allowed = Math.trunc(Number(actor?.system?.skipMoveWaivers)) || 0;
    if (allowed <= 0 || !actor.isOwner) return false;
    const inCombat = this.#combatOf(actor);
    if (inCombat && !inCombat.myTurn) return false;
    const key = inCombat ? `${inCombat.combat.id}:${inCombat.combat.round}` : 'free';
    const used = actor.getFlag('vagabond', 'skipMoveWaived');
    const n = used?.key === key ? (Number(used.n) || 0) : 0;
    if (n >= allowed) return false;
    await actor.setFlag('vagabond', 'skipMoveWaived', { key, n: n + 1 });
    // Card title = the effect granting it (translated with the class), by change key — never by name
    const grant = actor.appliedEffects?.find((e) => e.system?.changes?.some((c) => c.key === 'system.skipMoveWaivers'));
    const data = { name: actor.name, source: source?.name ?? '' };
    await NoticeChatCards.featureCard(actor, {
      title: grant?.name ?? game.i18n.localize('VAGABOND.SkipMove.Waived.Title'),
      description: `<p>${game.i18n.format(source ? 'VAGABOND.SkipMove.Waived.Kept' : 'VAGABOND.SkipMove.Waived.KeptNoSource', data)}</p>`,
    });
    return true;
  }

  /** GM reset tool (New Round with no Combat): the waivers count again. */
  static async clearWaived(actors) {
    const unique = new Map();
    for (const a of actors) if (a?.getFlag?.('vagabond', 'skipMoveWaived')) unique.set(a.uuid, a);
    await Promise.all([...unique.values()].map((a) => a.unsetFlag('vagabond', 'skipMoveWaived')));
  }

  /** End it on several actors (each once; linked tokens share their actor). */
  static async endAll(actors) {
    const unique = new Map();
    for (const a of actors) if (a && this.effectsOf(a).length) unique.set(a.uuid, a);
    await Promise.all([...unique.values()].map((a) => this.end(a)));
  }
}
