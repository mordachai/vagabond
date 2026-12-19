import { VagabondDiceAppearance } from './dice-appearance.mjs';
import { consumeUsedEffects } from './use-effects.mjs';
import { FeatureRules } from './feature-rules.mjs';
import { isAxe } from './weapon-rules.mjs';

/**
 * Unified Damage Pipeline
 *
 * Single assembly line for ALL damage rolls in the system — weapon attacks,
 * spell casts, alchemical uses, NPC actions, and raw item damage buttons.
 * Every site builds a descriptor and calls `VagabondDamagePipeline.rollDamage(d)`;
 * the canonical ingredient order lives here and nowhere else.
 *
 * Canonical step order:
 *   1. baseFormula (blank → null return, e.g. a no-damage weapon like the Net)
 *   2. die-size bump (regex on the first NdX term)
 *   3. crit stat bonus (negatives included)
 *   4. always-on crit dice (`rollData.critBonusDice` from the weapon's on-use effects, e.g. Vicious)
 *   4b. skill-scoped flat Weapon damage (`weaponDamageBonusBySkill`, Bracers of Archery)
 *   5. type-bucket universal flat + dice bonuses
 *   6. legacy universal flat + dice bonuses
 *   7. weakness pre-roll (+1 source die when EVERY target is weak to the type)
 *   8. Roll construction → colorset → evaluate → weakness-die marking
 *   9. manual dice explosion
 *  10. per-die flat bonus (counted post-explosion, doubled vs listed beingTypes)
 *  10b. per-die penalty (Frightened: `damageDiePenalty`, harmful damage only, each die floors at 0)
 *  11. metadata stash (_weaknessPreRolled, _perDieBonus*, _perDiePenalty*)
 *
 * This module must never import damage-helper.mjs or chat-card.mjs (no cycles).
 */

/** Per-sourceType bonus field buckets (internal for now; may move to CONFIG later). */
const BONUS_BUCKETS = {
  weapon: {
    flat: 'universalWeaponDamageBonus',
    dice: 'universalWeaponDamageDice',
    perDie: 'weaponBonusPerDamageDie',
  },
  spell: {
    flat: 'universalSpellDamageBonus',
    dice: 'universalSpellDamageDice',
    perDie: 'spellBonusPerDamageDie',
  },
  alchemical: {
    flat: 'universalAlchemicalDamageBonus',
    dice: 'universalAlchemicalDamageDice',
    perDie: 'alchemicalBonusPerDamageDie',
  },
  // npc/generic: legacy universals + bonusPerDamageDie only (no type bucket)
};

export class VagabondDamagePipeline {

