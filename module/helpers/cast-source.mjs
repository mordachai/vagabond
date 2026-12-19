import { CountdownDice } from '../documents/countdown-dice.mjs';
import { NoticeChatCards } from './notice-chat-cards.mjs';
import { FeatureRules } from './feature-rules.mjs';

/**
 * CastSource — who and what pays for a Cast. A Spell the actor knows uses its Class' Cast Skill and its Mana; a
 * Relic's temporary copy (`flags.vagabond.relicCast = {itemId, entryId?}`, see RelicCasting) brings its own:
 *   - Cast Skill: the storer's (stored casting), else the Class', else Arcana ("using Arcana if they don't have
 *     a Cast Skill").
 *   - Mana: a stored casting is already paid; `casting.charges` Charges pay first, the actor's Mana the rest
 *     (Charges are outside the casting max).
 * Single choke point for the Cast dialog and SpellHandler: `skill`, `check`, `pay`.
 */
export class CastSource {

  static #L(key, data = {}) {
    return game.i18n.format(`VAGABOND.RelicCasting.${key}`, data);
  }

  /** The Relic behind a temporary copy: `{item, entry}` (entry = its stored casting), or null for a known Spell. */
  static relic(actor, spell) {
    const link = spell?.flags?.vagabond?.relicCast;
    if (!link) return null;
    const item = actor.items.get(link.itemId) ?? null;
    const entry = link.entryId ? item?.system.casting?.stored?.find(e => e.id === link.entryId) ?? null : null;
    return { item, entry, stored: link.entryId ? (entry ?? link.entry ?? null) : null, spent: !!link.entryId && !entry };
  }

  /** Is this Relic held / worn, and Bound when `bond` asks for it? */
  static canUse(actor, item, { bond = false } = {}) {
    if (!item?.system.equipped) return false;
    return !bond || !item.system.relic?.requiresBond || item.system.relic.boundTo === actor.uuid;
  }

  /**
   * The Skill this Cast is checked with.
   * @returns {{key: string, skill: object}|null}  null = the actor cannot Cast it
   */
  static skill(actor, spell) {
    const relic = this.relic(actor, spell);
    const skills = actor.system.skills ?? {};
    if (relic?.stored?.skill) {
      const { key, label, stat, difficulty } = relic.stored.skill;
      return { key, skill: { ...(skills[key] ?? {}), label, stat, difficulty } };
    }
    const cls = actor.system.classData ?? {};
    const key = cls.isSpellcaster && cls.manaSkill ? cls.manaSkill : (relic ? 'arcana' : null);
    return key && skills[key] ? { key, skill: skills[key] } : null;
  }

  /** Charges that can pay for this Cast now. */
  static charges(actor, spell) {
    const item = this.relic(actor, spell)?.item;
    if (!item?.system.casting?.charges || !this.canUse(actor, item, { bond: true })) return 0;
    return item.system.uses?.value ?? 0;
  }

  /** Why `mana` cannot be paid for this Cast, or ''. */
  static check(actor, spell, mana) {
    const relic = this.relic(actor, spell);
    if (relic && !relic.item) return this.#L('Gone');
    if (relic?.spent) return this.#L('Spent', { item: relic.item.name });
    if (relic?.item.system.casting?.dieNow === '0') return this.#L('Dim', { item: relic.item.name });
    if (relic?.entry?.skill) {
      return mana > relic.entry.mana ? this.#L('OverStored', { mana: relic.entry.mana }) : '';
    }
    const own = mana - Math.min(mana, this.charges(actor, spell));
    const pool = actor.system.mana ?? {};
    if (own > (pool.current ?? 0)) return `Not enough mana (need ${own}, have ${pool.current ?? 0}).`;
    if (own > (pool.castingMax ?? 0)) return `Exceeds casting max (${pool.castingMax ?? 0}).`;
    return '';
  }

  /** The line the Cast dialog shows about the Relic, or ''. */
  static hint(actor, spell) {
    const relic = this.relic(actor, spell);
    if (relic?.entry?.skill) {
      return this.#L('StoredHint', { mana: relic.entry.mana, name: relic.entry.by, skill: relic.entry.skill.label });
    }
    const charges = this.charges(actor, spell);
    return charges > 0 ? this.#L('ChargesHint', { charges, item: relic.item.name }) : '';
  }

  /**
   * The Cast was made: spend what the Relic pays and run what follows (last Charge, stored casting lost, Cd, color).
   * @param {Actor} actor
   * @param {Item} spell
   * @param {number} mana  what this Cast costs after its Check
   * @returns {Promise<number>}  the Mana left for the actor to pay
   */
  static async pay(actor, spell, mana) {
    const relic = this.relic(actor, spell);
    if (!relic?.item) return mana;
    const { item, entry } = relic;
    const casting = item.system.casting;
    let own = entry?.skill ? 0 : mana;

    if (own > 0) {
      const spent = Math.min(own, this.charges(actor, spell));
      if (spent > 0) {
        own -= spent;
        await this.spendCharges(item, spent);
      }
    }
    const live = actor.items.get(item.id);
    if (!live) return own;

    const update = {};
    if (entry?.skill && casting.store === 'castings') {
      update['system.casting.stored'] = casting.stored.filter(e => e.id !== entry.id);
    }
    const colors = casting.roulette ? (casting.colors ?? []).filter(u => u !== spell.flags.vagabond.relicCast.uuid) : null;
    if (colors) update['system.casting.colors'] = colors;
    if (Object.keys(update).length) await live.update(update);
    const lasts = casting.die ? await this.#rollDie(live) : true;
    if (lasts && colors && !colors.length) await this.rollColor(live);
    return own;
  }

  /** Spend Charges; the last one may vaporize the Relic. */
  static async spendCharges(item, count = 1) {
    const actor = item.actor;
    const left = Math.max(0, (item.system.uses?.value ?? 0) - count);
    const name = foundry.utils.escapeHTML(item.name);
    await item.update({ 'system.uses.value': left });
    const lines = [this.#L('ChargesSpent', { count, left })];
    const rule = item.system.casting?.vaporize;
    if (left === 0 && rule) {
      const roll = rule === 'always' ? null : await new Roll('1d20').evaluate();
      const gone = !roll || roll.total === 1;
      lines.push(this.#L(gone ? 'Vaporized' : 'Holds', { item: name }) + (roll ? ` (d20: ${roll.total})` : ''));
      if (gone) await item.delete();
    }
    await NoticeChatCards.featureCard(actor, { title: item.name, description: lines.map(l => `<p>${l}</p>`).join('') });
  }

  /** The Relic's countdown die after a Cast: 1 = a size smaller, a 1 on a d4 = out until the next Day. */
  static async #rollDie(item) {
    const die = item.system.casting.dieNow || item.system.casting.die;
    const roll = await new Roll(`1${die}`).evaluate();
    let key = 'DieStays';
    let next = die;
    if (roll.total === 1) {
      next = CountdownDice.getSmallerDice(die);
      key = next ? 'DieShrinks' : 'Depleted';
      await item.update({ 'system.casting.dieNow': next ?? '0' });
    }
    await NoticeChatCards.featureCard(item.actor, {
      title: item.name,
      description: `<p>${this.#L(key, { item: foundry.utils.escapeHTML(item.name), die: `C${die}`, next: `C${next}`, roll: roll.total })}</p>`,
    });
    return !!next;
  }

  /** Spell Roulette: the orb's color = one die face per Spell, the last face = two colors (rerolling it). */
  static async rollColor(item) {
    const spells = item.system.casting.spells ?? [];
    if (!spells.length) return [];
    const faces = spells.length + 1;
    const roll = async () => (await new Roll(`1d${faces}`).evaluate()).total;
    const first = await roll();
    const picks = [];
    if (first < faces) picks.push(first);
    else while (picks.length < 2) {
      const r = await roll();
      if (r < faces) picks.push(r);
    }
    const colors = [...new Set(picks.map(r => spells[r - 1]))];
    await item.update({ 'system.casting.colors': colors });
    const names = (await Promise.all(colors.map(u => fromUuid(u)))).map(s => s?.name).filter(Boolean);
    await NoticeChatCards.featureCard(item.actor, {
      title: item.name,
      description: `<p>${this.#L('Color', { spells: foundry.utils.escapeHTML(names.join(', ')), die: `d${faces}`, roll: first })}</p>`,
    });
    return colors;
  }

  /** Answers FeatureRules points. Synchronous, called once at module load. */
  static registerHooks() {
    // Luck reroll of a Cast: the difference in Mana (> 0) goes to the same payer. A stored casting is paid already.
    FeatureRules.on('rerollMana', async (actor, spell, delta) => {
      const relic = this.relic(actor, spell);
      if (!relic) return null;
      if (relic.stored?.skill) return 0;
      const spent = delta > 0 ? Math.min(delta, this.charges(actor, spell)) : 0;
      if (spent > 0) await this.spendCharges(relic.item, spent);
      return delta - spent;
    });
  }
}
