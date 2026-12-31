/**
 * Phones and tablets: less is drawn on them, so that they keep up and do not run out of memory, and they are worked
 * by touch. `?lite=1` gives the same on a computer, to try it out.
 */
import { IS_MOBILE } from './engine/device';

export const LITE = IS_MOBILE || new URLSearchParams(location.search).get('lite') === '1';
if (LITE) {
  document.body.classList.add('touch');
  // Two fingers are for the view and the map, not for enlarging the page: that worked on the boxes and buttons but not
  // on the view, which fills the screen once enlarged, so that there was no way back. Should it get enlarged all the
  // same, two fingers anywhere make it smaller again.
  const style = document.createElement('style');
  style.textContent = `
    html:not(.enlarged) .touch, html:not(.enlarged) .touch * { touch-action: none; }
    html:not(.enlarged) .touch #panel, html:not(.enlarged) .touch #panel * { touch-action: pan-y; }
    .enlarged .touch, .enlarged .touch * { touch-action: auto !important; }`;
  document.head.append(style);
  const enlarged = () => (window.visualViewport?.scale ?? 1) > 1.02;
  const mark = () => document.documentElement.classList.toggle('enlarged', enlarged());
  window.visualViewport?.addEventListener('resize', mark);
  mark();
  // Safari's own events for two fingers
  for (const kind of ['gesturestart', 'gesturechange']) document.addEventListener(kind, (e) => !enlarged() && e.preventDefault(), { passive: false });
}

/** Whether the page is served by `npm run dev` or `npm run preview`: only those can download maps and save edits. */
export async function hasServer(): Promise<boolean> {
  try {
    const r = await fetch('api/maps', { cache: 'no-store' });
    // a server without this answers with a page, or not at all
    return r.ok && !!r.headers.get('content-type')?.startsWith('application/json');
  } catch {
    return false;
  }
}
