import * as ItemSections from '../../helpers/item-sections.mjs';
import { buildItemMenuItems } from '../../helpers/item-menu.mjs';
import { ItemDisguise } from '../../helpers/item-disguise.mjs';
import { RelicSlots } from '../../helpers/relic-slots.mjs';
import { EquipmentHelper } from '../../helpers/equipment-helper.mjs';
import { MovementRules } from '../../helpers/movement-rules.mjs';
import { ContextMenuHelper } from '../../helpers/context-menu-helper.mjs';
import { ItemChatCards } from '../../helpers/item-chat-cards.mjs';

/**
 * Handler for inventory-related functionality in the character sheet.
 * Manages inventory grid preparation, item enrichment, context menus, and mini-sheets.
 */
export class InventoryHandler {
  /**
   * @param {VagabondActorSheet} sheet - The parent actor sheet
   */
  constructor(sheet) {
    this.sheet = sheet;
    this.actor = sheet.actor;
    this._currentContextMenu = null;
    this._currentMiniSheet = null;
    this._dragState = null;
  }

  // ===========================
  // Grid Preparation
  // ===========================

  /**
   * Prepare inventory grid with all items and empty slots
   * @param {Object} context - The render context
   * @param {Array} gear - Gear items
   * @param {Array} weapons - Weapon items
   * @param {Array} armor - Armor items
   * @param {Array} containers - Container items
   */
  prepareInventoryGrid(context, gear, weapons, armor, containers) {
    // Import equipment helper

    // Combine all inventory items (exclude items inside containers)
    const allInventoryItems = [...weapons, ...armor, ...gear, ...containers].filter(
      (item) => !item.system.containerId
    );

    // Prepare item data for inventory cards
    context.inventoryItems = allInventoryItems.map((item, index) => {
      const isSlotZero = EquipmentHelper.itemSlotCost(item) === 0;
      const qty = item.system.quantity ?? 1;
      const itemData = {
        item: item,
        // Hover tooltip: full name, plus quantity when stacked
        tooltip: qty > 1 ? `${item.name} ×${qty}` : item.name,
        // A full 0-Slot stack (10) technically occupies 1 Slot — no "free item" green tint
        isFullZeroStack: isSlotZero && (item.system.quantity ?? 1) >= (CONFIG.VAGABOND?.zeroSlotStackSize || 10),
        gridPosition: item.system.gridPosition ?? index,
        equipped: EquipmentHelper.isEquipped(item),
        metalColor: EquipmentHelper.getMetalColor(item),
        weaponSkillIcon: EquipmentHelper.getWeaponSkillIcon(item),
        damageTypeIcon: EquipmentHelper.getDamageTypeIcon(item),
        isSlotZero,
        // Quantity badge: throwables and 0-Slot stackables only — a 0-Slot weapon / armor (Breath Attack,
        // claws) never stacks (stack-helper isStackableZeroSlot), unless someone set a real stack on it
        showQty: !!item.system.isThrowable
          || (isSlotZero && (!['weapon', 'armor'].includes(item.system.equipmentType) || qty > 1)),
        // Card width: per-unit Slots, capped to the 4-column grid (stacks don't widen the card);
        // a Materials bundle stops at 2 — past that its Slots only eat the empty cells
        totalSlots: Math.min(EquipmentHelper.itemSlotCost(item), item.system.craftMaterial?.enabled ? 2 : 4),
        // Capacity consumed by the whole stack (cost × quantity) — drives numbering only
        stackSlots: EquipmentHelper.itemStackCost(item),
        requiresBound: item.system.requiresBound || false,
        bound: item.system.bound || false,
        curse: RelicSlots.curseInfo(item),
        usesPips: ItemSections.usesPipsArray(item),
        disguiseEye: ItemDisguise.hasEyeToggle(item) ? { on: ItemDisguise.isDisguised(item) } : null,
      };

      // Add range abbreviation for weapons
      if (item.system.range) {
        itemData.item.system.rangeAbbr = EquipmentHelper.getRangeAbbreviation(item);
      }

      return itemData;
    });

    // Sort by grid position
    context.inventoryItems.sort((a, b) => a.gridPosition - b.gridPosition);

    // Get inventory slot data (with fatigue integration)
    const baseMaxSlots = this.actor.system.inventory?.baseMaxSlots || 20;
    const maxSlots = this.actor.system.inventory?.maxSlots || 20; // Effective max (after fatigue)
    const occupiedSlots = this.actor.system.inventory?.occupiedSlots || 0;
    const currentFatigue = this.actor.system.inventory?.fatigueSlots || 0; // Current fatigue value (0-5)

    // Calculate overload for warning message
    const overloadAmount = Math.max(0, occupiedSlots - maxSlots);
    context.isOverloaded = overloadAmount > 0;
    context.overloadAmount = overloadAmount;
    context.overloadTip = overloadAmount > 0
      ? game.i18n.format('VAGABOND.UI.Warnings.OverCapacity', { amount: overloadAmount }) : '';
    // Can't Rush (full Slots / Fatigue 3+ / Prone): sliding-panel Speed gets the red outline + tip
    context.rush = MovementRules.rushBlockInfo(this.actor);

    // DYNAMIC GRID SIZE - Show all items + empty slots to display all capacity numbers up to baseMaxSlots
    const totalItemCount = context.inventoryItems.length;

    // NEW NUMBERING LOGIC:
    // Numbers represent "capacity slots" - each item consumes slots equal to its size
    // A 3-slot item consumes capacity numbers 1, 2, 3 (shows "1" on card)
    // A 2-slot item consumes capacity numbers 4, 5 (shows "4" on card)
    let capacityNumber = 1; // Sequential capacity slot number (1, 2, 3...)

    // Assign numbers to items (skip slot-0 items)
    context.inventoryItems.forEach((itemData) => {
      if (!itemData.isSlotZero) {
        itemData.displayNumber = capacityNumber; // Show starting number
        capacityNumber += itemData.stackSlots; // Increment by stack size (cost × quantity)
      } else {
        itemData.displayNumber = null; // Slot-0 items have no number
      }
    });

    // Pooled zero-Slot bundle (RAW: 10 zero-Slot items = 1 Slot) also consumes
    // capacity numbers, even though individual 0-slot cards stay unnumbered.
    capacityNumber += EquipmentHelper.pooledZeroSlotCost(allInventoryItems);

    // Calculate how many empty slots we need to show full base capacity (including fatigue slots)
    // capacityNumber is now at the next available capacity number
    // We need empty slots until capacityNumber reaches baseMaxSlots + 1
    const remainingCapacity = baseMaxSlots - (capacityNumber - 1);
    const emptySlotCount = Math.max(0, remainingCapacity);

    // Create empty slots to show full base capacity (mark fatigue-occupied slots)
    // Fatigue occupies the LAST N slots (where N = currentFatigue)
    context.emptySlots = Array.from({ length: emptySlotCount }, (_, i) => {
      const gridPosition = totalItemCount + i;
      const slotNumber = capacityNumber + i;

      // Check if this slot is fatigue-occupied (beyond effective maxSlots)
      const isFatigueOccupied = slotNumber > maxSlots;

      return {
        index: gridPosition,
        displayNumber: slotNumber,
        unavailable: isFatigueOccupied, // Mark fatigue slots as unavailable
        fatigueOccupied: isFatigueOccupied, // Flag for red skull overlay
      };
    });

    // Grid size is total items + empty slots (no rounding to rows)
    const gridSize = totalItemCount + emptySlotCount;
    const gridRows = Math.ceil(gridSize / 4); // Calculate rows for CSS, but don't force size

    context.gridSize = gridSize;
    context.gridRows = gridRows;

    // Bound system data for header counter
    context.currentBounds = this.actor.system.inventory?.currentBounds || 0;
    context.maxBounds = this.actor.system.inventory?.maxBounds || 3;

    // Build bounds pips array for template rendering
    context.boundsPips = Array.from({ length: context.maxBounds }, (_, i) => ({
      filled: i < context.currentBounds,
    }));

    // Equipped-weapon Slot counter (RAW: up to maxEquippedWeaponSlots Slots).
    const eqW = this.actor.system.inventory?.equippedWeaponSlots ?? 0;
    const maxEqW = this.actor.system.inventory?.maxEquippedWeaponSlots
      ?? (CONFIG.VAGABOND?.maxEquippedWeaponSlots || 3);
    context.equippedWeaponSlots = eqW;
    context.maxEquippedWeaponSlots = maxEqW;
    context.weaponSlotOverloaded = eqW > maxEqW;
    context.weaponSlotPips = Array.from({ length: Math.max(maxEqW, eqW) }, (_, i) => ({
      filled: i < eqW,
      over: i >= maxEqW,
    }));
  }

