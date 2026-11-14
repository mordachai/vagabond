import VagabondActorBase from './base-actor.mjs';
import { VagabondTextParser } from '../helpers/text-parser.mjs';

/**
 * NPC data model — the statblock (HD, Threat, Morale, Armor, speeds, senses, Immune / Weak / resistances,
 * actions, abilities) plus the statblock rule fields `helpers/npc-rules.mjs` / `npc-turn-rules.mjs` automate (Sunlight harm, regen, HP floor,
 * auto-fail, vulnerable…). Bonus arrays reset in `prepareBaseData()`, summed in `prepareDerivedData()`;
 * `migrateData` converts legacy free-text senses.
 */
export default class VagabondNPC extends VagabondActorBase {
  static LOCALIZATION_PREFIXES = [
    ...super.LOCALIZATION_PREFIXES,
    'VAGABOND.Actor.NPC',
  ];

  /**
   * Parse a legacy free-text senses string ("Darksight, Telepathy (Far)") into
   * `{ senses: [keys], sensesNote }`. Recognised book senses become keys; any
   * qualifier or unrecognised token is kept verbatim in the note.
   * ("Blindsense" is an old typo for Blindsight.)
   * @param {string} text
   * @returns {{senses: string[], sensesNote: string}}
   */
  static parseLegacySenses(text) {
    const aliases = {
      'allsight': 'allsight', 'all-sight': 'allsight',
      'blindsight': 'blindsight', 'blindsense': 'blindsight',
      'darksight': 'darksight', 'echolocation': 'echolocation',
      'seismicsense': 'seismicsense', 'telepathy': 'telepathy',
    };
    const labels = {
      allsight: 'Allsight', blindsight: 'Blindsight', darksight: 'Darksight',
      echolocation: 'Echolocation', seismicsense: 'Seismicsense', telepathy: 'Telepathy',
    };
    // Split on commas that are not inside parentheses
    const tokens = [];
    let depth = 0, current = '';
    for (const ch of String(text ?? '')) {
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      if (ch === ',' && depth === 0) { tokens.push(current); current = ''; }
      else current += ch;
    }
    tokens.push(current);

    const senses = [];
    const notes = [];
    for (const raw of tokens) {
      const token = raw.trim();
      if (!token) continue;
      const match = token.match(/^(all-?sight|blind(?:sight|sense)|darksight|echolocation|seismicsense|telepathy)\b\s*(.*)$/i);
      if (!match) { notes.push(token); continue; }
      const key = aliases[match[1].toLowerCase()];
      if (!senses.includes(key)) senses.push(key);
      const qualifier = match[2].trim();
      if (qualifier) notes.push(`${labels[key]} ${qualifier}`);
    }
    return { senses, sensesNote: notes.join(', ') };
  }

  /** @override Convert legacy string `senses` to the array + note shape. */
  static migrateData(data) {
    if (typeof data.senses === 'string') {
      const { senses, sensesNote } = VagabondNPC.parseLegacySenses(data.senses);
      data.senses = senses;
      if (sensesNote && !data.sensesNote) data.sensesNote = sensesNote;
    }
    // Relic exception (`relicImmunityMin`) IS the Physical Immunity (shown as the "Physical vs. Non-Relics" badge,
    // `NpcRules.immunitiesOf` applies it): a separate plain Physical entry would read as Immune to all Physical.
    if (data.relicImmunityMin !== null && data.relicImmunityMin !== undefined && Array.isArray(data.immunities)) {
      data.immunities = data.immunities.filter((t) => t !== 'physical');
    }
    return super.migrateData(data);
  }

