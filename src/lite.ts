/**
 * Phones and tablets: less is drawn on them, so that they keep up and do not run out of memory, and they are worked
 * by touch. `?lite=1` gives the same on a computer, to try it out.
 */
import { IS_MOBILE } from './engine/device';

export const LITE = IS_MOBILE || new URLSearchParams(location.search).get('lite') === '1';
if (LITE) document.body.classList.add('touch');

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