  // ===========================
  // Context Menus
  // ===========================

  /**
   * Show context menu for inventory item
   * @param {Event} event - The contextmenu event
   * @param {string} itemId - The item ID
   */
  async showInventoryContextMenu(event, itemId) {
    event.preventDefault();
    event.stopPropagation();

    // Remove any existing context menu
    this.hideInventoryContextMenu();

    const item = this.actor.items.get(itemId);
    if (!item) {
      console.log('Item not found for context menu:', itemId);
      return;
    }


    // Same entries as the HUD slot menu (Attack/Use, Throw + Quantity, grip,
    // Open, Send to Chat, Equip/Unequip, Bind), plus Delete. Works for both the
    // actor sheet and the HUD (which names its equipment handler differently).
    const menuItems = buildItemMenuItems({
      actor: this.actor,
      item,
      event,
      rollHandler: this.sheet.rollHandler,
      equipmentHandler: this.sheet.equipmentHandler ?? this.sheet._equipmentHandler,
    });

    // Delete
    menuItems.push({
      label: game.i18n.localize('VAGABOND.ContextMenu.Delete'),
      icon: 'fas fa-trash',
      enabled: true,
      action: async () => {
        const confirmed = await foundry.applications.api.DialogV2.confirm({
          window: { title: game.i18n.format('VAGABOND.ContextMenu.DeleteItemTitle', { name: item.name }) },
          content: game.i18n.format('VAGABOND.ContextMenu.DeleteItemContent', { name: item.name }),
          rejectClose: false,
          modal: true,
        });
        if (confirmed) {
          await item.delete();
        }
      },
    });

    // Create context menu
    this._currentContextMenu = ContextMenuHelper.create({
      position: { x: event.clientX, y: event.clientY },
      items: menuItems,
      onClose: () => {
        this._currentContextMenu = null;
      },
      className: 'inventory-context-menu',
    });
  }

