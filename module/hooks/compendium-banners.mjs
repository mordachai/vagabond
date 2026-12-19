/**
 * Compendium banners are slices of one picture per folder, named by position (`items-1.webp` = top) and set on the
 * packs in system.json in English alphabetical order. Translated pack titles (Babele) or a GM's own sorting show the
 * packs in another order, so each render hands the slices out again from top to bottom and the picture stays whole.
 */
const SLICE = /\/compendium-banners\/([\w-]+)-(\d+)\.webp$/;

export function registerCompendiumBanners() {
  Hooks.on('renderCompendiumDirectory', (app, element) => {
    const sets = new Map();
    for (const img of element.querySelectorAll(`[data-pack^="${game.system.id}."] > .compendium-banner`)) {
      const src = img.getAttribute('src');
      const [, set, index] = src.match(SLICE) ?? [];
      if (!set) continue;
      if (!sets.has(set)) sets.set(set, []);
      sets.get(set).push({ img, src, index: Number(index) });
    }
    for (const slices of sets.values()) {
      const ordered = slices.toSorted((a, b) => a.index - b.index);
      slices.forEach(({ img, src }, i) => {
        if (src !== ordered[i].src) img.setAttribute('src', ordered[i].src);
      });
    }
  });
}
