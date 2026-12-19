import { FeatureRules } from './feature-rules.mjs';
import { GMRelay } from './gm-relay.mjs';
import { NoticeChatCards } from './notice-chat-cards.mjs';
import { StatusHelper } from './status-helper.mjs';
import { TargetHelper } from './target-helper.mjs';
import { CountdownDice } from '../documents/countdown-dice.mjs';

/** Alchemical Item types somebody consumes (the others are thrown, poured or applied). */
const DRINK_TYPES = ['potion', 'consumable'];

/**
 * Potions and Consumables: using one puts its effects on whoever drinks it (Alpha 5, user request 2026-12-19).
 *
 * The drinker is the user, or the single Target on the user's side (feeding an Ally a Potion). Runs on every
 * real Use (FeatureRules `itemConsumed`, from `VagabondItem#handleConsumption`), never on "Send to chat".
 *   - Active Effects in the "When drunk" mode (`applicationMode: 'drink'`) never apply from the item itself:
 *     copies go on the drinker with their duration, off again by hand like any effect.
 *   - `system.causedStatuses` go on the drinker with no Save (Anger: Berserk Cd4).
 *   - `flags.vagabond.potion` on such an effect:
 *       group      effects of one group replace each other ("only benefit from one of these at a time"; also
 *                  the Ranks of one Potion). Without it, drinking the same Potion again restarts its effect.
 *       perDay     "only benefit from these once per Day": remembered on the drinker
 *                  (`flags.vagabond.potionsToday`, cleared by a Rest); a second one does nothing.
 *       cure       status ids it ends (Antitoxin); no copy is made.
 *       healDie    'd6' → a countdown die that heals its result each time it is rolled (Regeneration); no copy.
 * Healing / Mana Potions keep their roll card. A Mix runs the effects of each ingredient.
 */
export class PotionHelper {

  static #L(key, data = {}) {
    return game.i18n.format(`VAGABOND.Potion.${key}`, data);
  }

  /** What one use of `item` does to the drinker, or null when it has nothing to apply. */
  static #doseOf(item) {
    if (item?.type !== 'equipment' || !DRINK_TYPES.includes(item.system.alchemicalType)) return null;
    if (item.system.equipmentType !== 'alchemical') return null;
    const sources = item.flags?.vagabond?.mix?.ingredients ?? [item.toObject()];
    const effects = sources.flatMap(src => (src.effects ?? [])
      .filter(e => !e.disabled && e.flags?.vagabond?.applicationMode === 'drink')
      .map(e => ({
        ...foundry.utils.deepClone(e),
        img: e.img || src.img,
        description: e.description || src.system?.description || '',
        potionKey: e.flags.vagabond.potion?.group ?? src._stats?.compendiumSource ?? src.name,
      })));
    const statuses = foundry.utils.deepClone(item.system.causedStatuses ?? []).filter(s => s.statusId);
    return effects.length || statuses.length ? { effects, statuses } : null;
  }

  /** The user of the Potion, or the one Target on their side. */
  static #drinkerOf(actor) {
    const targets = Array.from(game.user.targets).filter(t => t.actor);
    const ally = targets.length === 1 ? targets[0].actor : null;
    return ally && ally !== actor && TargetHelper.sameSide(actor, ally) ? ally : actor;
  }

  /** FeatureRules `itemConsumed`: the item was used (before its charge is spent). */
  static async onConsumed(item) {
    const actor = item?.actor;
    const dose = actor && this.#doseOf(item);
    if (!dose) return;
    const drinker = this.#drinkerOf(actor);
    const payload = { actorUuid: drinker.uuid, itemName: item.name, ...dose };
    if (drinker.isOwner) await this.apply(payload);
    else GMRelay.send('vagabond.drinkPotion', payload);
  }

  /** Put a dose on the drinker and post what it did. Owner or GM client. */
  static async apply({ actorUuid, itemName, effects, statuses }) {
    const actor = await fromUuid(actorUuid);
    if (!actor) return;
    const lines = [];
    const creates = [];
    const today = new Set(actor.getFlag('vagabond', 'potionsToday') ?? []);
    const before = today.size;

    for (const data of effects) {
      const { potionKey, ...effect } = data;
      const rules = effect.flags.vagabond.potion ?? {};
      if (rules.perDay) {
        if (today.has(potionKey)) {
          lines.push(this.#L('OncePerDay', { effect: foundry.utils.escapeHTML(effect.name) }));
          continue;
        }
        today.add(potionKey);
      }
      if (rules.cure?.length) {
        for (const id of rules.cure) {
          if (!StatusHelper.actorHasStatus(actor, id)) continue;
          await StatusHelper.removeStatus(actor, id);
          lines.push(this.#L('Cured', { status: game.i18n.localize(CONFIG.VAGABOND.statusConditions?.[id] ?? id) }));
        }
        continue;
      }
      if (rules.healDie) {
        await this.#healDie(actor, effect.name, rules.healDie);
        lines.push(this.#L('HealDie', { die: `C${rules.healDie}` }));
        continue;
      }
      const old = actor.effects.filter(e => e.flags?.vagabond?.drunk === potionKey).map(e => e.id);
      if (old.length) await actor.deleteEmbeddedDocuments('ActiveEffect', old);
      creates.push(this.#copyOf(effect, potionKey, actor));
      lines.push(foundry.utils.escapeHTML(effect.name));
    }
    if (creates.length) await actor.createEmbeddedDocuments('ActiveEffect', creates);
    if (today.size !== before) await actor.setFlag('vagabond', 'potionsToday', [...today]);

    const results = await StatusHelper.processCausedStatuses(actor, statuses, false, itemName, { skipSaveRoll: true });
    await NoticeChatCards.featureCard(actor, {
      title: itemName,
      description: `<p>${this.#L('Drinks', { name: foundry.utils.escapeHTML(actor.name) })}</p>`
        + (lines.length ? `<ul>${lines.map(l => `<li>${l}</li>`).join('')}</ul>` : '')
        + StatusHelper.buildStatusResultsHtml(results, actor.name),
    });
  }

  /** A "When drunk" effect as a normal effect on the drinker, its duration starting now. */
  static #copyOf(effect, key, actor) {
    const { _id, _key, _stats, start, ...data } = effect;
    data.transfer = false;
    data.disabled = false;
    data.origin = actor.uuid;
    data.showIcon = CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS;
    data.duration = { value: effect.duration?.value ?? null, units: effect.duration?.units ?? 'seconds', expiry: effect.duration?.expiry ?? null };
    data.flags.vagabond.applicationMode = 'permanent';
    data.flags.vagabond.drunk = key;
    delete data.flags.vagabond.potion;
    return data;
  }

  /** "Heals HP equal to a countdown die": a die linked to the drinker, each roll heals (CountdownDiceOverlay). */
  static async #healDie(actor, name, die) {
    const data = {
      name: `${name} (${actor.name})`,
      diceType: die,
      size: 'M',
      linkedActorUuid: actor.uuid,
      tickDamageEnabled: true,
      tickDamageType: 'healing',
    };
    if (game.user.isGM) await CountdownDice.create(data);
    else GMRelay.send('vagabond.createCountdownDie', data);
  }

  /** Answers FeatureRules points. Synchronous, called once at module load. */
  static registerHooks() {
    FeatureRules.on('itemConsumed', (item) => this.onConsumed(item));
  }
}