  /**
   * Show context menu for features, traits, and perks
   * @param {Event} event - The contextmenu event
   * @param {string|object} itemIdOrData - For perks: item ID string. For traits/features: object with {type, index}
   * @param {string} [itemType] - 'perk' (only used when itemIdOrData is a string)
   */
  async showFeatureContextMenu(event, itemIdOrData, itemType) {
    event.preventDefault();
    event.stopPropagation();

    this.hideInventoryContextMenu();


    let item = null;
    let sourceItem = null;
    let featureData = null;
    let canDelete = false;
    let editLabel = game.i18n.localize('VAGABOND.ContextMenu.Edit');

    // Handle perks (real items)
    if (typeof itemIdOrData === 'string') {
      item = this.actor.items.get(itemIdOrData);
      if (!item) {
        console.log('Perk not found:', itemIdOrData);
        return;
      }
      canDelete = true;
    }
    // Handle traits (from ancestry)
    else if (itemIdOrData.type === 'trait') {
      sourceItem = this.actor.items.find((i) => i.type === 'ancestry');
      if (!sourceItem || !sourceItem.system.traits) {
        console.log('Ancestry or traits not found');
        return;
      }
      featureData = sourceItem.system.traits[itemIdOrData.index];
      if (!featureData) {
        console.log('Trait not found at index:', itemIdOrData.index);
        return;
      }
      editLabel = game.i18n.localize('VAGABOND.ContextMenu.EditAncestry');
    }
    // Handle features (from class)
    else if (itemIdOrData.type === 'feature') {
      sourceItem = this.actor.items.find((i) => i.type === 'class');
      if (!sourceItem || !sourceItem.system.levelFeatures) {
        console.log('Class or features not found');
        return;
      }
      featureData = sourceItem.system.levelFeatures[itemIdOrData.index];
      if (!featureData) {
        console.log('Feature not found at index:', itemIdOrData.index);
        return;
      }
      editLabel = game.i18n.localize('VAGABOND.ContextMenu.EditClass');
    }

    // Build menu items
    const menuItems = [
      {
        label: game.i18n.localize('VAGABOND.ContextMenu.SendToChat'),
        icon: 'fas fa-comment',
        enabled: true,
        action: async () => {
          if (item) {
            // Perk
            await ItemChatCards.itemUse(this.actor, item);
          } else if (featureData) {
            // Trait or Feature
            await ItemChatCards.featureDataUse(
              this.actor,
              featureData,
              sourceItem,
              itemIdOrData.type
            );
          }
        },
      },
      {
        label: editLabel,
        icon: 'fas fa-edit',
        enabled: true,
        action: () => {
          if (item) {
            item.sheet.render(true);
          } else if (sourceItem) {
            sourceItem.sheet.render(true);
          }
        },
      },
    ];

    // Add delete option for perks only
    if (canDelete) {
      menuItems.push({
        label: game.i18n.localize('VAGABOND.ContextMenu.Delete'),
        icon: 'fas fa-trash',
        enabled: true,
        action: async () => {
          const confirmed = await foundry.applications.api.DialogV2.confirm({
            window: { title: game.i18n.format('VAGABOND.ContextMenu.DeleteItemTitle', { name: item.name }) },
            content: game.i18n.format('VAGABOND.ContextMenu.DeleteItemContent', { name: item.name }),
            rejectClose: false,
            modal: true,
          });
          if (confirmed) {
            await item.delete();
          }
        },
      });
    }

    // Create context menu
    this._currentContextMenu = ContextMenuHelper.create({
      position: { x: event.clientX, y: event.clientY },
      items: menuItems,
      onClose: () => {
        this._currentContextMenu = null;
      },
      className: 'inventory-context-menu',
    });
  }

