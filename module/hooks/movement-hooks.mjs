import { MoveRangeOverlay } from '../canvas/move-range-overlay.mjs';
import { MovementBudget } from '../helpers/movement-budget.mjs';
import { isActiveGM } from '../helpers/gm-relay.mjs';
import { RushHelper } from '../helpers/rush-helper.mjs';

/**
 * Move / Range overlay wiring: canvas lifecycle, what makes an overlay stale (token moves, walls / regions,
 * actor and item changes, Combat turn, vision), the hold-to-show keybindings (registered from `init`), and
 * weapon / NPC action hover on sheets / HUDs (Range of that weapon or action), and the movement budget: a token's
 * Turn starting resets its spent Move (active GM), history / Scene mode changes redraw what is left and the GM's
 * Movement scene tools. Rush Action (RushHelper): ends with every Combat turn change / start / end, token HUD
 * button, unbound keybinding. Hooks are sync; refreshes are debounced inside MoveRangeOverlay.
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
  // Rush Action for the controlled tokens (else the user's character); unbound by default
  game.keybindings.register('vagabond', 'toggleRush', {
    name: 'VAGABOND.Keybindings.toggleRush.name',
    hint: 'VAGABOND.Keybindings.toggleRush.hint',
    editable: [],
    onDown: () => {
      const actors = RushHelper.targetActors();
      if (!actors.length) return false;
      Promise.all(actors.map((a) => RushHelper.toggle(a))).catch((err) => console.error('Vagabond | Rush failed', err));
      return true;
    },
    restricted: false,
  });
}

/** Token HUD: Rush Action button (left column) for characters / NPCs the user owns. */
function addRushTokenHudButton(hud, html) {
  const actor = hud.object?.actor;
  if (!actor?.isOwner || !['character', 'npc'].includes(actor.type)) return;
  const col = html.querySelector('.col.left');
  if (!col) return;
  const info = RushHelper.info(actor);
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.classList.add('control-icon', 'vagabond-rush-toggle');
  btn.classList.toggle('active', info.active);
  btn.disabled = !info.canToggle;
  const tip = info.blocked ? info.tip
    : game.i18n.format(info.active ? 'VAGABOND.Rush.Active' : 'VAGABOND.Rush.Take', { feet: info.feet });
  btn.dataset.tooltip = `${game.i18n.localize('VAGABOND.Rush.Name')}: ${tip}`;
  btn.innerHTML = '<i class="fa-solid fa-person-running"></i>';
  btn.addEventListener('click', async (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    await RushHelper.toggle(actor);
    hud.render();
  });
  col.appendChild(btn);
}

/**
 * Skip-your-Move buttons dim once the Turn's Move is used (`MovementBudget.moveState`). Moving a token or a
 * Turn / Combat change flips that without touching the actor, so re-render its sheet and tell the HUDs
 * (`vagabond.moveStateChanged`) when the state actually changes.
 */
const lastMoveUsed = new WeakMap();
function syncMoveState(actor) {
  if (!actor?.isOwner) return;
  const used = MovementBudget.moveState(actor)?.used ?? null;
  if (lastMoveUsed.get(actor) === used) return;
  const first = !lastMoveUsed.has(actor);
  lastMoveUsed.set(actor, used);
  if (first && !used) return;
  actor.render(); // open apps of the actor only (never builds a sheet)
  Hooks.callAll('vagabond.moveStateChanged', actor);
}
const syncCombatMoveState = foundry.utils.debounce((combat) => {
  for (const c of combat?.combatants ?? []) syncMoveState(c.actor);
}, 150);

export function registerMovementHooks() {
  Hooks.on('canvasReady', () => MoveRangeOverlay.onCanvasReady());
  Hooks.on('renderTokenHUD', addRushTokenHudButton);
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

  // Movement budget (MovementBudget): Speed per Turn -> the token whose Turn starts moves fresh. Popcorn turns
  // go turn -> null -> any index, so a new non-null turn is a new Turn (VagabondCombat skips the core clear).
  // Rush / a skipped Move last one Turn: any turn change (null included: the Turn ended) or new round ends every
  // combatant's.
  Hooks.on('updateCombat', (combat, changes) => {
    if (!('turn' in changes || 'round' in changes) || !combat.started || !isActiveGM()) return;
    (async () => {
      await MovementBudget.endCombatTurn(combat);
      if ('turn' in changes && changes.turn !== null) await MovementBudget.resetCombatant(combat.combatant);
    })().catch((err) => console.error('Vagabond | Movement reset failed', err));
  });
  for (const hook of ['combatStart', 'deleteCombat']) {
    Hooks.on(hook, (combat) => {
      if (isActiveGM()) MovementBudget.endCombatTurn(combat).catch((err) => console.error('Vagabond | Turn end failed', err));
    });
  }
  // Spent movement changed (recorded or cleared): redraw what is left
  Hooks.on('vagabond.movementRecorded', (doc) => {
    if (doc.parent?.id === canvas.scene?.id) MoveRangeOverlay.refreshSoon();
    syncMoveState(doc.actor);
  });
  for (const hook of ['combatStart', 'updateCombat', 'deleteCombat']) Hooks.on(hook, (combat) => syncCombatMoveState(combat));
  // Auto mode follows Combat; the GM's Movement tools show the resolved mode
  const refreshControls = foundry.utils.debounce(() => { if (game.user.isGM) ui.controls?.render({ reset: true }); }, 100);
  for (const hook of ['combatStart', 'deleteCombat', 'createCombatant', 'deleteCombatant']) Hooks.on(hook, refreshControls);
  Hooks.on('updateCombat', (_combat, changes) => { if ('round' in changes || 'active' in changes) refreshControls(); });
  Hooks.on('updateScene', (scene, changes) => {
    if (scene.id !== canvas.scene?.id) return;
    if (foundry.utils.hasProperty(changes, 'flags.vagabond.movementMode') || foundry.utils.hasProperty(changes, 'grid.units')) {
      MoveRangeOverlay.refreshSoon();
      refreshControls();
    }
  });
  Hooks.on('canvasReady', refreshControls);

  // Tokens coming into / out of sight change what the overlay key and Current Turn may show
  Hooks.on('sightRefresh', () => MoveRangeOverlay.refreshSoon());

  // User color changes recolor that player's overlays
  Hooks.on('updateUser', (_user, changes) => { if ('color' in changes || 'character' in changes) MoveRangeOverlay.refreshSoon(); });
}
