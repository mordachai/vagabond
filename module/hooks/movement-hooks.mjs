import { MoveRangeOverlay } from '../canvas/move-range-overlay.mjs';

/**
 * Move / Range overlay wiring: canvas lifecycle, what makes an overlay stale (token moves, walls / regions,
 * actor and item changes, Combat turn, vision), the hold-to-show keybindings (registered from `init`), and
 * weapon / NPC action hover on sheets / HUDs (Range of that weapon or action). Hooks are sync; refreshes are debounced inside
 * MoveRangeOverlay.
 */

/**
 * Weapon elements that show their Range on hover: character sheet Hands rows, character HUD hand slots and
 * quick slots (worn weapons like Breath Attack live there), inventory cards (sheet + HUD). Each carries
 * `data-item-id` inside an actor sheet / HUD application; non-weapon items are ignored.
 */
const WEAPON_HOVER_SELECTOR = [
  '.equipped-item[data-item-id]',
  '.vh-pc-weapon.filled[data-item-id]',
  '.vh-slot.filled[data-item-id]',
  '.inventory-card[data-item-id]',
].join(', ');

/** NPC action rows that show their Range on hover: NPC sheet (view row, edit header) and NPC HUD action chips. */
const NPC_ACTION_HOVER_SELECTOR = [
  '.npc-action-view[data-action-index]',
  '.npc-action-edit[data-action-index] > .action-edit-header',
  '.vh-chip--action .vh-chip-main[data-index]',
].join(', ');

const HOVER_SELECTOR = `${WEAPON_HOVER_SELECTOR}, ${NPC_ACTION_HOVER_SELECTOR}`;

/** Actor of the sheet / HUD an element sits in. */
function actorFromElement(el) {
  // Nearest ancestor that is a registered ApplicationV2 (frameless HUDs have no `.application` class)
  let app = null;
  for (let n = el; n && !app; n = n.parentElement) if (n.id) app = foundry.applications.instances.get(n.id) ?? null;
  return app?.actor ?? (app?.document?.documentName === 'Actor' ? app.document : null);
}

/** Weapon item behind a hovered element, or null. */
function weaponFromElement(el) {
  const item = actorFromElement(el)?.items?.get(el.dataset.itemId);
  return item?.type === 'equipment' && item.system?.equipmentType === 'weapon' ? item : null;
}

/** Show the Range of the hovered weapon / NPC action (null clears). */
function hoverElement(el) {
  if (!el) { MoveRangeOverlay.clearHover(); return; }
  if (el.matches(NPC_ACTION_HOVER_SELECTOR)) {
    const actor = actorFromElement(el);
    const index = Number(el.closest('[data-action-index]')?.dataset.actionIndex ?? el.dataset.index);
    if (actor?.type === 'npc' && Number.isInteger(index)) MoveRangeOverlay.hoverNpcAction(actor, index);
    else MoveRangeOverlay.clearHover();
    return;
  }
  MoveRangeOverlay.hoverWeapon(weaponFromElement(el));
}

function registerWeaponHover() {
  let current = null;
  document.addEventListener('pointerover', (event) => {
    const el = event.target?.closest?.(HOVER_SELECTOR) ?? null;
    if (el === current) return;
    current = el;
    hoverElement(el);
  });
  document.addEventListener('pointerout', (event) => {
    if (!current) return;
    const to = event.relatedTarget?.closest?.(HOVER_SELECTOR) ?? null;
    if (to === current) return;
    current = null;
    MoveRangeOverlay.clearHover();
  });
}
export function registerMovementKeybindings() {
  // One hold key: over a canvas token = its Move, over a weapon on a sheet / HUD = that weapon's Range
  game.keybindings.register('vagabond', 'moveRangeOverlayHold', {
    name: 'VAGABOND.Keybindings.moveRangeOverlayHold.name',
    hint: 'VAGABOND.Keybindings.moveRangeOverlayHold.hint',
    editable: [{ key: 'KeyH' }],
    onDown: () => { MoveRangeOverlay.hold(); return true; },
    onUp: () => { MoveRangeOverlay.release(); return true; },
    restricted: false,
  });
}

export function registerMovementHooks() {
  Hooks.on('canvasReady', () => MoveRangeOverlay.onCanvasReady());
  Hooks.on('canvasTearDown', () => MoveRangeOverlay.onTearDown());

  // A held key whose keyup never arrives (window lost focus) must not leave overlays stuck on
  Hooks.once('ready', () => {
    window.addEventListener('blur', () => MoveRangeOverlay.release());
    registerWeaponHover();
  });

  const MOVE_KEYS = ['x', 'y', 'elevation', 'width', 'height', 'level', 'hidden', 'movementAction'];
  Hooks.on('updateToken', (doc, changes) => {
    if (doc.parent?.id !== canvas.scene?.id) return;
    if (!MOVE_KEYS.some((k) => k in changes)) return;
    // Redraw where the token ends up, once its movement animation is done
    const anim = doc.object?.movementAnimationPromise;
    if (anim) anim.then(() => MoveRangeOverlay.refreshSoon()); else MoveRangeOverlay.refreshSoon();
  });
  for (const hook of ['createToken', 'deleteToken', 'controlToken']) Hooks.on(hook, () => MoveRangeOverlay.refreshSoon());
  Hooks.on('hoverToken', (token, hovered) => MoveRangeOverlay.hoverToken(token, hovered));
  Hooks.on('canvasPan', () => MoveRangeOverlay.onZoom());

  for (const doc of ['Wall', 'Region', 'RegionBehavior']) {
    for (const op of ['create', 'update', 'delete']) Hooks.on(`${op}${doc}`, () => MoveRangeOverlay.sceneChanged());
  }

  // Speed, Rush eligibility (Fatigue, Prone, Slots) and weapons come from the actor
  Hooks.on('updateActor', () => MoveRangeOverlay.refreshSoon());
  for (const doc of ['Item', 'ActiveEffect']) {
    for (const op of ['create', 'update', 'delete']) Hooks.on(`${op}${doc}`, () => MoveRangeOverlay.refreshSoon());
  }

  for (const hook of ['combatStart', 'updateCombat', 'deleteCombat']) Hooks.on(hook, () => MoveRangeOverlay.refreshSoon());

  // Tokens coming into / out of sight change what the overlay key and Current Turn may show
  Hooks.on('sightRefresh', () => MoveRangeOverlay.refreshSoon());

  // User color changes recolor that player's overlays
  Hooks.on('updateUser', (_user, changes) => { if ('color' in changes || 'character' in changes) MoveRangeOverlay.refreshSoon(); });
}
