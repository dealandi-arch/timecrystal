import * as THREE from 'three';
import { CHARACTERS, type Appearance, getCharacterLook } from '../rpg/pixelArt';
import { BIOMES, type BiomeId, ISLANDS, type LandmarkPlace, SEA_LEVEL, TOWNS, TOWN_RADIUS, type TownPlace, biomeAt, groundHeight, islandAt, rngFrom } from './atlas';
import type { Monster } from './monsters';

// Everything the world draws: terrain chunks, trees, towns, landmarks, monsters, players and name tags.

export const CHUNK = 64;
const SEGS = 32;

const mats = new Map<string, THREE.MeshStandardMaterial>();
const mat = (color: string, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
  const key = color + JSON.stringify(extra);
  let m = mats.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true, ...extra });
    mats.set(key, m);
  }
  return m;
};
export const disposeShared = () => {
  for (const m of mats.values()) m.dispose();
  mats.clear();
  for (const g of geos.values()) g.dispose();
  geos.clear();
};
const geos = new Map<string, THREE.BufferGeometry>();
const boxGeo = (w: number, h: number, d: number) => {
  const key = `b${w},${h},${d}`;
  let g = geos.get(key);
  if (!g) geos.set(key, (g = new THREE.BoxGeometry(w, h, d)));
  return g;
};
export const box = (w: number, h: number, d: number, color: string, y = 0, x = 0, z = 0, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
  const m = new THREE.Mesh(boxGeo(w, h, d), mat(color, extra));
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
};
const glow = (m: THREE.Mesh, color: string) => {
  m.material = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1 });
  m.castShadow = false;
  return m;
};

// ----- terrain -----
const terrainMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 });
const tint = new THREE.Color();

