import { CastSource } from './cast-source.mjs';
import { TempSpells, isKnownSpell } from './temp-spells.mjs';
import { NoticeChatCards } from './notice-chat-cards.mjs';
import { GMRelay } from './gm-relay.mjs';
import { EquipmentHelper } from './equipment-helper.mjs';
import { SpellCastDialog } from '../applications/spell-cast-dialog.mjs';
import { ConjurePicker } from '../applications/conjure-picker.mjs';

/**
 * RelicCasting — Cast from a Relic (Alpha 5 wands, Orb of Many Energies, Ring of Spell Storing, Magistaff,
 * Spellbook, Pearl Mox; user request 2026-12-19). Everything is data on the item (`system.casting`), started by
 * the button on its Use card (macro slot `system:relic.cast` / `system:relic.charge`).
 *
 * `relic.cast` lists what it can do right now: one tile per Spell it lets you Cast, plus one to store a Spell in
 * it when it takes any (`casting.store`). A single Spell opens its Cast dialog at once. The Cast is the normal
 * one, made with a temporary copy of the Spell (TempSpells); Cast Skill and Mana come from CastSource.
 *   store 'spell'     one tutored Spell, replaced each time (Wand of Apprentices)
 *   store 'spells'    Spells add up (Spellbook)
 *   store 'castings'  castings whose Mana the storer pays now, up to `storeMana` in all, `storeEach` each (Ring)
 *   store 'ritual'    one casting; the storer's Max Mana drops by its cost until the Bond ends (Magistaff)
 * Who stores must have the Relic in their inventory and know the Spell (a GM may put in any Spell).
 *
 * `relic.charge` spends one Charge with no Cast: a d66 table in the description is rolled (Wonder Wand),
 * `casting.manaBack` Mana is regained (Pearl Mox).
 *
 * A Rest brings back `casting.recharge` Charges and a depleted countdown die.
 */
export class RelicCasting {