  /**
   * Roll damage for any source through the canonical pipeline.
   *
   * @param {object} d - Damage descriptor
   * @param {Actor}  d.actor - Attacking actor (required)
   * @param {Item|null} [d.item=null] - Source item (weapon/spell/alchemical); null for NPC actions
   * @param {number|null} [d.actionIndex=null] - NPC action index when item is null
   * @param {string} d.baseFormula - Starting formula (grip-resolved / dice-count-resolved; a flat number is fine)
   * @param {'weapon'|'spell'|'alchemical'|'npc'|'generic'} [d.sourceType='generic']
   * @param {string|null} [d.damageType=null] - Damage type key, or '-' for typeless
   * @param {boolean} [d.isCritical=false]
   * @param {string|null} [d.statKey=null] - Stat key for the crit damage bonus
   * @param {string|null} [d.skillKey=null] - Skill the attack was rolled with (weapon attacks); scopes
   *   the per-skill Crit rules (`critExtraDiceBySkill`, `critDamageBonusBySkill`, `critExplodeSkills`)
   * @param {object|null} [d.rollData=null] - Defaults to item-effects roll data when item given
   * @param {Array} [d.targets=[]] - targetsAtRollTime ({tokenId, sceneId} objects); gates weakness
   *   pre-roll and per-die doubling
   * @param {number} [d.dieSizeBonus=0] - Bump applied to the first die term (weapon skill die-size bonus)
   * @param {boolean} [d.weaponLinked=false] - NPC action linked to a weapon → weapon bucket also applies
   * @param {boolean} [d.explodeAll=false] - Every damage die Explodes on its highest face (step 9; Lethal Weapon)
   * @param {object} [d.options={}] - Step toggles: weaknessPreRoll/explode/perDieBonus/typeBonuses (all default true)
   * @returns {Promise<Roll|null>} Evaluated Roll with _weaknessPreRolled + _perDieBonus* stashed, or null
   */
  static async rollDamage(d) {
    // Extension point: mutate the descriptor (baseFormula, isCritical, targets,
    // options, ...) or return false to cancel the roll entirely.
    if (Hooks.call('vagabond.preDamageRoll', d) === false) return null;

    const {
      actor,
      item = null,
      actionIndex = null,
      baseFormula,
      sourceType = 'generic',
      damageType = null,
      isCritical = false,
      statKey = null,
      targets = [],
      dieSizeBonus = 0,
      weaponLinked = false,
    } = d;
    const options = {
      weaknessPreRoll: true, explode: true, perDieBonus: true, typeBonuses: true,
      ...(d.options ?? {}),
    };

    // 1. Base formula
    if (!baseFormula || String(baseFormula).trim() === '') return null;
    let formula = String(baseFormula).trim();

    // Roll data: on-use item effects (Keen etc.) apply to the whole formula
    const rollData = d.rollData
      ?? (item ? actor.getRollDataWithItemEffects(item, { targets: this.getTargetActorsFromStored(targets) }) : actor.getRollData());

    // 2. Die-size bump (first NdX term only)
    formula = this._applyDieSizeBump(formula, dieSizeBonus);

    // 2a. Defense Weapons (Vanguard Wall, A5 "your equipped Defense Weapons"): the dice grow whole
    // sizes along the weapon die table. Indestructible (step 10) has no equipped clause.
    const isDefenseWeapon = sourceType === 'weapon' && !!d.item?.system?.properties?.includes?.('Defense');
    if (isDefenseWeapon && d.item.system.equipped) formula = this._stepDice(formula, actor.system?.defenseWeaponDieStep);

    // 2b. Skill-scoped die size (Pugilist Title Holder): that skill's weapon dice are at least this size
    if (sourceType === 'weapon' && d.skillKey) formula = this._raiseDiceTo(formula, actor.system?.weaponDieBySkill?.[d.skillKey]);

    // 2c. Extra Weapon dice of the weapon's own size (Potion of Growth: "an extra die of damage")
    const growDice = sourceType === 'weapon' ? Math.trunc(Number(actor.system?.weaponExtraDice)) || 0 : 0;
    const growDie = growDice > 0 ? formula.match(/d(\d+)/) : null;
    if (growDie) formula += ` + ${growDice}d${growDie[1]}`;

    // 3. Crit stat bonus (negatives included; 0 contributes nothing)
    if (isCritical && statKey) {
      const statValue = rollData.stats?.[statKey]?.value || 0;
      if (statValue !== 0) formula += ` + ${statValue}`;
    }

    // 4. Always-on crit properties (fire regardless of the Luck/benefit toggle)
    if (isCritical) {
      for (const bonus of this.collectCritAlwaysOnBonuses(rollData, formula)) {
        formula += ` + ${bonus.formula}`;
      }
      // Skill-scoped extra crit dice (Pugilist Fisticuffs' Vicious): N dice matching the first die
      const extraDice = this.critExtraDiceFor(actor, d.skillKey, formula);
      if (extraDice) formula += ` + ${extraDice}`;
      // Skill-scoped flat crit bonus (Gunslinger Grit: "+1 bonus to damage", +1 every 4 Levels)
      const critBonus = d.skillKey ? Math.trunc(Number(actor.system?.critDamageBonusBySkill?.[d.skillKey])) || 0 : 0;
      if (critBonus) formula += ` + ${critBonus}`;
    }

    // 4b. Skill-scoped flat Weapon damage bonus (Bracers of Archery "Marksmanship 2: +2 bonus to Ranged Weapon damage")
    if (sourceType === 'weapon' && d.skillKey && options.typeBonuses) {
      const skillBonus = Math.trunc(Number(actor.system?.weaponDamageBonusBySkill?.[d.skillKey])) || 0;
      if (skillBonus) formula += ` ${skillBonus < 0 ? '-' : '+'} ${Math.abs(skillBonus)}`;
    }

    // 5. + 6. Universal bonuses (type bucket, then legacy)
    let healingApplied = false;
    if (options.typeBonuses) {
      const buckets = [];
      if (BONUS_BUCKETS[sourceType]) buckets.push(BONUS_BUCKETS[sourceType]);
      if (sourceType === 'npc' && weaponLinked) buckets.push(BONUS_BUCKETS.weapon);
      // Read from the roll data when it carries the field: it is the actor's value plus this item's
      // on-use effects (an attached Relic's "(+1) Weapon" only counts for attacks with that weapon).
      const fromRollData = (key) => rollData?.[key] ?? actor.system[key];
      for (const bucket of buckets) {
        formula = this._appendBonusFields(formula, fromRollData(bucket.flat), fromRollData(bucket.dice));
      }
      formula = this._appendBonusFields(formula, actor.system.universalDamageBonus, actor.system.universalDamageDice);

      // Feature bonus on NPC attacks (a Druid's Beast form adds the Druid's Savagery bonus)
      if (sourceType === 'npc') {
        const beastBonus = FeatureRules.sum('npcDamageBonus', actor);
        if (beastBonus) formula += ` + ${beastBonus}`;
      }

      // Healing bonus dice (e.g. Virtuoso: Inspiration) — HP-restoring rolls only; they explode
      // while `bonusDiceExplode` is on (Bard Climax).
      let healingDice = actor.system.healingBonusDice;
      if (typeof healingDice === 'string' && healingDice.trim() !== '' && this._restoresHp(damageType)) {
        if (actor.system.bonusDiceExplode === true) healingDice = healingDice.replace(/(\d*d\d+)(?![\dx])/g, '$1x');
        formula += ` + ${healingDice}`;
        healingApplied = true;
      }
    }

    // 7. Weakness pre-roll: only when EVERY stored target is weak to the damage type
    let weaknessPreRolled = false;
    if (options.weaknessPreRoll && damageType && damageType !== '-' && targets.length > 0) {
      const targetActors = this.getTargetActorsFromStored(targets);
      if (targetActors.length > 0 && targetActors.every(a => this.isWeakTo(a, damageType, item, actor))) {
        const weakDieSize = this.getDamageSourceDieSize(item, actionIndex, actor);
        formula += ` + 1d${weakDieSize}`;
        weaknessPreRolled = true;
      }
    }

    // 8. Roll → colorset → evaluate → mark weakness die
    const roll = new Roll(formula, rollData);
    VagabondDiceAppearance.applyDamageColorset(roll, damageType);
    await roll.evaluate();
    if (weaknessPreRolled) this.markWeaknessDie(roll);

    // 9. Manual dice explosion
    if (options.explode) {
      let explodeValues = this.getExplodeValues(item, actor, sourceType);
      // Skill-scoped Explode on a Crit (Gunslinger Grit): the highest face, on top of the item's own
      if (isCritical && d.skillKey && actor.system?.critExplodeSkills?.includes?.(d.skillKey)) {
        explodeValues = [...new Set([...(explodeValues ?? []), 'max'])];
      }
      // Skill-scoped Explode on the N highest faces (Pugilist Title Holder: the two highest values)
      const highFaces = sourceType === 'weapon' && d.skillKey ? Math.trunc(Number(actor.system?.weaponHighExplodeBySkill?.[d.skillKey])) || 0 : 0;
      if (highFaces > 0) explodeValues = [...new Set([...(explodeValues ?? []), ...Array.from({ length: highFaces }, (_, i) => i === 0 ? 'max' : `max-${i}`)])];
      // Healing Spells explode on the extra faces from Assured Healer / Radiant Healer
      if (sourceType === 'spell' && this._restoresHp(damageType)) {
        const healingFaces = this.healingExplodeValues(actor);
        if (healingFaces.length) explodeValues = [...new Set([...(explodeValues ?? []), ...healingFaces])];
      }
      // Damage Spells explode on the extra faces from Vehement Magic — real damage only, never
      // restorative (healing / recover / recharge) or untyped '-' rolls
      if (sourceType === 'spell' && this._dealsDamage(damageType)) {
        const damageFaces = this.spellDamageExplodeValues(actor);
        if (damageFaces.length) explodeValues = [...new Set([...(explodeValues ?? []), ...damageFaces])];
      }
      // Weapon damage Explodes on the highest face (Barbarian Rip and Tear, while Berserk)
      const weaponExplode = sourceType === 'weapon' && actor.system?.weaponExplode === true;
      if (weaponExplode) explodeValues = [...new Set([...(explodeValues ?? []), 'max'])];
      // Every damage die of this roll Explodes on its highest face — set by a `vagabond.preDamageRoll` listener
      // (Rogue Lethal Weapon, when Sneak Attack applies)
      if (d.explodeAll === true) explodeValues = [...new Set([...(explodeValues ?? []), 'max'])];
      const diceBefore = explodeValues ? this.countRolledDice(roll) : 0;
      if (explodeValues) await this.manuallyExplodeDice(roll, explodeValues);
      // Each die an Explode added gains a flat bonus (Rip and Tear: "those Exploding dice also gain this bonus")
      const perExploded = sourceType === 'weapon' ? Math.trunc(Number(actor.system?.weaponExplodedDieBonus)) || 0 : 0;
      const exploded = explodeValues ? this.countRolledDice(roll) - diceBefore : 0;
      if (perExploded && exploded > 0) {
        roll._explodedDieBonusPerDie = perExploded;
        roll._explodedDieBonusDiceCount = exploded;
        roll._explodedDieBonusTotal = perExploded * exploded;
        roll._total += roll._explodedDieBonusTotal;
      }
    }

    // 10. Per-die flat bonus (post-explosion count; doubled vs listed beingTypes)
    if (options.perDieBonus) {
      const bucketPerDie = (BONUS_BUCKETS[sourceType] && actor.system[BONUS_BUCKETS[sourceType].perDie])
        || (sourceType === 'npc' && weaponLinked ? actor.system[BONUS_BUCKETS.weapon.perDie] : 0)
        || 0;
      const universalPerDie = actor.system.bonusPerDamageDie || 0;
      // Defense Weapons (Vanguard Indestructible) carry their own per-die bonus
      const defensePerDie = isDefenseWeapon ? Number(actor.system?.defenseWeaponBonusPerDie) || 0 : 0;
      let totalPerDie = bucketPerDie + universalPerDie + defensePerDie;
      if (totalPerDie !== 0 && this.shouldDoublePerDieBonus(actor, targets)) totalPerDie *= 2;
      if (totalPerDie !== 0) {
        const diceCount = this.countRolledDice(roll);
        roll._perDieBonusPerDie = totalPerDie;
        roll._perDieBonusDiceCount = diceCount;
        roll._perDieBonusTotal = totalPerDie * diceCount;
        roll._total += roll._perDieBonusTotal;
      }
    }

    // 10b. Per-die penalty on dealt damage (Frightened, Alpha 3 p. 11: "-2 penalty to each
    // damage die it deals"). Harmful damage only; a die (plus its per-die bonus) floors at 0.
    if (!this.isRestorativeDamageType(damageType)) {
      this.applyDiePenalty(roll, Number(actor.system?.damageDiePenalty) || 0, roll._perDieBonusPerDie || 0);
    }

    // 11. Metadata stash
    roll._weaknessPreRolled = weaknessPreRolled;

    // Healing bonus dice are spent by the roll that used them (consumeOn: 'heal' effects)
    if (healingApplied) await consumeUsedEffects(actor, 'heal');

    // Informational hook: the evaluated roll and the descriptor that produced it
    Hooks.callAll('vagabond.postDamageRoll', { descriptor: d, roll });
    return roll;
  }

