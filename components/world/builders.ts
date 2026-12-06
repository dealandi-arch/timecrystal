import * as THREE from 'three';
import { CHARACTERS, type Appearance, getCharacterLook } from '../rpg/pixelArt';
import { ALL_ISLANDS, BIOMES, type BiomeId, ISLANDS, type LandmarkPlace, SEA_LEVEL, TOWNS, type TownPlace, biomeAt, groundHeight, islandAt, rngFrom, type GroundStyle } from './atlas';
import type { Monster } from './monsters';
import { CLIMB_BLOCKS } from './solids';
import { HOUSE_HEIGHT, layoutOf } from './townLayout';
import type { Gear } from './flight';
import { COLORS, type Look, SKINS } from './look';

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
  if (!ALL_ISLANDS.some((i) => Math.hypot(i.x - mid.x, i.z - mid.z) < i.r * 1.45 + CHUNK * 0.75)) return null;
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
      if (TOWNS.some((t) => Math.hypot(x - t.x, z - t.z) < t.radius + 3)) continue;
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

// a paving texture for a town's ground, drawn once per style
const groundTextures = new Map<string, THREE.Texture>();
function groundTexture(style: GroundStyle): THREE.Texture {
  const have = groundTextures.get(style.name);
  if (have) return have;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = style.base;
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = style.accent;
    g.fillStyle = style.accent;
    g.lineWidth = 3;
    const r = rngFrom(style.name.length * 97);
    if (style.pattern === 'tiles') for (let i = 0; i <= 256; i += 32) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.moveTo(0, i); g.lineTo(256, i); g.stroke();
    }
    if (style.pattern === 'planks') for (let i = 0; i <= 256; i += 24) {
      g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke();
      for (let k = 0; k < 3; k++) { const x = r() * 256; g.beginPath(); g.moveTo(x, i); g.lineTo(x, i + 24); g.stroke(); }
    }
    if (style.pattern === 'cobbles') for (let k = 0; k < 140; k++) {
      g.globalAlpha = 0.55; g.beginPath(); g.ellipse(r() * 256, r() * 256, 6 + r() * 8, 5 + r() * 6, r() * 3, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1;
    }
    if (style.pattern === 'rings') for (let k = 1; k < 8; k++) { g.beginPath(); g.arc(128, 128, k * 17, 0, Math.PI * 2); g.stroke(); }
    if (style.pattern === 'mosaic') for (let y = 0; y < 256; y += 16) for (let x = 0; x < 256; x += 16) if ((x + y) % 32 === 0) { g.globalAlpha = 0.5; g.fillRect(x + 1, y + 1, 14, 14); g.globalAlpha = 1; }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  groundTextures.set(style.name, tex);
  return tex;
}