  /**
   * Hide context menu
   */
  hideInventoryContextMenu() {
    if (this._currentContextMenu) {
      ContextMenuHelper.close(this._currentContextMenu);
      this._currentContextMenu = null;
    }
  }

  // ===========================
  // Mini Sheets
  // ===========================

  /**
   * Show mini-sheet popup for inventory item
   * @param {Event} event - The click event
   * @param {string} itemId - The item ID
   */
  showInventoryMiniSheet(event, itemId) {
    const item = this.actor.items.get(itemId);
    if (!item) return;

    // Remove any existing mini-sheet
    this.hideInventoryMiniSheet();

    const miniSheet = document.createElement('div');
    miniSheet.className = 'inventory-mini-sheet';
    miniSheet.style.position = 'fixed';
    miniSheet.style.zIndex = '10000';

    // Position near the click
    const x = Math.min(event.clientX + 10, window.innerWidth - 380);
    const y = Math.min(event.clientY + 10, window.innerHeight - 540);
    miniSheet.style.left = `${x}px`;
    miniSheet.style.top = `${y}px`;

    // Build content based on item type
    miniSheet.innerHTML = this._buildMiniSheetContent(item);

    document.body.appendChild(miniSheet);
    this._currentMiniSheet = miniSheet;

    const wireCloseButton = () => {
      const closeButton = miniSheet.querySelector('.mini-sheet-close');
      if (closeButton) {
        closeButton.addEventListener('click', (e) => {
          e.stopPropagation();
          this.hideInventoryMiniSheet();
        });
      }
    };
    wireCloseButton();

    // Not an ApplicationV2 — no delegated action system, so wire the
    // multi-use pip clicks (see item-sections.mjs buildUsesPipsRow) manually.
    // The whole panel is rebuilt in place after a click since `item.uses`
    // changing doesn't otherwise touch this detached DOM node.
    miniSheet.addEventListener('click', async (e) => {
      const pip = e.target.closest('[data-action="usePip"]');
      if (!pip) return;
      e.stopPropagation();
      await ItemSections.onUsePipClick(pip, item);
      miniSheet.innerHTML = this._buildMiniSheetContent(item);
      wireCloseButton();
    });

    // Close on click outside
    setTimeout(() => {
      document.addEventListener('click', this.hideInventoryMiniSheet.bind(this), { once: true });
    }, 10);

    // Prevent the click from immediately closing it
    event.stopPropagation();
  }

  /**
   * Hide mini-sheet
   */
  hideInventoryMiniSheet() {
    if (this._currentMiniSheet) {
      this._currentMiniSheet.remove();
      this._currentMiniSheet = null;
    }
  }

  /**
   * Build HTML content for mini-sheet based on item type
   * @param {VagabondItem} item - The item
   * @returns {string} HTML content
   * @private
   */
  _buildMiniSheetContent(item) {
    // Header chrome + description + stat grid + weapon properties (shared, item-sections.mjs)
    return ItemSections.buildMiniSheetContent(item);
  }

