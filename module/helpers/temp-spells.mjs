/**
 * TempSpells — temporary Spell copies on an actor, put there to Cast a Spell it does not know: Wizard Archwizard
 * (`flags.vagabond.archwizardTemp`) and Casting from a Relic (`flags.vagabond.relicCast`, RelicCasting).
 *
 * `cast()` creates the copy and opens its normal Cast dialog. The copy removes itself once the Cast is resolved: a
 * successful Cast records what is left (`flags.vagabond.castPending` = damage applied, macro buttons used), each of
 * those clears its part, and when nothing is left the copy is deleted. A Focused copy waits for the Focus to end.
 * A failed or cancelled Cast keeps the copy (Luck rerolls need it) until the next `cast()` of the same kind.
 *
 * Anything that asks "which Spells does it know?" uses {@link isKnownSpell}.
 */

/** A Spell item that is only on the actor for one Cast. */
export function isTempSpell(item) {
  const f = item?.flags?.vagabond;
  return item?.type === 'spell' && !!(f?.archwizardTemp || f?.relicCast);
}

/** A Spell the actor really knows. */
export function isKnownSpell(item) {
  return item?.type === 'spell' && !isTempSpell(item);
}

export class TempSpells {

  static #focused(actor, copy) {
    return (actor.system.focus?.spellIds ?? []).includes(copy.id);
  }

  /** Copies carrying `flag`. */
  static copies(actor, flag) {
    return actor.items.filter(i => i.type === 'spell' && i.flags?.vagabond?.[flag]);
  }

  /** Delete the copies carrying `flag`. `keepFocused`: leave those Focused on. */
  static async clear(actor, flag, { keepFocused = false } = {}) {
    const ids = this.copies(actor, flag).filter(i => !keepFocused || !this.#focused(actor, i)).map(i => i.id);
    if (ids.length) await actor.deleteEmbeddedDocuments('Item', ids);
  }

  /**
   * Put a copy on the actor in place of the earlier one of the same kind.
   * @param {Actor} actor
   * @param {object} data  Spell source data (`toObject()`)
   * @param {string} flag  'archwizardTemp' | 'relicCast'
   * @param {*} value  flag value
   * @returns {Promise<Item|null>}
   */
  static async put(actor, data, flag, value = true) {
    await this.clear(actor, flag, { keepFocused: true });
    const copy = foundry.utils.deepClone(data);
    delete copy._id;
    copy.system.favorite = false;
    foundry.utils.setProperty(copy, `flags.vagabond.${flag}`, value);
    const [item] = await actor.createEmbeddedDocuments('Item', [copy]);
    return item ?? null;
  }

  /** Open the normal Cast dialog of a copy (`state` = preset dice / Delivery / Effect). */
  static async openCast(actor, copy, state = null) {
    const handler = actor.sheet?.spellHandler;
    if (!handler) {
      ui.notifications.warn(game.i18n.format('VAGABOND.Archwizard.CastFromSheet', { spell: copy.name }));
      return;
    }
    if (state) Object.assign(handler._getSpellState(copy.id), state);
    await handler.castSpell(new MouseEvent('click'), { dataset: { spellId: copy.id } });
  }

  /** The copy a hook payload refers to, or null (owner's client only). */
  static #tempCopy(actor, itemId) {
    const item = itemId ? actor?.items?.get(itemId) : null;
    return isTempSpell(item) && actor.isOwner ? item : null;
  }

  /** Delete the copy a moment later (the Cast / apply flow that triggered this is still finishing). */
  static #deleteSoon(actor, copy, ms = 2500) {
    setTimeout(async () => {
      const live = actor.items.get(copy.id);
      if (!isTempSpell(live)) return;
      try {
        if (this.#focused(actor, live)) await live.setFlag('vagabond', 'castPending', { done: true });
        else await actor.deleteEmbeddedDocuments('Item', [live.id]);
      } catch (err) {
        console.warn('vagabond | TempSpells: could not remove the Spell', err);
      }
    }, ms);
  }

  /** The Cast succeeded: record what is left to resolve, or schedule the removal when nothing is. */
  static #onCast(actor, itemId) {
    const copy = this.#tempCopy(actor, itemId);
    if (!copy) return;
    const state = actor.sheet?.spellHandler?._getSpellState?.(copy.id);
    const delivery = String(state?.deliveryType ?? '').toUpperCase();
    const damage = copy.system.damageType !== '-' && (state?.damageDice ?? 1) >= 1 && delivery !== 'GLYPH' && delivery !== 'IMBUE';
    const macros = ['macro', 'hitMacro'].filter(slot => copy.system[slot]?.enabled && (copy.system[slot].uuid || copy.system[slot].command));
    if (!damage && !macros.length) return this.#deleteSoon(actor, copy, 4000);
    copy.setFlag('vagabond', 'castPending', { damage, macros })
      .catch(err => console.warn('vagabond | TempSpells: could not record the Cast', err));
  }

  /** One part of the Cast was resolved (`damage` applied, or a `macro` slot used): delete the copy when all are. */
  static #resolve(actor, copy, part) {
    const pending = copy.getFlag('vagabond', 'castPending');
    if (!pending || pending.done) return;
    const next = {
      damage: part === 'damage' ? false : !!pending.damage,
      macros: (pending.macros ?? []).filter(slot => slot !== part),
    };
    if (!next.damage && !next.macros.length) return this.#deleteSoon(actor, copy);
    copy.setFlag('vagabond', 'castPending', next)
      .catch(err => console.warn('vagabond | TempSpells: could not record the Cast', err));
  }

  /** Register the hooks. Synchronous, called once at module load. */
  static registerHooks() {
    Hooks.on('vagabond.actorActed', (actor, { source, itemId } = {}) => {
      if (source === 'cast') this.#onCast(actor, itemId);
    });
    // Damage of the Cast landed (Apply Direct / auto-apply on a Save)
    Hooks.on('vagabond.postDamageApply', (ctx) => {
      const actor = ctx?.attackerActor;
      const copy = this.#tempCopy(actor, ctx?.sourceItem?.id);
      if (copy) this.#resolve(actor, copy, 'damage');
    });
    // One of the Spell's macro buttons was used
    Hooks.on('vagabond.itemMacroExecuted', ({ itemUuid, slot } = {}) => {
      const item = itemUuid ? fromUuidSync(itemUuid) : null;
      const actor = item?.actor;
      const copy = this.#tempCopy(actor, item?.id);
      if (copy && slot) this.#resolve(actor, copy, slot);
    });
    // The Focus on a resolved Cast ended: the copy has no more use
    Hooks.on('updateActor', (actor, changed, options, userId) => {
      if (userId !== game.user.id || !foundry.utils.hasProperty(changed, 'system.focus')) return;
      for (const copy of actor.items) {
        if (isTempSpell(copy) && copy.flags.vagabond.castPending?.done && !this.#focused(actor, copy)) {
          this.#deleteSoon(actor, copy);
        }
      }
    });
  }
}