// ----- towns: cities, towns and villages, each in its own style -----
export function buildTown(town: TownPlace): THREE.Group {
  const g = new THREE.Group();
  const y = groundHeight(town.x, town.z);
  // the paving
  const tex = groundTexture(town.ground);
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(town.radius - 5, 48), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }));
  tex.repeat.set(town.radius / 8, town.radius / 8);
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(town.x, y + 0.05, town.z);
  plaza.receiveShadow = true;
  g.add(plaza);
  const light = new THREE.PointLight('#fb923c', 1.6, town.radius * 1.4);
  light.position.set(town.x, y + 3, town.z);
  g.add(light);
  // houses: cities have tall ones
  const tall = HOUSE_HEIGHT[town.tier];
  town.houses.forEach((h, i) => {
    const hy = groundHeight(h.x, h.z);
    const house = new THREE.Group();
    house.position.set(h.x, hy, h.z);
    house.rotation.y = h.yaw;
    const wall = town.tier === 'city' ? (i % 2 ? '#e7e5e4' : '#d6d3d1') : town.ground.name === 'Snow Brick' ? '#f1f5f9' : '#d6b98c';
    house.add(box(5, tall, 5, wall, tall / 2));
    if (town.tier === 'city') house.add(box(5.2, 0.2, 5.2, '#78716c', 3));
    const roof = new THREE.Mesh(new THREE.ConeGeometry(4.4, 2.4, 4), mat(town.roofs[i % town.roofs.length]));
    roof.position.y = tall + 1.2;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    house.add(roof);
    house.add(box(1.1, 1.9, 0.12, '#422006', 0.95, 0, 2.55), box(0.9, 0.9, 0.12, '#7dd3fc', 1.9, 1.6, 2.53));
    if (town.tier === 'city') house.add(box(0.9, 0.9, 0.12, '#7dd3fc', 4.2, -1.4, 2.53), box(0.9, 0.9, 0.12, '#7dd3fc', 4.2, 1.4, 2.53));
    g.add(house);
  });
  // everything else
  for (const f of layoutOf(town)) {
    const piece = new THREE.Group();
    piece.position.set(f.x, f.y, f.z);
    piece.rotation.y = f.yaw;
    switch (f.kind) {
      case 'fountain': {
        const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.4, 0.9, 20), mat('#cbd5e1'));
        basin.position.y = 0.45;
        const water = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 0.1, 20), mat('#38bdf8', { emissive: '#0ea5e9', emissiveIntensity: 0.3 }));
        water.position.y = 0.85;
        const column = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.4, 2.2, 10), mat('#e2e8f0'));
        column.position.y = 1.6;
        const spray = new THREE.Mesh(new THREE.ConeGeometry(0.9, 1.4, 12, 1, true), new THREE.MeshStandardMaterial({ color: '#bae6fd', transparent: true, opacity: 0.6, side: THREE.DoubleSide }));
        spray.position.y = 2.6;
        spray.rotation.x = Math.PI;
        spray.name = 'fire'; // (it flickers like the fires do)
        piece.add(basin, water, column, spray);
        break;
      }
      case 'obelisk': {
        piece.add(box(1.6, 0.6, 1.6, '#57534e', 0.3), box(1, 5, 1, '#a8a29e', 3.1));
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.2, 4), mat('#fde047', { emissive: '#facc15', emissiveIntensity: 0.4 }));
        tip.position.y = 6.2;
        piece.add(tip);
        break;
      }
      case 'firepit': {
        const fire = box(0.8, 1.1, 0.8, '#fb923c', 0.95, 0, 0, { emissive: '#f97316' });
        fire.name = 'fire';
        piece.add(box(2, 0.4, 2, '#57534e', 0.2), fire);
        break;
      }
      case 'well': {
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1.1, 14, 1, true), mat('#78716c', { side: THREE.DoubleSide }));
        ring.position.y = 0.55;
        const roof = new THREE.Mesh(new THREE.ConeGeometry(1.4, 0.8, 4), mat('#92400e'));
        roof.position.y = 2.7;
        roof.rotation.y = Math.PI / 4;
        piece.add(ring, box(0.15, 2.4, 0.15, '#422006', 1.2, -0.9), box(0.15, 2.4, 0.15, '#422006', 1.2, 0.9), roof);
        break;
      }
      case 'stall': {
        for (const [px, pz] of [[-1.2, -0.7], [1.2, -0.7], [-1.2, 0.7], [1.2, 0.7]]) piece.add(box(0.12, 2.3, 0.12, '#78350f', 1.15, px, pz));
        piece.add(box(2.8, 0.15, 1.8, f.color ?? '#ef4444', 2.35), box(2.5, 0.9, 0.5, '#a16207', 0.45, 0, 0.55));
        for (let k = 0; k < 3; k++) piece.add(box(0.35, 0.35, 0.35, ['#facc15', '#ef4444', '#4ade80'][k], 1.05, -0.7 + k * 0.7, 0.55));
        break;
      }
      case 'lamp': {
        piece.add(box(0.18, 3.2, 0.18, '#1f2937', 1.6), box(0.5, 0.5, 0.5, '#fef3c7', 3.4, 0, 0, { emissive: '#fde68a', emissiveIntensity: 0.9 }));
        break;
      }
      case 'wall':
        piece.add(box(f.w, f.h, f.d, town.ground.accent, f.h / 2 - 0.6), box(f.w * 1.2, 0.2, f.d, town.ground.base, f.h - 0.5));
        break;
      case 'hay':
        piece.add(box(f.w, f.h, f.d, '#eab308', f.h / 2));
        break;
      case 'fence':
        piece.add(box(0.12, 0.12, f.d, '#92400e', 0.6), box(0.12, 0.12, f.d, '#92400e', 0.25), box(0.15, 0.9, 0.15, '#78350f', 0.45, 0, -f.d / 2), box(0.15, 0.9, 0.15, '#78350f', 0.45, 0, f.d / 2));
        break;
      case 'crate':
        piece.add(box(f.w, f.h, f.d, '#a16207', f.h / 2));
        break;
      case 'pier':
        piece.add(box(f.w, f.h, f.d, '#92400e', -f.h / 2), box(f.w + 0.2, 0.05, 0.15, '#78350f', 0.02, 0, -f.d / 2 + 0.2));
        break;
      case 'post':
        piece.add(box(f.w, f.h, f.d, '#5b3a1a', f.h / 2));
        break;
      case 'boat': {
        const b = buildBoat();
        piece.add(b);
        break;
      }
      case 'lighthouse': {
        const stripes = 5;
        for (let s = 0; s < stripes; s++) {
          const seg = new THREE.Mesh(new THREE.CylinderGeometry(2 - s * 0.12, 2.1 - s * 0.12, f.h / stripes, 16), mat(s % 2 ? '#ef4444' : '#f8fafc'));
          seg.position.y = (s + 0.5) * (f.h / stripes);
          piece.add(seg);
        }
        piece.add(box(3.6, 0.3, 3.6, '#1f2937', f.h + 0.15));
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 1.4, 12), mat('#fde047', { emissive: '#facc15', emissiveIntensity: 1 }));
        lamp.position.y = f.h + 1;
        lamp.name = 'beacon';
        const cap = new THREE.Mesh(new THREE.ConeGeometry(1.3, 1.2, 12), mat('#ef4444'));
        cap.position.y = f.h + 2.3;
        const beam = new THREE.PointLight('#fde68a', 2, 60);
        beam.position.y = f.h + 1;
        piece.add(lamp, cap, beam);
        break;
      }
    }
    g.add(piece);
  }
  return g;
}


// ----- landmarks -----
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
  // stepping-stones up the tall ones, to climb by jumping
  for (const [w, h, d, y2, x, z] of CLIMB_BLOCKS[l.kind] ?? []) add(box(w, h, d, '#a8a29e', y2, x, z));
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