// A chunk of ground, or null if it's all open sea.
export function buildTerrain(cx: number, cz: number): THREE.Mesh | null {
  const x0 = cx * CHUNK;
  const z0 = cz * CHUNK;
  const mid = { x: x0 + CHUNK / 2, z: z0 + CHUNK / 2 };
  if (!ISLANDS.some((i) => Math.hypot(i.x - mid.x, i.z - mid.z) < i.r * 1.45 + CHUNK * 0.75)) return null;
  const geo = new THREE.PlaneGeometry(CHUNK, CHUNK, SEGS, SEGS);
  geo.rotateX(-Math.PI / 2);
  geo.translate(mid.x, 0, mid.z);
  const pos = geo.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = groundHeight(x, z);
    pos.setY(i, h);
    const biome = biomeAt(x, z);
    const b = biome ? BIOMES[biome] : BIOMES.beach;
    const grain = (Math.sin(x * 0.7) * Math.cos(z * 0.6) + 1) * 0.5;
    tint.set(grain > 0.55 ? b.ground : b.ground2);
    if (h < SEA_LEVEL + 0.25) tint.set('#c9b07a');
    else if (biome === 'mountain' || biome === 'volcano') {
      if (h > 16) tint.set(biome === 'volcano' ? '#7f1d1d' : '#f8fafc');
      else if (h > 9) tint.set('#6b6560');
    }
    if (biome === 'volcano' && h > 12) tint.set(grain > 0.5 ? '#ea580c' : '#44403c');
    tint.offsetHSL(0, 0, (grain - 0.5) * 0.05);
    colors.set([tint.r, tint.g, tint.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, terrainMaterial);
  mesh.receiveShadow = true;
  return mesh;
}

// ----- trees and rocks -----
interface Recipe {
  trunk: [number, number, number, string];
  crown?: [number, number, number, string, number]; // size, colour, height of its middle
  crown2?: [number, number, number, string, number];
  cone?: boolean;
}
const RECIPES: Record<string, Recipe> = {
  oak: { trunk: [0.7, 2.6, 0.7, '#7c4a21'], crown: [3, 2.6, 3, '#15803d', 3.8], crown2: [2, 1.6, 2, '#22c55e', 5.5] },
  jungle: { trunk: [1, 4.5, 1, '#5b3a1a'], crown: [5, 3, 5, '#166534', 6], crown2: [3, 2, 3, '#22c55e', 8.2] },
  cactus: { trunk: [0.8, 3.2, 0.8, '#16a34a'], crown: [2.2, 0.7, 0.7, '#22c55e', 2.2] },
  acacia: { trunk: [0.6, 3.4, 0.6, '#78350f'], crown: [5.4, 0.9, 5.4, '#a3a33a', 3.9] },
  pine: { trunk: [0.6, 2, 0.6, '#5b3a1a'], crown: [2.6, 4.4, 2.6, '#166534', 4.2], cone: true },
  dead: { trunk: [0.5, 3.4, 0.5, '#4b3a2a'], crown: [2.6, 0.4, 0.4, '#3f2f22', 2.8] },
  cherry: { trunk: [0.7, 2.4, 0.7, '#6b4423'], crown: [3.4, 2.6, 3.4, '#f9a8d4', 3.6], crown2: [2, 1.6, 2, '#fbcfe8', 5.2] },
  palm: { trunk: [0.5, 3.8, 0.5, '#a16207'], crown: [3.8, 0.5, 3.8, '#22c55e', 4] },
};
const recipeGeo = new Map<string, THREE.BufferGeometry>();
const partGeo = (key: string, make: () => THREE.BufferGeometry) => {
  let g = recipeGeo.get(key);
  if (!g) recipeGeo.set(key, (g = make()));
  return g;
};

// The trees and rocks of one chunk, in as few meshes as possible.
export function buildScenery(cx: number, cz: number): THREE.Group {
  const group = new THREE.Group();
  const rng = rngFrom(cx * 73856093 + cz * 19349663 + 7);
  const spots = new Map<string, { x: number; y: number; z: number; s: number }[]>();
  const rocks: { x: number; y: number; z: number; s: number }[] = [];
  for (let gx = 0; gx < CHUNK; gx += 5) {
    for (let gz = 0; gz < CHUNK; gz += 5) {
      const x = cx * CHUNK + gx + rng() * 5;
      const z = cz * CHUNK + gz + rng() * 5;
      const biome = biomeAt(x, z);
      if (!biome) continue;
      const h = groundHeight(x, z);
      if (h < 0.3) continue;
      if (TOWNS.some((t) => Math.hypot(x - t.x, z - t.z) < TOWN_RADIUS + 3)) continue;
      const b = BIOMES[biome];
      const s = 0.8 + rng() * 0.7;
      if (b.tree !== 'none' && rng() < b.trees * 0.45) {
        const list = spots.get(b.tree) ?? [];
        list.push({ x, y: h, z, s });
        spots.set(b.tree, list);
      } else if (rng() < 0.05 + (biome === 'mountain' || biome === 'badlands' || biome === 'volcano' ? 0.12 : 0)) rocks.push({ x, y: h, z, s: 0.6 + rng() * 1.4 });
    }
  }
  const m4 = new THREE.Matrix4();
  const place = (inst: THREE.InstancedMesh, list: { x: number; y: number; z: number; s: number }[], lift: number, yaw = 0) => {
    list.forEach((t, i) => {
      m4.compose(new THREE.Vector3(t.x, t.y + lift * t.s, t.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw + t.x), new THREE.Vector3(t.s, t.s, t.s));
      inst.setMatrixAt(i, m4);
    });
    inst.castShadow = true;
    inst.frustumCulled = false;
    group.add(inst);
  };
  for (const [kind, list] of spots) {
    const r = RECIPES[kind];
    const t = r.trunk;
    place(new THREE.InstancedMesh(partGeo(`${kind}-t`, () => new THREE.BoxGeometry(t[0], t[1], t[2])), mat(t[3]), list.length), list, t[1] / 2);
    for (const part of [r.crown, r.crown2]) {
      if (!part) continue;
      place(new THREE.InstancedMesh(partGeo(`${kind}-${part[3]}`, () => (r.cone ? new THREE.ConeGeometry(part[0] * 0.6, part[1], 7) : new THREE.BoxGeometry(part[0], part[1], part[2]))), mat(part[3]), list.length), list, part[4]);
    }
  }
  if (rocks.length) {
    const inst = new THREE.InstancedMesh(partGeo('rock', () => new THREE.DodecahedronGeometry(1, 0)), mat('#78716c'), rocks.length);
    place(inst, rocks, 0.4);
  }
  return group;
}

// ----- towns and landmarks -----
export function buildTown(town: TownPlace): THREE.Group {
  const g = new THREE.Group();
  const y = groundHeight(town.x, town.z);
  g.add(box(2, 0.4, 2, '#57534e', y + 0.2, town.x, town.z));
  const fire = box(0.8, 1.1, 0.8, '#fb923c', y + 0.95, town.x, town.z, { emissive: '#f97316' });
  fire.name = 'fire';
  g.add(fire);
  const light = new THREE.PointLight('#fb923c', 1.6, 20);
  light.position.set(town.x, y + 2.2, town.z);
  g.add(light);
  // the notice post
  g.add(box(0.3, 6, 0.3, '#422006', y + 3, town.x + 3, town.z + 3), box(3, 1.6, 0.1, '#ef4444', y + 5.4, town.x + 4.5, town.z + 3));
  const colors = ['#f59e0b', '#ef4444', '#38bdf8', '#a78bfa', '#34d399', '#f472b6'];
  town.houses.forEach((h, i) => {
    const hy = groundHeight(h.x, h.z);
    const house = new THREE.Group();
    house.position.set(h.x, hy, h.z);
    house.rotation.y = h.yaw;
    house.add(box(5, 3, 5, '#d6b98c', 1.5));
    const roof = new THREE.Mesh(new THREE.ConeGeometry(4.4, 2.4, 4), mat(colors[i % colors.length]));
    roof.position.y = 4.2;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    house.add(roof);
    house.add(box(1.1, 1.9, 0.12, '#422006', 0.95, 0, 2.55), box(0.9, 0.9, 0.12, '#7dd3fc', 1.9, 1.6, 2.53));
    g.add(house);
  });
  return g;
}

export function buildLandmark(l: LandmarkPlace): THREE.Group {
  const g = new THREE.Group();
  const y = groundHeight(l.x, l.z);
  g.position.set(l.x, y, l.z);
  const add = (...m: THREE.Object3D[]) => m.forEach((o) => g.add(o));
  switch (l.kind) {
    case 'lighthouse':
      add(box(3, 6, 3, '#f8fafc', 3), box(3.4, 0.7, 3.4, '#ef4444', 6.3), box(1.6, 1.6, 1.6, '#fde047', 7.4, 0, 0, { emissive: '#facc15' }));
      break;
    case 'pyramid':
      for (let i = 0; i < 8; i++) add(box(34 - i * 4, 2.2, 34 - i * 4, i % 2 ? '#e8c56b' : '#d9b256', 1.1 + i * 2.2));
      add(box(2, 3, 2, '#fde047', 20, 0, 0, { emissive: '#facc15' }));
      break;
    case 'baobab':
      add(box(5, 9, 5, '#7c4a21', 4.5), box(14, 2, 14, '#65a30d', 10), box(9, 1.6, 9, '#84cc16', 11.8));
      break;
    case 'spire':
      for (let i = 0; i < 7; i++) add(box(8 - i, 4, 8 - i, '#bae6fd', 2 + i * 4, 0, 0, { transparent: true, opacity: 0.85 }));
      add(box(1.4, 4, 1.4, '#ffffff', 31, 0, 0, { emissive: '#7dd3fc' }));
      break;
    case 'temple':
      add(box(18, 2, 18, '#a8a29e', 1), box(12, 6, 12, '#78716c', 5), box(14, 1, 14, '#57534e', 8.5), box(2, 5, 2, '#a8a29e', 11, 6, 6), box(2, 5, 2, '#a8a29e', 11, -6, -6), box(2.4, 2.4, 2.4, '#4ade80', 10.4, 0, 0, { emissive: '#22c55e' }));
      break;
    case 'shipwreck': {
      const hull = box(14, 3, 5, '#7c4a21', 1.4);
      hull.rotation.z = 0.25;
      const mast = box(0.5, 10, 0.5, '#5b3a1a', 6, 2, 0);
      mast.rotation.z = -0.35;
      add(hull, mast, box(5, 3, 0.2, '#e2e8f0', 7, 4, 0));
      break;
    }
    case 'sakura':
      add(box(3, 9, 3, '#6b4423', 4.5), box(15, 4, 15, '#f9a8d4', 11), box(10, 3, 10, '#fbcfe8', 14), box(6, 2, 6, '#f472b6', 16));
      break;
    case 'arch':
      add(box(5, 16, 7, '#b8643a', 8, -9), box(5, 16, 7, '#b8643a', 8, 9), box(23, 5, 7, '#b8643a', 17.5));
      break;
  }
  return g;
}

// ----- chests -----
export function buildChest(color: string): THREE.Group {
  const g = new THREE.Group();
  g.add(box(1.6, 1, 1.1, '#7c4a21', 0.5), box(1.7, 0.4, 1.2, '#a16207', 1.15), box(0.3, 0.4, 0.15, color, 0.8, 0, 0.6, { emissive: color }));
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.8, 12, 8, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
  beam.position.y = 6;
  beam.name = 'beam';
  g.add(beam);
  return g;
}

// ----- name tags: a name, a line of small text and a health bar that really follows the health -----
export interface Tag {
  sprite: THREE.Sprite;
  set: (name: string, sub: string, share: number, color?: string) => void;
}
export function makeTag(name: string, sub: string, share = 1, color = '#fff'): Tag {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 100;
  const texture = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  sprite.scale.set(5.6, 1.75, 1);
  sprite.renderOrder = 8;
  let shown = '';
  const set = (n: string, s: string, sh: number, c = color) => {
    const key = `${n}|${s}|${Math.round(sh * 40)}|${c}`;
    if (key === shown) return;
    shown = key;
    const g = canvas.getContext('2d');
    if (!g) return;
    g.clearRect(0, 0, 320, 100);
    g.textAlign = 'center';
    g.lineJoin = 'round';
    g.font = 'bold 34px sans-serif';
    g.lineWidth = 7;
    g.strokeStyle = '#0f172a';
    g.fillStyle = c;
    g.strokeText(n, 160, 34);
    g.fillText(n, 160, 34);
    if (s) {
      g.font = 'bold 22px sans-serif';
      g.fillStyle = '#fde68a';
      g.strokeText(s, 160, 60);
      g.fillText(s, 160, 60);
    }
    // the health bar sits under the name
    g.fillStyle = '#0f172a';
    g.fillRect(60, 70, 200, 18);
    const k = Math.max(0, Math.min(1, sh));
    g.fillStyle = k > 0.5 ? '#4ade80' : k > 0.25 ? '#facc15' : '#f87171';
    g.fillRect(63, 73, 194 * k, 12);
    texture.needsUpdate = true;
  };
  set(name, sub, share, color);
  return { sprite, set };
}

// ----- people -----
export function buildAvatar(heroId: string, appearance: Appearance) {
  const hero = CHARACTERS.find((c) => c.id === heroId) ?? CHARACTERS[0];
  const p = getCharacterLook(hero, appearance === 'original' ? 'human' : appearance).palette as Record<string, string>;
  const group = new THREE.Group();
  const raccoon = heroId === 'avcooon';
  const skin = raccoon ? '#9ca3af' : p.s ?? '#f1c27d';
  const shirt = raccoon ? '#374151' : p.y ?? p.a ?? '#6366f1';
  const pants = raccoon ? '#1f2937' : p.d ?? '#334155';
  const hair = raccoon ? '#e5e7eb' : p.h ?? '#1c1917';
  const torso = box(1.1, 1.4, 0.6, shirt, 1.9);
  const head = box(0.95, 0.95, 0.95, skin, 3.05);
  const armL = box(0.45, 1.3, 0.45, skin, 1.95, -0.8);
  const armR = box(0.45, 1.3, 0.45, skin, 1.95, 0.8);
  const legL = box(0.5, 1.2, 0.5, pants, 0.6, -0.28);
  const legR = box(0.5, 1.2, 0.5, pants, 0.6, 0.28);
  group.add(torso, head, box(1.02, 0.35, 1.02, hair, 3.55), armL, armR, legL, legR);
  for (const eye of [-0.22, 0.22]) group.add(glow(box(0.14, 0.14, 0.05, '#0f172a', 3.1, eye, 0.5), raccoon ? '#a7f3d0' : '#0f172a'));
  if (raccoon) {
    group.add(box(0.28, 0.3, 0.2, '#374151', 3.7, -0.3), box(0.28, 0.3, 0.2, '#374151', 3.7, 0.3), box(0.95, 0.28, 0.06, '#111827', 3.15, 0, 0.5));
    for (let i = 0; i < 4; i++) group.add(box(0.4, 0.4, 0.4, i % 2 ? '#e5e7eb' : '#111827', 1.1 + i * 0.1, 0, -0.5 - i * 0.35));
  }
  return { group, armL, armR, legL, legR };
}

// ----- monsters -----
export interface MonsterRig {
  group: THREE.Group;
  body: THREE.Mesh;
  legs: THREE.Object3D[];
  height: number;
}
export function buildMonster(m: Monster): MonsterRig {
  const s = m.size;
  const group = new THREE.Group();
  const legs: THREE.Object3D[] = [];
  const add = (...o: THREE.Object3D[]) => (o.forEach((x) => group.add(x)), o[0]);
  const eyes = (y: number, z: number, spread = 0.3) => {
    for (const side of [-spread, spread]) add(glow(box(0.2 * s, 0.2 * s, 0.1, m.eye, y, side * s, z), m.eye));
  };
  let body: THREE.Mesh;
  let height = 2 * s;
  switch (m.shape) {
    case 'blob':
      body = box(2 * s, 1.7 * s, 2 * s, m.color, 0.85 * s, 0, 0, { transparent: true, opacity: 0.82 });
      add(body);
      add(box(0.9 * s, 0.9 * s, 0.9 * s, m.accent, 0.8 * s, 0, 0, { transparent: true, opacity: 0.5 }));
      eyes(1.1 * s, 1.01 * s);
      height = 2 * s;
      break;
    case 'quad':
      body = box(1.2 * s, 1.1 * s, 2.2 * s, m.color, 1.2 * s);
      add(body);
      add(box(0.95 * s, 0.95 * s, 0.95 * s, m.color, 1.55 * s, 0, 1.45 * s));
      add(box(0.3 * s, 0.3 * s, 1.1 * s, m.accent, 1.3 * s, 0, -1.6 * s));
      add(box(1.4 * s, 0.5 * s, 0.8 * s, m.accent, 1.9 * s, 0, 0.9 * s)); // mane, tusks or ruff
      for (const lx of [-0.4, 0.4]) for (const lz of [-0.8, 0.8]) legs.push(add(box(0.3 * s, 0.9 * s, 0.3 * s, m.accent, 0.45 * s, lx * s, lz * s)));
      eyes(1.7 * s, 1.95 * s, 0.25);
      height = 2.6 * s;
      break;
    case 'biped':
      body = box(1.3 * s, 1.6 * s, 0.9 * s, m.color, 2 * s);
      add(body);
      add(box(0.9 * s, 0.9 * s, 0.9 * s, m.accent, 3.25 * s));
      for (const side of [-1, 1]) {
        add(box(0.5 * s, 1.5 * s, 0.5 * s, m.color, 2.1 * s, side * 0.95 * s));
        legs.push(add(box(0.55 * s, 1.3 * s, 0.55 * s, m.accent, 0.65 * s, side * 0.35 * s)));
      }
      eyes(3.3 * s, 0.47 * s, 0.22);
      height = 4.2 * s;
      break;
    case 'snake':
      body = box(0.9 * s, 0.7 * s, 1.2 * s, m.color, 0.4 * s, 0, 1.6 * s);
      add(body);
      for (let i = 0; i < 6; i++) add(box((0.85 - i * 0.1) * s, (0.65 - i * 0.07) * s, 1.1 * s, i % 2 ? m.accent : m.color, 0.35 * s, Math.sin(i) * 0.3 * s, (0.4 - i * 1.0) * s));
      eyes(0.65 * s, 2.2 * s, 0.25);
      height = 1.4 * s;
      break;
    case 'spider':
      body = box(1.5 * s, 0.9 * s, 1.8 * s, m.color, 0.9 * s);
      add(body);
      add(box(1.1 * s, 0.8 * s, 1.1 * s, m.accent, 1 * s, 0, -1.2 * s));
      for (let i = 0; i < 8; i++) {
        const side = i < 4 ? -1 : 1;
        const leg = box(1.5 * s, 0.14 * s, 0.14 * s, m.accent, 0.5 * s, side * 1.1 * s, ((i % 4) - 1.5) * 0.55 * s);
        leg.rotation.z = side * 0.6;
        legs.push(add(leg));
      }
      eyes(1.1 * s, 0.95 * s, 0.35);
      height = 1.8 * s;
      break;
    case 'floater': {
      body = new THREE.Mesh(new THREE.OctahedronGeometry(1.1 * s), new THREE.MeshStandardMaterial({ color: m.color, flatShading: true, transparent: true, opacity: 0.9, emissive: m.accent, emissiveIntensity: 0.35 }));
      body.position.y = 2.2 * s;
      body.castShadow = true;
      add(body);
      eyes(2.3 * s, 0.9 * s, 0.3);
      height = 3.6 * s;
      break;
    }
    case 'golem':
      body = box(2.4 * s, 2.6 * s, 1.8 * s, m.color, 2.2 * s);
      add(body);
      add(box(1.4 * s, 1.2 * s, 1.3 * s, m.accent, 3.9 * s), box(0.9 * s, 2 * s, 0.9 * s, m.accent, 2.3 * s, -1.7 * s), box(0.9 * s, 2 * s, 0.9 * s, m.accent, 2.3 * s, 1.7 * s));
      for (const side of [-0.6, 0.6]) legs.push(add(box(0.9 * s, 1.1 * s, 0.9 * s, m.accent, 0.55 * s, side * s)));
      eyes(4 * s, 0.66 * s, 0.35);
      height = 4.8 * s;
      break;
    case 'dragon':
      body = box(1.6 * s, 1.3 * s, 3 * s, m.color, 1.8 * s);
      add(body);
      add(box(1.1 * s, 1 * s, 1.4 * s, m.color, 2.5 * s, 0, 2 * s), box(0.6 * s, 0.6 * s, 2.4 * s, m.accent, 1.7 * s, 0, -2.6 * s));
      for (const side of [-1, 1]) {
        const wing = box(3 * s, 0.15 * s, 1.8 * s, m.accent, 2.6 * s, side * 2.1 * s, -0.2 * s);
        wing.rotation.z = side * -0.4;
        add(wing);
      }
      for (const lx of [-0.55, 0.55]) for (const lz of [-0.9, 0.9]) legs.push(add(box(0.4 * s, 1.1 * s, 0.4 * s, m.color, 0.55 * s, lx * s, lz * s)));
      eyes(2.7 * s, 2.7 * s, 0.25);
      height = 3.6 * s;
      break;
    default: {
      // bird-like: raptor, imp
      body = box(0.9 * s, 1.3 * s, 1.6 * s, m.color, 1.3 * s);
      add(body);
      add(box(0.7 * s, 0.7 * s, 0.8 * s, m.color, 2.1 * s, 0, 1 * s), box(0.2 * s, 0.2 * s, 0.7 * s, m.accent, 2 * s, 0, 1.6 * s));
      for (const side of [-1, 1]) {
        const wing = box(1.7 * s, 0.12 * s, 1 * s, m.accent, 1.7 * s, side * 1.2 * s);
        wing.rotation.z = side * -0.3;
        add(wing);
        legs.push(add(box(0.2 * s, 0.9 * s, 0.2 * s, m.accent, 0.45 * s, side * 0.3 * s)));
      }
      eyes(2.2 * s, 1.32 * s, 0.2);
      height = 2.9 * s;
    }
  }
  // each monster gets its own body material, so one flashing when it's hit doesn't make every monster of that colour flash
  body.material = (body.material as THREE.Material).clone();
  return { group, body, legs, height };
}
export { islandAt };
