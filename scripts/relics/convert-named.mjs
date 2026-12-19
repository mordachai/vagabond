/**
 * Named Relics (relics pack) → their real base weapon / armor, Powers as the item's OWN effects (no Relic slots).
 *
 * Each named Relic keeps its pack `_id`; its name, lore, book price and Power lines come from `TEXT` (Alpha 5
 * book text, one `<p><strong>Power:</strong> text</p>` per line). It takes the base item's stats (copied from
 * the weapons / armor pack by id), "Is Relic" on, Fabled / Bound / Cursed from its lore, and one effect per
 * automatable book Power (changes copied from the pack Power, named after the book Power, empty description;
 * on a weapon `system.universalWeapon*` is On Use Only). Powers with nothing to automate stay in the
 * description only. Embedded copies in the stores pack (matched by compendium source id) follow.
 * A new named Relic needs a placeholder doc in the relics pack (its `_id`, name, `_key`) before the first run.
 *
 * Also fixes two Power items the named Relics use: Senses - Nightvision grants Darksight, Cursed -
 * Vulnerability -N (A5 "-N Armor, overriding other Armor") sets `system.armorOverride` and removes the Armor's
 * own Rating.
 *
 * Re-runnable: ids are seeded.
 * Usage: node scripts/relics/convert-named.mjs [--report]   then   npm run pack
 */
import { readFileSync, writeFileSync, readdirSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createHash } from 'crypto';

const here = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(here, '../../packs/_source');
const REPORT = process.argv.includes('--report');

const BASE62 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
function makeId(seed) {
  const h = createHash('sha1').update(seed).digest();
  let out = '';
  for (let i = 0; i < 16; i++) out += BASE62[h[i] % 62];
  return out;
}
const clone = (o) => JSON.parse(JSON.stringify(o));
const RATES = { gold: 10000, silver: 100, copper: 1 }; // CurrencyHelper.RATES
const fromCopper = (cu) => {
  const gold = Math.floor(cu / RATES.gold); cu -= gold * RATES.gold;
  const silver = Math.floor(cu / RATES.silver); cu -= silver * RATES.silver;
  return { gold, silver, copper: cu };
};
const METAL_MULTIPLIER = { none: 1, mythral: 50, silver: 10 }; // CONFIG.VAGABOND.metalData (only the ones used here)

function loadDir(dir) {
  const out = new Map();
  for (const file of readdirSync(resolve(SRC, dir))) {
    if (!file.endsWith('.json')) continue;
    const doc = JSON.parse(readFileSync(resolve(SRC, dir, file), 'utf8'));
    out.set(doc._id, { file: resolve(SRC, dir, file), doc });
  }
  return out;
}
const save = (entry) => { if (!REPORT) writeFileSync(entry.file, `${JSON.stringify(entry.doc, null, 2)}\n`); };

const relics = loadDir('relics');
const weapons = loadDir('weapons');
const armor = loadDir('armor');

// ------------------------------------------------------------------ power items used by the named Relics
const POWER = {
  bonusWeapon1: 'JivDe6orVe9P4y2h', bonusWeapon2: 'xUvkAKEOXp5NLtUy', bonusWeapon3: 'Eesky4MCf67OcvJH',
  bonusArmor1: 'c0Gb2WNZYwNMQa0z',
  blasting: 'ari6BEnGYernpfKJ', soulEater: 'UBPWfQvoLBUZHw71', vorpal: 'vRgOVCvvvgUKK5UQ', visceral: '9m2h6Ug0vp8beBci',
  moonlit2: 'GYSDdxQaPF4s0lW8', lifesteal1: '5N4bspgxNaFYC4Fq', burning1: 'HQTy6PouG4r6MZ44',
  senseLife: 'f80xbiQ8WrHJRLEk', senseValuables: 'jCwW8qiT1VQwBOZt', nightvision: 'EjqAM5XwdbHsHEM8',
  loyalty: 'lrW92Z9PZDWOWi32', blinking: 'C63aM82IUjKQeEsa', aquaLung: 'Jizg8x5ynRWaLwUn',
  ambassador: 'WguP3eHn2ARYgpvf', warning: 'SykeEctUO5LqK9sr', darkness2: 'b91qxtfecFAs3vHL',
  infinite: 'PsGJnF085lEYhZDy', storeSpell: 'zsWVvbEk7ES3ICbm', baneGeneral: 'EosKwEZMsRaSAzJt',
  baneSpecific: 'ThoIBZf8TQydbTgR', bravery: '8dCrNesunpcg6jWo',
  vulnerability1: 'w1QVBTfd6rVQ3fYO', vulnerability2: 'FGjs5e35APaRZk26', vulnerability3: 'Bmc8f4BDLTCXYHIV',
  smite: 'a5FabledSmite001', aceThrown: 'npJ2TZEGIlpmxdCW', wishGranting: 'zVGhdUs6F6nb6ysZ',
};
const AD_HOC_IMG = 'icons/magic/control/buff-flight-wings-runes-blue-white.webp';

