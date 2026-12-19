import { VAGABOND_HOMEBREW_DEFAULTS } from './homebrew-config.mjs';

/**
 * `CONFIG.VAGABOND` — the single source of game data (equipment / damage / status / delivery types, sizes, statuses,
 * weapon properties, NPC and crafting tables…). Stats, Skills, Saves and anything homebrew-driven are rebuilt at
 * runtime by `applyRuntimeHomebrewOverrides()` (`homebrew-config.mjs`): read them from `CONFIG.VAGABOND.homebrew.*`.
 */
export const VAGABOND = {};

/**
 * Equipment types for items
 * @type {Object}
 */
VAGABOND.equipmentTypes = {
  'weapon': 'VAGABOND.EquipmentTypes.weapon',
  'armor': 'VAGABOND.EquipmentTypes.armor',
  'gear': 'VAGABOND.EquipmentTypes.gear',
  'alchemical': 'VAGABOND.EquipmentTypes.alchemical',
  'relic': 'VAGABOND.EquipmentTypes.relic',
  'container': 'VAGABOND.EquipmentTypes.container'
};

/**
 * Favor/Hinder states for rolls
 * @type {Object}
 */
VAGABOND.favorHinderStates = {
  'none': 'VAGABOND.FavorHinder.none',
  'favor': 'VAGABOND.FavorHinder.favor',
  'hinder': 'VAGABOND.FavorHinder.hinder'
};


//Default placeholder images
VAGABOND.actorTypeImages = {
  //character: "systems/vagabond/assets/default-character.svg",
  npc: "systems/vagabond/assets/ui/default-npc.svg"
};

/**
 * The set of Stats used within the Vagabond system.
 * @type {Object}
 */
VAGABOND.stats = {
  might: 'VAGABOND.Stat.Might.long',
  dexterity: 'VAGABOND.Stat.Dexterity.long',
  awareness: 'VAGABOND.Stat.Awareness.long',
  reason: 'VAGABOND.Stat.Reason.long',
  presence: 'VAGABOND.Stat.Presence.long',
  luck: 'VAGABOND.Stat.Luck.long',
};

VAGABOND.statAbbreviations = {
  might: 'VAGABOND.Stat.Might.abbr',
  dexterity: 'VAGABOND.Stat.Dexterity.abbr',
  awareness: 'VAGABOND.Stat.Awareness.abbr',
  reason: 'VAGABOND.Stat.Reason.abbr',
  presence: 'VAGABOND.Stat.Presence.abbr',
  luck: 'VAGABOND.Stat.Luck.abbr',
};

VAGABOND.skills = {
  arcana: "VAGABOND.Skills.Arcana",
  craft: "VAGABOND.Skills.Craft",
  medicine: "VAGABOND.Skills.Medicine",
  brawl: "VAGABOND.Skills.Brawl",
  finesse: "VAGABOND.Skills.Finesse",
  melee: "VAGABOND.Skills.Melee",
  ranged: "VAGABOND.Skills.Ranged",
  sneak: "VAGABOND.Skills.Sneak",
  detect: "VAGABOND.Skills.Detect",
  mysticism: "VAGABOND.Skills.Mysticism",
  survival: "VAGABOND.Skills.Survival",
  influence: "VAGABOND.Skills.Influence",
  leadership: "VAGABOND.Skills.Leadership",
  performance: "VAGABOND.Skills.Performance"
};

/**
 * Resource types for perk prerequisites
 * Used to define minimum resource requirements (e.g., "Must have 50 max mana")
 * @type {Object}
 */
VAGABOND.resourceTypes = {
  maxMana: "VAGABOND.ResourceTypes.MaxMana",
  manaPerCast: "VAGABOND.ResourceTypes.ManaPerCast",
  wealth: "VAGABOND.ResourceTypes.Wealth",
  inventorySlots: "VAGABOND.ResourceTypes.InventorySlots",
  speed: "VAGABOND.ResourceTypes.Speed",
  maxHP: "VAGABOND.ResourceTypes.MaxHP",
  currentLuck: "VAGABOND.ResourceTypes.CurrentLuck"
};

/**
 * Size categories for actors
 * @type {Object}
 */
VAGABOND.sizes = {
  'small': 'VAGABOND.Sizes.small',
  'medium': 'VAGABOND.Sizes.medium',
  'large': 'VAGABOND.Sizes.large',
  'huge': 'VAGABOND.Sizes.huge',
  'giant': 'VAGABOND.Sizes.giant',
  'colossal': 'VAGABOND.Sizes.colossal'
};

/**
 * Being types for NPCs and ancestry items
 * @type {Object}
 */
VAGABOND.beingTypes = {
  'Humanlike': 'VAGABOND.BeingTypes.Humanlike',
  'Fae': 'VAGABOND.BeingTypes.Fae',
  'Cryptid': 'VAGABOND.BeingTypes.Cryptid',
  'Artificials': 'VAGABOND.BeingTypes.Artificials',
  'Beasts': 'VAGABOND.BeingTypes.Beasts',
  'Outers': 'VAGABOND.BeingTypes.Outers',
  'Primordials': 'VAGABOND.BeingTypes.Primordials',
  'Undead': 'VAGABOND.BeingTypes.Undead',
  'Hellspawn': 'VAGABOND.BeingTypes.Hellspawn'
};

/**
 * Progress Clock configurations
 * @type {Object}
 */
VAGABOND.clockSizes = {
  'S': 75,
  'M': 100,
  'L': 150
};

VAGABOND.clockPositions = {
  'top-right': 'VAGABOND.ProgressClock.Position.TopRight',
  'top-left': 'VAGABOND.ProgressClock.Position.TopLeft',
  'bottom-right': 'VAGABOND.ProgressClock.Position.BottomRight',
  'bottom-left': 'VAGABOND.ProgressClock.Position.BottomLeft'
};

VAGABOND.clockSegments = [4, 6, 8, 10, 12];

/**
 * Inventory / equipment RAW limits.
 * - maxEquippedWeaponSlots: total Slots of Equipped Weapons a character can wield (RAW: 3).
 * - zeroSlotStackSize: how many 0-Slot items pool into a single occupied Slot (RAW: 10).
 * @type {number}
 */
VAGABOND.maxEquippedWeaponSlots = 3;
VAGABOND.zeroSlotStackSize = 10;

/**
 * Lodging expenses for Rest downtime activity
 * Cost is in silver pieces per day
 * @type {Object}
 */
VAGABOND.lodgingExpenses = {
  'none': { label: 'VAGABOND.Downtime.Lodging.none', cost: 0 },
  'horrible': { label: 'VAGABOND.Downtime.Lodging.horrible', cost: 1 },
  'poor': { label: 'VAGABOND.Downtime.Lodging.poor', cost: 2 },
  'modest': { label: 'VAGABOND.Downtime.Lodging.modest', cost: 10 },
  'comfortable': { label: 'VAGABOND.Downtime.Lodging.comfortable', cost: 20 },
  'luxury': { label: 'VAGABOND.Downtime.Lodging.luxury', cost: 40 },
  'opulent': { label: 'VAGABOND.Downtime.Lodging.opulent', cost: 100 } // silver (converted via CurrencyHelper)
};

/**
 * Wild Game found by the Hunting downtime activity (rolled on 1d6; a Crit picks one).
 * `qty` = how many are found, `hp` = HP of one (= Rations harvested, ×3 for Prey;
 * Materials = HP × 5s). HP mirrors the bestiary entries.
 * @type {Array<{key: string, label: string, qty: string, hp: number, prey: boolean}>}
 */
VAGABOND.wildGame = [
  { key: 'wolf',   label: 'VAGABOND.Downtime.WildGame.wolf',   qty: '2d6', hp: 9,  prey: false },
  { key: 'fowl',   label: 'VAGABOND.Downtime.WildGame.fowl',   qty: '1d6', hp: 1,  prey: true },
  { key: 'vermin', label: 'VAGABOND.Downtime.WildGame.vermin', qty: '2d6', hp: 1,  prey: true },
  { key: 'deer',   label: 'VAGABOND.Downtime.WildGame.deer',   qty: '1d6', hp: 4,  prey: true },
  { key: 'boar',   label: 'VAGABOND.Downtime.WildGame.boar',   qty: '1d6', hp: 13, prey: false },
  { key: 'cattle', label: 'VAGABOND.Downtime.WildGame.cattle', qty: '1d4', hp: 18, prey: true },
];

/**
 * Saves againts damage of spells, weapons, and attacks
 * Universal list used across the entire system
 * @type {Object}
 */
VAGABOND.saves = {
  'reflex': 'VAGABOND.Saves.Reflex.name',
  'endure': 'VAGABOND.Saves.Endure.name',
  'will': 'VAGABOND.Saves.Will.name'
};

/**
 * Damage types for spells, weapons, and attacks
 * Universal list used across the entire system
 * @type {Object}
 */
VAGABOND.damageTypes = {
  '-': 'VAGABOND.DamageTypes.None',
  'acid': 'VAGABOND.DamageTypes.Acid',
  'fire': 'VAGABOND.DamageTypes.Fire',
  'shock': 'VAGABOND.DamageTypes.Shock',
  'poison': 'VAGABOND.DamageTypes.Poison',
  'cold': 'VAGABOND.DamageTypes.Cold',
  'blunt': 'VAGABOND.DamageTypes.Blunt',
  'piercing': 'VAGABOND.DamageTypes.Piercing',
  'slashing': 'VAGABOND.DamageTypes.Slashing',
  'physical': 'VAGABOND.DamageTypes.Physical',
  'necrotic': 'VAGABOND.DamageTypes.Necrotic',
  'psychic': 'VAGABOND.DamageTypes.Psychic',
  'magical': 'VAGABOND.DamageTypes.Magical',
  'healing': 'VAGABOND.DamageTypes.Healing',
  'recover': 'VAGABOND.DamageTypes.Recover',
  'recharge': 'VAGABOND.DamageTypes.Recharge'
};

/**
 * Material weaknesses - special metals that can trigger weakness
 * These are checked against weapon.system.metal during damage calculation
 * @type {Object}
 */
VAGABOND.materialWeaknesses = {
  'adamant': 'VAGABOND.MaterialWeaknesses.Adamant',
  'axe': 'VAGABOND.MaterialWeaknesses.Axe',
  'coldIron': 'VAGABOND.MaterialWeaknesses.ColdIron',
  'silver': 'VAGABOND.MaterialWeaknesses.Silver'
};

/**
 * All weakness types (damage types + material weaknesses combined)
 * Used in UI for weakness selection dropdowns
 * @type {Object}
 */
