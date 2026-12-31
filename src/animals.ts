/**
 * The wild animals of the hills along the line. They stand in small clearings beside the track wherever there are
 * woods about, graze, look up as the train comes, and some run off. Kites circle above, and herons stand by the river.
 */
import * as THREE from './engine';
import { mergeGeometries } from './engine';
import type { Area } from './area';
import { OPEN, WATER, wooded } from './land';
import type { Scenery } from './scenery';
import type { Track } from './track';

const EVERY = 240, HERONS = 700; // metres at least between one place with animals and the next
const SHOWN = 550, GONE = 700; // metres from the train
const SPOTTED = 170, PASSED = 12; // metres ahead of it at which they are announced, and at which it is too late
const SHY = 55; // metres at which the timid ones run
const COUNTED = 60; // metres at which they count as met

type Pose = 'graze' | 'sit' | 'stand' | 'soar';
interface Kind {
  name: string;
  icon: string;
  weight: number;
  group: [number, number];
  /** Metres to the back, length and width of the body, and length of the neck. */
  tall: number;
  long: number;
  wide: number;
  neck: number;
  coat: number;
  belly: number;
  face: number;
  legs: number;
  pose: Pose;
  /** m/s it runs off at, 0 for one that stays and stares. */
  flees: number;
  far?: boolean;
}

/** The size of each is about that of life; they are drawn LARGER so as to be made out from a moving train. */
const LARGER = 1.5;
export const KINDS: Kind[] = [
  { name: 'ニホンジカ', icon: '🦌', weight: 5, group: [2, 5], tall: 0.85, long: 1.25, wide: 0.38, neck: 0.36, coat: 0xa8662e, belly: 0xd9bd94, face: 0x8a5228, legs: 0x7a4b28, pose: 'graze', flees: 9 },
  { name: 'ニホンザル', icon: '🐒', weight: 4, group: [3, 7], tall: 0.42, long: 0.5, wide: 0.3, neck: 0.1, coat: 0x9a8a72, belly: 0xb8ab95, face: 0xd4604e, legs: 0x857660, pose: 'sit', flees: 0 },
  { name: 'ニホンカモシカ', icon: '🐐', weight: 3, group: [1, 2], tall: 0.72, long: 1.1, wide: 0.48, neck: 0.3, coat: 0x66625d, belly: 0x9b958b, face: 0x4a4642, legs: 0x35322f, pose: 'stand', flees: 0 },
  { name: 'イノシシ', icon: '🐗', weight: 2, group: [1, 5], tall: 0.6, long: 1.15, wide: 0.45, neck: 0.12, coat: 0x4e3d2e, belly: 0x5d4b3a, face: 0x3a2d22, legs: 0x2b221b, pose: 'graze', flees: 7 },
  { name: 'タヌキ', icon: '🦝', weight: 2, group: [1, 3], tall: 0.3, long: 0.55, wide: 0.26, neck: 0.08, coat: 0x85705a, belly: 0x54463a, face: 0x2f2823, legs: 0x2a231f, pose: 'stand', flees: 4 },
  { name: 'ツキノワグマ', icon: '🐻', weight: 1, group: [1, 1], tall: 0.8, long: 1.25, wide: 0.6, neck: 0.15, coat: 0x1d1b1c, belly: 0x232122, face: 0x5a4838, legs: 0x191718, pose: 'graze', flees: 0, far: true },
];
const HERON: Kind = { name: 'アオサギ', icon: '🪶', weight: 0, group: [1, 2], tall: 0.55, long: 0.5, wide: 0.2, neck: 0.5, coat: 0x8f9ca8, belly: 0xe8ebee, face: 0xf2f3f4, legs: 0x8a7f55, pose: 'stand', flees: 6 };
const KITE: Kind = { name: 'トビ', icon: '🦅', weight: 0, group: [1, 3], tall: 0, long: 0.6, wide: 0.16, neck: 0, coat: 0x6b4a2f, belly: 0x86623f, face: 0x5a3f2a, legs: 0x3a2a1c, pose: 'soar', flees: 0 };
export const ALL_KINDS = [...KINDS, HERON, KITE];