  /* ------------------------------------------------------------------------ */
  /* Formula assembly helpers                                                 */
  /* ------------------------------------------------------------------------ */

  /**
   * Which resource a restorative damage type restores: 'hp' | 'fatigue' | 'mana' | null.
   * Config-driven via CONFIG.VAGABOND.restorativeDamageTypes (homebrew `restorative` flag);
   * the classic healing/recover/recharge triple is the pre-init fallback.
   * @param {string|null} damageType
   * @returns {string|null}
   */
  static getRestorativeResource(damageType) {
    const type = damageType?.toLowerCase() || '';
    const configured = CONFIG.VAGABOND?.restorativeDamageTypes;
    if (configured) return configured[type] ?? null;
    return { healing: 'hp', recover: 'fatigue', recharge: 'mana' }[type] ?? null;
  }

  /**
   * Is this damage type restorative (restores a resource instead of dealing damage)?
   * @param {string|null} damageType
   * @returns {boolean}
   */
  static isRestorativeDamageType(damageType) {
    return this.getRestorativeResource(damageType) !== null;
  }

  /**
   * Is this a real damage type — not untyped ('-' / empty) and not restorative
   * (`CONFIG.VAGABOND.restorativeDamageTypes`: healing / recover / recharge + homebrew)?
   * @param {string} damageType
   * @returns {boolean}
   */
  static _dealsDamage(damageType) {
    const type = damageType?.toLowerCase() || '';
    if (!type || type === '-') return false;
    return !this.isRestorativeDamageType(type);
  }

