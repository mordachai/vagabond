import { classFeatureText } from './feature-text.mjs';
import { StatusHelper } from './status-helper.mjs';
import { RollExpiry } from './roll-expiry.mjs';
import { NoticeChatCards } from './notice-chat-cards.mjs';
import { TargetHelper } from './target-helper.mjs';
import { MovementRules } from './movement-rules.mjs';
import { FlankingHelper } from './flanking-helper.mjs';

/**
 * Gunslinger (Alpha 5) — Deadeye, Bad Medicine, High Noon (optional automation + Deadeye button).
 *
 * Deadeye: "When you make a Ranged attack, you Crit on subsequent Ranged attacks on a d20 roll 1 lower.
 * This can reduce it up to 3 times, and resets if your Turn ends and you didn't hit a Ranged attack that
 * Turn." An actor-owned effect (`flags.vagabond.deadeye = { stacks, grace }`) whose single change lowers
 * the Crit threshold of Ranged attacks (`system.rangedCritBonus` −stacks, read by
 * `VagabondRollBuilder.calculateCritThreshold`). Stacks go 1–3 (Crit on 19 / 18 / 17); no effect = none.
 *   - Auto (`system.deadeyeTrigger`, "Deadeye: Auto"): every Ranged attack, hit or miss, adds a stack;
 *     a hit sets `grace` 1 = this Turn had a Ranged hit. In a started Combat the active GM resets it at
 *     the owner's Turn end when the Turn had no hit (`combatTurnChange`). Outside a Combat nothing counts
 *     Turns, so a roll that is not a Ranged attack or a Save stands in for the Turn ending (RollExpiry).
 *     (User ruling 2026-12-18.)
 *   - Manual: the Deadeye button adds a stack, right-click / effect delete ends it.
 *
 * Bad Medicine: "When you pass a Ranged Attack Check by 10 or more, the Target is Vulnerable and the attack
 * also hits any Beings in a line behind them within the Weapon's Range." Margin = `system.badMedicineMargin`
 * (the class's "Bad Medicine" effect, 10 / 9 / 8; gated by the world Class Automation mode). The Target gets
 * Vulnerable until the Gunslinger's next Turn starts (user ruling 2026-12-18; remembered in
 * `flags.vagabond.badMedicineTargets`, lifted then in a Combat, else by hand). The line behind (`#lineBehind`):
 * every visible token whose footprint the ray from the Gunslinger's token through the Target crosses beyond the
 * Target, within the Weapon's Range (a thrown weapon: Near, or Far when the throw was at Far), not behind a wall
 * that blocks movement. They join the attack's Targets before its damage rolls (same damage, their own Saves);
 * Vulnerable stays on the Target alone.
 *
 * "Ranged attack" = an attack rolled with the Ranged skill (user ruling 2026-12-18): a melee weapon thrown with
 * Ranged counts, thrown with a melee skill doesn't. Rolls read `ctx.rollKey`; damage reads the card's rolled
 * skill (`VagabondDamageHelper.attackSkillOf` → `postDamageApply` `ctx.attackSkill`).
 *
 * High Noon (`system.highNoonTrigger`, "High Noon: Auto"): killing a non-allied Being with a Ranged attack
 * posts a card: you can make another attack.
 *
 * Grit and Headshot need no code here: Active Effects feed `statusResistances` (Favor on those Saves),
 * `critExplodeSkills` / `critDamageBonusBySkill` (damage pipeline) and `critIgnoresArmorSkills` (damage math).
 */

const RANGED = 'ranged';
const MAX_STACKS = 3;
/**
 * Own Turn-ends a Ranged hit keeps Deadeye alive for. 1 = the Turn-end of the Turn you hit in
 * (Alpha 5: "resets if your Turn ends and you didn't hit a Ranged attack that Turn").
 */
const GRACE_TURNS = 1;

export class GunslingerHelper {