VAGABOND.allWeaknessTypes = {
  ...VAGABOND.damageTypes,
  ...VAGABOND.materialWeaknesses
};

/**
 * Status conditions for NPC immunities
 * @type {Object}
 */
VAGABOND.statusConditions = {
  'berserk': 'VAGABOND.StatusConditions.Berserk',
  'blinded': 'VAGABOND.StatusConditions.Blinded',
  'burning': 'VAGABOND.StatusConditions.Burning',
  'frostburning': 'VAGABOND.StatusConditions.Frostburning',
  'charmed': 'VAGABOND.StatusConditions.Charmed',
  'confused': 'VAGABOND.StatusConditions.Confused',
  'dazed': 'VAGABOND.StatusConditions.Dazed',
  'dead': 'VAGABOND.StatusConditions.Dead',
  'fatigued': 'VAGABOND.StatusConditions.Fatigued',
  'focusing': 'VAGABOND.StatusConditions.Focusing',
  'frightened': 'VAGABOND.StatusConditions.Frightened',
  'incapacitated': 'VAGABOND.StatusConditions.Incapacitated',
  'invisible': 'VAGABOND.StatusConditions.Invisible',
  'paralyzed': 'VAGABOND.StatusConditions.Paralyzed',
  'prone': 'VAGABOND.StatusConditions.Prone',
  'restrained': 'VAGABOND.StatusConditions.Restrained',
  'grappling': 'VAGABOND.StatusConditions.Grappling',
  'sickened': 'VAGABOND.StatusConditions.Sickened',
  'suffocating': 'VAGABOND.StatusConditions.Suffocating',
  'unconscious': 'VAGABOND.StatusConditions.Unconscious',
  'vulnerable': 'VAGABOND.StatusConditions.Vulnerable',
  'doomed': 'VAGABOND.StatusConditions.Doomed'
};

/**
 * Full status effect definitions for token HUD
 * Used when "Use Vagabond Status Conditions" setting is enabled
 * Uses Foundry's default icons as placeholders until custom artwork is provided
 * All 17 status conditions from the Vagabond rulebook (Core Rulebook p. 11)
 *
 * AUTOMATED STATUS CONDITIONS:
 * Status effects with "changes" arrays automatically apply Active Effects when applied to tokens.
 * These implement the mechanical effects of the status condition using the Active Effects system.
 *
 * @type {Array}
 */
/**
 * The rulebook's Statuses (Alpha 3 p. 11). Every other entry of `statusEffectDefinitions` is a Tracker:
 * a system aid (Focusing, Flanked, Hexed, Blessed…). The token HUD lists the two groups under their own
 * headings, and the `statusEffectsMode` setting can hide the Trackers from it.
 * @type {Set<string>}
 */
VAGABOND.bookStatusIds = new Set([
  'berserk', 'blinded', 'burning', 'frostburning', 'charmed', 'confused', 'dazed', 'fatigued', 'frightened', 'incapacitated',
  'invisible', 'paralyzed', 'prone', 'restrained', 'sickened', 'suffocating', 'unconscious', 'vulnerable',
]);

/**
 * Statuses that stack across sources (book, Burning: "can stack from multiple sources, but never
 * from the same source"). One status effect + one countdown die per source — see
 * `StatusHelper.applyStatus` / `sourceKeyFor`. Only Burning carries that text in the book.
 * @type {string[]}
 */
VAGABOND.stackingStatuses = ['burning', 'frostburning'];

/**
 * Statuses that ARE another Status with something extra (Frostburn: "Burning (d4, Speed reduced by 10')").
 * Immunity / resistance to the base Status covers them (`StatusHelper.isStatusImmune` / `isStatusResisted`).
 * @type {Record<string, string>}
 */
VAGABOND.statusCountsAs = { frostburning: 'burning' };

