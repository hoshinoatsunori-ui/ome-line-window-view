/**
 * Level crossings: found where a road and a track meet at one height. Each shuts well before a train gets to it, with
 * its lamps flashing and then its arms coming down, and opens once no train is on it or near. The cars go by it.
 */
import * as THREE from './engine';
import { mergeGeometries } from './engine';
import type { RoadNet } from './roadcars';
import type { Edge, Track } from './track';
import type { Train } from './train';

const LEVEL = 2.5; // metres between road and rail, at most, for them to meet
const CLEAR = 3.4; // from the middle of the outer track to where the arm comes down
const TOGETHER = 18; // tracks this near one another along the road are one crossing
const WARNING = 20; // seconds before the train that it shuts
const NEAR = 60; // metres before it at which a train keeps it shut, even one that stands
const LOWERING = 4, DELAY = 2; // seconds the arms take, and the lamps flash before
const CELL = 50;

export interface Crossing {
  /** where the road's middle and each track meet */
  at: { x: number; y: number; z: number }[];
  /** the way the road goes */
  dx: number;
  dz: number;
  width: number;
  shut: boolean;
  /** seconds it has been shut */
  since: number;
  /** a train came to be here without having run up to it, so that nothing could get out of its way */
  sudden: boolean;
  /** how far the arms are down, 0 to 1 */
  down: number;
  arms: number[];
}

/** A track met going along a stretch of road: `t` metres along it, and how far before that to stop. */
export interface Meeting { t: number; clear: number; crossing: Crossing }

interface Arm { x: number; y: number; z: number; yaw: number; length: number }

export class Crossings {
  readonly group = new THREE.Group();
  readonly list: Crossing[] = [];
  private meetings = new Map<string, Meeting[]>(); // by the road points left and driven to
  private onEdge = new Map<Edge, { s: number; crossing: Crossing }[]>();
  private cells = new Map<string, Crossing[]>();
  private arms: Arm[] = [];
  private bars: THREE.InstancedMesh[] = [];
  private lit: THREE.InstancedMesh[] = [];
  private dummy = new THREE.Object3D();
  private none = new THREE.Matrix4().makeScale(0, 0, 0);
  private clock = 0;
  private wait = 0;

