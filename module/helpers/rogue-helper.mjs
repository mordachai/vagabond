import { combatRollData } from './rule-rolldata.mjs';
import { NoticeChatCards } from './notice-chat-cards.mjs';
import { buildMacroButtonHTML } from './item-macro.mjs';
import { classFeatureText } from './feature-text.mjs';
import { TargetHelper } from './target-helper.mjs';

/**
 * Rogue — Sneak Attack, Lethal Weapon, Knack (optional automation). Alpha 5.
 *
 * Sneak Attack: "The first time each Turn that you hit a Favored attack with a Finesse, Keen, or Ranged
 * Weapon, it deals extra damage [...] d4s [...] The attack also ignores an amount of Armor equal to this
 * number of extra dice."
 *   - `system.sneakAttackDice`     number of extra d4s (the class's "Sneak Attack" effect — always on)
 *   - `system.sneakAttackExplode`  > 0 → Lethal Weapon (10th): "When your Sneak Attack applies to an attack,
 *                                  all of the damage dice can Explode" — sets `d.explodeAll` on that damage
 *                                  roll (pipeline step 9: every die, weapon dice too, Explodes on its highest
 *                                  face).
 *   - `system.lethalWeaponTrigger` the "Lethal Weapon: Auto" effect (switchable): killing an Enemy posts a card
 *                                  with "Spend 1 Luck: take an Action" (`system:rogue.lethalAction`). Moving with
 *                                  Evasive is not detected: the same button sits on the class feature.
 *   - `system.sneakAttackTrigger`  the "Sneak Attack: Auto" effect (switchable; cleared by the world Class
 *                                  Automation mode). Without it nothing happens by itself — roll the dice by hand.
 * Flow: a qualifying hit (`vagabond.postD20Roll`) arms a pending Sneak Attack for that weapon; the next
 * damage roll of that weapon (`vagabond.preDamageRoll`) gets the extra dice, and the attacker remembers the
 * Armor to ignore (`flags.vagabond.sneakIgnore`) until their next weapon attack, applied when the damage
 * lands (`vagabond.calculateFinalDamage`). One Sneak Attack per Turn inside a started Combat (with no Combat
 * there are no Turns to count, so every qualifying hit counts).
 *
 * Knack: `system.critLuckBonus` extra Luck whenever you Crit (the class's "Knack" effect). The Breather /
 * Rest Luck is played by hand.
 *
 * Agile Maneuver (6th) is not here: `system.skipMoveWaivers` is read by `MovementBudget.skipMove` →
 * `SkipMoveHelper.waive` (generic: once per Round on your Turn, a skip-Move Ability keeps the Move).
 *
 * Imported by vagabond.mjs only (hooks).
 */
export class RogueHelper {
  /** Armed Sneak Attacks waiting for their damage roll: key `${actorId}:${itemId}` → { dice, at } */
  static #pending = new Map();
  static #PENDING_MS = 10 * 60 * 1000;

