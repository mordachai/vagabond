import { VagabondChatHelper } from '../helpers/chat-helper.mjs';
import { effectModeToChangeType } from '../helpers/effects.mjs';
import { EquipmentHelper } from '../helpers/equipment-helper.mjs';
import { FeatureRules } from '../helpers/feature-rules.mjs';
import { isStackableZeroSlot } from '../helpers/stack-helper.mjs';
import { CurrencyHelper } from '../helpers/currency-helper.mjs';
import { HunterHelper } from '../helpers/hunter-helper.mjs';
import { GrantedItems } from '../helpers/granted-items.mjs';
import { EffectChoices } from '../helpers/effect-choices.mjs';
import { MaterialsHelper } from '../helpers/materials-helper.mjs';
import { ItemNameTokens } from '../helpers/item-name-tokens.mjs';
import { VagabondChatCard } from '../helpers/chat-card.mjs';
import { ItemChatCards } from '../helpers/item-chat-cards.mjs';
import { RelicSlots } from '../helpers/relic-slots.mjs';
import { default as PerkChoiceDialog } from '../applications/perk-choice-dialog.mjs';
import { VagabondRollBuilder } from '../helpers/roll-builder.mjs';
import { VagabondDamagePipeline } from '../helpers/damage-pipeline.mjs';

/**
 * Item document for every item type: live `{token}` names, "This item" effects applied to the item itself,
 * roll data (with `clocks`), grants on add / revoke on remove.
 * @extends {Item}
 */
export class VagabondItem extends Item {
  /**
   * Augment the basic Item data model with additional dynamic data.
   */
  prepareData() {
    // As with the actor class, items are documents that can have their data
    // preparation methods overridden (such as prepareBaseData()).
    super.prepareData();
    // `{token}` in the stored name → live value; generic Materials show their worth (ItemNameTokens)
    const shown = ItemNameTokens.display(this);
    if (shown !== this._source.name) this.name = shown;
  }

  /**
   * Core v14 applies an item's effects only to its actor. Effects in the "This item" mode
   * (`flags.vagabond.applicationMode: 'self'`, always `transfer: false`) change the item itself instead —
   * e.g. override `system.metal` (made of another material) or ADD to `system.countsAs` (counts as Silvered).
   * Applied after base data and before derived data, so cost / slots / damage follow the new values.
   * @override
   */
  prepareEmbeddedDocuments() {
    super.prepareEmbeddedDocuments();
    this._applySelfEffects();
  }