  static defineSchema() {
    const fields = foundry.data.fields;
    const requiredInteger = { required: true, nullable: false, integer: true };
    const schema = super.defineSchema();

    //TL - Threat Level
    schema.threatLevel = new fields.NumberField({
      required: true,
      nullable: false,
      initial: 0,
      min: 0,
      // Note: integer: true is intentionally omitted to allow decimals
    });

    // NPC size
    schema.size = new fields.StringField({
      initial: 'medium',
      choices: Object.keys(CONFIG.VAGABOND.sizes)
    });

    // NPC being type
    schema.beingType = new fields.StringField({
      initial: 'Humanlike',
      choices: Object.keys(CONFIG.VAGABOND.beingTypes)
    });

    // Speed types
    schema.speedTypes = new fields.ArrayField(
      new fields.StringField({ required: true }),
      { required: true, initial: [] }
    );

    // NPC-specific fields
    schema.hd = new fields.NumberField({
      required: true,
      nullable: false,
      integer: true,
      initial: 1,
      min: 0,
    });

    schema.morale = new fields.NumberField({
      required: false,
      nullable: true,
      integer: true,
      initial: null,
      min: 0,
      max: 12,
    });

    schema.appearing = new fields.StringField({
      required: false,
      nullable: false,
      initial: '',
    });

    schema.speed = new fields.NumberField({
      required: true,
      nullable: false,
      integer: true,
      initial: 30,
      min: 0,
    });

    // Starts with the Flying status (birds, insects…): see NpcFlying. Fly-only NPCs
    // (base Speed 0) get it regardless of this flag.
    schema.flyingByDefault = new fields.BooleanField({ required: false, initial: false });

    // Speed values for each movement type (stores specific speeds for Fly, Climb, etc.)
    schema.speedValues = new fields.SchemaField({
      climb: new fields.NumberField({
        required: false,
        nullable: false,
        integer: true,
        initial: 0,
        min: 0
      }),
      cling: new fields.NumberField({
        required: false,
        nullable: false,
        integer: true,
        initial: 0,
        min: 0
      }),
      fly: new fields.NumberField({
        required: false,
        nullable: false,
        integer: true,
        initial: 0,
        min: 0
      }),
      phase: new fields.NumberField({
        required: false,
        nullable: false,
        integer: true,
        initial: 0,
        min: 0
      }),
      swim: new fields.NumberField({
        required: false,
        nullable: false,
        integer: true,
        initial: 0,
        min: 0
      })
    });

    // Senses: keys of CONFIG.VAGABOND.senses (rulebook table). Free-text qualifiers
    // ("Far", "60 ft", "fungus only") live in sensesNote.
    schema.senses = new fields.ArrayField(
      new fields.StringField({ required: true }),
      { required: true, initial: [] }
    );

    schema.sensesNote = new fields.StringField({
      required: false,
      nullable: false,
      initial: '',
    });

    // Armor value and description
    schema.armor = new fields.NumberField({
      required: true,
      nullable: false,
      integer: true,
      initial: 0,
      min: 0,
    });

    schema.armorDescription = new fields.StringField({
      required: false,
      nullable: false,
      initial: '',
    });

    // Universal Damage Bonuses (NPCs don't get check bonus since they don't roll)
    schema.universalDamageBonus = new fields.ArrayField(
      new fields.StringField({ blank: true }),
      {
        initial: [],
        label: "Universal Damage Bonus",
        hint: "Can be a number (e.g., 1, 5) or formula (e.g., @threatLevel)"
      }
    );

    schema.universalDamageDice = new fields.ArrayField(
      new fields.StringField({ blank: true }),
      {
        initial: []
      }
    );

    // Separated Universal Damage Bonuses by Type (same as character)
    schema.universalWeaponDamageBonus = new fields.ArrayField(
      new fields.StringField({ blank: true }),
      {
        initial: [],
        label: "Universal Weapon Damage Bonus",
        hint: "Can be a number (e.g., 1, 5) or formula (e.g., @threatLevel)"
      }
    );

    schema.universalWeaponDamageDice = new fields.ArrayField(
      new fields.StringField({ blank: true }),
      {
        initial: []
      }
    );

    schema.universalSpellDamageBonus = new fields.ArrayField(
      new fields.StringField({ blank: true }),
      {
        initial: [],
        label: "Universal Spell Damage Bonus",
        hint: "Can be a number (e.g., 1, 5) or formula (e.g., @threatLevel)"
      }
    );

    schema.universalSpellDamageDice = new fields.ArrayField(
      new fields.StringField({ blank: true }),
      {
        initial: []
      }
    );

    schema.universalAlchemicalDamageBonus = new fields.ArrayField(
      new fields.StringField({ blank: true }),
      {
        initial: [],
        label: "Universal Alchemical Damage Bonus",
        hint: "Can be a number (e.g., 1, 5) or formula (e.g., @threatLevel)"
      }
    );

    schema.universalAlchemicalDamageDice = new fields.ArrayField(
      new fields.StringField({ blank: true }),
      {
        initial: []
      }
    );

    // Per-die doubling: being types whose presence among targets doubles bonusPerDamageDie
    schema.bonusPerDamageDieDoubleVsBeingTypes = new fields.ArrayField(
      new fields.StringField({ blank: true }),
      { initial: [], label: "Per-Die Bonus: Double vs Being Types" }
    );

    // Save vs status bonuses — format: 'statusId:saveKey:value', saveKey can be 'any'
    schema.saveVsStatusBonuses = new fields.ArrayField(
      new fields.StringField({ blank: true }),
      { initial: [], label: "Save vs Status Bonuses" }
    );

    // Per-die penalties (Alpha 3 statuses): Frightened = -2 to each damage die it deals,
    // Sickened = -2 to each healing die it receives. Positive numbers; a die never drops below 0.
    schema.damageDiePenalty = new fields.ArrayField(
      new fields.StringField({ blank: true }),
      { initial: [], label: "Damage Die Penalty", hint: "Penalty to each damage die this actor deals (Frightened: 2). Formula-capable." }
    );
    schema.healingDiePenalty = new fields.ArrayField(
      new fields.StringField({ blank: true }),
      { initial: [], label: "Healing Die Penalty", hint: "Penalty to each healing die this actor receives (Sickened: 2). Formula-capable." }
    );

    // Per-die flat bonuses (applied after rolling, scales with dice count including explosions)
    schema.bonusPerDamageDie = new fields.ArrayField(
      new fields.StringField({ blank: true }),
      { initial: [], label: "Bonus Per Damage Die (All)", hint: "Flat bonus per damage die rolled (including explosions). Formula-capable." }
    );
    schema.weaponBonusPerDamageDie = new fields.ArrayField(
      new fields.StringField({ blank: true }),
      { initial: [], label: "Bonus Per Damage Die (Weapon)" }
    );
    schema.spellBonusPerDamageDie = new fields.ArrayField(
      new fields.StringField({ blank: true }),
      { initial: [], label: "Bonus Per Damage Die (Spell)" }
    );
    schema.alchemicalBonusPerDamageDie = new fields.ArrayField(
      new fields.StringField({ blank: true }),
      { initial: [], label: "Bonus Per Damage Die (Alchemical)" }
    );

    // NOTE: Cleave's extra-target count is derived from the weapon's own die size,
    // not a formula field — see VAGABOND.weaponDieSteps.
    // Vicious (RAW) is a flat +1 crit die — no formula/AE-scaling field (was 'brutalDice').

    // Per-save crit threshold bonuses (dynamic from homebrew saves config).
    for (const save of (CONFIG.VAGABOND.homebrew?.saves ?? [])) {
      schema[`${save.key}CritBonus`] = new fields.ArrayField(
        new fields.StringField({ blank: true }),
        { initial: [], label: `${save.label} Save Crit Bonus` }
      );
    }

    // Locked/unlocked mode toggle
    schema.locked = new fields.BooleanField({
      required: true,
      initial: false,
    });

    // Damage immunities and weaknesses
    schema.immunities = new fields.ArrayField(
      new fields.StringField({ required: true }),
      { required: true, initial: [] }
    );

    schema.weaknesses = new fields.ArrayField(
      new fields.StringField({ required: true }),
      { required: true, initial: [] }
    );

    // Resistant damage types: half damage (round down), taken before Armor. AE ADD a damage type key
    // (Draken Draconic Resilience). Family keys cover their members (typeListCovers).
    schema.damageResistances = new fields.ArrayField(
      new fields.StringField({ required: true }),
      { required: true, initial: [] }
    );

    // Status immunities
    schema.statusImmunities = new fields.ArrayField(
      new fields.StringField({ required: true }),
      { required: true, initial: [] }
    );

    // --- Statblock rules the book prints as ability text (module/helpers/npc-rules.mjs) ---
    // Physical-family Immune "from non-Relics": null = plain Immune (nothing bypasses it);
    // N >= 0 = a Relic weapon with a (+N) Bonus of at least N ignores the Immunity
    // (0 = any Relic weapon: "Physical from non-Relics"; 2 = "... and Relic Weapons weaker than (+2)").
    schema.relicImmunityMin = new fields.NumberField({
      required: false, nullable: true, integer: true, initial: null, min: 0, max: 5,
    });

    // "Can't be reduced below 1 HP": 'zombie' unless hit by a Crit, damage it is Weak to, or it stands in
    // Sunlight; 'always' has no exception (Angel Grace).
    schema.hpFloor = new fields.StringField({
      required: true, nullable: false, initial: 'none', choices: ['none', 'zombie', 'always'],
    });

    // Sunlight harm at the start of its Turn while it has the Sunlight status:
    // 'burn' = Burning (d8); 'burnIncapacitated' = Burning (d8) and Incapacitated (Nightwalker).
    schema.sunlightHarm = new fields.StringField({
      required: true, nullable: false, initial: 'none', choices: ['none', 'burn', 'burnIncapacitated'],
    });

    // HP regained at the start of its Turn (number or dice formula, blank = none); optionally not in Sunlight.
    schema.regenPerTurn = new fields.StringField({ required: false, nullable: false, blank: true, initial: '' });
    schema.regenStopsInSunlight = new fields.BooleanField({ required: false, initial: false });

    // Favor/Hinder system - toggle for roll modifiers (Vulnerable/Flanked/Confused etc.
    // set this via AE override, same as character; without it those statuses were
    // silently inert on NPCs — no hinder on the NPC's own attacks/saves)
    schema.favorHinder = new fields.StringField({
      initial: 'none',
      choices: Object.keys(CONFIG.VAGABOND.favorHinderStates),
      required: true,
      nullable: false
    });

    // Incoming attacks modifier (e.g., Vulnerable: attackers targeting it have Favor)
    schema.incomingAttacksModifier = new fields.StringField({
      initial: 'none',
      choices: ['none', 'favor', 'hinder'],
      label: "Incoming Attacks Modifier"
    });

    // Outgoing saves modifier (e.g., Confused/Flanked: saves against its attacks have Favor)
    schema.outgoingSavesModifier = new fields.StringField({
      initial: 'none',
      choices: ['none', 'favor', 'hinder'],
      label: "Outgoing Saves Modifier"
    });

    // Incoming healing modifier (e.g., Sickened: -2 to healing received)
    schema.incomingHealingModifier = new fields.NumberField({
      ...requiredInteger,
      initial: 0,
      label: "Incoming Healing Modifier"
    });

    // Auto-fail stats (e.g., Incapacitated: auto-fail Might and Dexterity)
    schema.autoFailStats = new fields.ArrayField(
      new fields.StringField({ required: true }),
      { required: true, initial: [], label: "Auto-Fail Stats" }
    );

    // Auto-fail all rolls (e.g., Dead: automatically fails all checks, saves, and attacks)
    schema.autoFailAllRolls = new fields.BooleanField({
      initial: false
    });

    // Status modifiers read by attackers (Invisible, Unconscious) — same shape as characters
    schema.defenderStatusModifiers = new fields.SchemaField({
      attackersAreBlinded: new fields.BooleanField({ initial: false }),
      closeAttacksAutoCrit: new fields.BooleanField({ initial: false })
    });

    // Vulnerable (book p. 11, ruling: "attack" covers Casts, and it is in a bad spot overall):
    // its own Checks and Saves have Hinder through `favorHinder` (same status effect); this flag
    // gives attacks / Casts targeting it and Saves against its attacks / Casts Favor.
    schema.vulnerable = new fields.BooleanField({
      initial: false,
      label: "Vulnerable (attacks / Casts at it and Saves vs its attacks / Casts Favored)"
    });

    // Prone (Alpha 3 p. 11): Vulnerable only for Melee attacks and Reflex Saves — its Melee
    // attacks and Reflex Saves have Hinder; Melee attacks targeting it and Saves against its
    // Melee attacks have Favor.
    schema.meleeReflexVulnerable = new fields.BooleanField({
      initial: false,
      label: "Vulnerable (Melee attacks and Reflex Saves only)"
    });

    // Moves by crawling (Prone: 2' of Speed per 1' of movement) — Speed is halved
    schema.speedHalved = new fields.BooleanField({
      initial: false,
      label: "Speed Halved (crawling)"
    });

    // Armor bonus from Active Effects (same key as characters: Warded). Added to the authored Armor in
    // prepareDerivedData; the edit-mode input shows the source value.
    schema.armorBonus = new fields.ArrayField(
      new fields.StringField({ blank: true }),
      { initial: [], label: "Armor Bonus", hint: "Number or formula added to Armor." }
    );

    // Combat zone
    schema.zone = new fields.StringField({
      required: false,
      nullable: true,
      initial: null,
      choices: ['frontline', 'midline', 'backline']
    });

    // Description
    schema.description = new fields.StringField({
      required: false,
      nullable: false,
      initial: '',
    });

    // Actions
    schema.actions = new fields.ArrayField(
      new fields.SchemaField({
        name: new fields.StringField({
          required: false,
          nullable: false,
          initial: '',
        }),
        note: new fields.StringField({
          required: false,
          nullable: false,
          initial: '',
        }),
        recharge: new fields.StringField({
          required: false,
          nullable: false,
          initial: '',
        }),
        rechargeCountdownId: new fields.StringField({
          required: false,
          nullable: true,
          initial: null,
        }),
        flatDamage: new fields.StringField({
          required: false,
          nullable: false,
          initial: '',
        }),
        rollDamage: new fields.StringField({
          required: false,
          nullable: false,
          initial: '',
        }),
        damageType: new fields.StringField({
          required: false,
          nullable: false,
          initial: '-',
        }),
        attackType: new fields.StringField({
          required: false,
          nullable: true,
          initial: 'melee',
          choices: ['melee', 'ranged', 'castClose', 'castRanged']
        }),
        // Range when the statblock indicates one (book p.14: "Melee Attack: Assumes Close unless indicated.
        // Ranged Attack: Assumes Far unless indicated."): '' = from the attack type, else close / near / far.
        // `rangeFeet` (a distance, e.g. "Melee Attack, 10'", "15' Cone") beats the band. Read by MovementRules.
        range: new fields.StringField({
          required: false,
          blank: true,
          initial: '',
        }),
        rangeFeet: new fields.NumberField({
          required: false,
          nullable: true,
          integer: true,
          min: 0,
          initial: null,
        }),
        // Weapon Properties the statblock lists ("Melee Attack, Thrown"), keys of CONFIG.VAGABOND.weaponProperties
        properties: new fields.ArrayField(
          new fields.StringField({ required: true, blank: false }),
          { initial: () => [] }
        ),
        extraInfo: new fields.StringField({
          required: false,
          nullable: false,
          initial: '',
        }),
        weaponId: new fields.StringField({
          required: false,
          nullable: false,
          initial: '',
        }),
        weaponPrevName: new fields.StringField({
          required: false,
          nullable: false,
          initial: '',
        }),
        weaponPrevFlatDamage: new fields.StringField({
          required: false,
          nullable: false,
          initial: '',
        }),
        weaponPrevRollDamage: new fields.StringField({
          required: false,
          nullable: false,
          initial: '',
        }),
        causedStatuses: new fields.ArrayField(
          new fields.SchemaField({
            statusId:           new fields.StringField({ required: false, blank: true, initial: '' }),
            requiresDamage:     new fields.BooleanField({ required: true, initial: true }),
            saveType:           new fields.StringField({ required: false, blank: true, initial: 'any' }),
            duration:           new fields.StringField({ required: false, blank: true, initial: '' }),
            tickDamageEnabled:  new fields.BooleanField({ required: true, initial: false }),
            damageOnTick:       new fields.StringField({ required: false, blank: true, initial: '' }),
            damageType:         new fields.StringField({ required: false, blank: true, initial: '-' }),
            // TODO: fatigueOnTick — see base-equipment.mjs causedStatuses for full re-enable checklist.
            // fatigueOnTick: new fields.NumberField({ required: false, integer: true, min: 0, initial: 0, nullable: false }),
          }),
          { required: true, initial: [] }
        ),
        critCausedStatuses: new fields.ArrayField(
          new fields.SchemaField({
            statusId:           new fields.StringField({ required: false, blank: true, initial: '' }),
            requiresDamage:     new fields.BooleanField({ required: true, initial: true }),
            saveType:           new fields.StringField({ required: false, blank: true, initial: 'any' }),
            duration:           new fields.StringField({ required: false, blank: true, initial: '' }),
            tickDamageEnabled:  new fields.BooleanField({ required: true, initial: false }),
            damageOnTick:       new fields.StringField({ required: false, blank: true, initial: '' }),
            damageType:         new fields.StringField({ required: false, blank: true, initial: '-' }),
            // TODO: fatigueOnTick — see base-equipment.mjs causedStatuses for full re-enable checklist.
            // fatigueOnTick: new fields.NumberField({ required: false, integer: true, min: 0, initial: 0, nullable: false }),
          }),
          { required: true, initial: [] }
        ),
        // Executable macros — `macro` (always shown) and `hitMacro` (on the
        // damage/use card). NPCs have no attack roll, so both appear on use.
        macro: new fields.SchemaField({
          enabled:  new fields.BooleanField({ initial: false }),
          uuid:     new fields.StringField({ blank: true, initial: '' }),
          command:  new fields.StringField({ blank: true, initial: '' }),
          label:    new fields.StringField({ blank: true, initial: '' }),
          runAsGM:  new fields.BooleanField({ initial: false }),
        }),
        hitMacro: new fields.SchemaField({
          enabled:  new fields.BooleanField({ initial: false }),
          uuid:     new fields.StringField({ blank: true, initial: '' }),
          command:  new fields.StringField({ blank: true, initial: '' }),
          label:    new fields.StringField({ blank: true, initial: '' }),
          runAsGM:  new fields.BooleanField({ initial: false }),
        }),
      }),
      { required: true, initial: [] }
    );

    // Abilities
    schema.abilities = new fields.ArrayField(
      new fields.SchemaField({
        name: new fields.StringField({
          required: false,
          nullable: false,
          initial: '',
        }),
        description: new fields.StringField({
          required: false,
          nullable: false,
          initial: '',
        }),
      }),
      { required: true, initial: [] }
    );

    return schema;
  }