  static #L(key, data = {}) {
    return game.i18n.format(`VAGABOND.SneakAttack.${key}`, data);
  }

  /** A stable id for "this Turn" of the started Combat the actor is in; null with no Combat. */
  static #turnKey(actor) {
    const combat = game.combats?.active;
    if (!combat?.started || combatRollData(actor).active !== 1) return null;
    return `${combat.id}:${combat.round}:${combat.turn}`;
  }

  /** Does this weapon attack qualify for Sneak Attack (Finesse, Keen or Ranged Weapon)? */
  static #qualifies(ctx) {
    const keen = ctx.item?.system?.properties?.includes('Keen');
    return keen || ['finesse', 'ranged'].includes(ctx.rollKey);
  }

  /** `vagabond.postD20Roll`: arm Sneak Attack on a qualifying hit; Knack's Luck on any Crit. */
  static async onRoll(ctx) {
    const actor = ctx?.actor;
    if (actor?.type !== 'character') return;

    // Knack — extra Luck on a Crit (any d20 roll)
    const luckBonus = Number(actor.system.critLuckBonus) || 0;
    if (luckBonus > 0 && ctx.isCritical && actor.isOwner) await this.#knack(actor, luckBonus);

    if (ctx.rollType !== 'weapon' || !ctx.item) return;

    // A new weapon attack ends the previous attack's Armor-ignoring
    if (actor.isOwner && actor.getFlag('vagabond', 'sneakIgnore')) await actor.unsetFlag('vagabond', 'sneakIgnore');

    const dice = Math.trunc(Number(actor.system.sneakAttackDice)) || 0;
    if (!actor.system.sneakAttackTrigger || dice <= 0 || !actor.isOwner) return;
    if (!ctx.isSuccess || ctx.favorHinder !== 'favor' || !this.#qualifies(ctx)) return;

    const turn = this.#turnKey(actor);
    if (turn && actor.getFlag('vagabond', 'sneakTurn') === turn) return;
    this.#pending.set(`${actor.id}:${ctx.item.id}`, { dice, at: Date.now() });
  }

  /** `vagabond.preDamageRoll`: the armed weapon's next damage roll gets the Sneak Attack dice. */
  static onPreDamageRoll(d) {
    const actor = d?.actor;
    if (!actor || !d.item || d.sourceType !== 'weapon' || !d.baseFormula) return;
    const key = `${actor.id}:${d.item.id}`;
    const armed = this.#pending.get(key);
    if (!armed) return;
    this.#pending.delete(key);
    if (Date.now() - armed.at > this.#PENDING_MS) return;

    d.baseFormula = `${d.baseFormula} + ${armed.dice}d4`;
    d.sneakAttackDice = armed.dice;
    // Lethal Weapon: every damage die of this attack Explodes (pipeline step 9, highest face)
    if (Number(actor.system.sneakAttackExplode) > 0) d.explodeAll = true;
    this.#spent(actor, d.item, armed.dice);
  }

  /** Remember the Turn, the Armor to ignore, and tell the table. */
  static async #spent(actor, item, dice) {
    try {
      const turn = this.#turnKey(actor);
      if (turn) await actor.setFlag('vagabond', 'sneakTurn', turn);
      await actor.setFlag('vagabond', 'sneakIgnore', { itemId: item.id, n: dice });
      await NoticeChatCards.featureCard(actor, {
        title: game.i18n.localize('VAGABOND.SneakAttack.Title'),
        description: `<p>${this.#L('Spent', { name: actor.name, dice, armor: dice })}</p>`,
      });
    } catch (err) {
      console.warn('vagabond | Sneak Attack: could not record the spent attack', err);
    }
  }

  /** `vagabond.calculateFinalDamage`: give back the Armor the Sneak Attack ignores. */
  static onFinalDamage(ctx) {
    const flag = ctx?.attackerActor?.getFlag?.('vagabond', 'sneakIgnore');
    const result = ctx?.result;
    if (!flag?.n || !result || ctx.attackingWeapon?.id !== flag.itemId) return;
    const refund = Math.min(flag.n, result.armorReduction ?? 0);
    if (refund <= 0) return;
    result.final += refund;
    result.armorReduction -= refund;
    result.sneakIgnored = refund;
  }

  /** `vagabond.postDamageApply`: "when you kill an Enemy […] you can spend 1 Luck to immediately take an Action". */
  static #onDamageApplied(ctx) {
    const actor = ctx?.attackerActor ?? ctx?.sourceItem?.actor;
    if (!actor || actor === ctx.actor || actor.type !== 'character' || actor.system?.lethalWeaponTrigger !== true) return;
    if (!((ctx.oldHp ?? 0) > 0 && (ctx.newHp ?? 1) <= 0)) return;
    if (!(Number(actor.system.currentLuck) > 0) || TargetHelper.sameSide(actor, ctx.actor)) return;
    this.#lethalCard(actor, ctx.actor).catch(err => console.error('vagabond | Lethal Weapon card failed', err));
  }

  static #lethalCard(actor, victim) {
    const L = (k, d = {}) => game.i18n.format(`VAGABOND.LethalWeapon.${k}`, d);
    const button = buildMacroButtonHTML({
      cfg: { enabled: true, label: L('Button'), icon: 'clover', command: 'system:rogue.lethalAction' },
      slot: 'macro', actorUuid: actor.uuid, itemName: L('Title'),
    });
    return NoticeChatCards.featureCard(actor, {
      title: L('Title'),
      description: `<p>${L('Offer', { name: actor.name, target: victim?.name ?? '' })}</p>${button}`,
    });
  }

  /** Lethal Weapon button (kill card and class feature): 1 Luck for an immediate Action, never more at a time. */
  static async lethalAction({ actor }) {
    const L = (k, d = {}) => game.i18n.format(`VAGABOND.LethalWeapon.${k}`, d);
    if (!actor?.isOwner) {
      ui.notifications.warn(L('NotYours'));
      return;
    }
    const luck = Number(actor.system.currentLuck) || 0;
    if (luck < 1) {
      ui.notifications.warn(L('NoLuck', { name: actor.name }));
      return;
    }
    await actor.update({ 'system.currentLuck': luck - 1 });
    await NoticeChatCards.featureCard(actor, {
      title: L('Title'),
      description: `<p>${L('Done', { name: actor.name, luck: luck - 1 })}</p>${classFeatureText(actor, { command: 'rogue.lethalAction' })}`,
    });
  }

  static async #knack(actor, bonus) {
    const cur = actor.system.currentLuck ?? 0;
    const next = cur + bonus;
    if (next <= cur) return;
    await actor.update({ 'system.currentLuck': next });
    await NoticeChatCards.featureCard(actor, {
      title: game.i18n.localize('VAGABOND.Knack.Title'),
      description: `<p>${game.i18n.format('VAGABOND.Knack.Gained', { name: actor.name, luck: next - cur })}</p>`,
    });
  }

  static registerHooks() {
    Hooks.on('vagabond.postD20Roll', (ctx) => { this.onRoll(ctx); });
    Hooks.on('vagabond.preDamageRoll', (d) => { this.onPreDamageRoll(d); });
    Hooks.on('vagabond.calculateFinalDamage', (ctx) => { this.onFinalDamage(ctx); });
    Hooks.on('vagabond.postDamageApply', (ctx) => { this.#onDamageApplied(ctx); });
  }
}