VAGABOND.statusEffectDefinitions = [
  // AUTO-MANAGED (applied/removed by system code)
  {
    id: 'focusing',
    name: 'VAGABOND.StatusConditions.Focusing',
    img: '/icons/magic/lightning/projectile-tendrils-teal.webp',
    statuses: ['focusing'],
    description: "<ul><li>Sustaining one or more Spells through Focus</li><li data-manual>Ends if dropped, on taking damage from a Save failed by 5 or more, or by Focusing on another effect</li></ul>"
  },

  // MANUAL TRACKING
  {
    id: 'berserk',
    name: 'VAGABOND.StatusConditions.Berserk',
    img: '/icons/magic/perception/eye-ringed-glow-angry-large-red.webp',
    statuses: ['berserk'],
    description: "<ul><li data-manual>The only Actions it can take are Attack, Jump, and Rush</li><li data-manual>Can't Focus</li><li data-manual>Can't be Frightened</li><li data-manual>Doesn't make Morale Checks</li></ul>"
  },
  {
    id: 'burning',
    name: 'VAGABOND.StatusConditions.Burning',
    img: '/icons/magic/fire/flame-burning-creature-skeleton.webp',
    statuses: ['burning'],
    description: "<ul><li data-manual>Takes the damage in parentheses at the start of its Turns</li><li data-manual>Ends when a condition ends it (such as dousing fire)</li><li data-manual>Stacks from different sources, never from the same source</li></ul>"
  },
  {
    // Frostburn's Burning: "Burning (d4, Speed reduced by 10') for the duration, ending early in extreme heat".
    // A Burning Status (immunity / resistance to Burning covers it, statusCountsAs) with its Speed change.
    id: 'frostburning',
    name: 'VAGABOND.StatusConditions.Frostburning',
    img: '/icons/magic/fire/explosion-flame-blue.webp',
    statuses: ['frostburning'],
    description: "<ul><li>Speed -10'</li><li data-manual>Takes the damage in parentheses (Cold) at the start of its Turns</li><li data-manual>Ends early in extreme heat</li><li data-manual>Stacks from different sources, never from the same source</li></ul>",
    changes: [
      { key: 'system.speedModifier', type: 'add', value: '-10' }
    ]
  },
  {
    id: 'charmed',
    name: 'VAGABOND.StatusConditions.Charmed',
    img: '/icons/magic/life/heart-cross-strong-flame-purple-orange.webp',
    statuses: ['charmed'],
    description: "<ul><li data-manual>Can't willingly attack the charmer</li></ul>"
  },
  {
    // Not a book Status: marks a Being standing in Sunlight so Nightwalker / Sunlight Hypersensitivity /
    // Vampiric rules (NPC fields `sunlightHarm`, `regenStopsInSunlight`, `hpFloor`) can read it. Toggle it by hand.
    id: 'sunlit',
    name: 'VAGABOND.StatusConditions.Sunlit',
    img: '/icons/magic/light/beam-rays-yellow.webp',
    statuses: ['sunlit'],
    description: "<ul><li>Nightwalker: burns, Incapacitated</li><li>Vampire: burns, stops regenerating</li><li>Zombie: loses its 1 HP floor</li><li data-manual>Toggle it while the Being stands in Sunlight</li></ul>"
  },
  {
    id: 'suffocating',
    name: 'VAGABOND.StatusConditions.Suffocating',
    img: '/icons/magic/death/skeleton-skull-soul-blue.webp',
    statuses: ['suffocating'],
    description: "<ul><li data-manual>Begins after 1 Minute without breathing</li><li data-manual>Heroes: each Round, roll d8; Might or higher = +1 Fatigue</li><li data-manual>Enemies: +1 Fatigue each Round</li></ul>"
  },

  // PARTIAL AUTOMATION
  {
    id: 'dazed',
    name: 'VAGABOND.StatusConditions.Dazed',
    img: '/icons/magic/air/wind-vortex-swirl-blue-purple.webp',
    statuses: ['dazed'],
    description: "<ul><li data-manual>Can't Focus or Move unless it uses an Action to do so</li></ul>",
    changes: [
      {
        key: 'system.speed.bonus',
        type: "add",
        value: '-999'
      }
    ]
  },
  {
    id: 'fatigued',
    name: 'VAGABOND.StatusConditions.Fatigued',
    img: '/icons/skills/wounds/injury-pain-body-orange.webp',
    statuses: ['fatigued'],
    description: "<ul><li>Each Fatigue occupies an Item Slot</li><li data-manual>At 3+ Fatigue: can't Rush</li><li data-manual>At 5 Fatigue: Max and Current HP are 0</li></ul>"
    // NOTE: Fatigued is managed via system.fatigue value, not Active Effects
  },
  {
    id: 'prone',
    name: 'VAGABOND.StatusConditions.Prone',
    img: '/icons/magic/movement/chevrons-down-yellow.webp',
    statuses: ['prone'],
    description: "<ul><li>Moves only by crawling (2' of Speed per 1')</li><li>Vulnerable for Melee attacks and Reflex Saves</li><li data-manual>Dropping or standing uses 10' of Speed</li><li data-manual>Can't Rush</li></ul>",
    changes: [
      {
        key: 'system.speedHalved',
        type: "override",
        value: 'true'
      },
      {
        key: 'system.meleeReflexVulnerable',
        type: "override",
        value: 'true'
      }
    ]
  },

  // FULLY AUTOMATED
  {
    id: 'frightened',
    name: 'VAGABOND.StatusConditions.Frightened',
    img: '/icons/magic/control/fear-fright-monster-grin-purple-blue.webp',
    statuses: ['frightened'],
    description: "<ul><li>-2 to each damage die it deals</li></ul>",
    changes: [
      {
        key: 'system.damageDiePenalty',
        type: "add",
        value: '2'
      }
    ]
  },
  {
    id: 'sickened',
    name: 'VAGABOND.StatusConditions.Sickened',
    img: '/icons/magic/acid/dissolve-pool-bubbles.webp',
    statuses: ['sickened'],
    description: "<ul><li>-2 to each healing die received</li><li data-manual>Effects in parentheses apply while Sickened</li></ul>",
    changes: [
      {
        key: 'system.healingDiePenalty',
        type: "add",
        value: '2'
      }
    ]
  },
  {
    id: 'confused',
    name: 'VAGABOND.StatusConditions.Confused',
    img: '/icons/magic/symbols/question-stone-yellow.webp',
    statuses: ['confused'],
    description: "<ul><li>Its Checks and Saves have Hinder</li><li>Saves against its Actions have Favor</li></ul>",
    changes: [
      {
        key: 'system.favorHinder',
        type: "override",
        value: 'hinder'
      },
      {
        key: 'system.outgoingSavesModifier',
        type: "override",
        value: 'favor'
      }
    ]
  },
  {
    id: 'vulnerable',
    name: 'VAGABOND.StatusConditions.Vulnerable',
    img: '/icons/magic/movement/abstract-ribbons-red-orange.webp',
    statuses: ['vulnerable'],
    description: "<ul><li>Its attacks and its Saves against attacks have Hinder</li><li>Attacks targeting it and Saves against its attacks have Favor</li></ul>",
    changes: [
      // Vulnerable: its Checks and Saves have Hinder (blanket), and system.vulnerable gives
      // attacks / Casts targeting it and Saves against its attacks / Casts Favor
      {
        key: 'system.favorHinder',
        type: "override",
        value: 'hinder'
      },
      {
        key: 'system.vulnerable',
        type: "override",
        value: 'true'
      }
    ]
  },
  {
    // "The Foe is Vulnerable and takes an extra 2 damage from attacks" — deliberately
    // its own independent AE with the same override set as 'vulnerable' above, rather
    // than toggling the literal 'vulnerable' status: keeps Flanked's auto-clear from
    // ever stomping a Vulnerable a GM applied manually for an unrelated reason. The
    // flat damage bonus (VAGABOND.homebrew.derivations.flankedDamageBonus) is applied
    // in VagabondDamageHelper._computeFinalDamage, not here (no matching AE key exists
    // for a flat pre-armor damage add). Auto-applied/cleared by FlankingHelper.evaluate()
    // (attack time) and .evaluateScene() (token move/create/delete) — also manually
    // togglable from the token HUD like any other status.
    id: 'flanked',
    name: 'VAGABOND.StatusConditions.Flanked',
    img: '/icons/skills/melee/strike-slashes-red.webp',
    statuses: ['flanked'],
    description: "<ul><li>Vulnerable</li><li>+2 damage from attacks, before Armor</li></ul>",
    changes: [
      // Vulnerable: its Checks and Saves have Hinder (blanket), and system.vulnerable gives
      // attacks / Casts targeting it and Saves against its attacks / Casts Favor
      {
        key: 'system.favorHinder',
        type: "override",
        value: 'hinder'
      },
      {
        key: 'system.vulnerable',
        type: "override",
        value: 'true'
      }
    ]
  },
  {
    // Informational only — marks a token as currently contributing to a Flank.
    // No mechanical changes of its own (the bonus/Vulnerable lives on 'flanked',
    // applied to the target). Auto-applied/cleared by FlankingHelper (per-attack
    // evaluate() and the movement-driven evaluateScene() sweep) — see
    // flanking-helper.mjs; also manually togglable from the token HUD.
    id: 'flanking',
    name: 'VAGABOND.StatusConditions.Flanking',
    img: '/icons/skills/melee/strike-sword-slashing-red.webp',
    statuses: ['flanking'],
    // Generic fallback only — when auto-applied, FlankingHelper overwrites this
    // with live text naming the Foe(s) being pinned and the co-flanker(s).
    description: "<ul><li>Flanking an adjacent Foe alongside an ally</li><li>That Foe is Flanked</li></ul>",
    changes: []
  },
  {
    // Informational only. Put on a Being while a Witch's Hex is on it (WitchHelper.setHex stamps the hexer's name
    // into the description); also toggleable by hand from the token HUD. The Hex rules (Soul Link, Misery Business)
    // follow the Witch's Hex effect, not this status.
    id: 'hexed',
    name: 'VAGABOND.StatusConditions.Hexed',
    img: '/icons/magic/symbols/runes-triangle-blue.webp',
    statuses: ['hexed'],
    description: "<ul><li>Target of a Witch's Hex</li><li>Rules: the Witch's Hex</li></ul>",
    changes: []
  },
  {
    // Informational only. Put on a Being while it is a Hunter's Mark (HunterHelper.setMark stamps the hunter's name
    // into the description); also toggleable by hand from the token HUD. The Mark rules (Keen/Vicious, Lethal
    // Precision, Apex Predator) follow the Hunter's Mark effect, not this status.
    id: 'marked',
    name: 'VAGABOND.StatusConditions.Marked',
    img: '/icons/skills/targeting/crosshair-pointed-orange.webp',
    statuses: ['marked'],
    description: "<ul><li>Target of a Hunter's Mark</li><li>Rules: the Hunter's Mark</li></ul>",
    changes: []
  },

  // SPELL TRACKERS (not book Statuses): put on a Being under a buff Spell so its numbers change while it lasts.
  // Named "<Spell>: <effect>" so the table reads why it is there; the description quotes the Spell's rule.
  // Applied by the Spell's hit macro (SpellTrackerHelper), removed when the caster's Focus ends, or by hand.
  {
    // Bless: "Targeted Beings of your choice have a d4 bonus to Saves."
    id: 'blessed',
    name: 'VAGABOND.StatusConditions.Blessed',
    img: '/icons/magic/holy/saint-glass-portrait-halo.webp',
    statuses: ['blessed'],
    description: "<ul><li>d4 bonus to Saves</li><li>Ends when the caster stops Focusing</li></ul>",
    changes: [
      { key: 'system.saveBonusDice', type: 'add', value: '1d4' }
    ]
  },
  {
    // Ward: "Targets have +1 Armor" + "you can spend Mana to make a Cast Check to reduce the damage taken by 1d6 per
    // Mana spent" = WardHelper (Ward button), Focus Mana = FocusUpkeep.
    id: 'warded',
    name: 'VAGABOND.StatusConditions.Warded',
    img: '/icons/magic/defensive/shield-barrier-deflect-gold.webp',
    statuses: ['warded'],
    description: "<ul><li>+1 Armor</li><li>When it takes damage from an attack or Cast, the caster can spend Mana to make a Cast Check to reduce the damage by 1d6 per Mana (Ward button on the attack's damage card)</li><li>Focus costs the caster 1 Mana per Target each Round</li><li>Ends when the caster stops Focusing</li></ul>",
    changes: [
      { key: 'system.armorBonus', type: 'add', value: '1' }
    ]
  },
  {
    // Guide: "Checks that rely on sight made against the Target have Favor." No change of its own: attacks and Casts
    // at it get the Favor vote in VagabondRollBuilder.targetingVotes, only from an attacker who can see it.
    id: 'guided',
    name: 'VAGABOND.StatusConditions.Guided',
    img: '/icons/skills/ranged/target-bullseye-arrow-glowing.webp',
    statuses: ['guided'],
    description: "<ul><li>Favor on attacks and Casts against it from Beings that can see it</li><li>Ends when the caster stops Focusing</li><li data-manual>Favor on other Checks against it that rely on sight</li></ul>",
    changes: []
  },
  {
    // Tempo +: Speed +5' (upcast: edit the effect's value for more).
    id: 'hastened',
    name: 'VAGABOND.StatusConditions.Hastened',
    img: '/icons/magic/time/clock-stopwatch-white-blue.webp',
    statuses: ['hastened'],
    description: "<ul><li>Speed +5'</li><li>+5' per extra Mana</li><li>Ends when the caster stops Focusing</li></ul>",
    changes: [
      { key: 'system.speedModifier', type: 'add', value: '5' }
    ]
  },
  {
    // Tempo −: Speed −5' (upcast: edit the effect's value for more).
    id: 'slowed',
    name: 'VAGABOND.StatusConditions.Slowed',
    img: '/icons/magic/time/hourglass-tilted-gray.webp',
    statuses: ['slowed'],
    description: "<ul><li>Speed -5'</li><li>-5' per extra Mana</li><li>Ends when the caster stops Focusing</li></ul>",
    changes: [
      { key: 'system.speedModifier', type: 'add', value: '-5' }
    ]
  },
  {
    // Freeze on a Being: "its Speed is reduced by 10'."
    id: 'frozen',
    name: 'VAGABOND.StatusConditions.Frozen',
    img: '/icons/magic/water/barrier-ice-crystal-wall-faceted-blue.webp',
    statuses: ['frozen'],
    description: "<ul><li>Speed -10'</li><li>Ends when the caster stops Focusing</li></ul>",
    changes: [
      { key: 'system.speedModifier', type: 'add', value: '-10' }
    ]
  },
  {
    // Shrink: "Targets' size and attack damage dice are reduced by one size." The weapon-skill die-size changes are
    // added at init from the homebrew weapon skills (see vagabond.mjs). Size and NPC action damage stay manual.
    // Crit "Duration is Cd6 Rounds (no Focus required)": SpellTrackerHelper adds a linked Cd6 die.
    id: 'shrunk',
    name: 'VAGABOND.StatusConditions.Shrunk',
    img: '/icons/magic/control/silhouette-grow-shrink-blue.webp',
    statuses: ['shrunk'],
    description: "<ul><li>Damage dice one size smaller (character weapons and Spells)</li><li>Ends when the caster stops Focusing; on a Crit it lasts Cd6 Rounds instead (no Focus)</li><li data-manual>Size one smaller</li><li data-manual>NPC attack damage dice one size smaller</li></ul>",
    changes: [
      { key: 'system.spellDamageDieSizeBonus', type: 'add', value: '-2' }
    ]
  },
  {
    // Raise (Alpha 5): "They use their statblocks, but are now Undead with Darksight and are Immune to Poison and
    // Sickened." Put on the raised copy by RaiseHelper (stamped spellTracker + raiseUndead). Being type lives on
    // `system.beingType` (NPC) / `system.attributes.beingType` (Character): both overridden, the other is inert.
    id: 'raised',
    name: 'VAGABOND.StatusConditions.Raised',
    img: 'icons/magic/death/skeleton-glow-yellow-black.webp',
    statuses: ['raised'],
    description: "<ul><li>It is an Undead</li><li>Darksight, Immune to Poison and Sickened</li><li>Under the caster's control (Controlling Spell Beings): its Checks use the caster's Cast Skill; one Action per Round among the caster's Spell Beings, 1 Mana for each extra Action</li><li>Ends when the caster stops Focusing</li><li data-manual>Its Saves use the caster's Cast Skill</li></ul>",
    changes: [
      { key: 'system.beingType', type: 'override', value: 'Undead' },
      { key: 'system.attributes.beingType', type: 'override', value: 'Undead' },
      { key: 'system.senses', type: 'add', value: 'darksight' },
      { key: 'system.immunities', type: 'add', value: 'poison' },
      { key: 'system.statusImmunities', type: 'add', value: 'sickened' }
    ]
  },
  {
    // Doom: "The Targets can't regain HP." No change of its own: SpellTrackerHelper zeroes HP healing applied to a
    // Being with this status (`vagabond.preDamageApply`). Crit Vulnerable = the Tracker's `critAlso`.
    id: 'doomed',
    name: 'VAGABOND.StatusConditions.Doomed',
    img: 'icons/magic/death/skull-horned-worn-fire-blue.webp',
    statuses: ['doomed'],
    description: "<ul><li>Can't regain HP</li><li>Ends when the caster stops Focusing</li></ul>",
    changes: []
  },
  {
    // Bookkeeping only (no mechanical changes): mapped to Foundry's FLY special status
    // (CONFIG.specialStatusEffects.FLY) so Feel Tremor / Seismicsense skips airborne tokens.
    // Toggled manually from the token HUD.
    id: 'flying',
    name: 'VAGABOND.StatusConditions.Flying',
    img: '/icons/creatures/abilities/wings-birdlike-blue.webp',
    statuses: ['flying'],
    description: "<ul><li>Seismicsense can't detect it</li><li data-manual>Toggle it while the Being is airborne</li></ul>",
    changes: []
  },
  {
    id: 'blinded',
    name: 'VAGABOND.StatusConditions.Blinded',
    img: '/icons/creatures/eyes/humanoid-single-blind.webp',
    statuses: ['blinded'],
    description: "<ul><li>Can't see</li><li>Vulnerable</li></ul>",
    changes: [
      // Same as Vulnerable
      // Vulnerable: its Checks and Saves have Hinder (blanket), and system.vulnerable gives
      // attacks / Casts targeting it and Saves against its attacks / Casts Favor
      {
        key: 'system.favorHinder',
        type: "override",
        value: 'hinder'
      },
      {
        key: 'system.vulnerable',
        type: "override",
        value: 'true'
      }
    ]
  },
  {
    id: 'invisible',
    name: 'VAGABOND.StatusConditions.Invisible',
    img: '/icons/magic/control/silhouette-hold-change-blue.webp',
    statuses: ['invisible'],
    description: "<ul><li>Can't be seen by normal senses</li><li>Attacks, Casts and their Saves: those that can't see it act as Blinded</li><li data-manual>Other Checks and Saves involving it: those that can't see it act as Blinded</li></ul>",
    changes: [
      {
        key: 'system.defenderStatusModifiers.attackersAreBlinded',
        type: "override",
        value: 'true' // Note: Must be string for Active Effects
      }
    ]
  },
  {
    id: 'restrained',
    name: 'VAGABOND.StatusConditions.Restrained',
    img: '/icons/magic/control/debuff-chains-shackles-movement-blue.webp',
    statuses: ['restrained'],
    description: "<ul><li>Vulnerable</li><li>Speed 0</li></ul>",
    changes: [
      // Vulnerable + Speed = 0
      {
        key: 'system.speed.bonus',
        type: "add",
        value: '-999'
      },
      // Vulnerable: its Checks and Saves have Hinder (blanket), and system.vulnerable gives
      // attacks / Casts targeting it and Saves against its attacks / Casts Favor
      {
        key: 'system.favorHinder',
        type: "override",
        value: 'hinder'
      },
      {
        key: 'system.vulnerable',
        type: "override",
        value: 'true'
      }
    ]
  },
  {
    id: 'grappling',
    name: 'VAGABOND.StatusConditions.Grappling',
    img: '/icons/skills/melee/hand-grip-staff-blue.webp',
    statuses: ['grappling'],
    description: "<ul><li>Restraining a Being</li><li>Speed halved unless the Target is smaller</li></ul>"
    // No static changes — speed penalty is computed dynamically in handleGrapple based on current speed and size comparison
  },
  {
    id: 'incapacitated',
    name: 'VAGABOND.StatusConditions.Incapacitated',
    img: '/icons/skills/wounds/injury-eyes-blood-red-pink.webp',
    statuses: ['incapacitated'],
    description: "<ul><li>Can't Move</li><li>Fails all Might Checks, Dexterity Checks and Reflex Saves</li><li>Vulnerable</li><li data-manual>Can't Focus or use its Actions</li></ul>",
    changes: [
      // Auto-fail Might/Dex
      {
        key: 'system.autoFailStats',
        type: "add",
        value: 'might'
      },
      {
        key: 'system.autoFailStats',
        type: "add",
        value: 'dexterity'
      },
      // Speed = 0
      {
        key: 'system.speed.bonus',
        type: "add",
        value: '-999'
      },
      // Vulnerable effects
      // Vulnerable: its Checks and Saves have Hinder (blanket), and system.vulnerable gives
      // attacks / Casts targeting it and Saves against its attacks / Casts Favor
      {
        key: 'system.favorHinder',
        type: "override",
        value: 'hinder'
      },
      {
        key: 'system.vulnerable',
        type: "override",
        value: 'true'
      }
    ]
  },
  {
    id: 'paralyzed',
    name: 'VAGABOND.StatusConditions.Paralyzed',
    img: '/icons/magic/control/debuff-energy-hold-green.webp',
    statuses: ['paralyzed'],
    description: "<ul><li>Incapacitated</li><li>Speed 0</li><li data-manual>Can't Focus or use its Actions (Incapacitated)</li></ul>",
    changes: [
      // Same as Incapacitated (already includes Speed = 0)
      {
        key: 'system.autoFailStats',
        type: "add",
        value: 'might'
      },
      {
        key: 'system.autoFailStats',
        type: "add",
        value: 'dexterity'
      },
      {
        key: 'system.speed.bonus',
        type: "add",
        value: '-999'
      },
      // Vulnerable: its Checks and Saves have Hinder (blanket), and system.vulnerable gives
      // attacks / Casts targeting it and Saves against its attacks / Casts Favor
      {
        key: 'system.favorHinder',
        type: "override",
        value: 'hinder'
      },
      {
        key: 'system.vulnerable',
        type: "override",
        value: 'true'
      }
    ]
  },
  {
    id: 'unconscious',
    name: 'VAGABOND.StatusConditions.Unconscious',
    img: '/icons/magic/nature/moon-crescent.webp',
    statuses: ['unconscious'],
    description: "<ul><li>Blinded, Incapacitated and Prone</li><li>Close Attacks targeting it always Crit</li><li data-manual>Can't Focus or use its Actions (Incapacitated)</li></ul>",
    changes: [
      // All Incapacitated effects
      {
        key: 'system.autoFailStats',
        type: "add",
        value: 'might'
      },
      {
        key: 'system.autoFailStats',
        type: "add",
        value: 'dexterity'
      },
      {
        key: 'system.speed.bonus',
        type: "add",
        value: '-999'
      },
      // Vulnerable: its Checks and Saves have Hinder (blanket), and system.vulnerable gives
      // attacks / Casts targeting it and Saves against its attacks / Casts Favor
      {
        key: 'system.favorHinder',
        type: "override",
        value: 'hinder'
      },
      {
        key: 'system.vulnerable',
        type: "override",
        value: 'true'
      },
      // Plus: Close attacks auto-crit
      {
        key: 'system.defenderStatusModifiers.closeAttacksAutoCrit',
        type: "override",
        value: 'true' // Note: Must be string for Active Effects
      }
    ]
  },
  {
    id: 'dead',
    name: 'VAGABOND.StatusConditions.Dead',
    img: '/icons/magic/death/grave-tombstone-glow-teal.webp',
    statuses: ['dead'],
    description: "<ul><li>Fails every roll</li><li>Speed 0</li><li>Vulnerable</li></ul>",
    changes: [
      // Auto-fail ALL rolls (new field)
      {
        key: 'system.autoFailAllRolls',
        type: "override",
        value: 'true'
      },
      // Speed = 0
      {
        key: 'system.speed.bonus',
        type: "add",
        value: '-999'
      },
      // Vulnerable effects
      // Vulnerable: its Checks and Saves have Hinder (blanket), and system.vulnerable gives
      // attacks / Casts targeting it and Saves against its attacks / Casts Favor
      {
        key: 'system.favorHinder',
        type: "override",
        value: 'hinder'
      },
      {
        key: 'system.vulnerable',
        type: "override",
        value: 'true'
      }
    ]
  }
];