/** Book Power name (as printed in the Relic's description) → pack Power + extra changes. */
const POWER_MAP = {
  '(+1) Weapon': { power: 'bonusWeapon1' },
  '(+2) Weapon': { power: 'bonusWeapon2' },
  '(+3) Weapon': { power: 'bonusWeapon3' },
  '(+3) Bonus': { power: 'bonusWeapon3' },
  '(+1) Armor': { power: 'bonusArmor1' },
  '(+1) Shield': { power: 'bonusArmor1' },
  "Evil's Bane": { power: 'baneGeneral' },
  'Giants Bane': { power: 'baneSpecific' },
  'Silvering': { extra: [{ name: 'Silvering', applicationMode: 'self', changes: [{ key: 'system.countsAs', value: 'silver', priority: null, type: 'add' }] }] },
  'Smite I': { power: 'burning1' },
  'Smite': { power: 'smite' }, // A5: Silvered (automated) + Burning (Cd4, ignores Immune) by hand
  'Eye for Treasure': { power: 'senseValuables' },
  'Thrown Ace': { power: 'aceThrown' },
  'Wish (3 Charges)': { power: 'wishGranting' },
  'Blasting': { power: 'blasting' },
  'Moonlit': { power: 'moonlit2' },
  'Lifesteal': { power: 'lifesteal1' },
  'Resolve': { power: 'bravery', extra: [{ name: 'Resolve', applicationMode: 'when-equipped', changes: [
    { key: 'system.statusImmunities', value: 'charmed', priority: null, type: 'add' },
    { key: 'system.statusImmunities', value: 'frightened', priority: null, type: 'add' },
  ] }], noPowerChanges: true },
  'Sense Life': { power: 'senseLife' },
  'Soul Eater': { power: 'soulEater' },
  'Vorpal': { power: 'vorpal' },
  'Blinking': { power: 'blinking' },
  'Loyalty': { power: 'loyalty' },
  'Sense Valuables': { power: 'senseValuables' },
  'Aqua Lung': { power: 'aquaLung' },
  'Marine Ambassador': { power: 'ambassador' },
  'Visceral': { power: 'visceral' },
  'Warning': { power: 'warning' },
  'Shocktongue': { extra: [{ name: 'Shocktongue', applicationMode: 'self', changes: [
    { key: 'system.damageTypeOneHand', value: 'shock', priority: null, type: 'override' },
    { key: 'system.damageTypeTwoHands', value: 'shock', priority: null, type: 'override' },
  ] }] },
  'Nightvision': { power: 'nightvision' },
  'Darkness II': { power: 'darkness2' },
  'Infinite ((+1) Dagger)': { power: 'infinite' },
};