  static _restoresHp(damageType) {
    return this.getRestorativeResource(damageType) === 'hp';
  }

  /**
   * Bump the size of the FIRST die term in a formula (e.g. bonus 2: "2d6+1" → "2d8+1").
   * @param {string} formula
   * @param {number} dieSizeBonus
   * @returns {string}
   */
  static _applyDieSizeBump(formula, dieSizeBonus) {
    if (!dieSizeBonus) return formula;
    return formula.replace(/(\d*)d(\d+)/, (match, count, size) => {
      const newSize = Math.max(2, parseInt(size) + dieSizeBonus);
      return `${count}d${newSize}`;
    });
  }

  /**
   * Append a flat bonus and a dice bonus (both possibly ArrayField-derived) to a formula.
   * Derived prep normally collapses these (flat → number, dice → joined string), but the
   * Array.isArray guards keep raw source data safe too.
   * @returns {string}
   */
  static _appendBonusFields(formula, flatBonus, diceBonus) {
    const flat = Array.isArray(flatBonus) ? 0 : (flatBonus || 0);
    let dice = diceBonus || '';
    if (Array.isArray(dice)) dice = dice.filter(dd => !!dd).join(' + ');
    if (flat !== 0) formula += ` + ${flat}`;
    if (typeof dice === 'string' && dice.trim() !== '') formula += ` + ${dice}`;
    return formula;
  }

  /**
   * Collect always-on crit dice from `rollData.critBonusDice` — fed by On Use Only
   * Active Effects on the weapon (Vicious = `system.critBonusDice` add `matchDie`).
   * Fire on every crit regardless of the Luck/benefit toggle. Entries are dice
   * formulas; the token `matchDie` means one die matching the first die of the
   * damage formula built so far.
   * @param {object} rollData - Roll data WITH the item's on-use effects applied
   * @param {string} currentFormula - Formula built so far (for `matchDie`)
   * @returns {Array<{formula: string}>}
   */
  static collectCritAlwaysOnBonuses(rollData, currentFormula) {
    const raw = rollData?.critBonusDice;
    const entries = Array.isArray(raw) ? raw : String(raw ?? '').split('+');
    const dieMatch = String(currentFormula).match(/d(\d+)/);
    const bonuses = [];
    for (let entry of entries) {
      entry = String(entry).trim();
      if (!entry || entry === '0') continue;
      if (entry === 'matchDie') entry = dieMatch ? `1d${dieMatch[1]}` : '';
      if (entry) bonuses.push({ formula: entry });
    }
    return bonuses;
  }

  /**
   * Extra crit dice for an attack rolled with `skillKey` — `actor.system.critExtraDiceBySkill`
   * (`{ ranged: 2 }`): that many dice matching the first die of the formula built so far.
   * @param {Actor} actor
   * @param {string|null} skillKey
   * @param {string} currentFormula
   * @returns {string} e.g. "2d8", or '' when none
   */
  static critExtraDiceFor(actor, skillKey, currentFormula) {
    const count = Math.trunc(Number(actor.system?.critExtraDiceBySkill?.[skillKey])) || 0;
    if (!skillKey || count <= 0) return '';
    const die = String(currentFormula).match(/d(\d+)/);
    return die ? `${count}d${die[1]}` : '';
  }

  /* ------------------------------------------------------------------------ */
  /* Dice mechanics                                                           */
  /* ------------------------------------------------------------------------ */

  /**
   * Manually explode dice on specific values (recursive).
   * Bypasses Foundry's x-syntax; 'max' sentinel resolves per-die to its max face,
   * 'max-N' to N faces below it (e.g. 'max-1' on a d6 = 5). A relative face that
   * would land on 1 is dropped so a small die can never explode on every face.
   * @param {Roll} roll - The evaluated roll to explode
   * @param {Array<number|'max'|string>} explodeValues
   * @param {number} maxExplosions - Safety limit
   * @returns {Promise<Roll>}
   */
  static async manuallyExplodeDice(roll, explodeValues, maxExplosions = 100) {
    if (!explodeValues || explodeValues.length === 0) return roll;

    const maxOffsets = [];
    const numericExplodeValues = [];
    for (const v of explodeValues) {
      const rel = typeof v === 'string' ? v.match(/^max(?:-(\d+))?$/) : null;
      if (rel) maxOffsets.push(parseInt(rel[1] ?? 0));
      else numericExplodeValues.push(parseInt(v));
    }
    let explosionCount = 0;

    for (let i = 0; i < roll.terms.length; i++) {
      const term = roll.terms[i];
      if (term.constructor.name !== 'Die') continue;

      const faces = term.faces;
      const explodeSet = new Set(numericExplodeValues);
      for (const off of maxOffsets) {
        if (off === 0 || faces - off > 1) explodeSet.add(faces - off);
      }
      const results = term.results || [];
      const originalLength = results.length;

      for (let j = 0; j < originalLength; j++) {
        const result = results[j];
        if (explodeSet.has(result.result)) {
          result.exploded = true;
          let newRoll = result.result;
          while (explodeSet.has(newRoll) && explosionCount < maxExplosions) {
            explosionCount++;
            const explosionRoll = Math.floor(Math.random() * faces) + 1;
            results.push({
              result: explosionRoll,
              active: true,
              exploded: explodeSet.has(explosionRoll)
            });
            newRoll = explosionRoll;
          }
        }
      }

      term._total = results.reduce((sum, r) => sum + (r.active ? r.result : 0), 0);
    }

    roll._total = roll._evaluateTotal();
    return roll;
  }

