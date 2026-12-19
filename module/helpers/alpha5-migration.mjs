import { sourceDocId } from './source-id.mjs';
import { FocusLink } from './focus-link.mjs';
import { VagabondChatCard } from './chat-card.mjs';

/**
 * Alpha 5 world migration (one `MIGRATIONS` entry, `system-migration.mjs`): what PackSync can't do, because it
 * updates copies but never deletes or grants anything. Runs before PackSync; safe to run again.
 *
 * - Perks / Spells the book removed are deleted from every actor and the Items directory. The player picks new
 *   ones by hand (user ruling: no automatic replacement): a card whispered to the owner + GMs says what is owed.
 * - Barbarian: Wrath grants Limit Break instead of Interceptor, so that swap is automatic.
 * - Exalt: its effect is deleted from every actor; "Holy Diver: Exalt" from Revelator class copies.
 * - Relics: Loyalty Shield's old Armor effect; Curse of Vulnerability attached to items (`relic.powers[]` snapshots,
 *   skipped by PackSync) lowers Armor through `armorOverride` now.
 * - Build Guide plans stored on characters (Level Up suggestions) follow the new guides.
 *
 * Documents are matched by compendium source id only: something without one is the GM's own and stays (copies from
 * Character Builders before 6.9.0 had none; `PackSync.stampSources` gives them theirs before the migrations run).
 */

const REMOVED_PERKS = new Set([
  'SoMDviAp6pOFjJMk', // Check Hook
  '3n2DoBWhgEXIGJTL', // Chicanery
  'xXQvKOlRtCsc0oLq', // Guardian Angel
  'XHMK2NVz58trGLKR', // Infesting Burst
  'i8ipAygu2JALmYKI', // Interceptor
  'b5Asi0XnmAWm2lTH', // Mage Slayer
]);
const REMOVED_SPELLS = new Set([
  'E2B43fRes5XOet6V', // Control
  'lSVkxtOolrInid6w', // Exalt
  'fz3TUK8XlrLpG4eo', // Morph
]);
const INTERCEPTOR = 'i8ipAygu2JALmYKI';
const LIMIT_BREAK = 'mbB4v9dJGRQTlanN';
const BARBARIAN = 'qONUTXY8GwqSEoDw';
const REVELATOR = 'yZzChIB5YwQBSOeA';
const HOLY_DIVER_EXALT = { id: 'holyDiverExalt01', key: 'revelator.holyDiver.exalt' };
const EXALTED_EFFECT = 'CeoreuhLLhpCECDp';
const LOYALTY_SHIELD = { item: 'SZ8vnzEgZjDKJPFO', effect: 'ww3FgmZqiU6gzF17' };
const VULNERABILITY = new Set(['w1QVBTfd6rVQ3fYO', 'FGjs5e35APaRZk26', 'Bmc8f4BDLTCXYHIV']); // Curse -1 / -2 / -3
/** Alpha 5 has one Magistaff (the old Rare one): these copies stay as they are, the GM is told where they are. */
const OLD_MAGISTAFFS = new Set(['YyyuCEq9Jh38PPne', '2r0PVv2JDxvmFA0f']); // Common, Legendary

const L = (key, data) => (data ? game.i18n.format(`VAGABOND.Migration.Alpha5.${key}`, data) : game.i18n.localize(`VAGABOND.Migration.Alpha5.${key}`));
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ''));
const isRemoved = (item) => (item.type === 'perk' && REMOVED_PERKS.has(sourceDocId(item)))
  || (item.type === 'spell' && REMOVED_SPELLS.has(sourceDocId(item)));

export async function migrateAlpha5() {
  const limitBreak = await game.packs.get('vagabond.perks')?.getDocument(LIMIT_BREAK).catch(() => null);
  const curseNames = await vulnerabilityNames();
  const guides = await guidePlans();
  const summary = { actors: [], items: [], magistaffs: [] };

  // World actors first: unlinked tokens inherit their changes
  const actors = [...game.actors];
  for (const scene of game.scenes) {
    for (const t of scene.tokens) if (!t.actorLink && t.actor) actors.push(t.actor);
  }
  for (const actor of actors) {
    await removeExalted(actor);
    if (await removeAbilities(actor, limitBreak)) summary.actors.push(actor.link);
    await refreshGuidePlan(actor, guides);
    for (const item of [...actor.items]) await migrateItem(item, curseNames, summary);
  }

  const gone = game.items.filter(isRemoved);
  summary.items.push(...gone.map(i => esc(i.name)));
  if (gone.length) await Item.implementation.deleteDocuments(gone.map(i => i.id));
  for (const item of [...game.items]) await migrateItem(item, curseNames, summary);

  await postSummary(summary);
}

// ── Perks and Spells ────────────────────────────────────────────────────────────────────────────────────────────