interface Shape { body: THREE.BufferGeometry; head: THREE.BufferGeometry; leg: THREE.BufferGeometry; wing: THREE.BufferGeometry | null; hip: number; reach: number; nape: [number, number] }

/** A colour over a whole piece. */
function tinted(g: THREE.BufferGeometry, hex: number) {
  const flat = g.index ? g.toNonIndexed() : g, c = new THREE.Color(hex), n = flat.getAttribute('position')!.count, list = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) list.set([c.r, c.g, c.b], i * 3);
  flat.setAttribute('color', new THREE.BufferAttribute(list, 3));
  return flat;
}
const ball = (w: number, h: number, l: number, y: number, z: number, hex: number, x = 0) => tinted(new THREE.SphereGeometry(0.5, 9, 6).scale(w, h, l).translate(x, y, z), hex);
const box = (w: number, h: number, l: number, x: number, y: number, z: number, hex: number) => tinted(new THREE.BoxGeometry(w, h, l).translate(x, y, z), hex);

/** An animal facing +z, its feet at 0. The head turns about the nape, and the legs hang from the hips. */
function shapeOf(k: Kind): Shape {
  const bird = k === HERON || k === KITE, thick = k.wide * (k.name === 'イノシシ' || k.name === 'ツキノワグマ' ? 1.1 : 1.15), hip = Math.max(0.02, k.tall - thick * 0.75);
  const middle = k.tall - thick / 2, body = [ball(k.wide, thick, k.long, middle, 0, k.coat), ball(k.wide * 0.86, thick * 0.8, k.long * 0.85, middle - thick * 0.14, 0, k.belly)];
  const nape: [number, number] = [k.tall - thick * 0.25, k.long * 0.4], size = Math.max(0.13, k.wide * (bird ? 0.5 : k.name === 'ツキノワグマ' ? 0.62 : 0.6));
  // the neck rises forwards, and the head sits at its end
  const ny = k.neck * 0.85, nz = k.neck * 0.45 + size * 0.5, head: THREE.BufferGeometry[] = [];
  if (k.neck > 0.2) head.push(tinted(new THREE.CylinderGeometry(size * 0.35, k.wide * (bird ? 0.2 : 0.36), k.neck * 1.05, 7).rotateX(0.48).translate(0, ny / 2, k.neck * 0.24), bird ? k.belly : k.coat));
  else head.push(ball(k.wide * 0.72, k.wide * 0.72, size * 1.7 + k.neck, ny * 0.3, nz * 0.25, k.coat)); // hardly any neck: the shoulders run on into the head
  head.push(ball(size, size * 0.95, size * 1.25, ny, nz, k.name === 'ニホンザル' || k.name === 'タヌキ' ? k.coat : k.face));
  if (bird) head.push(tinted(new THREE.ConeGeometry(size * 0.2, k === HERON ? 0.2 : 0.08, 5).rotateX(Math.PI / 2).translate(0, ny, nz + size * 0.6 + (k === HERON ? 0.08 : 0.01)), k === HERON ? 0xd9a93a : 0x2a2a2a));
  else {
    head.push(ball(size * 0.55, size * 0.5, size * 0.9, ny - size * 0.12, nz + size * 0.6, k.face)); // the muzzle
    for (const s of [-1, 1]) {
      head.push(box(size * 0.07, size * 0.1, size * 0.1, s * size * 0.4, ny + size * 0.12, nz + size * 0.36, 0x0d0b0a));
      head.push(ball(size * 0.24, size * (k.name === 'ニホンジカ' ? 0.6 : 0.36), size * 0.12, ny + size * (k.name === 'ニホンジカ' ? 0.52 : 0.42), nz - size * 0.12, k.coat, s * size * 0.4));
    }
  }
  if (k.name === 'ニホンザル') head.push(ball(size * 0.8, size * 0.72, size * 0.5, ny, nz + size * 0.42, k.face));
  if (k.name === 'タヌキ') for (const s of [-1, 1]) head.push(ball(size * 0.42, size * 0.34, size * 0.3, ny + size * 0.05, nz + size * 0.42, k.face, s * size * 0.27));
  if (k.name === 'ニホンカモシカ') for (const s of [-1, 1]) head.push(tinted(new THREE.ConeGeometry(0.022, 0.16, 5).rotateX(-0.5).translate(s * 0.06, ny + size * 0.7, nz - 0.03), 0x1c1a19));
  if (k.name === 'イノシシ') head.push(tinted(new THREE.CylinderGeometry(size * 0.2, size * 0.38, size * 0.7, 7).rotateX(Math.PI / 2).translate(0, ny - size * 0.12, nz + size * 0.95), k.face));
  if (k.name === 'ツキノワグマ') body.push(ball(k.wide * 0.62, 0.1, 0.12, middle + 0.02, k.long * 0.44, 0xf2efe6)); // the white crescent
  if (k.name === 'ニホンジカ') body.push(ball(k.wide * 0.62, thick * 0.5, 0.1, middle + 0.05, -k.long * 0.47, 0xf7f3ea)); // the white rump
  if (k.name === 'タヌキ') body.push(ball(0.13, 0.13, 0.32, middle, -k.long * 0.62, k.coat));
  if (k === KITE) body.push(box(0.2, 0.02, 0.28, 0, middle, -k.long * 0.6, k.coat));
  const wing = bird ? tinted(new THREE.BoxGeometry(k === KITE ? 0.78 : 0.75, 0.025, k === KITE ? 0.26 : 0.3).translate(k === KITE ? 0.39 : 0.37, 0, 0), k.coat) : null;
  const thin = k === HERON ? 0.025 : k.wide * (k.name === 'ツキノワグマ' ? 0.32 : 0.2);
  return { body: mergeGeometries(body), head: mergeGeometries(head), leg: box(thin, hip + 0.04, thin, 0, -hip / 2, 0, k.legs), wing, hip, reach: thin, nape };
}

