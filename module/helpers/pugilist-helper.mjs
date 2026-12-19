import { StatusHelper } from './status-helper.mjs';
import { NoticeChatCards } from './notice-chat-cards.mjs';

/**
 * Pugilist — Haymaker (optional automation).
 *
 * Alpha 5: "If you pass a Brawl Check by 10 or more, the Target is Dazed (until your next Turn)." A
 * Brawl Check that beats the Difficulty by `system.haymakerMargin` or more (10, then 9 at Level 6 and 8
 * at Level 10 — the class's "Haymaker: Auto" effect; 0 when the effect is off or the world Class
 * Automation mode says manual) Dazes its Target. Covered: Brawl weapon attacks (Target = the attack's
 * first Target) and Brawl skill Checks from the sheet (a Grapple / Shove; Target = the roller's first
 * targeted token — no Target, no Daze).
 *
 * Duration: the Pugilist's actor remembers who it Dazed (`flags.vagabond.haymakerTargets`, written by
 * its own owner); when the Pugilist's Turn starts in a Combat the active GM lifts those Dazed
 * statuses. With no Combat nothing counts Turns, so the Dazed is removed by hand like any other.
 *
 * Fisticuffs' Vicious (`critExtraDiceBySkill`) and Title Holder (Brawl die size + Explode on the two
 * highest values, `weaponDieBySkill` / `weaponHighExplodeBySkill`) live in the damage pipeline, scoped
 * by the skill the attack was ROLLED with (A5 "Brawl attacks": a Katar rolled with Finesse is not one,
 * Unarmed rolled with Brawl is, equipped or not). Fisticuffs' die-size / Grapple-Shove choice,
 * Rope-a-Dope and Moxie's 0 HP countdown are played by hand.
 */
export class PugilistHelper {

  static #L(key, data = {}) {
    return game.i18n.format(`VAGABOND.Haymaker.${key}`, data);
  }

  /** The margin a Brawl Check must beat the Difficulty by (0 = no Haymaker right now). */
  static margin(actor) {
    return actor?.type === 'character' ? Number(actor.system?.haymakerMargin) || 0 : 0;
  }

  /** Resolve a stored `{tokenId, sceneId}` Target to its actor. */
  static #targetActor(stored) {
    return game.scenes.get(stored?.sceneId)?.tokens.get(stored?.tokenId)?.actor ?? null;
  }

  /** `vagabond.postD20Roll`: a Brawl Check passed — did it beat the Difficulty by enough? */
  static async onBrawlCheck(ctx) {
    if (ctx?.rollKey !== 'brawl' || !ctx.isSuccess) return;
    if (ctx.rollType !== 'weapon' && ctx.rollType !== 'skill') return;
    const attacker = ctx.actor;
    const margin = this.margin(attacker);
    if (margin <= 0) return;
    if ((ctx.roll?.total ?? 0) - (ctx.difficulty ?? 0) < margin) return;

    // Attacks carry their Targets; a sheet skill Check reads the roller's targets (same client)
    const target = ctx.rollType === 'weapon'
      ? this.#targetActor(ctx.targets?.[0])
      : (Array.from(game.user.targets)[0]?.actor ?? null);
    if (!target || target === attacker) return;
    await this.haymaker(attacker, target);
  }

  /** Daze `target` and remember it for the end of the Pugilist's next Turn start. */
  static async haymaker(attacker, target) {
    const tokenName = attacker.token?.name ?? attacker.getActiveTokens(true)[0]?.name ?? attacker.name;
    const result = await StatusHelper.applyStatus(target, { statusId: 'dazed' }, false, game.i18n.localize('VAGABOND.Haymaker.Title'),
      { skipSaveRoll: true, sourceActorName: tokenName });

    if (result.outcome === 'applied') {
      const key = target.token?.uuid ?? target.uuid;
      const list = attacker.getFlag('vagabond', 'haymakerTargets') ?? [];
      if (!list.includes(key)) await attacker.setFlag('vagabond', 'haymakerTargets', [...list, key]);
    } else if (result.outcome !== 'already_active' && result.outcome !== 'immune') {
      return;
    }

    await NoticeChatCards.featureCard(attacker, {
      title: game.i18n.localize('VAGABOND.Haymaker.Title'),
      description: `<p>${this.#L(result.outcome === 'immune' ? 'Immune' : 'Landed', { name: attacker.name, target: target.name })}</p>`,
    });
  }

  /** `combatTurnChange`: a Turn began — lift the Dazed its owner caused with Haymaker. */
  static async onTurnStart(combat, prior, current) {
    if (!game.user.isActiveGM) return;
    const actor = combat.combatants.get(current?.combatantId)?.actor;
    const list = actor?.getFlag?.('vagabond', 'haymakerTargets');
    if (!list?.length) return;

    for (const uuid of list) {
      try {
        const doc = await fromUuid(uuid);
        const targetActor = doc?.actor ?? doc;
        if (targetActor && StatusHelper.actorHasStatus(targetActor, 'dazed')) await StatusHelper.removeStatus(targetActor, 'dazed');
      } catch (err) {
        console.warn('vagabond | Haymaker: could not lift Dazed from', uuid, err);
      }
    }
    await actor.unsetFlag('vagabond', 'haymakerTargets');
  }

  static registerHooks() {
    Hooks.on('vagabond.postD20Roll', (ctx) => { this.onBrawlCheck(ctx); });
    Hooks.on('combatTurnChange', (combat, prior, current) => { this.onTurnStart(combat, prior, current); });
  }
}