/**
 * Status condition icon map (status ID → img path)
 * Built from statusEffectDefinitions for use in NPC sheets
 * @type {Object}
 */
VAGABOND.statusConditionIcons = Object.fromEntries(
  VAGABOND.statusEffectDefinitions.map(e => [e.id, e.img])
);

/**
 * Combat zones for NPCs
 * @type {Object}
 */
VAGABOND.combatZones = {
  'frontline': 'VAGABOND.CombatZones.Frontline',
  'midline': 'VAGABOND.CombatZones.Midline',
  'backline': 'VAGABOND.CombatZones.Backline'
};

/**
 * Spell delivery types
 * @type {Object}
 */
VAGABOND.deliveryTypes = {
  'aura': 'VAGABOND.DeliveryTypes.Aura.label',
  'cone': 'VAGABOND.DeliveryTypes.Cone.label',
  'cube': 'VAGABOND.DeliveryTypes.Cube.label',
  'imbue': 'VAGABOND.DeliveryTypes.Imbue.label',
  'glyph': 'VAGABOND.DeliveryTypes.Glyph.label',
  'line': 'VAGABOND.DeliveryTypes.Line.label',
  'remote': 'VAGABOND.DeliveryTypes.Remote.label',
  'sphere': 'VAGABOND.DeliveryTypes.Sphere.label',
  'touch': 'VAGABOND.DeliveryTypes.Touch.label'
};

/**
 * Explainer images per delivery type, shown on hover in the spell cast dialog.
 * Keyed by delivery type key; file lives in assets/ui/deliveries/{key}.webp.
 * Keys without an entry simply show no preview.
 * @type {Object<string,string>}
 */
VAGABOND.deliveryImages = {
  'aura': 'systems/vagabond/assets/ui/deliveries/aura.webp',
  'cone': 'systems/vagabond/assets/ui/deliveries/cone.webp',
  'cube': 'systems/vagabond/assets/ui/deliveries/cube.webp',
  'imbue': 'systems/vagabond/assets/ui/deliveries/imbue.webp',
  'glyph': 'systems/vagabond/assets/ui/deliveries/glyph.webp',
  'line': 'systems/vagabond/assets/ui/deliveries/line.webp',
  'remote': 'systems/vagabond/assets/ui/deliveries/remote.webp',
  'sphere': 'systems/vagabond/assets/ui/deliveries/sphere.webp',
  'touch': 'systems/vagabond/assets/ui/deliveries/touch.webp'
};

/**
 * Spell delivery type hints (increase descriptions)
 * @type {Object}
 */