// ------------------------------------------------------------------ the named Relics
const W = (id) => ({ pack: weapons, id });
const A = (id) => ({ pack: armor, id });
const ICON = {
  sword1: 'icons/weapons/swords/sword-runed-glowing.webp',
  sword2: 'icons/skills/melee/sword-engraved-glow-purple.webp',
  sword3: 'icons/weapons/swords/sword-flanged-lightning.webp',
};
const NAMED = [
  { id: 'MgosRX6hC1yuPgk2', base: W('Nxohe9qqbv8Pc2rf'), img: ICON.sword1 }, // Dyrnwyn — Longsword
  { id: 'qhUZvjK6L4600nPC', base: W('s7T80rfKt90tymAD'), img: ICON.sword2 }, // Moonlit Blade — Greatsword
  { id: 'GIAEgPK6cZ78NpGj', base: W('s7T80rfKt90tymAD'), img: ICON.sword3 }, // Voidedge — Greatsword
  { id: 'RHXLOdGw4z6eFutu', base: W('HwX2SFNKg7DPXSma'), img: 'icons/skills/melee/strike-sword-dagger-runes-yellow.webp' }, // Vorpal Blade
  { id: 'Q0SdZ5xpW08UvYbO', base: W('HwX2SFNKg7DPXSma'), img: 'icons/weapons/daggers/dagger-magical-glowing-blue.webp' }, // Blink Dagger
  { id: 'Vr4uoSadN44XJtDC', base: W('QoM4vz7fklFjWpTo'), img: 'icons/weapons/hammers/hammer-double-engraved-ruby.webp' }, // Sunder — Warhammer
  { id: 'BExW3FHlifV9DyKs', base: W('zP25XADuyEP3KSez'), img: 'icons/weapons/polearms/trident-silver-blue.webp' }, // Undertow — Spear stats (user ruling)
  { id: '2AYiSZpv9zgjnxOy', base: W('uAlZg4ml2yQ0EwB7'), img: 'icons/skills/melee/strike-chain-whip-blue.webp' }, // Skyhowel — Chain Whip
  { id: 'PX3TNLD71AFsPMvd', base: W('ShVLwDMGm2m0D4eS'), img: 'icons/weapons/guns/pistol-revolver-steel.webp' }, // Peacemaker — Handgun (user ruling)
  { id: 'v2Xt9X5XHIRTT6EU', base: W('ZPaSkHYlIBVwUQdO'), img: 'icons/weapons/crossbows/handcrossbow-green.webp' }, // Black Wing — Light Crossbow
  { id: 'TYdCmq7MqhgtObbH', base: W('zP25XADuyEP3KSez'), img: 'icons/sundries/flags/banner-standard-moon.webp' }, // Standard of the Herald — Spear
  { id: 'SZ8vnzEgZjDKJPFO', base: W('kRZpyvFZXQyDgpZn'), img: 'icons/equipment/shield/kite-wooden-sigil-purple.webp' }, // Loyalty Shield
  { id: 'yE1P5c3HDzmCBmKH', base: W('ufjKBfCKT1kTA5Kq'), img: 'icons/weapons/staves/staff-ornate-jeweled-blue.webp' }, // Magistaff (A5: one rarity; Common / Legendary removed)
  { id: 'BVY2dIGUFzOSEC7z', base: A('T5aaqoo4V8KZIVCZ'), img: 'icons/commodities/metal/mail-chain-steel.webp', metal: 'mythral' }, // Elven Chain
  { id: 'veE33OqrWbIToKU2', base: A('K6gCgMFAMIPLJO0L'), img: 'icons/commodities/leather/fur-white.webp' }, // Harpy's Cloak
  // Armor of Vulnerability: one per Armor tier (user ruling) — (-1) Light, (-2) Medium, (-3) Heavy
  ...[
    ['FAOtcfKozVYLxXVo', 'K6gCgMFAMIPLJO0L', 'icons/equipment/chest/breastplate-banded-simple-leather-brown.webp', 1, 'Light Armor'],
    ['Q7Ym1DivfmQPID03', 'T5aaqoo4V8KZIVCZ', 'icons/equipment/chest/breastplate-metal-scaled-grey.webp', 2, 'Medium Armor'],
    ['Y8ogD7RYQqqvt7Iy', 'yvHynLJxGSilvLwM', 'icons/equipment/chest/breastplate-layered-grey.webp', 3, 'Heavy Armor'],
  ].map(([id, base, img, n, tier]) => ({
    id, base: A(base), img,
    powers: [{ name: 'Curse of Vulnerability (Armor)', power: 'vulnerability' + n, curse: true, keepNames: true }],
    disguise: { base: tier, plus: n },
  })),
  { id: 'a5LuckBlade00001', base: W('Nxohe9qqbv8Pc2rf'), img: 'icons/weapons/swords/greatsword-guard-jewel-green.webp' }, // Luck Blade — Longsword (A5)
  { id: 'a5TallyHo0000001', base: W('ReQB9WHhhob5MZ96'), img: 'icons/weapons/bows/longbow-gold-pink.webp' }, // Tally-Ho — Longbow (A5)
];