/** Antlers belong to some of the deer only. */
function antlers() {
  const parts: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    parts.push(tinted(new THREE.CylinderGeometry(0.012, 0.02, 0.5, 5).rotateZ(-s * 0.45).translate(s * 0.15, 0.78, 0.28), 0xcdb48c));
    parts.push(tinted(new THREE.CylinderGeometry(0.008, 0.014, 0.2, 5).rotateX(0.7).translate(s * 0.12, 0.72, 0.36), 0xcdb48c));
    parts.push(tinted(new THREE.CylinderGeometry(0.008, 0.012, 0.2, 5).rotateX(0.6).translate(s * 0.2, 0.9, 0.33), 0xcdb48c));
  }
  return mergeGeometries(parts);
}

interface Beast {
  group: THREE.Group;
  head: THREE.Object3D;
  legs: THREE.Object3D[];
  wings: THREE.Object3D[];
  x: number;
  z: number;
  /** Which way it faces, and faced to begin with. */
  turn: number;
  phase: number;
  speed: number;
  ran: number;
  up: number;
  size: number;
}

/** A place where animals may be. */
export interface Place {
  x: number;
  z: number;
  /** The place on the track it is seen from. */
  tx: number;
  tz: number;
  dx: number;
  dz: number;
  river: boolean;
  kind: Kind;
  beasts: Beast[];
  met: boolean;
  told: boolean;
  /** No room for animals here after all: a house stands in it. */
  shut: boolean;
  asked: boolean;
}