VAGABOND.deliveryTypeHints = {
  'aura': 'VAGABOND.DeliveryTypes.Aura.hint',
  'cone': 'VAGABOND.DeliveryTypes.Cone.hint',
  'cube': 'VAGABOND.DeliveryTypes.Cube.hint',
  'imbue': 'VAGABOND.DeliveryTypes.Imbue.hint',
  'glyph': 'VAGABOND.DeliveryTypes.Glyph.hint',
  'line': 'VAGABOND.DeliveryTypes.Line.hint',
  'remote': 'VAGABOND.DeliveryTypes.Remote.hint',
  'sphere': 'VAGABOND.DeliveryTypes.Sphere.hint',
  'touch': 'VAGABOND.DeliveryTypes.Touch.hint'
};

/**
 * Default delivery data by type
 * @type {Object}
 */
VAGABOND.deliveryDefaults = {
  'aura': { cost: 2 },
  'cone': { cost: 2 },
  'cube': { cost: 1 },
  'imbue': { cost: 0 },
  'glyph': { cost: 2 },
  'line': { cost: 2 },
  'remote': { cost: 0 },
  'sphere': { cost: 2 },
  'touch': { cost: 0 }
};

/**
 * Numeric mana cost per delivery increase
 * @type {Object}
 */
VAGABOND.deliveryIncreaseCost = {
  'aura': 1,
  'cone': 2,
  'cube': 1,
  'imbue': 2,
  'glyph': 0,
  'line': 1,
  'remote': 1,
  'sphere': 1,
  'touch': 0
};

/**
 * Base sizes/ranges for delivery types (in feet)
 * NOTE: These are stored in feet and can be converted to grid units later (5 feet = 1 grid)
 * @type {Object}
 */
VAGABOND.deliveryBaseRanges = {
  'aura': { value: 10, unit: 'foot', type: 'radius' },
  'cone': { value: 15, unit: 'foot', type: 'length' },
  'cube': { value: 5, unit: 'foot', type: 'cube' },
  'imbue': { value: 1, unit: 'target', type: 'count' },
  'glyph': { value: 5, unit: 'foot', type: 'square' },
  'line': { value: 30, unit: 'foot', type: 'length' },
  'remote': { value: 1, unit: 'target', type: 'count' },
  'sphere': { value: 5, unit: 'foot', type: 'radius' },
  'touch': { value: null, unit: null, type: null }
};

/**
 * Increment amounts for delivery increases (in feet or targets)
 * NOTE: Store in feet for future grid conversion (5 feet = 1 grid)
 * @type {Object}
 */
VAGABOND.deliveryIncrement = {
  'aura': 5,
  'cone': 5,
  'cube': 5,
  'imbue': 1,
  'glyph': 0,
  'line': 10,
  'remote': 1,
  'sphere': 5,
  'touch': 0
};

/**
 * Weapon skill types
 * @type {Object}
 */
VAGABOND.weaponSkills = {
'melee': 'VAGABOND.Skills.Melee',
'brawl': 'VAGABOND.Skills.Brawl',
'finesse': 'VAGABOND.Skills.Finesse',
'ranged': 'VAGABOND.Skills.Ranged',
'arcana': 'VAGABOND.Skills.Arcana',
'craft': 'VAGABOND.Skills.Craft',
'medicine': 'VAGABOND.Skills.Medicine',
'sneak': 'VAGABOND.Skills.Sneak',
'detect': 'VAGABOND.Skills.Detect',
'mysticism': 'VAGABOND.Skills.Mysticism',
'survival': 'VAGABOND.Skills.Survival',
'influence': 'VAGABOND.Skills.Influence',
'leadership': 'VAGABOND.Skills.Leadership',
'performance': 'VAGABOND.Skills.Performance',
'reflex': 'VAGABOND.Saves.Reflex.name',
'endure': 'VAGABOND.Saves.Endure.name',
'will': 'VAGABOND.Saves.Will.name',
};

/**
 * Font Awesome icon classes for weapon skills
 * @type {Object}
 */
VAGABOND.weaponSkillIcons = {
  'melee': 'fa-solid fa-sword',
  'ranged': 'fa-solid fa-bow-arrow',
  'brawl': 'fa-solid fa-hand-back-fist',
  'finesse': 'fa-solid fa-dagger'
};

/**
 * Weapon range options
 * @type {Object}
 */
VAGABOND.weaponRanges = {
  'close': 'VAGABOND.Weapon.Range.Close',
  'near': 'VAGABOND.Weapon.Range.Near',
  'far': 'VAGABOND.Weapon.Range.Far'
};

/**
 * Range abbreviations for display
 * @type {Object}
 */
VAGABOND.rangeAbbreviations = {
  'close': 'VAGABOND.Weapon.Range.CloseAbbr',
  'near': 'VAGABOND.Weapon.Range.NearAbbr',
  'far': 'VAGABOND.Weapon.Range.FarAbbr'
};

/**
 * Weapon grip types
 * @type {Object}
 */
VAGABOND.grip = {
  '1H': 'VAGABOND.Weapon.Grip.1H',
  '2H': 'VAGABOND.Weapon.Grip.2H',
  'V': 'VAGABOND.Weapon.Grip.V',
  '0': 'VAGABOND.Weapon.Grip.0'
};

/**
 * Weapon grip descriptions
 * @type {Object}
 */
VAGABOND.weaponGripDescriptions = {
  '1H': 'VAGABOND.Weapon.GripDescriptions.1H',
  '2H': 'VAGABOND.Weapon.GripDescriptions.2H',
  'V': 'VAGABOND.Weapon.GripDescriptions.V',
  '0': 'VAGABOND.Weapon.GripDescriptions.0'
};

/**
 * Weapon properties and their descriptions.
 *
 * Brawl/Finesse/Ranged/Near migrated to Weapon Type (see `weaponSkills`) and were
 * removed here. Shield was dropped entirely (no RAW replacement — its
 * ranged-hinder-negation is gone; Defense below is a distinct mechanic, not a
 * rename). Entangle was renamed to 'Grapple' (RAW: "Can Grapple with the Attack
 * Check." — the chat-card Grapple button keys off this string; see
 * `VagabondDamageChatHandlers.handleGrapple`).
 *
 * 'Brutal' was replaced by 'Vicious' (RAW: "Crits with it deal 1 extra damage
 * die." — flat, no scaling).
 *
 * These tables are LABELS/HINTS only. What Keen/Vicious DO lives on the weapon as
 * an On Use Only Active Effect (Keen: `system.attackCritBonus` subtract 1; Vicious:
 * `system.critBonusDice` add `matchDie`) — shipped on the pack weapons, editable
 * per item.
 * @type {Object}
 */
VAGABOND.weaponProperties = {
  'Cleave': 'VAGABOND.Weapon.Property.Cleave',
  'Defense': 'VAGABOND.Weapon.Property.Defense',
  'Grapple': 'VAGABOND.Weapon.Property.Grapple',
  'Keen': 'VAGABOND.Weapon.Property.Keen',
  'Long': 'VAGABOND.Weapon.Property.Long',
  'Thrown': 'VAGABOND.Weapon.Property.Thrown',
  'Vicious': 'VAGABOND.Weapon.Property.Vicious'
};

/**
 * Weapon property hints/descriptions
 * @type {Object}
 */
VAGABOND.weaponPropertyHints = {
  'Cleave': 'VAGABOND.Weapon.PropertyHints.Cleave',
  'Defense': 'VAGABOND.Weapon.PropertyHints.Defense',
  'Grapple': 'VAGABOND.Weapon.PropertyHints.Grapple',
  'Keen': 'VAGABOND.Weapon.PropertyHints.Keen',
  'Long': 'VAGABOND.Weapon.PropertyHints.Long',
  'Thrown': 'VAGABOND.Weapon.PropertyHints.Thrown',
  'Vicious': 'VAGABOND.Weapon.PropertyHints.Vicious'
};

/**
 * Ascending weapon die sizes, used by the Cleave property to step a damage die
 * down one size per extra Target hit (floor at the smallest entry — never
 * removed/zeroed). Also usable anywhere else a "step this die down/up" table
 * is needed.
 * @type {number[]}
 */
VAGABOND.weaponDieSteps = [4, 6, 8, 10, 12];

/**
 * Alchemical item types
 * @type {Object}
 */
VAGABOND.alchemicalTypes = {
  'acid': 'VAGABOND.Item.Alchemical.Types.Acid',
  'concoction': 'VAGABOND.Item.Alchemical.Types.Concoction',
  'consumable': 'VAGABOND.Item.Alchemical.Types.Consumable',
  'explosive': 'VAGABOND.Item.Alchemical.Types.Explosive',
  'oil': 'VAGABOND.Item.Alchemical.Types.Oil',
  'poison': 'VAGABOND.Item.Alchemical.Types.Poison',
  'potion': 'VAGABOND.Item.Alchemical.Types.Potion',
  'torch': 'VAGABOND.Item.Alchemical.Types.Torch'
};

/**
 * Alchemical type tooltips
 * @type {Object}
 */
VAGABOND.alchemicalTypeHints = {
  'acid': 'VAGABOND.Item.Alchemical.TypeHints.Acid',
  'concoction': 'VAGABOND.Item.Alchemical.TypeHints.Concoction',
  'consumable': 'VAGABOND.Item.Alchemical.TypeHints.Consumable',
  'explosive': 'VAGABOND.Item.Alchemical.TypeHints.Explosive',
  'oil': 'VAGABOND.Item.Alchemical.TypeHints.Oil',
  'poison': 'VAGABOND.Item.Alchemical.TypeHints.Poison',
  'potion': 'VAGABOND.Item.Alchemical.TypeHints.Potion',
  'torch': 'VAGABOND.Item.Alchemical.TypeHints.Torch'
};

/**
 * Materials for weapons and armor (RAW Smithy table). The stored field is still
 * `system.metal` for data compatibility; the UI calls it "Material".
 * Keys are listed in table order.
 * @type {Object}
 */
VAGABOND.metalTypes = {
  'adamant': 'VAGABOND.Metal.Adamant',
  'coldIron': 'VAGABOND.Metal.ColdIron',
  'gold': 'VAGABOND.Metal.Gold',
  'silver': 'VAGABOND.Metal.Silver',
  'mythral': 'VAGABOND.Metal.Mythral',
  'orichalcum': 'VAGABOND.Metal.Orichalcum'
};

