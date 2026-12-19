import { CastSource } from './cast-source.mjs';
import { VagabondRollBuilder } from './roll-builder.mjs';
import { FeatureRules } from './feature-rules.mjs';
import { NoticeChatCards } from './notice-chat-cards.mjs';
import { buildMacroButtonHTML } from './item-macro.mjs';

/**
 * Controlling Spell Beings (Alpha 5 p. 93): "You control Beings you animate and conjure with Spells as an Action or
 * by skipping your Move. Each Round, they can all Move but only one can take an Action unless you spend Mana to make
 * another Being take an Action. Each additional Action costs 1 Mana. They use your Cast Skill for Checks and Saves."
 *
 * A Spell Being carries `flags.vagabond.commandedBy = {casterUuid, spellId}` (Raise: the Cast's Spell, so it is
 * commanded only while the caster Focuses on it; Conjure / Beast: `spellId: null`, the Cast ends it itself).
 * - Checks: an NPC action of a Spell Being (ItemChatCards.npcAction → FeatureRules `npcActionCheck`) is a Check with
 *   the caster's Cast Skill (`rollCommandCheck`); a miss deals no damage.
 * - One Action per Round: in a started Combat the caster's Spell Beings share one Action per Round (counted on the
 *   caster, `flags.vagabond.spellBeingActions = {key: '<combatId>.<round>', count}`). From the second Action on, the
 *   action card gets an "Extra Action" tag and a card offers Spend 1 Mana (`system:spellBeings.pay`): never charged
 *   by itself (manual-first). Outside a started Combat there are no Rounds: nothing is counted.
 * - Not automated: commanding with your Action or skipped Move, Saves with the Cast Skill (NPCs roll no Saves).
 */
export class SpellBeings {

  static PAY = 'system:spellBeings.pay';

  static #L(key, data = {}) {
    return game.i18n.format(`VAGABOND.SpellBeings.${key}`, data);
  }

  /** Register the Spend 1 Mana button. Synchronous, called from init. */
  static registerMacroHandlers(registerMacroHandler) {
    registerMacroHandler('spellBeings.pay', (scope) => this.pay(scope));
  }

  /**
   * Who commands this Being. `focusing` = the caster Focuses on the Cast (always true without a Spell id).
   * @returns {{caster: Actor, skillKey: string|null, focusing: boolean}|null}
   */
  static commander(actor) {
    const cmd = actor?.getFlag?.('vagabond', 'commandedBy');
    if (!cmd?.casterUuid) return null;
    const caster = fromUuidSync(cmd.casterUuid);
    if (!caster) return null;
    const focusing = !cmd.spellId || (caster.system.focus?.spellIds ?? []).includes(cmd.spellId);
    return { caster, skillKey: CastSource.skill(caster, caster.items.get(cmd.spellId))?.key ?? null, focusing };
  }

  /**
   * The Check a Spell Being makes for an action: the caster's Cast Skill (Difficulty, roll bonuses, crit range);
   * Favor / Hinder from the Being's own statuses and the target votes.
   * @param {Actor} actor - the Spell Being
   * @param {{caster: Actor, skillKey: string}} cmd
   * @param {Actor|null} target - first Target
   * @param {string} attackType
   * @returns {Promise<{roll: Roll, difficulty: number, isHit: boolean, isCritical: boolean, label: string}|null>}
   */
  static async rollCommandCheck(actor, cmd, target, attackType) {
    const skill = cmd.skillKey ? cmd.caster.system.skills?.[cmd.skillKey] : null;
    if (!skill) return null;
    const rollData = cmd.caster.getRollData();
    const favorHinder = VagabondRollBuilder.mergeFavorHinder(
      actor.system.favorHinder || 'none',
      ...VagabondRollBuilder.targetingVotes(actor, target, { melee: attackType === 'melee' }),
    );
    const roll = await VagabondRollBuilder.buildAndEvaluateD20WithRollData(rollData, favorHinder);
    const d20 = roll.terms.find(t => t.faces === 20)?.results?.[0]?.result ?? 0;
    return {
      roll,
      difficulty: skill.difficulty,
      isHit: roll.total >= skill.difficulty,
      isCritical: d20 >= VagabondRollBuilder.calculateCritThreshold(rollData, cmd.skillKey),
      label: this.#L('CheckLabel', { skill: skill.label, caster: cmd.caster.name }),
    };
  }

  /** The started Combat the caster's Round is counted in (the caster's own, else the viewed scene's). */
  static #combatOf(caster) {
    const started = game.combats.filter(c => c.started);
    return started.find(c => c.combatants.some(cb => cb.actor?.id === caster.id)) ?? (game.combat?.started ? game.combat : null);
  }

  /**
   * Count one Spell Being Action for the caster this Round.
   * @returns {Promise<boolean>} true = an additional Action (costs 1 Mana)
   */
  static async #countAction(caster) {
    const combat = this.#combatOf(caster);
    if (!combat || !caster.isOwner) return false;
    const key = `${combat.id}.${combat.round}`;
    const prev = caster.getFlag('vagabond', 'spellBeingActions');
    const count = prev?.key === key ? (Number(prev.count) || 0) : 0;
    await caster.setFlag('vagabond', 'spellBeingActions', { key, count: count + 1 });
    return count >= 1;
  }

  /** Card offering to spend the Mana for an additional Action. */
  static async #offerPay(caster, being) {
    const button = buildMacroButtonHTML({
      cfg: { enabled: true, label: this.#L('Pay'), command: this.PAY },
      slot: 'macro',
      actorUuid: caster.uuid,
      itemName: this.#L('Title'),
      extraScope: { beingName: being.name },
    });
    await NoticeChatCards.featureCard(caster, {
      title: this.#L('Title'),
      description: `<p>${this.#L('ExtraText', { being: foundry.utils.escapeHTML(being.name) })}</p>${button}`,
    });
  }

  /** Spend 1 Mana button (the caster's owner or a GM). */
  static async pay({ actor, beingName }) {
    if (!actor) return;
    if (!actor.isOwner) {
      ui.notifications.warn(this.#L('NotYours', { name: actor.name }));
      return;
    }
    const have = Number(actor.system.mana?.current) || 0;
    if (have < 1) {
      ui.notifications.warn(this.#L('NoMana', { name: actor.name }));
      return;
    }
    await actor.update({ 'system.mana.current': have - 1 });
    await NoticeChatCards.featureCard(actor, {
      title: this.#L('Title'),
      description: `<p>${this.#L('Paid', { name: foundry.utils.escapeHTML(actor.name), being: foundry.utils.escapeHTML(beingName ?? '') })}</p>`,
    });
  }

  /** Answers FeatureRules points. Synchronous, called once at module load. */
  static registerHooks() {
    // A Spell Being's action: Check with the caster's Cast Skill; a Raise not Focused on any more is not commanded
    FeatureRules.on('npcActionCheck', async (actor, target, attackType) => {
      const cmd = this.commander(actor);
      if (!cmd) return null;
      if (!cmd.focusing) {
        return { tags: [{ label: this.#L('NotCommanded', { caster: cmd.caster.name }), cssClass: 'tag-standard' }] };
      }
      const check = await this.rollCommandCheck(actor, cmd, target, attackType);
      const tags = [];
      if (await this.#countAction(cmd.caster)) {
        tags.push({ label: this.#L('ExtraTag'), cssClass: 'tag-standard' });
        await this.#offerPay(cmd.caster, actor);
      }
      return { check, tags };
    });
  }
}