/** Delete the removed Perks / Spells of one actor, grant the Barbarian's Limit Break, tell the owner. */
async function removeAbilities(actor, limitBreak) {
  const gone = actor.items.filter(isRemoved);
  const isHero = actor.type === 'character';
  const isBarbarian = isHero && actor.items.some(i => i.type === 'class' && sourceDocId(i) === BARBARIAN);
  const needsLimitBreak = isBarbarian && !!limitBreak
    && !actor.items.some(i => i.type === 'perk' && sourceDocId(i) === LIMIT_BREAK);
  if (isBarbarian && !limitBreak) console.warn('Vagabond | Alpha 5: Limit Break not found in vagabond.perks, not granted');
  if (!gone.length && !needsLimitBreak) return false;

  // A Barbarian's Interceptor is always Wrath's (a Perk can't be owned twice). Swapped, so no pick is owed —
  // unless the hero already has Limit Break: then Wrath grants a duplicate = a different Perk (Ability Redundancy).
  const swapped = needsLimitBreak ? gone.find(i => sourceDocId(i) === INTERCEPTOR) : null;
  const owed = gone.filter(i => i !== swapped).map(i => ({ type: i.type, label: pickLabel(i) }));

  if (needsLimitBreak) {
    const data = game.items.fromCompendium(limitBreak);
    foundry.utils.setProperty(data, '_stats.compendiumSource', limitBreak.uuid);
    foundry.utils.setProperty(data, 'flags.vagabond.perkOrigin', { type: 'class' });
    await actor.createEmbeddedDocuments('Item', [data]);
  }
  if (gone.length) {
    const focused = actor.system.focus?.spellIds ?? [];
    for (const spell of gone.filter(i => focused.includes(i.id))) await FocusLink.setFocus(actor, spell.id, false);
    await actor.deleteEmbeddedDocuments('Item', gone.map(i => i.id));
  }
  if (isHero) await postNotice(actor, { owed, granted: needsLimitBreak ? limitBreak.name : null, swapped: swapped?.name });
  return true;
}

/** "Check Hook (Level 3)" */
function pickLabel(item) {
  const origin = item.flags?.vagabond?.perkOrigin;
  const from = origin?.type === 'level' ? game.i18n.format('VAGABOND.UI.Sections.perkOriginLevel', { level: origin.level })
    : origin?.type === 'class' ? game.i18n.localize('VAGABOND.UI.Sections.perkOriginClass')
    : origin?.type === 'ancestry' ? game.i18n.localize('VAGABOND.UI.Sections.perkOriginAncestry') : '';
  return `<strong>${esc(item.name)}</strong>${from ? ` (${esc(from)})` : ''}`;
}

/** Card for the hero's owners and the GMs: what was removed and which picks are owed. */
async function postNotice(actor, { owed, granted, swapped }) {
  const parts = [];
  for (const type of ['perk', 'spell']) {
    const list = owed.filter(o => o.type === type);
    if (!list.length) continue;
    parts.push(`<p>${L(type === 'perk' ? 'PerksRemoved' : 'SpellsRemoved', { count: list.length })}</p>`
      + `<ul>${list.map(o => `<li>${o.label}</li>`).join('')}</ul>`);
  }
  if (granted) parts.push(`<p>${swapped ? L('Swapped', { old: esc(swapped), new: esc(granted) }) : L('Granted', { new: esc(granted) })}</p>`);
  const card = new VagabondChatCard().setType('generic').setActor(actor)
    .setTitle(L('Title')).setSubtitle(actor.name).setDescription(parts.join(''));
  const owners = game.users.filter(u => !u.isGM && actor.testUserPermission(u, 'OWNER')).map(u => u.id);
  card.data.whisper = [...new Set([...gmIds(), ...owners])];
  await card.send();
}

const gmIds = () => game.users.filter(u => u.isGM).map(u => u.id);

/** One card for the GMs: whose sheets changed, what left the Items directory, where the old Magistaffs are. */
async function postSummary({ actors, items, magistaffs }) {
  const parts = [];
  if (actors.length) parts.push(`<p>${L('SummaryActors')} ${actors.join(', ')}</p>`);
  if (items.length) parts.push(`<p>${L('SummaryItems')} ${items.join(', ')}</p>`);
  if (magistaffs.length) parts.push(`<p>${L('SummaryMagistaffs')} ${magistaffs.join(', ')}</p>`);
  if (!parts.length) return;
  const card = new VagabondChatCard().setType('generic').setTitle(L('Title')).setDescription(parts.join(''));
  card.data.whisper = gmIds();
  await card.send();
}

/** Exalt is gone: delete its effect wherever it was left on an actor. */
async function removeExalted(actor) {
  const ids = actor.effects.filter(e => e.statuses.has('exalted')
    || e.flags?.vagabond?.canonicalId === 'exalted' || sourceDocId(e) === EXALTED_EFFECT).map(e => e.id);
  if (ids.length) await actor.deleteEmbeddedDocuments('ActiveEffect', ids);
}

// ── Items ───────────────────────────────────────────────────────────────────────────────────────────────────────

