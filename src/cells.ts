/**
 * The map is kept in cells of about 2 km (tools/fetch_area.py): which are on hand, and where the next run starts.
 */

/** One cell in degrees: the same numbers are in tools/fetch_area.py. */
export const CLAT = 0.018, CLON = 0.022;

/** The cells that come with the app: the Ome Line, Tachikawa to Okutama. */
const FIRST = [
  '1982_6336', '1982_6337', '1983_6333', '1983_6334', '1983_6335', '1983_6336', '1983_6337', '1984_6333',
  '1984_6334', '1984_6335', '1985_6332', '1985_6333', '1986_6331', '1986_6332', '1986_6333', '1987_6328',
  '1987_6329', '1987_6330', '1987_6331', '1987_6332', '1988_6325', '1988_6326', '1988_6327', '1988_6328',
  '1988_6329', '1988_6330', '1988_6331', '1989_6322', '1989_6323', '1989_6324', '1989_6325', '1989_6326',
  '1989_6327', '1989_6328', '1990_6323', '1990_6324', '1990_6325',
];
const KEY = 'railway.start';

/** Where to start: a station, and one to head for. */
export interface Start {
  name: string;
  lat: number;
  lon: number;
  toward?: string;
  /** a place a little way along the chosen route [lat, lon], and the line it starts on */
  aim?: [number, number];
  line?: string;
  /** the only stations to choose from in the game: those of the chosen section. All, if not given */
  stops?: string[];
  /** the cells along the chosen way: loaded however far from the start they are */
  way?: string[];
}

/** The run offered before any other has been chosen. */
export const FIRST_START: Start = {
  name: '立川', lat: 35.698, lon: 139.4137, toward: '奥多摩', way: FIRST,
  stops: [
    '立川', '西立川', '東中神', '中神', '昭島', '拝島', '牛浜', '福生', '羽村', '小作', '河辺', '東青梅', '青梅',
    '宮ノ平', '日向和田', '石神前', '二俣尾', '軍畑', '沢井', '御嶽', '川井', '古里', '鳩ノ巣', '白丸', '奥多摩',
  ],
};

/** The middle of a group of cells. */
export function cellsMiddle(keys: string[]) {
  const at = keys.map((k) => k.split('_').map(Number)), rows = at.map(([i]) => i), columns = at.map(([, j]) => j);
  return { lat: ((Math.min(...rows) + Math.max(...rows) + 1) / 2) * CLAT, lon: ((Math.min(...columns) + Math.max(...columns) + 1) / 2) * CLON };
}

/** The same, from where the hills begin. */
export const HILLS_START: Start = { ...FIRST_START, name: '青梅', lat: 35.7904, lon: 139.2582, stops: FIRST_START.stops!.slice(FIRST_START.stops!.indexOf('青梅')) };

export const cellKey = (lat: number, lon: number) => `${Math.floor(lat / CLAT)}_${Math.floor(lon / CLON)}`;

export async function listCells(): Promise<Set<string>> {
  try {
    const r = await fetch('cells/index.json', { cache: 'no-store' });
    if (r.ok) return new Set<string>(await r.json());
  } catch {
    // only the cells that come with the app
  }
  return new Set(FIRST);
}

/** The cells that have only the ground and woods of the hills beside a line. */
export async function listScenery(): Promise<string[]> {
  try {
    const r = await fetch('cells/scenery.json', { cache: 'no-store' });
    if (r.ok) return await r.json();
  } catch {
    // none
  }
  return [];
}

/** The start chosen on the map page, kept from last time, or null when nothing has been chosen yet. */
export function chosenStart(): Start | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (s && typeof s.name === 'string' && Number.isFinite(s.lat) && Number.isFinite(s.lon)) return s;
  } catch {
    // what was kept is of no use
  }
  return null;
}

/** The chosen start, or the Ome Line's: where the map page and the editor look when nothing has been chosen. */
export const currentStart = (): Start => chosenStart() ?? FIRST_START;

export function runFrom(start: Start) {
  localStorage.setItem(KEY, JSON.stringify(start));
  location.href = 'play.html';
}