const hush = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class Animals {
  readonly group = new THREE.Group();
  readonly places: Place[] = [];
  /** How many of each kind have been met since the start. */
  readonly met = new Map<string, number>();
  private shapes = new Map<Kind, Shape>();
  private horns = antlers();
  private material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  private near = new Map<string, Place[]>(); // by 100 m square, for keeping trees out
  private time = 0;
  /** Called when animals come in sight ahead: the kind, how many, and on which side of the train (1 right, -1 left). */
  onSight: (kind: Kind, count: number, side: number, place: Place) => void = () => {};
  onMeet: (kind: Kind) => void = () => {};

  constructor(private area: Area, track: Track, private scenery: Scenery) {
    for (const k of ALL_KINDS) this.shapes.set(k, shapeOf(k));
    const halts = track.edges.flatMap((e) => e.stops.map((q) => track.point(e, q.s, { x: 0, y: 0, z: 0 })));
    const taken = (x: number, z: number, river: boolean) => this.places.some((p) => Math.hypot(p.tx - x, p.tz - z) < (p.river === river ? (river ? HERONS : EVERY) : 130));
    for (const e of track.edges) {
      if (!e.main || e.tram || e.shinkansen) continue;
      for (let k = 4; k + 1 < e.x.length; k += 6) {
        const x = e.x[k], z = e.z[k], rail = e.y[k];
        if (area.height(x, z) - rail > 3 || this.wild(x, z) < 0.35 || halts.some((h) => Math.hypot(h.x - x, h.z - z) < 110)) continue;
        const ax = e.x[k + 1] - x, az = e.z[k + 1] - z, d = Math.hypot(ax, az) || 1, dx = ax / d, dz = az / d;
        if (!taken(x, z, false)) {
          const side = Math.random() < 0.5 ? 1 : -1;
          search: for (const s of [side, -side])
            for (const off of [16, 20, 25, 31]) {
              const px = x - dz * off * s, pz = z + dx * off * s, rise = area.height(px, pz) - rail, cover = area.cover(px, pz);
              if ((!wooded(cover) && cover !== OPEN) || rise < -6 || rise > 9 || !this.open(px, pz, x, z, rail) || this.trackNear(px, pz)) continue;
              this.add(px, pz, x, z, dx, dz, false);
              break search;
            }
        }
        if (!taken(x, z, true))
          shore: for (const s of [1, -1])
            for (const off of [30, 45, 60, 80, 100]) {
              const px = x - dz * off * s, pz = z + dx * off * s;
              if (area.cover(px, pz) !== WATER || !this.open(px, pz, x, z, rail)) continue;
              this.add(px, pz, x, z, dx, dz, true);
              break shore;
            }
      }
    }
    scenery.clearing = (x, z) => (this.near.get(`${Math.floor(x / 100)},${Math.floor(z / 100)}`) ?? []).some((p) => this.keepsClear(p, x, z));
  }

  private add(x: number, z: number, tx: number, tz: number, dx: number, dz: number, river: boolean) {
    const place: Place = { x, z, tx, tz, dx, dz, river, kind: river ? HERON : this.draw(), beasts: [], met: false, told: false, shut: false, asked: false };
    this.places.push(place);
    for (let i = Math.floor((Math.min(x, tx) - 70) / 100); i <= Math.floor((Math.max(x, tx) + 70) / 100); i++)
      for (let j = Math.floor((Math.min(z, tz) - 70) / 100); j <= Math.floor((Math.max(z, tz) + 70) / 100); j++) {
        const key = `${i},${j}`;
        (this.near.get(key) ?? this.near.set(key, []).get(key)!).push(place);
      }
  }

  private draw() {
    let r = Math.random() * KINDS.reduce((sum, k) => sum + k.weight, 0);
    return KINDS.find((k) => (r -= k.weight) < 0) ?? KINDS[0];
  }

  /** How much of the land round a place is woods, 0 to 1. */
  private wild(x: number, z: number) {
    let n = 0;
    for (const r of [90, 200, 320]) for (let a = 0; a < 8; a++) if (wooded(this.area.cover(x + Math.cos((a * Math.PI) / 4) * r, z + Math.sin((a * Math.PI) / 4) * r))) n++;
    return n / 24;
  }

  /** Whether the land leaves a place in sight from the track. */
  private open(x: number, z: number, tx: number, tz: number, rail: number) {
    const from = rail + 2.7, to = this.area.height(x, z) + 0.8;
    for (let f = 0.15; f < 0.95; f += 0.1) if (this.area.height(tx + (x - tx) * f, tz + (z - tz) * f) > from + (to - from) * f) return false;
    return true;
  }

  private trackNear(x: number, z: number) {
    return this.scenery.trackWithin(x, z, 13);
  }

  /** The clearing: round the animals, and between them and the track for some way before they are passed. */
  private keepsClear(p: Place, x: number, z: number) {
    if (!p.river && Math.hypot(x - p.x, z - p.z) < 9) return true;
    const vx = p.x - p.tx, vz = p.z - p.tz, across = Math.hypot(vx, vz), f = ((x - p.tx) * vx + (z - p.tz) * vz) / (across * across);
    if (f < 0 || f > 1) return false;
    return Math.abs((x - p.tx) * p.dx + (z - p.tz) * p.dz) < 6 + 48 * (1 - f);
  }

  private make(kind: Kind, x: number, z: number): Beast {
    const shape = this.shapes.get(kind)!, group = new THREE.Group(), size = LARGER * (0.8 + Math.random() * 0.35);
    const add = (g: THREE.BufferGeometry, to: THREE.Object3D) => {
      const mesh = new THREE.Mesh(g, this.material);
      mesh.castShadow = mesh.receiveShadow = true;
      to.add(mesh);
    };
    add(shape.body, group);
    const head = new THREE.Group();
    head.position.set(0, shape.nape[0], shape.nape[1]);
    add(shape.head, head);
    if (kind.name === 'ニホンジカ' && Math.random() < 0.4) add(this.horns, head);
    group.add(head);
    const legs: THREE.Object3D[] = [], wings: THREE.Object3D[] = [], bird = !!shape.wing;
    if (kind !== KITE)
      for (const [sx, sz] of bird ? [[-1, 0], [1, 0]] : [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
        const leg = new THREE.Group();
        leg.position.set(sx * (kind.wide / 2 - shape.reach * 0.6), shape.hip, sz * kind.long * 0.32);
        add(shape.leg, leg);
        legs.push(leg);
        group.add(leg);
      }
    if (shape.wing)
      for (const s of [1, -1]) {
        const wing = new THREE.Group();
        wing.position.set(s * 0.05, kind.tall - kind.wide * 0.3, 0);
        // the same wing, turned about for the other side
        if (s < 0) wing.rotation.y = Math.PI;
        add(shape.wing, wing);
        wings.push(wing);
        group.add(wing);
      }
    group.scale.set(size, size, size);
    this.group.add(group);
    return { group, head, legs, wings, x, z, turn: Math.random() * 6.3, phase: Math.random() * 100, speed: 0, ran: 0, up: 0, size };
  }

  /** Put the animals of a place there, and now and then a kite above it. */
  private fill(p: Place) {
    if (!p.river) p.kind = Math.random() < 0.12 ? KITE : this.draw();
    const [least, most] = p.kind.group, count = least + Math.floor(Math.random() * (most - least + 1));
    // a bear keeps to the far side of the clearing
    const out = Math.hypot(p.x - p.tx, p.z - p.tz) || 1, back = p.kind.far ? 5 : 0;
    for (let n = 0; n < count; n++) {
      const a = (n / count) * 6.3 + Math.random(), r = count === 1 ? 0 : 2 + Math.random() * (p.river ? 2 : 4);
      p.beasts.push(this.make(p.kind, p.x + ((p.x - p.tx) / out) * back + Math.cos(a) * r, p.z + ((p.z - p.tz) / out) * back + Math.sin(a) * r));
    }
  }

  private empty(p: Place) {
    for (const b of p.beasts) this.group.remove(b.group);
    p.beasts = [];
    p.met = p.told = false;
  }

  /** Take back what a new run starts afresh. */
  clear() {
    for (const p of this.places) this.empty(p);
  }

  /** The middle of the animals nearest to a passenger on one side, for looking at them: within `range` metres and not yet left behind. */
  nearest(at: { x: number; y: number; z: number }, heading: { x: number; z: number }, side: number, range: number) {
    let best: { x: number; y: number; z: number; d: number } | null = null;
    for (const p of this.places) {
      const b = p.beasts.find((o) => o.ran < 12);
      if (!b) continue;
      const vx = b.x - at.x, vz = b.z - at.z, d = Math.hypot(vx, vz), along = vx * heading.x + vz * heading.z, right = vz * heading.x - vx * heading.z;
      if (d < range && along > -d * 0.5 && right * side > 6 && (!best || d < best.d) && this.seen(at, b)) best = { x: b.x, y: b.group.position.y + 0.8, z: b.z, d };
    }
    return best;
  }

  /** Where to look for the animals of one place, or null once they are gone or left behind. */
  sightOf(p: Place, at: { x: number; z: number }, heading: { x: number; z: number }) {
    const b = p.beasts[0]?.group.position;
    if (!b) return null;
    const vx = b.x - at.x, vz = b.z - at.z, d = Math.hypot(vx, vz);
    return vx * heading.x + vz * heading.z > -d * 0.6 ? { x: b.x, y: b.y + 0.8, z: b.z, d } : null;
  }

  /** Whether no ground stands between a passenger and an animal. */
  private seen(at: { x: number; y: number; z: number }, b: Beast) {
    const from = at.y + 2.7, to = b.group.position.y + 0.8;
    for (let f = 0.1; f < 0.95; f += 0.1) if (this.scenery.surface(at.x + (b.x - at.x) * f, at.z + (b.z - at.z) * f) > from + (to - from) * f) return false;
    return true;
  }

  /** `train`: its front, the way it heads, how fast it goes and whether it is in a tunnel. */
  update(dt: number, train: { x: number; y: number; z: number; hx: number; hz: number; speed: number; under: boolean }) {
    this.time += dt;
    for (const p of this.places) {
      const vx = p.x - train.x, vz = p.z - train.z, d = Math.hypot(vx, vz);
      if (d > GONE) {
        if (p.beasts.length) this.empty(p);
        continue;
      }
      if (!p.beasts.length) {
        if (d > SHOWN || p.shut) continue;
        if (!p.asked) {
          p.asked = true;
          void this.look(p);
          continue;
        }
        this.fill(p);
      }
      const along = vx * train.hx + vz * train.hz, side = Math.sign(vz * train.hx - vx * train.hz);
      if (!p.told && !train.under && along > PASSED && along < SPOTTED && train.speed > 1 && Math.abs(vz * train.hx - vx * train.hz) < 130) {
        p.told = true;
        this.onSight(p.kind, p.beasts.length, side, p);
      }
      if (!p.met && !train.under && d < Math.max(COUNTED, Math.hypot(p.x - p.tx, p.z - p.tz) + 25)) {
        p.met = true;
        this.met.set(p.kind.name, (this.met.get(p.kind.name) ?? 0) + 1);
        this.onMeet(p.kind);
      }
      for (const b of p.beasts) this.live(b, p, dt, train);
    }
  }

  /** Whether a house stands where the animals would. */
  private async look(p: Place) {
    const houses = await this.area.tile('buildings', ...this.area.tileAt(p.x, p.z));
    p.shut = houses.some(([, ...q]) => {
      for (let i = 0; i < q.length; i += 2) if (Math.hypot(q[i] / 10 - p.x, q[i + 1] / 10 - p.z) < 11) return true;
      return false;
    });
  }

  private live(b: Beast, p: Place, dt: number, train: { x: number; z: number; speed: number }) {
    const k = p.kind, t = this.time + b.phase, away = Math.hypot(train.x - b.x, train.z - b.z);
    if (k.pose === 'soar') {
      // round and round, the wings hardly moving
      const a = t * 0.32, r = 22 + (b.phase % 16), x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
      b.group.position.set(x, this.area.height(p.x, p.z) + 20 + (b.phase % 12) + Math.sin(t * 0.4) * 2, z);
      b.group.rotation.set(0, Math.atan2(-Math.sin(a), Math.cos(a)), 0.3, 'YXZ');
      b.group.scale.set(b.size * 1.5, b.size * 1.5, b.size * 1.5);
      const flap = Math.sin(t * 0.9) > 0.8 ? Math.sin(t * 11) * 0.35 : 0.1;
      b.wings.forEach((w) => (w.rotation.z = flap));
      return;
    }
    const towards = Math.atan2(train.x - b.x, train.z - b.z), startled = away < 130 && train.speed > 1;
    const runs = k.flees > 0 && away < SHY && train.speed > 2 && b.ran < 28;
    b.speed += ((runs ? k.flees * (0.8 + (b.phase % 5) / 12) : 0) - b.speed) * Math.min(1, dt * 3);
    if (b.speed > 0.2) {
      // straight away from the track
      const want = Math.atan2(p.x - p.tx, p.z - p.tz) + Math.sin(b.phase) * 0.5;
      b.turn += hush(want - b.turn) * Math.min(1, dt * 5);
      b.x += Math.sin(b.turn) * b.speed * dt;
      b.z += Math.cos(b.turn) * b.speed * dt;
      b.ran += b.speed * dt;
    }
    const flying = k === HERON && b.ran > 0.5;
    if (flying) {
      b.up = Math.min(26, b.up + dt * 3);
      b.x += Math.sin(b.turn) * dt * 5;
      b.z += Math.cos(b.turn) * dt * 5;
    }
    b.group.position.set(b.x, this.scenery.surface(b.x, b.z) + b.up - (k.pose === 'sit' ? k.tall * 0.25 * b.size : 0.03), b.z);
    const hop = b.speed > 3 && !flying ? Math.abs(Math.sin(t * 9)) * 0.22 : 0;
    b.group.position.y += hop;
    b.group.rotation.set(k.pose === 'sit' ? -0.75 : 0, b.turn, 0, 'YXZ');
    // legs: a gallop while running, still otherwise; a monkey on its haunches folds its own
    b.legs.forEach((leg, n) => (leg.rotation.x = flying ? 1.3 : k.pose === 'sit' ? (n < 2 ? 0.35 : -1.1) : b.speed > 0.2 ? Math.sin(t * 14 + (n < 2 ? 0 : 2.4) + (n % 2) * 0.5) * 0.75 : 0));
    b.wings.forEach((w) => ((w.visible = flying), (w.rotation.z = Math.sin(t * 7) * 0.6)));
    // the head: down to graze, up and towards the train as it comes
    let nod = 0, look = 0;
    if (startled && b.speed < 0.2) {
      look = Math.max(-1.2, Math.min(1.2, hush(towards - b.turn)));
      nod = k.pose === 'sit' ? 0.6 : -0.1;
    } else if (k.pose === 'graze' && b.speed < 0.2) nod = Math.sin(t * 0.35) > -0.35 ? 1.75 + Math.sin(t * 3) * 0.07 : 0.1;
    else (nod = k.pose === 'sit' ? 0.7 : 0.05), (look = Math.sin(t * 0.5) * 0.7);
    const ease = Math.min(1, dt * 3.5);
    b.head.rotation.x += (nod - b.head.rotation.x) * ease;
    b.head.rotation.y += (look - b.head.rotation.y) * ease;
  }
}