/**
 * Material rules — the single source for every material-driven number
 * (read by base-equipment.mjs `_getMetalData`). Fields:
 *   multiplier   - cost multiplier on the item's base Value (fractions allowed, e.g. 0.5 = ÷2)
 *   slotDelta    - Slots added/removed "to Equip" (never reduces an item below 1 Slot)
 *   armorBonus   - added to Armor Rating
 *   weaponDamageBonus - flat bonus added to Weapon damage
 *   weaponDieStep - Weapon damage die size shift along `weaponDieSteps` (clamped d4–d12)
 *   degrades     - Armor decreases by 1 after taking damage, breaking at 0, and the
 *                  weapon damage die is a countdown die. Gated by `materialDegradation`.
 *   ignoresImmuneOf - being type keys whose Immune its damage ignores (Silver;
 *                  VagabondDamagePipeline.materialIgnoresImmune)
 * Alpha 5 "Special Materials" lists only these six: items are mundane (`none`) unless
 * stated. Bronze / Iron / Steel (and the older `wood` / `common`) migrate to `none`
 * in base-equipment migrateData.
 * @type {Object}
 */
VAGABOND.metalData = {
  'none':       { multiplier: 1 },
  'adamant':    { multiplier: 50, slotDelta: 1, armorBonus: 1, weaponDamageBonus: 1, effect: 'VAGABOND.MetalDescriptions.Adamant' },
  'coldIron':   { multiplier: 20, effect: 'VAGABOND.MetalDescriptions.ColdIron' },
  'gold':       { multiplier: 100, degrades: true, effect: 'VAGABOND.MetalDescriptions.Gold' },
  'silver':     { multiplier: 10, ignoresImmuneOf: ['Hellspawn', 'Undead'], effect: 'VAGABOND.MetalDescriptions.Silver' },
  'mythral':    { multiplier: 50, slotDelta: -1, weaponDieStep: -1, effect: 'VAGABOND.MetalDescriptions.Mythral' },
  'orichalcum': { multiplier: 50, slotDelta: 1, weaponDieStep: 1, effect: 'VAGABOND.MetalDescriptions.Orichalcum' }
};

/**
 * Hidden feature flag: material degradation (Gold armor losing Rating after
 * taking damage; Gold weapon damage die counting down) + the item Repair
 * button. Data and helpers exist (`system.armorDamage` / `system.dieDamage`,
 * EquipmentHelper.damageArmor / damageWeaponDie / repairItem) but nothing
 * degrades automatically and the UI stays hidden while this is false.
 * @type {boolean}
 */
VAGABOND.materialDegradation = false;

/**
 * Material colors for visual inventory
 * Used for weapon skill icon colors
 * @type {Object}
 */
VAGABOND.metalColors = {
  'adamant': '#2d2d44',     // Dark blue-grey
  'coldIron': '#708090',    // Slate grey
  'gold': '#d4af37',        // Gold
  'silver': '#c0c0c0',      // Silver
  'mythral': '#e0e0ff',     // Light blue-white
  'orichalcum': '#daa520'   // Goldenrod
};

/**
 * Font Awesome icon classes for material weaknesses (special metals).
 * These are NOT damage types, so they are not part of the homebrew damage-type
 * config. Shared single source — reused by `damageTypeIcons` below and by
 * `applyRuntimeHomebrewOverrides()` when it rebuilds the runtime icon map.
 * @type {Object}
 */
VAGABOND.materialWeaknessIcons = {
  'adamant': 'fa-solid fa-square-a',
  'axe': 'fa-solid fa-axe',
  'coldIron': 'fa-solid fa-square-i',
  'silver': 'fa-solid fa-square-s'
};

/**
 * Font Awesome icon classes for damage types.
 *
 * SINGLE SOURCE OF TRUTH = `VAGABOND_HOMEBREW_DEFAULTS.damageTypes[].icon`
 * (editable per-type in the homebrew settings UI). This map is derived from it
 * so the two can never drift. At runtime `applyRuntimeHomebrewOverrides()`
 * rebuilds `CONFIG.VAGABOND.damageTypeIcons` from the live homebrew config the
 * same way — do NOT add hand-kept icon literals here.
 * @type {Object}
 */
VAGABOND.damageTypeIcons = {
  ...Object.fromEntries(VAGABOND_HOMEBREW_DEFAULTS.damageTypes.map(dt => [dt.key, dt.icon])),
  ...VAGABOND.materialWeaknessIcons
};

/**
 * Spell-area region artwork. Seamless textures painted over spell regions on the
 * canvas, chosen by the spell's damage type. Files live at `{damageArtBasePath}/{key}.webp`
 * and are auto-discovered at runtime by RegionTextureOverlay — drop in a new
 * `{newDamageType}.webp` and it works without code changes. Use `damageArtAliases`
 * only when the image basename differs from the damage-type key.
 * @type {string}
 */
VAGABOND.damageArtBasePath = 'systems/vagabond/assets/ui/damage_arts';

/**
 * Overrides for damage types whose art filename does not match the type key.
 * @type {Object<string,string>}
 */
VAGABOND.damageArtAliases = {
  recover: 'recovery'
};

/**
 * Spell-area region artwork keyed by FX school (see `VAGABOND.fxSchools`). When a
 * spell carries an explicit `fxSchool`, the region texture is chosen from this map
 * instead of the damage type — so no-damage spells still get a fitting template.
 * Convention is `{damageArtBasePath}/{school}.webp`; list only the schools whose
 * art basename differs from the school key.
 * @type {Object<string,string>}
 */
VAGABOND.fxSchoolArt = {
  arcane:       'magical',
  genericlight: 'radiant',
  genericdark:  'darkness',
  shadow:       'darkness',
  lava:         'fire',
};

/**
 * Glyph delivery — placed-glyph emblem artwork. One emblem per FX school /
 * damage type under `glyphArtBasePath` (`{key}.webp`). Resolution order in
 * `VagabondGlyphHelper.artPathFor()`: spell `fxSchool` → damage type → default.
 * `glyphArtAliases` maps keys whose art basename differs (or that have no
 * dedicated emblem) onto an existing file.
 * @type {string}
 */
VAGABOND.glyphArtBasePath = 'systems/vagabond/assets/ui/glyphs';

/** @type {Object<string,string>} */
VAGABOND.glyphArtAliases = {
  genericlight: 'genericLight',
  genericdark:  'genericDark',
  magical:      'arcane',
  physical:     'blunt',
  piercing:     'blunt',
  slashing:     'blunt',
  recover:      'healing',
  recharge:     'arcane',
};

/** Fallback glyph emblem basename when no school/type art matches. @type {string} */
VAGABOND.glyphDefaultArt = 'genericLight';

/**
 * Emitted-light color per glyph emblem, keyed by art basename (post-alias).
 * Drives the pulsating glow + ground halo in GlyphOverlay — the glyph should
 * read as a light source of its element.
 * @type {Object<string,string>}
 */
VAGABOND.glyphGlowColors = {
  acid:         '#A8E62E',
  arcane:       '#B57EDC',
  blunt:        '#C9BCA4',
  cold:         '#7EC8E3',
  defense:      '#A8C0E0',
  earth:        '#C08A4E',
  fire:         '#FF8A3C',
  genericDark:  '#8A79C9',
  genericLight: '#F2E4AE',
  healing:      '#7CE577',
  lava:         '#FF5A2A',
  nature:       '#4FBF5A',
  necrotic:     '#9D4EDD',
  poison:       '#59C135',
  psychic:      '#FF6EC7',
  radiant:      '#FFE066',
  shadow:       '#5C4A9E',
  shock:        '#3FE0FF',
  wind:         '#C4F0E0',
};

/**
 * "…where no other glyph is within Close." — minimum separation between two
 * placed glyphs, in feet (Close range band = 5 ft).
 * @type {number}
 */
VAGABOND.glyphCloseSeparationFeet = 5;

/**
 * Close range band in feet ("Close: Within 5'" — Distance table). Vagabond's Close
 * means grid-adjacent, so FlankingHelper measures center-to-center distance against
 * this rather than a separate hardcoded constant.
 * @type {number}
 */
VAGABOND.closeRangeFeet = 5;

/**
 * Near range band upper bound in feet ("Near: Between 5' to 30'" — Distance table).
 * Anything beyond is Far. Used by FlankingHelper.rangeBand (e.g. Thrown: Far = Hinder).
 * @type {number}
 */
VAGABOND.nearRangeFeet = 30;

/**
 * Scene grid units that make an Auto movement mode Scene a Travel map (MovementBudget). Matched after
 * normalizing the scene's `grid.units` (lowercase, accents and a trailing dot removed). Extend from a module /
 * homebrew script: `CONFIG.VAGABOND.travelGridUnits.mi.push('meile')`. Kilometre maps convert miles to km.
 * @type {{mi: string[], km: string[]}}
 */
VAGABOND.travelGridUnits = {
  mi: ['mi', 'mile', 'miles', 'milha', 'milhas'],
  km: ['km', 'kms', 'kilometer', 'kilometers', 'kilometre', 'kilometres', 'quilometro', 'quilometros'],
};
VAGABOND.kmPerMile = 1.609344;

/**
 * Hide the solid color fill (the core region highlight) on textured regions so
 * only the artwork shows. Live-testable: `vagabond.ui.regionTexture.setHideFill(false)`.
 * @type {boolean}
 */
VAGABOND.regionTextureHideFill = true;

/**
 * Border (outline) treatment on textured regions:
 *  - 'player'  : tint the outline to the caster/player color
 *  - 'hide'    : no outline
 *  - 'default' : leave Foundry's default disposition-colored outline
 * Live-testable: `vagabond.ui.regionTexture.setBorderMode('hide')`.
 * @type {string}
 */
VAGABOND.regionBorderMode = 'hide';

/**
 * Blend mode for spell-area region artwork against the canvas/background.
 * A PIXI.BLEND_MODES key (e.g. 'NORMAL', 'ADD', 'SCREEN', 'MULTIPLY', 'OVERLAY').
 * Live-testable: `vagabond.ui.regionTexture.setBlendMode('ADD')`.
 * @type {string}
 */
VAGABOND.regionTextureBlendMode = 'NORMAL';

/**
 * Opacity of spell-area region artwork (0–1).
 * Live-testable: `vagabond.ui.regionTexture.setAlpha(1)`.
 * @type {number}
 */
VAGABOND.regionTextureAlpha = 0.65;

/**
 * Animate spell-area region artwork. Circle/rectangle areas (aura, sphere, cube)
 * spin; cone/line areas scroll their texture along the aim direction.
 * Live-testable: `vagabond.ui.regionTexture.setAnimate(false)`.
 * @type {boolean}
 */
VAGABOND.regionTextureAnimate = true;

/**
 * Spin speed in radians per frame for circle/rectangle areas (~60fps).
 * Live-testable: `vagabond.ui.regionTexture.setSpinSpeed(0.02)`.
 * @type {number}
 */
VAGABOND.regionTextureSpinSpeed = 0.005;

