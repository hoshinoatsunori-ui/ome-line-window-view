/**
 * The trees beside the line, one map tile at a time: cedars and broad-leaved trees where the map says there are woods,
 * and a few on open ground. They keep off the track, the roads and the houses, and on the side where the land falls
 * away from the line they stay low, so that the valley can be seen from the window.
 */
import * as THREE from './engine';
import { mergeGeometries } from './engine';
import { LITE } from './lite';
import { CONIFER, OPEN, chance, wooded } from './land';

const STEP = LITE ? 9 : 7.5; // metres between trees near the track
const CLOSE = LITE ? 80 : 130; // that near it; further out they are fewer and larger
const THIN = LITE ? 3 : 2; // further out, one tree in so many each way
const BANK = 45; // the bank below the line where trees are kept low

export interface Site {
  /** The tile, and its edges in metres. */
  tx: number;
  ty: number;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  cover(x: number, z: number): number;
  /** The ground as it is drawn. */
  ground(x: number, z: number): number;
  /** The nearest track that is not underground, within BANK metres: how far off, and the height of its rails. */
  track(x: number, z: number, within: number): { d: number; y: number } | null;
  /** Some places on the track in and around the tile. */
  line: [number, number][];
  /** Whether something else stands here. */
  taken(x: number, z: number): boolean;
}

/** Leaves darker below than above, so that a wood does not look flat. */
function shaded(g: THREE.BufferGeometry, low: number, high: number, tint: [number, number, number] = [1, 1, 1]) {
  const flat = g.index ? g.toNonIndexed() : g, p = flat.getAttribute('position')!.array, c = new Float32Array(p.length);
  let y0 = Infinity, y1 = -Infinity;
  for (let i = 1; i < p.length; i += 3) (y0 = Math.min(y0, p[i])), (y1 = Math.max(y1, p[i]));
  for (let i = 0; i < p.length; i += 3) {
    const v = low + ((high - low) * (p[i + 1] - y0)) / (y1 - y0 || 1);
    for (let k = 0; k < 3; k++) c[i + k] = v * tint[k];
  }
  flat.setAttribute('color', new THREE.BufferAttribute(c, 3));
  flat.computeVertexNormals();
  return flat;
}

// both one metre high, to be scaled
const BARK: [number, number, number] = [1.5, 0.75, 0.9];
const cedar = () => mergeGeometries([
  shaded(new THREE.CylinderGeometry(0.018, 0.026, 0.3, 4, 1, true).translate(0, 0.15, 0), 0.35, 0.35, BARK),
  shaded(new THREE.ConeGeometry(0.17, 0.52, 6, 1, true).translate(0, 0.44, 0), 0.45, 0.85),
  shaded(new THREE.ConeGeometry(0.12, 0.42, 6, 1, true).translate(0, 0.79, 0), 0.65, 1.15),
]);
const broad = () => mergeGeometries([
  shaded(new THREE.CylinderGeometry(0.02, 0.035, 0.45, 4, 1, true).translate(0, 0.22, 0), 0.4, 0.4, BARK),
  shaded(new THREE.IcosahedronGeometry(0.3, 0).scale(1, 0.9, 1).translate(0, 0.66, 0), 0.5, 1.15),
  shaded(new THREE.IcosahedronGeometry(0.2, 0).translate(0.17, 0.5, 0.09), 0.5, 0.95),
]);
const CEDARS = [0x34552f, 0x2c4b2c, 0x3e5f33, 0x2f5038], LEAVES = [0x5f8a35, 0x6f9a3c, 0x4f7a32, 0x86a746, 0x5a8540];

export class Woods {
  private shapes = [cedar(), broad()];
  private material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });

  /** The trees of a tile: at most two meshes, to be disposed of with it. */
  plant(site: Site): THREE.InstancedMesh[] {
    const { x0, x1, z0, z1 } = site, across = Math.floor((x1 - x0) / STEP), down = Math.floor((z1 - z0) / STEP);
    const trees: { x: number; y: number; z: number; h: number; w: number; turn: number; color: number }[][] = [[], []];
    for (let i = 0; i < across; i++)
      for (let j = 0; j < down; j++) {
        const at = (n: number) => chance(site.tx * 97 + i, site.ty * 89 + j, n);
        const x = x0 + (i + 0.1 + at(1) * 0.8) * STEP, z = z0 + (j + 0.1 + at(2) * 0.8) * STEP;
        const cover = site.cover(x, z), wood = wooded(cover);
        if (!wood && (cover !== OPEN || at(3) > 0.03)) continue;
        let far = Infinity;
        for (const [px, pz] of site.line) far = Math.min(far, (px - x) ** 2 + (pz - z) ** 2);
        const close = far < CLOSE * CLOSE;
        if (wood && !close && (i % THIN || j % THIN)) continue;
        const kind = wood && at(4) < (cover === CONIFER ? 0.95 : 0.55) ? 0 : 1;
        let h = (kind ? 7 + at(5) * 6 : 11 + at(5) * 9) * (close ? 1 : 1.25);
        const near = site.track(x, z, BANK), y = site.ground(x, z);
        if (near) {
          if (near.d < 5 + h * 0.13) continue;
          if (y < near.y - 1) h = Math.min(h, near.y + 1 - y);
          if (h < 2) continue;
        }
        if (site.taken(x, z)) continue;
        const colors = kind ? LEAVES : CEDARS;
        trees[kind].push({ x, y: y - 0.4, z, h, w: h * (1.05 + at(6) * 0.45) * (close ? 1 : LITE ? 2 : 1.55), turn: at(7) * 6.3, color: colors[Math.floor(at(8) * colors.length)] });
      }
    const place = new THREE.Object3D(), color = new THREE.Color();
    return trees.flatMap((list, kind) => {
      if (!list.length) return [];
      const mesh = new THREE.InstancedMesh(this.shapes[kind], this.material, list.length);
      list.forEach((t, n) => {
        place.position.set(t.x, t.y, t.z);
        place.rotation.set(0, t.turn, 0);
        place.scale.set(t.w, t.h, t.w);
        place.updateMatrix();
        mesh.setMatrixAt(n, place.matrix);
        mesh.setColorAt(n, color.setHex(t.color));
      });
      mesh.castShadow = !LITE;
      mesh.receiveShadow = true;
      return [mesh];
    });
  }
}
