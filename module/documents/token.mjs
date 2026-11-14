import { MovementBudget } from '../helpers/movement-budget.mjs';

/**
 * System TokenDocument (`CONFIG.Token.documentClass`). Thin, always calls super.
 * - Records movement history outside Combat when the Scene's movement mode budgets the token (Crawl, Travel,
 *   Encounter set by the GM without a Combat): the budget's "spent" is that history (MovementBudget).
 * - Movement history recorded / cleared -> hook `vagabond.movementRecorded` (the Move overlay redraws what is
 *   left; core clears the history with `noHook`, so `updateToken` does not fire).
 */
export class VagabondTokenDocument extends foundry.documents.TokenDocument {
  /** @inheritDoc */
  _shouldRecordMovementHistory() {
    if (super._shouldRecordMovementHistory()) return true;
    try { return MovementBudget.records(this); } catch { return false; }
  }

  /** @inheritDoc */
  _onMovementRecorded() {
    super._onMovementRecorded();
    Hooks.callAll('vagabond.movementRecorded', this);
  }
}