/**
 * Alpha 5 book text per named Relic: name (only when it differs from the pack's), lore, Value in gold (0 = the
 * book lists none), material from the lore, Charges (uses, pips), Power lines [name, text] in book order.
 */
const VULN = ['Curse of Vulnerability (Armor)', 'Wearers are immediately Bound and cursed (p. 99). Instead of granting Armor, it increases damage taken by the "bonus". Attempts to identify it reveal it as Relic Armor with the inverse Armor Bonus Power.'];
const TEXT = {
  MgosRX6hC1yuPgk2: { lore: 'Fabled Relic Longsword (Silver)', value: 28250, metal: 'silver', lines: [
    ['(+2) Weapon', '+2 bonus to its damage die.'],
    ["Evil's Bane", 'Deals an extra Weapon damage die to Hellspawn and Undead.'],
    ['Smite', 'Its attacks count as Silvered and hit Targets are Burning (Cd4, ignores Immune).'],
  ] },
  qhUZvjK6L4600nPC: { lore: 'Fabled Relic Greatsword (Bound)', value: 25000, lines: [
    ['(+3) Weapon', 'Damage die has a +3 bonus.'],
    ['Blasting', "Can attack as an arc of energy at a Near Target. The Target is then illuminated for the Round. During that time, it can't benefit from being Invisible, and reverts to its normal form if it was shapeshifted."],
    ['Moonlit', 'Sheds Moonlight out to Near.'],
  ] },
  GIAEgPK6cZ78NpGj: { lore: 'Fabled Relic Greatsword (Bound)', value: 0, lines: [
    ['(+3) Weapon', '+3 bonus to its damage die.'],
    ['Haste (1/Day)', "For 1 Minute, the Bound Being's Speed is doubled, they have Favor on Reflex Saves, and they can take another Action each Round."],
    ['Lifesteal', 'Killing a foe with it heals the Bound Being for 4 (d8) HP. If the slain foe is an Artificial or Undead, it instead deals 4 (d8) damage to the Bound Being.'],
    ['Resolve', 'The Bound Being is Immune to Charmed and Frightened.'],
    ['Sense Life', 'The Bound Being can perceive any living Beings within Far.'],
    ['Soul Eater', "Those killed by it can't be resurrected except by a granted wish."],
  ] },
  RHXLOdGw4z6eFutu: { lore: 'Fabled Relic Dagger', value: 55000, lines: [
    ['(+3) Weapon', '+3 bonus to its damage die.'],
    ['Vorpal', 'Beheads Targets on a Crit.'],
  ] },
  Q0SdZ5xpW08UvYbO: { lore: 'Relic Dagger (Bound)', value: 3000, lines: [
    ['Blinking', 'Bound Being can use their Action or skip their Move to teleport it within Far.'],
    ['Loyalty', 'Bound Being can will it to return to them (no Action).'],
  ] },
  Vr4uoSadN44XJtDC: { lore: 'Fabled Relic Warhammer (Bound)', value: 15000, lines: [
    ['(+3) Weapon', '+3 bonus to its damage die.'],
    ['Giants Bane', 'Deals an extra damage die to giants.'],
    ['Earth Shaker (1/Day)', 'An attack that causes Near foes to become Dazed (Cd4).'],
    ['Loyalty', 'The Bound Being can will it to return to them (no Action).'],
    ['Eye for Treasure', 'Senses Near gold and gems.'],
    ['Thrown Ace', 'Deals an extra damage die with Thrown attacks.'],
  ] },
  BExW3FHlifV9DyKs: { lore: 'Fabled Relic Trident (Bound)', value: 0, uses: 3, lines: [
    ['(+3) Weapon', '+3 bonus to its damage die.'],
    ['Aqua Lung', 'They can breathe water.'],
    ['Fish Command (3 Charges)', 'Target a Beast with a Swim Speed and spend 1 Charge to attempt to make an Influence Check; causing it be Charmed (1 Minute, you control it).'],
    ['Marine Ambassador', 'The Bound Being can speak with Beasts with a Swim Speed.'],
    ['Safe Space', "Activate or deactivate this Relic's barrier (Close Sphere; HP: 36). This barrier regains HP each Day, and ignores damage roll results, instead only taking 1 damage per die. The area within is safe, comfortable, and nothing can it or be affected by attacks or magic from outside it."],
    ['Visceral', "Crit attacks deal extra damage equal to (2 × the Target's HD)."],
    ['Warning', "You can't be surprised while conscious, and it awakens you if you are asleep if Enemies are within Near."],
  ] },
  '2AYiSZpv9zgjnxOy': { lore: 'Fabled Relic Chain Whip', value: 1600, lines: [
    ['(+1) Weapon', '+1 bonus to its damage die.'],
    ['Shocktongue', 'Its damage is Shock.'],
    ['Crack the Sky (1/Day)', "An attack that causes Near foes that aren't Immune to Shock to become Dazed (Cd4)."],
  ] },
  PX3TNLD71AFsPMvd: { lore: 'Fabled Relic Revolver', value: 5000, lines: [
    ['(+2) Weapon', '+2 bonus to its damage die.'],
    ['Silvering', 'Attacks with it count as Silvered.'],
    ['Personality', 'Will only fire at Hostile foes.'],
  ] },
  v2Xt9X5XHIRTT6EU: { lore: 'Relic Light Crossbow (Bound)', value: 1350, lines: [
    ['Nightvision', 'The Bound Being has Darksight.'],
    ['Darkness II', 'Can take the Use Action to snuff non-magic Near Light for 1 Minute.'],
  ] },
  TYdCmq7MqhgtObbH: { lore: 'Relic Spear (Bound)', value: 0, lines: [
    ["Warlord's Resolve", 'While planted in the ground, Near Allies have a +1 bonus to Armor, and Favor on Saves against Frightened.'],
    ['Loyalty', 'The Bound Being can will it to return to them (no Action).'],
    ['Glamour', "It never gets dirty and can change to a design of the Bound Being's choice."],
  ] },
  SZ8vnzEgZjDKJPFO: { lore: 'Relic Standard Shield (Bound)', value: 1000, lines: [
    ['(+1) Weapon', '+1 bonus to its damage die.'],
    ['Loyalty', 'The Bound Being can will it to return to them (no Action).'],
  ] },
  yE1P5c3HDzmCBmKH: { name: 'Magistaff', lore: 'Relic Staff (Bound)', value: 15000,
    casting: { store: 'ritual', die: 'd4' }, castLabel: 'Ritual Cast', lines: [
    ['Ritual Cast', 'A Ritual can be conducted with it by a Being meditating on the casting of a Spell they know and could successfully Cast. Their Mana Max is reduced by the casting cost, and is only restored after the Bond to this Relic ends. The Bound wielder can Cast that casting with this Relic Equipped, making the Check and Difficulty of the Being who meditated during the Ritual, then rolling (Cd4) to determine if this Power is depleted. The staff regains this Power after 1 Day.'],
  ] },
  BVY2dIGUFzOSEC7z: { lore: 'Relic Medium Armor (Mythral)', value: 2100, lines: [
    ['(+1) Armor', '+1 bonus to Armor.'],
  ] },
  veE33OqrWbIToKU2: { lore: 'Relic Light Armor', value: 1150, lines: [
    ['(+1) Armor', '+1 bonus to Armor.'],
    ['Infinite ((+1) Dagger)', 'The feathers it creates attack as (+1) Daggers, becoming mundane feathers after the attack and growing back instantly.'],
  ] },
  FAOtcfKozVYLxXVo: { lore: 'Cursed Relic Armor (Bound)', value: 150, lines: [VULN] },
  Q7Ym1DivfmQPID03: { lore: 'Cursed Relic Armor (Bound)', value: 600, lines: [VULN] },
  Y8ogD7RYQqqvt7Iy: { lore: 'Cursed Relic Armor (Bound)', value: 2400, lines: [VULN] },
  a5LuckBlade00001: { name: 'Luck Blade', lore: 'Fabled Longsword (Bound)', value: 3000100, uses: 3, lines: [
    ['(+1) Weapon', '+1 bonus to its damage die.'],
    ['Wish (3 Charges)', 'It can grant 3 wishes.'],
  ] },
  a5TallyHo0000001: { name: 'Tally-Ho', lore: 'Fabled Relic Longbow (Bound)', value: 1750, lines: [
    ['(+2) Weapon', '+2 bonus to its damage die.'],
    ['Hunt (1/Day)', 'Declare its Target as its prey for 1 Week or until the prey dies. While the prey lives, the Bound Being has Favor to attack it and Hinder on attacks they make with other Weapons.'],
    ['Lethality', 'Favored attacks with it add Favor to damage.'],
  ] },
};
const escapeHtml = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const linesHtml = (lines) => lines.map(([n, t]) => '<p><strong>' + escapeHtml(n) + ':</strong> ' + escapeHtml(t) + '</p>').join('');

