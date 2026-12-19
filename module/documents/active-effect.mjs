/**
 * Custom ActiveEffect document for the Vagabond system.
 * Provides attribute key autocomplete in the Active Effect configuration.
 *
 * ============================================================================
 * FORMULA SUPPORT FOR BONUS FIELDS
 * ============================================================================
 *
 * ## Overview
 * All bonus fields now support BOTH simple numeric values AND dynamic formulas.
 * This enables perks and effects that scale with character progression.
 *
 * ## Effect Value Format
 * Bonus fields accept:
 * - **Simple numbers**: "1", "5", "-2" (parsed as numbers)
 * - **Formulas**: "@attributes.level.value", "@stats.might.value * 2"
 * - **Complex**: "floor(@attributes.level.value / 2)", "@stats.might.total + 5"
 *
 * ## Available Formula Variables
 * Use @ prefix to reference actor data:
 * - **@attributes.level.value** - Character level
 * - **@stats.[stat].value** - Base stat values (might, dexterity, etc.)
 * - **@stats.[stat].total** - Stat totals (after bonuses)
 * - **@threatLevel** - NPC Threat Level (NPCs only)
 * - Any other field in getRollData()
 *
 * ## Supported Math Functions
 * - floor(), ceil(), round(), abs(), min(), max()
 * - Standard operators: +, -, *, /, %
 *
 * ## Example: Scaling Perks
 *
 * **"Secret of Mana" (Casting Max = Casting Max + Level):**
 * - Attribute Key: mana.castingMaxBonus
 * - Change Mode: Add (2)
 * - Effect Value: @attributes.level.value
 * - Result: Level 1 = +1, Level 5 = +5, Level 10 = +10
 *
 * **"Tough" (HP = HP + Level):**
 * - Attribute Key: bonuses.hpPerLevel
 * - Change Mode: Add (2)
 * - Effect Value: 1
 * - Result: Grants +1 HP per level (multiplied by level in HP formula)
 *
 * **"Scaling Might" (Might = Might + Level/2):**
 * - Attribute Key: stats.might.bonus
 * - Change Mode: Add (2)
 * - Effect Value: floor(@attributes.level.value / 2)
 * - Result: Level 1 = +0, Level 2-3 = +1, Level 4-5 = +2, etc.
 *
 * **"Stat-Based Armor" (Armor = Armor + Dexterity):**
 * - Attribute Key: armorBonus
 * - Change Mode: Add (2)
 * - Effect Value: @stats.dexterity.total
 * - Result: Armor increases with Dexterity score
 *
 * ## Backward Compatibility
 * - Existing numeric Active Effects work unchanged
 * - Simple numbers like "1" or "5" are evaluated as numbers
 * - Invalid formulas default to 0 with console warning
 *
 * ============================================================================
 * STAT BONUS SYSTEM
 * ============================================================================
 *
 * ## Overview
 * All six core stats (Might, Dexterity, Awareness, Reason, Presence, Luck) can
 * be modified through Active Effects using bonus fields.
 *
 * ## Stat Fields
 * Each stat has three values:
 * - **value**: Base stat value (0-12)
 * - **bonus**: Bonus from Active Effects (can be formula or number)
 * - **total**: Calculated value (value + bonus, clamped to 0-12)
 *
 * ## Effect Keys (use "system." prefix — Foundry v13 convention)
 * - system.stats.might.bonus
 * - system.stats.dexterity.bonus
 * - system.stats.awareness.bonus
 * - system.stats.reason.bonus
 * - system.stats.presence.bonus
 * - system.stats.luck.bonus
 *
 * **IMPORTANT**: Always include the "system." prefix for all attribute keys in Foundry v13.
 * Using "stats.luck.bonus" (without "system.") will NOT work.
 *
 * ## What Stats Affect
 * Stat bonuses affect ALL derived calculations:
 * - **Might**: Max HP, Inventory Slots, Endure Save
 * - **Dexterity**: Speed, Reflex Save
 * - **Awareness**: Reflex Save
 * - **Reason**: Will Save, Casting Max (if spellcaster)
 * - **Presence**: Will Save
 * - **Luck**: Max Luck pool
 *
 * ## Usage Example
 * "Belt of Giant Strength" (+2 Might):
 * - Attribute Key: stats.might.bonus
 * - Change Mode: Add (2)
 * - Effect Value: 2
 * - Result: Increases Might total by +2, which increases HP and inventory slots
 *
 * ============================================================================
 * DAMAGE BONUS SYSTEM GUIDE
 * ============================================================================
 *
 * ## Universal Damage Bonuses (Legacy)
 * These apply to ALL damage rolls (weapons, spells, alchemicals):
 * - system.universalDamageBonus (flat number, e.g., +2)
 * - system.universalDamageDice (dice formula, e.g., "1d4")
 *
 * ## Separated Universal Damage Bonuses (New)
 * These apply ONLY to specific item types:
 *
 * **Weapon Damage:**
 * - system.universalWeaponDamageBonus (flat, e.g., +2)
 * - system.universalWeaponDamageDice (dice, e.g., "1d4")
 *
 * **Spell Damage:**
 * - system.universalSpellDamageBonus (flat, e.g., +3)
 * - system.universalSpellDamageDice (dice, e.g., "1d6")
 *
 * **Alchemical Damage:**
 * - system.universalAlchemicalDamageBonus (flat, e.g., +1)
 * - system.universalAlchemicalDamageDice (dice, e.g., "1d4")
 *
 * ## Stacking Behavior
 * - Separated bonuses stack WITH legacy universal bonuses
 * - Example: Weapon attack with +2 universal AND +3 weapon = total +5
 * - Order: Base Damage → Type-Specific Bonus → Universal Bonus
 *
 * ============================================================================
 * SPELL DAMAGE DIE SIZE SYSTEM
 * ============================================================================
 *
 * ## Character-Level Control
 * - system.spellDamageDieSize (default: 6)
 * - Changes ALL spell damage dice (e.g., from d6 to d8/d10/d12)
 * - Modifiable via Active Effects for perks/buffs
 *
 * ## Spell-Level Override
 * - Individual spells can override with their own damageDieSize field
 * - Priority: Spell Override → Actor Default → 6
 *
 * ## Usage Examples
 *
 * **Example 1: "Weapon Master" Perk**
 * - Attribute Key: universalWeaponDamageBonus
 * - Change Mode: Add (2)
 * - Effect Value: 2
 * - Result: All weapon attacks deal +2 damage (spells unaffected)
 *
 * **Example 2: "Empowered Magic" Perk**
 * - Attribute Key: spellDamageDieSizeBonus
 * - Change Mode: Add (2)
 * - Effect Value: 2
 * - Result: All spell damage steps up one die size (each +2 = one size larger)
 *   - Before: Fireball 3d6 fire
 *   - After: Fireball 3d8 fire
 *   - NOTE: Target the *Bonus field, NOT system.spellDamageDieSize — the latter is
 *     a derived value recomputed in prepareDerivedData() and your change is discarded.
 *
 * **Example 3: "Alchemical Expertise" Perk**
 * - Attribute Key: universalAlchemicalDamageDice
 * - Change Mode: Add (2)
 * - Effect Value: "1d4"
 * - Result: All alchemical items deal +1d4 damage
 *
 * **Example 4: Combined Bonuses**
 * Character has:
 * - system.universalDamageBonus = +2 (applies to all)
 * - system.universalSpellDamageBonus = +3 (applies to spells only)
 *
 * Spell damage formula: 3d6 → 3d6 + 3 + 2 = 3d6 + 5
 * Weapon damage formula: 2d8 → 2d8 + 2 (only universal applies)
 *
 * ============================================================================
 * BACKWARD COMPATIBILITY
 * ============================================================================
 * - Legacy universalDamageBonus/universalDamageDice still work
 * - Both legacy and separated bonuses apply cumulatively
 * - Existing characters/effects will continue to function normally
 *
 * ============================================================================
 */