  static #L(key, data = {}) {
    return game.i18n.format(`VAGABOND.RelicCasting.${key}`, data);
  }

  static #esc(text) {
    return foundry.utils.escapeHTML(String(text ?? ''));
  }

  static registerMacroHandlers(registerMacroHandler) {
    registerMacroHandler('relic.cast', (scope) => this.cast(scope));
    registerMacroHandler('relic.charge', (scope) => this.charge(scope));
    GMRelay.register('vagabond.endRelicBond', ({ effectUuid }) => this.#restoreMana(effectUuid));
  }

  /** Common gate of both buttons: an owned, identified, held (and Bound) Relic; warns. @returns {boolean} */
  static #ready(actor, item, { bond = false, held = true } = {}) {
    if (!actor?.isOwner || item?.actor !== actor) {
      ui.notifications.warn(this.#L('NotYours'));
      return false;
    }
    if (EquipmentHelper.isUseLocked(item)) {
      EquipmentHelper.warnUseLocked(item);
      return false;
    }
    if (held && !CastSource.canUse(actor, item, { bond })) {
      ui.notifications.warn(this.#L(item.system.equipped ? 'NeedsBond' : 'NeedsEquip', { item: item.name }));
      return false;
    }
    return true;
  }

  /* -------------------------------------------- */
  /*  Cast                                        */
  /* -------------------------------------------- */

  /** Use card button `system:relic.cast`. */
  static async cast({ actor, item }) {
    if (actor?.type !== 'character' || !item?.system?.casting) return ui.notifications.warn(this.#L('NotYours'));
    const casting = item.system.casting;
    const storing = !!casting.store;
    // Filling a Relic needs neither hands nor a Bond
    if (!this.#ready(actor, item, { held: !storing })) return;
    const usable = CastSource.canUse(actor, item);

    const options = usable ? await this.#spellOptions(actor, item) : [];
    if (options === null) return;
    const tiles = options.map(o => ({ ...o, cost: 0 }));
    if (storing) {
      tiles.push({ name: this.#L(`Store.${casting.store}`), img: 'icons/magic/symbols/runes-carved-stone-purple.webp', cost: 0, storeTile: true });
    }
    if (!tiles.length) return ui.notifications.warn(this.#L('Nothing', { item: item.name }));

    let pick = tiles[0];
    if (tiles.length > 1) {
      const result = await ConjurePicker.prompt({ title: item.name, hint: this.#L('PickHint'), candidates: tiles, single: true });
      pick = result?.picks[0]?.entry;
      if (!pick) return;
    }
    if (pick.storeTile) return this.#store(actor, item);

    // A tutored Spell may be Cast unbound; the Orb's colors and stored castings ask for the Bond
    const bond = casting.roulette || ['castings', 'ritual'].includes(casting.store);
    if (!this.#ready(actor, item, { bond })) return;

    const { entry } = pick;
    const link = { itemId: item.id, uuid: pick.uuid ?? null };
    if (entry) Object.assign(link, { entryId: entry.id, entry: { by: entry.by, mana: entry.mana, skill: entry.skill } });
    const data = entry ? entry.spell : (await fromUuid(pick.uuid))?.toObject();
    if (!data) return;
    if (pick.uuid) foundry.utils.setProperty(data, '_stats.compendiumSource', pick.uuid);
    const copy = await TempSpells.put(actor, data, 'relicCast', link);
    if (copy) await TempSpells.openCast(actor, copy, entry?.state ?? null);
  }

  /** The Spells it lets the wielder Cast now. null = it is out until the next Day (already said). */
  static async #spellOptions(actor, item) {
    const casting = item.system.casting;
    if (casting.dieNow === '0') {
      if (casting.store) return [];
      ui.notifications.warn(this.#L('Dim', { item: item.name }));
      return null;
    }
    let uuids = casting.spells ?? [];
    if (casting.roulette) {
      if (!this.#ready(actor, item, { bond: true })) return null;
      uuids = casting.colors?.length ? casting.colors : await CastSource.rollColor(item);
    }
    const spells = (await Promise.all(uuids.map(u => fromUuid(u)))).filter(s => s?.type === 'spell');
    return [
      ...spells.map(s => ({ uuid: s.uuid, name: s.name, img: s.img })),
      ...(casting.stored ?? []).map(entry => ({
        entry,
        name: entry.spell.name,
        img: entry.spell.img,
        badge: entry.skill ? this.#L('Badge', { mana: entry.mana }) : '',
      })),
    ];
  }

  /* -------------------------------------------- */
  /*  Store a Spell in it                         */
  /* -------------------------------------------- */

  static async #store(actor, item) {
    const { store, storeMana, storeEach, stored } = item.system.casting;
    const withCast = store === 'castings' || store === 'ritual';
    const known = actor.items.filter(isKnownSpell).map(s => ({ uuid: s.uuid, name: s.name, img: s.img, cost: 0 }));
    // A GM fills found Spellbooks / wands with any Spell; castings need the storer's Skill and Mana
    if (game.user.isGM && !withCast) {
      const index = await game.packs.get('vagabond.spells')?.getIndex() ?? [];
      const names = new Set(known.map(k => k.name));
      known.push(...index.filter(e => e.type === 'spell' && !names.has(e.name)).map(e => ({ uuid: e.uuid, name: e.name, img: e.img, cost: 0 })));
    }
    if (!known.length) return ui.notifications.warn(this.#L('KnowsNone', { name: actor.name }));
    known.sort((a, b) => a.name.localeCompare(b.name));

    const result = await ConjurePicker.prompt({ title: item.name, hint: this.#L(`StoreHint.${store}`), candidates: known, single: true });
    const picked = result?.picks[0]?.entry;
    const spell = picked ? await fromUuid(picked.uuid) : null;
    if (!spell) return;

    const entry = { id: foundry.utils.randomID(), spell: this.#spellData(spell), by: actor.name };
    if (!withCast) {
      const keep = store === 'spells' ? stored.filter(e => e.spell.name !== entry.spell.name) : [];
      await item.update({ 'system.casting.stored': [...keep, entry] });
      return this.#storedCard(actor, item, spell.name);
    }

    const skill = CastSource.skill(actor, spell);
    if (!skill) return ui.notifications.warn(this.#L('NoSkill', { name: actor.name }));
    const used = stored.reduce((n, e) => n + (e.mana ?? 0), 0);
    const room = store === 'castings' ? Math.max(0, Math.min(storeEach || Infinity, (storeMana || Infinity) - used)) : Infinity;

    const dialog = new SpellCastDialog({
      actor,
      spell,
      initialState: foundry.utils.deepClone(actor.sheet?.spellHandler?._getSpellState(spell.id) ?? {}),
      anchorEl: actor.sheet?.element ?? null,
      maxMana: room,
      onCast: async (event, state, delta) => {
        const mana = Math.max(0, SpellCastDialog.calculateCosts(spell, actor, state).totalCost + delta);
        Object.assign(entry, {
          mana,
          skill: { key: skill.key, label: skill.skill.label, stat: skill.skill.stat ?? '', difficulty: skill.skill.difficulty },
          state: { damageDice: state.damageDice, deliveryType: state.deliveryType, deliveryIncrease: state.deliveryIncrease, useFx: state.useFx },
        });
        await this.#storeCasting(actor, item, entry);
      },
    });
    dialog.render({ force: true });
  }

  /** The storer pays and the casting goes in the Relic. */
  static async #storeCasting(actor, item, entry) {
    const { store, stored } = item.system.casting;
    if (store === 'castings') {
      if (entry.mana > 0) await actor.update({ 'system.mana.current': Math.max(0, actor.system.mana.current - entry.mana) });
      await item.update({ 'system.casting.stored': [...stored, entry] });
      return this.#storedCard(actor, item, entry.spell.name, entry.mana);
    }
    // Magistaff: a new Ritual ends the last one
    for (const old of stored) this.#endRitual(old);
    if (entry.mana > 0) {
      const [effect] = await actor.createEmbeddedDocuments('ActiveEffect', [{
        name: item.name,
        img: item.img,
        description: `<p>${this.#L('RitualEffect', { item: this.#esc(item.name) })}</p>`,
        origin: item.uuid,
        showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS,
        system: { changes: [{ key: 'system.mana.bonus', type: 'add', value: String(-entry.mana) }] },
      }]);
      entry.effectUuid = effect?.uuid ?? null;
      const { current, max } = actor.system.mana;
      if (current > max) await actor.update({ 'system.mana.current': max });
    }
    await item.update({ 'system.casting.stored': [entry], 'system.casting.dieNow': '' });
    return this.#storedCard(actor, item, entry.spell.name, entry.mana);
  }

  static #spellData(spell) {
    const data = spell.toObject();
    for (const key of ['_id', 'folder', 'sort', 'ownership']) delete data[key];
    data._stats = { compendiumSource: spell.pack ? spell.uuid : (spell._stats?.compendiumSource ?? null) };
    return data;
  }

  static #storedCard(actor, item, spellName, mana = null) {
    return NoticeChatCards.featureCard(actor, {
      title: item.name,
      description: `<p>${this.#L(mana === null ? 'Stored' : 'StoredMana', { name: this.#esc(actor.name), spell: this.#esc(spellName), item: this.#esc(item.name), mana })}</p>`,
    });
  }

  /** The storer gets the Max Mana of a Ritual casting back. */
  static #endRitual(entry) {
    if (!entry?.effectUuid) return;
    const effect = fromUuidSync(entry.effectUuid);
    if (!effect) return;
    if (effect.isOwner) this.#restoreMana(entry.effectUuid);
    else GMRelay.send('vagabond.endRelicBond', { effectUuid: entry.effectUuid });
  }

  static async #restoreMana(effectUuid) {
    await (await fromUuid(effectUuid))?.delete();
  }

  /* -------------------------------------------- */
  /*  Charges without a Cast                      */
  /* -------------------------------------------- */

  /** Use card button `system:relic.charge`. */
  static async charge({ actor, item }) {
    if (!item?.system?.casting) return ui.notifications.warn(this.#L('NotYours'));
    if (!this.#ready(actor, item, { bond: true })) return;
    if ((item.system.uses?.value ?? 0) < 1) return ui.notifications.warn(this.#L('NoCharges', { item: item.name }));

    const lines = [];
    const back = item.system.casting.manaBack ?? 0;
    if (back > 0) {
      const { current = 0, max = 0 } = actor.system.mana ?? {};
      const next = Math.max(current, Math.min(max, current + back));
      await actor.update({ 'system.mana.current': next });
      lines.push(this.#L('ManaBack', { name: this.#esc(actor.name), mana: next - current }));
    }
    const row = await this.#rollTable(item);
    if (row) lines.push(row);
    const { name } = item;
    await CastSource.spendCharges(item, 1);
    if (lines.length) await NoticeChatCards.featureCard(actor, { title: name, description: lines.map(l => `<p>${l}</p>`).join('') });
  }

  /** A d66 table in the description (first cell `11-12`): roll it. @returns {Promise<string|null>} */
  static async #rollTable(item) {
    const div = document.createElement('div');
    div.innerHTML = item.system.description ?? '';
    const rows = [...div.querySelectorAll('tr')].map(tr => [...tr.cells].map(c => c.textContent.trim()))
      .map(([range, text]) => ({ range: /^(\d\d)\s*[-–]\s*(\d\d)$/.exec(range ?? ''), text })).filter(r => r.range);
    if (!rows.length) return null;
    const roll = await new Roll('1d6 * 10 + 1d6').evaluate();
    const hit = rows.find(r => roll.total >= Number(r.range[1]) && roll.total <= Number(r.range[2]));
    return `<strong>d66: ${roll.total}</strong> ${this.#esc(hit?.text ?? '')}`;
  }

  /* -------------------------------------------- */
  /*  Rest / Bond                                 */
  /* -------------------------------------------- */

  /** A Rest: Charges and countdown dice of the actor's Relics come back. @returns {Promise<string[]>} card lines */
  static async onRest(actor) {
    const lines = [];
    const updates = [];
    for (const item of actor.items) {
      const casting = item.type === 'equipment' ? item.system.casting : null;
      if (!casting) continue;
      const update = {};
      const { value = 0, max = 0 } = item.system.uses ?? {};
      if (casting.recharge && value < max && Roll.validate(casting.recharge)) {
        const roll = await new Roll(casting.recharge).evaluate();
        update['system.uses.value'] = Math.min(max, value + roll.total);
        lines.push(`${this.#esc(item.name)}: ${value} → ${update['system.uses.value']}`);
      }
      if (casting.die && casting.dieNow) {
        update['system.casting.dieNow'] = '';
        lines.push(this.#L('Restored', { item: this.#esc(item.name), die: `C${casting.die}` }));
      }
      if (Object.keys(update).length) updates.push({ _id: item.id, ...update });
    }
    if (updates.length) await actor.updateEmbeddedDocuments('Item', updates);
    return lines;
  }

  /** Register the hooks. Synchronous, called once at module load. */
  static registerHooks() {
    // The Bond to a Ritual Relic ends: its casting goes and the storer's Max Mana is back
    Hooks.on('preUpdateItem', (item, changed) => {
      if (item.type !== 'equipment' || item.system.casting?.store !== 'ritual') return;
      const next = foundry.utils.getProperty(changed, 'system.relic.boundTo');
      if (next === undefined || !item.system.relic.boundTo || next === item.system.relic.boundTo) return;
      for (const entry of item.system.casting.stored) this.#endRitual(entry);
      foundry.utils.setProperty(changed, 'system.casting.stored', []);
    });
  }
}
