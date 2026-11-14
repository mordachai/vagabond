import { VagabondActorSheet } from './actor-sheet.mjs';
import {
  RollHandler,
  NPCImmunityHandler,
  NPCActionHandler,
} from './handlers/_module.mjs';
import { DruidHelper } from '../helpers/druid-helper.mjs';
import { isItemPile } from '../helpers/hud-display.mjs';
import { RushHelper } from '../helpers/rush-helper.mjs';

/**
 * NPC-specific actor sheet
 * Extends the base VagabondActorSheet and adds handler delegation for NPC features
 */
export class VagabondNPCSheet extends VagabondActorSheet {
  /**
   * @override
   */
  constructor(object, options) {
    super(object, options);

    // Initialize handlers for NPC-specific functionality
    this.rollHandler = new RollHandler(this, { npcMode: true });
    this.immunityHandler = new NPCImmunityHandler(this);
    this.actionHandler = new NPCActionHandler(this);

    // Debounced save to prevent accordion closing on every keystroke
    this._debouncedSave = foundry.utils.debounce(
      this._saveChanges.bind(this),
      1000 // Save 1 second after last keystroke
    );

    // Track if we have unsaved changes
    this._isDirty = false;

    // Accordion state manager
    this._accordionStateManager = null;

    // AbortController for cleaning up event listeners between renders
    this._listenerController = null;
  }

  /**
   * @override
   * Add NPC-specific classes and set correct width
   */
  static DEFAULT_OPTIONS = foundry.utils.mergeObject(super.DEFAULT_OPTIONS, {
    classes: ['vagabond', 'actor', 'npc'],
    position: {
      width: 380,
      height: 'auto'
    },
    actions: {
      // Metamorph form (Polymorph): back to the original / its sheet (DruidHelper)
      formRevert: VagabondNPCSheet._onFormRevert,
      formOpenOriginal: VagabondNPCSheet._onFormOpenOriginal,
    }
  }, { inplace: false });

  /** @override Compact view = the floating NPC HUD (not for Item Piles). */
  _hasCompactView() { return !isItemPile(this.actor); }