// ===== avatars from the avatar creator =====
type B = [number, number, number, number, number, number]; // w, h, d, x, y, z (round the head's middle)
const SHORT: B[] = [[1.02, 0.3, 1.02, 0, 0.5, -0.02], [1.02, 0.4, 0.2, 0, 0.25, -0.42]];
const spikes = (len: number): B[] => [[-0.3, -0.2], [0.3, -0.2], [0, 0.1], [-0.3, 0.25], [0.3, 0.25]].map(([x, z]) => [0.2, len, 0.2, x, 0.55 + len / 2, z] as B);
const HAIR_SHAPES: B[][] = [
  [],
  [[0.98, 0.12, 0.98, 0, 0.5, 0]],
  SHORT,
  [...SHORT, [0.5, 0.15, 1, -0.26, 0.68, 0]],
  [...SHORT, ...spikes(0.4)],
  [[0.22, 0.55, 1, 0, 0.72, 0]],
  [[1.5, 1.1, 1.4, 0, 0.55, -0.05]],
  [[1.1, 0.35, 1.1, 0, 0.5, 0], [0.18, 0.75, 1, -0.56, 0.05, 0], [0.18, 0.75, 1, 0.56, 0.05, 0], [1.1, 0.75, 0.2, 0, 0.05, -0.52]],
  [[1.1, 0.3, 1.1, 0, 0.5, 0], [0.18, 1.5, 0.9, -0.56, -0.3, 0], [0.18, 1.5, 0.9, 0.56, -0.3, 0], [1.1, 1.6, 0.2, 0, -0.3, -0.52]],
  [...SHORT, [0.3, 0.9, 0.3, 0, -0.1, -0.6]],
  [...SHORT, [0.3, 0.7, 0.3, -0.6, -0.1, -0.2], [0.3, 0.7, 0.3, 0.6, -0.1, -0.2]],
  [...SHORT, [0.5, 0.45, 0.5, 0, 0.85, -0.2]],
  [...SHORT, [0.2, 1.2, 0.2, -0.4, -0.4, -0.45], [0.2, 1.2, 0.2, 0.4, -0.4, -0.45]],
  [[1.25, 0.45, 1.25, 0, 0.55, 0], [0.3, 0.3, 0.3, -0.5, 0.75, 0.3], [0.3, 0.3, 0.3, 0.5, 0.75, -0.3], [0.3, 0.3, 0.3, 0, 0.8, 0]],
  [...SHORT, [1, 0.8, 0.25, 0, -0.3, -0.55]],
  [...SHORT, [1, 0.3, 0.15, 0, 0.3, 0.5]],
  [[0.7, 0.35, 1, 0.12, 0.6, 0]],
  [[0.98, 0.12, 0.98, 0, 0.5, 0], [0.3, 0.4, 0.3, 0, 0.85, 0]],
  [[1.1, 0.35, 1.1, 0, 0.5, 0], [1.1, 0.9, 0.25, 0, -0.05, -0.5], [0.15, 0.6, 0.9, -0.56, 0.15, 0], [0.15, 0.6, 0.9, 0.56, 0.15, 0]],
  [...SHORT, ...[-0.45, -0.15, 0.15, 0.45].map((x) => [0.15, 1, 0.15, x, -0.2, -0.5] as B), [0.15, 1, 0.15, -0.55, -0.2, 0], [0.15, 1, 0.15, 0.55, -0.2, 0]],
  [[1, 0.35, 1.2, 0, 0.58, -0.12]],
  [[1, 0.55, 1, 0, 0.7, 0]],
  [...SHORT, ...spikes(0.75)],
  [...SHORT, [1.1, 0.6, 0.25, 0, 0.05, -0.52], [0.2, 0.5, 0.6, -0.56, 0.1, -0.1], [0.2, 0.5, 0.6, 0.56, 0.1, -0.1], [1, 0.25, 0.15, 0, 0.32, 0.5]],
];
const darker = (hex: string, k = 0.7) => `#${new THREE.Color(hex).multiplyScalar(k).getHexString()}`;