/**
 * Scroll speed in pixels per frame for cone/line areas (~60fps).
 * Negative reverses the flow direction.
 * Live-testable: `vagabond.ui.regionTexture.setScrollSpeed(2)`.
 * @type {number}
 */
VAGABOND.regionTextureScrollSpeed = 1.5;

/**
 * Dice So Nice per-damage-type appearance overrides.
 * Applied to every DiceTerm in a damage roll via VagabondDiceAppearance.applyDamageColorset().
 *
 * - colorset : DSN colorset name (built-in or registered)
 * - texture  : DSN texture name (optional)
 * - material : DSN material name (optional)
 *
 * Elemental types reuse DSN's built-in damage-type colorsets which already ship
 * with coordinated texture/material. Non-elemental types combine a color theme
 * with explicit texture + material.
 * @type {Object}
 */
VAGABOND.damageTypeDsnAppearance = {
  // Elemental — reuse DSN built-in colorsets (each ships its own texture/material)
  acid:     { custom: true, foreground: '#fcfed7', background: '#026c1e', outline: '#00ce18', edge: '#16c606', texture: 'watercolor', material: 'glass' },
  fire:     { custom: true, foreground: '#ffffff', background: '#ff3313', outline: '#b21504', edge: '#7d0606', texture: 'watercolor', material: 'glass' },
  shock:    { custom: true, foreground: '#ffffff', background: '#5a3be7', outline: '#0438b2', edge: '#061e7d', texture: 'watercolor', material: 'glass' },
  poison:   { custom: true, foreground: '#c1f8ff', background: '#d6fa0b', outline: '#04b20a', edge: '#107d06', texture: 'watercolor', material: 'glass' },
  cold:     { colorset: 'cold' },
  necrotic: { colorset: 'necrotic' },
  psychic:  { colorset: 'psychic' },
  // Non-elemental — `custom` flag triggers VagabondDiceAppearance to register a
  // bundled colorset (vagabond_dmg_<key>) at diceSoNiceReady. Per-term colorset
  // alone does NOT honor texture/material — they must be baked into the
  // colorset definition itself.
  blunt:    { custom: true, foreground: '#ffffff', background: '#6b7280', outline: '#4b5563', edge: '#4b5563', texture: 'watercolor', material: 'glass' },
  piercing: { custom: true, foreground: '#ffffff', background: '#ef4444', outline: '#b91c1c', edge: '#b91c1c', texture: 'watercolor', material: 'glass' },
  slashing: { custom: true, foreground: '#ffffff', background: '#ec4899', outline: '#9d174d', edge: '#9d174d', texture: 'lava',       material: 'glass' },
  physical: { custom: true, foreground: '#ffffff', background: '#6b7280', outline: '#1f2937', edge: '#1f2937', texture: 'stars',      material: 'stone' },
  magical:  { custom: true, foreground: '#ffffff', background: '#ec4899', outline: '#9d174d', edge: '#9d174d', texture: 'watercolor', material: 'glass' },
  healing:  { custom: true, foreground: '#ffffff', background: '#22c55e', outline: '#15803d', edge: '#15803d', texture: 'watercolor', material: 'glass' },
  recover:  { custom: true, foreground: '#ffffff', background: '#3b82f6', outline: '#1d4ed8', edge: '#1d4ed8', texture: 'watercolor', material: 'glass' },
  recharge: { custom: true, foreground: '#1c1917', background: '#fbbf24', outline: '#b45309', edge: '#b45309', texture: 'watercolor', material: 'glass' }
};

/**
 * Fx (Effect) Icon Configuration
 * You can use either a Font Awesome icon class OR an image path
 *
 * For Font Awesome icon (default):
 *   type: 'fa'
 *   value: 'fa-solid fa-square-e'
 *
 * For custom image:
 *   type: 'img'
 *   value: 'systems/vagabond/assets/icons/fx-icon.png'
 *
 * @type {Object}
 */
VAGABOND.fxIcon = {
  type: 'fa',    // 'fa' for Font Awesome, 'img' for image, 'txt' for text
  value: 'fa-solid fa-explosion'
};

/**
 * Speed Calculation Table
 * Keys represent the MINIMUM Dexterity required for that tier.
 * Logic will use the highest key that is <= the actor's Dexterity.
 * @type {Object}
 */
VAGABOND.speedTable = {
  0: { base: 25, crawl: 75,  travel: 5 }, // Default / Dex 0-1
  2: { base: 25, crawl: 75,  travel: 5 }, // Dex 2-3
  4: { base: 30, crawl: 90,  travel: 6 }, // Dex 4-5
  6: { base: 35, crawl: 105, travel: 7 }  // Dex 6+ (Caps here if higher entries are removed)
};

/**
 * Travel Paces (book Exploration, TRAVEL SPEED table): the Pace multiplies the miles
 * the Group moves that Shift; `complication` is the Complication roll it asks for and
 * `complicationFormula` the dice behind it (the d66: kept dice in rolled order = tens, ones).
 * Hazardous Lands (Jungles, Mountains, Swamps) halve the miles on top (`hazardousMult`).
 */
VAGABOND.travelPaces = {
  slow:   { mult: 0.5, label: 'VAGABOND.Actor.Party.Travel.Pace.slow',   complication: 'VAGABOND.Actor.Party.Travel.Complication.slow',   complicationFormula: '3d6kh2' },
  normal: { mult: 1,   label: 'VAGABOND.Actor.Party.Travel.Pace.normal', complication: 'VAGABOND.Actor.Party.Travel.Complication.normal', complicationFormula: '2d6' },
  fast:   { mult: 2,   label: 'VAGABOND.Actor.Party.Travel.Pace.fast',   complication: 'VAGABOND.Actor.Party.Travel.Complication.fast',   complicationFormula: '3d6kl2' },
};
VAGABOND.hazardousMult = 0.5;
// Shifts a Group can Travel after a Rest; each further Shift until the next Rest gives 1 Fatigue
VAGABOND.travelShiftsPerRest = 2;

/**
 * Construct kinds (Actor type `construct`, shown as "Mount / Vehicle / Structure").
 * Mounts are ridden (rider uses the Mount's Speed, book p.17); vehicles are pulled
 * (Cart / Wagon: no Speed of their own); vessels only have a Travel Speed.
 */
VAGABOND.constructKinds = {
  mount:     { label: 'VAGABOND.Actor.Construct.Kind.mount',     icon: 'fas fa-horse' },
  vehicle:   { label: 'VAGABOND.Actor.Construct.Kind.vehicle',   icon: 'fas fa-cart-flatbed' },
  vessel:    { label: 'VAGABOND.Actor.Construct.Kind.vessel',    icon: 'fas fa-sailboat' },
  structure: { label: 'VAGABOND.Actor.Construct.Kind.structure', icon: 'fas fa-chess-rook' },
};

/**
 * TRAVEL COMPLICATIONS (book Adventuring, d66). Any result not listed (21-66) = no Complication.
 * Text lives in `VAGABOND.Actor.Party.Travel.Complications.<key>`.
 */
VAGABOND.travelComplications = [
  { min: 11, max: 11, key: 'hazard' },
  { min: 12, max: 12, key: 'lost' },
  { min: 13, max: 13, key: 'obscurement' },
  { min: 14, max: 15, key: 'storm' },
  { min: 16, max: 16, key: 'temperature' },
];



/**
 * NPC Senses (rulebook table)
 * @type {Object}
 */
VAGABOND.senses = {
  'allsight': 'VAGABOND.Senses.Allsight',
  'blindsight': 'VAGABOND.Senses.Blindsight',
  'darksight': 'VAGABOND.Senses.Darksight',
  'echolocation': 'VAGABOND.Senses.Echolocation',
  'seismicsense': 'VAGABOND.Senses.Seismicsense',
  'telepathy': 'VAGABOND.Senses.Telepathy'
};

/**
 * Sense Hints (Tooltips — the book's description column)
 * @type {Object}
 */
VAGABOND.senseHints = {
  'allsight': 'VAGABOND.Senses.Hints.Allsight',
  'blindsight': 'VAGABOND.Senses.Hints.Blindsight',
  'darksight': 'VAGABOND.Senses.Hints.Darksight',
  'echolocation': 'VAGABOND.Senses.Hints.Echolocation',
  'seismicsense': 'VAGABOND.Senses.Hints.Seismicsense',
  'telepathy': 'VAGABOND.Senses.Hints.Telepathy'
};

/**
 * Speed Types (Movement modes)
 * @type {Object}
 */
VAGABOND.speedTypes = {
  'climb': 'VAGABOND.SpeedTypes.Climb',
  'cling': 'VAGABOND.SpeedTypes.Cling',
  'fly': 'VAGABOND.SpeedTypes.Fly',
  'phase': 'VAGABOND.SpeedTypes.Phase',
  'swim': 'VAGABOND.SpeedTypes.Swim'
};

/**
 * Speed Type Hints (Tooltips)
 * @type {Object}
 */
VAGABOND.speedTypeHints = {
  'climb': 'VAGABOND.SpeedTypes.Hints.Climb',
  'cling': 'VAGABOND.SpeedTypes.Hints.Cling',
  'fly': 'VAGABOND.SpeedTypes.Hints.Fly',
  'phase': 'VAGABOND.SpeedTypes.Hints.Phase',
  'swim': 'VAGABOND.SpeedTypes.Hints.Swim'
};

/**
 * Countdown dice types
 * @type {Array}
 */
VAGABOND.countdownDiceTypes = ['d4', 'd6', 'd8', 'd10', 'd12', 'd20'];

/**
 * Countdown dice sizes
 * @type {Object}
 */
VAGABOND.countdownDiceSizes = {
  'S': 50,
  'M': 75,
  'L': 100
};

/**
 * Attack types for weapons, spells, and NPC actions
 * Used to determine save modifiers (Hinder conditions)
 * @type {Object}
 */
VAGABOND.attackTypes = {
  'melee': { label: 'VAGABOND.AttackTypes.Melee' },
  'ranged': { label: 'VAGABOND.AttackTypes.Ranged' },
  'cast': { label: 'VAGABOND.AttackTypes.Cast' }
};

