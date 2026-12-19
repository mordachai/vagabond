import { VagabondDamagePipeline } from './damage-pipeline.mjs';
import { NpcRules } from './npc-rules.mjs';
import { FocusLink } from './focus-link.mjs';
import { GMRelay } from './gm-relay.mjs';
import { FeatureRules } from './feature-rules.mjs';
import { VagabondRollBuilder } from './roll-builder.mjs';
import { consumeUsedEffects } from './use-effects.mjs';
import { CountdownDice } from '../documents/countdown-dice.mjs';
import { buildMacroButtonHTML } from './item-macro.mjs';
import { combatRollData } from './rule-rolldata.mjs';

/**
 * StatusHelper — central logic for on-hit status effect application.
 *
 * Handles immunity/resistance checks, save rolls (with Favor when resisted),
 * countdown die creation with actor linking, and ongoing tick damage.
 */
export class StatusHelper {

  // ---------------------------------------------------------------------------
  // Immunity & resistance checks
  // ---------------------------------------------------------------------------

  /**
   * Returns true if the actor is fully immune to the given status.
   * Sources: actor.system.statusImmunities (NPC checkboxes or character AE-driven)
   *          + equipped armor's blockedStatuses (characters only).
   * @param {VagabondActor} actor
   * @param {string} statusId
   * @returns {boolean}
   */
  static isStatusImmune(actor, statusId) {
    const ids = this.#countsAs(statusId);
    if (ids.some(id => actor.system.statusImmunities?.includes(id))) return true;
    if (actor.type === 'character') {
      const armor = this._getEquippedArmor(actor);
      if (ids.some(id => armor?.system.blockedStatuses?.includes(id))) return true;
    }
    return false;
  }

