/**
 * Custom Active Effect Configuration Sheet for Vagabond
 * Adds application mode selection for controlling when effects apply
 */
export default class VagabondActiveEffectConfig extends foundry.applications.sheets.ActiveEffectConfig {

  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["vagabond", "active-effect-config"],
    // Wider than core's 560 so long attribute keys (system.bonuses.rest.short…) stay readable
    position: { width: 680 }
  };

  /** @override */
  static PARTS = {
    ...super.PARTS,
    vagabondFields: {
      template: "systems/vagabond/templates/effects/active-effect-config-fields.hbs"
    }
  };

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);

    // Get current application mode (default to 'permanent')
    const currentMode = this.document.flags.vagabond?.applicationMode || 'permanent';

    // Get smart default based on parent item type
    const parentItem = this.document.parent;
    const smartDefaultKey = parentItem?.type ?
      CONFIG.VAGABOND.defaultApplicationModes[parentItem.type] || 'permanent' :
      'permanent';

    // Add Vagabond-specific context
    context.vagabond = {
      applicationMode: currentMode,
      applicationModes: CONFIG.VAGABOND.effectApplicationModes,
      smartDefaultKey: smartDefaultKey,
      smartDefaultMode: CONFIG.VAGABOND.effectApplicationModes[smartDefaultKey],
      parentItemType: parentItem?.type || null,
      parentItemName: parentItem?.name || null
    };

    return context;
  }

  /** @override */
  async _preparePartContext(partId, context, options) {
    context = await super._preparePartContext(partId, context, options);

    // For the vagabondFields part, we don't need additional prep
    // The context is already prepared in _prepareContext

    return context;
  }

  /** @override */
  _onRender(context, options) {
    super._onRender(context, options);

    // Add change listener for application mode to show/hide hints
    const modeSelect = this.element.querySelector('[name="flags.vagabond.applicationMode"]');
    if (modeSelect) {
      modeSelect.addEventListener('change', (event) => {
        this._updateApplicationModeHint(event.target.value);
      });

      // Initialize hint on render
      this._updateApplicationModeHint(modeSelect.value);
    }

    // Add formula autocomplete to effect value fields
    this._addFormulaAutocomplete();

    // Full attribute key on hover — the key column can still truncate very long paths
    for (const keyInput of this.element.querySelectorAll('input[name^="system.changes."][name$=".key"]')) {
      keyInput.title = keyInput.value;
      keyInput.addEventListener('input', () => { keyInput.title = keyInput.value; });
    }
  }

  /**
   * Update the hint text when application mode changes
   * @param {string} mode - The selected application mode
   * @private
   */
  _updateApplicationModeHint(mode) {
    const hintElement = this.element.querySelector('.application-mode-hint');
    if (!hintElement) return;

    const modeConfig = CONFIG.VAGABOND.effectApplicationModes[mode];
    if (modeConfig) {
      hintElement.textContent = game.i18n.localize(modeConfig.hint);
    }
  }

  /**
   * Add formula autocomplete to effect value fields
   * @private
   */
  _addFormulaAutocomplete() {
    const STATUS_ARRAY_FIELDS = new Set([
      'system.statusResistances',
      'system.statusImmunities',
    ]);
    const DAMAGE_TYPE_FIELDS = new Set(['system.immunities', 'system.weaknesses', 'system.damageResistances']);
    const FAVOR_RULE_FIELDS = new Set(['system.attackFavorVs']);
    const FAVOR_CHECK_FIELDS = new Set(['system.favorChecks']);
    const SAVE_KEY_FIELDS = new Set(['system.saveRollsTwice']);

    // v14: change rows are stored at system.changes.N.* (was top-level changes.N.*)
    const valueInputs = this.element.querySelectorAll('input[name^="system.changes."][name$=".value"]');

    valueInputs.forEach(input => {
      const datalistId = `formula-suggestions-${foundry.utils.randomID()}`;
      const datalist = document.createElement('datalist');
      datalist.id = datalistId;
      input.setAttribute('list', datalistId);
      input.setAttribute('autocomplete', 'off');
      input.parentElement.appendChild(datalist);

      // Derive the key input name from the value input name (e.g. "changes.0.value" → "changes.0.key")
      const keyName = input.getAttribute('name').replace(/\.value$/, '.key');
      const keyInput = this.element.querySelector(`input[name="${keyName}"]`);

      const populateDatalist = (keyValue) => {
        datalist.innerHTML = '';
        if (STATUS_ARRAY_FIELDS.has(keyValue)) {
          // Show status condition IDs
          input.setAttribute('placeholder', 'Status ID (e.g., burning, poisoned)');
          Object.keys(CONFIG.VAGABOND.statusConditions ?? {}).forEach(statusId => {
            const label = game.i18n.localize(CONFIG.VAGABOND.statusConditions[statusId]);
            const option = document.createElement('option');
            option.value = statusId;
            option.textContent = label;
            datalist.appendChild(option);
          });
        } else if (DAMAGE_TYPE_FIELDS.has(keyValue)) {
          // Damage type keys (CONFIG.VAGABOND.damageTypes)
          input.setAttribute('placeholder', 'Damage type (e.g., fire, cold)');
          Object.entries(CONFIG.VAGABOND.damageTypes ?? {}).forEach(([typeKey, label]) => {
            if (typeKey === '-') return;
            const option = document.createElement('option');
            option.value = typeKey;
            option.textContent = game.i18n.localize(label);
            datalist.appendChild(option);
          });
        } else if (FAVOR_RULE_FIELDS.has(keyValue)) {
          // Show attack-favor rule keys (CONFIG.VAGABOND.attackFavorRules)
          input.setAttribute('placeholder', 'Rule key (e.g., wounded)');
          Object.entries(CONFIG.VAGABOND.attackFavorRules ?? {}).forEach(([ruleKey, rule]) => {
            const option = document.createElement('option');
            option.value = ruleKey;
            option.textContent = game.i18n.localize(rule.label);
            datalist.appendChild(option);
          });
        } else if (FAVOR_CHECK_FIELDS.has(keyValue)) {
          input.setAttribute('placeholder', 'attack, cast or save');
          ['attack', 'cast', 'save'].forEach(kind => {
            const option = document.createElement('option');
            option.value = kind;
            option.textContent = kind;
            datalist.appendChild(option);
          });
        } else if (keyValue === 'system.senses') {
          input.setAttribute('placeholder', 'Sense key (e.g., darksight)');
          Object.entries(CONFIG.VAGABOND.senses ?? {}).forEach(([senseKey, label]) => {
            const option = document.createElement('option');
            option.value = senseKey;
            option.textContent = game.i18n.localize(label);
            datalist.appendChild(option);
          });
        } else if (keyValue === 'system.markRules') {
          input.setAttribute('placeholder', 'keenVicious, critByBonus or weak');
          ['keenVicious', 'critByBonus', 'weak'].forEach(rule => {
            const option = document.createElement('option');
            option.value = rule;
            option.textContent = rule;
            datalist.appendChild(option);
          });
        } else if (keyValue === 'system.hexRules') {
          input.setAttribute('placeholder', 'soulLink or weak');
          ['soulLink', 'weak'].forEach(rule => {
            const option = document.createElement('option');
            option.value = rule;
            option.textContent = rule;
            datalist.appendChild(option);
          });
        } else if (keyValue === 'system.critExplodeSkills' || keyValue === 'system.critIgnoresArmorSkills') {
          input.setAttribute('placeholder', 'Weapon skill key (e.g., ranged)');
          (CONFIG.VAGABOND.homebrew?.skills ?? []).filter(s => s.isWeaponSkill).forEach(skill => {
            const option = document.createElement('option');
            option.value = skill.key;
            option.textContent = skill.label ? game.i18n.localize(skill.label) : skill.key;
            datalist.appendChild(option);
          });
        } else if (SAVE_KEY_FIELDS.has(keyValue)) {
          input.setAttribute('placeholder', 'Save key (e.g., reflex)');
          (CONFIG.VAGABOND.homebrew?.saves ?? []).forEach(save => {
            const option = document.createElement('option');
            option.value = save.key;
            option.textContent = save.label ? game.i18n.localize(save.label) : save.key;
            datalist.appendChild(option);
          });
        } else {
          // Default: formula suggestions
          input.setAttribute('placeholder', 'Number or formula (e.g., @attributes.level.value)');
          this._getFormulaSuggestions().forEach(suggestion => {
            const option = document.createElement('option');
            option.value = suggestion.value;
            option.textContent = suggestion.label;
            datalist.appendChild(option);
          });
        }
      };

      // Populate on render based on current key value
      populateDatalist(keyInput?.value ?? '');

      // Re-populate when key changes
      if (keyInput) {
        keyInput.addEventListener('change', () => populateDatalist(keyInput.value));
        keyInput.addEventListener('input', () => populateDatalist(keyInput.value));
      }

      input.addEventListener('input', (event) => this._handleFormulaInput(event, datalist));
    });
  }

  /**
   * Get all available formula variables for autocomplete
   * @returns {Array<{value: string, label: string}>}
   * @private
   */
  _getFormulaSuggestions() {
    const suggestions = [
      // Attributes (Character Progression)
      { value: '@attributes.level.value', label: 'Character Level' },
      { value: '@attributes.xp', label: 'Experience Points' },
      { value: '@attributes.isSpellcaster', label: 'Is Spellcaster' },
      { value: '@attributes.manaMultiplier', label: 'Mana Multiplier' },
      { value: '@attributes.castingStat', label: 'Casting Stat' },
      { value: '@attributes.manaSkill', label: 'Mana Skill' },
      { value: '@attributes.size', label: 'Size Category' },
      { value: '@attributes.beingType', label: 'Being Type' },

      // Universal Bonuses
      { value: '@universalCheckBonus', label: 'Universal Check Bonus' },
      { value: '@universalDamageBonus', label: 'Universal Damage Bonus' },
      { value: '@universalDamageDice', label: 'Universal Damage Dice' },

      // Mana Bonuses
      { value: '@bonuses.spellManaCostReduction', label: 'Spell Mana Cost Reduction' },
      { value: '@bonuses.deliveryManaCostReduction', label: 'Delivery Mana Cost Reduction' },

      // Damage Die Size Bonuses (per weapon skill, dynamic from homebrew skills config)
      ...(CONFIG.VAGABOND.homebrew?.skills ?? []).filter(s => s.isWeaponSkill).map(s => ({
        value: `@${s.key}DamageDieSizeBonus`, label: `${s.label} Damage Die Size Bonus`
      })),
      { value: '@spellDamageDieSizeBonus', label: 'Spell Damage Die Size Bonus' },

      // Status Conditions (for conditional class AEs)
      { value: '@statuses.berserk', label: 'Status: Berserk (1 if active, 0 if not)' },
      { value: '@statuses.blinded', label: 'Status: Blinded' },
      { value: '@statuses.burning', label: 'Status: Burning' },
      { value: '@statuses.frightened', label: 'Status: Frightened' },
      { value: '@statuses.prone', label: 'Status: Prone' },
      { value: '@statuses.dazed', label: 'Status: Dazed' },

      // Gish (AE change key: system.weaponAsTrinket, value true/1)
      { value: '@weaponAsTrinket', label: 'Weapon Counts as Trinket (Gish — 1 if active)' },

      // Incoming Damage Reduction
      { value: '@incomingDamageReductionPerDie', label: 'Incoming Damage Reduction Per Die' },

      // Rule conditions (armor weight / combat state — both 0 when absent)
      { value: '@armorWorn.slots', label: 'Worn Armor: Slots occupied (0 = no armor; Light = 1)' },
      { value: '@armorWorn.rating', label: 'Worn Armor: base Armor Rating (0 = none)' },
      { value: '@armorWorn.might', label: 'Worn Armor: Might requirement (0 = none)' },
      { value: '@combat.round', label: 'Combat: current Round (0 when not in a started combat)' },
      { value: '@combat.active', label: 'Combat: 1 when this actor is in a started combat' },

      // Crit Bonuses (universal)
      { value: '@attackCritBonus', label: 'Attack Crit Bonus (All Weapon Types)' },
      { value: '@castCritBonus', label: 'Cast Crit Bonus (Spells)' },
      // Crit Bonuses (per weapon skill, dynamic from homebrew skills config)
      ...(CONFIG.VAGABOND.homebrew?.skills ?? []).filter(s => s.isWeaponSkill).map(s => ({
        value: `@${s.key}CritBonus`, label: `${s.label} Crit Bonus`
      })),
      // Per-save crit bonuses (dynamic from homebrew saves config)
      ...(CONFIG.VAGABOND.homebrew?.saves ?? []).map(s => ({
        value: `@${s.key}CritBonus`, label: `${s.label} Save Crit Bonus`
      })),

      // Stats (6 Core Stats) - Base Values
      { value: '@might.value', label: 'Might (Base Value)' },
      { value: '@might.total', label: 'Might (Total with Bonuses)' },
      { value: '@dexterity.value', label: 'Dexterity (Base Value)' },
      { value: '@dexterity.total', label: 'Dexterity (Total with Bonuses)' },
      { value: '@awareness.value', label: 'Awareness (Base Value)' },
      { value: '@awareness.total', label: 'Awareness (Total with Bonuses)' },
      { value: '@reason.value', label: 'Reason (Base Value)' },
      { value: '@reason.total', label: 'Reason (Total with Bonuses)' },
      { value: '@presence.value', label: 'Presence (Base Value)' },
      { value: '@presence.total', label: 'Presence (Total with Bonuses)' },
      { value: '@luck.value', label: 'Luck (Base Value)' },
      { value: '@luck.total', label: 'Luck (Total with Bonuses)' },

      // Stats - Alternative Paths
      { value: '@stats.might.value', label: 'Might (Alt Path)' },
      { value: '@stats.might.total', label: 'Might Total (Alt Path)' },
      { value: '@stats.dexterity.value', label: 'Dexterity (Alt Path)' },
      { value: '@stats.dexterity.total', label: 'Dexterity Total (Alt Path)' },
      { value: '@stats.awareness.value', label: 'Awareness (Alt Path)' },
      { value: '@stats.awareness.total', label: 'Awareness Total (Alt Path)' },
      { value: '@stats.reason.value', label: 'Reason (Alt Path)' },
      { value: '@stats.reason.total', label: 'Reason Total (Alt Path)' },
      { value: '@stats.presence.value', label: 'Presence (Alt Path)' },
      { value: '@stats.presence.total', label: 'Presence Total (Alt Path)' },
      { value: '@stats.luck.value', label: 'Luck (Alt Path)' },
      { value: '@stats.luck.total', label: 'Luck Total (Alt Path)' },

      // Skills
      { value: '@skills.arcana.trained', label: 'Arcana Trained' },
      { value: '@skills.arcana.difficulty', label: 'Arcana Difficulty' },
      { value: '@skills.craft.trained', label: 'Craft Trained' },
      { value: '@skills.medicine.trained', label: 'Medicine Trained' },
      { value: '@skills.brawl.trained', label: 'Brawl Trained' },
      { value: '@skills.finesse.trained', label: 'Finesse Trained' },
      { value: '@skills.melee.trained', label: 'Melee Trained' },
      { value: '@skills.ranged.trained', label: 'Ranged Trained' },
      { value: '@skills.sneak.trained', label: 'Sneak Trained' },
      { value: '@skills.detect.trained', label: 'Detect Trained' },
      { value: '@skills.mysticism.trained', label: 'Mysticism Trained' },
      { value: '@skills.survival.trained', label: 'Survival Trained' },
      { value: '@skills.influence.trained', label: 'Influence Trained' },
      { value: '@skills.leadership.trained', label: 'Leadership Trained' },
      { value: '@skills.performance.trained', label: 'Performance Trained' },

      // Saves
      { value: '@saves.reflex.difficulty', label: 'Reflex Save Difficulty' },
      { value: '@saves.endure.difficulty', label: 'Endure Save Difficulty' },
      { value: '@saves.will.difficulty', label: 'Will Save Difficulty' },

      // Shorthand
      { value: '@lvl', label: 'Level (Shorthand)' },

      // NPC Only
      { value: '@hd', label: 'Hit Dice (NPC)' },
      { value: '@threatLevel', label: 'Threat Level (NPC)' },

      // Common Math Functions
      { value: 'floor()', label: 'floor() - Round Down' },
      { value: 'ceil()', label: 'ceil() - Round Up' },
      { value: 'round()', label: 'round() - Round Nearest' },
      { value: 'abs()', label: 'abs() - Absolute Value' },
      { value: 'min(,)', label: 'min(a,b) - Minimum' },
      { value: 'max(,)', label: 'max(a,b) - Maximum' },
    ];

    return suggestions;
  }

  /**
   * Handle input in formula field to show contextual suggestions
   * @param {Event} event - The input event
   * @param {HTMLDataListElement} datalist - The datalist element
   * @private
   */
  _handleFormulaInput(event, datalist) {
    const input = event.target;
    const value = input.value;
    const cursorPos = input.selectionStart;

    // Check if user just typed @ symbol
    if (value[cursorPos - 1] === '@') {
      // Show a hint about autocomplete
      const hint = input.parentElement.querySelector('.formula-hint');
      if (!hint) {
        const hintElement = document.createElement('p');
        hintElement.className = 'hint formula-hint';
        hintElement.textContent = 'Type to see available formula variables...';
        hintElement.style.fontSize = '0.85em';
        hintElement.style.fontStyle = 'italic';
        hintElement.style.marginTop = '4px';
        input.parentElement.appendChild(hintElement);

        // Remove hint after 3 seconds
        setTimeout(() => hintElement.remove(), 3000);
      }
    }
  }
}