export function buildAvatarFromLook(look: { hair: number; hairColor: number; skin: number; shirt: number; shirtColor: number; pants: number; hat: number; hatColor: number }, palettes: { colors: string[]; skins: string[] }) {
  const C = palettes.colors;
  const skin = palettes.skins[look.skin] ?? '#f1c27d';
  const shirt = C[look.shirtColor] ?? '#6366f1';
  const pants = C[look.pants] ?? '#334155';
  const hair = C[look.hairColor] ?? '#1c1917';
  const hatC = C[look.hatColor] ?? '#ef4444';
  const group = new THREE.Group();
  const longSleeves = [2, 3, 5, 6, 9, 13, 14, 15].includes(look.shirt);
  const noSleeves = [1, 8].includes(look.shirt);
  const coat = look.shirt === 15 ? '#f8fafc' : shirt;
  const torso = box(1.1, 1.4, 0.6, coat, 1.9);
  const head = box(0.95, 0.95, 0.95, skin, 3.05);
  const armColor = longSleeves ? coat : skin;
  const armL = box(0.45, 1.3, 0.45, armColor, 1.95, -0.8);
  const armR = box(0.45, 1.3, 0.45, armColor, 1.95, 0.8);
  const legL = box(0.5, 1.2, 0.5, pants, 0.6, -0.28);
  const legR = box(0.5, 1.2, 0.5, pants, 0.6, 0.28);
  group.add(torso, head, armL, armR, legL, legR);
  if (!longSleeves && !noSleeves) group.add(box(0.47, 0.5, 0.47, coat, 2.4, -0.8), box(0.47, 0.5, 0.47, coat, 2.4, 0.8));
  for (const side of [-1, 1]) {
    // hands stay skin, eyes look forward
    if (longSleeves) group.add(box(0.4, 0.25, 0.4, skin, 1.2, side * 0.8));
    group.add(glow(box(0.14, 0.14, 0.05, '#0f172a', 3.1, side * 0.22, 0.5), '#0f172a'));
  }
  const dark = darker(shirt);
  switch (look.shirt) {
    case 2: group.add(box(1, 0.7, 0.35, coat, 3, 0, -0.55)); break;
    case 3: group.add(box(0.35, 1.38, 0.05, '#f8fafc', 1.9, 0, 0.31)); break;
    case 4: for (const y of [1.45, 1.9, 2.35]) group.add(box(1.12, 0.15, 0.62, dark, y)); break;
    case 5: group.add(box(0.6, 0.3, 0.7, '#94a3b8', 2.6, -0.75), box(0.6, 0.3, 0.7, '#94a3b8', 2.6, 0.75), box(0.9, 0.9, 0.08, '#cbd5e1', 2.05, 0, 0.32)); break;
    case 6: group.add(box(1.2, 1.1, 0.7, coat, 0.75)); break;
    case 7: group.add(box(1.4, 0.8, 0.9, coat, 1)); break;
    case 8: group.add(box(0.35, 1.3, 0.05, dark, 1.9, -0.3, 0.31), box(0.35, 1.3, 0.05, dark, 1.9, 0.3, 0.31)); break;
    case 9: group.add(box(0.18, 0.9, 0.05, '#991b1b', 2.1, 0, 0.32), box(0.5, 0.2, 0.06, '#f8fafc', 2.55, 0, 0.31)); break;
    case 10: group.add(box(0.4, 0.4, 0.05, '#f8fafc', 2, 0, 0.31)); break;
    case 11: group.add(box(1.2, 1.9, 0.1, dark, 1.7, 0, -0.38)); break;
    case 12: group.add(box(1.12, 0.7, 0.62, pants, 1.5), box(0.15, 0.7, 0.64, pants, 2.2, -0.3), box(0.15, 0.7, 0.64, pants, 2.2, 0.3)); break;
    case 13: group.add(box(1.12, 0.2, 0.62, darker(shirt, 1.3), 2.55)); break;
    case 14: group.add(box(1.14, 0.2, 0.64, '#1f2937', 1.6)); break;
    case 15: group.add(box(1.15, 0.8, 0.65, '#f8fafc', 0.9), box(0.4, 1.3, 0.05, shirt, 1.9, 0, 0.31)); break;
  }
  const hairGroup = new THREE.Group();
  hairGroup.position.y = 3.05;
  for (const [w, h, d, x, y, z] of HAIR_SHAPES[look.hair] ?? []) hairGroup.add(box(w, h, d, hair, y, x, z));
  group.add(hairGroup);
  const hat = new THREE.Group();
  hat.position.y = 3.05;
  const cone = (r: number, h: number, color: string, y: number, x = 0, z = 0) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), mat(color));
    m.position.set(x, y, z);
    return m;
  };
  switch (look.hat) {
    case 1: hat.add(box(1.04, 0.35, 1.04, hatC, 0.62), box(1, 0.08, 0.5, hatC, 0.48, 0, 0.7)); break;
    case 2: hat.add(box(1.08, 0.5, 1.08, hatC, 0.62), box(1.12, 0.15, 1.12, darker(hatC), 0.4)); break;
    case 3: hat.add(box(0.8, 0.9, 0.8, hatC, 0.98), box(1.4, 0.08, 1.4, hatC, 0.52)); break;
    case 4: hat.add(box(0.9, 0.45, 0.9, hatC, 0.75), box(1.9, 0.08, 1.9, hatC, 0.52)); break;
    case 5: hat.add(box(1, 0.25, 1, hatC, 0.62, 0, 0, { emissive: hatC, emissiveIntensity: 0.3 })); for (const [x, z] of [[-0.4, 0.4], [0.4, 0.4], [0, 0.45], [-0.4, -0.4], [0.4, -0.4]]) hat.add(cone(0.1, 0.3, hatC, 0.88, x, z)); break;
    case 6: { const h = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.07, 8, 24), new THREE.MeshStandardMaterial({ color: '#fde047', emissive: '#fde047' })); h.rotation.x = Math.PI / 2; h.position.y = 0.95; hat.add(h); break; }
    case 7: hat.add(cone(0.6, 1.5, hatC, 1.25), box(1.4, 0.08, 1.4, hatC, 0.5)); break;
    case 8: hat.add(cone(0.12, 0.5, '#f8fafc', 0.75, -0.35), cone(0.12, 0.5, '#f8fafc', 0.75, 0.35)); break;
    case 9: hat.add(box(1.02, 0.15, 1.02, hatC, 0.3)); break;
    case 10: for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; hat.add(box(0.16, 0.16, 0.16, hatC, 0.4 + Math.sin(a) * 0.12, 0.52, Math.cos(a) * 0.12 + 0.2)); } hat.add(box(0.12, 0.12, 0.12, '#fde047', 0.4, 0.55, 0.2)); break;
    case 11: hat.add(box(1.1, 0.6, 1.1, hatC, 0.4), box(1, 0.25, 0.08, '#1e293b', 0.05, 0, 0.55)); break;
    case 12: hat.add(box(1.5, 0.3, 0.9, '#111827', 0.65), box(0.9, 0.4, 0.8, '#111827', 0.85)); break;
    case 13: hat.add(box(0.2, 0.9, 0.12, hatC, 0.95, -0.25), box(0.2, 0.9, 0.12, hatC, 0.95, 0.25)); break;
    case 14: hat.add(cone(0.18, 0.35, hatC, 0.65, -0.3), cone(0.18, 0.35, hatC, 0.65, 0.3)); break;
    case 15: hat.add(box(1.04, 0.35, 1.04, hatC, 0.62), box(0.08, 0.3, 0.08, '#94a3b8', 0.95), box(1.2, 0.04, 0.16, '#ef4444', 1.1)); break;
  }
  group.add(hat);
  return { group, armL, armR, legL, legR };
}

