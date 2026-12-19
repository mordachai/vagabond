import { MovementRules } from './movement-rules.mjs';
import { SkipMoveHelper } from './skip-move-helper.mjs';

/**
 * Rush Action (Alpha 5 Move p.12-13): "Gain bonus Speed this Turn equal to your base Speed" (`MovementRules.rushFeet`:
 * the current Speed, bonuses and penalties included; publisher answer, user 2026-12-18); can't Rush at Fatigue 3+, while
 * Prone, or with full Inventory Slots (`MovementRules.rushBlockReasons`; Endless Stamina's
 * `system.rushIgnoresFatigue` lifts the Fatigue block).
 *
 * - Taking Rush = a temporary Active Effect named "Rush" (localized), no changes, identified by the flag
 *   `flags.vagabond.rush` (never by name; not a status). Switching it off in the effect list = not Rushing.
 * - It ends with the Turn, at the same choke points that reset movement (`MovementBudget`): any Combat turn
 *   change (every combatant), a repeated activation (`VagabondCombat#nextTurn`), Combat start / end, the GM
 *   reset tool (New Round / Next Scene / Next Shift) and a Scene mode change. No Combat required.
 * - Allowed in every Scene mode; it changes the budget only in Encounter (`MovementBudget.budget`): Rushing =
 *   + base Speed; not Rushing = the same unless world setting `enforceRushAction` is on (default off).
 * - Entry points share `ActorActions._onToggleRush`: character sheet Speed label, NPC sheet Speed label,
 *   character / NPC HUD Speed, Foundry token HUD button, keybinding `toggleRush` (unbound), API
 *   `game.vagabond.rush`. No chat card (the lit Speed label / overlay is the feedback; user ruling 2026-11-14).
 */
export class RushHelper {
  static ICON = 'icons/skills/movement/figure-running-gray.webp';

  /** Rush effects on the actor (on or switched off). */
  static effectsOf(actor) {
    return actor?.effects?.filter((e) => e.getFlag?.('vagabond', 'rush')) ?? [];
  }

  /** @param {Actor} actor */
  static isRushing(actor) {
    return this.effectsOf(actor).some((e) => e.active);
  }

  /** World setting: only Speed until the Rush Action is taken (Encounter budget). */
  static enforced() {
    try { return game.settings.get('vagabond', 'enforceRushAction') === true; } catch { return false; }
  }

  /**
   * Take the Rush Action. Does nothing when the actor can't Rush (the Speed label shows why) or the user
   * doesn't own it.
   * @returns {Promise<boolean>} Rushing afterwards
   */
  static async take(actor) {
    if (!actor?.isOwner) return false;
    if (this.isRushing(actor)) return true;
    if (!MovementRules.canRush(actor)) return false;
    const off = this.effectsOf(actor)[0];
    if (off) {
      await off.update({ disabled: false });
      return true;
    }
    await actor.createEmbeddedDocuments('ActiveEffect', [{
      name: game.i18n.localize('VAGABOND.Rush.Name'),
      img: this.ICON,
      description: game.i18n.localize('VAGABOND.Rush.Description'),
      origin: actor.uuid,
      disabled: false,
      transfer: false,
      // v14 tokens only draw effects set to ALWAYS when they have no duration
      showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS,
      system: { changes: [] },
      flags: { vagabond: { rush: true } },
    }]);
    return true;
  }

  /** End the Rush (the Turn is over). */
  static async end(actor) {
    if (!actor || !(actor.isOwner || game.user.isGM)) return;
    const ids = this.effectsOf(actor).map((e) => e.id);
    if (!ids.length) return;
    try {
      await actor.deleteEmbeddedDocuments('ActiveEffect', ids);
    } catch (err) {
      // Another client ended it first (GM turn reset vs the owner's click)
      if (this.effectsOf(actor).length) throw err;
    }
  }

  /** @returns {Promise<boolean|void>} */
  static async toggle(actor) {
    return this.isRushing(actor) ? this.end(actor) : this.take(actor);
  }

  /** End Rush on several actors (each once; linked tokens share their actor). */
  static async endAll(actors) {
    const unique = new Map();
    for (const a of actors) if (a && this.effectsOf(a).length) unique.set(a.uuid, a);
    await Promise.all([...unique.values()].map((a) => this.end(a)));
  }

  /**
   * Sheet / HUD read of the Speed label.
   * @param {Actor} actor
   * @returns {{active: boolean, blocked: boolean, canToggle: boolean, feet: number, tip: string, hint: string, skipped: boolean}}
   *   active = Rushing; blocked = can't Rush (red, only while not Rushing); feet = the extra Move; tip = every
   *   block reason; hint = HTML tip body (click hint, or the block reasons, then a skipped Move);
   *   skipped = the Move was skipped this Turn (SkipMoveHelper; the label is struck through).
   */
  static info(actor) {
    const block = MovementRules.rushBlockInfo(actor);
    const active = this.isRushing(actor);
    const feet = MovementRules.rushFeet(actor);
    const blocked = !active && block.blocked;
    const canToggle = !!actor?.isOwner && !blocked && (active || feet > 0);
    const esc = foundry.utils.escapeHTML;
    const mouse = "<i class='fas fa-computer-mouse'></i>L: ";
    let hint;
    if (blocked) hint = esc(block.tip);
    else if (active) hint = `${esc(game.i18n.format('VAGABOND.Rush.Active', { feet }))}${canToggle ? ` &middot; ${mouse}${esc(game.i18n.localize('VAGABOND.Rush.End'))}` : ''}`;
    else hint = canToggle ? `${mouse}${esc(game.i18n.format('VAGABOND.Rush.Take', { feet }))}` : '';
    const skipped = SkipMoveHelper.isSkipped(actor);
    if (skipped) hint = [esc(game.i18n.localize('VAGABOND.SkipMove.Skipped')), hint].filter(Boolean).join(' &middot; ');
    return { active, blocked, canToggle, feet, tip: block.tip, hint, skipped };
  }

  /** Actors a keybinding / API call without an actor acts on: controlled tokens', else the user's character. */
  static targetActors() {
    const actors = (canvas?.tokens?.controlled ?? []).map((t) => t.actor).filter((a) => a?.isOwner);
    if (!actors.length && game.user.character) actors.push(game.user.character);
    return [...new Map(actors.map((a) => [a.uuid, a])).values()];
  }

  /** `game.vagabond.rush`: macros / modules. */
  static api = {
    isRushing: (actor) => RushHelper.isRushing(actor),
    canRush: (actor) => MovementRules.canRush(actor),
    take: (actor) => RushHelper.take(actor),
    end: (actor) => RushHelper.end(actor),
    toggle: (actor) => (actor ? RushHelper.toggle(actor) : Promise.all(RushHelper.targetActors().map((a) => RushHelper.toggle(a)))),
  };
}
