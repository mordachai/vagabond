# Formula Autocomplete Guide

## Overview

Active Effect **Effect Value** fields support autocomplete for formula variables. This makes it easy to create scaling perks and dynamic effects.

## How to Use

1. **Open an Active Effect configuration** (on any item or actor)
2. **Add a new effect change** (click the + button)
3. **Select an Attribute Key** (what you want to modify)
4. **In the Effect Value field**, start typing `@` to see autocomplete suggestions
5. **Select a variable** from the dropdown or continue typing

---

## Available Variables

### Character Progression

```txt
@attributes.level.value          → Character level (1-20)
@lvl                             → Shorthand for @attributes.level.value
@attributes.xp                   → Experience points
@attributes.isSpellcaster        → Is spellcaster (boolean)
@attributes.manaMultiplier       → Mana multiplier from class
@attributes.castingStat          → Casting stat name (e.g., "reason")
@attributes.manaSkill            → Mana skill name (e.g., "arcana")
@attributes.size                 → Size category
@attributes.beingType            → Being type
```

### Stats (6 Core Stats)

```txt
@might.value                     → Base Might (0-12)
@might.total                     → Might with bonuses
@dexterity.value                 → Base Dexterity
@dexterity.total                 → Dexterity with bonuses
@awareness.value                 → Base Awareness
@awareness.total                 → Awareness with bonuses
@reason.value                    → Base Reason
@reason.total                    → Reason with bonuses
@presence.value                  → Base Presence
@presence.total                  → Presence with bonuses
@luck.value                      → Base Luck
@luck.total                      → Luck with bonuses

Alternative paths (same values):
@stats.might.value / @stats.might.total
@stats.dexterity.value / @stats.dexterity.total
(etc. for all stats)
```

### Skills

```txt
@skills.arcana.trained           → Is trained in Arcana (boolean)
@skills.arcana.difficulty        → Arcana difficulty
@skills.craft.trained
@skills.medicine.trained
@skills.brawl.trained
@skills.finesse.trained
@skills.melee.trained
@skills.ranged.trained
@skills.sneak.trained
@skills.detect.trained
@skills.mysticism.trained
@skills.survival.trained
@skills.influence.trained
@skills.leadership.trained
@skills.performance.trained
```

### Saves

```txt
@saves.reflex.difficulty
@saves.endure.difficulty
@saves.will.difficulty
```

### Status Conditions

All active status conditions are exposed as `@statuses.<id>` — returns `1` if active, `0` (or missing) if not.

```txt
@statuses.berserk
@statuses.blinded
@statuses.burning
@statuses.frightened
@statuses.prone
@statuses.dazed
(any other status ID)
```

Use these in AE formulas on class items to apply bonuses only while a status is active:
`(@statuses.berserk) ? 2 : 0`

### Universal Bonuses

```txt
@universalCheckBonus             → Universal bonus to all checks
@universalDamageBonus            → Universal bonus to all damage
@universalDamageDice             → Universal extra damage dice (string, e.g. "1d4")
```

### Mana Bonuses

```txt
@bonuses.spellManaCostReduction       → Total mana reduction for spells
@bonuses.deliveryManaCostReduction    → Mana reduction for spell deliveries
```

### Damage Die Size Bonuses

```txt
@spellDamageDieSizeBonus         → Bonus added to base spell die size (e.g. +2 → d6 becomes d8)
@meleeDamageDieSizeBonus
@rangedDamageDieSizeBonus
@brawlDamageDieSizeBonus
@finesseDamageDieSizeBonus
```