// ===== townspeople =====
export function buildNpc(color: string, icon: string, name: string) {
  const g = new THREE.Group();
  g.add(box(1.1, 1.4, 0.6, color, 1.9), box(0.95, 0.95, 0.95, '#f1c27d', 3.05), box(1.02, 0.3, 1.02, darker(color, 0.5), 3.6), box(0.45, 1.3, 0.45, color, 1.95, -0.8), box(0.45, 1.3, 0.45, color, 1.95, 0.8), box(0.5, 1.2, 0.5, '#334155', 0.6, -0.28), box(0.5, 1.2, 0.5, '#334155', 0.6, 0.28));
  for (const side of [-0.22, 0.22]) g.add(glow(box(0.14, 0.14, 0.05, '#0f172a', 3.1, side, 0.5), '#0f172a'));
  const tag = makeTag(name, `${icon} press E`, 1, '#fde68a');
  tag.sprite.position.y = 5;
  g.add(tag.sprite);
  return g;
}

// ===== chat bubbles =====
export function makeBubble(text: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  if (g) {
    g.font = 'bold 30px sans-serif';
    const words = text.slice(0, 80);
    const w = Math.min(500, g.measureText(words).width + 40);
    g.fillStyle = 'rgba(255,255,255,0.95)';
    g.strokeStyle = '#0f172a';
    g.lineWidth = 4;
    g.beginPath();
    g.roundRect?.(256 - w / 2, 14, w, 70, 18);
    g.fill();
    g.stroke();
    g.fillStyle = '#0f172a';
    g.textAlign = 'center';
    g.fillText(words.length > 30 ? words.slice(0, 30) + '…' : words, 256, 60);
  }
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthTest: false }));
  sprite.scale.set(7, 1.75, 1);
  sprite.renderOrder = 14;
  return sprite;
}

