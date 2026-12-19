import { FeatureRules } from './feature-rules.mjs';
import { VagabondChatCard } from './chat-card.mjs';
import { NoticeChatCards } from './notice-chat-cards.mjs';
import { StatusHelper } from './status-helper.mjs';
import { VagabondRollBuilder } from './roll-builder.mjs';
import { resolveEffectDescription } from './effects.mjs';
import { buildMacroButtonHTML } from './item-macro.mjs';

/** The four Statuses the feature can cause (book order). */
const STATUSES = ['berserk', 'charmed', 'confused', 'frightened'];

/**
 * Crit → "cause a Being to become Berserk, Charmed, Confused, or Frightened for (Cd4)": Bard Audacity and
 * Dancer Captivator (Alpha 5, 4th / 8th Level). Shared, keyed on the AE-set field `system.critStatusDie`
 * (countdown die faces: 4, 6 at 8th Level; 0 = none; in the Class Automation `TRIGGER_FIELDS`).
 *
 * Triggers: a Crit on any Save (sheet Saves through `vagabond.postD20Roll`, chat-button Saves through
 * FeatureRules `checkRolled`), and a Crit on the class's own feature Check, which the class helper reports
 * with {@link CaptivateHelper.offer} (Virtuoso's Performance Check, Step Up's Finesse Check).
 * Outcome: a feature card (title = the granting effect's name, text = its feature text) with one button
 * per Status. The owner Targets the Being and clicks: the Status goes on with a linked countdown die
 * (`StatusHelper.applyStatus`, no Save, Immunity respected). "They are then immune to this Ability for the
 * Shift": the Beings are remembered on the owner (`flags.vagabond.captivateImmune` = actor uuids) and a second
 * try is refused; DowntimeHelper forgets them when a Shift is spent or a downtime starts. A GM's click goes
 * through anyway (the table called the Shift over without the Downtime panel). "A Being that can hear / see
 * you" is left to the table.
 */
export class CaptivateHelper {

  /** Countdown die faces the actor's feature grants (0 = none / automation off). */
  static dieOf(actor) {
    return Math.max(0, Math.trunc(Number(actor?.system?.critStatusDie)) || 0);
  }

  /** Crit on a skill Check rolled by `RollHandler` (same threshold the roll card used). */
  static isSkillCrit(actor, skillKey, roll) {
    if (!roll) return false;
    const type = VagabondRollBuilder.isWeaponSkillKey(skillKey) ? skillKey : null;
    return VagabondChatCard.isRollCritical(roll, VagabondRollBuilder.calculateCritThreshold(actor.getRollData(), type));
  }

  /**
   * Post the offer card (owner's client). No-op without the feature.
   * @param {Actor} actor
   */
  static async offer(actor) {
    const die = this.dieOf(actor);
    if (!die || !actor?.isOwner) return;
    // Title / text = the granting effect (translated with the class), found by change key — never by name
    const grant = actor.appliedEffects?.find((e) => e.system?.changes?.some((c) => c.key === 'system.critStatusDie'));
    const title = grant?.name ?? game.i18n.localize('VAGABOND.Captivate.Title');
    const text = grant ? resolveEffectDescription(grant).description : '';
    const buttons = STATUSES.map((statusId) => {
      const def = CONFIG.statusEffects?.find((s) => s.id === statusId);
      return buildMacroButtonHTML({
        cfg: {
          enabled: true,
          label: game.i18n.localize(CONFIG.VAGABOND?.statusConditions?.[statusId] ?? def?.name ?? statusId),
          img: def?.img,
          command: 'system:captivate.apply',
        },
        slot: 'macro',
        actorUuid: actor.uuid,
        itemName: title,
        extraScope: { statusId, die, title },
      });
    }).join('');
    await NoticeChatCards.featureCard(actor, {
      title,
      description: `${text}<p>${game.i18n.format('VAGABOND.Captivate.Pick', { die: `Cd${die}` })}</p>`
        + `<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px;">${buttons}</div>`,
    });
  }

  /**
   * A Status button was clicked: the owner's single Target gets the Status with a Cd<die> countdown.
   * @param {{actor: Actor, statusId: string, die: number, title: string}} scope
   */
  static async apply({ actor, statusId, die, title }) {
    const L = (k, d = {}) => game.i18n.format(`VAGABOND.Captivate.${k}`, d);
    if (!actor?.isOwner) {
      ui.notifications.warn(L('NotYours'));
      return;
    }
    const targets = Array.from(game.user.targets).filter((t) => t.actor);
    if (targets.length !== 1) {
      ui.notifications.warn(L('OneTarget'));
      return;
    }
    const target = targets[0];
    const immune = actor.getFlag('vagabond', 'captivateImmune') ?? [];
    if (immune.includes(target.actor.uuid) && !game.user.isGM) {
      ui.notifications.warn(L('ImmuneShift', { name: target.name }));
      return;
    }
    const results = await StatusHelper.processCausedStatuses(
      target.actor, [{ statusId, duration: `cd${Number(die) || 4}` }], false, title ?? '',
      { skipSaveRoll: true, sourceActorName: actor.name },
    );
    const landed = results.some((r) => r.outcome === 'applied');
    if (landed && !immune.includes(target.actor.uuid)) {
      await actor.setFlag('vagabond', 'captivateImmune', [...immune, target.actor.uuid]);
    }
    await NoticeChatCards.featureCard(actor, {
      title: title ?? L('Title'),
      description: StatusHelper.buildStatusResultsHtml(results, target.name)
        + (landed ? `<p>${L('NowImmune', { name: foundry.utils.escapeHTML(target.name) })}</p>` : ''),
    });
  }

  /** Answers FeatureRules points + the Save hook. Synchronous, called once at module load. */
  static registerHooks() {
    // Saves rolled from the sheet / HUD (crit already computed by the roll handler)
    Hooks.on('vagabond.postD20Roll', (ctx) => {
      if (ctx?.rollType !== 'save' || !ctx.isCritical || !this.dieOf(ctx.actor)) return;
      this.offer(ctx.actor);
    });
    // Saves rolled from chat buttons (damage / status cards)
    FeatureRules.on('checkRolled', (actor, roll, kind, saveType) => {
      if (kind !== 'save' || !saveType || !this.dieOf(actor)) return;
      const crit = VagabondRollBuilder.calculateCritThreshold(actor.getRollData(), saveType);
      if (VagabondChatCard.isRollCritical(roll, crit)) return this.offer(actor);
    });
  }
}