> The per-weapon-skill die-size keys (`@<skillKey>DamageDieSizeBonus`) are generated dynamically from the homebrew config — any custom weapon skill gets its own automatically. `@spellDamageDieSizeBonus` is the separate spell key.
>
> A Spell can also shift its own die (spell sheet, edit mode: **Damage Die Step**, `system.damageDieStep`, -3…3 steps of 2 faces, applied after the actor's die and bonus, never below d2). Alpha 5 Missile uses `-1` ("one size smaller"): d6 → d4, Spell-Slinger's d8 → d6. It is an item field, not an Active Effect key.

### Crit Bonuses

Negative values lower the crit threshold (e.g. `-1` = crit on 19-20). Universal bonuses stack on top of per-type bonuses.

```txt
@attackCritBonus                 → All weapon attacks (every weapon skill)
@castCritBonus                   → All spell casts
@meleeCritBonus                  → Melee only
@rangedCritBonus                 → Ranged only
@brawlCritBonus                  → Brawl only
@finesseCritBonus                → Finesse only
@reflexCritBonus                 → Reflex save
@endureCritBonus                 → Endure save
@willCritBonus                   → Will save
```

> Both the per-weapon-skill keys (`@<skillKey>CritBonus`, for any skill flagged a weapon skill) and the per-save keys (`@<saveKey>CritBonus`) are generated dynamically from the homebrew config. Defaults shown above; custom weapon skills / saves get their own key automatically. `@attackCritBonus` applies to every weapon skill; `@castCritBonus` to all casts.

### NPCs Only

```txt
@hd                              → Hit Dice
@threatLevel                     → Threat Level
```

### Math Functions

```txt
floor(x)                         → Round down
ceil(x)                          → Round up
round(x)                         → Round to nearest
abs(x)                           → Absolute value
min(a, b)                        → Minimum of two values
max(a, b)                        → Maximum of two values
(condition) ? valueA : valueB    → Ternary / conditional
```

---

## Example Formulas

### Simple Level Scaling

```txt
Attribute Key: system.mana.castingMaxBonus
Effect Value:  @lvl
Result: +1 per level
```

### Half Level (Rounded Down)

```txt
Attribute Key: system.stats.might.bonus
Effect Value:  floor(@lvl / 2)
Result: +0 at L1, +1 at L2-3, +2 at L4-5, etc.
```

### Stat-Based Bonus

```txt
Attribute Key: system.armorBonus
Effect Value:  @stats.dexterity.total
Result: Armor bonus equal to Dexterity score
```

### Conditional (Activates at a Level Threshold)

```txt
Effect Value:  (@lvl >= 4) ? -1 : 0
Result: Gives -1 only when the character is level 4 or higher
```

---

## Common Scaling Perks

### Tough

Grants +1 HP per Level.

- **Attribute Key:** `system.bonuses.hpPerLevel`
- **Change Mode:** Add
- **Effect Value:** `1`

### Shieldmaster (Alpha 5)

Bonus to the Defense property's damage reduction roll equal to your Level divided by 4, rounded up (added once, not per die).

- **Attribute Key:** `system.defenseReductionBonus`
- **Change Mode:** Add
- **Effect Value:** `ceil(@lvl / 4)`

### Battle Hardened

Grants +Level/2 flat HP.

- **Attribute Key:** `system.health.bonus`
- **Change Mode:** Add
- **Effect Value:** `floor(@lvl / 2)`

### Arcane Armor

Armor bonus equals Reason.

- **Attribute Key:** `system.armorBonus`
- **Change Mode:** Add
- **Effect Value:** `@stats.reason.total`

### Savage Attacker

All weapon attacks deal +Might damage.

- **Attribute Key:** `system.universalWeaponDamageBonus`
- **Change Mode:** Add
- **Effect Value:** `@stats.might.total`

### Spell Savant

Spell damage scales with level.

- **Attribute Key:** `system.universalSpellDamageBonus`
- **Change Mode:** Add
- **Effect Value:** `floor(@lvl / 3)`

### Empowered Magic

Spells deal d8 instead of d6.

- **Attribute Key:** `system.spellDamageDieSizeBonus`
- **Change Mode:** Add
- **Effect Value:** `2`
- **Note:** Base die is 6, +2 = 8 → d8

### Spell-Slinger

Crits on spells on 19+ starting at Level 2.

- **Attribute Key:** `system.castCritBonus`
- **Change Mode:** Add
- **Effect Value:** `(@lvl >= 2) ? -1 : 0`

### Endless Stamina

Fatigue doesn't prevent you from taking the Rush Action (Prone and full Inventory Slots still do).

- **Attribute Key:** `system.rushIgnoresFatigue`
- **Change Mode:** Add
- **Effect Value:** `1`
- **Note:** The once-per-Day "remove 1 Fatigue during a Breather" part stays manual.

### Fighter — Valor

Crit threshold for all attacks and defensive saves reduces at levels 1, 4, and 8.

Add **3 changes** per affected key — all with Change Mode **Add**. Apply to each of:
`system.attackCritBonus`, `system.castCritBonus`, `system.reflexCritBonus`, `system.endureCritBonus`.

| # | Effect Value | When it activates |
|---|---|---|
| 1 | `-1` | Level 1+ (always, since it's on the class item) |
| 2 | `(@lvl >= 4) ? -1 : 0` | Level 4+ |
| 3 | `(@lvl >= 8) ? -1 : 0` | Level 8+ |

Result: −1 at L1, −2 at L4, −3 at L8.

### Barbarian — Rage, Wrath, Aggressor, Rip and Tear…

The Barbarian class item ships **one Active Effect per automated behavior**, so a table can switch any piece off from the effects list (and play Berserk by hand with the Berserk status). Conditions live in the formulas, not in code:

| Effect | Key | Mode | Value |
| --- | --- | --- | --- |
| Rage | `system.<melee/ranged/brawl/finesse>DamageDieSizeBonus` | Add | `(@statuses.berserk) ? 2 : 0` (one die size larger; Weapon damage only, Alpha 5) |
| Rage | `system.incomingDamageReductionPerDie` | Add | `(@statuses.berserk) ? ((@armorWorn.slots <= 1) ? 1 : 0) : 0` (Light / no Armor) |
| Rage: Auto-Berserk | `system.rageTrigger` | Override | `true` (damage taken / attacking applies Berserk — switch off for manual) |
| Wrath | `system.rushIgnoresFatigue` | Add | `1` (Fatigue doesn't block Rush; Limit Break any time while Berserk is played by hand) |
| Aggressor | `system.speed.bonus` | Add | `(@lvl >= 2) ? 5 * (1 + floor((@lvl - 2) / 4)) : 0` |
| Aggressor: First Round (auto) | `system.speed.bonus` | Add | `(@aggressorAuto > 0) ? ((@combat.round == 1) ? (<Aggressor formula>) : 0) : 0` |
| Aggressor: First Round (auto) | `system.aggressorAuto` | Override | `1` (marker: makes the manual twin a no-op so both on never double-count; the world **Class Automation** setting clears it in manual mode / out of combat) |
| Aggressor: First Round (manual) | `system.speed.bonus` | Add | `(@aggressorAuto > 0) ? 0 : <Aggressor formula>` — ships **disabled**; flip on at fight start, off after Round 1 |
| Rip and Tear (Lv 4+) | `system.universalWeaponDamageBonus` | Add | `(@statuses.berserk) ? floor(@lvl / 4) : 0` (+1 at 4, +2 at 8) |
| Rip and Tear | `system.weaponExplode` | Add | `(@statuses.berserk) ? 1 : 0` (Weapon dice Explode on the highest face) |
| Rip and Tear | `system.weaponExplodedDieBonus` | Add | `(@statuses.berserk) ? floor(@lvl / 4) : 0` (each die an Explode adds gets the bonus too) |
| Bloodthirsty (Lv 6+) | `system.attackFavorVs` | Add | `wounded` (rule key from `CONFIG.VAGABOND.attackFavorRules`) |
| Rancor (Lv 10+) | `system.deathOnlyFromFatigue` | Add | `(@statuses.berserk) ? 1 : 0` (0 HP adds no Dead status while Berserk, unless Fatigue 5) |

> **Level gates:** `flags.vagabond.minLevel` on an effect suppresses it (listed, dimmed, "Locked") until the owner reaches that Level.
> **`@armorWorn.slots|rating|might`** = the worn Armor's occupied Slots / base Armor Rating / Might requirement (0 with no armor). Slots tracks real weight, so Adamant light armor (2 Slots) stops counting as Light.
> **`@combat.round`** = current Round of a started combat the actor is in, else 0 — formulas must read as "no bonus" at 0 so play never requires a tracker. `@combat.active` is 1/0.
> **`globalExplodeValues = max`** resolves to each die's own max face at roll time. It only overrides an item's own explode faces while `globalExplode` is on.

### Alchemist — Catalyze, Eureka, Potency, Mix, Prima Materia

The Alchemist class item ships **one Active Effect per automated behavior** (all `system.craft.*` gates are formula-stack fields, evaluated > 0). Level gates use `flags.vagabond.minLevel`.

| Effect | Key | Mode | Value |
| --- | --- | --- | --- |
| Catalyze | `system.craft.catalyze` | Add | `1` |
| Eureka (Lv 2+) | `system.craft.eurekaMargin` | Add | `10 - floor(max(0, @lvl - 2) / 4)` (10+ / 9+ / 8+) |
| Potency (Lv 4+) | `system.universalAlchemicalDamageBonus` | Add | `floor(@lvl / 4)` (+1 at 4, +2 at 8; once per damage / healing roll, not per die) |
| Potency: Explode (Lv 4+) | `system.craft.alchemicalExplode` | Add | `min(1, floor(@lvl / 4))` (face COUNT: the highest face — the book text is just "can Explode") |
| Mix (Lv 6+) | `system.craft.mix` | Add | `1` |
| Prima Materia (Lv 10+) | `system.craft.primaMateria` | Add | `1` |

> **Don't start a formula with `(` and end it with `)`** — the evaluator strips one outer pair, so `(a) ? 2 : ((b) ? 1 : 0)` is mangled and reads as 0. End with a non-paren token or avoid the leading paren.

### Bard — Audacity, Enjoy the Silence, Virtuoso benefits (Alpha 5)

The Bard class item ships Audacity and Enjoy the Silence as class features, plus three **untransferred** benefit templates (`flags.vagabond.virtuosoBoon`). The Virtuoso **Perform** button copies the chosen one onto each Group member (inside a started combat with `duration.expiry = roundEnd`; Lv 10 also adds the Climax change).

| Effect | Key | Mode | Value |
| --- | --- | --- | --- |
| Audacity (Lv 4+) | `system.critStatusDie` | Add | `4 + 2 * floor(@lvl / 8)` (Cd4, Cd6 at 8th Level: a Crit on a Save or on the Virtuoso Performance Check posts the Status card) |
| Enjoy the Silence (Lv 6+) | `system.statusResistances` | Add | `berserk`, `charmed`, `confused`, `frightened` (one change each — Favor on Saves vs those Statuses) |
| Virtuoso: Inspiration | `system.healingBonusDice` | Add | `1d6` (added to HP-restoring rolls by the damage pipeline) |
| Virtuoso: Resolve | `system.favorChecks` | Add | `save` |
| Virtuoso: Valor | `system.favorChecks` | Add | `attack`, `cast` (one change each) |
| Climax (added to the copy at Bard Lv 10) | `system.bonusDiceExplode` | Add | `1` (Favor die + healing dice explode) |

> The three benefit templates carry `flags.vagabond.consumeOn` (`['heal']`, `['save']`, `['attack','cast']`) — the recipient's effect is deleted after their next roll of that kind (`helpers/use-effects.mjs`). Delete the flag to make a benefit last the whole Round instead.

> `system.favorChecks` is a general field: ADD `attack`, `cast` or `save` for an independent Favor vote on that whole category (merged net-count with every other vote). `system.bonusDiceExplode` > 0 turns the Favor die into `1d6x[favored]` and the healing bonus dice into exploding dice.

### Dancer — Footloose, Captivator, Don’t Stop Me Now (Alpha 5)

The Dancer class item ships these as class features. Evasive, Step Up's extra Action, Double Time and Don’t Stop Me Now's terrain / grapple / moved parts are text only (Step Up has a button that rolls the Finesse Check).

| Effect | Key | Mode | Value |
| --- | --- | --- | --- |
| Footloose | `system.saveRollsTwice` | Add | `reflex` (Reflex Saves roll `2d20kh`) |
| Captivator (Lv 4+) | `system.critStatusDie` | Add | `4 + 2 * floor(@lvl / 8)` (Cd4, Cd6 at 8th Level: a Crit on a Save or on the Step Up Finesse Check posts the Status card) |
| Don’t Stop Me Now (Lv 6+) | `system.statusResistances` | Add | `paralyzed`, `restrained` (one change each — Favor on Saves vs those Statuses; a grapple is Restrained) |

> `system.critStatusDie` is a general field (countdown die faces, 0 = none): any feature "when you Crit on a Save, you can cause a Being to become Berserk, Charmed, Confused, or Frightened for (CdN)" can ADD to it. The card (`CaptivateHelper`) has one tile per Status; the owner Targets one Being and clicks — the Status goes on with a linked CdN countdown, no Save, Immunity respected. Cleared by the Class Automation setting. The class's own Check (Virtuoso / Step Up) reports its Crit from the feature button.

> `system.saveRollsTwice` is a general field: ADD any save key (`reflex`, `endure`, `will`, or a homebrew save) to roll that Save with two d20s and keep the higher. Favor / Hinder dice and flat modifiers still add on top.

### Fighter — Valor, Momentum

The Fighter class item ships both. Fighting Style (perk grants), Muster for Battle and Harrying are not automated.

| Effect | Key | Mode | Value |
| --- | --- | --- | --- |
| Valor (Lv 2+) | `system.attackCritBonus`, `system.reflexCritBonus`, `system.endureCritBonus` | Add | `0 - floor((@lvl + 2) / 4)` (-1 / -2 / -3 at Levels 2 / 6 / 10) |
| Momentum: Auto (switchable) | `system.momentumTrigger` | Override | `true` (passing a Save against an attack, or its damage reduced to 0, gives a Favored next attack) |

> The Momentum Favor itself is an actor effect (`system.favorChecks` = `attack`, `flags.vagabond.consumeOn: ["attack"]`) created by the feature button or the auto trigger.

### Druid — Primal Mystic, Tempest Within, Savagery, Beast Mode (Alpha 5)

| Effect | Key | Mode | Value |
| --- | --- | --- | --- |
| Primal Mystic | `system.mana.castingMaxBonus` | Add | `1 - @stats.awareness.total` (Cast Max is 1 + half Level; the engine adds the casting stat, so it is cancelled) |
| Tempest Within (Lv 2+) | `system.incomingDamageReductionByType` | Add | `cold,fire,shock: 1 + floor((@lvl - 2) / 4)` (flat 1 / 2 / 3 at Levels 2 / 6 / 10, once per damage, after Armor) |
| Savagery: Damage (Lv 4+) | `system.beastDamageBonus` | Add | `floor(@lvl / 4)` (flat damage on attacks made in a Metamorph Beast form, +1 / +2 at Levels 4 / 8) |
| Savagery: Polymorph Level (Lv 4+) | `system.polymorphLevelBonus` | Add | `floor(@lvl / 4)` (added to Level for the Polymorph button's HD limit) |
| Savagery: Relic Attacks (Lv 4+) | `system.beastAttacksAreRelics` | Override | `true` (Beast-form attacks count as a Relic with no (+N): they pass a statblock's "Immune to non-Relic" (`relicImmunityMin` 0), not a (+N) minimum) |
| Beast Mode: Continual (Lv 6+) | `system.polymorphContinual` | Override | `true` (self Polymorph card notes it is continual) |
| Force of Nature: Auto (Lv 10, switchable) | `system.forceOfNatureTrigger` | Override | `true` (dropping to 0 HP posts the Force of Nature button, once per Shift; needs Metamorph) |

> `system.incomingDamageReductionByType` is a general field: each entry is `<type>[,<type>…]: <formula>` and reduces incoming damage of those types by that flat amount once (after Armor and any per-die reduction). `system.incomingDamageReductionPerDieByType` takes the same entries but reduces per damage die (Mithridatism).

> The Beast-form fields only matter for actors that are Metamorph copies (`flags.metamorph.temp.mainActorId`): the attacker's copy reads these values from its main (Druid) actor. Force of Nature and the Polymorph spell button need the Metamorph module.

### Gunslinger — Deadeye, Bad Medicine, Grit, Headshot, High Noon (Alpha 5)

Deadeye itself is an actor effect created by the feature button / auto trigger (`system.rangedCritBonus` add `-<stacks>`, flag `flags.vagabond.deadeye`). Shooting Irons is text-only.

| Effect | Key | Mode | Value |
| --- | --- | --- | --- |
| Deadeye: Auto (switchable) | `system.deadeyeTrigger` | Override | `true` (each Ranged attack adds a stack; resets when your Turn ends in a Combat without a Ranged hit that Turn) |
| Bad Medicine (Lv 2+) | `system.badMedicineMargin` | Add | `10 - floor((@lvl - 2) / 4)` (a Ranged Attack Check passed by 10 / 9 / 8 or more makes the Target Vulnerable) |
| Grit (Lv 4+) | `system.statusResistances` | Add | `blinded`, `confused`, `dazed`, `frightened` (one change each: Favor on those Saves) |
| Grit (Lv 4+) | `system.critExplodeSkills` | Add | `ranged` (Ranged Crit damage dice Explode on their highest face) |
| Grit (Lv 4+) | `system.critDamageBonusBySkill` | Add | `ranged: floor(@lvl / 4)` (+1 / +2 damage on a Ranged Crit) |
| Headshot (Lv 6+) | `system.critIgnoresArmorSkills` | Add | `ranged` (Ranged Crits ignore the Target's Armor) |
| High Noon: Auto (Lv 10, switchable) | `system.highNoonTrigger` | Override | `true` (killing a non-allied target with a Ranged attack posts "you can make another attack") |

> `system.critExtraDiceBySkill` is a general field: each entry is `<skill>[,<skill>…]: <formula>` = that many extra dice (matching the first die of the damage formula) on a Crit made with that weapon skill. `system.critDamageBonusBySkill` uses the same shape for a flat bonus. `system.critExplodeSkills` / `system.critIgnoresArmorSkills` ADD weapon skill keys whose Crit damage dice Explode / whose Crits ignore Armor.

### Hunter — Hunter’s Mark, Rover, Lethal Precision, Apex Predator

The Mark itself is an actor effect (`flags.vagabond.huntersMark`) created by the Mark Target button / auto trigger.

| Effect | Key | Mode | Value |
| --- | --- | --- | --- |
| Hunter’s Mark | `system.markRules` | Add | `keenVicious`, `critByBonus` (one change each — Keen / Vicious gained against the Mark; a Bonus can push the result into the Crit range) |
| Hunter’s Mark: Auto (switchable) | `system.huntersMarkTrigger` | Override | `true` (attacking with no Mark marks the Target) |
| Rover (Lv 2+) | `system.speed.bonus` | Add | `5 * (1 + floor((@lvl - 2) / 4))` (+5’ / +10’ / +15’) |
| Lethal Precision (Lv 4+) | `system.markDamageBonus` | Add | `floor(@lvl / 4)` (extra damage the Mark takes from you / an Ally on your Turn) |
| Apex Predator (Lv 10) | `system.markRules` | Add | `weak` (the Mark is Weak to your attacks) |

### Luminary — Theurgy, Radiant Healer, Overheal

| Effect | Key | Mode | Value |
| --- | --- | --- | --- |
| Theurgy | `system.mana.castingMaxBonus` | Add | `2 + floor(@lvl / 2) - @stats.awareness.total` (Cast Max is 2 + Level; the engine adds Stat + half Level, so both are cancelled) |
| Radiant Healer | `system.healingExplode` | Add | `max` (HP-restoring Spell rolls also Explode on their highest face; ADD `1`, `2`, `max`, `max-1` — Assured Healer adds `1`) |
| Overheal (Lv 2+) | `system.healingBonusDice` | Add | `floor(@lvl / 2)` (flat term appended to HP-restoring rolls) |
| Overheal: Excess (Lv 2+) | `system.overhealExcess` | Override | `true` (apply-healing card reports the HP that did not fit in the Target's Max HP) |

### Magus — Arcanum

| Effect | Key | Mode | Value |
| --- | --- | --- | --- |
| Arcanum | `system.mana.castingMaxBonus` | Add | `1 - @stats.reason.total` (Cast Max is 1 + half Level, round up; the engine adds Reason, so it is cancelled) |

### Merchant — Deep Pockets

| Effect | Key | Mode | Value |
| --- | --- | --- | --- |
| Deep Pockets | `system.inventory.bonusSlots` | Add | `2 + 2 * floor((@lvl - 1) / 3)` (2 Item Slots now and every 3 Levels hereafter) |

### Pugilist — Fisticuffs, Haymaker, Moxie, Title Holder (Alpha 5)

"Brawl attacks" = attacks rolled with the Brawl skill (any weapon, equipped or not); the `…BySkill` fields are keyed on the rolled skill. Fisticuffs' die-size / Grapple-Shove choice, Rope-a-Dope and Moxie's 0 HP countdown are played by hand.

| Effect | Key | Mode | Value |
| --- | --- | --- | --- |
| Fisticuffs | `system.critExtraDiceBySkill` | Add | `brawl: 1` (Vicious: a Brawl Crit adds one die matching the weapon) |
| Haymaker: Auto (Lv 2+, switchable) | `system.haymakerMargin` | Add | `10 - floor((@lvl - 2) / 4)` (10 / 9 / 8: a Brawl Check — attack, or sheet Check with a Target — beating the Difficulty by this much Dazes the Target until your next Turn; cleared by the Class Automation setting) |
| Moxie (Lv 4+) | `system.statusResistances` | Add | `dazed`, `frightened`, `restrained` (one change each) |
| Title Holder: Die (Lv 6+) | `system.weaponDieBySkill` | Add | `brawl: 6 + 2 * floor(@lvl / 10)` (damage dice of that skill’s weapons are at least this size) |
| Title Holder: Explode (Lv 6+) | `system.weaponHighExplodeBySkill` | Add | `brawl: 2` (those dice Explode on their two highest values) |

### Revelator — Righteous, Lay on Hands, Divine Resolve, Holy Diver

| Effect | Key | Mode | Value |
| --- | --- | --- | --- |
| Righteous | `system.mana.castingMaxBonus` | Add | `1 - @stats.presence.total` (Cast Max is 1 + half Level, round up; the engine adds Presence, so it is cancelled) |
| Lay on Hands (Lv 2+) | `system.layOnHandsDie` | Add | `4 + 2 * floor((@lvl - 2) / 4)` (die size read by the Lay on Hands button: d4 / d6 / d8) |
| Divine Resolve (Lv 6+) | `system.statusImmunities` | Add | `blinded`, `paralyzed`, `sickened` (one change each) |
| Divine Resolve: Lay on Hands (Lv 6+) | `system.layOnHandsCures` | Add | `blinded`, `paralyzed`, `sickened` (Statuses the button cures on its Target) |
| Holy Diver (Lv 10) | `system.saveBonusDice` | Add | `1d4` (Bless: d4 bonus to Saves) |
| Holy Diver (Lv 10) | `system.weaponsCountAs` | Add | `silver` (Bless: wielded Weapons count as Silvered). Alpha 5 removed Exalt: no Exalt effect |

### Rogue — Sneak Attack, Knack, Agile Maneuver, Lethal Weapon (Alpha 5)

Evasive, Infiltrator's Favor and Knack's Breather / Rest Luck are played by hand. Lethal Weapon's "spend 1 Luck to take an Action" is also a button on the feature (Evasive Move).

| Effect | Key | Mode | Value |
| --- | --- | --- | --- |
| Sneak Attack | `system.sneakAttackDice` | Add | `1 + floor((@lvl - 1) / 3)` (number of extra d4s) |
| Sneak Attack: Auto (switchable) | `system.sneakAttackTrigger` | Override | `true` (first Favored hit each Turn with a Finesse / Keen / Ranged Weapon adds the dice and ignores that much Armor; cleared by the Class Automation setting) |
| Knack (Lv 4+) | `system.critLuckBonus` | Add | `1` (extra Luck whenever you Crit) |
| Agile Maneuver (Lv 6+) | `system.skipMoveWaivers` | Add | `1` (times per Round, on your own Turn, an Ability that would skip your Move keeps it; needs an Encounter budget, cleared by the Class Automation setting) |
| Lethal Weapon: Auto (Lv 10, switchable) | `system.lethalWeaponTrigger` | Override | `true` (killing an Enemy posts a card to spend 1 Luck for an Action) |
| Lethal Weapon (Lv 10) | `system.sneakAttackExplode` | Add | `1` (when Sneak Attack applies, every damage die of that attack Explodes on its highest face, the Weapon's dice too) |

> `system.skipMoveWaivers` is a general field: any feature that lets you use a skip-your-Move Ability without skipping it can ADD to it. In a Combat the count resets each Round; with no Combat (Encounter mode picked by the GM) it resets with the GM's New Round tool.

### Sorcerer — Glamour, Spell-Slinger

| Effect | Key | Mode | Value |
| --- | --- | --- | --- |
| Glamour | `system.mana.castingMaxBonus` | Add | `2 + floor(@lvl / 2) - @stats.presence.total` (Cast Max is 2 + Level; the engine adds Presence + half Level, so both are cancelled) |
| Spell-Slinger: Die (Lv 4+) | `system.spellDamageDieSizeBonus` | Add | `2` (d6 → d8) |
| Spell-Slinger: Crit (Lv 4+) | `system.castCritBonus` | Add | `0 - 1 - floor((@lvl - 4) / 4)` (Crit range on Cast Checks: −1 at 4, −2 at 8) |
| Twinned Spell: Auto (Lv 6+, switchable) | `system.twinnedSpellTrigger` | Override | `true` (in a started Combat the second Cast Check of the same Spell on a Turn is Favored; Combat-only, cleared by the Class Automation setting) |

Overpowered (Lv 10) is a feature button (`system:sorcerer.overpowered`): +1 Fatigue and a Cd4 countdown die (`flags.vagabond.countdownDice.linkedFeature = 'overpowered'`); the per-Turn HP / Max HP / Cast Max part is text.

### Vanguard — Wall, Indestructible

| Effect | Key | Mode | Value |
| --- | --- | --- | --- |
| Wall (Lv 2+) | `system.defenseWeaponDieStep` | Add | `1 + floor((@lvl - 2) / 4)` (equipped Defense-property weapons roll their damage dice this many sizes larger) |
| Indestructible (Lv 4+) | `system.defenseWeaponBonusPerDie` | Add | `1 + floor((@lvl - 4) / 4)` (flat bonus to each damage die of Defense-property weapons; once on the Defense reduction. Alpha 5: no Armor / Incapacitated condition) |

Crowd Control, Armored Titan, Force Unrelenting, Stalwart's Hold part and Wall's Shove size are text (no Shove automation exists); Stalwart grants the Protector Perk.

### Witch — Occultist, Hex, Soul Link, Misery Business

| Effect | Key | Mode | Value |
| --- | --- | --- | --- |
| Occultist | `system.mana.castingMaxBonus` | Add | `2 + floor(@lvl / 2) - @stats.awareness.total` (Cast Max is 2 + Level; the engine adds Awareness + half Level, so both are cancelled) |
| Widdershins (Lv 2+) | `system.hexDamageBonus` | Add | `1 + floor((@lvl - 2) / 4)` (flat Spell damage vs the hexed Target) |
| Soul Link (Lv 6+) | `system.hexRules` | Add | `soulLink` (damage you deal to an Enemy also hurts the hexed Target; once per Turn in a started Combat) |
| Misery Business (Lv 10+) | `system.hexRules` | Add | `weak` (the hexed Target is Weak to your damage) |

The Hex itself is an actor effect (`flags.vagabond.hex = { key, name }`) set by the Hex feature button (`system:witch.hex`, right-click drops it); Widdershins, Grudge Bearer and the continual-Spell part of Hex are text.

### Wizard — Spellcaster, Manifold Mind, Sculpt Spell

| Effect | Key | Mode | Value |
| --- | --- | --- | --- |
| Spellcaster | `system.mana.castingMaxBonus` | Add | `2 + floor(@lvl / 2) - @stats.reason.total` (Cast Max is 2 + Level; the engine adds Reason + half Level, so both are cancelled) |
| Manifold Mind (Lv 2+) | `system.focus.maxBonus` | Add | `1 + floor((@lvl - 2) / 4)` (Spells you can Focus on at once: 1 + this) |
| Sculpt Spell (Lv 4+) | `system.bonuses.spellManaCostReduction` | Add | `1 + floor((@lvl - 4) / 4)` (Mana off the total cost of a Cast — Delivery, extra Damage dice, Delivery increase, Effect; Focus is not part of it; never below 0) |

### Merchant — Midas Touch

| Effect | Attribute Key | Mode | Effect Value | Result |
|---|---|---|---|---|
| Midas Touch (Lv 10) | `system.relicBoost` | Add | `1` | Each Equipped Relic effect flagged `flags.vagabond.relicBoost` (the flag's number = what one boost adds: 1 for a Bonus, 5 for a Swiftness Rank) gets `flag × relicBoost` added to each positive numeric `add` change |

### Relics — Health, Marksmanship, Spell Protection, Mage Armor, Vulnerability, Ace Defense (Alpha 5)

| Effect | Attribute Key | Mode | Effect Value | Result |
|---|---|---|---|---|
| Health 6 (Amulet of Health) | `system.maxHpPerLevelMin` | Add | `6` | Max HP is at least Level × 6 (the highest entry counts, never a sum) |
| Marksmanship 2 (Bracers of Archery) | `system.weaponDamageBonusBySkill` | Add | `ranged: 2` | +2 to Weapon damage rolled with that skill |
| Spell Protection (Mantle of Spell Resistance, Robe of the Archmagi) | `system.saveVsCastRollsTwice` | Add | `1` | Saves against a Cast (a Spell, any Delivery, or an NPC Cast action) roll `2d20kh` |
| Mage Armor (Robe of the Archmagi) | `system.armorWhenUnarmored` | Add | `2` | With no worn Armor, Armor is 2 (+ Armor bonuses); the highest entry counts |
| Vulnerability -N (Cursed Power, Armor of Vulnerability) | `system.armorOverride` | Add | `-2` | Armor is -2, overriding every other Armor (negative Armor adds to damage taken); the lowest entry counts |
| Ace - Defense (Relic Power, On Use Only) | `system.defenseWeaponDieStep` | Add | `1` | On the weapon's own On Use Only effect: only that weapon's Defense reduction die is one size larger (attacks keep their die) |

> `system.weaponDamageBonusBySkill` is a general field: each entry is `<skill>[,<skill>…]: <formula>`, a flat bonus to every Weapon damage roll made with that skill (Crit or not).

### Bonus Per Damage Die (with Doubling vs Specific Being Types)

Grants a flat bonus per damage die rolled. When attacking Undead (or other configured types), the bonus is doubled (homebrew; no Alpha 5 rule uses the doubling).

| Attribute Key | Mode | Effect Value | Result |
| --- | --- | --- | --- |
| `system.bonusPerDamageDie` | Add | `1` | +1 per die on all damage rolls |
| `system.bonusPerDamageDieDoubleVsBeingTypes` | Add | `Undead` | Doubles the per-die bonus vs Undead targets |
| `system.bonusPerDamageDieDoubleVsBeingTypes` | Add | `Hellspawn` | Also doubles vs Hellspawn (add one entry per type) |

> Each `bonusPerDamageDieDoubleVsBeingTypes` entry is an exact being type name (must match config). Add multiple entries with separate ADD changes — one type per line.
> Doubling is checked against the **target's** being type when the attack is made.

### Save vs Status Bonus

Grants a bonus to saves against specific conditions. Each entry is a string in the format `statusId:saveKey:value`.

| Attribute Key | Mode | Effect Value | Result |
| --- | --- | --- | --- |
| `system.saveVsStatusBonuses` | Add | `frightened:will:2` | +2 to Will saves to resist/end Frightened |
| `system.saveVsStatusBonuses` | Add | `poisoned:any:1` | +1 to all saves vs Poisoned |
| `system.saveVsStatusBonuses` | Add | `frightened:any:@lvl` | +Level to all saves vs Frightened |
| `system.saveVsStatusBonuses` | Add | `shock,dazed,paralyzed:any:2` | +2 to all saves vs Shock damage, Dazed and Paralyzed (comma list; damage types work too) |

> **Format:** `statusId:saveKey:value`
>
> - `statusId` — any status ID (e.g. `frightened`, `poisoned`, `burning`, `dazed`)
> - `saveKey` — `will`, `reflex`, `endure`, or `any` (matches all save types)
> - `value` — a number or a formula using `@` variables (e.g. `@lvl`, `floor(@lvl / 2)`)
>
> Add multiple entries with separate ADD changes. Each entry is evaluated independently at roll time.

---

## Active Effects

This is the full list of **Attribute Keys** an Active Effect can target. These are the keys surfaced by the autocomplete dropdown in the AE config (`VagabondActiveEffect.getAttributeChoices()`). All keys require the `system.` prefix.

Most bonus keys are `ArrayField(StringField)` — use **Add** mode and a number or `@`-formula as the value; multiple effects stack (each entry is summed). A handful are plain number/string/boolean fields where **Override**/**Upgrade** modes make more sense; those are noted.

### Core Resources

```txt
system.health.value              → Current HP
system.health.max                → Max HP (derived; bonus normally added via health.bonus)
system.health.bonus              → Flat bonus added to Max HP
system.fatigue                   → Current fatigue value
system.fatigueBonus              → Bonus to maximum fatigue
```

### Character Attributes & Spellcasting

```txt
system.attributes.level.value    → Character level
system.attributes.xp             → Experience points
system.attributes.size           → Size category (string)
system.attributes.beingType      → Being type (string)
system.attributes.isSpellcaster  → Force spellcaster on/off (boolean override)
system.attributes.manaMultiplier → Mana-per-level multiplier
system.attributes.castingStat    → Casting stat key (e.g. "reason")
system.attributes.manaSkill      → Mana skill key (e.g. "arcana")
```

### Currency & Inventory

```txt
system.currency.gold             → Gold
system.currency.silver           → Silver
system.currency.copper           → Copper
system.inventory.bonusSlots      → Extra inventory slots
system.inventory.boundsBonus     → Extra bound-item slots (base 3)
```

### Mana & Focus

```txt
system.mana.current              → Current mana
system.mana.bonus                → Flat add to Max Mana
system.mana.castingMaxBonus      → Flat add to Casting Max
system.focus.maxBonus            → Bonus to max sustained-spell focus (base 5)
```

### Stats, Saves, Skills

These are generated dynamically from the homebrew config, so the exact keys depend on the configured stats/skills/saves.

```txt
system.stats.<stat>.value        → Base stat value
system.stats.<stat>.bonus        → Bonus to stat total (clamped 0–12)
system.saves.<save>.bonus        → Bonus to that save (lowers its difficulty)
system.skills.<skill>.trained    → Trained flag (boolean)
system.skills.<skill>.bonus      → Bonus to that skill (lowers its difficulty)
```

### Luck & Misc Pools

```txt
system.currentLuck               → Current luck pool
system.bonusLuck                 → Bonus to the Luck the pool resets to on Rest (not a cap)
system.studiedDice               → Studied-die pool
system.critNumber                → Global crit threshold (default 20)
system.favorHinder               → Favor/Hinder state (string: none/favor/hinder)
```

### Universal Bonus Keys

```txt
system.universalCheckBonus       → Flat bonus to every d20 roll
system.universalDifficultyBonus  → Added to all skill/save difficulties (negative = easier)
system.universalDamageBonus      → Flat bonus to all damage
system.universalDamageDice       → Extra dice on all damage (string, e.g. "1d4")
```

### Per-Type Universal Damage

```txt
system.universalWeaponDamageBonus      → Flat bonus to weapon damage
system.universalWeaponDamageDice       → Extra dice on weapon damage
system.weaponExtraDice                 → Extra dice of the Weapon's own die size
system.universalSpellDamageBonus       → Flat bonus to spell damage
system.universalSpellDamageDice        → Extra dice on spell damage
system.universalAlchemicalDamageBonus  → Flat bonus to alchemical damage
system.universalAlchemicalDamageDice   → Extra dice on alchemical damage
```

### Per-Die Flat Bonuses

Added once per damage die rolled (including exploded dice), so they scale with dice count.

```txt
system.bonusPerDamageDie               → Per-die bonus on all damage
system.weaponBonusPerDamageDie         → Per-die bonus on weapon damage
system.spellBonusPerDamageDie          → Per-die bonus on spell damage
system.alchemicalBonusPerDamageDie     → Per-die bonus on alchemical damage
system.bonusPerDamageDieDoubleVsBeingTypes
        → ADD a being-type name (e.g. "Undead"); doubles the per-die bonus vs that target type
```

### Damage Die Size Bonus Keys

Increase the die size of damage (each +2 steps up one die, d6→d8→d10…).

```txt
system.meleeDamageDieSizeBonus
system.rangedDamageDieSizeBonus
system.brawlDamageDieSizeBonus
system.finesseDamageDieSizeBonus
system.spellDamageDieSizeBonus         → Adds to the base spell die (config default d6)
```

> The per-weapon-skill keys (`system.<skillKey>DamageDieSizeBonus`) are generated dynamically from the homebrew config — custom weapon skills get their own automatically.

### Crit Threshold Bonus Keys

Negative values lower the threshold (e.g. `-1` = crit on 19–20). Universal keys stack on top of per-type keys.

```txt
system.attackCritBonus           → All weapon attacks
system.castCritBonus             → All spell casts
system.meleeCritBonus            → Melee only
system.rangedCritBonus           → Ranged only
system.brawlCritBonus            → Brawl only
system.finesseCritBonus          → Finesse only
system.reflexCritBonus           → Reflex save crit
system.endureCritBonus           → Endure save crit
system.willCritBonus             → Will save crit
```

> Per-weapon-skill keys (`system.<skillKey>CritBonus`) and per-save keys (`system.<saveKey>CritBonus`) are both generated dynamically from the homebrew config — custom weapon skills and saves get their own automatically.

### Incoming Damage Reduction

```txt
system.incomingDamageReductionPerDie → Reduce incoming damage by N per incoming die (formula; conditions like Berserk / armor Slots live in the formula)
system.incomingDamageReductionPerDieByType → Same, per die, only for listed damage types (ADD "poison: 2")
system.incomingDamageReductionByType → Flat reduction once per damage, only for listed damage types (ADD "cold,fire,shock: 1")
```

### Armor & Speed

```txt
system.armorBonus                → Flat bonus to armor value (character)
system.speed.bonus               → Flat bonus to speed (character)
```

### Mana Cost Reductions

```txt
system.bonuses.hpPerLevel              → Bonus HP granted per level (× level)
system.bonuses.spellManaCostReduction  → Reduce total spell mana cost
system.bonuses.deliveryManaCostReduction → Reduce the delivery portion of spell mana cost
```

### Exploding Dice (Global)

```txt
system.bonuses.globalExplode         → Enable exploding dice on all rolls (Add > 0 = on)
system.bonuses.globalExplodeValues   → Override which faces explode (Override; "max" = die's top face)
```

### Save vs Status Bonus Key

```txt
system.saveVsStatusBonuses
        → ADD an entry "statusId:saveKey:value" (saveKey may be "any"; value supports @-formulas)
```

### Damage & Status Resistances

These are string arrays — use **Add** mode and supply the relevant ID as the value.

```txt
system.immunities                → Add a damage-type ID for immunity
system.weaknesses                → Add a damage-type ID for weakness
system.damageResistances         → Add a damage-type ID; that damage is halved (round down) before Armor (character + NPC)
system.statusImmunities          → Add a status ID for immunity (character + NPC)
system.statusResistances         → Add a status ID; save vs it is rolled with Favor (character only)
```

### Status-Automation Modifiers

Normally driven by status conditions, but targetable directly by AEs.

```txt
system.incomingHealingModifier               → Flat modifier to healing received (e.g. -1 blocks)
system.incomingAttacksModifier               → none/favor/hinder for attacks against this actor
system.outgoingSavesModifier                 → none/favor/hinder applied to enemy saves vs this actor
system.autoFailAllRolls                      → Auto-fail every roll (boolean)
system.autoFailStats                         → ADD a stat key whose rolls auto-fail
system.defenderStatusModifiers.attackersAreBlinded   → Attackers treated as Blinded (boolean)
system.defenderStatusModifiers.closeAttacksAutoCrit  → Close attacks auto-crit (boolean)
```

### NPC-Only Keys

```txt
system.threatLevel               → Threat Level
system.hd                        → Hit Dice (drives Max HP)
system.morale                    → Morale
system.appearing                 → Number appearing
system.speed                     → Speed (flat NumberField; NPCs)
system.speedValues.climb         → Climb speed
system.speedValues.cling         → Cling speed
system.speedValues.fly           → Fly speed
system.speedValues.phase         → Phase speed
system.speedValues.swim          → Swim speed
system.senses                    → Senses (string)
system.armor                     → Armor value
system.armorBonus                → Global flat armor bonus
system.armorDescription          → Armor description (string)
system.zone                      → Combat zone (frontline/midline/backline)
```

### Item / Global Bonuses

```txt
system.canExplode                → Item can explode (direct, on item)
system.explodeValues             → Item explode values (direct, on item)
system.bonuses.globalExplode     → Enable exploding dice on all items
system.bonuses.globalExplodeValues → Explode-values override for all items
```

### Derived — Do Not Target

Active Effects apply **between** `prepareBaseData()` and `prepareDerivedData()`. The keys below are recomputed (overwritten) in `prepareDerivedData()`, so an AE pointed at them is silently discarded. Target the matching **bonus input** instead — that is what the derivation reads.

This is why you add to `system.health.bonus`, never `system.health.max`.

| Derived key (don't target) | Why | Use instead |
| --- | --- | --- |
| `system.health.max` | derived = base × level + bonus | `system.health.bonus` |
| `system.mana.max` | recomputed = multiplier × level + bonus | `system.mana.bonus` |
| `system.mana.castingMax` | recomputed | `system.mana.castingMaxBonus` |
| `system.focus.max` / `system.focus.current` | recomputed (`1 + bonus` / sustained count) | `system.focus.maxBonus` |
| `system.speed.base` / `.raw` / `.crawl` / `.travel` | speed object reassigned each prep | `system.speed.bonus` |
| `system.spellDamageDieSize` | recomputed = base die + bonus | `system.spellDamageDieSizeBonus` |
| `system.stats.<stat>.total` | derived = value + bonus | `system.stats.<stat>.bonus` |
| `system.saves.<save>.difficulty` | derived from stats + bonus | `system.saves.<save>.bonus` / `system.universalDifficultyBonus` |
| `system.skills.<skill>.difficulty` | derived from stat + training + bonus | `system.skills.<skill>.bonus` |
| `system.inventory.maxSlots` / `availableSlots` / `occupiedSlots` | derived | `system.inventory.bonusSlots` |
| `system.inventory.maxBounds` | derived = 3 + bonus | `system.inventory.boundsBonus` |
| `system.fatigueMax` | derived = config + bonus | `system.fatigueBonus` |
| `system.maxLuck` | derived from luck stat — Rest reset value, NOT a cap | `system.bonusLuck` |
| `system.armor` (character) | derived = equipped armor + bonus | `system.armorBonus` |
| `system.attributes.xpRequired` / `xpProgress` / `canLevelUp` | derived display values | — (not editable) |
| `system.threatLevelFormatted` (NPC) | derived display string | `system.threatLevel` |

> **Caution — current-resource keys.** `system.health.value`, `system.mana.current`, `system.fatigue`, `system.currentLuck` are *stored* (not derived), so an AE can target them — but doing so pins the live value and fights manual changes. Only do this for effects that intentionally lock a resource.

<!-- -->

> **Reading derived values from a module/macro (general rule).** Every derived value in the table above is available two ways on a *prepared* actor:
>
> 1. **Direct read** — `actor.system.<field>` (e.g. `actor.system.speed.base`, `actor.system.health.max`, `actor.system.armor`).
> 2. **Formula access** — `@<field>` inside any bonus `ArrayField`, AE value, or `Roll` (e.g. `@speed.base`, `@health.max`, `@armor`). They ride along because `getRollData()` spreads the whole `system` object.
>
> Speed is **not** special — character speed is the object `{ base, raw, bonus, crawl, travel }` (`base` = formula + AE bonus, `raw` = formula only, `bonus` = AE bonus only); NPC speed is a plain number. All of these exist **only after `prepareDerivedData()`**. `actor.system._source.*` holds the stored (pre-derivation) values — use the live document (`token.actor`, `game.actors.get(id)`), never `_source`.
>
> **Timing caveat:** bonus formulas are themselves evaluated *during* `prepareDerivedData()`. A bonus formula that references a value derived *later* in the same prep pass (e.g. a stat bonus referencing `@armor`) sees a stale/zero value. Cross-references between derived values are only reliable from code/Rolls that run *after* prep completes.
>
> **Stable module API.** Prefer `game.vagabond.api.readActor(ref)` over reaching into `system.*` directly. `ref` may be an `Actor`, `Token`/`TokenDocument`, actor uuid, or actor id. It returns a freshly-built, normalized, mutate-safe snapshot — `{ id, uuid, name, type, level, health:{value,max}, fatigue:{value,max}, armor, speed:{base,…}, statuses:[…], mana?, focus?, luck?, stats?, saves?, skills? }` — and insulates your module from internal-layout changes between system versions (e.g. it normalizes the character-object vs NPC-number speed difference for you). Returns `null` if the actor can't be resolved.

---

## Tips

1. **Use `.total` for stats** — `.total` includes bonuses, `.value` is base only
2. **Use `floor()` for whole numbers** — prevents decimal bonuses
3. **Negative values lower crit thresholds** — e.g. `-1` means crit on 19-20
4. **Check console for errors** — invalid formulas log warnings and default to 0
5. **Formulas re-evaluate on every render** — changes take effect immediately

## Technical Notes

- Formulas are evaluated in `prepareDerivedData()` after stat totals are calculated
- Uses Foundry's `Roll.replaceFormulaData()` and `Roll.safeEval()`
- All bonus `ArrayField(StringField)` fields support formulas
- Dice notation (`1d8`) is skipped in synchronous bonus fields — use `universalDamageDice` fields for dice
- All AE attribute keys require the `system.` prefix (Foundry v13)