  static #L(key, data = {}) {
    return game.i18n.format(`VAGABOND.Deadeye.${key}`, data);
  }

  /** Does this actor have the auto-Deadeye automation on? */
  static isAuto(actor) {
    return actor?.type === 'character' && actor.system?.deadeyeTrigger === true;
  }

  /** The Deadeye effect currently on the actor, if any. */
  static effect(actor) {
    return actor?.effects?.find(e => e.flags?.vagabond?.deadeye) ?? null;
  }

  /** Current Deadeye stacks (0 = none). A switched-off Deadeye effect counts as none. */
  static stacks(actor) {
    const eff = this.effect(actor);
    return eff && !eff.disabled ? (eff.flags?.vagabond?.deadeye?.stacks ?? 0) : 0;
  }

  /**
   * End Deadeye (feature button right-click / glowing button). Works in any mode, no Combat needed.
   * @param {Actor} actor
   */
  static async end(actor, reason) {
    if (!this.#canWrite(actor)) {
      ui.notifications.warn(this.#L('NotYours'));
      return;
    }
    const eff = this.effect(actor);
    if (!eff) return;
    if (actor.effects.get(eff.id)) await eff.delete();
    await NoticeChatCards.featureCard(actor, {
      title: this.#L('Title'),
      description: `<p>${this.#L('Ended', { name: actor.name })}${reason ? ` ${RollExpiry.reasonText(reason)}` : ''}</p>`,
    });
  }

  /** Stacks after one more Ranged hit — for the card tag shown before the update lands. */
  static nextStacks(actor) {
    return Math.min(MAX_STACKS, this.stacks(actor) + 1);
  }

  /** Can the current user write to this actor's effects? */
  static #canWrite(actor) {
    return !!actor && (actor.isOwner || game.user.isGM);
  }

  /** Book text of a class feature, for chat cards (by button command or scaleKey: never by name). */
  static #featureText(actor, name) {
    const key = { Deadeye: { command: 'gunslinger.deadeye' }, 'Bad Medicine': { scaleKey: 'bad-medicine' } }[name] ?? {};
    return classFeatureText(actor, key);
  }

  /** Is the actor in a started Combat (Turns are counted)? */
  static #inCombat(actor) {
    return !!game.combat?.started && !!game.combat.combatants.find(c => c.actor?.id === actor?.id);
  }

  /** Effect data for `stacks` Deadeye. */
  static #data(actor, deadeye) {
    return {
      name: `${this.#L('Title')} (${deadeye.stacks})`,
      img: 'icons/svg/target.svg',
      description: `<p>${this.#L('EffectText', { n: deadeye.stacks, crit: 20 - deadeye.stacks })}</p>`,
      origin: actor.uuid,
      system: { changes: [{ key: `system.${RANGED}CritBonus`, type: 'add', value: `-${deadeye.stacks}` }] },
      // v14 tokens only draw non-temporary effects set to ALWAYS (a manual create must set it)
      showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS,
      flags: { vagabond: { deadeye } },
    };
  }

  /**
   * Set Deadeye to `stacks` (clamped 0–3; 0 removes it). Creates / updates the actor effect.
   * @param {Actor} actor
   * @param {number} stacks
   * @param {{grace?: number}} [opts] - Turns of survival without a Ranged hit (auto mode)
   * @returns {Promise<number>} the stacks now in place
   */
  static async setStacks(actor, stacks, { grace } = {}) {
    const n = Math.clamp(Math.trunc(Number(stacks)) || 0, 0, MAX_STACKS);
    let existing = this.effect(actor);
    // A switched-off effect is stale state: drop it and start fresh
    if (existing?.disabled) {
      if (actor.effects.get(existing.id)) await existing.delete();
      existing = null;
    }
    if (n === 0) {
      if (existing && actor.effects.get(existing.id)) await existing.delete();
      return 0;
    }
    const deadeye = { stacks: n, grace: grace ?? existing?.flags?.vagabond?.deadeye?.grace ?? 0 };
    const data = this.#data(actor, deadeye);
    if (existing) {
      await existing.update({
        name: data.name,
        description: data.description,
        'system.changes': data.system.changes,
        'flags.vagabond.deadeye': deadeye,
      });
    } else {
      await actor.createEmbeddedDocuments('ActiveEffect', [data]);
    }
    return n;
  }

  /* -------------------------------------------- */
  /*  Automatic parts                             */
  /* -------------------------------------------- */

  /**
   * A weapon check was rolled (`vagabond.postD20Roll`). Any Ranged attack builds Deadeye; a hit marks the
   * Turn as having one (grace). Bad Medicine checks the margin of a hit.
   */
  static #onRoll(ctx) {
    const actor = ctx?.actor;
    if (ctx?.rollType !== 'weapon' || ctx.rollKey !== RANGED) return;
    if (ctx.isSuccess) this.#badMedicine(ctx);
    if (!this.isAuto(actor) || !this.#canWrite(actor)) return;

    ctx.extraTags?.push({ label: this.#L('Tag', { n: this.nextStacks(actor) }), cssClass: 'tag-range' });

    this.setStacks(actor, this.stacks(actor) + 1, ctx.isSuccess ? { grace: GRACE_TURNS } : {})
      .catch(err => console.error('vagabond | Deadeye: could not update stacks', err));
  }

  /** The margin a Ranged Attack Check must pass by for Bad Medicine (0 = off right now). */
  static badMedicineMargin(actor) {
    return actor?.type === 'character' ? Number(actor.system?.badMedicineMargin) || 0 : 0;
  }

  /**
   * Bad Medicine: a Ranged hit that passed by the margin makes its Target Vulnerable, and the Beings in a line
   * behind it join the attack's Targets. Synchronous on purpose: `ctx.targets` is the array the damage roll and
   * the attack card read next.
   */
  static #badMedicine(ctx) {
    const attacker = ctx.actor;
    const margin = this.badMedicineMargin(attacker);
    if (margin <= 0 || !this.#canWrite(attacker)) return;
    if ((ctx.roll?.total ?? 0) - (ctx.difficulty ?? 0) < margin) return;
    const stored = ctx.targets?.[0];
    const target = game.scenes.get(stored?.sceneId)?.tokens.get(stored?.tokenId)?.actor;
    if (!target) return;
    let line = [];
    try {
      line = this.#lineBehind(attacker, stored, ctx.item, ctx.targets);
    } catch (err) {
      console.error('vagabond | Bad Medicine: line behind the Target failed', err);
    }
    for (const token of line) {
      ctx.targets.push({ tokenId: token.id, sceneId: token.scene.id, actorId: token.actor?.id, actorName: token.name, actorImg: token.document.texture.src });
    }
    this.#applyBadMedicine(attacker, target, margin, line.map(t => t.name))
      .catch(err => console.error('vagabond | Bad Medicine failed', err));
  }

  /**
   * Tokens in a line behind the Target, within the Weapon's Range: the ray from the attacker's token centre
   * through the Target's centre crosses their footprint past the Target. Current scene only; hidden, dead and
   * already-targeted tokens and the attacker are skipped; a wall that blocks movement stops the line.
   * @param {Actor} attacker
   * @param {{tokenId: string, sceneId: string}} stored - the attack's first Target
   * @param {Item} weapon
   * @param {object[]} targets - the attack's stored Targets
   * @returns {Token[]} nearest first
   */
  static #lineBehind(attacker, stored, weapon, targets) {
    if (!canvas?.ready || stored.sceneId !== canvas.scene?.id) return [];
    const targetToken = canvas.tokens.get(stored.tokenId);
    const own = attacker.getActiveTokens(true);
    const from = own.find(t => t.controlled) ?? own[0];
    if (!targetToken || !from) return [];
    const a = from.center;
    const b = targetToken.center;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (!len) return [];
    const dir = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };

    // The Weapon's Range: its own, or a throw's (Near; Far when this throw already reached past Near)
    const option = weapon ? MovementRules.weaponOption(weapon) : { feet: Infinity };
    let rangeFeet = Math.max(option.feet, option.thrownFeet ?? 0);
    if (option.farHinder && FlankingHelper.distanceFeet(from, targetToken) > rangeFeet) rangeFeet = Infinity;
    const feetPerPx = (canvas.scene.grid.distance || 5) / canvas.grid.size;
    const reachPx = Number.isFinite(rangeFeet)
      ? rangeFeet / feetPerPx + Math.max(from.w, from.h)
      : Math.hypot(canvas.dimensions.width, canvas.dimensions.height);
    const end = { x: a.x + dir.x * reachPx, y: a.y + dir.y * reachPx };

    const taken = new Set(targets.map(t => t.tokenId));
    const hits = [];
    for (const token of canvas.tokens.placeables) {
      if (token === from || taken.has(token.id) || !token.actor || token.document.hidden) continue;
      if (token.actor.statuses?.has('dead')) continue;
      const c = token.center;
      const along = (c.x - b.x) * dir.x + (c.y - b.y) * dir.y;
      if (along <= 0) continue;
      if (!this.#rayCrosses(token.bounds, b, end, dir, c)) continue;
      if (FlankingHelper.distanceFeet(from, token) > rangeFeet) continue;
      if (CONFIG.Canvas.polygonBackends.move.testCollision(a, c, { type: 'move', mode: 'any' })) continue;
      hits.push({ token, along });
    }
    return hits.sort((x, y) => x.along - y.along).map(h => h.token);
  }

  /** Does the segment `p`→`q` cross the rectangle? (Foundry's Rectangle test, else centre-to-ray distance.) */
  static #rayCrosses(rect, p, q, dir, center) {
    if (typeof rect?.lineSegmentIntersects === 'function') return rect.lineSegmentIntersects(p, q, { inside: true });
    const perp = Math.abs((center.x - p.x) * dir.y - (center.y - p.y) * dir.x);
    return perp <= Math.max(rect.width, rect.height) / 2;
  }

  static async #applyBadMedicine(attacker, target, margin, lineNames = []) {
    const title = this.#L('BadMedicineTitle');
    const tokenName = attacker.token?.name ?? attacker.getActiveTokens(true)[0]?.name ?? attacker.name;
    const result = await StatusHelper.applyStatus(target, { statusId: 'vulnerable' }, false, title,
      { skipSaveRoll: true, sourceActorName: tokenName });
    if (result.outcome === 'applied') {
      const key = target.token?.uuid ?? target.uuid;
      const list = attacker.getFlag('vagabond', 'badMedicineTargets') ?? [];
      if (!list.includes(key)) await attacker.setFlag('vagabond', 'badMedicineTargets', [...list, key]);
    } else if (result.outcome !== 'already_active' && result.outcome !== 'immune' && !lineNames.length) {
      return;
    }
    const line = lineNames.length ? `<p>${this.#L('BadMedicineLine', { names: lineNames.join(', ') })}</p>` : '';
    await NoticeChatCards.featureCard(attacker, {
      title,
      description: `<p>${this.#L(result.outcome === 'immune' ? 'BadMedicineImmune' : 'BadMedicineLanded', { name: attacker.name, target: target.name, n: margin })}</p>`
        + line + this.#featureText(attacker, 'Bad Medicine'),
    });
  }

  /** `combatTurnChange`: the Gunslinger's Turn began — lift the Vulnerable Bad Medicine caused. */
  static async onTurnStart(combat, prior, current) {
    if (!game.user.isActiveGM) return;
    const actor = combat.combatants.get(current?.combatantId)?.actor;
    const list = actor?.getFlag?.('vagabond', 'badMedicineTargets');
    if (!list?.length) return;
    for (const uuid of list) {
      try {
        const doc = await fromUuid(uuid);
        const targetActor = doc?.actor ?? doc;
        if (targetActor && StatusHelper.actorHasStatus(targetActor, 'vulnerable')) await StatusHelper.removeStatus(targetActor, 'vulnerable');
      } catch (err) {
        console.warn('vagabond | Bad Medicine: could not lift Vulnerable from', uuid, err);
      }
    }
    await actor.unsetFlag('vagabond', 'badMedicineTargets');
  }

  /**
   * End of a combatant's Turn (core `combatTurnChange`, active GM only): Deadeye resets unless
   * the Gunslinger hit a Ranged attack that Turn.
   * @param {Combat} combat
   * @param {{combatantId: string}} previous
   */
  static async onTurnEnd(combat, previous) {
    if (!game.user.isActiveGM) return;
    const actor = combat.combatants.get(previous?.combatantId)?.actor;
    if (!this.isAuto(actor)) return;
    const eff = this.effect(actor);
    if (!eff) return;

    const grace = eff.flags?.vagabond?.deadeye?.grace ?? 0;
    if (grace > 0) {
      await eff.update({ 'flags.vagabond.deadeye.grace': grace - 1 });
      return;
    }
    await eff.delete();
    await NoticeChatCards.featureCard(actor, {
      title: this.#L('Title'),
      description: `<p>${this.#L('Reset', { name: actor.name })}</p>`,
    });
  }

  /**
   * Damage was applied (`vagabond.postDamageApply`): an attacker with High Noon automation who just
   * dropped a non-allied target to 0 HP with a Ranged attack (`ctx.attackSkill` = the skill the attack was
   * rolled with) gets the "make another attack" card.
   */
  static #onDamageApplied(ctx) {
    const attacker = ctx?.attackerActor ?? ctx?.sourceItem?.actor;
    if (!attacker || attacker === ctx.actor) return;
    if (attacker.type !== 'character' || attacker.system?.highNoonTrigger !== true || !this.#canWrite(attacker)) return;
    if (!((ctx.oldHp ?? 0) > 0 && (ctx.newHp ?? 1) <= 0)) return;
    if (ctx.attackSkill !== RANGED || TargetHelper.sameSide(attacker, ctx.actor)) return;
    this.highNoon(attacker, ctx.actor)
      .catch(err => console.error('vagabond | High Noon card failed', err));
  }

  /* -------------------------------------------- */
  /*  Feature buttons                             */
  /* -------------------------------------------- */

  /** Deadeye feature button (`system:gunslinger.deadeye`): add one stack by hand. */
  static async deadeye({ actor }) {
    if (!actor?.isOwner) {
      ui.notifications.warn(this.#L('NotYours'));
      return;
    }
    // Auto-Deadeye already adds a stack per Ranged attack — a manual +1 would count it twice
    if (this.isAuto(actor)) {
      ui.notifications.warn(this.#L('AutoOn', { name: actor.name }));
      return;
    }
    if (this.stacks(actor) >= MAX_STACKS) {
      ui.notifications.warn(this.#L('Max', { name: actor.name }));
      return;
    }
    const n = await this.setStacks(actor, this.stacks(actor) + 1);
    await NoticeChatCards.featureCard(actor, {
      title: this.#L('Title'),
      description: `<p>${this.#L('Raised', { name: actor.name, n })}</p>${this.#featureText(actor, 'Deadeye')}`,
    });
  }

  /** High Noon (auto): a Ranged kill lets the Gunslinger make another attack. */
  static async highNoon(actor, victim) {
    await NoticeChatCards.featureCard(actor, {
      title: this.#L('HighNoonTitle'),
      description: `<p>${this.#L('HighNoonDone', { name: actor.name, target: victim?.name ?? '' })}</p>`,
    });
  }

  /** Register the hooks. Synchronous, called once at module load. */
  static registerHooks() {
    Hooks.on('vagabond.postD20Roll', (ctx) => this.#onRoll(ctx));
    // Outside a Combat nothing counts Turns: a roll that is not a Ranged attack (or a Save) stands in for
    // the Turn ending, after that roll used the stacks. In a Combat only the Turn-end check resets it.
    RollExpiry.register('deadeye', {
      applies: (actor) => this.isAuto(actor) && this.stacks(actor) > 0 && !this.#inCombat(actor),
      decide: (ctx, kind) => {
        if (kind === 'save') return undefined;
        return (kind === 'attack' && ctx.rollKey === RANGED) ? 'keep' : 'end';
      },
      end: (actor, reason) => this.end(actor, reason),
    });
    Hooks.on('vagabond.postDamageApply', (ctx) => this.#onDamageApplied(ctx));
    Hooks.on('combatTurnChange', (combat, previous, current) => {
      this.onTurnEnd(combat, previous);
      this.onTurnStart(combat, previous, current);
    });
  }
}
