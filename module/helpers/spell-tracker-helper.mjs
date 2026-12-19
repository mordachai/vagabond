import { StatusHelper } from './status-helper.mjs';
import { VagabondDamagePipeline } from './damage-pipeline.mjs';
import { macroNotify, runMacroFromButton } from './item-macro.mjs';
import { GMRelay, isActiveGM } from './gm-relay.mjs';
import { SpellLevel } from './spell-level.mjs';
import { RaiseHelper } from './raise-helper.mjs';

/**
 * Spell Trackers — Spells put a Tracker status on their Targets (Bless, Ward, Guide, Tempo, Freeze, Shrink, Doom). They are system aids, not book Statuses: each is named "<Spell>: <effect>" and its description quotes
 * the Spell's rule, so the table always sees why it is there. The mechanics live in each status's changes
 * (`CONFIG.VAGABOND.statusEffectDefinitions`); this helper only applies and clears them.
 *
 * Apply: the Spell's hit macro button runs `system:spell.status.<statusId>` (runAsGM) on a successful Cast.
 * Each Target gets the status with `flags.vagabond.spellTracker = { casterUuid, casterName, spellId, spellName }`,
 * shown as "Cast by …" metadata on the status chat card (never mixed into the rule text). Per-Tracker options
 * (`TRACKERS`): `speedPerDie` (Tempo, 5' per die), `unlessImmune` (Freeze: "Targets that aren't Immune to Cold"),
 * `critAlso` (Doom: "Crit: The Targets are also Vulnerable", same stamp), `critDuration` (Shrink: "Crit: Duration
 * is Cd6 Rounds (no Focus required)", a linked countdown die). Doom's "can't regain HP" = HP healing applied to a
 * `doomed` Being is zeroed (`vagabond.preDamageApply`).
 *
 * Status Spells (`system:spell.<key>`): Spells whose rule applies or ends book Statuses under a condition a plain
 * toggle can't check — Hold (HD no higher than your Level), Sleep ("(1 + your Level) total HD of conscious Targets
 * that aren't Undead or Immune to Charmed"), Zap (not Immune to Shock), Cure / Hymn (end the Statuses and grant
 * Immune to them for the duration). The Level is `SpellLevel.fromScope` (upcast dice, Crit doubling). Each Cast
 * posts a short result card.
 *
 * Bless (`system:spell.bless`, NOT runAsGM): "Targeted Objects count as Silvered, and Targeted Beings of your
 * choice have a d4 bonus to Saves." The Spell has Target Beings + Target Objects on, so the Cast dialog's Target
 * picker (SpellTargetPicker) lists the Beings and their weapons: Beings = the hit macro's Targets, Objects =
 * `scope.targetObjects`. An Imbue Cast works like any Imbue: the delivery card blesses the Being the weapon hit.
 * Both relay to the GM with `blessTargets` / `blessWeapons`: Beings get the Tracker, each weapon gets a
 * "Bless: Silvered" effect in the "This item" mode (ADD `silver` to `system.countsAs`, stamped like the Trackers),
 * read by `VagabondDamagePipeline.weaponTriggersWeakness`. It shows in the weapon's Effects tab (switch / delete).
 *
 * Clear: when the caster stops Focusing on that Spell (`system.focus.spellIds` loses its id), the active GM
 * removes every effect it applied (Trackers, Cure / Hymn immunities, Bless Silvered on weapons). A Cast that was never Focused leaves them
 * for the table to remove by hand (token HUD / effects list), like any other status.
 */
export class SpellTrackerHelper {

  /** Tracker statuses a Spell can apply, with the Speed per die for the Tempo pair. */
  static TRACKERS = {
    blessed: {},
    warded: {},
    guided: {},
    hastened: { speedPerDie: 5 },
    slowed: { speedPerDie: -5 },
    frozen: { unlessImmune: 'cold' },
    shrunk: { critDuration: 'd6' },
    doomed: { critAlso: 'vulnerable' },
  };