// ------------------------------------------------------------------ power item fixes
const FX_STATS = { coreVersion: '14.361', systemId: 'vagabond', systemVersion: '6.7.0' };
function effectDoc(parentKeyPath, id, { name, img = 'icons/svg/aura.svg', changes, applicationMode, relicBoost = null, relicSource = null, description = '' }) {
  return {
    name, img, _id: id, type: 'base',
    system: { changes },
    disabled: false,
    duration: { value: null, units: 'seconds', expiry: null, expired: false },
    description, tint: '#ffffff',
    transfer: applicationMode !== 'self',
    statuses: [], sort: 0,
    flags: { vagabond: { applicationMode, ...(relicBoost ? { relicBoost } : {}), ...(relicSource ? { relicSource } : {}) } },
    _stats: clone(FX_STATS),
    start: null, showIcon: 1, folder: null,
    _key: `${parentKeyPath}.${id}`,
  };
}

{ // Senses - Nightvision: "Grants Darksight"
  const entry = relics.get(POWER.nightvision);
  if (!entry.doc.effects.some(e => e.system?.changes?.some(c => c.key === 'system.senses'))) {
    entry.doc.effects.push(effectDoc(`!items.effects!${entry.doc._id}`, makeId(`${entry.doc._id}|darksight`),
      { name: 'Darksight', changes: [{ key: 'system.senses', value: 'darksight', priority: null, type: 'add' }], applicationMode: 'when-equipped' }));
    save(entry);
  }
}
for (const [n, key] of [[1, 'vulnerability1'], [2, 'vulnerability2'], [3, 'vulnerability3']]) { // A5: "-N Armor, overriding other Armor"
  const entry = relics.get(POWER[key]);
  const doc = entry.doc;
  doc.system.description = `<p>-${n} Armor, overriding other Armor.</p>`;
  const penalty = doc.effects.find(e => e.system?.changes?.some(c => c.key === 'system.armorBonus' || c.key === 'system.armorOverride'));
  if (penalty) {
    penalty.name = `Vulnerability: Armor -${n}`;
    penalty.description = '';
    penalty.system.changes = [{ key: 'system.armorOverride', value: -n, priority: null, type: 'add' }];
  }
  if (!doc.effects.some(e => e.flags?.vagabond?.applicationMode === 'self')) {
    doc.effects.push(effectDoc(`!items.effects!${doc._id}`, makeId(`${doc._id}|noArmor`), {
      name: 'Vulnerability: no Armor',
      changes: [{ key: 'system.armorRating', value: 0, priority: null, type: 'override' }],
      applicationMode: 'self',
    }));
  }
  save(entry);
}