  constructor(track: Track, net: RoadNet, heightAt: (x: number, z: number, dx: number, dz: number, up: number, rank: number) => number) {
    const cells = new Map<string, [Edge, number][]>();
    for (const e of track.edges) {
      if (e.street) continue; // runs along in the road, with the cars
      for (let k = 1; k < e.x.length; k++) {
        const key = `${Math.floor(e.x[k] / CELL)},${Math.floor(e.z[k] / CELL)}`;
        (cells.get(key) ?? cells.set(key, []).get(key)!).push([e, k]);
      }
    }
    const ends: { crossing: Crossing; y: number[] }[] = [];
    net.next.forEach((links, a) => {
      for (const link of links) {
        const b = link.to;
        // a road that goes both ways is looked at once
        const back = net.next[b].some((o) => o.to === a);
        if (back && b < a) continue;
        const ax = net.x[a], az = net.z[a], ex = net.x[b] - ax, ez = net.z[b] - az, length = Math.hypot(ex, ez);
        if (length < 0.01) continue;
        const near = new Set<[Edge, number]>();
        for (let i = Math.floor((Math.min(ax, ax + ex) - 5) / CELL); i <= Math.floor((Math.max(ax, ax + ex) + 5) / CELL); i++)
          for (let j = Math.floor((Math.min(az, az + ez) - 5) / CELL); j <= Math.floor((Math.max(az, az + ez) + 5) / CELL); j++)
            for (const q of cells.get(`${i},${j}`) ?? []) near.add(q);
        const dx = ex / length, dz = ez / length;
        for (const [e, k] of near) {
          const bx = e.x[k - 1], bz = e.z[k - 1], fx = e.x[k] - bx, fz = e.z[k] - bz, det = ex * fz - ez * fx;
          if (!det) continue;
          const t = ((bx - ax) * fz - (bz - az) * fx) / det, u = ((bx - ax) * ez - (bz - az) * ex) / det;
          if (t < 0 || t > 1 || u < 0 || u > 1) continue;
          const x = ax + ex * t, z = az + ez * t, rail = e.y[k - 1] + (e.y[k] - e.y[k - 1]) * u;
          const road = heightAt(ax, az, dx, dz, net.up[a], link.rank) * (1 - t) + heightAt(net.x[b], net.z[b], dx, dz, net.up[b], link.rank) * t;
          if (Math.abs(rail - road) > LEVEL) continue;
          let crossing = this.list.find((c) => {
            const p = c.at[0], rx = x - p.x, rz = z - p.z;
            return Math.abs(rx * c.dz - rz * c.dx) < 4 && Math.abs(dx * c.dx + dz * c.dz) > 0.8 && c.at.some((q) => Math.hypot(q.x - x, q.z - z) < TOGETHER);
          });
          if (!crossing) this.list.push((crossing = { at: [], dx, dz, width: link.width, shut: false, since: 0, sudden: false, down: 0, arms: [] }));
          crossing.at.push({ x, y: road, z });
          // a track that runs aslant is reached sooner by one side of the road
          const sin = Math.max(0.35, Math.abs(det) / (length * Math.hypot(fx, fz))), clear = (CLEAR + (link.width / 2) * Math.sqrt(1 - sin * sin)) / sin;
          const meet = (from: number, to: number, at: number) => {
            const key = `${from}>${to}`;
            (this.meetings.get(key) ?? this.meetings.set(key, []).get(key)!).push({ t: at, clear, crossing: crossing! });
          };
          meet(a, b, t * length);
          if (back) meet(b, a, (1 - t) * length);
          (this.onEdge.get(e) ?? this.onEdge.set(e, []).get(e)!).push({ s: e.s[k - 1] + (e.s[k] - e.s[k - 1]) * u, crossing });
          const p = ends.find((q) => q.crossing === crossing);
          const along = (x - crossing.at[0].x) * crossing.dx + (z - crossing.at[0].z) * crossing.dz;
          if (p) p.y.push(along - clear, along + clear);
          else ends.push({ crossing, y: [along - clear, along + clear] });
        }
      }
    });
    for (const m of this.meetings.values()) m.sort((p, q) => p.t - q.t);
    for (const c of this.list)
      for (const p of c.at) {
        const key = `${Math.floor(p.x / CELL)},${Math.floor(p.z / CELL)}`, cell = this.cells.get(key) ?? this.cells.set(key, []).get(key)!;
        if (!cell.includes(c)) cell.push(c);
      }

    // a post on the left of each way in, and on the right as well where the road is wide
    for (const { crossing: c, y: along } of ends)
      for (const way of [1, -1]) {
        const d = way === 1 ? Math.min(...along) : Math.max(...along), hx = c.dx * way, hz = c.dz * way;
        const mx = c.at[0].x + c.dx * d, mz = c.at[0].z + c.dz * d;
        const y = c.at.reduce((low, p) => (Math.hypot(p.x - mx, p.z - mz) < Math.hypot(low.x - mx, low.z - mz) ? p : low)).y;
        const wide = c.width > 6.5, out = c.width / 2 + 0.5;
        for (const side of wide ? [1, -1] : [1]) {
          // to the left of a heading (hx, hz) is (hz, -hx); the arm reaches back over the road
          const lx = hz * side, lz = -hx * side;
          c.arms.push(this.arms.length);
          this.arms.push({ x: mx + lx * out, y, z: mz + lz * out, yaw: Math.atan2(lz, -lx), length: wide ? c.width / 2 + 0.3 : c.width + 0.6 });
        }
      }
    this.build();
  }

  /** The tracks met on the way from one road point to the next, in order. */
  on(a: number, b: number): Meeting[] | undefined {
    return this.meetings.get(`${a}>${b}`);
  }

  /** Whether a place is on a crossing, or so near that something put there would stand on it. */
  covers(x: number, z: number, reach: number) {
    return this.around(x, z).some((c) => c.at.some((p) => Math.hypot(p.x - x, p.z - z) < reach));
  }