  /** The status plus the Status it counts as (`CONFIG.VAGABOND.statusCountsAs`: Frostburning is Burning). */
  static #countsAs(statusId) {
    const base = CONFIG.VAGABOND?.statusCountsAs?.[statusId];
    return base ? [statusId, base] : [statusId];
  }

  /**
   * Returns true if the actor has resistance to the given status.
   * Resistance means the save to resist is rolled with Favor.
   * Sources: actor.system.statusResistances (character AE-driven)
   *          + equipped armor's resistedStatuses (characters only).
   * @param {VagabondActor} actor
   * @param {string} statusId
   * @returns {boolean}
   */
  static isStatusResisted(actor, statusId) {
    const ids = this.#countsAs(statusId);
    if (ids.some(id => actor.system.statusResistances?.includes(id))) return true;
    if (actor.type === 'character') {
      const armor = this._getEquippedArmor(actor);
      if (ids.some(id => armor?.system.resistedStatuses?.includes(id))) return true;
    }
    return false;
  }

  /**
   * Returns true if the actor already has this status active.
   * @param {VagabondActor} actor
   * @param {string} statusId
   * @returns {boolean}
   */
  static actorHasStatus(actor, statusId) {
    return actor.effects.some(e => !e.disabled && e.statuses?.has(statusId));
  }

  // ---------------------------------------------------------------------------
  // Stacking statuses (Burning)
  // ---------------------------------------------------------------------------
  //
  // Book, Burning: "can stack from multiple sources, but never from the same source".
  // Foundry keeps ONE status effect per id on an actor, so a stack is modelled as that
  // one status + one countdown die per source (each die ticks its own damage). The die
  // stores the source in `flags.vagabond.countdownDice.linkedSourceKey`; the status only
  // ends when the LAST linked die expires (deleteJournalEntry hook in vagabond.mjs).
  //
  // Ruling (user, 2026-10-11): a source = one caster + one item/action. The same Burn
  // Spell from the same Wizard never stacks; Burn from two different Wizards does, and so
  // does Burn + Goop from the same Wizard. Only Burning stacks (no other status says so) —
  // extend `CONFIG.VAGABOND.stackingStatuses` if the book ever adds another.

  /**
   * Stable key for "the same source" of a stacking status: caster actor + item (or NPC action).
   * '' when the source is unknown (manual applies) — an unknown source never stacks.
   * @param {Actor|null} sourceActor
   * @param {Item|null} [sourceItem]
   * @param {number|null} [actionIdx]
   * @returns {string}
   */
  static sourceKeyFor(sourceActor, sourceItem = null, actionIdx = null) {
    if (!sourceActor?.uuid) return '';
    if (sourceItem?.id) return `${sourceActor.uuid}|item:${sourceItem.id}`;
    if (actionIdx !== null && actionIdx !== undefined && !isNaN(actionIdx)) return `${sourceActor.uuid}|action:${actionIdx}`;
    return '';
  }

  /** @returns {boolean} true when this status stacks across sources (book: Burning). */
  static isStackingStatus(statusId) {
    return (CONFIG.VAGABOND?.stackingStatuses ?? []).includes(statusId);
  }

  /**
   * Countdown dice currently linked to an actor's status (optionally only one source's).
   * @param {Actor} actor
   * @param {string} statusId
   * @param {string|null} [sourceKey] - when set, only dice from that source
   * @returns {JournalEntry[]}
   */
  static linkedStatusDice(actor, statusId, sourceKey = null) {
    return game.journal.filter((j) => {
      const cd = j.flags?.vagabond?.countdownDice;
      return cd?.type === 'countdownDice'
        && cd.linkedActorUuid === actor.uuid
        && cd.linkedStatusId === statusId
        && (sourceKey === null || cd.linkedSourceKey === sourceKey);
    });
  }

  // ---------------------------------------------------------------------------
  // Burning with no countdown die (turn-damage.mjs rolls it at Turn start)
  // ---------------------------------------------------------------------------

  /** Entry "Burning (d6, until …)": tick damage and no duration → the damage goes on the status itself. */
  static #isTurnDamage(entry) {
    return this.isStackingStatus(entry.statusId) && !entry.duration && !!entry.tickDamageEnabled && !!String(entry.damageOnTick ?? '').trim();
  }

  /**
   * The no-die Burning records on an actor, one per source.
   * @returns {{statusId: string, key: string, formula: string, type: string, name: string}[]}
   */
  static turnDamageOf(actor, statusId = null) {
    return (actor?.effects ?? []).filter(e => !e.disabled && e.flags?.vagabond?.turnDamage?.length)
      .flatMap(e => [...e.statuses].filter(id => this.isStackingStatus(id) && (!statusId || id === statusId))
        .flatMap(id => e.flags.vagabond.turnDamage.map(r => ({ statusId: id, ...r }))));
  }

  /** Put one source's record on the actor's status effect (owner / GM client). Never twice from the same source. */
  static async addTurnDamage(actor, statusId, record) {
    const effect = actor?.effects?.find(e => e.statuses?.has(statusId));
    if (!effect) return;
    const list = effect.flags?.vagabond?.turnDamage ?? [];
    if (list.some(r => r.key === record.key)) return;
    await effect.update({ 'flags.vagabond.turnDamage': [...list, record] });
  }

  /** Put it out: the records go; the status goes too unless a countdown die (another source) still burns. */
  static async endTurnDamage(actor, statusId) {
    const effect = actor?.effects?.find(e => e.statuses?.has(statusId) && e.flags?.vagabond?.turnDamage?.length);
    if (!effect) return;
    if (this.linkedStatusDice(actor, statusId).length) await effect.update({ 'flags.vagabond.turnDamage': [] });
    else await actor.toggleStatusEffect(statusId, { active: false });
  }

  /** Card buttons of a no-die Burning: Extinguish, plus Roll when no started Combat will roll it. */
  static turnDamageButtons(actor, statusId) {
    const button = (key, icon, command) => buildMacroButtonHTML({
      cfg: { enabled: true, label: game.i18n.localize(`VAGABOND.TurnDamage.${key}`), icon, command: `system:status.${command}` },
      slot: 'macro', extraScope: { targetUuid: actor.uuid, statusId },
    });
    const auto = combatRollData(actor).active === 1;
    return (auto ? '' : button('Roll', 'dice-d6', 'turnDamage')) + button('Extinguish', 'fire-extinguisher', 'extinguish');
  }

  /**
   * Remove a status condition from an actor AND delete any countdown dice linked to it
   * (linkedActorUuid + linkedStatusId), so the on-screen die disappears with the status.
   * Owners/GMs act directly; other users relay through the GM via socket.
   * Single removal path shared by the Ongoing panel and the actor-sheet effects list.
   * @param {VagabondActor} actor
   * @param {string} statusId
   * @returns {Promise<void>}
   */
  static async removeStatus(actor, statusId) {
    if (!actor || !statusId) return;

    if (actor.isOwner || game.user.isGM) {
      await actor.toggleStatusEffect(statusId, { active: false });
    } else {
      GMRelay.send('vagabond.applyStatus', { actorUuid: actor.uuid, statusId, active: false });
    }

    const linkedDice = game.journal.filter((j) => {
      const cd = j.flags?.vagabond?.countdownDice;
      return cd?.type === 'countdownDice'
        && cd.linkedActorUuid === actor.uuid
        && cd.linkedStatusId === statusId;
    });
    for (const die of linkedDice) {
      if (die.isOwner || game.user.isGM) await die.delete();
      else GMRelay.send('vagabond.deleteCountdownDie', { id: die.id });
    }
  }

  // ---------------------------------------------------------------------------
  // Main entry point
  // ---------------------------------------------------------------------------

  /**
   * Process all causedStatuses entries from one or more sources.
   * Called after damage has been applied so damageWasBlocked is known.
   *
   * @param {VagabondActor} targetActor
   * @param {Array} causedStatuses  - Array of status entry objects from item/action/coating
   * @param {boolean} damageWasBlocked - true when calculateFinalDamage returned 0
   * @param {string} sourceName     - Display name of the source item/action (for countdown label)
   * @returns {Promise<Array>} Array of result objects { statusId, outcome, saveResult? }
   */
  static async processCausedStatuses(targetActor, causedStatuses, damageWasBlocked, sourceName = '', options = {}) {
    if (!causedStatuses?.length) return [];
    const results = [];
    for (const entry of causedStatuses) {
      if (!entry.statusId) continue;
      const result = await this.applyStatus(targetActor, entry, damageWasBlocked, sourceName, options);
      results.push({ statusId: entry.statusId, ...result });
    }
    return results;
  }

  /**
   * Apply a single status entry to an actor, running the full decision flow:
   *   requiresDamage → alreadyActive → immune → save → apply → countdown
   *
   * @param {VagabondActor} actor
   * @param {Object} entry        - causedStatuses entry
   * @param {boolean} damageWasBlocked
   * @param {string} sourceName
   * @returns {Promise<Object>} { outcome, saveResult? }
   *   outcome values: 'skipped_nodamage' | 'already_active' | 'immune' | 'resisted' | 'applied'
   *   | 'stacked' (stacking status from a new source: its own die added) | 'cancelled'
   *   options.sourceKey — `sourceKeyFor(...)`, identifies the source for stacking statuses
   */
  static async applyStatus(actor, entry, damageWasBlocked, sourceName = '', options = {}) {
    const { preRolledSave = null, skipSaveRoll = false, sourceActorName = '', sourceKey = '' } = options;

    // 1. Skip if status requires damage and damage was fully blocked.
    //    (Spell entries never reach here with requiresDamage set — resolveIncomingStatusEntries
    //    turns it into "the Cast included damage" and clears it; see the Damage / Effect split there.)
    if (entry.requiresDamage && damageWasBlocked) {
      return { outcome: 'skipped_nodamage' };
    }

    // 2. Skip if target already has this status (no re-application) — EXCEPT a stacking status
    //    (Burning) from a source that has no die on this target yet: it adds its own countdown die.
    let stacking = false;
    const turnDamage = this.#isTurnDamage(entry)
      ? { key: sourceKey, formula: String(entry.damageOnTick).trim(), type: entry.damageType ?? '-', name: sourceName }
      : null;
    if (this.actorHasStatus(actor, entry.statusId)) {
      const canStack = this.isStackingStatus(entry.statusId) && sourceKey && (entry.duration || turnDamage)
        && entry.duration !== 'focusing'
        && this.linkedStatusDice(actor, entry.statusId, sourceKey).length === 0
        && !this.turnDamageOf(actor, entry.statusId).some(r => r.key === sourceKey);
      if (!canStack) return { outcome: 'already_active' };
      stacking = true;
    }

    // 3. Full immunity — status cannot be applied
    if (this.isStatusImmune(actor, entry.statusId)) {
      return { outcome: 'immune' };
    }

    // 4. Save to resist (characters only — NPCs don't roll saves)
    //    skipSaveRoll=true means Apply Direct was used — bypass all status saves.
    //    preRolledSave reuses the save roll already made by the player from the chat card button.
    //    saveType 'any' means any save the player rolls counts — preRolledSave of any type is accepted.
    if (!skipSaveRoll && actor.type === 'character' && entry.saveType && entry.saveType !== 'none') {
      const isAnySave = entry.saveType === 'any';
      const favored = this.isStatusResisted(actor, entry.statusId);
      let saveResult;
      if (preRolledSave && (preRolledSave.saveType === entry.saveType || isAnySave)) {
        // Reuse the roll the player already clicked — no extra die roll
        saveResult = {
          success: preRolledSave.success,
          roll:     preRolledSave.roll,
          total:    preRolledSave.total,
          difficulty: preRolledSave.difficulty,
          saveType: preRolledSave.saveType,
          favored,
        };
      } else {
        // For 'any', fall back to the first available save in CONFIG
        const rollEntry = isAnySave
          ? { ...entry, saveType: CONFIG.VAGABOND.homebrew?.saves?.[0]?.key ?? 'reflex' }
          : entry;
        saveResult = await this._rollStatusSave(actor, rollEntry, favored);
      }
      if (saveResult.success) {
        return { outcome: 'resisted', saveResult };
      }
    }

    // 5. Apply the status to the token
    const _statusPreCtx = { actor, statusId: entry.statusId, sourceName, saveType: entry.saveType || 'none', damageWasBlocked };
    if (Hooks.call('vagabond.preStatusApply', _statusPreCtx) === false) {
      return { outcome: 'cancelled' };
    }

    // A stack keeps the one status effect already on the actor — only its new die is added
    // entry.focusLink: the Effect of a Focus-held Spell Cast — the status ends with that Focus (FocusLink)
    if (!stacking) {
      if (actor.isOwner || game.user.isGM) {
        await actor.toggleStatusEffect(entry.statusId, { active: true });
        if (entry.focusLink) await FocusLink.stampStatus(actor, entry.statusId, entry.focusLink);
      } else {
        GMRelay.send('vagabond.applyStatus', { actorUuid: actor.uuid, statusId: entry.statusId, active: true, focusLink: entry.focusLink ?? null, turnDamage });
      }
    }
    if (turnDamage) {
      if (actor.isOwner || game.user.isGM) await this.addTurnDamage(actor, entry.statusId, turnDamage);
      else if (stacking) GMRelay.send('vagabond.applyStatus', { actorUuid: actor.uuid, statusId: entry.statusId, active: true, turnDamage });
    }
    Hooks.callAll('vagabond.postStatusApply', { actor, statusId: entry.statusId, sourceName, saveType: entry.saveType || 'none', damageWasBlocked, stacked: stacking });

    // 6. Create a linked countdown die if a duration is set
    if (entry.duration) {
      await this._createStatusCountdown(actor, entry, sourceName, sourceActorName, sourceKey);
    }

    return {
      outcome: stacking ? 'stacked' : 'applied',
      ...(turnDamage && { turnDamage: { ...turnDamage, buttons: this.turnDamageButtons(actor, entry.statusId) } }),
    };
  }

  // ---------------------------------------------------------------------------
  // Save roll
  // ---------------------------------------------------------------------------

  /**
   * Roll a save to resist a status effect.
   * Uses the actor's own derived save difficulty for the saveType.
   * If favored, roll uses Favor (d20 + 1d6[favored] per homebrew config).
   *
   * @param {VagabondActor} actor
   * @param {Object} entry  - causedStatuses entry
   * @param {boolean} favored
   * @returns {Promise<{success: boolean, roll: Roll, total: number, difficulty: number}>}
   */
  static async _rollStatusSave(actor, entry, favored) {

    // Determine favor/hinder: actor's system state + resistance as one net-count merge
    const systemState = actor.system.favorHinder || 'none';
    const effectiveFavorHinder = VagabondRollBuilder.mergeFavorHinder(
      systemState,
      favored ? 'favor' : 'none',
      VagabondRollBuilder.checkFavorVote(actor, 'save')
    );

    let formula = VagabondRollBuilder.buildD20Formula(
      actor, effectiveFavorHinder, VagabondRollBuilder.saveBaseDie(actor, entry.saveType));
    const statusSaveBonus = VagabondRollBuilder.getSaveVsStatusBonus(actor, entry.statusId, entry.saveType);
    if (statusSaveBonus !== 0) formula += ` + ${statusSaveBonus}`;
    const roll = await VagabondRollBuilder.evaluateRoll(formula, actor, effectiveFavorHinder);

    await FeatureRules.run('checkRolled', actor, roll, 'save', entry.saveType);
    await consumeUsedEffects(actor, 'save');

    const difficulty = actor.system.saves?.[entry.saveType]?.difficulty ?? 10;

    return {
      success: !VagabondRollBuilder.autoFails(actor, entry.saveType) && roll.total >= difficulty,
      roll,
      total: roll.total,
      difficulty,
      saveType: entry.saveType,
      favored,
    };
  }

  // ---------------------------------------------------------------------------
  // Countdown die creation
  // ---------------------------------------------------------------------------

  /**
   * Create a countdown die linked to an actor's status.
   * The die is visible to GM (default ownership 0) and owned by the current user.
   * The die stores linkedActorUuid + linkedStatusId so vagabond.mjs hooks can:
   *   - Deal tick damage on every roll (vagabond.countdownDiceTick hook)
   *   - Remove the status when the die expires (deleteJournalEntry hook)
   *
   * @param {VagabondActor} actor
   * @param {Object} entry  - causedStatuses entry (duration, damageOnTick, damageType, statusId)
   * @param {string} sourceName
   */
  static async _createStatusCountdown(actor, entry, sourceName = '', sourceActorName = '', sourceKey = '') {
    // 'focusing' duration means the status lasts while the caster is focusing — no countdown die
    if (entry.duration === 'focusing') return;


    // 'cd4' → 'd4', 'cd20' → 'd20'
    const diceType = entry.duration.replace(/^c/i, '');

    // Build a readable name: "Sickened (Breath Attack - Granamyr)" or just the status label
    const statusLabel = game.i18n.localize(
      CONFIG.VAGABOND?.statusConditions?.[entry.statusId] ?? entry.statusId
    );
    let name;
    if (sourceName && sourceActorName) {
      name = `${statusLabel} (${sourceName} - ${sourceActorName})`;
    } else if (sourceName) {
      name = `${statusLabel} (${sourceName})`;
    } else if (sourceActorName) {
      name = `${statusLabel} (${sourceActorName})`;
    } else {
      name = statusLabel;
    }

    const countdownData = {
      name,
      diceType,
      size: 'M',
      linkedActorUuid:    actor.uuid,
      linkedStatusId:     entry.statusId,
      // Which source put this die here — a stacking status (Burning) refuses a 2nd die from it
      linkedSourceKey:    sourceKey || null,
      tickDamageEnabled:  entry.tickDamageEnabled ?? false,
      tickDamageFormula:  entry.damageOnTick  ?? '',
      tickDamageType:     entry.damageType    ?? '-',
      // TODO: fatigueOnTick: entry.fatigueOnTick ?? 0, — restore when re-enabling the fatigueOnTick feature
    };
    if (game.user.isGM) {
      await CountdownDice.create(countdownData);
    } else {
      GMRelay.send('vagabond.createCountdownDie', countdownData);
    }
  }

  // ---------------------------------------------------------------------------
  // Tick damage (called from vagabond.mjs countdownDiceTick hook)
  // ---------------------------------------------------------------------------

  /**
   * Deal ongoing tick damage to a linked actor.
   * Respects immunities and weaknesses via calculateFinalDamage.
   * Posts result to chat.
   *
   * @param {VagabondActor} actor
   * @param {string} formula      - Damage formula (e.g. '1d4')
   * @param {string} damageType   - Damage type key (e.g. 'poison')
   * @param {string} statusId     - Status that is causing the tick (for chat label)
   * @returns {Promise<{roll: Roll, rawDamage: number, finalDamage: number}>}
   */
  /**
   * @param {number|null} dieRollResult - The countdown die roll result. Used as damage when formula is blank.
   */
  static async dealTickDamage(actor, formula, damageType, statusId = '', dieRollResult = null) {
    const hasFormula = formula && formula.trim() !== '';
    const hasDieResult = dieRollResult !== null;
    if (!hasFormula && !hasDieResult) return null;

    let roll, rawDamage;
    if (hasFormula) {
      roll = new Roll(formula);
      await roll.evaluate();
      rawDamage = roll.total;
    } else {
      // Use the countdown die roll result directly as damage
      roll = new Roll(String(dieRollResult));
      await roll.evaluate();
      rawDamage = dieRollResult;
    }

    // Tick damage bypasses armor — it's ongoing condition damage, not an attack.
    // Only check immunity (typed damage only; typeless '-' always applies).
    const normalizedType = damageType?.toLowerCase() ?? '-';
    const isImmune = normalizedType !== '-' && (
      VagabondDamagePipeline.typeListCovers(NpcRules.immunitiesOf(actor), normalizedType) ||
      (actor.type === 'character' && (() => {
        const armor = actor.items.find(i =>
          i.type === 'equipment' && i.system.equipmentType === 'armor' && i.system.equipped
        );
        return VagabondDamagePipeline.typeListCovers(armor?.system.immunities, normalizedType);
      })())
    );
    const finalDamage = isImmune ? 0 : rawDamage;

    const statusLabel = statusId
      ? game.i18n.localize(CONFIG.VAGABOND?.statusConditions?.[statusId] ?? statusId)
      : game.i18n.localize('VAGABOND.Status.OngoingDamage');

    const damageTypeLabel = game.i18n.localize(
      CONFIG.VAGABOND?.damageTypes?.[damageType] ?? damageType
    );

    return {
      roll, rawDamage, finalDamage,
      actorUuid: actor.uuid,
      actorName: actor.name,
      statusLabel,
      damageTypeKey: damageType,
      damageTypeLabel,
    };
  }

  // ---------------------------------------------------------------------------
  // Utility
  // ---------------------------------------------------------------------------

  /**
   * Get the actor's currently equipped armor item (characters only).
   * @param {VagabondActor} actor
   * @returns {VagabondItem|null}
   */
  static _getEquippedArmor(actor) {
    return actor.items.find(item => {
      const isArmor = item.type === 'equipment' && item.system.equipmentType === 'armor';
      return isArmor && item.system.equipped;
    }) ?? null;
  }

  // ---------------------------------------------------------------------------
  // Chat result rendering
  // ---------------------------------------------------------------------------

  /**
   * Build an HTML snippet of status result lines to append to an attack/damage chat card.
   * Localized and icon-annotated.
   *
   * @param {Array} results  - Array of { statusId, outcome, saveResult? } from processCausedStatuses
   * @param {string} targetName
   * @returns {string} HTML string (may be empty string if no results)
   */
  static buildStatusResultsHtml(results, targetName) {
    if (!results?.length) return '';

    const turnDamageHtml = (r) => (r.turnDamage ? `<p>${game.i18n.format('VAGABOND.TurnDamage.Note', {
      formula: r.turnDamage.formula,
      type: game.i18n.localize(CONFIG.VAGABOND?.damageTypes?.[r.turnDamage.type] ?? ''),
    })}</p>${r.turnDamage.buttons}` : '');
    const lines = results.map(r => {
      const statusLabel = game.i18n.localize(
        CONFIG.VAGABOND?.statusConditions?.[r.statusId] ?? r.statusId
      );

      switch (r.outcome) {
        case 'applied': {
          return `<p class="status-result status-applied">
            <i class="fas fa-circle-dot"></i>
            ${game.i18n.format('VAGABOND.Status.Applied', { actor: targetName, status: statusLabel })}
          </p>${turnDamageHtml(r)}`;
        }
        case 'stacked': {
          return `<p class="status-result status-applied">
            <i class="fas fa-layer-group"></i>
            ${game.i18n.format('VAGABOND.Status.Stacked', { actor: targetName, status: statusLabel })}
          </p>${turnDamageHtml(r)}`;
        }
        case 'immune': {
          return `<p class="status-result status-immune">
            <i class="fas fa-shield-halved"></i>
            ${game.i18n.format('VAGABOND.Status.Immune', { actor: targetName, status: statusLabel })}
          </p>`;
        }
        case 'resisted': {
          const sr = r.saveResult;
          const saveLabel = sr.saveType === 'any'
            ? game.i18n.localize('VAGABOND.Status.Save.Any')
            : game.i18n.localize(`VAGABOND.Saves.${sr.saveType.charAt(0).toUpperCase()}${sr.saveType.slice(1)}.name`) || sr.saveType;
          const favorNote = sr.favored ? ` (${game.i18n.localize('VAGABOND.Favor')})` : '';
          return `<p class="status-result status-resisted">
            <i class="fas fa-dice-d20"></i>
            ${game.i18n.format('VAGABOND.Status.Resisted', {
              actor:      targetName,
              status:     statusLabel,
              saveType:   saveLabel + favorNote,
              total:      sr.total,
              difficulty: sr.difficulty,
            })}
          </p>`;
        }
        case 'already_active': {
          return `<p class="status-result status-already-active">
            <i class="fas fa-rotate"></i>
            ${game.i18n.format('VAGABOND.Status.AlreadyActive', { actor: targetName, status: statusLabel })}
          </p>`;
        }
        case 'skipped_nodamage': {
          return `<p class="status-result status-skipped">
            <i class="fas fa-ban"></i>
            ${game.i18n.format('VAGABOND.Status.RequiresDamage', { actor: targetName, status: statusLabel })}
          </p>`;
        }
        default:
          return '';
      }
    });

    return `<div class="status-results">${lines.join('')}</div>`;
  }
}