  /** Statuses Cure / Hymn end, and grant Immune to for the duration. */
  static CURES = {
    cure: ['blinded', 'sickened'],
    hymn: ['berserk', 'frightened'],
  };

  /** The hit-macro command that applies `statusId`. */
  static command(statusId) {
    return `system:spell.status.${statusId}`;
  }

  /** Register the built-in macro handlers. Synchronous, called from init. */
  static registerMacroHandlers(registerMacroHandler) {
    for (const statusId of Object.keys(this.TRACKERS)) {
      registerMacroHandler(`spell.status.${statusId}`, (scope) => this.apply(scope, statusId));
    }
    registerMacroHandler('spell.bless', (scope) => this.bless(scope));
    registerMacroHandler('spell.hold', (scope) => this.hold(scope));
    registerMacroHandler('spell.sleep', (scope) => this.sleep(scope));
    registerMacroHandler('spell.zap', (scope) => this.zap(scope));
    registerMacroHandler('spell.cure', (scope) => this.cure(scope, 'cure'));
    registerMacroHandler('spell.hymn', (scope) => this.cure(scope, 'hymn'));
  }

  /** Target actors of a macro scope (falls back to the user's targets, unless the Cast picked them). */
  static #targetActors(scope) {
    const tokens = (scope?.targets?.length || scope?.targetsPicked) ? (scope.targets ?? []) : Array.from(game.user.targets);
    return tokens.map(t => t?.actor ?? null).filter(Boolean);
  }

  /**
   * No Being to affect. A Cast aimed at spaces or an area (Freeze on water, an ice Object; a Cube with nobody
   * inside) is still a Cast: nothing to do, no warning (the hit macro runs by itself after every Cast).
   */
  static #noTarget(scope) {
    if (scope?.targetSpaces?.length || scope?.castArea?.shape) return;
    return macroNotify('warn', game.i18n.localize('VAGABOND.SpellTracker.NoTarget'));
  }

  /**
   * The `flags.vagabond.spellTracker` stamp of a Cast (FocusLink). `held` = the Cast is held by the Focus
   * (scope `focusHeld`); buttons from before it existed count as held.
   */
  static #stamp(scope) {
    const caster = scope?.actor ?? null;
    const spell = scope?.item?.id ? scope.item : null;
    return {
      casterUuid: caster?.uuid ?? null,
      casterName: caster?.name ?? '',
      spellId: spell?.id ?? null,
      spellName: spell?.name ?? scope?.itemName ?? '',
      held: scope?.focusHeld !== false,
    };
  }

  /** Localized name of a status id. */
  static #statusLabel(id) {
    return game.i18n.localize(CONFIG.statusEffects?.find(s => s.id === id)?.name ?? id);
  }

  /**
   * Put `statusId` on every Target of the Cast.
   * @param {object} scope - macro scope: actor (caster), item (Spell), targets, spellDamageDice
   * @param {string} statusId
   * @param {Actor[]} [targets] - defaults to the scope's Targets
   */
  static async apply(scope, statusId, targets = this.#targetActors(scope)) {
    const def = CONFIG.statusEffects?.find(s => s.id === statusId);
    if (!def) return macroNotify('warn', game.i18n.format('VAGABOND.SpellTracker.Unavailable', { status: statusId }));
    if (!targets.length) return this.#noTarget(scope);

    const stamp = this.#stamp(scope);
    const opts = this.TRACKERS[statusId] ?? {};

    // Tempo: 5' per die of the Cast (dice scaling)
    const perDie = opts.speedPerDie;
    const dice = Math.max(1, Number(scope.spellDamageDice) || 1);
    const speed = perDie ? perDie * dice : null;
    const crit = !!scope?.isCritical;
    const lines = [];

    for (const actor of targets) {
      if (opts.unlessImmune && this.#immuneToDamage(actor, opts.unlessImmune)) {
        lines.push(game.i18n.format('VAGABOND.SpellTracker.TypeImmune', {
          target: foundry.utils.escapeHTML(actor.name),
          type: game.i18n.localize(CONFIG.VAGABOND.damageTypes?.[opts.unlessImmune] ?? opts.unlessImmune),
        }));
        continue;
      }
      const ids = [statusId, ...(crit && opts.critAlso ? [opts.critAlso] : [])];
      if (!actor.isOwner && !game.user.isGM) {
        // runAsGM relays to the GM; without one, a player can only reach their own Beings
        for (const id of ids) GMRelay.send('vagabond.applyStatus', { actorUuid: actor.uuid, statusId: id, active: true });
        continue;
      }
      for (const id of ids) {
        if (id !== statusId && StatusHelper.isStatusImmune(actor, id)) continue;
        if (!actor.statuses?.has(id)) await actor.toggleStatusEffect(id, { active: true });
        const eff = actor.effects.find(e => e.statuses?.has(id));
        if (!eff) continue;
        const update = { 'flags.vagabond.spellTracker': stamp };
        if (id === statusId && speed !== null) {
          update.name = game.i18n.format('VAGABOND.SpellTracker.TempoName', { speed: `${speed > 0 ? '+' : ''}${speed}` });
          update['system.changes'] = [{ key: 'system.speedModifier', type: 'add', value: String(speed), phase: 'initial', priority: null }];
        }
        await eff.update(update);
      }
      // A Crit's countdown duration (Shrink: Cd6 Rounds, no Focus): the die ends the Tracker
      if (crit && opts.critDuration && !StatusHelper.linkedStatusDice(actor, statusId).length) {
        await StatusHelper._createStatusCountdown(actor, { statusId, duration: opts.critDuration }, stamp.spellName, stamp.casterName);
      }
    }
    await this.#report(scope, lines);
  }

  /** Immune to a damage type: its own Immune list or its worn Armor's (`typeListCovers`). */
  static #immuneToDamage(actor, type) {
    const armor = actor.type === 'character'
      ? actor.items.find(i => i.type === 'equipment' && i.system.equipmentType === 'armor' && i.system.equipped)
      : null;
    const immunities = [...(actor.system.immunities ?? []), ...(armor?.system.immunities ?? [])];
    return VagabondDamagePipeline.typeListCovers(immunities, type);
  }

  /**
   * Bless hit macro: Tracker on the Target Beings, Silvered on the Target Objects (`scope.targetObjects`, the
   * weapons picked in the Cast dialog). On an Imbue delivery card: the Being the imbued weapon hit. Runs on the
   * clicker's client, then relays to the GM with `blessTargets` / `blessWeapons`.
   */
  static async bless(scope) {
    if (Array.isArray(scope?.blessTargets)) return this.#blessApply(scope);
    const beings = this.#targetActors(scope);
    const weapons = (scope?.targetObjects ?? []).filter(i => i?.uuid);
    if (!beings.length && !weapons.length) return this.#noTarget(scope);
    return runMacroFromButton({
      itemUuid: scope?.item?.uuid ?? null,
      itemName: scope?.item?.name ?? scope?.itemName ?? null,
      actorUuid: scope?.actor?.uuid ?? null,
      slot: 'hitMacro',
      command: 'system:spell.bless',
      isCritical: !!scope?.isCritical,
      extraScope: {
        blessTargets: beings.map(a => a.uuid), blessWeapons: weapons.map(w => w.uuid),
        ...(typeof scope?.focusHeld === 'boolean' ? { focusHeld: scope.focusHeld } : {}),
      },
      runAsGM: true,
    });
  }

  /** Bless, GM side: Tracker on the Beings, Silvered on the weapons. */
  static async #blessApply(scope) {
    const resolve = async (uuids) => (await Promise.all((uuids ?? []).map(u => fromUuid(u)))).filter(Boolean);
    const beings = await resolve(scope.blessTargets);
    if (beings.length) await this.apply(scope, 'blessed', beings);

    const stamp = this.#stamp(scope);
    const lines = [];
    for (const weapon of await resolve(scope.blessWeapons)) {
      const same = (e) => e.flags?.vagabond?.spellTracker?.casterUuid === stamp.casterUuid
        && e.flags?.vagabond?.spellTracker?.spellId === stamp.spellId;
      if (!weapon.effects.some(same)) await weapon.createEmbeddedDocuments('ActiveEffect', [this.#silveredEffect(scope, stamp)]);
      lines.push(game.i18n.format('VAGABOND.SpellTracker.Silvered', {
        weapon: foundry.utils.escapeHTML(weapon.name), bearer: foundry.utils.escapeHTML(weapon.actor?.name ?? ''),
      }));
    }
    await this.#report(scope, lines);
  }

  /** "Bless: Silvered" — a "This item" effect: the weapon counts as Silvered (not made of Silver). */
  static #silveredEffect(scope, stamp) {
    return {
      name: game.i18n.localize('VAGABOND.SpellTracker.SilveredName'),
      img: scope?.item?.img ?? 'icons/svg/aura.svg',
      description: game.i18n.localize('VAGABOND.SpellTracker.SilveredDesc'),
      transfer: false,
      flags: { vagabond: { applicationMode: 'self', spellTracker: stamp } },
      system: { changes: [{ key: 'system.countsAs', type: 'add', value: 'silver', phase: 'initial', priority: null }] },
    };
  }

  /** `{kind, value}` of a Being: NPCs by HD, everyone else by Level. */
  static #rank(actor) {
    const kind = game.i18n.localize(actor.type === 'npc' ? 'VAGABOND.SpellTracker.HD' : 'VAGABOND.SpellTracker.Level');
    return { kind, value: SpellLevel.rankOf(actor) };
  }

  /** Short public result card for a Status Spell Cast. */
  static async #report(scope, lines) {
    if (!lines.length) return;
    const title = foundry.utils.escapeHTML(scope?.item?.name ?? scope?.itemName ?? '');
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: scope?.actor ?? null }),
      content: `<div class="vagabond-spell-status-result"><strong>${title}</strong>${lines.map(l => `<p>${l}</p>`).join('')}</div>`,
    });
  }

  /** Give `statusId` unless the Being is Immune to it; returns the result line. */
  static async #give(actor, statusId) {
    const target = foundry.utils.escapeHTML(actor.name);
    const status = this.#statusLabel(statusId);
    if (StatusHelper.isStatusImmune(actor, statusId)) {
      return game.i18n.format('VAGABOND.SpellTracker.StatusImmune', { target, status });
    }
    if (!actor.statuses?.has(statusId)) await actor.toggleStatusEffect(statusId, { active: true });
    return game.i18n.format('VAGABOND.SpellTracker.Applied', { target, status });
  }

  /** Give `statusId` to every Target whose HD / Level is at most `need`. */
  static async #giveByRank(scope, statusId, need) {
    const targets = this.#targetActors(scope);
    if (!targets.length) return this.#noTarget(scope);
    const lines = [];
    for (const actor of targets) {
      const { kind, value } = this.#rank(actor);
      if (value > need) {
        lines.push(game.i18n.format('VAGABOND.SpellTracker.LevelTooHigh', {
          target: foundry.utils.escapeHTML(actor.name), kind, value, need: Math.max(0, need),
        }));
        continue;
      }
      lines.push(await this.#give(actor, statusId));
    }
    await this.#report(scope, lines);
  }

  /**
   * Hold: "For the duration, Targeted Beings with HD no higher than your Level are Paralyzed … Upcast: Your Level
   * for the Cast increases by 1 per Mana spent to upcast." The upcast Mana is the Cast's dice past the first (dice
   * scaling). Objects stay manual.
   */
  static async hold(scope) {
    return this.#giveByRank(scope, 'paralyzed', SpellLevel.fromScope(scope));
  }

  /**
   * Sleep: "Knocks Targets Unconscious (1 Minute, ending early if they take damage or are shaken awake). This
   * doesn't require Focus, and can affect up to (1 + your Level) total HD of conscious Targets that aren't Undead or
   * Immune to Charmed. Upcast: Your Level for the Cast increases by 1 per Mana spent to upcast. Crit: Your Level for
   * the Cast is doubled." Targets fall asleep in Target order while the total HD stays within the budget; the 1 Minute
   * and the early end stay with the table (no Focus: nothing ends it by itself).
   */
  static async sleep(scope) {
    const targets = this.#targetActors(scope);
    if (!targets.length) return this.#noTarget(scope);
    const budget = 1 + SpellLevel.fromScope(scope);
    const lines = [];
    let total = 0;
    for (const actor of targets) {
      const target = foundry.utils.escapeHTML(actor.name);
      if (actor.statuses?.has('unconscious') || actor.statuses?.has('dead')) {
        lines.push(game.i18n.format('VAGABOND.SpellTracker.SleepNotConscious', { target }));
        continue;
      }
      if (RaiseHelper.beingTypeOf(actor) === 'Undead') {
        lines.push(game.i18n.format('VAGABOND.SpellTracker.SleepUndead', { target }));
        continue;
      }
      if (StatusHelper.isStatusImmune(actor, 'charmed')) {
        lines.push(game.i18n.format('VAGABOND.SpellTracker.StatusImmune', { target, status: this.#statusLabel('charmed') }));
        continue;
      }
      const { kind, value } = this.#rank(actor);
      if (total + value > budget) {
        lines.push(game.i18n.format('VAGABOND.SpellTracker.SleepOverBudget', { target, kind, value, left: Math.max(0, budget - total), budget }));
        continue;
      }
      const line = await this.#give(actor, 'unconscious');
      if (actor.statuses?.has('unconscious')) total += value;
      lines.push(line);
    }
    await this.#report(scope, lines);
  }

  /**
   * Zap: "Targets that aren't Immune to Shock are Dazed for the duration. Crit: Targets are Paralyzed, rather than
   * Dazed." A Being Immune to Shock (its own Immune or its worn Armor's) is not affected.
   */
  static async zap(scope) {
    const targets = this.#targetActors(scope);
    if (!targets.length) return this.#noTarget(scope);
    const statusId = scope?.isCritical ? 'paralyzed' : 'dazed';
    const lines = [];
    for (const actor of targets) {
      if (this.#immuneToDamage(actor, 'shock')) {
        lines.push(game.i18n.format('VAGABOND.SpellTracker.ShockImmune', { target: foundry.utils.escapeHTML(actor.name) }));
        continue;
      }
      lines.push(await this.#give(actor, statusId));
    }
    await this.#report(scope, lines);
  }

  /**
   * Cure / Hymn: "If the Target is <Statuses>, the Status ends and they are Immune to these Statuses for the
   * duration." The immunity is one effect on the Target, stamped like a Tracker so it ends with the Focus.
   * @param {object} scope
   * @param {'cure'|'hymn'} key
   */
  static async cure(scope, key) {
    const targets = this.#targetActors(scope);
    if (!targets.length) return this.#noTarget(scope);
    const statuses = this.CURES[key];
    const all = statuses.map(id => this.#statusLabel(id)).join(', ');
    const stamp = this.#stamp(scope);
    const spell = stamp.spellName || key;
    const lines = [];
    for (const actor of targets) {
      const ended = statuses.filter(id => actor.statuses?.has(id));
      for (const id of ended) await StatusHelper.removeStatus(actor, id);
      // One immunity effect per Spell and Target: a recast replaces it
      const old = actor.effects.filter(e => e.flags?.vagabond?.spellImmunity === key).map(e => e.id);
      if (old.length) await actor.deleteEmbeddedDocuments('ActiveEffect', old);
      await actor.createEmbeddedDocuments('ActiveEffect', [{
        name: game.i18n.format('VAGABOND.SpellTracker.ImmuneName', { spell, statuses: all }),
        img: scope?.item?.img ?? 'icons/svg/aura.svg',
        description: game.i18n.format('VAGABOND.SpellTracker.ImmuneDesc', { statuses: all }),
        system: { changes: statuses.map(id => ({ key: 'system.statusImmunities', type: 'add', value: id, phase: 'initial', priority: null })) },
        flags: { vagabond: { spellTracker: stamp, spellImmunity: key } },
      }]);
      const target = foundry.utils.escapeHTML(actor.name);
      lines.push(ended.length
        ? game.i18n.format('VAGABOND.SpellTracker.Cured', { target, statuses: ended.map(id => this.#statusLabel(id)).join(', '), all })
        : game.i18n.format('VAGABOND.SpellTracker.CuredNone', { target, all }));
    }
    await this.#report(scope, lines);
  }

  /** Every actor that can carry a Tracker: sidebar actors + unlinked token actors on every scene. */
  static #actors() {
    return [
      ...game.actors.contents,
      ...game.scenes.contents.flatMap(s => s.tokens.contents.filter(t => !t.actorLink && t.actor).map(t => t.actor)),
    ];
  }

  /**
   * The caster stopped Focusing on these Spells: remove every effect those Casts applied (FocusLink stamps —
   * Trackers, statuses, immunities, Silvered…). `held: false` = a Crit made it continual / 1 Minute: it stays.
   */
  static async #onFocusDropped(caster, spellIds) {
    const fromCast = (src) => src && src.held !== false && src.casterUuid === caster.uuid && spellIds.includes(src.spellId);
    for (const actor of this.#actors()) {
      const effects = actor.effects.filter(e => fromCast(e.flags?.vagabond?.spellTracker));
      // Another cleanup may remove the same effect meanwhile (a Spell area's statuses go with the area)
      if (effects.length) await actor.deleteEmbeddedDocuments('ActiveEffect', effects.map(e => e.id).filter(id => actor.effects.has(id)))
        .catch(err => console.warn('vagabond | Focus drop: effect already gone', err));
      // Countdown dice linked to a status that ended with the Focus go too
      for (const statusId of new Set(effects.flatMap(e => [...(e.statuses ?? [])]))) {
        for (const die of StatusHelper.linkedStatusDice(actor, statusId)) await die.delete();
      }
      for (const item of actor.items) {
        const itemIds = item.effects.filter(e => fromCast(e.flags?.vagabond?.spellTracker)).map(e => e.id);
        if (itemIds.length) await item.deleteEmbeddedDocuments('ActiveEffect', itemIds);
      }
    }
  }

  /** Register the hooks. Synchronous, called once at module load. */
  static registerHooks() {
    // Doom: "The Targets can't regain HP." HP healing applied to a doomed Being restores nothing
    Hooks.on('vagabond.preDamageApply', (ctx) => {
      if (!ctx?.actor?.statuses?.has('doomed')) return;
      if (VagabondDamagePipeline.getRestorativeResource(ctx.damageType) !== 'hp') return;
      ctx.amount = 0;
    });
    Hooks.on('preUpdateActor', (actor, changes, options) => {
      if (!foundry.utils.hasProperty(changes, 'system.focus.spellIds')) return;
      options.vagabondFocusBefore = [...(actor.system.focus?.spellIds ?? [])];
    });
    Hooks.on('updateActor', (actor, changes, options) => {
      const before = options.vagabondFocusBefore;
      if (!before || !isActiveGM()) return;
      const now = actor.system.focus?.spellIds ?? [];
      const dropped = before.filter(id => !now.includes(id));
      if (!dropped.length) return;
      this.#onFocusDropped(actor, dropped).catch(err => console.error('vagabond | Spell Trackers: could not clear', err));
      // Other things a Focused Cast keeps up (Polymorph forms: DruidHelper), active GM only
      Hooks.callAll('vagabond.focusDropped', actor, dropped);
    });
  }
}