  private around(x: number, z: number) {
    const out: Crossing[] = [], i = Math.floor(x / CELL), j = Math.floor(z / CELL);
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) out.push(...(this.cells.get(`${a},${b}`) ?? []));
    return out;
  }

  private build() {
    const n = this.arms.length;
    if (!n) return;
    const box = (w: number, h: number, l: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, l).toNonIndexed().translate(x, y, z);
    const paint = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.6 });
    const yellow = paint(0xf2c200), black = paint(0x1b1c1f);
    const bands = (odd: number) => mergeGeometries([0, 1, 2, 3, 4].map((i) => box(0.1, 0.1, 0.08, (i * 2 + odd + 0.5) / 10, 0, 0)));
    const post = (parts: THREE.BufferGeometry[], material: THREE.Material) => {
      const mesh = new THREE.InstancedMesh(mergeGeometries(parts), material, n);
      mesh.castShadow = true;
      this.group.add(mesh);
      return mesh;
    };
    const cross = (turn: number, z: number) => new THREE.BoxGeometry(1.1, 0.16, 0.05).toNonIndexed().rotateZ(turn).translate(0, 2.75, z);
    const still = [
      post([box(0.14, 0.7, 0.14, 0, 0.35, 0), box(0.14, 0.7, 0.14, 0, 1.75, 0), cross(0.7, 0.08), cross(0.7, -0.08)], yellow),
      post([box(0.14, 0.7, 0.14, 0, 1.05, 0), box(0.14, 1.0, 0.14, 0, 2.6, 0), box(0.5, 0.9, 0.4, 0, 0.45, 0), box(1.0, 0.36, 0.12, 0, 2.15, 0), cross(-0.7, 0.08), cross(-0.7, -0.08)], black),
    ];
    // the bands are a tenth of the arm each: stretched to its length
    this.bars = [0, 1].map((odd) => post([bands(odd)], odd ? black : yellow));
    const red = new THREE.MeshStandardMaterial({ color: 0xff2a1c, emissive: 0xff2010, emissiveIntensity: 2.2 });
    this.lit = [-0.3, 0.3].map((x) => post([box(0.24, 0.24, 0.22, x, 2.15, 0)], red));
    this.arms.forEach((arm, i) => {
      this.dummy.position.set(arm.x, arm.y, arm.z);
      this.dummy.rotation.set(0, arm.yaw, 0, 'YXZ');
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      for (const mesh of still) mesh.setMatrixAt(i, this.dummy.matrix);
      for (const mesh of this.lit) mesh.setMatrixAt(i, this.none);
      this.swing(i, 0);
    });
  }

  private swing(i: number, down: number) {
    const arm = this.arms[i];
    this.dummy.position.set(arm.x, arm.y + 0.95, arm.z);
    this.dummy.rotation.set(0, arm.yaw, (1 - down) * 1.45, 'YXZ');
    this.dummy.scale.set(arm.length, 1, 1);
    this.dummy.updateMatrix();
    for (const mesh of this.bars) mesh.setMatrixAt(i, this.dummy.matrix);
  }

  update(dt: number, trains: Train[]) {
    const beat = Math.floor(this.clock * 1.8);
    this.clock += dt;
    if ((this.wait -= dt) <= 0) {
      this.wait = 0.2;
      this.watch(trains);
    }
    const flip = Math.floor(this.clock * 1.8);
    for (const c of this.list) {
      if (c.shut) c.since += dt;
      const to = c.shut && c.since > DELAY ? 1 : c.shut ? c.down : 0;
      if (to !== c.down) {
        const step = dt / LOWERING;
        c.down = to > c.down ? Math.min(to, c.down + step) : Math.max(to, c.down - step);
        for (const i of c.arms) this.swing(i, c.down);
      }
      if (c.shut && (flip !== beat || c.since <= dt)) this.flash(c, flip % 2);
    }
  }

  /** Which of the two lamps of a crossing is lit: 0 or 1, or neither. */
  private flash(c: Crossing, which: number) {
    for (const i of c.arms) {
      const arm = this.arms[i];
      this.dummy.position.set(arm.x, arm.y, arm.z);
      this.dummy.rotation.set(0, arm.yaw, 0, 'YXZ');
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.lit.forEach((mesh, k) => mesh.setMatrixAt(i, k === which ? this.dummy.matrix : this.none));
    }
  }

  /** Find the crossings that trains are on or coming to, by the way each takes over the points. */
  private watch(trains: Train[]) {
    const wanted = new Map<Crossing, number>(); // seconds until the train is there
    const p = { x: 0, y: 0, z: 0 };
    const want = (c: Crossing, time: number) => wanted.set(c, Math.min(time, wanted.get(c) ?? Infinity));
    for (const train of trains) {
      for (let d = 0; d <= train.length + 4; d += 4) {
        train.along(Math.min(d, train.length), p);
        for (const c of this.around(p.x, p.z)) if (c.at.some((q) => Math.abs(q.y - p.y) < 4 && Math.hypot(q.x - p.x, q.z - p.z) < 6)) want(c, 0);
      }
      const spot = { ...train.spot }, look = Math.max(NEAR, train.speed * WARNING + 20);
      for (let gone = 0; gone < look; ) {
        const left = spot.dir === 1 ? spot.edge.length - spot.s : spot.s;
        for (const m of this.onEdge.get(spot.edge) ?? []) {
          const d = (m.s - spot.s) * spot.dir;
          if (d >= 0 && gone + d < look) want(m.crossing, (gone + d) / Math.max(1, train.speed));
        }
        gone += left + 0.01;
        if (!train.goOn(spot, left + 0.01)) break;
      }
    }
    for (const c of this.list) {
      const time = wanted.get(c), was = c.shut;
      c.shut = time !== undefined;
      c.sudden = c.shut && !was && time! < 4;
      if (c.shut && !was) c.since = 0;
      if (!c.shut && was) this.flash(c, -1);
    }
  }
}