  /**
   * Reset bonus fields before Active Effects apply
   */
  prepareBaseData() {
    super.prepareBaseData();

    // Reset fatigue bonus
    this.fatigueBonus = [];

    // Reset universal damage bonuses
    this.universalDamageBonus = [];
    this.universalWeaponDamageBonus = [];
    this.universalSpellDamageBonus = [];
    this.universalAlchemicalDamageBonus = [];

    for (const save of (CONFIG.VAGABOND.homebrew?.saves ?? [])) {
      this[`${save.key}CritBonus`] = [];
    }

    // Reset dice bonuses
    this.universalDamageDice = [];
    this.universalWeaponDamageDice = [];
    this.universalSpellDamageDice = [];
    this.universalAlchemicalDamageDice = [];

    // Reset per-die doubling and save-vs-status bonuses (raw string arrays — parsed at roll time)
    this.bonusPerDamageDieDoubleVsBeingTypes = [];
    this.saveVsStatusBonuses = [];

    // Reset per-die bonuses / penalties
    this.damageDiePenalty = [];
    this.healingDiePenalty = [];
    this.bonusPerDamageDie = [];
    this.weaponBonusPerDamageDie = [];
    this.spellBonusPerDamageDie = [];
    this.alchemicalBonusPerDamageDie = [];

    // Reset Status Condition Fields (override-mode AE targets — see actor-character.mjs)
    this.incomingHealingModifier = 0;
    this.incomingAttacksModifier = 'none';
    this.outgoingSavesModifier = 'none';
    this.autoFailStats = [];
    this.autoFailAllRolls = false;
    this.vulnerable = false;
    this.meleeReflexVulnerable = false;
    this.defenderStatusModifiers.attackersAreBlinded = false;
    this.defenderStatusModifiers.closeAttacksAutoCrit = false;
    this.speedHalved = false;
    this.armorBonus = [];
  }

