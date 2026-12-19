import * as THREE from 'three';
import { type Stage } from './stages';
import { WEAPONS, type WeaponId } from './rules';

// Draws a stage of Crystal Royale: its blocks, the round arena wall with a crowd behind it, the launch pads and the
// closing ring. All blocks share a couple of instanced meshes, so even the biggest stage stays quick to draw.
export interface StageScene {
  update: (t: number, ring: number) => void;
  dispose: () => void;
}
export function buildStage(scene: THREE.Scene, stage: Stage): StageScene {
  const { info } = stage;
  const R = info.radius;
  const trash: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(o: T): T => (trash.push(o), o);
  scene.background = new THREE.Color(info.sky);
  scene.fog = new THREE.Fog(info.fog, R * 0.9, R * 3.2);
  scene.add(new THREE.HemisphereLight('#ffffff', info.floor, 1.1 * info.light));
  const sun = new THREE.DirectionalLight('#fff7ed', 1.7 * info.light);
  sun.position.set(R * 0.6, R * 1.1, R * 0.35);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -R * 1.05, right: R * 1.05, top: R * 1.05, bottom: -R * 1.05, near: 1, far: R * 3 });
  sun.shadow.bias = -0.0015;
  scene.add(sun);

  // the floor, with lines so you can feel how fast you move
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = info.floor;
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 260; i++) {
      g.fillStyle = `rgba(${i % 2 ? '0,0,0' : '255,255,255'},0.05)`;
      g.fillRect((i * 73) % 256, (i * 151) % 256, 4 + (i % 14), 4 + (i % 9));
    }
    g.strokeStyle = info.line;
    g.globalAlpha = 0.4;
    g.lineWidth = 3;
    g.strokeRect(0, 0, 256, 256);
  }
  const floorTex = keep(new THREE.CanvasTexture(c));
  floorTex.colorSpace = THREE.SRGBColorSpace;
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.repeat.set((R * 2) / 16, (R * 2) / 16);
  floorTex.anisotropy = 8;
  const floor = new THREE.Mesh(keep(new THREE.CircleGeometry(R, 72)), keep(new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.95 })));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // the blocks
  const unit = keep(new THREE.BoxGeometry(1, 1, 1));
  const m4 = new THREE.Matrix4();
  const tint = new THREE.Color();
  for (const glow of [false, true]) {
    const list = stage.blocks.filter((b) => !!b.glow === glow);
    if (!list.length) continue;
    const mesh = new THREE.InstancedMesh(unit, keep(glow ? new THREE.MeshBasicMaterial() : new THREE.MeshStandardMaterial({ roughness: 0.85 })), list.length);
    list.forEach((b, i) => {
      mesh.setMatrixAt(i, m4.makeScale(b.w, b.top - b.bottom, b.d).setPosition(b.x, (b.top + b.bottom) / 2, b.z));
      mesh.setColorAt(i, tint.set(b.color));
    });
    mesh.castShadow = mesh.receiveShadow = !glow;
    mesh.frustumCulled = false;
    scene.add(mesh);
    keep(mesh);
  }
  // light edges make every ledge easy to see
  const points: number[] = [];
  for (const b of stage.blocks) {
    const [x0, x1, z0, z1, y] = [b.x - b.w / 2, b.x + b.w / 2, b.z - b.d / 2, b.z + b.d / 2, b.top + 0.01];
    points.push(x0, y, z0, x1, y, z0, x1, y, z0, x1, y, z1, x1, y, z1, x0, y, z1, x0, y, z1, x0, y, z0);
  }
  const edges = new THREE.LineSegments(
    keep(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3))),
    keep(new THREE.LineBasicMaterial({ color: info.line, transparent: true, opacity: 0.55 }))
  );
  scene.add(edges);

  // the arena wall, and rows of cheering people behind it
  const wall = new THREE.Mesh(keep(new THREE.CylinderGeometry(R, R, 9, 72, 1, true)), keep(new THREE.MeshStandardMaterial({ color: info.floor, side: THREE.BackSide, roughness: 0.9 })));
  wall.position.y = 4.5;
  const rim = new THREE.Mesh(keep(new THREE.TorusGeometry(R, 0.35, 6, 90)), keep(new THREE.MeshBasicMaterial({ color: info.line })));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 9;
  scene.add(wall, rim);
  const stand = keep(new THREE.MeshStandardMaterial({ color: '#475569', side: THREE.DoubleSide, roughness: 1 }));
  for (let t = 0; t < 4; t++) {
    const tier = new THREE.Mesh(keep(new THREE.CylinderGeometry(R + 6 + t * 7, R + 1 + t * 7, 4.5, 72, 1, true)), stand);
    tier.position.y = 11 + t * 4.5;
    scene.add(tier);
  }
  const fans = new THREE.InstancedMesh(unit, keep(new THREE.MeshLambertMaterial()), 720);
  const seats: [number, number, number, number][] = [];
  for (let i = 0; i < 720; i++) {
    const t = i % 4;
    const a = (i / 720) * Math.PI * 2 * 4.01;
    const r = R + 4.4 + t * 7;
    seats.push([Math.cos(a) * r, 12.5 + t * 4.5, Math.sin(a) * r, i * 1.7]);
    fans.setColorAt(i, tint.setHSL((i * 0.137) % 1, 0.65, 0.6));
  }
  fans.frustumCulled = false;
  keep(fans);
  scene.add(fans);

  // launch pads
  const padMat = keep(new THREE.MeshBasicMaterial({ color: info.line }));
  const arrows: THREE.Mesh[] = [];
  for (const p of stage.pads) {
    const base = new THREE.Mesh(keep(new THREE.CylinderGeometry(1.7, 1.9, 0.2, 20)), padMat);
    base.position.set(p.x, p.y + 0.1, p.z);
    const arrow = new THREE.Mesh(keep(new THREE.ConeGeometry(0.6, 1.1, 4)), padMat);
    arrow.position.set(p.x, p.y + 1.5, p.z);
    arrows.push(arrow);
    scene.add(base, arrow);
  }

  // the ring closing in
  const ringWall = new THREE.Mesh(
    keep(new THREE.CylinderGeometry(1, 1, 26, 80, 1, true)),
    keep(new THREE.MeshBasicMaterial({ color: '#f43f5e', transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false, fog: false }))
  );
  ringWall.position.y = 13;
  const ringLine = new THREE.Mesh(keep(new THREE.RingGeometry(0.985, 1, 80)), keep(new THREE.MeshBasicMaterial({ color: '#fb7185', side: THREE.DoubleSide, fog: false })));
  ringLine.rotation.x = -Math.PI / 2;
  ringLine.position.y = 0.08;
  scene.add(ringWall, ringLine);

  let cheerAt = -1;
  return {
    update(t, ring) {
      const r = Math.max(0.01, ring);
      ringWall.visible = r < R; // (it starts outside the arena wall)
      ringWall.scale.set(r, 1, r);
      ringLine.scale.set(r, r, 1);
      arrows.forEach((a, i) => {
        a.position.y = stage.pads[i].y + 1.5 + Math.sin(t * 4) * 0.25;
        a.rotation.y = t * 2;
      });
      if (cheerAt < 0 || t - cheerAt > 0.12) {
        cheerAt = t;
        seats.forEach(([x, y, z, k], i) => fans.setMatrixAt(i, m4.makeScale(1.1, 1.6, 1.1).setPosition(x, y + Math.max(0, Math.sin(t * 5 + k)) * 0.6, z)));
        fans.instanceMatrix.needsUpdate = true;
      }
    },
    dispose: () => trash.forEach((o) => o.dispose()),
  };
}