export class VagabondActiveEffect extends ActiveEffect {

  /**
   * v14 core resolves "@refs" in string change values at apply time (the *initial* phase, against
   * pre-derived roll data). Vagabond bonus fields are ArrayField(StringField) whose formulas are
   * evaluated later in prepareDerivedData(), when derived values (stat totals, etc.) exist.
   * Resolving early would freeze refs like `@stats.dexterity.total` to stale values, so keep the
   * raw string and let `_evaluateFormulaField()` do the work (matches v13 behavior).
   * @override
   */
  static _replaceDataRefs(raw, data) {
    return raw;
  }

  /**
   * "This item" effects (applicationMode 'self') change their item and "When drunk" ones ('drink') wait for the
   * Potion to be used: neither ever reaches the bearer, so keep them off the actor.
   */
  async _preCreate(data, options, user) {
    if ((await super._preCreate(data, options, user)) === false) return false;
    if (['self', 'drink'].includes(this.flags?.vagabond?.applicationMode) && this.transfer) this.updateSource({ transfer: false });
  }

  /** @override */
  async _preUpdate(changes, options, user) {
    if ((await super._preUpdate(changes, options, user)) === false) return false;
    const mode = foundry.utils.getProperty(changes, 'flags.vagabond.applicationMode') ?? this.flags?.vagabond?.applicationMode;
    if (mode === 'self' || mode === 'drink') changes.transfer = false;
    // Bound cursed item: players can't switch its effects off (sheet row, actor list, HUD switch)
    const item = this.parent?.documentName === 'Item' ? this.parent : null;
    const EquipmentHelper = globalThis.vagabond?.utils?.EquipmentHelper;
    if (changes.disabled === true && item && EquipmentHelper?.isCurseLocked(item, game.user)) {
      EquipmentHelper.warnCurseLocked(item);
      return false;
    }
  }