  /**
   * Evaluate a formula field that can contain either a simple number, a Roll formula, or an array of formulas.
   * @param {string|number|Array<string>} formula - The formula(s) to evaluate (e.g., "1", "@threatLevel", or ["1", "@threatLevel"])
   * @param {object} rollData - The roll data context (from getRollData())
   * @returns {number} The evaluated result (sum of all formulas), or 0 if invalid
   * @private
   */
  _evaluateFormulaField(formula, rollData) {
    // Handle empty/null/undefined
    if (!formula) return 0;

    // If it's an array, evaluate each formula and sum the results
    if (Array.isArray(formula)) {
      let total = 0;
      for (const f of formula) {
        total += this._evaluateSingleFormula(f, rollData);
      }
      return total;
    }

    // Single formula (backward compatibility with old StringField data)
    return this._evaluateSingleFormula(formula, rollData);
  }

  /**
   * Evaluate a single formula string or number.
   * @param {string|number} formula - The formula to evaluate (e.g., "1", "@threatLevel")
   * @param {object} rollData - The roll data context (from getRollData())
   * @returns {number} The evaluated result, or 0 if invalid
   * @private
   */
  _evaluateSingleFormula(formula, rollData) {
    // Handle empty/null/undefined
    if (!formula) return 0;

    // Convert to string if it's a number
    const formulaStr = String(formula).trim();
    if (formulaStr === '') return 0;

    try {
      // Replace @variables with their values from rollData
      const replaced = Roll.replaceFormulaData(formulaStr, rollData, { missing: 0 });

      // Safely evaluate the expression
      const result = Roll.safeEval(replaced);

      // Handle NaN or invalid results
      if (result === null || result === undefined || isNaN(result)) {
        console.warn(`Vagabond | NPC Formula evaluation returned invalid result: ${formulaStr} → ${replaced} → ${result}`);
        return 0;
      }

      return Number(result);
    } catch (err) {
      console.warn(`Vagabond | NPC Invalid formula in bonus field: "${formulaStr}"`, err);
      return 0;
    }
  }