  /**
   * Apply the item's "This item" effects to itself. Plain members (no #private): Foundry prepares data inside the
   * base constructor, before subclass private members exist. `_selfEffectKeys` = keys the last pass changed,
   * restored from source first (prepareData can run again without a reset).
   */
  _applySelfEffects() {
    for (const key of this._selfEffectKeys ?? []) {
      foundry.utils.setProperty(this, key, foundry.utils.deepClone(foundry.utils.getProperty(this._source, key)));
    }
    this._selfEffectKeys = [];
    const changes = [];
    for (const effect of this.effects) {
      if (effect.flags?.vagabond?.applicationMode !== 'self' || !effect.active) continue;
      for (const change of effect.system?.changes ?? []) {
        if (change.key) changes.push({ ...foundry.utils.deepClone(change), effect });
      }
    }
    if (!changes.length) return;
    changes.sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0));
    const ActiveEffectClass = CONFIG.ActiveEffect.documentClass;
    for (const change of changes) {
      ActiveEffectClass.applyChange(this, change, { replacementData: {} });
      this._selfEffectKeys.push(change.key);
    }
  }

  /**
   * Prepare a data object which defines the data schema used by dice roll commands against this Item
   * @override
   */
  getRollData() {
    // Starts off by populating the roll data with a shallow copy of `this.system`
    const rollData = { ...this.system };

    // Progress clocks: expose @clocks.<handle>.value in item formulas too.
    // (Embedded items already inherit these via rollData.actor below; this also
    // covers standalone item rolls that have no parent actor.)
    const PC = globalThis.vagabond?.documents?.ProgressClock;
    if (PC) rollData.clocks = PC.rollDataMap();

    // Quit early if there's no parent actor
    if (!this.actor) return rollData;

    // If present, add the actor's roll data
    rollData.actor = this.actor.getRollData();

    return rollData;
  }

  /**
   * Handle clickable rolls.
   * @param {Event} event   The originating click event
   * @param {Array} targetsAtRollTime   Targets captured at use time (optional)
   * @private
   */
  async roll(event, targetsAtRollTime = []) {
    const item = this;
    const label = `[${item.type}] ${item.name}`;

    // Unidentified item (disguise lock): players can't use it until revealed
    if (EquipmentHelper.isUseLocked(item)) return EquipmentHelper.warnUseLocked(item);

    // Check consumable requirements before using
    if (item.type === 'equipment') {
      const canUse = await this.checkConsumableRequirements();
      if (!canUse) {
        return; // Notification already shown in checkConsumableRequirements
      }
    }

    // If there's no roll data, send a chat message.
    if (!this.system.formula) {
      // Use VagabondChatCard for equipment items (gear, alchemicals, relics) and spells
      if (item.type === 'equipment' || item.type === 'spell') {
        await ItemChatCards.itemUse(this.actor, item, targetsAtRollTime);
        // Handle consumption after successful use (equipment only). Light-source
        // items are exempt — they are consumed on burn-out (clock expiry) by the
        // deleteJournalEntry hook, never on Use/Ignite.
        if (item.type === 'equipment' && !game.vagabond?.lightSource?.isLightItem?.(item)) {
          await this.handleConsumption();
        }
      } else if (item.type === 'container') {
        // Post container info to chat
        const costs = [];
        if (this.system.baseCost.gold > 0) costs.push(`${this.system.baseCost.gold}${game.i18n.localize('VAGABOND.Currency.Gold.abbr')}`);
        if (this.system.baseCost.silver > 0) costs.push(`${this.system.baseCost.silver}${game.i18n.localize('VAGABOND.Currency.Silver.abbr')}`);
        if (this.system.baseCost.copper > 0) costs.push(`${this.system.baseCost.copper}${game.i18n.localize('VAGABOND.Currency.Copper.abbr')}`);
        const costDisplay = costs.length > 0 ? costs.join(' ') : '—';

        const content = `
          <div class="vagabond-chat-card-v2">
            <div class="chat-card-header">
              <h3>${item.name}</h3>
            </div>
            <div class="chat-card-body">
              ${item.system.description ? `<div class="description">${item.system.description}</div>` : ''}
              <div class="container-stats">
                <p><strong>Slots:</strong> ${this.system.slots}</p>
                <p><strong>Capacity:</strong> ${this.system.currentCapacity} / ${this.system.capacity}</p>
                <p><strong>Cost:</strong> ${costDisplay}</p>
              </div>
            </div>
          </div>
        `;

        ChatMessage.create({
          speaker: ChatMessage.getSpeaker({ actor: this.actor }),
          content: content,
        });
      } else {
        // For other item types (ancestry, class, perk, etc), just post description
        await VagabondChatHelper.postMessage(this.actor, item.system.description ?? '');
      }
      if (this.actor && (item.type === 'equipment' || item.type === 'spell')) {
        Hooks.callAll('vagabond.actorActed', this.actor, { source: 'itemUse', itemId: item.id });
      }
    }
    // Otherwise, create a roll and send a chat message from it.
    else {
      // Retrieve roll data.
      const rollData = this.getRollData();

      // Invoke the roll and submit it to chat.
      const roll = new Roll(rollData.formula, rollData.actor);
      await roll.evaluate();

      // For equipment items with damage, use VagabondChatCard with targets
      if (item.type === 'equipment' && item.system.damageType && item.system.damageType !== '-') {
        const damageTypeKey = item.system.damageType;
        const damageTypeLabel = CONFIG.VAGABOND.damageTypes[damageTypeKey] || damageTypeKey;

        await new VagabondChatCard()
          .setActor(this.actor)
          .setItem(item)
          .setTitle(item.name)
          .addDamage(roll, damageTypeLabel, false, damageTypeKey)
          .setTargets(targetsAtRollTime)
          .send();
      } else {
        // Fallback to old behavior for items without damage types
        await VagabondChatHelper.postRoll(this.actor, roll, label);
      }

      // Handle consumption after successful use (light sources consume on
      // burn-out instead — see the non-formula branch above)
      if (item.type === 'equipment' && !game.vagabond?.lightSource?.isLightItem?.(item)) {
        await this.handleConsumption();
      }
      if (this.actor) {
        Hooks.callAll('vagabond.actorActed', this.actor, { source: 'itemUse', itemId: item.id });
      }
      return roll;
    }
  }

  /**
   * Check if this item can be used based on consumable requirements
   * @returns {Promise<boolean>} True if item can be used, false otherwise
   */
  async checkConsumableRequirements() {
    if (this.type !== 'equipment') return true;

    // An inert Mix (mixInertBehavior 'keep') can't be Used or thrown
    if (this.flags?.vagabond?.mix?.inert) {
      ui.notifications.warn(game.i18n.format('VAGABOND.Craft.Mix.InertBlocked', { name: this.name }));
      return false;
    }

    // If this item has a linked consumable, check if it's available
    if (this.system.linkedConsumable) {
      const linkedItem = this.actor?.items.get(this.system.linkedConsumable);
      if (!linkedItem || VagabondItem._chargesRemaining(linkedItem) <= 0) {
        ui.notifications.warn(`Cannot use ${this.name}: linked consumable ${linkedItem?.name || 'not found'} is exhausted.`);
        return false;
      }
    }
    // If this item is consumable and has no linked item, check its own charges
    else if (this.system.isConsumable && VagabondItem._chargesRemaining(this) <= 0) {
      ui.notifications.warn(`Cannot use ${this.name}: no charges remaining.`);
      return false;
    }

    return true;
  }

  /**
   * Remaining charges for consumption purposes: `uses.value` for multi-use
   * items (`uses.max > 0`), otherwise `quantity` (legacy single-use-per-stack).
   * @param {VagabondItem} item
   * @returns {number}
   */
  static _chargesRemaining(item) {
    return item.system.uses?.max > 0 ? item.system.uses.value : item.system.quantity;
  }

  /**
   * Spend one charge on `item`: drains `uses.value` for multi-use items
   * (never touches quantity — a depleted multi-use item just sits at 0
   * charges until manually restocked), otherwise decrements `quantity` and
   * deletes the item when it reaches 0 (legacy single-use behavior).
   * @param {VagabondItem} item
   * @returns {Promise<void>}
   */
  static async _consumeCharge(item) {
    if (item.system.uses?.max > 0) {
      const newValue = Math.max(0, item.system.uses.value - 1);
      await item.update({ 'system.uses.value': newValue });
    } else {
      const newQuantity = item.system.quantity - 1;
      if (newQuantity <= 0) {
        await item.delete();
      } else {
        await item.update({ 'system.quantity': newQuantity });
      }
    }
  }

  /**
   * Apply a pip click to a multi-use item's `uses.value`: clicking the pip at
   * the current fill boundary decrements it (spend), clicking any other pip
   * (filled or empty) sets the fill level to that pip (spend down to it, or
   * restore up to it). No-op on non-multi-use items (`uses.max === 0`).
   * @param {VagabondItem} item
   * @param {number} index  0-based pip index that was clicked
   * @returns {Promise<void>}
   */
  static async setUsesFromPipClick(item, index) {
    const max = item.system.uses?.max ?? 0;
    if (max <= 0) return;
    const current = item.system.uses.value ?? 0;
    const target = current === index + 1 ? index : index + 1;
    const newValue = Math.min(max, Math.max(0, target));
    await item.update({ 'system.uses.value': newValue });
  }

  /**
   * Handle consumption of this item or its linked consumable.
   * @returns {Promise<void>}
   */
  async handleConsumption() {
    if (this.type !== 'equipment') return;

    // The item was really used: Potions put their effects on the drinker (PotionHelper)
    await FeatureRules.run('itemConsumed', this);

    // If this item has a linked consumable, consume from that instead
    if (this.system.linkedConsumable) {
      const linkedItem = this.actor?.items.get(this.system.linkedConsumable);
      if (linkedItem) await VagabondItem._consumeCharge(linkedItem);
    }
    // Otherwise, if this item is consumable, consume from itself
    else if (this.system.isConsumable) {
      await VagabondItem._consumeCharge(this);
    }
    // Consumable Relics attached to this item are used up by its use
    if (this.system.relic?.powers?.some(p => p.consumable)) {
      await RelicSlots.spendConsumables(this);
    }
  }

  /**
   * Validate that this weapon can attack
   * @param {{allowUnequipped?: boolean}} [options] allowUnequipped: thrown attacks
   * @throws {Error} If weapon is not equipped or not a weapon
   */
  validateCanAttack({ allowUnequipped = false } = {}) {
    // Check if this is a weapon (legacy weapon item OR equipment with equipmentType='weapon')
    const isWeapon = (this.type === 'weapon') ||
                    (this.type === 'equipment' && this.system.equipmentType === 'weapon');

    // A thrown Alchemical Item attacks straight from the inventory (no equip)
    if (EquipmentHelper.isThrownAlchemical(this)) return;
    if (!isWeapon) {
      throw new Error('Not a weapon');
    }
    const equipmentState = this.system.equipmentState || 'unequipped';
    if (!allowUnequipped && equipmentState === 'unequipped') {
      throw new Error(`${this.name} is not equipped. Equip it first to attack.`);
    }
  }

  /**
   * This function runs AUTOMATICALLY after an item is created.
   * Handle choice-based perks (New Training, Advancement, etc.)
   */
  async _onCreate(data, options, userId) {
    await super._onCreate(data, options, userId);

    console.log(`Vagabond | _onCreate fired for item "${this.name}" (type: ${this.type})`);

    // A Materials bundle arriving beside another (bought, traded, dropped) merges into one
    if (this.type === 'equipment' && this.system.craftMaterial?.enabled && this.parent
        && userId === game.user.id) {
      MaterialsHelper.queueConsolidate(this.parent);
    }

    // An Ancestry / Class grants its items (Draken Breath Attack…) however it was added
    if ((this.type === 'ancestry' || this.type === 'class') && userId === game.user.id) {
      await GrantedItems.grantOnAdd(this);
      if (this.type === 'ancestry') await EffectChoices.onAdd(this);
      return;
    }

    // Only handle perks
    if (this.type !== 'perk') return;

    console.log(`Vagabond | Processing perk "${this.name}"`, {
      userId,
      gameUserId: game.user.id,
      hasParent: !!this.parent,
      choiceConfig: this.system.choiceConfig
    });

    // Only prompt for the user who created the item
    if (userId !== game.user.id) return;

    // Only handle perks that require choices
    if (!this.system.choiceConfig || this.system.choiceConfig.type === 'none') return;

    // Must be on an actor
    if (!this.parent) return;

    let choice = this.system.choiceConfig.selected;
    console.log(`Vagabond | Perk "${this.name}" - Choice already selected:`, choice || '(none)');

    // If choice was already made (e.g., from character builder), skip dialog
    if (!choice) {
      // Import dialog class

      // Show choice dialog
      choice = await PerkChoiceDialog.show(this, this.parent);

      if (!choice) {
        // User cancelled - remove the perk
        ui.notifications.info(`${this.name} was not added - no selection made.`);
        await this.delete();
        return;
      }

      // Store the choice
      await this.update({
        'system.choiceConfig.selected': choice
      });
    }

    // Update perk name to show selection (use proper label)
    const choiceLabel = await this._getChoiceLabel(choice);
    const currentName = this.name;

    // Only update name if it doesn't already include the selection
    if (!currentName.includes(choiceLabel)) {
      // Remove old UUID from name if present (from character builder)
      const cleanName = currentName.replace(/\s*\(.*?\)\s*$/, '').trim();
      await this.update({
        name: `${cleanName} (${choiceLabel})`
      });
    }

    // Create Active Effect or spell based on choice
    await this._createChoiceEffect(choice);

    ui.notifications.info(`${this.name} added with selection: ${choiceLabel}`);
  }

  /**
   * Get human-readable label for a choice value
   * @param {string} choice - The choice value (e.g., "arcana", "might", spell UUID)
   * @returns {Promise<string>} Human-readable label
   * @private
   */
  async _getChoiceLabel(choice) {
    const choiceType = this.system.choiceConfig?.type;

    switch (choiceType) {
      case 'skill':
        return game.i18n.localize(CONFIG.VAGABOND.skills[choice] || choice);

      case 'weaponSkill':
        return game.i18n.localize(CONFIG.VAGABOND.weaponSkills[choice.charAt(0).toUpperCase() + choice.slice(1)] || choice);

      case 'stat':
        return game.i18n.localize(CONFIG.VAGABOND.stats[choice] || choice);

      case 'spell':
        // Resolve spell UUID to name
        try {
          const spell = await fromUuid(choice);
          return spell?.name || choice;
        } catch (error) {
          console.warn(`Failed to resolve spell UUID: ${choice}`, error);
          return choice;
        }

      default:
        return choice;
    }
  }

  /**
   * Create Active Effect based on player's choice
   * For spell choices, creates the spell item instead of an effect
   * @param {string} choice - The selected choice value
   * @private
   */
  async _createChoiceEffect(choice) {
    const config = this.system.choiceConfig;

    // Special handling for spell selection
    if (config.type === 'spell') {
      console.log(`Vagabond | Creating spell from choice: ${choice}`);
      try {
        // Resolve the spell UUID
        console.log(`Vagabond | Resolving spell UUID: ${choice}`);
        const spell = await fromUuid(choice);
        if (!spell) {
          console.error(`Vagabond | Failed to resolve spell UUID: ${choice}`);
          ui.notifications.warn(`Failed to load spell: ${choice}`);
          return;
        }

        console.log(`Vagabond | Resolved spell: ${spell.name}`, spell);

        // Create the spell on the character
        const spellData = spell.toObject();

        // Auto-favorite the spell for easy access
        spellData.system.favorite = true;

        console.log(`Vagabond | Creating spell on actor: ${this.parent.name}`, spellData);

        // Create the spell item on the actor
        await this.parent.createEmbeddedDocuments('Item', [spellData]);

        console.log(`Vagabond | Spell "${spell.name}" successfully created`);
        ui.notifications.info(`Spell "${spell.name}" has been added to your character.`);
      } catch (error) {
        console.error('Vagabond | Failed to add spell from perk:', error);
        ui.notifications.error(`Failed to add spell. See console for details.`);
      }
      return;
    }

    // For non-spell choices, create Active Effect (existing behavior)
    // Only create effect if targetField is configured
    if (!config.targetField || config.targetField.trim() === '') {
      console.warn(`Vagabond | Perk "${this.name}" has no targetField configured. No Active Effect will be created.`);
      return; // No effect to create
    }

    // Build attribute key by replacing {choice} placeholder
    let attributeKey = config.targetField.replace('{choice}', choice);

    console.log(`Vagabond | Creating Active Effect for perk "${this.name}"`, {
      targetField: config.targetField,
      attributeKey,
      effectMode: config.effectMode,
      effectValue: config.effectValue,
      choice
    });

    // Create the effect
    try {
      await this.createEmbeddedDocuments('ActiveEffect', [{
        name: `${this.name} Effect`,
        img: this.img,
        description: this.system?.description || '',
        disabled: false,
        system: {
          changes: [{
            key: attributeKey,
            type: effectModeToChangeType(config.effectMode),
            value: config.effectValue
          }]
        },
        flags: {
          vagabond: {
            applicationMode: 'permanent'
          }
        }
      }]);
      console.log(`Vagabond | Active Effect created successfully for "${this.name}"`);
    } catch (error) {
      console.error(`Vagabond | Failed to create Active Effect for "${this.name}":`, error);
      ui.notifications.error(`Failed to create effect for ${this.name}. See console for details.`);
    }
  }

  /**
   * Override updateSource to handle partial ancestry trait updates from prose-mirror collaborate.
   * When collaborate autosaves a trait description it sends a sparse key like
   * { 'system.traits.0.description': '...' }. Foundry's ArrayField can't validate a sparse
   * object — it would reconstruct the array with only that one field, losing everything else.
   * We intercept here, merge the partial update into the full current traits array, and pass
   * the complete array to the parent so validation succeeds.
   * @override
   */
  updateSource(changes, options = {}) {
    // Prose-mirror collaborate autosave sends sparse dot-notation keys like
    // { 'system.traits.0.description': '...' } or { 'system.levelFeatures.0.description': '...' }.
    // Foundry's ArrayField validation fails on sparse objects, so we intercept here,
    // merge the partial update into the current complete array, and pass the full array instead.
    const arrayFields = {
      ancestry: { pattern: /^system\.traits\.(\d+)\./, field: 'system.traits', current: () => this.system?.traits ?? [] },
      class:    { pattern: /^system\.levelFeatures\.(\d+)\./, field: 'system.levelFeatures', current: () => this.system?.levelFeatures ?? [] },
    };

    const cfg = arrayFields[this.type];
    if (cfg) {
      const hasSparse = Object.keys(changes).some(k => cfg.pattern.test(k));
      if (hasSparse) {
        const expanded = foundry.utils.expandObject(changes);
        const fieldKey = cfg.field.split('.')[1]; // 'traits' or 'levelFeatures'
        const sparseArray = expanded?.system?.[fieldKey];

        if (sparseArray && !Array.isArray(sparseArray)) {
          const merged = foundry.utils.deepClone(cfg.current());
          for (const [idx, update] of Object.entries(sparseArray)) {
            const i = parseInt(idx);
            if (!isNaN(i) && merged[i]) {
              foundry.utils.mergeObject(merged[i], update, { inplace: true });
            }
          }
          const newChanges = Object.fromEntries(
            Object.entries(changes).filter(([k]) => !cfg.pattern.test(k))
          );
          newChanges[cfg.field] = merged;
          return super.updateSource(newChanges, options);
        }
      }
    }

    return super.updateSource(changes, options);
  }

  /** @override */
  async _preCreate(data, options, user) {
    if ((await super._preCreate(data, options, user)) === false) return false;
    // A weapon entering a character's inventory starts on the allowed attack
    // skill with the lowest difficulty for that character. After that the
    // player owns the choice (locked-sheet dropdown) — never recomputed.
    if (this.parent?.type === 'character' && EquipmentHelper.isWeapon(this)
        && EquipmentHelper.attackSkillOptions(this).length > 1) {
      this.updateSource({ 'flags.vagabond.preferredSkill': EquipmentHelper.bestAttackSkill(this, this.parent) });
    }
    // Materials bundle: seed remaining spendable copper from cost, once, unless
    // creation data already specified a value (e.g. a partial-bundle duplicate).
    if (this.type === 'equipment' && this.system.craftMaterial?.enabled
        && foundry.utils.getProperty(data, 'system.craftMaterial.value') === undefined) {
      this.updateSource({ 'system.craftMaterial.value': CurrencyHelper.toCopper(this.system.cost) });
    }
  }

  /**
   * This function runs AUTOMATICALLY whenever an item is updated.
   */
  async _preUpdate(changed, options, user) {
    await super._preUpdate(changed, options, user);

    // 2. Check: "Is the user changing the Grip?"
    if (foundry.utils.hasProperty(changed, "system.grip")) {
      const newGrip = foundry.utils.getProperty(changed, "system.grip");

      // 3. Logic: re-derive an EQUIPPED weapon's state from its new grip, so a
      // "2H" state can't get stuck on a 1H weapon (or hands on a Zero Grip one).
      // Unequipped weapons stay unequipped. Versatile keeps its current state.
      const curState = foundry.utils.getProperty(changed, "system.equipmentState") ?? this.system.equipmentState;
      const gripState = { "1H": "oneHand", "2H": "twoHands", "0": "worn" }[newGrip];
      // Items in Belt ('worn') stay there — they aren't held.
      if (gripState && curState && curState !== "unequipped" && curState !== "worn") {
        foundry.utils.setProperty(changed, "system.equipmentState", gripState);
      }
    }

    // If handsRequired changes on an EQUIPPED non-weapon, re-derive its state
    // (worn ⇄ oneHand ⇄ twoHands). Hand-limit overflow from this direct write
    // is healed by sanitizeHandLimit on the next sheet/HUD render.
    if (this.type === 'equipment' && this.system.equipmentType !== 'weapon'
        && foundry.utils.hasProperty(changed, 'system.handsRequired')) {
      const cur = foundry.utils.getProperty(changed, 'system.equipmentState') ?? this.system.equipmentState;
      if (cur && cur !== 'unequipped') {
        const hr = foundry.utils.getProperty(changed, 'system.handsRequired');
        foundry.utils.setProperty(changed, 'system.equipmentState',
          hr === 2 ? 'twoHands' : hr === 1 ? 'oneHand' : 'worn');
      }
    }

    // A 0-Slot stack holds at most zeroSlotStackSize (10 = 1 Slot). Typing / clicking a bigger
    // quantity clamps this card and moves the excess into other cards. Done here (not in
    // `_onUpdate`) because custom options don't reliably survive to `_onUpdate`; this hook only
    // runs on the client that made the edit, so it can't double up.
    if (this.type === 'equipment' && this.parent?.documentName === 'Actor'
        && foundry.utils.hasProperty(changed, 'system.quantity') && isStackableZeroSlot(this)) {
      const wanted = Number(foundry.utils.getProperty(changed, 'system.quantity')) || 0;
      const cap = EquipmentHelper.zeroSlotStackCap(this);
      if (wanted > cap) {
        foundry.utils.setProperty(changed, 'system.quantity', cap);
        // The item sheet autosaves with render:false — force a refresh so its field shows the clamped value
        options.render = true;
        await EquipmentHelper.splitStackOverflow(this, wanted - cap);
      }
    }

    // Curse (Handling "Cursed", GM only): a Cursed item always Requires Bound (its diamond is how it gets
    // stuck); players can neither lift the curse nor drop the Bond requirement of a cursed item.
    if (this.type === 'equipment') {
      const relic = this.system.relic ?? {};
      if (!game.user.isGM) {
        if (foundry.utils.hasProperty(changed, 'system.relic.cursed')) foundry.utils.setProperty(changed, 'system.relic.cursed', relic.cursed);
        const cursedNow = relic.cursed || (relic.powers ?? []).some(p => p.cursed);
        if (cursedNow && foundry.utils.getProperty(changed, 'system.relic.requiresBond') === false) {
          foundry.utils.setProperty(changed, 'system.relic.requiresBond', true);
        }
      }
      if (foundry.utils.getProperty(changed, 'system.relic.cursed') === true) {
        foundry.utils.setProperty(changed, 'system.relic.requiresBond', true);
      }
      // Legacy `requiresBound` mirrors the source too, or migrateData would turn an unticked Bond back on
      if (foundry.utils.hasProperty(changed, 'system.relic.requiresBond')) {
        foundry.utils.setProperty(changed, 'system.requiresBound', !!foundry.utils.getProperty(changed, 'system.relic.requiresBond'));
      }
    }

    // Unidentified item (disguise lock): players can't equip it until revealed
    if (this.type === 'equipment' && foundry.utils.hasProperty(changed, 'system.equipmentState')
        && foundry.utils.getProperty(changed, 'system.equipmentState') !== 'unequipped'
        && this.system.equipmentState === 'unequipped' && EquipmentHelper.isUseLocked(this, game.user)) {
      EquipmentHelper.warnUseLocked(this);
      return false;
    }

    // Bound cursed item: players can't take it off (single choke point under equipWithHandLimit)
    if (this.type === 'equipment' && foundry.utils.getProperty(changed, 'system.equipmentState') === 'unequipped'
        && this.system.equipmentState !== 'unequipped' && EquipmentHelper.isCurseLocked(this, game.user)) {
      EquipmentHelper.warnCurseLocked(this);
      return false;
    }

    // Keep the stored `equipped` boolean in lockstep with equipmentState (it
    // is a derived mirror at runtime; syncing the SOURCE prevents migrateData
    // from re-converting a deliberately-unequipped legacy item back to 'worn'
    // on the next reload).
    if (this.type === 'equipment' && foundry.utils.hasProperty(changed, 'system.equipmentState')) {
      const st = foundry.utils.getProperty(changed, 'system.equipmentState');
      foundry.utils.setProperty(changed, 'system.equipped', st !== 'unequipped');
    }

    // Same reasoning as above, for the relic bound mirror (docs/crafting-plan.md
    // §4.4): keep the legacy `bound` boolean in lockstep with relic.boundTo so
    // prepareDerivedData's migration fallback doesn't re-derive a stale `boundTo`
    // from a `bound:true` that was never cleared, silently re-binding an item the
    // player just unbound.
    if (this.type === 'equipment' && foundry.utils.hasProperty(changed, 'system.relic.boundTo')) {
      const boundTo = foundry.utils.getProperty(changed, 'system.relic.boundTo');
      // Cursed (its own curse or a Cursed Relic attached): permanently Bound until the curse is removed
      // (book: a Ritual) — only the GM can unbind. Single choke point for sheet diamond, menus, macros.
      const relic = this.system.relic ?? {};
      const cursed = relic.cursed || (relic.powers ?? []).some(p => p.cursed);
      if (!boundTo && relic.boundTo && cursed && !game.user.isGM) {
        ui.notifications.warn(game.i18n.format('VAGABOND.Item.Relic.Slots.CursedBound', { name: this.name }));
        return false;
      }
      foundry.utils.setProperty(changed, 'system.bound', !!boundTo);
    }

    // Multi-use tracking: when `uses.max` changes without an explicit `uses.value`
    // in the same update, keep value in sync — a full item stays full when its max
    // grows/shrinks, and value is clamped down if it would exceed the new max.
    // A partially-spent item (value between 0 and old max) is left untouched.
    if (this.type === 'equipment' && foundry.utils.hasProperty(changed, 'system.uses.max')
        && !foundry.utils.hasProperty(changed, 'system.uses.value')) {
      const newMax = foundry.utils.getProperty(changed, 'system.uses.max');
      const curMax = this.system.uses?.max ?? 0;
      const curValue = this.system.uses?.value ?? 0;
      if (curValue === curMax || curValue > newMax) {
        foundry.utils.setProperty(changed, 'system.uses.value', newMax);
      }
    }

    // Materials bundle: `craftMaterial.value` (the spendable pool) and `baseCost`
    // (what the item shows as its price) are meant to read the same — spending
    // Materials in a Craft/Alchemy check (MaterialsHelper) writes both together.
    // A manual edit of Cost on the item sheet only touches `baseCost`, so mirror
    // it into `craftMaterial.value` here — this is how a GM "restocks" a
    // half-spent bundle: just type the price back up to 1g.
    if (this.type === 'equipment' && this.system.craftMaterial?.enabled
        && foundry.utils.hasProperty(changed, 'system.baseCost')
        && !foundry.utils.hasProperty(changed, 'system.craftMaterial.value')) {
      const newCost = foundry.utils.mergeObject(
        foundry.utils.deepClone(this.system.baseCost),
        foundry.utils.getProperty(changed, 'system.baseCost'),
        { inplace: false },
      );
      foundry.utils.setProperty(changed, 'system.craftMaterial.value', CurrencyHelper.toCopper(newCost));
    }
  }

  /**
   * This function runs AUTOMATICALLY after an item is deleted.
   * Removes any Active Effects on the parent actor whose origin is this item.
   * This cleans up effects that may have been transferred to the actor via the
   * built-in Foundry transfer mechanism.
   */
  async _onDelete(options, userId) {
    await super._onDelete(options, userId);

    // Only run on the triggering client to avoid duplicate operations
    if (userId !== game.user.id) return;

    // Items granted by a removed Ancestry / Class go with it
    if (this.type === 'ancestry' || this.type === 'class') await GrantedItems.revokeOnRemove(this);

    // Remove any actor-level effects that originated from this item
    if (this.parent?.documentName === 'Actor') {
      const actor = this.parent;
      const itemUuid = this.uuid;

      const effectIdsToDelete = actor.effects
        .filter(e => e.origin === itemUuid)
        .map(e => e.id);

      if (effectIdsToDelete.length > 0) {
        await actor.deleteEmbeddedDocuments('ActiveEffect', effectIdsToDelete);
      }
    }
  }

  /**
   * This function runs AUTOMATICALLY before an item is deleted.
   * For containers with items, show a confirmation dialog.
   */
  async _preDelete(options, user) {
    await super._preDelete(options, user);

    // Bound cursed item: only the GM can get rid of it
    if (this.parent?.documentName === 'Actor' && EquipmentHelper.isCurseLocked(this, game.user)) {
      EquipmentHelper.warnCurseLocked(this);
      return false;
    }

    // Check if this is a container with items
    if (this.type === 'container' && this.system.items && this.system.items.length > 0) {
      // Only show dialog if not already confirmed
      if (!options.containerDeleteConfirmed) {
        const itemCount = this.system.items.length;
        const confirmed = await foundry.applications.api.DialogV2.confirm({
          window: { title: 'Delete Container' },
          content: `<p>This container holds <strong>${itemCount}</strong> item${itemCount !== 1 ? 's' : ''}.</p><p>Are you sure you want to delete <strong>${this.name}</strong> and all items inside?</p><p>This action cannot be undone.</p>`,
          rejectClose: false,
          modal: true
        });

        if (!confirmed) {
          // Cancel the deletion
          return false;
        }

        // Delete all items from the container
        if (this.actor) {
          for (const containerItem of this.system.items) {
            if (containerItem.itemId) {
              const item = this.actor.items.get(containerItem.itemId);
              if (item) {
                await item.delete();
              }
            }
          }
        }
      }
    }
  }

  /**
   * Check if this weapon is equipped
   * @returns {boolean} True if weapon is equipped (one-hand or two-hands)
   */
  get isEquipped() {
    // Check if this is a weapon (legacy weapon item OR equipment with equipmentType='weapon')
    const isWeapon = (this.type === 'weapon') ||
                    (this.type === 'equipment' && this.system.equipmentType === 'weapon');
    if (!isWeapon) return false;

    const equipmentState = this.system.equipmentState || 'unequipped';
    return equipmentState !== 'unequipped';
  }

  /**
   * Roll an attack with this weapon
   * @param {VagabondActor} actor - The actor making the attack
   * @param {{allowUnequipped?: boolean, skillKey?: string|null, thrown?: boolean}} [options]
   *   allowUnequipped: thrown attacks. skillKey: skill to roll (default: this.system.weaponSkill).
   *   thrown: a ranged attack, never a Close one, whatever the weapon's range.
   * @returns {Promise<Object>} Attack result with roll, difficulty, isHit, isCritical, weaponSkill, thrown
   */
  async rollAttack(actor, favorHinder = 'none', difficultyOverride = null, { allowUnequipped = false, skillKey = null, thrown = false } = {}) {
    if (EquipmentHelper.isUseLocked(this)) {
      EquipmentHelper.warnUseLocked(this);
      return null;
    }
    this.validateCanAttack({ allowUnequipped });

    // Get roll data WITH this item's "on-use" effects applied
    // This allows weapon properties like "Keen" to affect only this weapon's rolls
    const targets = Array.from(game.user.targets);
    const rollData = actor.getRollDataWithItemEffects(this, { targets: targets.map(t => t.actor).filter(Boolean) });

    // Get the weapon skill and difficulty
    // The weaponSkill field can be:
    // 1. A weapon skill (melee, brawl, finesse, ranged) - now in actor.system.skills
    // 2. A regular skill (arcana, craft, etc.) - from actor.system.skills
    // 3. A save (reflex, endure, will) - from actor.system.saves
    const weaponSkillKey = skillKey ?? this.system.weaponSkill;
    let weaponSkill = rollData.skills?.[weaponSkillKey] ||
                      rollData.saves?.[weaponSkillKey];
    const difficulty = difficultyOverride ?? (weaponSkill?.difficulty || 10);

    // Status votes vs the target (Vulnerable, Invisible, Prone) are merged net-count BEFORE rolling.
    // Only the first target is consulted (multi-target attacks ignore targets 2..n).
    // Every Favor / Hinder vote is collected first and merged ONCE (net count). Merging a partial
    // result again would collapse e.g. two Favors into one and drop votes added earlier.
    // Unconditional Favor on Attacks (system.favorChecks, e.g. Virtuoso: Valor, Fighter: Momentum)
    const votes = [favorHinder, VagabondRollBuilder.checkFavorVote(actor, 'attack')];
    // Status votes vs the first target (Vulnerable, Invisible, Prone — VagabondRollBuilder.targetingVotes).
    // A throw is never Melee.
    const isMeleeAttack = !thrown && VagabondChatCard.attackTypeForWeaponSkill(weaponSkillKey) === 'melee';
    if (targets.length > 0) {
      // Attacker-side situational Favor (CONFIG.VAGABOND.attackFavorRules, e.g. Bloodthirsty)
      votes.push(VagabondRollBuilder.attackFavorVote(actor, targets.map(t => t.actor).filter(Boolean)));
    }
    votes.push(...VagabondRollBuilder.targetingVotes(actor, targets[0]?.actor ?? null, { melee: isMeleeAttack }));
    const effectiveFavorHinder = VagabondRollBuilder.mergeFavorHinder(...votes);

    // Use centralized roll builder with modified roll data and effective favor/hinder
    const roll = await VagabondRollBuilder.buildAndEvaluateD20WithRollData(rollData, effectiveFavorHinder);

    // Check if the attack succeeds
    const isHit = roll.total >= difficulty;

    // Check for auto-crit conditions (Unconscious: close attacks auto-crit)
    let forceCritical = false;
    if (targets.length > 0) {
      const targetActor = targets[0].actor;
      if (targetActor) {
        const closeAttacksAutoCrit = targetActor.system.defenderStatusModifiers?.closeAttacksAutoCrit || false;
        // Check if this is a close attack (weapon range = 'close'; a throw never is)
        const isCloseAttack = !thrown && this.system.range === 'close';
        if (closeAttacksAutoCrit && isCloseAttack) {
          forceCritical = true;
        }
      }
    }

    // Check critical - ONLY the d20 result, not including favor/hinder
    // ✅ CRITICAL: Use type-specific crit threshold from rollData
    const critNumber = VagabondRollBuilder.calculateCritThreshold(rollData, weaponSkillKey);
    const d20Term = roll.terms.find(term => term.constructor.name === 'Die' && term.faces === 20);
    const d20Result = d20Term?.results?.[0]?.result || 0;
    // Hunter's Mark: against the Mark a Bonus can push the result into the Crit range
    const critByBonus = !!targets[0]?.actor && HunterHelper.critsByBonus(actor, targets[0].actor);
    const isCritical = forceCritical || (d20Result >= critNumber) || (critByBonus && roll.total >= critNumber);

    return {
      roll,
      difficulty,
      isHit,
      isCritical,
      critNumber, // Pass used threshold for display/debugging
      weaponSkill,
      weaponSkillKey,
      thrown,
      favorHinder: effectiveFavorHinder, // Use modified favor/hinder (includes target's modifier)
    };
  }

  /**
   * Roll damage with this weapon
   * @param {VagabondActor} actor - The actor making the damage roll
   * @param {boolean} isCritical - Whether this was a critical hit
   * @param {string} statKey - The stat used for the attack (for crit bonus)
   * @returns {Promise<Roll>} The damage roll
   */
  async rollDamage(actor, isCritical = false, statKey = null, targetsAtRollTime = [], dieOverride = null, skillKey = null) {
    // Thrown Alchemical Item: its own damage through the alchemical bucket
    // (Potency etc.), plus the crit stat bonus like any attack. One choke point
    // for auto-rolled damage, the card's Roll Damage button and Luck rerolls.
    if (EquipmentHelper.isThrownAlchemical(this)) {
      return VagabondDamagePipeline.rollDamage({
        actor,
        item: this,
        baseFormula: this.system.damageAmount,
        sourceType: 'alchemical',
        damageType: this.system.damageType,
        isCritical,
        statKey,
        targets: targetsAtRollTime,
      });
    }

    // Check if this is a weapon (legacy weapon item OR equipment with equipmentType='weapon')
    const isWeapon = (this.type === 'weapon') ||
                    (this.type === 'equipment' && this.system.equipmentType === 'weapon');

    if (!isWeapon) {
      throw new Error('Not a weapon');
    }

    // Cleave: die stepped down one size per extra Target beyond the first (see
    // roll-handler.mjs rollWeapon, which computes dieOverride from weaponDieSteps).
    const damageFormula = dieOverride
      ? this.system.currentDamage.replace(/d\d+/i, `d${dieOverride}`)
      : this.system.currentDamage;

    // No damage formula — weapon has no damage (e.g. Grapple, Net). "-" is the
    // stored "no damage" placeholder and is not a valid Roll formula.
    const trimmed = damageFormula?.trim();
    if (!trimmed || trimmed === '-') return null;

    const weaponSkillKey = skillKey ?? this.system.weaponSkill;
    const dieSizeBonus = actor.system[`${weaponSkillKey}DamageDieSizeBonus`] || 0;

    return VagabondDamagePipeline.rollDamage({
      actor,
      item: this,
      baseFormula: damageFormula,
      sourceType: 'weapon',
      damageType: this.system.currentDamageType || this.system.damageType,
      isCritical,
      statKey,
      dieSizeBonus,
      skillKey: weaponSkillKey,
      targets: targetsAtRollTime,
    });
  }
}