// A weapon, as you hold it (pointing along -z, like the camera).
export function buildGun(id: WeaponId): THREE.Group {
  const w = WEAPONS[id];
  const group = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5, metalness: 0.4 });
  const glow = new THREE.MeshStandardMaterial({ color: w.color, emissive: w.color, emissiveIntensity: 0.7 });
  const part = (sx: number, sy: number, sz: number, x: number, y: number, z: number, lit = false) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), lit ? glow : dark);
    m.position.set(x, y, z);
    group.add(m);
    return m;
  };
  if (id === 'blade') {
    part(0.07, 0.07, 0.35, 0, 0, 0.05);
    part(0.26, 0.05, 0.06, 0, 0, -0.14);
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.12), glow);
    crystal.scale.set(0.6, 0.35, 5.2);
    crystal.position.z = -0.75;
    group.add(crystal);
    group.rotation.set(0.5, 0.25, 0.2);
    return group;
  }
  const long = { rifle: 0.95, smg: 0.6, scatter: 0.75, lance: 1.35, comet: 0.95, spark: 0.42 }[id];
  const fat = id === 'comet' ? 0.2 : id === 'scatter' ? 0.15 : 0.1;
  part(0.13, 0.18, long * 0.6, 0, 0, 0);
  part(fat, fat, long, 0, 0.04, -long * 0.6);
  part(0.09, 0.24, 0.11, 0, -0.19, 0.12).rotation.x = 0.3;
  if (id !== 'spark') {
    part(0.08, 0.2, 0.12, 0, -0.17, -0.16, true);
    part(0.1, 0.13, 0.26, 0, -0.03, 0.38);
  }
  part(0.14, 0.05, long * 0.4, 0, 0.1, -0.05, true);
  if (id === 'lance') part(0.07, 0.09, 0.3, 0, 0.19, 0);
  return group;
}

// Small made-up sounds (nothing to download).
export function makeSounds(on: () => boolean) {
  let ctx: AudioContext | null = null;
  const play = (from: number, to: number, ms: number, type: OscillatorType, loud: number) => {
    if (loud < 0.004 || !on()) return;
    try {
      ctx ??= new AudioContext();
      const o = ctx.createOscillator();
      const v = ctx.createGain();
      const t = ctx.currentTime;
      o.type = type;
      o.frequency.setValueAtTime(from, t);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + ms / 1000);
      v.gain.setValueAtTime(loud, t);
      v.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
      o.connect(v).connect(ctx.destination);
      o.start(t);
      o.stop(t + ms / 1000);
    } catch {
      /* no sound on this device */
    }
  };
  return {
    shot(id: string, distance = 0) {
      const k = 0.07 / (1 + distance / 18);
      if (id === 'lance') play(900, 60, 260, 'sawtooth', k * 1.3);
      else if (id === 'scatter') play(260, 40, 200, 'sawtooth', k * 1.6);
      else if (id === 'comet') play(180, 420, 240, 'triangle', k * 1.8);
      else if (id === 'blade') play(500, 900, 110, 'triangle', k);
      else play(id === 'smg' ? 720 : 520, 120, 80, 'square', k * 0.7);
    },
    boom: (distance: number) => play(120, 25, 420, 'sawtooth', 0.16 / (1 + distance / 18)),
    hit: (head: boolean) => play(head ? 1500 : 1000, head ? 2100 : 1200, 60, 'sine', 0.09),
    hurt: () => play(200, 90, 160, 'square', 0.06),
    knock: () => play(500, 1400, 300, 'triangle', 0.12),
    lost: () => play(600, 80, 600, 'sawtooth', 0.1),
    beep: (high: boolean) => play(high ? 1100 : 620, high ? 1100 : 620, high ? 380 : 130, 'sine', 0.1),
    close: () => void ctx?.close().catch(() => undefined),
  };
}