  /**
   * Evaluate all formula bonus fields for NPCs.
   * @param {object} rollData - The roll data context
   * @private
   */
  _evaluateAllBonusFields(rollData) {
    // Universal damage bonuses
    this.universalDamageBonus = this._evaluateFormulaField(this.universalDamageBonus, rollData);
    this.universalWeaponDamageBonus = this._evaluateFormulaField(this.universalWeaponDamageBonus, rollData);
    this.universalSpellDamageBonus = this._evaluateFormulaField(this.universalSpellDamageBonus, rollData);
    this.universalAlchemicalDamageBonus = this._evaluateFormulaField(this.universalAlchemicalDamageBonus, rollData);

    this.bonusPerDamageDie = this._evaluateFormulaField(this.bonusPerDamageDie, rollData);
    this.damageDiePenalty = Math.max(0, this._evaluateFormulaField(this.damageDiePenalty, rollData));
    this.healingDiePenalty = Math.max(0, this._evaluateFormulaField(this.healingDiePenalty, rollData));
    this.weaponBonusPerDamageDie = this._evaluateFormulaField(this.weaponBonusPerDamageDie, rollData);
    this.spellBonusPerDamageDie = this._evaluateFormulaField(this.spellBonusPerDamageDie, rollData);
    this.alchemicalBonusPerDamageDie = this._evaluateFormulaField(this.alchemicalBonusPerDamageDie, rollData);

    // Cleave's target cap is derived from the weapon's own die size, see
    // VAGABOND.weaponDieSteps — no formula field needed. Vicious = flat +1 crit die.
    for (const save of (CONFIG.VAGABOND.homebrew?.saves ?? [])) {
      const k = `${save.key}CritBonus`;
      this[k] = this._evaluateFormulaField(this[k], rollData);
    }

    // Fatigue bonus
    this.fatigueBonus = this._evaluateFormulaField(this.fatigueBonus, rollData);

    // Health bonus from base actor
    if (this.health) {
      this.health.bonus = this._evaluateFormulaField(this.health.bonus, rollData);
    }
  }

