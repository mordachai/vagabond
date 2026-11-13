import { MoveRangeOverlay } from './move-range-overlay.mjs';

/**
 * System Token placeable (`CONFIG.Token.objectClass`, set in `init` before modules wrap or patch it).
 * Drag start / end feed the Move overlay. Keep overrides thin and always call super: modules
 * (Isometric Perspective mixin, Bar Brawl / Item Piles prototype patches) build on this class.
 */
export class VagabondToken extends foundry.canvas.placeables.Token {
  /** @inheritDoc */
  _initializeDragLeft(event) {
    super._initializeDragLeft(event);
    try {
      const clones = event.interactionData?.clones ?? [];
      MoveRangeOverlay.onDragStart(clones.map((c) => c._original).filter(Boolean));
    } catch (err) {
      console.error('Vagabond | Move overlay drag start failed', err);
    }
  }

  /** @inheritDoc */
  _finalizeDragLeft(event) {
    try { MoveRangeOverlay.onDragEnd(); } catch (err) { console.error('Vagabond | Move overlay drag end failed', err); }
    super._finalizeDragLeft(event);
  }
}