  /**
   * Setup event listeners for inventory grid cards
   * Called after render to attach click, double-click, context menu, and drag-to-reorder handlers
   */
  setupListeners() {
    const inventoryCards = this.sheet.element.querySelectorAll('.inventory-card');

    inventoryCards.forEach(card => {
      const itemId = card.dataset.itemId;

      // Single-click: Show mini-sheet (unless the click landed on an
      // interactive data-action element, e.g. a uses-pip — let the app's
      // delegated action system handle those instead)
      card.addEventListener('click', (event) => {
        if (event.target.closest('[data-action]')) return;
        event.preventDefault();
        this.showInventoryMiniSheet(event, itemId);
      });

      // Double-click: Open item sheet
      card.addEventListener('dblclick', (event) => {
        event.preventDefault();
        const item = this.actor.items.get(itemId);
        if (item) item.sheet.render(true);
      });

      // Right-click: Show context menu
      card.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        // Right-click actions on the card (quantity badge) handle themselves
        if (event.target.closest('[data-action]')) return;
        this.showInventoryContextMenu(event, itemId);
      });

      // Drag-to-reorder: dragstart/dragend on the card directly.
      // Foundry's DragDrop calls stopPropagation() on .draggable elements,
      // so grid-level delegation never sees dragstart — bind directly instead.
      card.addEventListener('dragstart', (e) => {
        e.dataTransfer.effectAllowed = 'move';

        this._dragState = {
          active: true,
          draggedItemId: itemId,
          draggedCard: card,
          originalNextSibling: card.nextSibling,
          gridEl: card.closest('.inventory-grid'),
        };

        requestAnimationFrame(() => {
          if (this._dragState?.active) card.classList.add('reorder-dragging');
        });
      });

      card.addEventListener('dragend', () => {
        if (!this._dragState?.active) return; // drop already cleaned up

        // Cancelled drag: restore original position
        const { draggedCard, originalNextSibling, gridEl } = this._dragState;
        draggedCard?.classList.remove('reorder-dragging');
        if (draggedCard && gridEl) {
          gridEl.insertBefore(draggedCard, originalNextSibling ?? null);
        }
        this._dragState = null;
      });
    });

    // dragover + drop on the grid (confirmed to fire via event bubbling)
    const inventoryGrid = this.sheet.element.querySelector('.inventory-grid');
    this.setupDragToReorder(inventoryGrid);
  }

  // ===========================
  // Drag-to-Reorder
  // ===========================

  /**
   * Setup drag-to-reorder within the inventory grid.
   * Moving the dragged card in the DOM during dragover lets the CSS Grid reflow
   * in real-time, giving a live preview of where the item will land.
   * @param {HTMLElement} gridEl - The .inventory-grid element
   */
  setupDragToReorder(gridEl) {
    if (!gridEl) return;
    this._cleanupDrag();

    gridEl.addEventListener('dragover', (e) => {
      if (!this._dragState?.active) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';

      const { draggedCard } = this._dragState;
      const insertBefore = this._getInsertionPoint(e.clientX, e.clientY, gridEl, draggedCard);

      if (insertBefore) {
        if (draggedCard.nextSibling !== insertBefore) {
          gridEl.insertBefore(draggedCard, insertBefore);
        }
      } else {
        // Move to end of items (before empty slots if any)
        const firstEmpty = gridEl.querySelector('.inventory-slot.empty-slot');
        if (firstEmpty && draggedCard.nextSibling !== firstEmpty) {
          gridEl.insertBefore(draggedCard, firstEmpty);
        } else if (!firstEmpty && gridEl.lastChild !== draggedCard) {
          gridEl.appendChild(draggedCard);
        }
      }
    });

    gridEl.addEventListener('drop', async (e) => {
      if (!this._dragState?.active) return;

      e.preventDefault();
      e.stopPropagation();

      const { draggedCard } = this._dragState;
      this._dragState = null;
      draggedCard?.classList.remove('reorder-dragging');

      const orderedIds = [...gridEl.querySelectorAll('.inventory-card')]
        .map(c => c.dataset.itemId)
        .filter(Boolean);

      if (orderedIds.length > 0) {
        const updates = orderedIds.map((id, i) => ({ _id: id, 'system.gridPosition': i }));
        try {
          await this.actor.updateEmbeddedDocuments('Item', updates);
        } catch (err) {
          console.error('Vagabond | Failed to save inventory order:', err);
        }
      }
    });
  }

  /**
   * Find the element in the grid to insert the dragged card before.
   * Iterates cards in DOM order (= visual order) and returns the first one
   * whose bounding rect is entirely below the cursor, or whose left half
   * contains the cursor.
   * @param {number} cursorX
   * @param {number} cursorY
   * @param {HTMLElement} gridEl
   * @param {HTMLElement} draggedCard
   * @returns {HTMLElement|null} Insert before this element; null = insert at end
   * @private
   */
  _getInsertionPoint(cursorX, cursorY, gridEl, draggedCard) {
    const candidates = [...gridEl.querySelectorAll('.inventory-card')].filter(c => c !== draggedCard);

    for (const card of candidates) {
      const rect = card.getBoundingClientRect();

      // Cursor is above this card's row → insert before it
      if (cursorY < rect.top) return card;

      // Cursor is on this card's row, in the left half → insert before it
      if (cursorY <= rect.bottom && cursorX < rect.left + rect.width / 2) return card;
    }

    return null; // Insert at the end
  }

  /**
   * Remove drag visual state without persisting anything
   * @private
   */
  _cleanupDrag() {
    if (!this._dragState) return;
    this._dragState.draggedCard?.classList.remove('reorder-dragging');
    this._dragState = null;
  }
}