/** Effects of one Item (and of the items a container stores as plain data). */
async function migrateItem(item, curseNames, summary) {
  if (OLD_MAGISTAFFS.has(sourceDocId(item))) summary.magistaffs.push(item.link + (item.actor ? ` (${esc(item.actor.name)})` : ''));

  const before = item.toObject();
  const after = foundry.utils.deepClone(before);
  if (fixItemData(after, curseNames)) {
    const kept = new Set(after.effects.map(e => e._id));
    const removed = before.effects.filter(e => !kept.has(e._id)).map(e => e._id);
    const changed = after.effects.filter(e => !same(e, before.effects.find(b => b._id === e._id)))
      .map(e => ({ _id: e._id, name: e.name, 'system.changes': e.system.changes }));
    if (!same(before.system.relic?.powers, after.system.relic?.powers)) await item.update({ 'system.relic.powers': after.system.relic.powers });
    if (removed.length) await item.deleteEmbeddedDocuments('ActiveEffect', removed);
    if (changed.length) await item.updateEmbeddedDocuments('ActiveEffect', changed);
  }

  if (item.type === 'container') {
    const entries = foundry.utils.deepClone(item._source.system?.items ?? []);
    const fixed = entries.map(e => fixItemData(e, curseNames));
    if (fixed.some(Boolean)) await item.update({ 'system.items': entries });
  }
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const changesOf = (e) => e.system?.changes ?? e.changes ?? [];

/**
 * Fix plain item data in place.
 * @param {object} data        Item source data
 * @param {Map<string, string>} curseNames  Vulnerability power id → its effect's current name
 * @returns {boolean} changed
 */
export function fixItemData(data, curseNames = new Map()) {
  const source = sourceDocId(data);
  let changed = false;
  const drop = (test) => {
    const left = (data.effects ?? []).filter(e => !test(e));
    if (left.length !== (data.effects ?? []).length) { data.effects = left; changed = true; }
  };

  if (source === REVELATOR) {
    drop(e => e._id === HOLY_DIVER_EXALT.id || e.flags?.vagabond?.effectKey === HOLY_DIVER_EXALT.key);
  }
  if (source === LOYALTY_SHIELD.item) {
    drop(e => e._id === LOYALTY_SHIELD.effect || (!e.flags?.vagabond?.relicSource && changesOf(e).length === 1
      && changesOf(e)[0].key === 'system.armorBonus' && Number(changesOf(e)[0].value) === 1));
  }

  // Attached Curse of Vulnerability: the snapshot, the item it gives back when removed, and the host's own effect
  for (const power of data.system?.relic?.powers ?? []) {
    const id = [String(power.sourceUuid ?? '').split('.').pop(), sourceDocId(power.itemData)].find(i => VULNERABILITY.has(i));
    if (!id) continue;
    const name = curseNames.get(id);
    const disguised = !!data.system.disguise?.active; // its effects show the disguise's name
    const hostEffects = (data.effects ?? []).filter(e => e.flags?.vagabond?.relicSource?.id === power.id);
    for (const [list, rename] of [[power.changes ?? [], true], [power.itemData?.effects ?? [], true], [hostEffects, !disguised]]) {
      for (const effect of list) {
        const minus = changesOf(effect).filter(c => c.key === 'system.armorBonus' && Number(c.value) < 0);
        if (!minus.length) continue;
        for (const c of minus) c.key = 'system.armorOverride';
        if (name && rename) effect.name = name;
        changed = true;
      }
    }
  }
  return changed;
}

/** Current names of the Vulnerability effects, from the relics pack (translated when the world is). */
async function vulnerabilityNames() {
  const names = new Map();
  for (const id of VULNERABILITY) {
    const doc = await game.packs.get('vagabond.relics')?.getDocument(id).catch(() => null);
    const effect = doc?.effects.find(e => changesOf(e).some(c => c.key === 'system.armorOverride'));
    if (effect) names.set(id, effect.name);
  }
  return names;
}

// ── Build Guides ────────────────────────────────────────────────────────────────────────────────────────────────

/** Plans of the Build Guides pack by guide title (the book's title, never translated). */
async function guidePlans() {
  const plans = new Map();
  const index = await game.packs.get('vagabond.build-guides')?.getIndex({ fields: ['flags.vagabond.buildGuide'] });
  for (const entry of index ?? []) {
    const plan = entry.flags?.vagabond?.buildGuide;
    if (plan?.title) plans.set(plan.title, plan);
  }
  return plans;
}

/** The plan a hero keeps from its guide is the book's data, not the player's: replace it with the new one. */
async function refreshGuidePlan(actor, plans) {
  const plan = actor.flags?.vagabond?.buildGuide;
  const fresh = plan?.title ? plans.get(plan.title) : null;
  if (!fresh || same(plan, fresh)) return;
  await actor.update({ 'flags.vagabond.buildGuide': foundry.utils.deepClone(fresh) });
}
