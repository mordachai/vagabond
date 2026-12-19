import { CountdownDice } from '../documents/countdown-dice.mjs';
import { CountdownDiceConfig } from '../applications/countdown-dice-config.mjs';
import { GMRelay } from '../helpers/gm-relay.mjs';
import { StatusHelper } from '../helpers/status-helper.mjs';
import { VagabondChatCard } from '../helpers/chat-card.mjs';
import { NoticeChatCards } from '../helpers/notice-chat-cards.mjs';

/**
 * UI Overlay for rendering countdown dice on the canvas
 */
export class CountdownDiceOverlay {
  constructor() {
    this.container = null;
    this.sidebarObserver = null;
    this.pendingDeletions = new Map(); // Track pending deletion timeouts
    this.diceElements = new Map(); // Track dice elements by ID
    this._drawPending = false;
    this._drawQueued = false;
  }

  /**
   * Initialize the overlay container
   */
  initialize() {
    // Create fixed container
    this.container = document.createElement('div');
    this.container.id = 'countdown-dice-overlay';
    this.container.className = 'countdown-dice-overlay';
    this.container.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      width: 100vw;
      height: 100vh;
      pointer-events: none;
      z-index: 100;
    `;

    document.body.appendChild(this.container);

    // Watch for sidebar changes
    this._setupSidebarObserver();
  }

  /**
   * Setup observer to watch for sidebar expansion/collapse
   */
  _setupSidebarObserver() {
    // Watch for changes to the sidebar-content element
    const observer = new MutationObserver(() => {
      this._onSidebarChange();
    });

    // Observe the sidebar-content element for class changes (expanded/collapsed)
    const sidebarContent = document.getElementById('sidebar-content');
    if (sidebarContent) {
      observer.observe(sidebarContent, {
        attributes: true,
        attributeFilter: ['class']
      });
    }

    // Also watch for window resize
    window.addEventListener('resize', () => {
      this._onSidebarChange();
    });

    this.sidebarObserver = observer;
  }

  /**
   * Handle sidebar open/close or window resize
   */
  _onSidebarChange() {
    if (!canvas?.scene) return;

    const sceneId = canvas.scene.id;
    const sidebarContent = document.getElementById('sidebar-content');
    const isSidebarExpanded = sidebarContent?.classList.contains('expanded');
    const MIN_DISTANCE_FROM_RIGHT = 350; // Minimum distance from right edge when sidebar is expanded
    const screenWidth = window.innerWidth;

    // Get all dice elements
    const diceElements = this.container?.querySelectorAll('.countdown-dice');
    if (!diceElements) return;

    diceElements.forEach(element => {
      const diceId = element.dataset.diceId;
      const dice = game.journal.get(diceId);
      if (!dice) return;

      const flags = dice.flags.vagabond.countdownDice;
      const currentLeft = parseInt(element.style.left) || 0;
      const currentTop = parseInt(element.style.top) || 0;
      const diceSize = CountdownDice.getSize(flags.size);

      // Calculate distance from right edge (accounting for dice width)
      const diceRightEdge = currentLeft + diceSize;
      const distanceFromRight = screenWidth - diceRightEdge;

      // Check if dice is within 350px of right edge and sidebar is expanded
      const isInCollisionZone = distanceFromRight < MIN_DISTANCE_FROM_RIGHT;

      if (isSidebarExpanded && isInCollisionZone) {
        // Sidebar is expanded and dice is too close to the right edge
        // Move it left ONLY (preserve vertical position)
        const maxLeft = screenWidth - diceSize - MIN_DISTANCE_FROM_RIGHT;
        element.style.left = Math.min(currentLeft, maxLeft) + 'px';
        // Keep existing vertical position
        element.style.top = currentTop + 'px';
      } else if (!isSidebarExpanded && flags.positions?.[sceneId]) {
        // Sidebar collapsed - restore saved position if it exists
        const saved = flags.positions[sceneId];
        element.style.left = (saved.xRatio !== undefined ? Math.round(saved.xRatio * window.innerWidth) : saved.x) + 'px';
        element.style.top = (saved.yRatio !== undefined ? Math.round(saved.yRatio * window.innerHeight) : saved.y) + 'px';
      }
      // Otherwise, don't move the dice at all
    });
  }

  /**
   * Draw all visible countdown dice
   */
  async draw() {
    if (!this.container) return;

    // If a draw is already pending, queue another one after it completes
    if (this._drawPending) {
      this._drawQueued = true;
      return;
    }

    this._drawPending = true;

    try {
      // Get dice for current user
      const allDice = CountdownDice.getForCurrentUser();
      const diceIds = new Set(allDice.map(d => d.id));

      // Remove dice that no longer exist
      for (const [diceId, element] of this.diceElements.entries()) {
        if (!diceIds.has(diceId)) {
          // Clean up event listeners
          if (element._cleanupListeners) {
            element._cleanupListeners();
          }
          element.remove();
          this.diceElements.delete(diceId);
        }
      }

      // Update or create dice elements
      for (const dice of allDice) {
        // Re-verify dice still exists (may have been deleted during async iteration)
        if (!game.journal.get(dice.id)) continue;

        const existingElement = this.diceElements.get(dice.id);

        if (existingElement) {
          // Update existing dice element
          await this.updateDiceElement(dice, existingElement);
        } else {
          // Create new dice element
          const order = dice.flags.vagabond.countdownDice.positions?.[canvas.scene?.id]?.order || 0;
          await this.createDiceElement(dice, order);
        }
      }
    } finally {
      this._drawPending = false;

      // If a draw was queued while we were drawing, do it now
      if (this._drawQueued) {
        this._drawQueued = false;
        await this.draw();
      }
    }
  }

  /**
   * Create and append a dice element
   * @param {JournalEntry} dice - The dice journal entry
   * @param {number} order - Stacking order
   */
  async createDiceElement(dice, order = 0) {
    // Verify dice still exists before creating element
    if (!game.journal.get(dice.id)) return;

    const flags = dice.flags.vagabond.countdownDice;
    const sceneId = canvas.scene?.id;

    // Get position
    let position;
    if (sceneId && flags.positions && flags.positions[sceneId]) {
      // Use saved position for this scene, resolving ratios to this client's screen size
      const saved = flags.positions[sceneId];
      position = {
        x: saved.xRatio !== undefined ? Math.round(saved.xRatio * window.innerWidth) : saved.x,
        y: saved.yRatio !== undefined ? Math.round(saved.yRatio * window.innerHeight) : saved.y,
      };
    } else {
      // Check if dice is already on screen (during redraw)
      const existingElement = this.container?.querySelector(`[data-dice-id="${dice.id}"]`);
      if (existingElement) {
        // Preserve current screen position during redraw
        const px = parseInt(existingElement.style.left) || 0;
        const py = parseInt(existingElement.style.top) || 0;
        position = { x: px, y: py };

        // Save as ratios to avoid recalculating next time
        if (sceneId) {
          await dice.update({
            [`flags.vagabond.countdownDice.positions.${sceneId}`]: {
              xRatio: px / window.innerWidth,
              yRatio: py / window.innerHeight,
              order: flags.positions?.[sceneId]?.order || order
            }
          });
        }
      } else {
        // Brand new dice - calculate default position
        position = CountdownDice.defaultPositionCoords(flags.size, order);
      }
    }

    // Get size
    const size = CountdownDice.getSize(flags.size);

    // Create container for positioning and dragging
    const container = document.createElement('div');
    container.className = 'countdown-dice';
    container.dataset.diceId = dice.id;

    if (flags.faded) {
      container.classList.add('faded');
    }

    container.style.cssText = `
      left: ${position.x}px;
      top: ${position.y}px;
      width: ${size}px;
    `;

    // Create inner wrapper for dice content
    const element = document.createElement('div');
    element.className = 'countdown-dice-content';

    // Create image
    const img = document.createElement('img');
    img.className = 'dice-image';
    img.src = CountdownDice.getDiceImagePath(flags.diceType);
    img.alt = flags.diceType;

    // Create name
    const nameDiv = document.createElement('div');
    nameDiv.className = 'dice-name';
    nameDiv.textContent = flags.name;

    element.appendChild(img);
    element.appendChild(nameDiv);
    container.appendChild(element);

    this.container.appendChild(container);

    // Store element in map
    this.diceElements.set(dice.id, container);

    // Attach event listeners
    this._attachEventListeners(container, element, dice);
  }

  /**
   * Update an existing dice element
   * @param {JournalEntry} dice - The dice journal entry
   * @param {HTMLElement} container - The existing container element
   */
  async updateDiceElement(dice, container) {
    const flags = dice.flags.vagabond.countdownDice;
    const sceneId = canvas.scene?.id;

    // Update faded state
    if (flags.faded) {
      container.classList.add('faded');
    } else {
      container.classList.remove('faded');
    }

    // Update position if it changed
    if (sceneId && flags.positions?.[sceneId]) {
      const position = flags.positions[sceneId];
      container.style.left = position.x + 'px';
      container.style.top = position.y + 'px';
    }

    // Update size
    const size = CountdownDice.getSize(flags.size);
    container.style.width = size + 'px';

    // Update inner content (image and name)
    const contentElement = container.querySelector('.countdown-dice-content');
    if (contentElement) {
      const img = contentElement.querySelector('.dice-image');
      const nameDiv = contentElement.querySelector('.dice-name');

      // Update image source if dice type changed
      const newImagePath = CountdownDice.getDiceImagePath(flags.diceType);
      if (img && img.src !== newImagePath) {
        img.src = newImagePath;
        img.alt = flags.diceType;
      }

      // Update name if it changed
      if (nameDiv && nameDiv.textContent !== flags.name) {
        nameDiv.textContent = flags.name;
      }
    }
  }

  /**
   * Attach event listeners to a dice element
   * @param {HTMLElement} container - The outer container element (for dragging)
   * @param {HTMLElement} element - The inner content element
   * @param {JournalEntry} dice - The dice journal entry
   */
  _attachEventListeners(container, element, dice) {
    const diceId = dice.id; // Store ID, not the object, to avoid stale references
    const img = element.querySelector('.dice-image');
    const nameDiv = element.querySelector('.dice-name');

    // Drag and double-click functionality (matches progress clock pattern)
    let isDragging = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let containerStartX = 0;
    let containerStartY = 0;
    let clickTimeout = null;
    let clickCount = 0;

    const onMouseDown = (e) => {
      // Only left mouse button
      if (e.button !== 0) return;

      isDragging = false;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      containerStartX = container.offsetLeft;
      containerStartY = container.offsetTop;

      container.style.opacity = '0.7';
      container.style.cursor = 'grabbing';

      e.preventDefault();
    };

    const onMouseMove = (e) => {
      if (dragStartX === 0) return;

      // Check if dice still exists in DOM (may have been deleted)
      if (!container.isConnected) {
        // Dice was removed, clean up and stop
        dragStartX = 0;
        dragStartY = 0;
        isDragging = false;
        return;
      }

      const dx = e.clientX - dragStartX;
      const dy = e.clientY - dragStartY;

      // If moved more than 5px, consider it a drag
      if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
        isDragging = true;
        container.style.left = (containerStartX + dx) + 'px';
        container.style.top = (containerStartY + dy) + 'px';
      }
    };

    const onMouseUp = async (e) => {
      if (dragStartX === 0) return;

      // Check if dice still exists in DOM (may have been deleted)
      if (!container.isConnected) {
        // Dice was removed, clean up and stop
        dragStartX = 0;
        dragStartY = 0;
        isDragging = false;
        return;
      }

      const dice = game.journal.get(diceId);
      if (!dice) {
        // Dice was deleted, reset state
        dragStartX = 0;
        dragStartY = 0;
        isDragging = false;
        return;
      }

      if (isDragging) {
        // Save new position (OWNER only — position lives on the shared journal flag)
        const sceneId = canvas.scene?.id;
        if (sceneId && dice.testUserPermission(game.user, 'OWNER')) {
          const order = dice.flags.vagabond.countdownDice.positions?.[sceneId]?.order || 0;

          await dice.update({
            [`flags.vagabond.countdownDice.positions.${sceneId}`]: {
              xRatio: container.offsetLeft / window.innerWidth,
              yRatio: container.offsetTop / window.innerHeight,
              order: order
            }
          });
        }
      } else {
        // Handle click (not a drag)
        clickCount++;

        if (clickCount === 1) {
          // Wait to see if it's a double click
          clickTimeout = setTimeout(() => {
            // Single click: roll dice
            const dice = game.journal.get(diceId);
            if (dice) this._onRollDice(dice);
            clickCount = 0;
          }, 300);
        } else if (clickCount === 2) {
          // Double click: configure (OWNER only — config writes the journal)
          clearTimeout(clickTimeout);
          clickCount = 0;
          const dice = game.journal.get(diceId);
          if (dice && dice.testUserPermission(game.user, 'OWNER')) new CountdownDiceConfig(dice).render(true);
        }
      }

      container.style.opacity = '1';
      container.style.cursor = 'grab';
      isDragging = false;
      dragStartX = 0;
      dragStartY = 0;
    };

    container.addEventListener('mousedown', onMouseDown);
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);

    // Right click: show context menu
    container.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const dice = game.journal.get(diceId);
      // Context menu (fade/configure/delete) all write the journal → OWNER only
      if (dice && dice.testUserPermission(game.user, 'OWNER')) this._showContextMenu(e, dice);
    });

    // Store cleanup function on container for later removal if needed
    container._cleanupListeners = () => {
      container.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
      if (clickTimeout) clearTimeout(clickTimeout);
    };
  }

  /** A die that heals its result (Potion of Regeneration). Sickened and healing modifiers count, as for any healing die. */
  async #healTick(actor, rolled, sourceName) {
    const penalty = Math.min(rolled, Number(actor.system.healingDiePenalty) || 0);
    const healing = Math.max(0, rolled - penalty + (Number(actor.system.incomingHealingModifier) || 0));
    const hp = actor.system.health?.value ?? 0;
    const newHp = Math.min(actor.system.health?.max ?? hp, hp + healing);
    if (newHp <= hp) return;
    await actor.update({ 'system.health.value': newHp });
    await VagabondChatCard.applyResult(actor, {
      type: 'heal', rawAmount: rolled, finalAmount: newHp - hp, previousValue: hp, newValue: newHp, sourceName,
    });
  }

  /**
   * Handle rolling a dice
   * @param {JournalEntry} dice - The dice journal entry
   */
  async _onRollDice(dice) {
    // Only OWNERs may roll — rolling mutates/deletes the JournalEntry, which
    // Foundry permits only at OWNER level. Observers are view-only.
    if (!dice.testUserPermission(game.user, 'OWNER')) return;

    const flags = dice.flags.vagabond.countdownDice;
    const diceType = flags.diceType;

    // Create roll ("Cd4!": an Exploding die rolls again on its highest face and adds; a 1 only ever
    // comes from the first die, so a total of 1 is still the shrink result)
    const roll = new Roll(`1${diceType}${flags.exploding ? '!' : ''}`);
    await roll.evaluate();

    const rollResult = roll.total;

    // Compute tick damage inline (GM only) before posting the card.
    // Fires when tickDamageEnabled is true — uses die roll as damage unless formula is set.
    let tickData = null;
    if (game.user.isGM && flags.linkedActorUuid && flags.tickDamageEnabled) {
      try {
        const actor = await fromUuid(flags.linkedActorUuid);
        if (actor && flags.tickDamageType === 'healing') {
          await this.#healTick(actor, rollResult, flags.name);
        } else if (actor) {
          tickData = await StatusHelper.dealTickDamage(
            actor,
            flags.tickDamageFormula ?? '',
            flags.tickDamageType ?? '-',
            flags.linkedStatusId ?? '',
            rollResult                // die roll result used as damage when formula is blank
          );
          if (tickData) {
            const autoApply = game.settings.get('vagabond', 'autoApplySaveDamage');
            if (autoApply && tickData.finalDamage > 0) {
              const currentHP = actor.system.health?.value ?? 0;
              const newHP = Math.max(0, currentHP - tickData.finalDamage);
              await actor.update({ 'system.health.value': newHP });
              await VagabondChatCard.applyResult(actor, {
                type: 'damage',
                rawAmount: tickData.rawDamage,
                finalAmount: tickData.finalDamage,
                damageType: tickData.damageTypeKey,
                previousValue: currentHP,
                newValue: newHP,
                sourceName: tickData.statusLabel,
              });
            }
            // TODO: fatigueOnTick — restore this block when re-enabling the feature:
            // const fatigueOnTick = flags.fatigueOnTick ?? 0;
            // if (autoApply && fatigueOnTick > 0) {
            //   const currentFatigue = actor.system.fatigue ?? 0;
            //   const maxFatigue = actor.system.fatigueMax ?? 5;
            //   await actor.update({ 'system.fatigue': Math.min(maxFatigue, currentFatigue + fatigueOnTick) });
            //   tickData.fatigueApplied = fatigueOnTick;
            // }
            tickData.autoApplied = autoApply;
          }
        }
      } catch (err) {
        console.warn('Vagabond | Could not deal status tick damage:', err);
      }
    }

    // Determine outcome
    if (rollResult === 1) {
      const smallerDice = CountdownDice.getSmallerDice(diceType);

      if (smallerDice === null) {
        // d4 rolled 1 - countdown ends
        await this._postChatMessage(dice, roll, rollResult, 'ended', null, tickData);
        // Wait for dice animation to complete before deleting (Dice So Nice takes ~2 seconds)
        const timeoutId = setTimeout(async () => {
          this.pendingDeletions.delete(dice.id);
          await dice.delete();
        }, 2500);
        // Store timeout so we can cancel it if needed
        this.pendingDeletions.set(dice.id, timeoutId);
      } else {
        // Shrink dice
        await this._postChatMessage(dice, roll, rollResult, 'reduced', smallerDice, tickData);
        // Wait for dice animation before updating
        const timeoutId = setTimeout(async () => {
          this.pendingDeletions.delete(dice.id);
          await dice.update({
            'flags.vagabond.countdownDice.diceType': smallerDice,
          });
          // Explicitly refresh the overlay element after the update.
          // The updateJournalEntry hook may use stale flag data or miss the
          // diceElements map entry; fetching fresh here guarantees the visual syncs.
          await this.refreshDice(dice.id);
        }, 2500);
        // Store timeout so we can cancel it if needed
        this.pendingDeletions.set(dice.id, timeoutId);
      }
    } else {
      // Countdown continues
      await this._postChatMessage(dice, roll, rollResult, 'continues', null, tickData);
    }
  }

  /**
   * Post chat message for dice roll
   * @param {JournalEntry} dice - The dice journal entry
   * @param {Roll} roll - The roll object
   * @param {number} rollResult - The roll result
   * @param {string} status - Status: 'continues', 'reduced', or 'ended'
   * @param {string} newDiceType - New dice type (for 'reduced' status)
   */
  async _postChatMessage(dice, roll, rollResult, status, newDiceType = null, tickData = null) {
    const flags = dice.flags.vagabond.countdownDice;
    const currentDiceType = flags.diceType;

    // Use unified chat card system
    await NoticeChatCards.countdownDiceRoll(
      dice,
      roll,
      rollResult,
      status,
      currentDiceType,
      newDiceType,
      tickData
    );
  }

  /**
   * Show context menu for a dice
   * @param {MouseEvent} event - The context menu event
   * @param {JournalEntry} dice - The dice journal entry
   */
  _showContextMenu(event, dice) {
    // Remove any existing menu
    const existing = document.querySelector('.countdown-dice-context-menu');
    if (existing) existing.remove();

    const menu = document.createElement('div');
    menu.className = 'countdown-dice-context-menu';
    menu.style.cssText = `
      position: fixed;
      left: ${event.clientX}px;
      top: ${event.clientY}px;
      z-index: 10000;
      background: #1a1a1a;
      border: 1px solid #444;
      border-radius: 4px;
      box-shadow: 0 2px 10px rgba(0,0,0,0.5);
      min-width: 150px;
    `;

    const flags = dice.flags.vagabond.countdownDice;
    const isFaded = flags.faded || false;

    // Fade option
    const fadeOption = this._createMenuOption(
      isFaded ? '✓ Fade' : 'Fade',
      'fas fa-eye-slash',
      async () => {
        await dice.update({ 'flags.vagabond.countdownDice.faded': !isFaded });
        menu.remove();
      }
    );

    // Configure option
    const configOption = this._createMenuOption('Configure', 'fas fa-cog', () => {
      new CountdownDiceConfig(dice).render(true);
      menu.remove();
    });

    // Delete option
    const deleteOption = this._createMenuOption('Delete', 'fas fa-trash', async () => {
      const confirmed = await foundry.applications.api.DialogV2.confirm({
        window: { title: game.i18n.localize('VAGABOND.CountdownDice.Delete') },
        content: `<p>${game.i18n.localize('VAGABOND.CountdownDice.DeleteConfirm')}</p>`,
        rejectClose: false,
        modal: true
      });

      if (confirmed) {
        // Remove DOM element immediately before async delete
        const diceId = dice.id;
        this.removeDice(diceId);
        if (dice.isOwner || game.user.isGM) {
          await dice.delete();
        } else {
          GMRelay.send('vagabond.deleteCountdownDie', { id: diceId });
        }
      }
      menu.remove();
    });

    menu.appendChild(fadeOption);
    menu.appendChild(configOption);
    menu.appendChild(deleteOption);
    document.body.appendChild(menu);

    // Close menu when clicking outside
    const closeMenu = (e) => {
      if (!menu.contains(e.target)) {
        menu.remove();
        document.removeEventListener('click', closeMenu);
      }
    };
    setTimeout(() => document.addEventListener('click', closeMenu), 0);
  }

  /**
   * Create a context menu option
   * @param {string} label - The option label
   * @param {string} icon - The FontAwesome icon class
   * @param {Function} onClick - Click handler
   * @returns {HTMLElement}
   */
  _createMenuOption(label, icon, onClick) {
    const option = document.createElement('div');
    option.style.cssText = `
      padding: 8px 12px;
      color: #fff;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 8px;
      font-family: Signika, sans-serif;
      font-size: 14px;
    `;

    option.innerHTML = `<i class="${icon}"></i> ${label}`;

    option.addEventListener('mouseenter', () => {
      option.style.background = '#333';
    });

    option.addEventListener('mouseleave', () => {
      option.style.background = 'transparent';
    });

    option.addEventListener('click', onClick);

    return option;
  }

  /**
   * Refresh a single dice display
   * @param {string} diceId - The dice ID
   * @param {JournalEntry} [diceEntry] - Optional journal entry to use (avoids fetching stale data)
   */
  async refreshDice(diceId, diceEntry = null) {
    const dice = diceEntry || game.journal.get(diceId);
    if (!dice) {
      // Dice no longer exists, remove it
      this.removeDice(diceId);
      return;
    }

    const element = this.diceElements.get(diceId);
    if (element) {
      // Update existing element
      await this.updateDiceElement(dice, element);
    } else {
      // Element doesn't exist yet, create it
      const order = dice.flags.vagabond.countdownDice.positions?.[canvas.scene?.id]?.order || 0;
      await this.createDiceElement(dice, order);
    }
  }

  /**
   * Remove a dice from display
   * @param {string} diceId - The dice ID
   */
  removeDice(diceId) {
    // Cancel any pending deletion/update timeout for this dice
    if (this.pendingDeletions.has(diceId)) {
      clearTimeout(this.pendingDeletions.get(diceId));
      this.pendingDeletions.delete(diceId);
    }

    // Get element from map
    const element = this.diceElements.get(diceId);
    if (element) {
      if (element._cleanupListeners) {
        element._cleanupListeners();
      }
      element.remove();
      this.diceElements.delete(diceId);
    }

    // Also check overlay container directly in case element wasn't in Map
    const domElement = this.container?.querySelector(`[data-dice-id="${diceId}"]`);
    if (domElement && domElement !== element) {
      if (domElement._cleanupListeners) {
        domElement._cleanupListeners();
      }
      domElement.remove();
    }

    // Last resort: search entire document body for orphaned dice elements
    // (handles stale container references after F5 refresh)
    const orphaned = document.querySelectorAll(`[data-dice-id="${diceId}"]`);
    for (const el of orphaned) {
      if (el._cleanupListeners) {
        el._cleanupListeners();
      }
      el.remove();
    }
  }
}