/**
 * Defense rules registry — data-driven replacement for a hardcoded save-hinder matrix.
 * Evaluated by VagabondDamageChatHandlers._evaluateDefenseRules for every defensive save roll.
 *
 * Entry shape:
 *   id           - unique string for reference/debugging
 *   save         - save key the rule applies to ('endure', 'reflex', ...), or '*' for all
 *   vsAttackTypes- array of attack types the rule fires against, or '*' for all
 *   effect       - tri-state vote the rule contributes ('hinder' or 'favor')
 *   condition    - optional (actor, attackType, ctx) => boolean; rule fires only when true
 *                  (ctx = { sourceActor })
 *   negatedBy    - optional (actor, attackType, ctx) => boolean; rule is cancelled when true
 *
 * Armor has no standing Hinder (its Slots raise the Reflex Difficulty instead, see
 * `reflexArmorPenalty` in actor-character.mjs; Shield's ranged-hinder-negation is gone).
 * New hinder rules go here — never as inline branches. Also read by the Defense
 * property's Attack Check (it replaces the Reflex Save).
 */
VAGABOND.defenseRules = [
  // Prone (Alpha 3 p. 11): Vulnerable for the purposes of Reflex Saves → its Reflex Saves have Hinder
  {
    id: 'meleeReflexVulnerable',
    save: 'reflex',
    vsAttackTypes: '*',
    effect: 'hinder',
    condition: (actor) => !!actor?.system?.meleeReflexVulnerable
  },
  // Invisible defender: the attacker / caster can't see it and acts as Blinded (Vulnerable),
  // so Saves against that attacker's attacks and Casts have Favor
  {
    id: 'unseenDefender',
    save: '*',
    vsAttackTypes: '*',
    effect: 'favor',
    condition: (actor) => !!actor?.system?.defenderStatusModifiers?.attackersAreBlinded
  }
];

/**
 * Damage types a statblock's "Immune to non-Relic damage" covers (NPC `relicImmunityMin`): a Relic
 * weapon with a big enough (+N), or an attack that counts as a Relic (Druid Savagery, FeatureRules
 * `attackCountsAsRelic`), passes it (NpcRules.relicBypassesImmunity).
 * @type {string[]}
 */
VAGABOND.nonRelicImmuneTypes = ['physical', 'blunt', 'piercing', 'slashing'];

/**
 * Umbrella damage types for Immune / Weak lists: an entry of the family key also covers each
 * member ("Immune: Physical" stops Blunt, Piercing and Slashing). One-way — Immune to Slashing
 * does not stop generic Physical. Read via `VagabondDamagePipeline.typeListCovers`.
 * @type {Object<string,string[]>}
 */
VAGABOND.damageTypeFamilies = {
  physical: ['blunt', 'piercing', 'slashing'],
};

/**
 * Attack-Favor rules: situational "your attacks are Favored against X" features
 * (e.g. Barbarian Bloodthirsty). An Active Effect ADDs a rule key to
 * `system.attackFavorVs`; `Item#rollAttack` casts ONE 'favor' vote (merged via
 * VagabondRollBuilder.mergeFavorHinder with every other vote) when the actor has
 * the key AND `test` passes. New rules go here — never as inline branches.
 * Switching the granting effect off (or just using the manual Favor toggle) always
 * works; nothing here is required for play.
 *
 * `test(attacker, targetActors)` → boolean. Called only with ≥1 target.
 * @type {Object<string, {label: string, test: Function}>}
 */
VAGABOND.attackFavorRules = {
  // Bloodthirsty: every Target is missing any HP.
  wounded: {
    label: 'VAGABOND.AttackFavorRules.Wounded',
    test: (attacker, targetActors) => targetActors.every(t =>
      (t.system?.health?.value ?? 0) < (t.system?.health?.max ?? 0))
  }
};

/**
 * Shared predicates for defense rules (kept here so registry entries stay self-contained
 * and damage-helper needs no special imports to evaluate them).
 */
VAGABOND.defenseRuleHelpers = {
  /** The one set of worn armor that counts (see EquipmentHelper.getWornArmor), or null. */
  equippedArmor(actor) {
    return game.vagabond?.utils?.EquipmentHelper?.getWornArmor(actor)
      ?? actor.items?.find(i => i.type === 'equipment' && i.system.equipmentType === 'armor' && i.system.equipped)
      ?? null;
  },
  /** First equipped weapon carrying the given property (e.g. 'Defense', 'Cleave'), or null. */
  equippedWeaponWithProperty(actor, propertyName) {
    return actor.items?.find(i => {
      const isWeapon = i.type === 'weapon' || (i.type === 'equipment' && i.system.equipmentType === 'weapon');
      if (!isWeapon) return false;
      const equipped = i.system.equipped === true
        || i.system.equipmentState === 'oneHand'
        || i.system.equipmentState === 'twoHands';
      return equipped && i.system.properties?.includes(propertyName);
    }) ?? null;
  },
  /** Whether any equipped weapon carries the given property (e.g. 'Defense', 'Cleave'). */
  hasEquippedWeaponWithProperty(actor, propertyName) {
    return !!VAGABOND.defenseRuleHelpers.equippedWeaponWithProperty(actor, propertyName);
  },
  /** ALL hand-held weapons carrying the given property, oldest-equipped first. */
  heldWeaponsWithProperty(actor, propertyName) {
    return (actor.items?.filter(i => {
      const isWeapon = i.type === 'weapon' || (i.type === 'equipment' && i.system.equipmentType === 'weapon');
      if (!isWeapon) return false;
      const held = i.system.equipmentState === 'oneHand' || i.system.equipmentState === 'twoHands';
      return held && i.system.properties?.includes(propertyName);
    }) ?? []).sort((a, b) =>
      (a.getFlag('vagabond', 'equippedAt') ?? 0) - (b.getFlag('vagabond', 'equippedAt') ?? 0));
  },
};

/**
 * Crafting mode registry (see docs/crafting-plan.md §4.3). `CraftingHelper` only
 * dispatches into these entries — every mode's rules live in its own file under
 * `module/helpers/crafting/`, never as branches inside `CraftingHelper` itself.
 * New book content = a new registry entry, not a new code path.
 *
 * Entry shape:
 *   key       - matches the object key
 *   label     - i18n key for the Workbench mode rail
 *   icon      - font-awesome class
 *   time      - 'shift' | 'hour' | 'useAction' | 'scene' | 'ritual'
 *   available(actor)                    -> boolean (gates the rail button)
 *   recipes(actor)                      -> array of recipe candidates for the grid
 *   evaluate(actor, recipe, opts)       -> { ok, checks: [{ok, key, label, reason?}], cost }
 *   execute(actor, recipe, opts)        -> { ok, reason? } — re-evaluates, pays, applies
 *
 * Empty until Phase 2+ (Craft/Scrap) starts registering entries.
 */
VAGABOND.craftModes = {};

/**
 * Active Effect Application Modes
 * Controls when an effect should be applied to the actor
 * @type {Object}
 */
VAGABOND.effectApplicationModes = {
  'permanent': {
    label: 'VAGABOND.Effect.ApplicationMode.Permanent',
    hint: 'VAGABOND.Effect.ApplicationMode.PermanentHint',
    icon: 'fa-solid fa-infinity'
  },
  'when-equipped': {
    label: 'VAGABOND.Effect.ApplicationMode.WhenEquipped',
    hint: 'VAGABOND.Effect.ApplicationMode.WhenEquippedHint',
    icon: 'fa-solid fa-hand-fist'
  },
  'on-use': {
    label: 'VAGABOND.Effect.ApplicationMode.OnUse',
    hint: 'VAGABOND.Effect.ApplicationMode.OnUseHint',
    icon: 'fa-solid fa-sparkles'
  },
  // Changes the item itself (VagabondItem#_applySelfEffects), never its bearer
  'drink': {
    label: 'VAGABOND.Effect.ApplicationMode.Drink',
    hint: 'VAGABOND.Effect.ApplicationMode.DrinkHint',
    icon: 'fa-solid fa-flask'
  },
  'self': {
    label: 'VAGABOND.Effect.ApplicationMode.Self',
    hint: 'VAGABOND.Effect.ApplicationMode.SelfHint',
    icon: 'fa-solid fa-cube'
  }
};

/**
 * Default application modes by item type
 * Provides smart defaults when creating effects on different item types
 * @type {Object}
 */
VAGABOND.defaultApplicationModes = {
  'perk': 'permanent',
  'ancestry': 'permanent',
  'class': 'permanent',
  'weapon': 'on-use',
  'equipment': 'when-equipped',
  'spell': 'on-use'
};

/**
 * Spell delivery types mapped to attack types
 * Determines the attack type for save Hinder purposes:
 * - Touch and Glyph spells are melee (do NOT hinder Block saves)
 * - All other deliveries are 'cast' (DO hinder Block saves; a Shield never
 *   negates the cast hinder — shields don't stop magic)
 * @type {Object}
 */
VAGABOND.spellDeliveryAttackTypes = {
  'touch': 'melee',
  'glyph': 'melee',
  'aura': 'cast',
  'cone': 'cast',
  'cube': 'cast',
  'imbue': 'cast',
  'line': 'cast',
  'remote': 'cast',
  'sphere': 'cast'
};

VAGABOND.favHindMarker = {
  'none': 'systems/vagabond/assets/ui/dice/neutral-mark.webp',
  'favored': 'systems/vagabond/assets/ui/dice/favor-mark.webp',
  'hindered': 'systems/vagabond/assets/ui/dice/hinder-mark.webp'
}

/**
 * FX school options for the spell item sheet dropdown.
 * Empty string = auto-derive from the spell's damage type.
 * @type {Object}
 */
VAGABOND.fxSchools = {
  '':         'VAGABOND.FxSchool.Auto',
  'fire':     'VAGABOND.FxSchool.Fire',
  'cold':     'VAGABOND.FxSchool.Cold',
  'shock':    'VAGABOND.FxSchool.Shock',
  'acid':     'VAGABOND.FxSchool.Acid',
  'poison':   'VAGABOND.FxSchool.Poison',
  'blunt':    'VAGABOND.FxSchool.Blunt',
  'lava':     'VAGABOND.FxSchool.Lava',
  'wind':     'VAGABOND.FxSchool.Wind',
  'nature':   'VAGABOND.FxSchool.Nature',
  'healing':  'VAGABOND.FxSchool.Healing',
  'necrotic': 'VAGABOND.FxSchool.Necrotic',
  'psychic':  'VAGABOND.FxSchool.Psychic',
  'arcane':   'VAGABOND.FxSchool.Arcane',
  'shadow':   'VAGABOND.FxSchool.Shadow',
  'radiant':  'VAGABOND.FxSchool.Radiant',
  'earth':    'VAGABOND.FxSchool.Earth',
  'defense':  'VAGABOND.FxSchool.Defense',
  'genericlight': 'VAGABOND.FxSchool.GenericLight',
  'genericdark':  'VAGABOND.FxSchool.GenericDark',
};