  prepareDerivedData() {
    // Evaluate formula bonus fields first
    // NPCs have simpler roll data (CR, stats, etc.)
    const rollData = {
      hd: this.hd || 0,
      threatLevel: this.threatLevel || 0
    };

    this._evaluateAllBonusFields(rollData);

    // Heal speed corrupted by speed-zeroing status effects.
    // The shared status AEs (dazed, prone, restrained, incapacitated, paralyzed,
    // unconscious, dead) target `system.speed.bonus`. Characters have a `bonus`
    // subfield there, but NPC `system.speed` is a plain NumberField — so Foundry's
    // change pipeline merges the dotted key and replaces the number with
    // `{ bonus: '-999' }`, which renders as "[object Object]". All of those statuses
    // mean "speed reduced to 0", so coercing the object back to 0 is the correct value.
    const speedZeroed = typeof this.speed !== 'number';
    const speedMod = speedZeroed ? 0 : this._evaluateFormulaField(this.speedModifier, rollData);
    // Every Speed (base and typed: Fly 60' …) gets the same zeroing / modifiers / crawl halving
    const finalSpeed = (value) => {
      let s = speedZeroed ? 0 : Math.max(0, (Number(value) || 0) + speedMod);
      if (this.speedHalved) s = Math.floor(s / 2);
      return s;
    };
    if (speedZeroed) this.speed = 0;
    // Speed modifiers (Hastened / Slowed / Frozen) — a zeroed Speed stays 0; Crawling (Prone): halved
    else this.speed = finalSpeed(this.speed);
    // Typed Speeds after modifiers (0 = moves that way at its base Speed). Read by MovementRules.speedFeet.
    this.speedByType = {};
    for (const [type, value] of Object.entries(this.speedValues ?? {})) {
      this.speedByType[type] = Number(value) > 0 ? finalSpeed(value) : 0;
    }

    // Armor bonus (Warded)
    this.armor = Math.max(0, (Number(this.armor) || 0) + this._evaluateFormulaField(this.armorBonus, rollData));

    // Calculate fatigueMax from homebrew config + bonus
    this.fatigueMax = (CONFIG.VAGABOND?.homebrew?.derivations?.fatigueNPCMax ?? 5) + (this.fatigueBonus || 0);
    // Clamp current fatigue to fatigueMax
    if (this.fatigue > this.fatigueMax) this.fatigue = this.fatigueMax;

    // --- Format Threat Level to 2 decimal places (e.g., 1.60) ---
    this.threatLevelFormatted = (this.threatLevel || 0).toFixed(2);

    // Calculate HP max based on HD and size
    // If size is small: HD * 1, otherwise: HD * 4.5 (rounded down)
    const isSmall = this.size === 'small';
    const baseMaxHP = isSmall ? this.hd : Math.floor(this.hd * 4.5);
    
    // Add to existing value (which includes Active Effects modifications)
    this.health.max = (this.health.max || 0) + baseMaxHP;

    // Format appearing for display in locked mode
    if (this.locked && this.appearing) {
      this.appearingFormatted = this.formatAppearing(this.appearing);
    } else {
      this.appearingFormatted = this.appearing;
    }

    // Format actions for display in locked mode
    if (this.locked && this.actions) {
      this.actions.forEach((action, index) => {
        action.rechargeFormatted = this.formatRecharge(action.recharge);
        action.rollDamageFormatted = this.formatRollDamage(action.rollDamage);
        action.extraInfoFormatted = this.formatExtraInfo(action.extraInfo);
      });
    }

    // Format abilities for display in locked mode
    if (this.locked && this.abilities) {
      this.abilities.forEach((ability, index) => {
        ability.descriptionFormatted = this.formatAbilityDescription(ability.description);
      });
    }

    // Prepare Speed Types for Locked Display (Label + Hint)
    if (this.speedTypes && this.speedTypes.length > 0) {
      this.speedTypesDisplay = this.speedTypes.map(key => {
        return {
          label: game.i18n.localize(CONFIG.VAGABOND.speedTypes[key]),
          hint: game.i18n.localize(CONFIG.VAGABOND.speedTypeHints[key])
        };
      });
    } else {
      this.speedTypesDisplay = [];
    }

    // Format Speed Display with specific movement type values
    // Example: "30' (Fly: 90', Swim, Climb: 15')" - types always show, values only if > 0
    if (this.locked && this.speedTypes && this.speedTypes.length > 0) {
      const speedParts = [];

      // Collect all movement types - show name always, value only if > 0
      for (const type of this.speedTypes) {
        const speedValue = this.speedValues?.[type] || 0;
        const label = game.i18n.localize(CONFIG.VAGABOND.speedTypes[type]);

        if (speedValue > 0) {
          // Custom speed value: "Fly: 90'"
          speedParts.push(`${label}: ${speedValue}'`);
        } else {
          // No custom value, just show the type name: "Fly"
          speedParts.push(label);
        }
      }

      // Format: "30' (Fly: 90', Swim, Climb: 15')"
      if (speedParts.length > 0) {
        this.speedFormatted = `${this.speed}' (${speedParts.join(', ')})`;
      } else {
        this.speedFormatted = `${this.speed}'`;
      }
    } else {
      this.speedFormatted = `${this.speed}'`;
    }

  }