  /**
   * Mark the last DiceTerm in a roll as the weakness bonus die (drives the type-icon overlay).
   * The weakness die is always appended LAST to the formula, so the last Die term is it.
   * @param {Roll} roll
   */
  static markWeaknessDie(roll) {
    for (let i = roll.terms.length - 1; i >= 0; i--) {
      const term = roll.terms[i];
      if (term.constructor.name === 'Die') {
        for (const result of term.results) {
          result.weakness = true;
        }
        break;
      }
    }
  }

  /**
   * Explosion values for an item, honoring actor global explode bonuses and the
   * Alchemist's Potency feature (scoped to `sourceType === 'alchemical'` only —
   * unlike `bonuses.globalExplode`, which applies to every damage source).
   * Potency's `craft.alchemicalExplode` is a face COUNT (1 = the highest face from L4;
   * Alpha 3 text is just "can Explode"), added on top of whatever the item authored.
   * @param {Item|null} item
   * @param {Actor|null} actor
   * @param {string|null} [sourceType=null]
   * @returns {Array<number|'max'|string>|null}
   */
  static getExplodeValues(item, actor = null, sourceType = null) {
    let canExplode = item?.system?.canExplode;
    let explodeValuesStr = item?.system?.explodeValues;

    if (actor) {
      // Global values only apply while the global explode is ON — otherwise a
      // permanently-present Override effect would clobber the item's own.
      if (actor.system.bonuses?.globalExplode) {
        canExplode = true;
        const globalValues = actor.system.bonuses?.globalExplodeValues;
        if (globalValues) explodeValuesStr = globalValues;
      }

      // Potency (Alchemist, docs/crafting-plan.md §4.9): grants Explode on
      // Alchemical Items the actor uses, regardless of the item's own authoring.
      const potencyFaces = sourceType === 'alchemical' ? Number(actor.system.craft?.alchemicalExplode) || 0 : 0;
      if (potencyFaces > 0) {
        canExplode = true;
        const potency = Array.from({ length: potencyFaces }, (_, n) => n === 0 ? 'max' : `max-${n}`);
        explodeValuesStr = [explodeValuesStr, ...potency].filter(Boolean).join(',');
      }
    }

    if (!canExplode || !explodeValuesStr) return null;

    const explodeValues = [...new Set(String(explodeValuesStr)
      .split(',')
      .map(v => v.trim().toLowerCase())
      .filter(v => v && (/^max(-\d+)?$/.test(v) || !isNaN(v)))
      .map(v => v.startsWith('max') ? v : parseInt(v)))];

    return explodeValues.length > 0 ? explodeValues : null;
  }

  /**
   * Defense property reduction roll (Alpha 5 p.80): "reduce the damage by the highest roll among
   * your equipped Defense Weapons' damage dice." Every given Defense Weapon rolls its damage
   * dice (Vanguard Wall die steps applied); the reduction is the single highest die result,
   * plus that weapon's flat die bonus (relic "+N to its damage die"), plus Vanguard
   * Indestructible (`defenseWeaponBonusPerDie`, "+N to the damage die") once, plus Shieldmaster
   * (`defenseReductionBonus`, "+N to the damage reduction roll"). Lives here so Defense dice
   * change in ONE place.
   * @param {Actor} actor - The defender (owner of the weapons)
   * @param {Item[]} weapons
   * @returns {Promise<Roll|null>} the best weapon's Roll with `total` = the reduction and
   *   `_defenseParts` [{name, formula, value}] / `_defenseDieBonus` / `_defenseRollBonus` for the
   *   card; null when no weapon has damage
   */
  static async rollDefenseDice(actor, weapons) {
    const rollData = actor.getRollData();
    const parts = [];
    for (const w of weapons) {
      const f = w.system?.currentDamage?.trim();
      if (!f || f === '-') continue;
      // Vanguard Wall (actor) + the weapon's own On Use step (Relic "Ace - Defense": one size larger when using Defense)
      const steps = (Number(actor.system?.defenseWeaponDieStep) || 0) + this.ownDefenseDieStep(actor, w);
      const roll = new Roll(this._stepDice(f, steps), rollData);
      await roll.evaluate();
      const results = roll.dice.flatMap(d => d.results.filter(r => r.active !== false).map(r => r.result));
      // A die's own flat bonus rides with it; a weapon without dice counts as its flat total
      const flat = roll.total - results.reduce((a, b) => a + b, 0);
      const value = results.length ? Math.max(...results) + flat : roll.total;
      parts.push({ name: w.name, formula: roll.formula, value, roll });
    }
    if (!parts.length) return null;
    const best = parts.reduce((a, b) => (b.value > a.value ? b : a));
    const dieBonus = Number(actor.system?.defenseWeaponBonusPerDie) || 0;
    const rollBonus = Number(actor.system?.defenseReductionBonus) || 0;
    const roll = best.roll;
    roll._defenseParts = parts.map(({ name, formula, value }) => ({ name, formula, value }));
    roll._defenseDieBonus = dieBonus;
    roll._defenseRollBonus = rollBonus;
    roll._total = Math.max(0, best.value + dieBonus + rollBonus);
    return roll;
  }