  /**
   * @override
   * A Metamorph form (Polymorph) can't reach its original's sheet from the token: header menu entries
   * (next to the banner in npc-header.hbs) to change back / open it.
   */
  _getHeaderControls() {
    const controls = super._getHeaderControls();
    if (DruidHelper.mainActorOf(this.actor)) {
      controls.unshift(
        { action: 'formRevert', icon: 'fas fa-person-walking-arrow-loop-left', label: 'VAGABOND.Druid.ReturnForm' },
        { action: 'formOpenOriginal', icon: 'fas fa-id-card', label: 'VAGABOND.Druid.OpenOriginal' },
      );
    }
    return controls;
  }

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const original = DruidHelper.mainActorOf(this.actor);
    context.morphOriginal = original ? { name: original.name, img: original.img } : null;
    // Rush Action: click the Speed label (lit while Rushing)
    context.rush = RushHelper.info(this.actor);
    return context;
  }

  static async _onFormRevert() {
    await DruidHelper.revertForm(this.actor);
  }

  static _onFormOpenOriginal() {
    DruidHelper.openOriginalSheet(this.actor);
  }

  /**
   * @override
   * Capture UI state before the DOM is replaced.
   */
  async _preRender(context, options) {
    await super._preRender(context, options);

    // Guard: element doesn't exist on first render
    if (!this.element) return;

    // A reorder is about to move entries: open accordions follow their entry to the new index
    if (this._pendingReorder) {
      const { kind, order } = this._pendingReorder;
      const { idPrefix } = NPCActionHandler.REORDER[kind];
      const pattern = new RegExp(`^${idPrefix}-(\\d+)$`);
      this._savedAccordionState = (this._savedAccordionState ?? []).map(id => {
        const match = pattern.exec(id);
        return match ? `${idPrefix}-${order.indexOf(parseInt(match[1]))}` : id;
      });
      this._pendingReorder = null;
    }

    // Capture dropdown (details) open state
    if (this.immunityHandler) {
      this.immunityHandler.captureDropdownState();
    }

    // Capture description open state
    const descRow = this.element.querySelector('.npc-description-collapsible');
    this._descriptionOpen = descRow ? descRow.classList.contains('open') : false;
  }

  /**
   * @override
   * Post-render setup for NPC-specific listeners
   */
  async _onRender(context, options) {
    await super._onRender(context, options);

    // Abort previous listeners and create a new controller
    this._listenerController?.abort();
    this._listenerController = new AbortController();
    const { signal } = this._listenerController;

    // Restore dropdown state after render
    if (this.immunityHandler) {
      this.immunityHandler.restoreDropdownState();
    }

    // Restore description open state
    if (this._descriptionOpen) {
      const descRow = this.element.querySelector('.npc-description-collapsible');
      if (descRow) {
        descRow.classList.remove('collapsed');
        descRow.classList.add('open');
      }
    }

    // Setup immunity handler listeners for checkboxes
    if (this.immunityHandler) {
      this.immunityHandler.setupListeners();
    }

    // Toggle padding on npc-content when it has scrollable overflow
    const npcContent = this.element.querySelector('.npc-content');
    if (npcContent) {
      const updateScrollClass = () => npcContent.classList.toggle('has-scroll', npcContent.scrollHeight > npcContent.clientHeight);
      requestAnimationFrame(updateScrollClass);
      this._scrollObserver?.disconnect();
      this._scrollObserver = new ResizeObserver(() => {
        requestAnimationFrame(updateScrollClass);
      });
      this._scrollObserver.observe(npcContent);
    }

    // Setup debounced input listeners for action/ability editing
    this._setupDebouncedInputListeners(signal);

    // Bind manual save actions for creation
    this._bindSaveActions(signal);

    // Drag-handle reordering of actions/abilities
    this.actionHandler?.setupReorder(signal);
  }

  /**
   * Bind save actions for manual save during creation
   * @param {AbortSignal} signal - Signal for listener cleanup
   * @private
   */
  _bindSaveActions(signal) {
    const saveButtons = this.element.querySelectorAll('[data-action="saveAction"], [data-action="saveAbility"]');
    saveButtons.forEach(button => {
      button.addEventListener('click', async (event) => {
        event.preventDefault();
        event.stopPropagation();

        this._isDirty = true; // Force dirty to ensure save happens
        await this._saveChanges(false); // Save data without relying on update's render

        // Explicitly force a re-render to expand the accordion and update the UI
        await this.render(true);
      }, { signal });
    });
  }

  // ===========================
  // Handler Delegation Methods
  // ===========================
  // These methods can be called from templates or by the base class
  // and will delegate to the appropriate handler

  /**
   * Setup custom weapon picker dropdowns with inline search.
   * Each picker: trigger button opens a panel with a search input + filtered list.
   * Selecting an option calls applyWeaponToAction() and prevents the debounced
   * save from overwriting the updated name/damage fields.
   * @param {AbortSignal} signal
   * @private
   */
  _setupWeaponPickers(signal) {
    const pickers = this.element.querySelectorAll('.weapon-picker');

    pickers.forEach(picker => {
      const trigger  = picker.querySelector('.weapon-picker-trigger');
      const panel    = picker.querySelector('.weapon-picker-panel');
      const search   = picker.querySelector('.weapon-picker-search');
      const list     = picker.querySelector('.weapon-picker-list');
      const hidden   = picker.querySelector('input[type="hidden"][data-field="weaponId"]');
      const current  = picker.querySelector('.weapon-picker-current');

      // Toggle panel open/closed
      trigger?.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const opening = panel.hidden;
        // Close all other open panels first
        this.element.querySelectorAll('.weapon-picker-panel:not([hidden])').forEach(p => { p.hidden = true; });
        panel.hidden = !opening;
        if (!panel.hidden) {
          search.value = '';
          list.querySelectorAll('.weapon-picker-option').forEach(o => { o.hidden = false; });
          search.focus();
        }
      }, { signal });

      // Filter list while typing in search
      search?.addEventListener('input', () => {
        const filter = search.value.toLowerCase();
        list.querySelectorAll('.weapon-picker-option').forEach(opt => {
          if (!opt.dataset.uuid) { opt.hidden = false; return; } // keep "no weapon"
          opt.hidden = filter.length > 0 && !opt.textContent.toLowerCase().includes(filter);
        });
      }, { signal });

      // Select an option
      list?.addEventListener('click', async (e) => {
        const opt = e.target.closest('.weapon-picker-option');
        if (!opt || opt.hidden) return;
        e.stopPropagation();

        const uuid  = opt.dataset.uuid;
        const label = opt.textContent.trim();

        // Update hidden input and display label synchronously
        if (hidden)  hidden.value = uuid;
        if (current) current.textContent = label;

        // Mark selected
        list.querySelectorAll('.weapon-picker-option').forEach(o => o.classList.toggle('selected', o === opt));

        panel.hidden = true;

        // Apply weapon — cancel any pending debounced save so it doesn't overwrite
        this._isDirty = false;
        const actionEdit  = picker.closest('.npc-action-edit');
        const actionIndex = parseInt(actionEdit?.dataset.actionIndex);
        if (!isNaN(actionIndex)) {
          await this.actionHandler.applyWeaponToAction(actionIndex, uuid);
        }
      }, { signal });
    });

    // Close any open picker when clicking outside the sheet
    document.addEventListener('click', () => {
      this.element?.querySelectorAll('.weapon-picker-panel:not([hidden])').forEach(p => { p.hidden = true; });
    }, { signal });
  }

  /**
   * Setup debounced input listeners to prevent accordion closing on every keystroke
   * @param {AbortSignal} signal - Signal for listener cleanup
   * @private
   */
  _setupDebouncedInputListeners(signal) {
    // Custom weapon pickers
    this._setupWeaponPickers(signal);

    // Action inputs — exclude hidden inputs (weapon picker's hidden field) and picker internals
    const actionInputs = this.element.querySelectorAll('.npc-action-edit input:not([type="hidden"]):not(.weapon-picker-search), .npc-action-edit textarea, .npc-action-edit select');
    actionInputs.forEach(input => {
      input.addEventListener('input', () => {
        this._isDirty = true;
        this._debouncedSave();
      }, { signal });

      input.addEventListener('blur', async () => {
        if (this._isDirty) {
          await this._saveChanges();
          this._isDirty = false;
        }
      }, { signal });
    });

    // Ability inputs
    const abilityInputs = this.element.querySelectorAll('.npc-ability-edit input, .npc-ability-edit textarea');
    abilityInputs.forEach(input => {
      input.addEventListener('input', () => {
        this._isDirty = true;
        this._debouncedSave();
      }, { signal });

      input.addEventListener('blur', async () => {
        if (this._isDirty) {
          await this._saveChanges();
          this._isDirty = false;
        }
      }, { signal });
    });

    // tickDamageEnabled checkboxes: immediate save + re-render so the damage fields appear/disappear
    const tickDmgCheckboxes = this.element.querySelectorAll('.npc-status-tick-dmg');
    tickDmgCheckboxes.forEach(cb => {
      cb.addEventListener('change', async () => {
        this._isDirty = true;
        await this._saveChanges(true);
        this._isDirty = false;
      }, { signal });
    });

    // All other selects in action/status editors: immediate save on change
    // (selects fire 'change' more reliably than 'input'; debounce risks losing value on fast close/re-render)
    const actionSelects = this.element.querySelectorAll('.npc-action-edit select[data-field]:not(.npc-status-tick-dmg)');
    actionSelects.forEach(sel => {
      sel.addEventListener('change', async () => {
        this._isDirty = true;
        await this._saveChanges(false);
        this._isDirty = false;
      }, { signal });
    });
  }

  /**
   * Overlay the values scraped from an action/ability editor onto its stored entry.
   * Plain nested objects (macro, hitMacro) are merged key-by-key; the status arrays are
   * rebuilt from the DOM (rows are added/removed through their own actions, so the DOM is
   * the truth for which rows exist) but each row keeps stored fields that have no input.
   * @param {object|undefined} existing - Stored entry (already a clone)
   * @param {object} edited - Values collected from `[data-field]` inputs
   * @returns {object}
   * @private
   */
  static _mergeEntryEdit(existing, edited) {
    const merged = existing ?? {};
    for (const [key, value] of Object.entries(edited)) {
      if (key === 'causedStatuses' || key === 'critCausedStatuses') {
        // setProperty('x.0.y') builds {0: {...}}, not an array
        const rows = Array.isArray(value)
          ? value
          : Object.keys(value ?? {}).sort((a, b) => a - b).map(i => value[i]);
        const stored = merged[key] ?? [];
        merged[key] = rows.map((row, i) => ({ ...(stored[i] ?? {}), ...row }));
      } else if (foundry.utils.getType(value) === 'Object' && foundry.utils.getType(merged[key]) === 'Object') {
        merged[key] = foundry.utils.mergeObject(merged[key], value, { inplace: false });
      } else {
        merged[key] = value;
      }
    }
    return merged;
  }

  /**
   * Save pending changes to the actor
   * @param {boolean} render - Whether to re-render the sheet after update (default: false)
   * @private
   */
  async _saveChanges(render = false) {
    if (!this._isDirty) return;

    try {
      // Collect all action data from inputs
      // Start from the stored arrays and overlay what the DOM shows: the editors only expose
      // some fields, so replacing an entry with DOM data alone would reset the rest to their
      // schema defaults (weaponPrev* snapshot, rechargeCountdownId, ...).
      const actionEdits = this.element.querySelectorAll('.npc-action-edit');
      const actions = foundry.utils.deepClone(this.actor.system.actions ?? []);
      let actionsEdited = false;

      actionEdits.forEach((actionEdit) => {
        const actionIndex = parseInt(actionEdit.dataset.actionIndex);
        const inputs = actionEdit.querySelectorAll('[data-field]');

        // Weapon Property checkboxes share one field: the checked values form the array
        const actionData = actionEdit.querySelector('[data-field="properties"]')
          ? { properties: [...actionEdit.querySelectorAll('[data-field="properties"]:checked')].map((cb) => cb.value) }
          : {};
        inputs.forEach(input => {
          const field = input.dataset.field;
          if (field === 'properties') return;
          let value = input.type === 'checkbox' ? input.checked : input.value;
          if (field === 'rangeFeet') value = Number(value) > 0 ? Math.round(Number(value)) : null;

          // Apply validation for top-level damage type field
          if (field === 'damageType' && this.actionHandler) {
            value = this.actionHandler.validateDamageType(value);
          }

          // Support nested dot-notation paths (e.g. causedStatuses.0.statusId)
          foundry.utils.setProperty(actionData, field, value);
        });

        actions[actionIndex] = VagabondNPCSheet._mergeEntryEdit(actions[actionIndex], actionData);
        actionsEdited = true;
      });

      // Collect all ability data from inputs
      const abilityEdits = this.element.querySelectorAll('.npc-ability-edit');
      const abilities = foundry.utils.deepClone(this.actor.system.abilities ?? []);
      let abilitiesEdited = false;

      abilityEdits.forEach((abilityEdit) => {
        const abilityIndex = parseInt(abilityEdit.dataset.abilityIndex);
        const inputs = abilityEdit.querySelectorAll('[data-field]');

        const abilityData = {};
        inputs.forEach(input => {
          const field = input.dataset.field;
          abilityData[field] = input.value;
        });

        abilities[abilityIndex] = VagabondNPCSheet._mergeEntryEdit(abilities[abilityIndex], abilityData);
        abilitiesEdited = true;
      });

      // Update actor with collected data
      const updateData = {};
      if (actionsEdited) {
        updateData['system.actions'] = actions;
      }
      if (abilitiesEdited) {
        updateData['system.abilities'] = abilities;
      }

      // Clear BEFORE awaiting: a second blur (or the debounce) firing while the update is
      // in flight would otherwise see dirty=true and send an identical duplicate write.
      this._isDirty = false;

      if (Object.keys(updateData).length > 0) {
        this._pendingSave = this.actor.update(updateData, { render: render });
        await this._pendingSave;
      }
    } catch (error) {
      this._isDirty = true; // keep the edit pending so the next blur/close retries
      console.error('Vagabond | Error saving NPC changes:', error);
      ui.notifications.error('Failed to save changes');
    }
  }

  /**
   * @override
   * Save changes and clean up before closing
   */
  async close(options) {
    if (this._isDirty) {
      await this._saveChanges();
    }
    this._listenerController?.abort();
    this._listenerController = null;
    return super.close(options);
  }
}