  /**
   * Format appearing field for dice rolls
   * Converts "d6" to "[[/r d6]]", "2d8" to "[[/r 2d8]]", etc.
   * DOES NOT convert "Cdx" patterns - those are for countdown dice
   */
  formatAppearing(appearing) {
    if (!appearing) return '';

    // Check if it's already a roll link
    if (appearing.includes('[[/r')) return appearing;

    // Check for countdown dice pattern first - don't convert these
    const countdownPattern = /^Cd(\d+)$/i;
    if (countdownPattern.test(appearing.trim())) {
      return appearing; // Return as-is, don't convert to roll
    }

    // Check if it matches dice notation (e.g., "d6", "2d8", "3d10")
    const dicePattern = /^(\d*)d(\d+)$/i;
    if (dicePattern.test(appearing.trim())) {
      return `[[/r ${appearing.trim()}]]`;
    }

    // If it's just a number, return as-is
    return appearing;
  }

  /**
   * Format recharge field for dice rolls or countdown dice triggers
   * Converts "Cd6" to clickable span for countdown dice creation
   * Converts "C2d6" to "[[/r 2d6]]" for roll links
   * If no 'C' prefix, just returns the value as-is (plain number)
   */
  formatRecharge(recharge) {
    if (!recharge) return '';

    // Check if it's already a roll link
    if (recharge.includes('[[/r')) return recharge;

    // Check for countdown dice pattern: Cd4, Cd6, Cd8, Cd10, Cd12, Cd20
    // This matches single dice only (no quantity prefix)
    const countdownPattern = /^Cd(\d+)$/i;
    const countdownMatch = recharge.trim().match(countdownPattern);

    if (countdownMatch) {
      const diceSize = countdownMatch[1];
      // Wrap in a clickable span with data-action for ApplicationV2 action routing
      return `<span class="countdown-dice-trigger" data-action="createCountdownFromRecharge" data-dice-type="d${diceSize}">${recharge}</span>`;
    }

    // Check if it matches dice notation with C prefix and quantity (e.g., "C2d8")
    // This won't match the countdown pattern above since it has no quantity
    const dicePattern = /^C(\d+)d(\d+)$/i;
    const rollMatch = recharge.trim().match(dicePattern);
    if (rollMatch) {
      const quantity = rollMatch[1];
      const diceSize = rollMatch[2];
      const diceFormula = `${quantity}d${diceSize}`;
      return `[[/r ${diceFormula}]]`;
    }

    // If it's just a number or other text, return as-is
    return recharge;
  }