// ------------------------------------------------------------------ build

/**
 * Effects of one book Power on the item itself: the pack Power's effects (changes copied) + `extra`, named after the
 * book Power (`keepNames`: the pack effects' names). Weapon: `system.universalWeapon*` when-equipped → On Use Only
 * (only that weapon's attacks, like `RelicHelper.syncHostEffects`). `curse` effects are flagged for `RelicDisguise`.
 */
function powerEffects(host, index, keyPath, isWeapon, { name, text, power, extra = [], noPowerChanges = false, curse = false, keepNames = false }) {
  const src = power ? relics.get(POWER[power])?.doc : null;
  if (power && !src) throw new Error(`Missing power ${power}`);
  const groups = [
    ...(noPowerChanges ? [] : (src?.effects ?? []).filter(e => e.system?.changes?.some(c => c.key)).map(e => ({
      name: keepNames ? e.name : name,
      applicationMode: e.flags?.vagabond?.applicationMode ?? 'permanent',
      relicBoost: e.flags?.vagabond?.relicBoost ?? null,
      changes: clone(e.system.changes.filter(c => c.key)),
    }))),
    ...extra.map(e => ({ relicBoost: null, ...clone(e), name: e.name ?? name })),
  ];
  const out = [];
  groups.forEach((g, gi) => {
    const scoped = isWeapon && g.applicationMode === 'when-equipped'
      ? g.changes.filter(c => /^system\.universalWeapon/.test(c.key ?? '')) : [];
    const rest = g.changes.filter(c => !scoped.includes(c));
    const make = (changes, applicationMode, tag) => {
      const fx = effectDoc(keyPath, makeId(`${host._id}|own|${index}|${gi}|${tag}`), {
        name: g.name, img: src?.img ?? AD_HOC_IMG, changes: clone(changes), applicationMode,
        relicBoost: g.relicBoost, description: '', // the Power line lives in the item description
      });
      if (curse) fx.flags.vagabond.curse = true;
      out.push(fx);
    };
    if (scoped.length) make(scoped, 'on-use', 'scoped');
    if (rest.length || !scoped.length) make(rest, g.applicationMode, 'rest');
  });
  return out;
}

