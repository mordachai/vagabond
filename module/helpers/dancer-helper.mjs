import { classFeatureText } from './feature-text.mjs';
import { RollHandler } from '../sheets/handlers/roll-handler.mjs';
import { NoticeChatCards } from './notice-chat-cards.mjs';
import { CaptivateHelper } from './captivate-helper.mjs';

/**
 * Dancer — Step Up (feature action button).
 *
 * Footloose (Reflex Saves roll two d20s, keep the higher) and Don't Stop Me Now (resistance to
 * Paralyzed / Restrained) are plain Active Effects on the class item — `system.saveRollsTwice`
 * (`VagabondRollBuilder.saveBaseDie`) and `system.statusResistances`. Captivator (Lv 4/8, A5): a Crit
 * on the Step Up Finesse Check (pass or not) or on a Save offers the Status card — `CaptivateHelper`
 * (shared with Bard Audacity, AE field `system.critStatusDie`). Evasive, Don't Stop Me Now's terrain /
 * grapple / moved parts and the Ally's extra Action are text only: reactions / choices the table resolves.
 */
export class DancerHelper {

  /**
   * Step Up (run from the feature's action button / HUD Belt): the Dancer makes the Finesse Check;
   * on a pass the card carries the book text (Step Up, plus Double Time from Level 10) so the
   * table can hand the extra Action to the Being. No dialogs — the outcome is a chat card.
   * @param {{actor: Actor, item: Item}} scope - macro scope (item = the Dancer class)
   */
  static async stepUp({ actor, item }) {
    const L = (k, d = {}) => game.i18n.format(`VAGABOND.StepUp.${k}`, d);
    if (!actor?.isOwner) {
      ui.notifications.warn(L('NotYours'));
      return;
    }

    // The Finesse Check goes through the normal skill roll (favor/hinder, hooks, chat card)
    const el = document.createElement('div');
    Object.assign(el.dataset, { roll: 'd20', key: 'finesse', type: 'skill', label: game.i18n.localize('VAGABOND.Skills.Finesse') });
    const roll = await new RollHandler({ actor }, {}).roll({ preventDefault() {}, shiftKey: false, ctrlKey: false }, el);
    if (!roll) return;

    const title = game.i18n.localize('VAGABOND.StepUp.Title');
    const difficulty = actor.system.skills?.finesse?.difficulty ?? 10;
    // Captivator: a Crit on this Finesse Check
    const crit = CaptivateHelper.isSkillCrit(actor, 'finesse', roll);
    if (roll.total < difficulty) {
      await NoticeChatCards.featureCard(actor, { title, description: `<p>${L('Failed', { name: actor.name })}</p>` });
      if (crit) await CaptivateHelper.offer(actor);
      return;
    }

    const level = actor.system.attributes?.level?.value ?? 1;
    const text = (key) => classFeatureText(actor, key);
    await NoticeChatCards.featureCard(actor, {
      title,
      description: text({ command: 'dancer.stepUp' }) + (level >= 10 ? text({ lastAtLevel: 10 }) : ''),
    });
    if (crit) await CaptivateHelper.offer(actor);
  }
}