  /**
   * Die sizes a Defense weapon's OWN On Use effects add to its Defense roll (`system.defenseWeaponDieStep` on an
   * On Use Only effect of that weapon, e.g. an attached "Ace - Defense" Relic). Only the Defense reduction roll reads
   * it (book: "when using Defense"); attacks with the weapon keep their die. Disabled effects don't count.
   * @param {Actor} actor
   * @param {Item} weapon
   * @returns {number}
   */
  static ownDefenseDieStep(actor, weapon) {
    let steps = 0;
    for (const effect of actor.getItemEffects?.(weapon) ?? []) {
      for (const c of effect.system?.changes ?? []) {
        if (c.key !== 'system.defenseWeaponDieStep') continue;
        const n = Math.trunc(Number(c.value)) || 0;
        if (c.type === 'add') steps += n;
        else if (c.type === 'subtract') steps -= n;
      }
    }
    return steps;
  }

  /**
   * Grow (or shrink) every NdX term of a formula by whole sizes along `CONFIG.VAGABOND.weaponDieSteps`
   * (d4 → d6 → d8 → d10 → d12), clamped to the table's ends; dice off the table are left alone.
   * @param {string} formula
   * @param {number|undefined} steps
   * @returns {string}
   */
  static _stepDice(formula, steps) {
    const n = Math.trunc(Number(steps));
    const table = CONFIG.VAGABOND?.weaponDieSteps;
    if (!n || !Array.isArray(table) || !table.length) return formula;
    return formula.replace(/(\d*)d(\d+)/g, (match, count, faces) => {
      const i = table.indexOf(Number(faces));
      if (i < 0) return match;
      return `${count}d${table[Math.min(table.length - 1, Math.max(0, i + n))]}`;
    });
  }

  /**
   * Raise every NdX term of a formula to at least dY (never lowers a die; a flat number becomes 1dY). No-op for a missing / invalid size.
   * @param {string} formula
   * @param {number|undefined} size
   * @returns {string}
   */
  static _raiseDiceTo(formula, size) {
    const target = Math.trunc(Number(size));
    if (!target || target < 2) return formula;
    // A flat weapon damage ("1", Unarmed) has no die to raise: it becomes one die of that size
    if (/^\s*\d+\s*$/.test(formula)) return `1d${target}`;
    return formula.replace(/(\d*)d(\d+)/g, (match, count, faces) => (Number(faces) < target ? `${count}d${target}` : match));
  }

  /**
   * Faces the actor's HP-restoring Spell rolls also explode on (`system.healingExplode`):
   * numbers or 'max' / 'max-N', same vocabulary as an item's explodeValues.
   * @param {Actor|null} actor
   * @returns {Array<number|string>}
   */
  static healingExplodeValues(actor) {
    return this._explodeFaces(actor?.system?.healingExplode);
  }

  /**
   * Faces the actor's damage-dealing Spell rolls also explode on (`system.spellDamageExplode`,
   * Vehement Magic: 1). Same vocabulary as healingExplodeValues.
   * @param {Actor|null} actor
   * @returns {Array<number|string>}
   */
  static spellDamageExplodeValues(actor) {
    return this._explodeFaces(actor?.system?.spellDamageExplode);
  }

  /** Normalize an AE-built face list ('1', 'max', 'max-1'…) into explode values. */
  static _explodeFaces(raw) {
    if (!Array.isArray(raw)) return [];
    return [...new Set(raw
      .map(v => String(v).trim().toLowerCase())
      .filter(v => /^max(-\d+)?$/.test(v) || (v !== '' && !isNaN(v)))
      .map(v => v.startsWith('max') ? v : parseInt(v)))];
  }

  /**
   * Can this item's damage dice explode for its owner, by ANY route (item
   * authoring, actor global-explode effects, Potency)? Same check the roll uses,
   * so display and behavior never disagree. Evaluated at call time — never cache
   * on prepared data (actor bonuses derive after the item).
   * @param {Item|null} item
   * @param {Actor|null} [actor] - Defaults to the item's owner
   * @returns {boolean}
   */
  static isExplodable(item, actor = item?.actor ?? null) {
    if (!item) return false;
    const sourceType = item.type === 'spell' ? 'spell'
      : item.system?.equipmentType === 'alchemical' ? 'alchemical' : 'weapon';
    if (this.getExplodeValues(item, actor, sourceType)) return true;
    // Skill-scoped Explode (Title Holder): the skill the owner attacks with (`preferredSkill`, same pick
    // as EquipmentHelper.attackSkillFor, which imports this file), else the weapon's own skill
    if (sourceType === 'weapon') {
      const skills = [item.system?.weaponSkill, ...(item.system?.altSkills ?? [])];
      const preferred = item.getFlag?.('vagabond', 'preferredSkill');
      const skill = preferred && skills.includes(preferred) ? preferred : item.system?.weaponSkill;
      if (Number(actor?.system?.weaponHighExplodeBySkill?.[skill]) > 0) return true;
    }
    if (item.type !== 'spell') return false;
    if (this._restoresHp(item.system?.damageType) && this.healingExplodeValues(actor).length > 0) return true;
    return this._dealsDamage(item.system?.damageType) && this.spellDamageExplodeValues(actor).length > 0;
  }