// ===== items as the real thing (no chest, no beam) =====
export function buildItemModel(id: string, color: string): THREE.Group {
  const g = new THREE.Group();
  const shiny = { emissive: color, emissiveIntensity: 0.35 };
  const sphere = (r: number, c: string, y: number, x = 0, z = 0, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), new THREE.MeshStandardMaterial({ color: c, ...extra }));
    m.position.set(x, y, z);
    return m;
  };
  switch (id) {
    case 'windboots': g.add(box(0.5, 0.8, 0.5, '#0ea5e9', 0.4, -0.35), box(0.5, 0.3, 0.9, '#0ea5e9', 0.15, -0.35, 0.2), box(0.5, 0.8, 0.5, '#0ea5e9', 0.4, 0.35), box(0.5, 0.3, 0.9, '#0ea5e9', 0.15, 0.35, 0.2), box(0.1, 0.4, 0.4, '#f8fafc', 0.6, -0.62), box(0.1, 0.4, 0.4, '#f8fafc', 0.6, 0.62)); break;
    case 'tidecharm': { const m = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.9, 10), new THREE.MeshStandardMaterial({ color: '#fbcfe8', ...shiny })); m.rotation.z = Math.PI / 2; m.position.y = 0.5; g.add(m); break; }
    case 'skysandals': g.add(box(0.45, 0.12, 0.9, '#a16207', 0.1, -0.3), box(0.45, 0.12, 0.9, '#a16207', 0.1, 0.3), box(0.4, 0.06, 0.06, '#fde047', 0.25, -0.3, 0.1), box(0.4, 0.06, 0.06, '#fde047', 0.25, 0.3, 0.1), box(0.6, 0.05, 0.35, '#f8fafc', 0.3, -0.7), box(0.6, 0.05, 0.35, '#f8fafc', 0.3, 0.7)); break;
    case 'titangauntlet': g.add(box(0.8, 0.9, 0.8, '#b45309', 0.6, 0, 0, shiny), box(0.85, 0.3, 0.85, '#78350f', 0.15)); break;
    case 'bubblecharm': g.add(sphere(0.6, '#a5f3fc', 0.7, 0, 0, { transparent: true, opacity: 0.6, emissive: '#67e8f9', emissiveIntensity: 0.3 })); break;
    case 'magnetring': { const m = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.12, 8, 24), new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 0.8, roughness: 0.2 })); m.position.y = 0.6; g.add(m, sphere(0.15, '#ef4444', 1.05, 0, 0, shiny)); break; }
    case 'duelistsash': { const m = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.1, 6, 24, Math.PI * 1.5), new THREE.MeshStandardMaterial({ color: '#dc2626', ...shiny })); m.position.y = 0.6; g.add(m); break; }
    case 'aegis': { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.15, 6), new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.7 })); m.rotation.x = Math.PI / 2; m.position.y = 0.8; g.add(m, box(0.25, 0.6, 0.05, '#38bdf8', 0.8, 0, 0.1)); break; }
    case 'luckyclover': for (const [x, z] of [[-0.25, 0], [0.25, 0], [0, -0.25], [0, 0.25]]) g.add(sphere(0.28, '#22c55e', 0.7, x, z, shiny)); g.add(box(0.07, 0.6, 0.07, '#15803d', 0.3)); break;
    case 'ghostcloak': g.add(new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.4, 8), new THREE.MeshStandardMaterial({ color: '#334155', transparent: true, opacity: 0.85 }))); g.children[0].position.y = 0.7; break;
    case 'thunderorb': g.add(sphere(0.5, '#a78bfa', 0.8, 0, 0, { emissive: '#7c3aed', emissiveIntensity: 0.7 })); break;
    case 'compass': { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.15, 20), new THREE.MeshStandardMaterial({ color: '#b45309', metalness: 0.6 })); m.position.y = 0.4; g.add(m, box(0.08, 0.05, 0.8, '#ef4444', 0.5)); break; }
    case 'titanheart': g.add(sphere(0.32, '#e11d48', 0.85, -0.2, 0, shiny), sphere(0.32, '#e11d48', 0.85, 0.2, 0, shiny)); { const c = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.6, 12), new THREE.MeshStandardMaterial({ color: '#e11d48', ...shiny })); c.rotation.x = Math.PI; c.position.y = 0.45; g.add(c); } break;
    case 'dragonscale': { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.12, 6), new THREE.MeshStandardMaterial({ color: '#b91c1c', ...shiny })); m.rotation.x = Math.PI / 2; m.position.y = 0.75; g.add(m); break; }
    case 'timeshard': { const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.55), new THREE.MeshStandardMaterial({ color: '#67e8f9', emissive: '#22d3ee', emissiveIntensity: 0.6, transparent: true, opacity: 0.9 })); m.scale.y = 1.6; m.position.y = 0.9; g.add(m); break; }
    case 'starfruit': for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.55, 6), new THREE.MeshStandardMaterial({ color: '#fde047', ...shiny })); const a = (i / 5) * Math.PI * 2; c.position.set(Math.cos(a) * 0.3, 0.8 + Math.sin(a) * 0.3, 0); c.rotation.z = a - Math.PI / 2; g.add(c); } break;
    case 'wardencrown': g.add(box(0.9, 0.3, 0.9, '#fbbf24', 0.5, 0, 0, shiny)); for (const [x, z] of [[-0.35, 0.35], [0.35, 0.35], [-0.35, -0.35], [0.35, -0.35]]) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.35, 6), new THREE.MeshStandardMaterial({ color: '#fbbf24' })); c.position.set(x, 0.8, z); g.add(c); } break;
    case 'warpcrystal': {
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.5), new THREE.MeshStandardMaterial({ color: '#a855f7', emissive: '#7c3aed', emissiveIntensity: 0.7 }));
      m.scale.y = 1.5;
      m.position.y = 0.95;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.06, 8, 32), new THREE.MeshStandardMaterial({ color: '#e9d5ff', emissive: '#c084fc', emissiveIntensity: 0.6 }));
      ring.rotation.x = Math.PI / 2.4;
      ring.position.y = 0.95;
      g.add(m, ring);
      break;
    }
    case 'blinkstone': { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45, 0), new THREE.MeshStandardMaterial({ color: '#22d3ee', emissive: '#06b6d4', emissiveIntensity: 0.6, flatShading: true })); m.position.y = 0.6; g.add(m); break; }
    case 'stormtotem': g.add(box(0.3, 1.3, 0.3, '#78350f', 0.65), box(0.6, 0.15, 0.6, '#57534e', 0.08), sphere(0.32, '#fde047', 1.45, 0, 0, { emissive: '#facc15', emissiveIntensity: 0.8 })); break;
    case 'healtotem': { const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.7, 7), new THREE.MeshStandardMaterial({ color: '#4ade80', ...shiny })); leaf.position.y = 1.35; g.add(box(0.25, 1.1, 0.25, '#a16207', 0.55), leaf); break; }
    case 'decoydoll': g.add(box(0.5, 0.7, 0.3, '#f472b6', 0.45), sphere(0.25, '#fde68a', 1.0), box(0.15, 0.4, 0.15, '#f472b6', 0.45, -0.35), box(0.15, 0.4, 0.15, '#f472b6', 0.45, 0.35)); break;
    default: g.add(sphere(0.4, color, 0.6, 0, 0, shiny));
  }
  return g;
}

// ===== a one-voyage boat =====
export function buildBoat(): THREE.Group {
  const g = new THREE.Group();
  g.add(box(2.4, 0.8, 5, '#7c4a21', 0.2), box(2.6, 0.3, 5.2, '#a16207', 0.65), box(0.2, 4, 0.2, '#5b3a1a', 2.4, 0, 0.4), box(0.1, 2.6, 2.2, '#f8fafc', 2.6, 0.1, 0.4));
  return g;
}

