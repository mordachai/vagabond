import { VagabondChatCard } from './chat-card.mjs';
import { StatusHelper } from './status-helper.mjs';
import { GMRelay } from './gm-relay.mjs';

/**
 * Burning with no countdown die (Alpha 5 Alchemist's Fire: "Burning (d6, until an Action is used to extinguish
 * it)"): the Being takes the damage in parentheses at the start of its Turns until somebody puts it out.
 *
 * The damage sits on the status effect itself, one record per source (`flags.vagabond.turnDamage`, written by
 * `StatusHelper.applyStatus` → `addTurnDamage`), so removing the status ends it. In a started Combat the active
 * GM rolls every record when the Being's Turn starts (hook in vagabond.mjs). Without a Combat nothing counts
 * Turns: the card that set it alight has a Roll button. Either way the cards carry the Extinguish button.
 * HP is applied like countdown dice ticks (`autoApplySaveDamage`, else an Apply button on the card).
 */
export class TurnDamage {

  /** Roll and apply every no-die Burning of `actor`. Active GM (Turn start) or an owner (Roll button). */
  static async tick(actor) {
    for (const { statusId, formula, type, name } of StatusHelper.turnDamageOf(actor)) {
      const tick = await StatusHelper.dealTickDamage(actor, formula, type, statusId);
      if (tick) await this.#card(actor, tick, statusId, name);
    }
  }

  static async #card(actor, tick, statusId, sourceName) {
    const buttons = StatusHelper.turnDamageButtons(actor, statusId);
    const title = sourceName ? `${tick.statusLabel} (${sourceName})` : tick.statusLabel;
    if (game.settings.get('vagabond', 'autoApplySaveDamage') && tick.finalDamage > 0) {
      const hp = actor.system.health?.value ?? 0;
      const newHp = Math.max(0, hp - tick.finalDamage);
      await actor.update({ 'system.health.value': newHp });
      await VagabondChatCard.applyResult(actor, {
        type: 'damage', rawAmount: tick.rawDamage, finalAmount: tick.finalDamage, damageType: tick.damageTypeKey,
        previousValue: hp, newValue: newHp, sourceName: title, extraHtml: buttons,
      });
      return;
    }
    const card = new VagabondChatCard().setType('status-results').setActor(actor)
      .setTitle(title).setSubtitle(actor.name).setDescription(buttons);
    card.addDamage(tick.roll, tick.damageTypeLabel, false, tick.damageTypeKey);
    card.data.damage.total = tick.finalDamage; // after Immunity
    if (tick.finalDamage > 0) {
      card.addFooterAction(`
        <button class="vagabond-tick-damage-button" data-actor-uuid="${actor.uuid}" data-damage-amount="${tick.finalDamage}">
          <i class="fas fa-heart-crack"></i>
          ${game.i18n.format('VAGABOND.Status.ApplyTickDamage', { amount: tick.finalDamage, actor: actor.name })}
        </button>`);
    }
    await card.send();
  }

  /** Roll button (`system:status.turnDamage`), for play without a Combat. */
  static async rollButton({ targetUuid }) {
    const actor = await fromUuid(targetUuid);
    if (!actor) return;
    if (!actor.isOwner) {
      ui.notifications.warn(game.i18n.format('VAGABOND.TurnDamage.NotYours', { name: actor.name }));
      return;
    }
    if (!StatusHelper.turnDamageOf(actor).length) {
      ui.notifications.warn(game.i18n.format('VAGABOND.TurnDamage.Over', { name: actor.name }));
      return;
    }
    await this.tick(actor);
  }

  /**
   * Extinguish button (`system:status.extinguish`): anybody next to it may spend the Action, so a click by a
   * player who doesn't own the Being goes through the GM. Burning from a countdown die keeps burning.
   */
  static async extinguishButton({ targetUuid, statusId }) {
    const actor = await fromUuid(targetUuid);
    if (!actor) return;
    if (!StatusHelper.turnDamageOf(actor, statusId).length) {
      ui.notifications.warn(game.i18n.format('VAGABOND.TurnDamage.Over', { name: actor.name }));
      return;
    }
    if (actor.isOwner) await StatusHelper.endTurnDamage(actor, statusId);
    else await GMRelay.run('vagabond.endTurnDamage', { actorUuid: actor.uuid, statusId });
    await new VagabondChatCard().setType('generic').setActor(actor)
      .setTitle(game.i18n.localize('VAGABOND.TurnDamage.Extinguish')).setSubtitle(actor.name)
      .setDescription(`<p>${game.i18n.format('VAGABOND.TurnDamage.Extinguished', { name: foundry.utils.escapeHTML(actor.name) })}</p>`)
      .send();
  }
}
