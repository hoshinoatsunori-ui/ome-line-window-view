/** What the ground is covered with, as tools/fetch_area.py writes it: 0 is anything else (towns, mostly). */
export const WOOD = 1, OPEN = 2, WATER = 3, CONIFER = 4;
/** Squares of land cover along a cell side, about 10 m each: the same number is in tools/fetch_area.py. */
export const LAND = 200;

export const wooded = (cover: number) => cover === WOOD || cover === CONIFER;

/** A number from 0 to 1 that is always the same for the same place. */
export function chance(a: number, b: number, c = 0) {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