// ===== habitats: the home of each group of monsters =====
export function buildHabitat(kind: string, color: string): THREE.Group {
  const g = new THREE.Group();
  const add = (...m: THREE.Object3D[]) => m.forEach((o) => g.add(o));
  switch (kind) {
    case 'burrow': for (const [x, z] of [[0, 0], [3, 2], [-3, 1.5]]) add(box(2.4, 0.6, 2.4, '#a16207', 0.2, x, z), box(1, 0.1, 1, '#1c1917', 0.52, x, z)); break;
    case 'nest': for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; const twig = box(1.6, 0.25, 0.25, '#92400e', 0.4, Math.cos(a) * 1.4, Math.sin(a) * 1.4); twig.rotation.y = a + 1.2; add(twig); } add(box(0.45, 0.55, 0.45, '#f8fafc', 0.45, -0.3), box(0.45, 0.55, 0.45, '#f8fafc', 0.45, 0.35, 0.2)); break;
    case 'den': add(box(2, 3.4, 2, '#57534e', 1.7, -2.4), box(2, 3.4, 2, '#57534e', 1.7, 2.4), box(6.8, 1.4, 2.6, '#57534e', 3.8), box(2.8, 2.9, 0.2, '#0c0a09', 1.45, 0, -0.9)); break;
    case 'web': for (const [x, z] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) add(box(0.3, 4.5, 0.3, '#3f3f46', 2.25, x, z)); { const w = new THREE.Mesh(new THREE.PlaneGeometry(6, 4), new THREE.MeshBasicMaterial({ color: '#f1f5f9', transparent: true, opacity: 0.35, side: THREE.DoubleSide, wireframe: true })); w.position.set(0, 2.4, -3); add(w); } break;
    case 'pond': { const m = new THREE.Mesh(new THREE.CircleGeometry(4.5, 24), new THREE.MeshStandardMaterial({ color: '#0ea5e9', transparent: true, opacity: 0.85 })); m.rotation.x = -Math.PI / 2; m.position.y = 0.08; add(m); for (let i = 0; i < 6; i++) { const a = i; add(box(0.9, 0.35, 0.9, '#65a30d', 0.15, Math.cos(a) * 4.8, Math.sin(a) * 4.8)); } break; }
    case 'hive': for (let i = 0; i < 4; i++) add(box(2.2 - i * 0.4, 0.7, 2.2 - i * 0.4, i % 2 ? '#ca8a04' : '#facc15', 0.35 + i * 0.7)); add(box(0.6, 0.4, 0.15, '#1c1917', 0.5, 0, 1.12)); break;
    case 'ruin': for (const [x, z, h] of [[-3, -2, 4], [3, -2, 2.5], [-2.5, 2.5, 3], [2, 3, 1.5]]) add(box(1.2, h, 1.2, '#a8a29e', h / 2, x, z)); add(box(6, 0.5, 1.4, '#78716c', 4.2, 0, -2)); break;
    case 'ice': for (let i = 0; i < 7; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.7, 2.5 + (i % 3), 6), new THREE.MeshStandardMaterial({ color: '#bae6fd', transparent: true, opacity: 0.85, emissive: '#7dd3fc', emissiveIntensity: 0.2 })); c.position.set(Math.cos(i) * 3, 1.2, Math.sin(i) * 3); add(c); } break;
    case 'lava': { const m = new THREE.Mesh(new THREE.CircleGeometry(3, 20), new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#ea580c', emissiveIntensity: 0.9 })); m.rotation.x = -Math.PI / 2; m.position.y = 0.1; add(m); for (let i = 0; i < 6; i++) add(box(1.2, 1.4, 1.2, '#1c1917', 0.6, Math.cos(i) * 3.6, Math.sin(i) * 3.6)); break; }
    case 'grove': for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; add(box(1, 6, 1, '#3f2a14', 3, Math.cos(a) * 4, Math.sin(a) * 4), box(4, 3, 4, '#166534', 7, Math.cos(a) * 4, Math.sin(a) * 4)); } break;
  }
  void color;
  return g;
}