  /**
   * Provide attribute key choices for the Active Effect configuration form.
   * This populates the "Attribute Key" dropdown with all available system variables.
   * @returns {object} Object mapping attribute paths to their labels
   */
  static getAttributeChoices() {
    const choices = {
      // ===== BASE ACTOR VARIABLES =====
      'system.health.value': 'Health: Current HP',
      // NOTE: system.health.max is intentionally NOT listed — it is derived in
      // prepareDerivedData(). Use system.health.bonus for a flat Max HP bonus.
      'system.health.bonus': 'Health: Flat HP Bonus (Applied to Max)',
      'system.fatigue': 'Fatigue: Current Value',
      'system.fatigueBonus': 'Fatigue: Max Bonus',

      // ===== CHARACTER ATTRIBUTES =====
      'system.attributes.level.value': 'Level',
      'system.attributes.xp': 'Experience Points',
      'system.attributes.size': 'Size Category',
      'system.attributes.beingType': 'Being Type',
      
      // -- NEW: Spellcasting --
      'system.attributes.isSpellcaster': 'Spellcasting: Is Spellcaster (Override)',
      'system.attributes.manaMultiplier': 'Spellcasting: Mana Multiplier',
      'system.attributes.castingStat': 'Spellcasting: Casting Stat (reason, might, etc.)',
      'system.attributes.manaSkill': 'Spellcasting: Mana Skill (arcana, mysticism, etc.)',

      // ===== CURRENCY =====
      'system.currency.gold': 'Currency: Gold',
      'system.currency.silver': 'Currency: Silver',
      'system.currency.copper': 'Currency: Copper',

      // ===== INVENTORY =====
      'system.inventory.bonusSlots': 'Inventory: Bonus Slots',
      'system.inventory.boundsBonus': 'Inventory: Bonus Bounds',
      'system.inventory.weaponSlotsBonus': 'Inventory: Bonus Equipped Weapon Slots (ADD)',

      // ===== MANA =====
      'system.mana.current': 'Mana: Current',
      'system.mana.bonus': 'Mana: Max Bonus (Flat Add)', 
      'system.mana.castingMaxBonus': 'Mana: Casting Max Bonus (Flat Add)',

      // ===== GAME MECHANICS =====
      'system.favorHinder': 'Favor/Hinder State',
      'system.critNumber': 'Critical Hit Threshold (Global)',
      
      // -- Incoming Damage Reduction --
      'system.incomingDamageReductionPerDie': 'Incoming Damage Reduction Per Die (formula, e.g. Rage: (@statuses.berserk) ? ((@armorWorn.slots <= 1) ? 1 : 0) : 0)',
      'system.attackFavorVs': 'Attack Favor Rules (ADD a rule key, e.g. wounded = Bloodthirsty)',
      'system.rageTrigger': 'Auto-Berserk on damage taken / attack (Rage)',
      'system.aggressorAuto': 'Aggressor auto-twin marker (1 = the manual First Round twin steps aside)',
      'system.beastDamageBonus': 'Beast Form: Damage Bonus on attacks made as a Beast (formula, e.g. Savagery)',
      'system.polymorphLevelBonus': 'Polymorph Spell: Level Bonus (formula, e.g. Savagery)',
      'system.beastAttacksAreRelics': 'Beast Form attacks count as Relics (1 = on, Savagery)',
      'system.polymorphContinual': 'Self Polymorph is continual — no Focus (1 = on, Beast Mode)',
      'system.momentumTrigger': 'Auto-Momentum on passing a Save / damage reduced to 0 (Fighter)',
      'system.incomingDamageReductionPerDieByType': 'Incoming Damage Reduction Per Die, by type (ADD "poison: formula", e.g. Mithridatism)',
      'system.incomingDamageReductionByType': 'Incoming Damage Reduction, flat, by type (ADD "cold,fire,shock: formula", e.g. Tempest Within)',
      'system.deadeyeTrigger': 'Auto-Deadeye: Ranged attacks build / keep Deadeye (Gunslinger)',
      'system.highNoonTrigger': 'Auto-High Noon: a Ranged kill posts a "make another attack" card (Gunslinger)',
      'system.lethalWeaponTrigger': 'Auto-Lethal Weapon: killing an Enemy posts a "spend 1 Luck for an Action" card (Rogue)',
      'system.forceOfNatureTrigger': 'Auto-Force of Nature: dropping to 0 HP posts the Force of Nature button (Druid)',
      'system.badMedicineMargin': 'Bad Medicine: Ranged Attack Check passed by this much → Target Vulnerable (formula, 0 = off)',
      'system.critExtraDiceBySkill': 'Extra Damage Dice on a Crit, by skill (ADD "brawl: formula" = dice matching the weapon die, e.g. Fisticuffs)',
      'system.critDamageBonusBySkill': 'Flat Damage Bonus on a Crit, by skill (ADD "ranged: formula", e.g. Grit)',
      'system.weaponDamageBonusBySkill': 'Flat Weapon Damage Bonus by skill (ADD "ranged: formula", e.g. Bracers of Archery)',
      'system.critIgnoresArmorSkills': 'Crits Ignore Armor (ADD a skill key, e.g. ranged = Headshot)',
      'system.weaponDieBySkill': 'Weapon Damage Die Size by skill (ADD "brawl: 6" = d6 at least, Title Holder)',
      'system.weaponHighExplodeBySkill': 'Weapon Dice Explode on their N highest faces by skill (ADD "brawl: 2" = the two highest values, Title Holder)',
      'system.defenseWeaponDieStep': 'Defense Weapons: damage dice this many sizes larger (formula — Vanguard Wall)',
      'system.defenseWeaponBonusPerDie': 'Defense Weapons: flat bonus to each damage die (formula — Vanguard Indestructible)',
      'system.defenseReductionBonus': 'Defense property: bonus to the damage reduction roll (formula — Shieldmaster, ceil(@lvl / 4))',
      'system.protectorDefense': 'Protector: Protect button for Close allies that fail a Reflex Save (Override true)',
      'system.patienceDefense': 'Patience: unused Brawl/Finesse/Melee weapons gain Defense (Override true)',
      'system.sneakAttackDice': 'Sneak Attack: number of extra d4 (formula — Rogue)',
      'system.sneakAttackExplode': 'Every damage die of a Sneak Attack Explodes (1 = on — Lethal Weapon)',
      'system.sneakAttackTrigger': 'Auto-Sneak Attack: first Favored hit each Turn with a Finesse / Keen / Ranged Weapon (Rogue)',
      'system.critLuckBonus': 'Extra Luck gained whenever you Crit (formula — Knack)',
      'system.skipMoveWaivers': 'Times per Round, on your Turn, an Ability that would skip your Move doesn\'t (formula — Agile Maneuver)',
      'system.critStatusDie': 'Crit on a Save / feature Check: card to make a Being Berserk, Charmed, Confused or Frightened for a Cd<N> (formula, die faces — Audacity, Captivator)',
      'system.layOnHandsDie': 'Lay on Hands: die size (formula, e.g. 4 = d4; 0 = none — Revelator)',
      'system.layOnHandsCures': 'Lay on Hands also cures these Statuses (ADD a status id, e.g. blinded — Divine Resolve)',
      'system.haymakerMargin': 'Haymaker: Brawl Check (attack or sheet Check with a Target) beats Difficulty by this much → Target Dazed (formula, 0 = off)',
      'system.critExplodeSkills': 'Crit Damage Dice Explode (ADD a skill key, e.g. ranged = Grit)',
      'system.huntersMarkTrigger': 'Auto-Mark: attacking with no Mark makes the Target your Mark (Hunter)',
      'system.markRules': 'Hunter\'s Mark Rules (ADD keenVicious, critByBonus or weak)',
      'system.hexDamageBonus': 'Extra Spell Damage To The Hexed Target (formula, e.g. Widdershins)',
      'system.hexRules': 'Witch Hex Rules (ADD soulLink or weak)',
      'system.relicBoost': 'Relic Bonus / Rank boost: Equipped Relics with a boostable Bonus or Rank get +this (formula - Merchant Midas Touch)',
      'system.twinnedSpellTrigger': 'Auto-Twinned Spell: the second Cast of the same Spell on a Turn is Favored (Sorcerer)',
      'system.overhealExcess': 'Overheal: report healing that exceeds the Target\'s Max HP (Luminary)',
      'system.markDamageBonus': 'Extra Damage The Mark Takes (formula, e.g. Lethal Precision)',
      'system.favorChecks': 'Favor On Checks (ADD attack, cast or save)',
      'system.saveVsCastRollsTwice': 'Saves against Casts roll two d20s, keep higher (ADD 1 — Relic Spell Protection)',
      'system.saveRollsTwice': 'Saves Rolled Twice, keep higher d20 (ADD a save key, e.g. reflex)',
      'system.saveBonusDice': 'Save Bonus Dice (ADD dice, e.g. 1d4 for Bless)',
      'system.weaponsCountAs': 'Wielded Weapons Count As (ADD a material for Weakness, e.g. silver)',

      // -- "This item" mode (effect changes its own item) --
      'system.metal': 'This item: Material (OVERRIDE, e.g. silver, coldIron, adamant)',
      'system.countsAs': 'This item: Counts As material for Weakness (ADD, e.g. silver)',
      'system.bonusDiceExplode': 'Favor + Healing Bonus Dice Explode (1 = on)',
      'system.rushIgnoresFatigue': 'Fatigue Does Not Block the Rush Action (1 = on, Endless Stamina / Wrath)',
      'system.weaponExplode': 'Weapon Damage Dice Explode on their highest face (1 = on, Rip and Tear)',
      'system.weaponExtraDice': 'Extra Weapon damage dice of the weapon\'s own size (formula, Potion of Growth)',
      'system.weaponExplodedDieBonus': 'Bonus for each die an Explode adds to Weapon damage (formula, Rip and Tear)',
      'system.deathOnlyFromFatigue': '0 HP does not kill unless Fatigue is 5 (1 = on, Rancor)',
      'system.healingBonusDice': 'Healing Rolls (Dice Bonus, e.g. 1d6)',
      'system.healingExplode': 'Healing Spell Rolls Explode (ADD a face: 1, 2, max or max-1)',
      'system.spellDamageExplode': 'Spell Damage Rolls Explode, damage types only (ADD a face: 1, 2, max or max-1)',

      // -- Universal Crit Bonuses (stack on top of per-type bonuses) --
      'system.attackCritBonus': 'Crit: All Weapon Attacks (every weapon skill)',
      'system.castCritBonus': 'Crit: All Spell Casts',
      'system.critBonusDice': 'Crit: Extra Damage Dice on Crit (On Use Only; value e.g. 1d6, or matchDie = weapon\'s own die — Vicious)',
      // -- Specific Crit Bonuses, per weapon skill (dynamic from homebrew; lower is better, e.g. -1 for 19-20) --
      ...Object.fromEntries(
        (CONFIG.VAGABOND.homebrew?.skills ?? []).filter(s => s.isWeaponSkill).map(s => [
          `system.${s.key}CritBonus`, `Crit: ${s.label} Threshold Bonus (-1 for 19-20)`,
        ])
      ),

      'system.bonusLuck': 'Bonus Luck',
      'system.currentLuck': 'Current Luck Pool',
      'system.studiedDice': 'Studied Dice Pool',
      'system.bonuses.hpPerLevel': 'Bonus: HP Per Level',
      'system.bonuses.spellManaCostReduction': 'Bonus: Spell Mana Cost Reduction',
      'system.bonuses.deliveryManaCostReduction': 'Bonus: Delivery Mana Cost Reduction',

      // -- Focus (Character spellcasters) --
      'system.focus.maxBonus': 'Focus: Max Bonus (ADD)',

      // -- Combat Modifiers (applied by status conditions, usable in AEs) --
      'system.incomingHealingModifier': 'Incoming Healing Modifier (number, e.g. -1 to block healing)',
      'system.damageDiePenalty': 'Penalty to each damage die dealt (Frightened: 2; each die floors at 0)',
      'system.healingDiePenalty': 'Penalty to each healing die received (Sickened: 2; each die floors at 0)',
      'system.incomingAttacksModifier': 'Incoming Attacks Modifier (none / favor / hinder)',
      'system.outgoingSavesModifier': 'Outgoing Saves Modifier (none / favor / hinder)',
      'system.autoFailAllRolls': 'Auto-Fail All Rolls (true/false)',
      'system.castWithHandsFull': 'Cast With Hands Full — ignore trinket hand mode (true/false)',
      'system.autoFailStats': 'Auto-Fail Specific Stats / Saves (ADD stat or save key, e.g. might, reflex)',
      'system.vulnerable': 'Vulnerable — attacks / Casts at it and Saves vs its attacks / Casts Favored; pair with favorHinder hinder (true/false)',
      'system.meleeReflexVulnerable': 'Vulnerable for Melee attacks and Reflex Saves only — Prone (true/false)',
      'system.speedHalved': 'Speed Halved — crawling, Prone (true/false)',
      'system.defenderStatusModifiers.attackersAreBlinded': 'Defender: Attackers Are Blinded (true/false)',
      'system.defenderStatusModifiers.closeAttacksAutoCrit': 'Defender: Close Attacks Auto-Crit (true/false)',

      // -- Universal Bonuses --
      'system.universalCheckBonus': 'Universal: All d20 Rolls (Check Bonus)',
      'system.universalDifficultyBonus': 'Universal: All Skill/Save Difficulty (negative = easier)',
      'system.universalDamageBonus': 'Universal: All Damage Rolls (Flat Bonus)',
      'system.universalDamageDice': 'Universal: All Damage Rolls (Dice Bonus)',

      // -- Per-Die Flat Bonuses (scale with dice count, including explosions) --
      'system.bonusPerDamageDie': 'Per-Die Bonus: All Damage Rolls',
      'system.weaponBonusPerDamageDie': 'Per-Die Bonus: Weapon Damage',
      'system.spellBonusPerDamageDie': 'Per-Die Bonus: Spell Damage',
      'system.alchemicalBonusPerDamageDie': 'Per-Die Bonus: Alchemical Damage',
      'system.bonusPerDamageDieDoubleVsBeingTypes': 'Per-Die Bonus: Double vs Being Type (ADD type name)',

      // -- Save vs Status Bonus (ADD "statusId:saveKey:value") --
      'system.saveVsStatusBonuses': 'Save vs Status / damage type Bonus (ADD "frightened:will:2" or "shock,dazed:any:2")',

      // -- Separated Universal Damage Bonuses --
      'system.universalWeaponDamageBonus': 'Universal: Weapon Damage (Flat Bonus)',
      'system.universalWeaponDamageDice': 'Universal: Weapon Damage (Dice Bonus)',
      'system.universalSpellDamageBonus': 'Universal: Spell Damage (Flat Bonus)',
      'system.universalSpellDamageDice': 'Universal: Spell Damage (Dice Bonus)',
      'system.universalAlchemicalDamageBonus': 'Universal: Alchemical Damage (Flat Bonus)',
      'system.universalAlchemicalDamageDice': 'Universal: Alchemical Damage (Dice Bonus)',
      
      // -- Specific Die Size Bonuses, per weapon skill (dynamic from homebrew; +2 = next die size) --
      ...Object.fromEntries(
        (CONFIG.VAGABOND.homebrew?.skills ?? []).filter(s => s.isWeaponSkill).map(s => [
          `system.${s.key}DamageDieSizeBonus`, `${s.label}: Damage Die Size Bonus (+2 for d8)`,
        ])
      ),
      'system.spellDamageDieSizeBonus': 'Spell: Damage Die Size Bonus (Adds to d6)',

      // -- Weapon Property Bonuses --
      // Cleave's extra-target count is derived from the weapon's die size — no bonus field.
      // Vicious is a flat +1 crit die (RAW) — no AE-scaling field.

      // -- NEW: Speed Bonus --
      'system.speed.bonus': 'Speed: Bonus (Flat Add)',
      'system.speedModifier': 'Speed: Modifier (Flat Add, characters and NPCs)',

      // ===== STATS (dynamic from homebrew config) =====
      ...Object.fromEntries(
        (CONFIG.VAGABOND.homebrew?.stats ?? []).flatMap(s => [
          [`system.stats.${s.key}.value`, `Stat: ${s.label}`],
          [`system.stats.${s.key}.bonus`, `Stat: ${s.label} Bonus`],
        ])
      ),

      // ===== SAVES (dynamic from homebrew config) =====
      ...Object.fromEntries(
        (CONFIG.VAGABOND.homebrew?.saves ?? []).flatMap(s => [
          [`system.saves.${s.key}.bonus`, `Save: ${s.label} Bonus`],
          [`system.${s.key}CritBonus`, `Crit: ${s.label} Save Threshold Bonus (-1 for 19-20)`],
        ])
      ),

      // ===== SKILLS (dynamic from homebrew config, includes weapon skills) =====
      ...Object.fromEntries(
        (CONFIG.VAGABOND.homebrew?.skills ?? []).flatMap(s => [
          [`system.skills.${s.key}.trained`, `Skill: ${s.label} (Trained)`],
          [`system.skills.${s.key}.bonus`, `Skill: ${s.label} Bonus`],
        ])
      ),

      // ===== DAMAGE IMMUNITIES & WEAKNESSES =====
      'system.immunities': 'Damage Immunities (Array)',
      'system.weaknesses': 'Damage Weaknesses (Array)',
      'system.statusImmunities': 'Status Immunities (Array — both Character and NPC)',
      'system.statusResistances': 'Status Resistances — save with Favor (Array, Character only)',
      'system.senses': 'Senses — token vision / detection, e.g. darksight (Array, Character only)',

      // ===== NPC-SPECIFIC VARIABLES =====
      'system.threatLevel': 'NPC: Threat Level',
      'system.hd': 'NPC: Hit Dice (HP)',
      'system.morale': 'NPC: Morale',
      'system.appearing': 'NPC: Number Appearing',
      'system.speed': 'NPC: Speed (Flat)',
      'system.speedValues.climb': 'NPC: Climb Speed',
      'system.speedValues.cling': 'NPC: Cling Speed',
      'system.speedValues.fly': 'NPC: Fly Speed',
      'system.speedValues.phase': 'NPC: Phase Speed',
      'system.speedValues.swim': 'NPC: Swim Speed',
      'system.senses': 'NPC: Senses',
      'system.armor': 'NPC: Armor Value',
      'system.armorBonus': 'Armor: Global Bonus (Flat Add)',
      'system.armorWhenUnarmored': 'Armor with no worn Armor (ADD formula, highest used — Mage Armor: 2)',
      'system.armorOverride': 'Armor is this value, overriding all other Armor (ADD formula, lowest used — Curse of Vulnerability: -1)',
      'system.maxHpPerLevelMin': 'Max HP is at least Level × this (ADD formula, highest used — Amulet of Health: 6)',
      'system.reflexPenaltyReduction': 'Armor: Reflex Penalty Reduction (Flat Add)',
      'system.armorDescription': 'NPC: Armor Description',
      'system.zone': 'NPC: Combat Zone',

      // ===== ITEM / GLOBAL BONUSES =====
      'system.canExplode': 'Item: Can Explode (Direct)',
      'system.explodeValues': 'Item: Explode Values (Direct)',
      'system.bonuses.globalExplode': 'Global: Enable Exploding Dice (All Items)',
      'system.bonuses.globalExplodeValues': 'Global: Explode Values Override (All Items)',
      
    };

    return choices;
  }
}