/**
 * Book (Armor of Vulnerability): identifying it "only reveals it to be a Relic Armor with the opposite 'plus.'"
 * Same shape and English text as `ItemDisguise.disguise` / `generate` (helpers/item-disguise.mjs).
 */
const BONUS_ART = 'icons/magic/control/buff-flight-wings-runes-purple.webp';
function disguise(doc, { base, plus }) {
  const sys = doc.system;
  const shown = {
    name: `${base} (+${plus})`,
    img: doc.img,
    description: `<p>Relic ${base} with the following Power:</p><ul><li><strong>(+${plus}) Armor:</strong> +${plus} bonus to Armor.</li></ul>`,
    lore: `Relic ${base}`,
  };
  const fxShown = { name: `(+${plus}) Armor`, img: BONUS_ART, description: `<p>+${plus} bonus to Armor.</p>` };
  const curseFx = doc.effects.filter(e => e.flags?.vagabond?.curse);
  sys.disguise = {
    active: true,
    truth: {
      name: doc.name, img: doc.img, description: sys.description, lore: sys.lore,
      effects: Object.fromEntries(curseFx.map(e => [e._id, { name: e.name, img: e.img, description: e.description }])),
    },
    shown: { ...shown, effects: Object.fromEntries(curseFx.map(e => [e._id, fxShown])) }, // also what a reveal would store
  };
  for (const e of curseFx) Object.assign(e, fxShown);
  sys.description = shown.description;
  sys.lore = shown.lore;
}