  /**
   * Display notation for damage that can explode: "2d6" → "2d6!". "-", empty and
   * non-string values pass through. Display only — never feed the result to a Roll.
   * @param {string} formula
   * @param {Item|null} item
   * @param {Actor|null} [actor]
   * @returns {string}
   */
  static markExplode(formula, item, actor = item?.actor ?? null) {
    if (!formula || typeof formula !== 'string') return formula;
    const f = formula.trim();
    if (!f || f === '-' || f.endsWith('!')) return formula;
    return this.isExplodable(item, actor) ? `${f}!` : formula;
  }

  /**
   * Count active die results in an evaluated roll (explosion dice included).
   * @param {Roll} roll
   * @returns {number}
   */
  /**
   * Final value of every active rolled die (explosions included), in roll order.
   * @param {Roll} roll
   * @returns {number[]}
   */
  static rolledDieValues(roll) {
    const values = [];
    for (const term of roll?.terms ?? []) {
      if (term.constructor.name !== 'Die') continue;
      for (const result of (term.results ?? [])) {
        if (result.active !== false) values.push(Number(result.result) || 0);
      }
    }
    return values;
  }

  /**
   * Total a per-die penalty removes from these dice: each die loses up to `penalty`, never
   * dropping below 0 (`perDieBonus` already added to each die counts toward the floor).
   * @param {number[]} dieValues
   * @param {number} penalty - Positive amount per die
   * @param {number} [perDieBonus=0]
   * @returns {number} Positive reduction
   */
  static diePenaltyReduction(dieValues, penalty, perDieBonus = 0) {
    if (!(penalty > 0)) return 0;
    return dieValues.reduce((sum, v) => sum + Math.min(penalty, Math.max(0, v + perDieBonus)), 0);
  }

  /**
   * Apply a per-die penalty to an evaluated roll in place (Frightened) and stash the
   * `_perDiePenalty*` metadata the chat card's badge reads.
   * @param {Roll} roll
   * @param {number} penalty - Positive amount per die
   * @param {number} [perDieBonus=0]
   * @returns {number} Reduction applied
   */
  static applyDiePenalty(roll, penalty, perDieBonus = 0) {
    if (!roll || !(penalty > 0)) return 0;
    const values = this.rolledDieValues(roll);
    const reduction = this.diePenaltyReduction(values, penalty, perDieBonus);
    if (!reduction) return 0;
    roll._perDiePenaltyPerDie = penalty;
    roll._perDiePenaltyDiceCount = values.length;
    roll._perDiePenaltyDice = values;
    roll._perDiePenaltyTotal = reduction;
    roll._total = Math.max(0, roll._total - reduction);
    return reduction;
  }

  /**
   * Frightened on an NPC's flat (statblock) damage: the flat number stands in for the action's
   * dice, so the penalty applies once per die of its roll formula (e.g. "3 (d6)" → -2), floored
   * at 0. Without a roll formula there are no dice to penalize.
   * @param {Actor} actor
   * @param {number} flat
   * @param {string} [rollFormula]
   * @returns {number}
   */
  static flatDamageAfterDiePenalty(actor, flat, rollFormula) {
    const penalty = Number(actor?.system?.damageDiePenalty) || 0;
    if (!(penalty > 0) || !rollFormula) return flat;
    let dice = 0;
    for (const m of String(rollFormula).matchAll(/(\d*)d\d+/gi)) dice += parseInt(m[1] || '1', 10);
    return Math.max(0, flat - penalty * dice);
  }

  static countRolledDice(roll) {
    let count = 0;
    for (const term of roll.terms) {
      if (term.constructor.name !== 'Die') continue;
      for (const result of (term.results ?? [])) {
        if (result.active !== false) count++;
      }
    }
    return count;
  }

  /* ------------------------------------------------------------------------ */
  /* Target / weakness helpers                                                */
  /* ------------------------------------------------------------------------ */

  /**
   * Resolve stored target objects ({tokenId, sceneId}) to Actor instances.
   * @param {Array} storedTargets
   * @returns {Actor[]}
   */
  static getTargetActorsFromStored(storedTargets) {
    if (!storedTargets || storedTargets.length === 0) return [];
    return storedTargets.map(t => {
      const scene = game.scenes.get(t.sceneId);
      const token = scene?.tokens?.get(t.tokenId);
      return token?.actor;
    }).filter(Boolean);
  }

  /**
   * Whether a target actor is weak to a damage type (material weakness included).
   * @param {Actor} targetActor
   * @param {string} damageType
   * @param {Item|null} attackingWeapon
   * @param {Actor|null} [attacker] - Hunter Apex Predator / Witch Misery Business: the Mark / Hex is Weak to its owner's attacks
   * @returns {boolean}
   */
  static isWeakTo(targetActor, damageType, attackingWeapon = null, attacker = null) {
    const normalizedType = damageType.toLowerCase();
    if (normalizedType === '-') return false;
    if (FeatureRules.any('weakTo', attacker, targetActor)) return true;
    const weaknesses = targetActor.system.weaknesses || [];
    if (this.weaponTriggersWeakness(attackingWeapon, weaknesses)) return true;
    return this.typeListCovers(weaknesses, normalizedType);
  }

  /**
   * Does an Immune / Weak list cover `type`? Exact key, or a family key that contains it
   * (`CONFIG.VAGABOND.damageTypeFamilies`: Physical covers Blunt / Piercing / Slashing).
   * @param {string[]} list
   * @param {string} type - normalized (lowercase) incoming type
   * @returns {boolean}
   */
  static typeListCovers(list, type) {
    if (!list?.length || !type) return false;
    if (list.includes(type)) return true;
    const families = CONFIG.VAGABOND?.damageTypeFamilies ?? {};
    return list.some(k => families[k]?.includes(type));
  }