  /**
   * Format roll damage for inline rolls
   * Converts dice formulas like "2d8", "2d8+2", "d6+4" to roll links "[[/r 2d8+2]]"
   * DOES NOT convert "Cdx" patterns - those are for countdown dice
   */
  formatRollDamage(rollDamage) {
    if (!rollDamage) return '';

    // Check if it's already a roll link
    if (rollDamage.includes('[[/r')) return rollDamage;

    // Check for countdown dice pattern first - don't convert these
    const countdownPattern = /^Cd(\d+)$/i;
    if (countdownPattern.test(rollDamage.trim())) {
      return rollDamage; // Return as-is, don't convert to roll
    }

    // Check if it contains dice notation (e.g., "2d8", "d6+2", "3d10+5")
    const dicePattern = /\d*d\d+/i;
    if (dicePattern.test(rollDamage.trim())) {
      return `[[/r ${rollDamage.trim()}]]`;
    }

    // If it's not dice notation, return as-is
    return rollDamage;
  }

  /**
   * Format ability description for dice rolls and countdown dice
   * Converts dice notation like "d4", "d6", "2d8" to roll links "[[/r d4]]"
   * Converts "Cdx" or "cdx" patterns to clickable spans for countdown dice creation
   * Handles multiple dice in the same string
   */
  formatAbilityDescription(description) {
    if (!description) return '';

    // Use centralized text parser for both countdown dice and regular dice
    return VagabondTextParser.parseAll(description);
  }

  /**
   * Format extra info field for dice rolls and countdown dice
   * Same logic as formatAbilityDescription
   */
  formatExtraInfo(extraInfo) {
    if (!extraInfo) return '';

    // Use centralized text parser for both countdown dice and regular dice
    return VagabondTextParser.parseAll(extraInfo);
  }
}
