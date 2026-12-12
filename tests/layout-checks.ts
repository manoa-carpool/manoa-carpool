import type { Page } from '@playwright/test';

/** Two controls drawn on top of each other: what the user would see, for the failure message. */
export type Overlap = { first: string; second: string; pixels: number };

/**
 * Finds visible buttons and links that overlap each other on the current page, such as the
 * "Rate your riders" button sitting under "Cancel Ride" (#229). Skipped on purpose:
 * - fixed or sticky bars (navbar, phone tab bar, sticky action buttons) that float over content,
 * - map markers and controls, which can legitimately stack,
 * - a control nested inside another one, and visually hidden (screen-reader only) elements,
 * - controls inside the same `data-overlap-ok` group (avatars that stack on purpose).
 */
export async function findOverlaps(page: Page): Promise<Overlap[]> {
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  return page.evaluate(() => {
    const floats = (el: Element) => {
      for (let node: Element | null = el; node && node !== document.body; node = node.parentElement) {
        const { position } = getComputedStyle(node);
        if (position === 'fixed' || position === 'sticky') return true;
      }
      return false;
    };
    const describe = (el: Element) => {
      const text = (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40);
      return `${el.tagName.toLowerCase()} "${text}"`;
    };
    const controls = [...document.querySelectorAll('main a[href], main button, main [role="button"], main input[type="submit"]')]
      .filter((el) => !el.closest('.leaflet-container, [hidden], .visually-hidden, dialog:not([open])'))
      .filter((el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
      .map((el) => ({ el, box: el.getBoundingClientRect() }))
      .filter(({ el, box }) => box.width >= 4 && box.height >= 4 && !floats(el));

    const overlaps: { first: string; second: string; pixels: number }[] = [];
    for (let i = 0; i < controls.length; i += 1) {
      for (let j = i + 1; j < controls.length; j += 1) {
        const a = controls[i];
        const b = controls[j];
        if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
        const group = a.el.closest('[data-overlap-ok]');
        if (group && group.contains(b.el)) continue;
        const width = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left);
        const height = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
        // a pixel or two of touching borders is fine; real overlaps are much bigger
        if (width > 2 && height > 2) overlaps.push({ first: describe(a.el), second: describe(b.el), pixels: Math.round(width * height) });
      }
    }
    return overlaps;
  });
}