  /**
   * Weapon-based weaknesses: the weapon's material (Cold Iron, Silver, Adamant) or the weapon itself
   * ("damage from axes"). Ignores Armor and Immune like any Weakness. The weapon's `system.countsAs` (filled by
   * "This item" effects — Bless: Silvered) and the wielder's `system.weaponsCountAs` (Holy Diver) add materials it
   * counts as.
   * @param {Item|null} weapon
   * @param {string[]} weaknesses
   */
  static weaponTriggersWeakness(weapon, weaknesses) {
    if (!weapon || !weaknesses?.length) return false;
    if (this.weaponMaterials(weapon).some(m => weaknesses.includes(m))) return true;
    return weaknesses.includes('axe') && isAxe(weapon);
  }

  /**
   * Materials a weapon's damage counts as: its own `system.metal`, its `system.countsAs` ("This item" effects —
   * Bless: Silvered) and the wielder's `system.weaponsCountAs` (Holy Diver).
   * @param {Item|null} weapon
   * @returns {string[]}
   */
  static weaponMaterials(weapon) {
    if (!weapon) return [];
    const metal = weapon.system?.metal;
    return [
      ...(metal && metal !== 'none' ? [metal] : []),
      ...(weapon.system?.countsAs ?? []),
      ...(weapon.actor?.system?.weaponsCountAs ?? []),
    ];
  }

  /**
   * Special Materials that ignore a Being type's Immune (Alpha 5 Silver: "Its damage ignores Immune of
   * Hellspawn, Lycanthropes, and Undead"): `CONFIG.VAGABOND.metalData[m].ignoresImmuneOf` = being type keys,
   * matched against the target's `system.beingType` (NPC) / `system.attributes.beingType` (Character).
   * Lycanthropes have no being type: their statblocks carry Weak: Silvered, which already ignores Immune.
   * @param {Item|null} weapon
   * @param {Actor|null} target
   * @returns {boolean}
   */
  static materialIgnoresImmune(weapon, target) {
    const type = target?.system?.beingType || target?.system?.attributes?.beingType;
    if (!weapon || !type) return false;
    const data = CONFIG.VAGABOND?.metalData ?? {};
    return this.weaponMaterials(weapon).some(m => data[m]?.ignoresImmuneOf?.includes(type));
  }

  /**
   * Extract the die size from a damage formula string ("2d8+1" → 8).
   * @param {string} formula
   * @returns {number}
   */
  static extractDieSize(formula) {
    const match = /\d*d(\d+)/i.exec(String(formula || ''));
    return match ? parseInt(match[1]) : 6;
  }

  /**
   * Spell damage die size — the single source (auto-roll, Roll Damage button, card tag, sheet, Imbue, weakness die).
   * A per-spell override still gets the actor's Spell Damage Die Size Bonus; otherwise the actor's derived die size
   * (homebrew base + bonus). Then the Spell's own die step (`system.damageDieStep`, Missile -1 = one size smaller,
   * 2 faces per size).
   * @param {Actor|null} actor
   * @param {Item} spell
   * @returns {number}
   */
  static spellDieSize(actor, spell) {
    const bonus = Number(actor?.system?.spellDamageDieSizeBonus) || 0;
    const size = spell?.system?.damageDieSize
      ? spell.system.damageDieSize + bonus
      : (actor?.system?.spellDamageDieSize || (6 + bonus));
    return Math.max(2, size + 2 * (Number(spell?.system?.damageDieStep) || 0));
  }

  /**
   * Base damage die size of the attack source (used for the weakness extra die).
   * @param {Item|null} sourceItem
   * @param {number|null} actionIdx - NPC action index (when sourceItem is null)
   * @param {Actor|null} sourceActor
   * @returns {number}
   */
  static getDamageSourceDieSize(sourceItem, actionIdx, sourceActor) {
    if (sourceItem) {
      if (sourceItem.type === 'spell') return this.spellDieSize(sourceActor, sourceItem);
      const formula = sourceItem.system.currentDamage || sourceItem.system.damageAmount || '';
      return this.extractDieSize(formula);
    }
    if (actionIdx !== null && actionIdx !== undefined && !isNaN(actionIdx) && sourceActor) {
      const action = sourceActor.system.actions?.[actionIdx];
      if (action?.rollDamage) return this.extractDieSize(action.rollDamage);
    }
    return 6;
  }

  /**
   * beingType for an actor, normalizing character vs NPC schema paths.
   * @param {Actor} actor
   * @returns {string|null}
   */
  static getActorBeingType(actor) {
    if (!actor) return null;
    if (actor.type === 'character') return actor.system.attributes?.beingType ?? null;
    return actor.system.beingType ?? null;
  }

  /**
   * Whether the per-die bonus doubles for this roll (any target's beingType listed
   * in the attacker's bonusPerDamageDieDoubleVsBeingTypes).
   * @param {Actor} attackingActor
   * @param {Array} storedTargets
   * @returns {boolean}
   */
  static shouldDoublePerDieBonus(attackingActor, storedTargets) {
    const doubleVsTypes = attackingActor.system.bonusPerDamageDieDoubleVsBeingTypes;
    if (!doubleVsTypes || doubleVsTypes.length === 0) return false;
    const targetActors = this.getTargetActorsFromStored(storedTargets);
    return targetActors.some(a => doubleVsTypes.includes(this.getActorBeingType(a)));
  }
}