const report = [];
const converted = new Map(); // relic id → converted doc
for (const spec of NAMED) {
  const entry = relics.get(spec.id);
  const doc = entry.doc;
  const base = spec.base.pack.get(spec.base.id)?.doc;
  if (!base) throw new Error(`Missing base ${spec.base.id} for ${doc.name}`);
  const old = doc.system;
  const wasDisguised = old.disguise?.active || old.relic?.disguised;
  if (wasDisguised) { // re-run on a disguised item: start from its true identity
    const truth = old.disguise?.active ? old.disguise.truth : old.relic.trueIdentity;
    doc.name = truth.name;
    old.description = truth.description;
    old.lore = truth.lore;
  }
  const book = TEXT[spec.id];
  if (!book) throw new Error(`No A5 text for ${spec.id} (${doc.name})`);
  if (book.name) doc.name = book.name;
  const metal = book.metal ?? spec.metal ?? base.system.metal ?? 'none';
  const multiplier = METAL_MULTIPLIER[metal] ?? 1;
  // Book price (A5 Value) through the material multiplier: the item's final cost is the book's
  const bookCopper = book.value * RATES.gold;
  const lore = book.lore;
  const isWeaponHost = base.system.equipmentType === 'weapon';

  const system = clone(base.system);
  delete system.itemFx;
  Object.assign(system, {
    description: linesHtml(book.lines),
    lore,
    ...(book.casting ? {
      casting: book.casting,
      macro: { enabled: true, uuid: '', command: 'system:relic.cast', label: book.castLabel, runAsGM: false },
    } : {}),
    ...(book.uses ? { uses: { max: book.uses, value: book.uses } } : {}),
    baseCost: fromCopper(Math.round(bookCopper / multiplier)),
    metal,
    quantity: 1,
    equipped: false,
    equipmentState: 'unequipped',
    locked: true,
  });

  const keyPath = `!items.effects!${doc._id}`;
  const powerSpecs = spec.powers ?? book.lines.map(([name, text]) => ({ name, text, ...(POWER_MAP[name] ?? {}) }));
  const automated = [], manual = [];
  const powerFx = powerSpecs.flatMap((p, i) => {
    const fx = (p.power || p.extra) ? powerEffects(doc, i, keyPath, isWeaponHost, p) : [];
    (fx.length ? automated : manual).push(p.name);
    return fx;
  });
  const cursed = powerSpecs.some(p => p.curse);
  system.relic = {
    ...(base.system.relic ?? {}),
    powers: [],
    fabled: /\bFabled\b/.test(lore),
    requiresBond: /\(Bound\)/.test(lore) || cursed,
    boundTo: '',
    cursed,
    consumable: false,
    sockets: [],
    isRelic: true,
    slots: 0,
  };
  system.disguise = { active: false, shown: {}, truth: {} };
  doc.system = system;
  doc.img = spec.img;

  // Base item's own effects (Keen / Vicious On Use Only…) + the Powers' effects
  const own = (base.effects ?? []).filter(e => e.system?.changes?.some(c => c.key)).map(e => ({
    ...clone(e), origin: `Compendium.vagabond.relics.Item.${doc._id}`, _key: `${keyPath}.${e._id}`,
  }));
  doc.effects = [...own, ...powerFx];
  if (spec.disguise) {
    disguise(doc, spec.disguise);
    doc.name = doc.system.disguise.shown.name;
  }
  doc._stats = { ...doc._stats, ...FX_STATS };
  save(entry);
  converted.set(doc._id, doc);
  report.push(`${doc.name} ← ${base.name}${metal !== 'none' ? ` (${metal})` : ''}: ${automated.join(', ') || '-'}`
    + `${manual.length ? ` | text only: ${manual.join(', ')}` : ''}`
    + `${system.relic.fabled ? ' [Fabled]' : ''}${system.relic.requiresBond ? ' [Bond]' : ''}${cursed ? ' [Cursed]' : ''}`
    + ` · ${fromCopper(bookCopper).gold}g · ${doc.effects.length} effects`);
}

// ------------------------------------------------------------------ stores pack: embedded copies
const stores = loadDir('stores');
for (const entry of stores.values()) {
  let changed = false;
  for (const item of entry.doc.items ?? []) {
    const sourceId = String(item._stats?.compendiumSource ?? item.flags?.core?.sourceId ?? '').split('.').pop();
    const doc = converted.get(sourceId);
    if (!doc) continue;
    const keyPath = `!actors.items.effects!${entry.doc._id}.${item._id}`;
    item.name = doc.name;
    item.img = doc.img;
    item.system = { ...clone(doc.system), gridPosition: item.system?.gridPosition, containerId: item.system?.containerId ?? null };
    if (item.system.gridPosition === undefined) delete item.system.gridPosition;
    item.effects = doc.effects.map(e => ({ ...clone(e), _key: `${keyPath}.${e._id}` }));
    changed = true;
    report.push(`  store ${entry.doc.name}: ${item.name}`);
  }
  if (changed) save(entry);
}

console.log(report.join('\n'));
if (REPORT) console.log('\n(--report: nothing written)');
