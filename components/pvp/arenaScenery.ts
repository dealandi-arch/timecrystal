import * as THREE from 'three';
import { ARENA_BLOCKS, ARENA_D, ARENA_RAMPS, ARENA_W, SPAWN, type Block, type Ramp } from './arenaConfig';

// Everything you look at in the Player Fight that you don't fight on: the floor, the sky, and lots of decoration.
// The plaza has towers, ramps, bridges and crates (see arenaConfig.ts). Around it stand themed districts you can see from
// the high ground: a Zoo, a Casino, a Castle, a Windmill Farm, a Beach Harbor, a Rocket Pad and a Graveyard.
// Nothing here is solid except what arenaConfig.ts lists: it's all for looking at.

export interface Scenery {
  update: (seconds: number) => void;
  dispose: () => void;
}

function makeRng(seed: number) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildArena(scene: THREE.Scene, topDown: boolean): Scenery {
  const root = new THREE.Group();
  scene.add(root);
  const updates: ((t: number) => void)[] = [];
  const rng = makeRng(20261122);
  const cache = new Map<string, THREE.Material>();
  const lit = (color: number) => {
    const key = 'l' + color;
    if (!cache.has(key)) cache.set(key, new THREE.MeshLambertMaterial({ color }));
    return cache.get(key)!;
  };
  const glow = (color: number, opacity = 1) => {
    const key = 'g' + color + ':' + opacity;
    if (!cache.has(key)) cache.set(key, new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity }));
    return cache.get(key)!;
  };

  // y is the bottom of the thing.
  function box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, parent: THREE.Object3D = root, glowing = false) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), glowing ? glow(color) : lit(color));
    m.position.set(x, y + h / 2, z);
    parent.add(m);
    return m;
  }
  function cyl(x: number, y: number, z: number, rTop: number, rBottom: number, h: number, color: number, parent: THREE.Object3D = root, seg = 14) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, seg), lit(color));
    m.position.set(x, y + h / 2, z);
    parent.add(m);
    return m;
  }
  function cone(x: number, y: number, z: number, r: number, h: number, color: number, parent: THREE.Object3D = root, seg = 10) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), lit(color));
    m.position.set(x, y + h / 2, z);
    parent.add(m);
    return m;
  }
  function ball(x: number, y: number, z: number, r: number, color: number, parent: THREE.Object3D = root, glowing = false) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), glowing ? glow(color) : lit(color));
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }
  function plane(x: number, y: number, z: number, w: number, d: number, color: number, opacity = 1) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), opacity < 1 ? glow(color, opacity) : lit(color));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    root.add(m);
    return m;
  }
  function sign(text: string, x: number, y: number, z: number, w: number, h: number, bg: string, fg: string, rotY = 0, glowing = true) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = Math.max(64, Math.round((512 * h) / w));
    const g = c.getContext('2d');
    if (g) {
      g.fillStyle = bg;
      g.fillRect(0, 0, c.width, c.height);
      g.strokeStyle = fg;
      g.lineWidth = 8;
      g.strokeRect(6, 6, c.width - 12, c.height - 12);
      g.fillStyle = fg;
      g.font = `bold ${Math.round(c.height * 0.55)}px sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, c.width / 2, c.height / 2 + 4);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glowing ? new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }) : new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.rotation.y = rotY;
    root.add(m);
    return m;
  }
  const freeSpot = (x: number, z: number, margin = 1.6) =>
    !ARENA_BLOCKS.some((b) => Math.abs(x - b.x) < b.w / 2 + margin && Math.abs(z - b.z) < b.d / 2 + margin) &&
    !ARENA_RAMPS.some((r) => Math.abs(x - r.x) < r.w / 2 + margin && Math.abs(z - r.z) < r.d / 2 + margin) &&
    Math.hypot(x - SPAWN.a.x, z - SPAWN.a.z) > 4 &&
    Math.hypot(x - SPAWN.b.x, z - SPAWN.b.z) > 4;

  // ----- floor -----
  const floorCanvas = document.createElement('canvas');
  floorCanvas.width = 1024;
  floorCanvas.height = Math.round((1024 * ARENA_D) / ARENA_W);
  const fc = floorCanvas.getContext('2d');
  const sx = floorCanvas.width / ARENA_W;
  const sz = floorCanvas.height / ARENA_D;
  if (fc) {
    fc.fillStyle = '#233146';
    fc.fillRect(0, 0, floorCanvas.width, floorCanvas.height);
    for (let x = 0; x < ARENA_W; x += 4) {
      for (let z = 0; z < ARENA_D; z += 4) {
        if (((x + z) / 4) % 2 === 0) {
          fc.fillStyle = 'rgba(148,163,184,0.07)';
          fc.fillRect(x * sx, z * sz, 4 * sx, 4 * sz);
        }
      }
    }
    fc.strokeStyle = 'rgba(148,163,184,0.25)';
    fc.lineWidth = 1;
    for (let x = 0; x <= ARENA_W; x += 4) {
      fc.beginPath();
      fc.moveTo(x * sx, 0);
      fc.lineTo(x * sx, floorCanvas.height);
      fc.stroke();
    }
    for (let z = 0; z <= ARENA_D; z += 4) {
      fc.beginPath();
      fc.moveTo(0, z * sz);
      fc.lineTo(floorCanvas.width, z * sz);
      fc.stroke();
    }
    // The big crystal emblem in the middle, and a spawn pad for each side.
    fc.strokeStyle = 'rgba(103,232,249,0.5)';
    fc.lineWidth = 5;
    for (const r of [14, 9]) {
      fc.beginPath();
      fc.ellipse((ARENA_W / 2) * sx, (ARENA_D / 2) * sz, r * sx, r * sz, 0, 0, Math.PI * 2);
      fc.stroke();
    }
    for (const [side, color] of [[SPAWN.a, '#22d3ee'], [SPAWN.b, '#fb923c']] as const) {
      fc.fillStyle = color + '33';
      fc.strokeStyle = color;
      fc.lineWidth = 4;
      fc.beginPath();
      fc.ellipse(side.x * sx, side.z * sz, 4 * sx, 4 * sz, 0, 0, Math.PI * 2);
      fc.fill();
      fc.stroke();
    }
    fc.strokeStyle = 'rgba(250,204,21,0.45)';
    fc.lineWidth = 6;
    fc.strokeRect(3, 3, floorCanvas.width - 6, floorCanvas.height - 6);
  }
  const floorTex = new THREE.CanvasTexture(floorCanvas);
  floorTex.colorSpace = THREE.SRGBColorSpace;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(ARENA_W, ARENA_D), new THREE.MeshLambertMaterial({ map: floorTex }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(ARENA_W / 2, 0, ARENA_D / 2);
  root.add(floor);
  plane(ARENA_W / 2, -0.06, ARENA_D / 2, 700, 700, 0x1d4a2a); // grass all around

  // ----- the solid parts, coloured by what they are -----
  const KIND_COLOR: Record<Block['kind'], number> = { tower: 0x64748b, bridge: 0x8b7d6b, crate: 0xa16207, wall: 0x475569 };
  function topShade(base: number, h: number) {
    // From above you can't see height, so higher means lighter.
    const c = new THREE.Color(base);
    const hsl = { h: 0, s: 0, l: 0 };
    c.getHSL(hsl);
    c.setHSL(hsl.h, hsl.s, Math.min(0.78, hsl.l + (topDown ? h * 0.04 : 0)));
    return c.getHex();
  }
  for (const b of ARENA_BLOCKS) {
    const body = box(b.x, 0, b.z, b.w, b.h, b.d, topShade(KIND_COLOR[b.kind], b.h));
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(body.geometry), new THREE.LineBasicMaterial({ color: b.kind === 'tower' ? 0x67e8f9 : b.kind === 'crate' ? 0x451a03 : 0x94a3b8 }));
    edges.position.copy(body.position);
    root.add(edges);
    if (b.kind === 'tower' || b.kind === 'bridge') {
      box(b.x, b.h, b.z, b.w + 0.5, 0.3, b.d + 0.5, b.kind === 'tower' ? 0x94a3b8 : 0xb8a88f); // roof slab
      if (!topDown) {
        // railing around the top, with corner posts
        const rail = 0xcbd5e1;
        const hw = b.w / 2 + 0.2;
        const hd = b.d / 2 + 0.2;
        box(b.x, b.h + 0.3 + 0.7, b.z - hd, b.w + 0.5, 0.12, 0.12, rail);
        box(b.x, b.h + 0.3 + 0.7, b.z + hd, b.w + 0.5, 0.12, 0.12, rail);
        box(b.x - hw, b.h + 0.3 + 0.7, b.z, 0.12, 0.12, b.d + 0.5, rail);
        box(b.x + hw, b.h + 0.3 + 0.7, b.z, 0.12, 0.12, b.d + 0.5, rail);
        for (const [px, pz] of [[-hw, -hd], [hw, -hd], [-hw, hd], [hw, hd]]) box(b.x + px, b.h + 0.3, b.z + pz, 0.2, 1.0, 0.2, rail);
        // a banner on each long face
        const color = [0xdc2626, 0x2563eb, 0x16a34a, 0xf59e0b][Math.floor(rng() * 4)];
        for (const dz of [-1, 1]) {
          const banner = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(2.2, b.w * 0.4), Math.min(4, b.h * 0.7)), glow(color));
          banner.position.set(b.x, b.h * 0.6, b.z + dz * (b.d / 2 + 0.06));
          banner.rotation.y = dz > 0 ? 0 : Math.PI;
          root.add(banner);
        }
      }
    }
    if (b.kind === 'wall' && !topDown) {
      for (let i = -2; i <= 2; i += 2) box(b.x, b.h, b.z + i * (b.d / 6), b.w + 0.1, 0.5, 0.9, 0x64748b); // battlement blocks
    }
    if (b.kind === 'crate') {
      box(b.x, b.h, b.z, b.w + 0.1, 0.12, b.d + 0.1, 0x78350f);
    }
    if (b.kind === 'tower' && !topDown) {
      // glowing strip around the foot of each tower
      box(b.x, 0.02, b.z - b.d / 2 - 0.15, b.w + 0.6, 0.06, 0.2, 0x22d3ee, root, true);
      box(b.x, 0.02, b.z + b.d / 2 + 0.15, b.w + 0.6, 0.06, 0.2, 0x22d3ee, root, true);
    }
  }
  for (const r of ARENA_RAMPS) {
    const horizontal = r.dir === '+x' || r.dir === '-x';
    const length = horizontal ? r.w : r.d;
    const width = horizontal ? r.d : r.w;
    const shape = new THREE.Shape();
    shape.moveTo(-length / 2, 0);
    shape.lineTo(length / 2, 0);
    shape.lineTo(length / 2, r.h);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
    geo.translate(0, 0, -width / 2);
    const mesh = new THREE.Mesh(geo, lit(topDown ? topShade(0xb7a05a, r.h / 2) : 0xb7a05a));
    mesh.position.set(r.x, 0, r.z);
    mesh.rotation.y = r.dir === '+x' ? 0 : r.dir === '-x' ? Math.PI : r.dir === '+z' ? -Math.PI / 2 : Math.PI / 2;
    root.add(mesh);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0x78350f }));
    edges.position.copy(mesh.position);
    edges.rotation.copy(mesh.rotation);
    root.add(edges);
  }

  // Low arena edge so you can see where the plaza ends.
  const edgeColor = 0x334155;
  for (const [x, z, w, d] of [
    [ARENA_W / 2, -0.5, ARENA_W + 2, 1],
    [ARENA_W / 2, ARENA_D + 0.5, ARENA_W + 2, 1],
    [-0.5, ARENA_D / 2, 1, ARENA_D],
    [ARENA_W + 0.5, ARENA_D / 2, 1, ARENA_D],
  ]) box(x, 0, z, w, 3, d, edgeColor);

  // ----- decoration inside the plaza (flat or small, never in the way) -----
  const crystals: THREE.Mesh[] = [];
  for (let i = 0; i < 12; i++) {
    const x = 4 + rng() * (ARENA_W - 8);
    const z = 4 + rng() * (ARENA_D - 8);
    if (!freeSpot(x, z, 2.5)) continue;
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.6 + rng() * 0.4), glow([0x67e8f9, 0xf0abfc, 0xfde047][i % 3], 0.9));
    m.position.set(x, 1.6, z);
    m.scale.y = 1.6;
    root.add(m);
    box(x, 0, z, 1.2, 0.5, 1.2, 0x475569);
    crystals.push(m);
  }
  updates.push((t) => crystals.forEach((c, i) => { c.rotation.y = t * 0.8 + i; c.position.y = 1.7 + Math.sin(t * 1.5 + i) * 0.25; }));
  for (let i = 0; i < 90; i++) {
    const x = 1.5 + rng() * (ARENA_W - 3);
    const z = 1.5 + rng() * (ARENA_D - 3);
    if (!freeSpot(x, z, 1.2)) continue;
    const color = [0xf472b6, 0xfde047, 0xffffff, 0xa78bfa, 0xfb923c][Math.floor(rng() * 5)];
    for (let k = 0; k < 4; k++) ball(x + (rng() - 0.5) * 1.2, 0.18, z + (rng() - 0.5) * 1.2, 0.16, color);
  }
  for (let i = 0; i < 16; i++) {
    // lamp posts along the long edges
    const x = 6 + (i % 8) * 9.7;
    const z = i < 8 ? 2 : ARENA_D - 2;
    if (!freeSpot(x, z, 0.6)) continue;
    cyl(x, 0, z, 0.1, 0.14, 4, 0x1f2937);
    ball(x, 4.2, z, 0.35, 0xfde68a, root, true);
  }
  for (const [x, z] of [[18, 28], [62, 28], [40, 3], [40, 53]] as const) {
    if (!freeSpot(x, z, 0.5)) continue;
    box(x, 0, z, 2.6, 0.25, 1, 0x7c4a1e); // bench seat
    box(x, 0.25, z - 0.4, 2.6, 0.5, 0.15, 0x7c4a1e);
  }
  for (const [x, z] of [[9, 12], [71, 12], [9, 44], [71, 44]] as const) {
    cyl(x, 0, z, 2.2, 2.4, 0.5, 0x94a3b8, root, 20); // fountain pool
    cyl(x, 0.5, z, 1.9, 1.9, 0.05, 0x38bdf8, root, 20);
    cyl(x, 0.5, z, 0.15, 0.2, 1.3, 0xcbd5e1);
    ball(x, 1.9, z, 0.3, 0x7dd3fc, root, true);
  }

  if (!topDown) {
    // ----- sky, sun, clouds, mountains -----
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 32;
    skyCanvas.height = 256;
    const sg = skyCanvas.getContext('2d');
    if (sg) {
      const grad = sg.createLinearGradient(0, 0, 0, 256);
      grad.addColorStop(0, '#1e3a8a');
      grad.addColorStop(0.55, '#60a5fa');
      grad.addColorStop(0.85, '#fdba74');
      grad.addColorStop(1, '#fde68a');
      sg.fillStyle = grad;
      sg.fillRect(0, 0, 32, 256);
    }
    const skyTex = new THREE.CanvasTexture(skyCanvas);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    const sky = new THREE.Mesh(new THREE.SphereGeometry(320, 24, 16), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false }));
    sky.position.set(ARENA_W / 2, 0, ARENA_D / 2);
    root.add(sky);
    const sun = ball(ARENA_W / 2 - 150, 130, ARENA_D / 2 - 220, 14, 0xfff7ae, root, true);
    sun.material = new THREE.MeshBasicMaterial({ color: 0xfff7ae, fog: false });
    const clouds: THREE.Mesh[] = [];
    for (let i = 0; i < 14; i++) {
      const c = new THREE.Mesh(new THREE.SphereGeometry(7 + rng() * 6, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, fog: false }));
      c.scale.set(2.2, 0.6, 1.2);
      c.position.set(-120 + rng() * 320, 55 + rng() * 40, -120 + rng() * 300);
      root.add(c);
      clouds.push(c);
    }
    updates.push((t) => clouds.forEach((c, i) => { c.position.x += 0.02 + (i % 3) * 0.01; if (c.position.x > 220) c.position.x = -140; void t; }));
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const r = 210 + rng() * 30;
      const h = 30 + rng() * 40;
      const x = ARENA_W / 2 + Math.cos(a) * r;
      const z = ARENA_D / 2 + Math.sin(a) * r;
      cone(x, 0, z, 22 + rng() * 14, h, 0x475569, root, 6);
      cone(x, h * 0.72, z, 8 + rng() * 4, h * 0.3, 0xf1f5f9, root, 6);
    }
    // floating islands high in the sky
    for (const [x, y, z] of [[-60, 70, 40], [150, 85, 10], [30, 95, 150], [120, 75, 110]] as const) {
      cone(x, y - 8, z, 9, 10, 0x78716c, root, 8).rotation.x = Math.PI;
      cyl(x, y, z, 9, 9, 1.4, 0x4ade80, root, 12);
      cone(x + 2, y + 1.4, z, 2, 5, 0x15803d, root, 8);
      ball(x - 3, y + 2.2, z + 1, 1.4, 0x16a34a);
    }
    // trees ringing the plaza
    for (let i = 0; i < 90; i++) {
      const a = rng() * Math.PI * 2;
      const rx = 52 + rng() * 40;
      const x = ARENA_W / 2 + Math.cos(a) * rx * 1.5;
      const z = ARENA_D / 2 + Math.sin(a) * rx * 1.1;
      if (x > -4 && x < ARENA_W + 4 && z > -4 && z < ARENA_D + 4) continue;
      const s = 0.8 + rng() * 0.9;
      cyl(x, 0, z, 0.3 * s, 0.4 * s, 3 * s, 0x713f12, root, 6);
      cone(x, 2 * s, z, 2.2 * s, 4 * s, 0x15803d, root, 8);
      cone(x, 4 * s, z, 1.6 * s, 3.4 * s, 0x16a34a, root, 8);
    }

    // ===== the districts =====
    // --- Zoo (north west) ---
    {
      const cx = 22;
      const cz = -24;
      plane(cx, 0.02, cz, 40, 30, 0x86a85f);
      for (let i = 0; i <= 20; i++) {
        box(cx - 20 + i * 2, 0, cz - 15, 0.2, 1.6, 0.2, 0x7c4a1e);
        box(cx - 20 + i * 2, 0, cz + 15, 0.2, 1.6, 0.2, 0x7c4a1e);
      }
      box(cx, 1.2, cz - 15, 40, 0.15, 0.15, 0x7c4a1e);
      box(cx, 1.2, cz + 15, 40, 0.15, 0.15, 0x7c4a1e);
      const animal = (kind: string, x: number, z: number, rot: number) => {
        const g = new THREE.Group();
        g.position.set(x, 0, z);
        g.rotation.y = rot;
        root.add(g);
        const legs = (w: number, d: number, h: number, color: number, lx: number, lz: number) => {
          for (const [px, pz] of [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]]) box(px, 0, pz, w, h, d, color, g);
        };
        if (kind === 'elephant') {
          legs(0.7, 0.7, 1.4, 0x9ca3af, 1, 0.5);
          box(0, 1.4, 0, 3.2, 1.8, 1.7, 0x9ca3af, g);
          box(2.1, 1.7, 0, 1.3, 1.4, 1.3, 0x9ca3af, g);
          box(2.9, 0.4, 0, 0.35, 1.5, 0.35, 0x9ca3af, g);
          box(2.2, 2.1, 0.75, 0.15, 0.9, 1, 0xd1d5db, g);
          box(2.2, 2.1, -0.75, 0.15, 0.9, 1, 0xd1d5db, g);
        } else if (kind === 'giraffe') {
          legs(0.3, 0.3, 2.4, 0xf59e0b, 0.9, 0.35);
          box(0, 2.4, 0, 2.4, 1.2, 0.9, 0xfbbf24, g);
          box(1.2, 3.2, 0, 0.45, 2.8, 0.45, 0xfbbf24, g);
          box(1.5, 5.8, 0, 1, 0.5, 0.5, 0xfbbf24, g);
          for (let i = 0; i < 5; i++) box(-0.8 + i * 0.4, 3.35, 0.46, 0.25, 0.25, 0.05, 0x92400e, g);
        } else if (kind === 'lion') {
          legs(0.3, 0.3, 0.9, 0xd97706, 0.7, 0.3);
          box(0, 0.9, 0, 1.8, 0.8, 0.8, 0xf59e0b, g);
          ball(1.1, 1.5, 0, 0.55, 0x92400e, g);
          box(1.45, 1.3, 0, 0.4, 0.4, 0.45, 0xf59e0b, g);
          box(-1.1, 1.3, 0, 0.9, 0.12, 0.12, 0xd97706, g);
        } else if (kind === 'zebra') {
          legs(0.25, 0.25, 1.2, 0xf8fafc, 0.7, 0.3);
          box(0, 1.2, 0, 1.9, 0.8, 0.7, 0xf8fafc, g);
          box(1.1, 1.7, 0, 0.6, 0.8, 0.45, 0xf8fafc, g);
          for (let i = 0; i < 4; i++) box(-0.6 + i * 0.4, 1.2, 0.36, 0.14, 0.8, 0.05, 0x111827, g);
        } else {
          // flamingo
          box(-0.1, 0, 0, 0.08, 1.3, 0.08, 0xf9a8d4, g);
          ball(0, 1.6, 0, 0.4, 0xf472b6, g);
          box(0.35, 1.8, 0, 0.18, 0.7, 0.12, 0xf472b6, g);
        }
      };
      animal('elephant', cx - 12, cz - 6, 0.4);
      animal('giraffe', cx - 2, cz - 7, 2.7);
      animal('lion', cx + 9, cz - 6, -0.6);
      animal('zebra', cx + 14, cz + 2, 1.2);
      animal('zebra', cx + 11, cz + 5, -2);
      for (let i = 0; i < 4; i++) animal('flamingo', cx - 14 + i * 1.3, cz + 7, 0);
      // cage bars and a pond
      for (let i = 0; i < 9; i++) box(cx + 4 + i * 0.7, 0, cz - 2, 0.08, 2.4, 0.08, 0x374151);
      box(cx + 7, 2.3, cz - 2, 6.2, 0.1, 0.1, 0x374151);
      cyl(cx - 12, 0, cz + 7, 4, 4, 0.06, 0x38bdf8, root, 20);
      // entrance arch facing the plaza
      box(cx - 4, 0, cz + 15, 0.6, 5, 0.6, 0x7c2d12);
      box(cx + 4, 0, cz + 15, 0.6, 5, 0.6, 0x7c2d12);
      sign('ZOO', cx, 5.2, cz + 15, 9, 2.6, '#14532d', '#fde047', 0, false);
      for (let i = 0; i < 5; i++) { cyl(cx - 16 + i * 8, 0, cz - 12, 0.3, 0.4, 3, 0x713f12, root, 6); cone(cx - 16 + i * 8, 2.2, cz - 12, 2, 4, 0x15803d, root, 8); }
    }

    // --- Casino (north east) ---
    {
      const cx = 62;
      const cz = -24;
      plane(cx, 0.02, cz, 40, 32, 0x3b3347);
      box(cx, 0, cz - 4, 24, 12, 14, 0x2e1065);
      box(cx, 12, cz - 4, 25, 0.8, 15, 0xfacc15);
      for (const dx of [-11, 11]) { cyl(cx + dx, 0, cz + 4, 1, 1, 12, 0xfacc15); ball(cx + dx, 12.6, cz + 4, 1.2, 0xfde047, root, true); }
      const neon = sign('CASINO', cx, 8.5, cz + 3.1, 16, 3.6, '#1e0a3c', '#f0abfc', 0, true);
      updates.push((t) => { (neon.material as THREE.MeshBasicMaterial).color.setScalar(0.75 + Math.sin(t * 5) * 0.25); });
      sign('777', cx, 4.2, cz + 3.1, 7, 2.2, '#7f1d1d', '#fde047', 0, true);
      for (let i = 0; i < 7; i++) {
        // slot machines out front
        box(cx - 9 + i * 3, 0, cz + 7, 1.8, 2.8, 1.2, i % 2 ? 0xdc2626 : 0x1d4ed8);
        box(cx - 9 + i * 3, 1.6, cz + 7.62, 1.2, 0.9, 0.05, 0xfde047, root, true);
        box(cx - 7.9 + i * 3, 1.2, cz + 7.2, 0.15, 1.2, 0.15, 0x9ca3af);
      }
      const dice = new THREE.Group();
      dice.position.set(cx - 15, 2.6, cz + 12);
      root.add(dice);
      box(0, -1.6, 0, 3.2, 3.2, 3.2, 0xf8fafc, dice);
      for (const [px, py, pz] of [[0, 1.65, 0], [-0.8, 1.65, -0.8], [0.8, 1.65, 0.8], [0.8, 1.65, -0.8], [-0.8, 1.65, 0.8]]) ball(px, py - 0.05, pz, 0.28, 0x111827, dice);
      updates.push((t) => { dice.rotation.y = t * 0.6; });
      const wheel = cyl(cx + 15, 0.3, cz + 12, 3, 3, 0.4, 0x111827, root, 24);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        box(cx + 15 + Math.cos(a) * 2.1, 0.7, cz + 12 + Math.sin(a) * 2.1, 0.8, 0.12, 0.8, i % 2 ? 0xdc2626 : 0x111827);
      }
      ball(cx + 15, 0.95, cz + 12, 0.3, 0xf8fafc);
      void wheel;
      for (let i = 0; i < 6; i++) {
        const suit = new THREE.Mesh(new THREE.OctahedronGeometry(0.7), glow(i % 2 ? 0xef4444 : 0xe5e7eb));
        suit.position.set(cx - 14 + i * 5.6, 14 + (i % 2), cz - 4);
        suit.scale.set(0.8, 1.2, 0.4);
        root.add(suit);
        updates.push((t) => { suit.rotation.y = t * 1.2 + i; });
      }
      for (let i = 0; i < 3; i++) {
        const beam = new THREE.Mesh(new THREE.ConeGeometry(2.2, 40, 12, 1, true), glow([0xf0abfc, 0x67e8f9, 0xfde047][i], 0.18));
        beam.position.set(cx - 8 + i * 8, 20, cz - 4);
        root.add(beam);
        updates.push((t) => { beam.rotation.z = Math.sin(t * 0.8 + i) * 0.25; });
      }
    }

    // --- Castle (south west) ---
    {
      const cx = 22;
      const cz = 80;
      plane(cx, 0.02, cz, 56, 48, 0x6b8f4e);
      plane(cx, 0.05, cz, 50, 40, 0x38bdf8, 0.6); // moat
      plane(cx, 0.1, cz, 40, 30, 0x78716c);
      const wall = 0x9ca3af;
      box(cx, 0, cz - 15, 34, 8, 2, wall);
      box(cx, 0, cz + 15, 34, 8, 2, wall);
      box(cx - 17, 0, cz, 2, 8, 30, wall);
      box(cx + 17, 0, cz, 2, 8, 30, wall);
      for (let i = -8; i <= 8; i++) {
        for (const z of [-15, 15]) box(cx + i * 2, 8, cz + z, 1, 1, 2, wall);
        box(cx - 17, 8, cz + i * 1.8, 2, 1, 1, wall);
        box(cx + 17, 8, cz + i * 1.8, 2, 1, 1, wall);
      }
      for (const [dx, dz, color] of [[-17, -15, 0xdc2626], [17, -15, 0x2563eb], [-17, 15, 0x16a34a], [17, 15, 0xf59e0b]] as const) {
        cyl(cx + dx, 0, cz + dz, 3, 3.2, 13, 0xb6bcc6, root, 14);
        cone(cx + dx, 13, cz + dz, 3.8, 6, color, root, 14);
        box(cx + dx, 19, cz + dz, 0.1, 3, 0.1, 0x57534e);
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(2, 1.2), glow(color));
        flag.position.set(cx + dx + 1, 21, cz + dz);
        flag.rotation.y = Math.PI / 2;
        root.add(flag);
        updates.push((t) => { flag.rotation.y = Math.PI / 2 + Math.sin(t * 3 + dx) * 0.25; });
      }
      box(cx, 0, cz, 12, 14, 14, 0xa8a29e);
      for (const [dx, dz] of [[-6, -7], [6, -7], [-6, 7], [6, 7]]) { cyl(cx + dx, 14, cz + dz, 1.2, 1.2, 3, 0xa8a29e, root, 10); cone(cx + dx, 17, cz + dz, 1.6, 2.5, 0x7c3aed, root, 10); }
      box(cx, 14, cz, 8, 4, 8, 0x78716c);
      cone(cx, 18, cz, 6, 5, 0x7c3aed, root, 4);
      box(cx, 0, cz - 16, 6, 6, 0.5, 0x451a03); // gate
      box(cx, 0.1, cz - 20, 5, 0.3, 6, 0x713f12); // drawbridge toward the plaza
      sign('CASTLE', cx, 10.5, cz - 16.2, 9, 2.4, '#1e293b', '#fde68a', Math.PI, false);
    }

    // --- Windmill farm (south east) ---
    {
      const cx = 64;
      const cz = 76;
      plane(cx, 0.02, cz, 50, 40, 0x65a30d);
      for (let i = 0; i < 6; i++) plane(cx - 16 + i * 6, 0.05, cz + 8, 4.5, 14, i % 2 ? 0xfacc15 : 0x84cc16);
      box(cx - 10, 0, cz - 10, 9, 5, 7, 0xb91c1c);
      cone(cx - 10, 5, cz - 10, 7, 3, 0x7f1d1d, root, 4).rotation.y = Math.PI / 4;
      cyl(cx + 2, 0, cz - 10, 2, 2, 9, 0xe5e7eb, root, 14);
      cone(cx + 2, 9, cz - 10, 2.3, 2, 0x6b7280, root, 14);
      const mill = new THREE.Group();
      mill.position.set(cx + 14, 0, cz - 8);
      root.add(mill);
      cone(0, 0, 0, 3.2, 12, 0xf5f5f4, mill, 10);
      cone(0, 12, 0, 3.6, 2.4, 0x78350f, mill, 10);
      const blades = new THREE.Group();
      blades.position.set(0, 10, 3);
      mill.add(blades);
      for (let i = 0; i < 4; i++) {
        const blade = new THREE.Group();
        blade.rotation.z = (i * Math.PI) / 2;
        blades.add(blade);
        box(0, 0.4, 0, 0.5, 6.5, 0.15, 0x78350f, blade);
        box(0.8, 2, 0, 1.4, 3.8, 0.1, 0xf8fafc, blade);
      }
      updates.push((t) => { blades.rotation.z = t * 0.9; });
      for (let i = 0; i < 6; i++) {
        cyl(cx - 18 + i * 3.4, 0, cz - 2, 1.1, 1.3, 1.6, 0xfacc15, root, 8);
        cone(cx - 18 + i * 3.4, 1.6, cz - 2, 1.2, 1.2, 0xeab308, root, 8);
      }
      for (let i = 0; i < 5; i++) {
        const x = cx - 14 + i * 7;
        const z = cz + 16;
        box(x, 0.6, z, 2, 0.9, 1, 0xf8fafc);
        box(x + 1.1, 0.8, z, 0.7, 0.7, 0.7, 0xf8fafc);
        for (const [px, pz] of [[-0.7, -0.3], [0.7, -0.3], [-0.7, 0.3], [0.7, 0.3]]) box(x + px, 0, z + pz, 0.18, 0.6, 0.18, 0x111827);
        box(x - 0.2, 0.9, z + 0.51, 0.7, 0.4, 0.05, 0x111827);
      }
      box(cx + 18, 0, cz + 6, 0.2, 2.6, 0.2, 0x713f12);
      box(cx + 18, 1.8, cz + 6, 1.8, 0.2, 0.2, 0x713f12);
      ball(cx + 18, 3, cz + 6, 0.45, 0xfbbf24);
    }

    // --- Beach harbor (west) ---
    {
      const cx = -30;
      const cz = 28;
      plane(cx + 6, 0.02, cz, 24, 70, 0xfde68a);
      plane(cx - 26, 0.03, cz, 60, 90, 0x0ea5e9, 0.85);
      box(cx - 6, 0, cz, 16, 0.6, 3, 0x8b5a2b); // pier
      for (let i = 0; i < 6; i++) box(cx - 12 + i * 2.5, -1, cz + 1.7, 0.3, 1.8, 0.3, 0x5b3a1a);
      const boat = new THREE.Group();
      boat.position.set(cx - 22, 0.2, cz - 12);
      root.add(boat);
      box(0, 0, 0, 7, 1.4, 2.6, 0x7c2d12, boat);
      box(3.6, 0.5, 0, 1.4, 0.8, 2, 0x7c2d12, boat);
      cyl(0, 1.4, 0, 0.15, 0.15, 7, 0x5b3a1a, boat, 6);
      const sail = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 5.5), glow(0xf8fafc));
      sail.position.set(-0.4, 4.4, 0);
      sail.rotation.y = Math.PI / 2;
      boat.add(sail);
      updates.push((t) => { boat.position.y = 0.2 + Math.sin(t * 1.4) * 0.25; boat.rotation.z = Math.sin(t * 1.1) * 0.05; });
      const boat2 = boat.clone();
      boat2.position.set(cx - 30, 0.2, cz + 14);
      boat2.rotation.y = 0.5;
      root.add(boat2);
      for (let i = 0; i < 7; i++) {
        const x = cx + 2 + rng() * 8;
        const z = cz - 28 + i * 9 + rng() * 3;
        cyl(x, 0, z, 0.2, 0.3, 5, 0x92400e, root, 6).rotation.z = 0.12;
        for (let k = 0; k < 6; k++) {
          const leaf = box(x + Math.cos((k / 6) * 6.28) * 1.2, 5, z + Math.sin((k / 6) * 6.28) * 1.2, 2.4, 0.12, 0.6, 0x16a34a);
          leaf.rotation.y = -(k / 6) * 6.28;
        }
        ball(x, 4.8, z, 0.35, 0x78350f);
      }
      for (let i = 0; i < 5; i++) {
        const x = cx + 4 + rng() * 6;
        const z = cz - 20 + i * 10;
        cyl(x, 0, z, 0.06, 0.06, 2.6, 0xf8fafc, root, 6);
        cone(x, 2.4, z, 1.8, 0.8, [0xef4444, 0x3b82f6, 0xfacc15, 0x22c55e, 0xf472b6][i], root, 10);
      }
      for (let i = 0; i < 7; i++) cyl(cx + 12, i * 1.8, cz - 30, 2.2 - i * 0.15, 2.4 - i * 0.15, 1.8, i % 2 ? 0xdc2626 : 0xf8fafc, root, 14); // lighthouse
      ball(cx + 12, 13.6, cz - 30, 1.3, 0xfef08a, root, true);
      cone(cx + 12, 14.2, cz - 30, 1.8, 1.4, 0x7f1d1d, root, 12);
    }

    // --- Rocket pad (east, north) ---
    {
      const cx = 108;
      const cz = 14;
      plane(cx, 0.02, cz, 44, 40, 0x57534e);
      cyl(cx, 0, cz, 7, 7.4, 0.6, 0x9ca3af, root, 24);
      const rocket = new THREE.Group();
      rocket.position.set(cx, 0.6, cz);
      root.add(rocket);
      cyl(0, 0, 0, 1.6, 1.8, 14, 0xf8fafc, rocket, 14);
      cone(0, 14, 0, 1.6, 4, 0xdc2626, rocket, 14);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        box(Math.cos(a) * 1.9, 0, Math.sin(a) * 1.9, i % 2 ? 0.2 : 1.2, 3.4, i % 2 ? 1.2 : 0.2, 0xdc2626, rocket);
      }
      for (const y of [4, 8]) cyl(0, y, 0, 1.75, 1.75, 0.5, 0x1d4ed8, rocket, 14);
      const flame = cone(0, -2.4, 0, 1.2, 3, 0xfb923c, rocket, 10);
      flame.rotation.x = Math.PI;
      updates.push((t) => { flame.scale.y = 0.8 + Math.sin(t * 20) * 0.25; });
      for (let y = 0; y < 18; y += 3) { box(cx + 5, y, cz, 0.3, 3, 0.3, 0x6b7280); box(cx + 5, y, cz + 2, 0.3, 3, 0.3, 0x6b7280); box(cx + 5, y, cz + 1, 0.2, 0.2, 2, 0x6b7280); }
      const dome = new THREE.Mesh(new THREE.SphereGeometry(5, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), lit(0xe2e8f0));
      dome.position.set(cx - 14, 0, cz + 10);
      root.add(dome);
      cyl(cx - 14, 0, cz + 10, 5, 5, 1.2, 0x94a3b8, root, 16);
      const dish = new THREE.Mesh(new THREE.SphereGeometry(3, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2.4), lit(0xf1f5f9));
      dish.position.set(cx + 12, 4, cz + 10);
      dish.rotation.x = Math.PI + 0.7;
      root.add(dish);
      cyl(cx + 12, 0, cz + 10, 0.25, 0.4, 4, 0x6b7280, root, 8);
      sign('LAUNCH', cx, 4.5, cz + 18, 8, 2.2, '#0f172a', '#67e8f9', 0, true);
    }

    // --- Graveyard (east, south) ---
    {
      const cx = 108;
      const cz = 46;
      plane(cx, 0.02, cz, 44, 36, 0x3f3a4a);
      for (let i = 0; i < 26; i++) {
        const x = cx - 18 + (i % 9) * 4.4;
        const z = cz - 10 + Math.floor(i / 9) * 7;
        if (i % 3 === 0) {
          box(x, 0, z, 0.3, 2.2, 0.3, 0xa8a29e);
          box(x, 1.4, z, 1.4, 0.3, 0.3, 0xa8a29e);
        } else {
          box(x, 0, z, 1.3, 1.7, 0.4, 0x9ca3af);
          cyl(x, 1.7, z, 0.65, 0.65, 0.4, 0x9ca3af, root, 8).rotation.x = Math.PI / 2;
        }
        box(x, 0, z + 0.9, 1.4, 0.15, 1.4, 0x57534e);
      }
      box(cx + 12, 0, cz - 12, 8, 6, 6, 0x6b7280);
      cone(cx + 12, 6, cz - 12, 6.4, 3, 0x374151, root, 4).rotation.y = Math.PI / 4;
      box(cx + 12, 0, cz - 8.9, 2, 3.4, 0.2, 0x111827);
      for (let i = 0; i < 6; i++) {
        const x = cx - 16 + i * 6.5;
        const z = cz - 15 + (i % 2) * 28;
        cyl(x, 0, z, 0.2, 0.4, 5, 0x1f1b24, root, 5);
        for (const [dx, dy, rot] of [[1, 3.8, 0.9], [-1, 3.2, -0.9], [0.6, 4.6, 0.5]]) box(x + dx * 0.7, dy, z, 1.6, 0.14, 0.14, 0x1f1b24).rotation.z = rot;
      }
      for (let i = 0; i < 8; i++) {
        const pump = ball(cx - 14 + i * 4, 0.55, cz + 14 + (i % 2) * 2, 0.6, 0xf97316);
        pump.scale.y = 0.85;
        ball(pump.position.x, 0.75, pump.position.z + 0.5, 0.12, 0xfef08a, root, true);
      }
      const moon = ball(cx, 38, cz - 20, 4, 0xfef9c3, root, true);
      moon.material = new THREE.MeshBasicMaterial({ color: 0xfef9c3, fog: false });
      for (let i = 0; i < 14; i++) box(cx - 22 + i * 3.2, 0, cz + 17, 0.18, 2.2, 0.18, 0x1f2937);
      box(cx, 1.6, cz + 17, 44, 0.15, 0.15, 0x1f2937);
      const mist = new THREE.Mesh(new THREE.PlaneGeometry(40, 30), new THREE.MeshBasicMaterial({ color: 0xa78bfa, transparent: true, opacity: 0.18, depthWrite: false }));
      mist.rotation.x = -Math.PI / 2;
      mist.position.set(cx, 1.2, cz);
      root.add(mist);
      updates.push((t) => { mist.position.y = 1.2 + Math.sin(t * 0.7) * 0.3; });
    }
  }

  return {
    update: (t) => updates.forEach((u) => u(t)),
    dispose: () => {
      scene.remove(root);
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (mat && !Array.isArray(mat) && !cache.has(mat.type)) {
          const map = (mat as THREE.MeshBasicMaterial).map;
          map?.dispose?.();
        }
      });
      cache.forEach((mat) => mat.dispose());
    },
  };
}