// ===== what you can see on someone while they fly =====
export interface FlightGear {
  group: THREE.Group;
  update: (t: number, flying: boolean, climbing: boolean) => void;
}
export function buildFlightGear(gear: Gear, color: string): FlightGear {
  const g = new THREE.Group();
  let flap: THREE.Object3D[] = [];
  let flame: THREE.Mesh[] = [];
  let spin: THREE.Object3D | null = null;
  const always = gear === 'jetpack'; // a jetpack is worn all the time
  const glowing = (c: string) => mat(c, { emissive: c, emissiveIntensity: 0.8 });
  switch (gear) {
    case 'jetpack': {
      g.add(box(1, 1.3, 0.55, '#475569', 2.3, 0, -0.65), box(0.4, 0.9, 0.4, '#94a3b8', 2.1, -0.32, -0.95), box(0.4, 0.9, 0.4, '#94a3b8', 2.1, 0.32, -0.95));
      for (const side of [-0.32, 0.32]) {
        const f = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.9, 8), glowing('#f97316'));
        f.rotation.x = Math.PI;
        f.position.set(side, 1.25, -0.95);
        g.add(f);
        flame.push(f);
      }
      break;
    }
    case 'wings':
    case 'swift':
    case 'eagle': {
      const span = gear === 'eagle' ? 3.4 : gear === 'swift' ? 2 : 2.6;
      const c = gear === 'eagle' ? '#78350f' : gear === 'swift' ? '#e0f2fe' : '#f8fafc';
      for (const side of [-1, 1]) {
        const pivot = new THREE.Group();
        pivot.position.set(side * 0.3, 2.9, -0.4);
        const wing = new THREE.Mesh(new THREE.BoxGeometry(span, 0.08, 1.1), mat(c));
        wing.position.x = side * span / 2;
        const tip = new THREE.Mesh(new THREE.BoxGeometry(span * 0.5, 0.06, 0.6), mat(gear === 'swift' ? color : '#cbd5e1'));
        tip.position.set(side * span * 0.85, 0, -0.35);
        pivot.add(wing, tip);
        pivot.userData.side = side;
        g.add(pivot);
        flap.push(pivot);
      }
      break;
    }
    case 'cloud': {
      for (const [x, z, s] of [[0, 0, 1], [-0.8, 0.2, 0.75], [0.8, -0.2, 0.8], [0, 0.8, 0.7], [0, -0.8, 0.7]]) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.8 * s, 10, 8), mat('#f8fafc', { emissive: '#e0f2fe', emissiveIntensity: 0.3 }));
        puff.position.set(x, -0.1, z);
        g.add(puff);
      }
      break;
    }
    case 'board': {
      g.add(box(1, 0.15, 2.8, '#0f172a', 0.05), box(0.9, 0.05, 2.6, color, 0.16, 0, 0, { emissive: color, emissiveIntensity: 0.7 }));
      const jet = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.8, 8), glowing('#22d3ee'));
      jet.rotation.x = -Math.PI / 2;
      jet.position.set(0, 0.05, -1.7);
      g.add(jet);
      flame.push(jet);
      break;
    }
    case 'glider': {
      const canopy = new THREE.Mesh(new THREE.SphereGeometry(2.4, 16, 6, 0, Math.PI * 2, 0, Math.PI / 3), mat(color, { side: THREE.DoubleSide }));
      canopy.position.y = 4.4;
      g.add(canopy);
      for (const side of [-1.2, 1.2]) g.add(box(0.04, 1.6, 0.04, '#e2e8f0', 3.7, side, 0));
      break;
    }
    case 'void': {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.25, 8, 24), glowing('#1e1b4b'));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.2;
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), glowing('#7c3aed'));
      core.position.set(0, 2.6, -0.8);
      g.add(ring, core);
      spin = ring;
      break;
    }
    case 'fold': {
      // Avcooon folds space: a spinning starry ring and a halo
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.12, 8, 40), glowing('#a855f7'));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.3;
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.08, 8, 24), glowing('#fde047'));
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 4.2;
      const rift = new THREE.Group();
      for (let i = 0; i < 6; i++) {
        const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), glowing(i % 2 ? '#c084fc' : '#f0abfc'));
        star.position.set(Math.cos(i) * 1.8, 0.3, Math.sin(i) * 1.8);
        rift.add(star);
      }
      g.add(ring, halo, rift);
      spin = rift;
      break;
    }
    case 'glitch': {
      const cubes = new THREE.Group();
      for (let i = 0; i < 8; i++) {
        const c = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 0.35), glowing(i % 2 ? '#22c55e' : '#f43f5e'));
        c.position.set(Math.cos(i * 0.8) * 1.1, 0.6 + (i % 3) * 0.9, Math.sin(i * 0.8) * 1.1);
        cubes.add(c);
      }
      g.add(cubes);
      spin = cubes;
      break;
    }
  }
  g.visible = always;
  return {
    group: g,
    update: (t, flying, climbing) => {
      g.visible = always || flying;
      if (!g.visible) return;
      for (const p of flap) p.rotation.z = (p.userData.side as number) * (flying ? Math.sin(t * (climbing ? 16 : 7)) * 0.6 : -1.1);
      for (const f of flame) {
        f.visible = flying;
        f.scale.setScalar(climbing ? 1.4 + Math.sin(t * 40) * 0.3 : 0.9 + Math.sin(t * 30) * 0.15);
      }
      if (spin) spin.rotation.y = t * (climbing ? 5 : 2);
    },
  };
}

// ===== the people of the islands =====
export function buildPerson(p: { name: string; title: string; icon: string; role: string; look: Look }) {
  const av = buildAvatarFromLook(p.look, { colors: COLORS, skins: SKINS });
  const master = p.role === 'master';
  const tag = makeTag(p.name, `${p.icon} ${p.title}${master ? ' · ★ press E' : ''}`, 1, master ? '#fde047' : '#e2e8f0');
  tag.sprite.position.y = 4.9;
  av.group.add(tag.sprite);
  if (master) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.4, 32), new THREE.MeshBasicMaterial({ color: '#fde047', side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    av.group.add(ring);
    av.group.scale.setScalar(1.15);
  }
  return av;
}

// ===== raid bosses =====
export function buildRaidBoss(boss: Monster) {
  const rig = buildMonster(boss);
  const aura = new THREE.Mesh(new THREE.RingGeometry(boss.size * 1.6, boss.size * 1.9, 40), new THREE.MeshBasicMaterial({ color: boss.accent, side: THREE.DoubleSide, transparent: true, opacity: 0.7 }));
  aura.rotation.x = -Math.PI / 2;
  aura.position.y = 0.15;
  aura.name = 'aura';
  rig.group.add(aura);
  const crown = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.25 * boss.size * 0.4, boss.size * 0.5, 6), mat('#fde047', { emissive: '#facc15', emissiveIntensity: 0.6 }));
    spike.position.set(Math.cos((i / 5) * Math.PI * 2) * boss.size * 0.35, 0, Math.sin((i / 5) * Math.PI * 2) * boss.size * 0.35);
    crown.add(spike);
  }
  crown.position.y = rig.height + 0.2;
  rig.group.add(crown);
  return rig;
}
