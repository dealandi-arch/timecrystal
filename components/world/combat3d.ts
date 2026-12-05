import * as THREE from 'three';
import type { WeaponDef } from '../rpg/weapons';

// Attacks in the world work like each hero's weapon in the normal game: Gamer sprays a wide fan of bullets, Genesis
// opens a domain, Chronomancer fires a lance, Parkster leaps from enemy to enemy, Avcooon folds space... One tile of
// the normal game is TILE units here.
//
// Everything you see is what hits: bullets are real objects that fly and only hurt what they reach, beams hurt what
// they cross, domains what's inside. Effects are solid and glowing (not see-through) so they show against the bright
// sky, and every hit bursts with sparks where it lands.

export const TILE = 2.4;

export interface Target {
  id: string;
  x: number;
  z: number;
  size: number;
  alive: () => boolean;
  hurt: (amount: number, big: boolean) => void;
  pull?: (x: number, z: number, amount: number) => void;
}
export interface CombatCtx {
  scene: THREE.Scene;
  targets: () => Target[];
  player: { x: number; y: number; z: number; yaw: number };
  ground: (x: number, z: number) => number;
  movePlayer: (x: number, z: number) => void;
  shake?: (strength: number) => void; // shake the camera
}
export interface SpecialOptions {
  wide?: boolean; // the Wide Reach art
  ultimate?: boolean; // the Ultimate art
}

interface Shot {
  obj: THREE.Group;
  color: string;
  x: number;
  y: number;
  z: number;
  dx: number;
  dz: number;
  speed: number;
  range: number;
  travelled: number;
  damage: number;
  pierce: number;
  homing: number;
  explode: number;
  hit: Set<string>;
  big: boolean;
  volley?: Set<string>; // a barrage: who has already gone off as a chain bomb
}
interface Timed {
  life: number;
  max: number;
  update: (k: number, dt: number) => void;
  obj?: THREE.Object3D;
}

const geo = {
  ball: new THREE.SphereGeometry(0.35, 12, 10),
  ring: new THREE.RingGeometry(0.86, 1, 56),
  dome: new THREE.SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2),
  disc: new THREE.CircleGeometry(1, 48),
  beam: new THREE.CylinderGeometry(0.28, 0.28, 1, 10, 1, true),
  tail: new THREE.ConeGeometry(0.32, 1, 10, 1, true),
  spike: new THREE.ConeGeometry(0.7, 2.6, 6),
  rock: new THREE.DodecahedronGeometry(1.6, 0),
  shard: new THREE.TetrahedronGeometry(0.28, 0),
};
const shared = new Set<THREE.BufferGeometry>(Object.values(geo));

// a soft round glow, drawn once
let glowTexture: THREE.Texture | null = null;
function glowTex(): THREE.Texture {
  if (glowTexture) return glowTexture;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  if (g) {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.75)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  }
  glowTexture = new THREE.CanvasTexture(c);
  return glowTexture;
}
// solid colour that ignores the lighting, so it reads as glowing energy
const solid = (color: string, opacity = 1, onTop = false) =>
  new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, side: THREE.DoubleSide, depthWrite: opacity >= 1 && !onTop, depthTest: !onTop });
const lighter = (color: string, k = 0.6) => `#${new THREE.Color(color).lerp(new THREE.Color('#ffffff'), k).getHexString()}`;
const glow = (color: string, size: number, opacity = 0.9) => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity, depthWrite: false }));
  s.scale.setScalar(size);
  s.renderOrder = 5;
  return s;
};

export class WorldCombat {
  private shots: Shot[] = [];
  private timed: Timed[] = [];
  constructor(private ctx: CombatCtx) {}

  private add(obj: THREE.Object3D, seconds: number, update: (k: number, dt: number) => void) {
    this.ctx.scene.add(obj);
    this.timed.push({ obj, life: seconds, max: seconds, update });
  }
  private later(seconds: number, run: () => void) {
    let done = false;
    this.timed.push({
      life: seconds,
      max: seconds,
      update: (k) => {
        if (k >= 1 && !done) {
          done = true;
          run();
        }
      },
    });
  }
  private y(x: number, z: number) {
    return Math.max(this.ctx.ground(x, z), -0.6);
  }
  private alive() {
    return this.ctx.targets().filter((t) => t.alive());
  }
  private shake(n: number) {
    this.ctx.shake?.(n);
  }
  // a hit that shows: sparks fly where it lands
  private strike(t: Target, damage: number, big: boolean, color: string) {
    t.hurt(damage, big);
    this.impact(t.x, t.z, color, big);
  }
  impact(x: number, z: number, color: string, big = false) {
    const y = this.y(x, z) + 1.2;
    const flash = glow(lighter(color, 0.4), big ? 4.5 : 3, 1);
    flash.position.set(x, y, z);
    this.add(flash, 0.22, (k) => {
      flash.scale.setScalar((big ? 4.5 : 3) * (1 + k * 0.8));
      flash.material.opacity = 1 - k;
    });
    const n = big ? 8 : 5;
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(geo.shard, solid(i % 2 ? color : lighter(color)));
      const a = (i / n) * Math.PI * 2 + Math.random();
      const v = 5 + Math.random() * 6;
      const vy = 3 + Math.random() * 5;
      m.position.set(x, y, z);
      this.add(m, 0.4, (k, dt) => {
        m.position.x += Math.cos(a) * v * dt;
        m.position.z += Math.sin(a) * v * dt;
        m.position.y += (vy - k * 14) * dt;
        m.rotation.x += dt * 12;
        m.scale.setScalar(1 - k * 0.8);
      });
    }
  }
  // everything inside a circle
  private area(x: number, z: number, radius: number, damage: number, color: string, big = true) {
    for (const t of this.alive()) if (Math.hypot(t.x - x, t.z - z) <= radius + t.size * 0.5) this.strike(t, damage, big, color);
  }
  ring(x: number, z: number, radius: number, color: string, seconds = 0.5) {
    const m = new THREE.Mesh(geo.ring, solid(color, 0.95, true));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, this.y(x, z) + 0.35, z);
    m.renderOrder = 4;
    this.add(m, seconds, (k) => {
      m.scale.setScalar(Math.max(0.05, radius * (0.25 + 0.75 * Math.sqrt(k))));
      (m.material as THREE.MeshBasicMaterial).opacity = 0.95 * (1 - k);
    });
  }
  private dome(x: number, z: number, radius: number, color: string, seconds: number) {
    const m = new THREE.Mesh(geo.dome, solid(color, 0.5));
    const edge = new THREE.Mesh(geo.dome, new THREE.MeshBasicMaterial({ color: lighter(color), wireframe: true, transparent: true, opacity: 0.8 }));
    const g = new THREE.Group();
    g.add(m, edge);
    g.position.set(x, this.y(x, z), z);
    this.add(g, seconds, (k, dt) => {
      g.scale.setScalar(Math.max(0.05, radius * Math.min(1, k * 4)));
      g.rotation.y += dt * 1.5;
      (m.material as THREE.MeshBasicMaterial).opacity = 0.5 * (1 - k * k);
      (edge.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - k);
    });
    this.ring(x, z, radius, color, Math.min(0.6, seconds));
  }
  // a beam: a bright white core inside a thick coloured one, with a glow where it starts
  private beamLine(x1: number, z1: number, x2: number, z2: number, color: string, width = 1, seconds = 0.35, y?: number) {
    const len = Math.max(0.1, Math.hypot(x2 - x1, z2 - z1));
    const h = y ?? this.ctx.player.y + 1.5;
    const g = new THREE.Group();
    const outer = new THREE.Mesh(geo.beam, solid(color, 0.85));
    outer.scale.set(width * 2.2, len, width * 2.2);
    const core = new THREE.Mesh(geo.beam, solid('#ffffff'));
    core.scale.set(width * 0.8, len, width * 0.8);
    g.add(outer, core);
    g.position.set((x1 + x2) / 2, h, (z1 + z2) / 2);
    g.rotation.order = 'YXZ';
    g.rotation.set(Math.PI / 2, Math.atan2(x2 - x1, z2 - z1), 0);
    const start = glow(color, 3 * width + 2);
    start.position.set(x1, h, z1);
    this.ctx.scene.add(start);
    this.add(g, seconds, (k) => {
      const thin = 1 - k * 0.85;
      outer.scale.set(width * 2.2 * thin, len, width * 2.2 * thin);
      core.scale.set(width * 0.8 * thin, len, width * 0.8 * thin);
      (outer.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - k);
      start.material.opacity = 1 - k;
      if (k >= 1) this.ctx.scene.remove(start);
    });
    this.timed.push({ obj: start, life: seconds, max: seconds, update: () => undefined });
  }
  private muzzle(color: string, size = 2.4) {
    const p = this.ctx.player;
    const f = glow(lighter(color, 0.3), size, 1);
    f.position.set(p.x + Math.sin(p.yaw) * 1.1, p.y + 1.6, p.z + Math.cos(p.yaw) * 1.1);
    this.add(f, 0.1, (k) => (f.material.opacity = 1 - k));
  }
  // a real bullet: a white-hot core, its colour round it, a glow and a tail behind
  private bullet(x: number, z: number, dx: number, dz: number, s: Partial<Shot> & { damage: number }, color: string, size = 1) {
    const obj = new THREE.Group();
    const shell = new THREE.Mesh(geo.ball, solid(color));
    shell.scale.setScalar(1.5);
    const core = new THREE.Mesh(geo.ball, solid('#ffffff'));
    core.scale.setScalar(0.8);
    const tail = new THREE.Mesh(geo.tail, solid(color, 0.7));
    tail.rotation.x = -Math.PI / 2; // points backwards along the flight
    tail.scale.set(1.3, 3.2, 1.3);
    tail.position.z = -1.6;
    obj.add(shell, core, tail, glow(color, 2.6));
    obj.scale.setScalar(Math.max(0.8, size));
    const y = this.ctx.player.y + 1.6;
    obj.position.set(x, y, z);
    obj.rotation.y = Math.atan2(dx, dz);
    this.ctx.scene.add(obj);
    this.shots.push({ obj, color, x, y, z, dx, dz, speed: 30, range: 40, travelled: 0, pierce: 0, homing: 0, explode: 0, hit: new Set(), big: false, ...s });
  }
  // a blade that sweeps round in front of you
  private slash(r: number, half: number, yaw: number, color: string, seconds = 0.28) {
    const p = this.ctx.player;
    const g = new THREE.Group();
    const blade = new THREE.Mesh(new THREE.RingGeometry(r * 0.55, r, 40, 1, -half, half * 2), solid(color, 0.9));
    const edge = new THREE.Mesh(new THREE.RingGeometry(r * 0.92, r * 1.04, 40, 1, -half, half * 2), solid('#ffffff'));
    g.add(blade, edge);
    g.rotation.set(-Math.PI / 2, 0, yaw - Math.PI / 2);
    g.position.set(p.x, p.y + 1.1, p.z);
    this.add(g, seconds, (k) => {
      // it sweeps across, then fades
      const sweep = Math.min(1, k * 2.5);
      g.rotation.z = yaw - Math.PI / 2 + (sweep - 0.5) * half * 0.8;
      (blade.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k);
      g.scale.setScalar(0.85 + sweep * 0.15);
    });
  }
  // the nearest enemy within reach, to aim at (so attacks work without careful aiming, on any device)
  aim(reach = 30): number {
    const p = this.ctx.player;
    let best: Target | null = null;
    let d = reach;
    for (const t of this.alive()) {
      const dd = Math.hypot(t.x - p.x, t.z - p.z);
      if (dd < d) {
        d = dd;
        best = t;
      }
    }
    if (best) p.yaw = Math.atan2(best.x - p.x, best.z - p.z);
    return p.yaw;
  }

  // The normal attack: a bullet (three with the Afterimage art), or Parkster's leap.
  basic(damage: number, color: string, opts: { afterimage?: boolean; blitz?: boolean } = {}) {
    const p = this.ctx.player;
    const yaw = this.aim();
    if (opts.blitz) return this.blitz(damage, color, 3, 1);
    const angles = opts.afterimage ? [-0.18, 0, 0.18] : [0];
    this.muzzle(color);
    for (const a of angles) this.bullet(p.x, p.z, Math.sin(yaw + a), Math.cos(yaw + a), { damage, speed: 34, range: 34 }, color, 1);
  }

  // The special: the hero's own weapon.
  special(w: WeaponDef, damage: number, opts: SpecialOptions = {}) {
    const p = this.ctx.player;
    const yaw = this.aim(40);
    const dx = Math.sin(yaw);
    const dz = Math.cos(yaw);
    const reach = opts.wide ? 1.5 : 1;
    const color = w.color;
    const dmg = damage * (opts.ultimate ? 2 : 1);
    this.shake(opts.ultimate ? 0.6 : 0.25);
    switch (w.kind) {
      case 'shot': {
        const count = (w.count ?? 1) + (opts.wide ? 2 : 0);
        const spread = (((w.spreadDeg ?? 0) + (opts.wide ? 12 : 0)) * Math.PI) / 180;
        const each = count > 1 ? (dmg * 1.6) / count : dmg;
        this.muzzle(color, 3.5);
        for (let i = 0; i < count; i++) {
          const a = count === 1 ? 0 : -spread / 2 + (spread * i) / (count - 1);
          this.bullet(p.x, p.z, Math.sin(yaw + a), Math.cos(yaw + a), { damage: each, speed: (w.speed ?? 12) * TILE, range: (w.range ?? 14) * TILE * reach, pierce: w.pierce === Infinity ? 99 : w.pierce ?? 0, homing: w.homing ?? 0, explode: w.explode ? (w.explode + 0.5) * TILE : 0, big: true }, color, 1.2 * Math.max(1, (w.size ?? 5) / 5));
        }
        break;
      }
      case 'melee': {
        const pattern = w.pattern ?? 'front';
        const r = ((pattern === 'spear' ? 4 : pattern === 'lunge' || pattern === 'dash' ? 3 : pattern === 'spin' ? 2 : 1.6) + (w.reach ?? 0)) * TILE * reach;
        const half = pattern === 'spin' ? Math.PI : pattern === 'arc' ? 1.6 : pattern === 'sweep' ? 1.0 : pattern === 'x' ? Math.PI : 0.45;
        if (pattern === 'dash') {
          const nx = p.x + dx * r;
          const nz = p.z + dz * r;
          for (const t of this.alive()) {
            const along = (t.x - p.x) * dx + (t.z - p.z) * dz;
            const across = Math.abs((t.x - p.x) * dz - (t.z - p.z) * dx);
            if (along > -1 && along < r + 1 && across < 2.4) this.strike(t, dmg, true, color);
          }
          this.beamLine(p.x, p.z, nx, nz, color, 1.4);
          this.ctx.movePlayer(nx, nz);
          break;
        }
        for (const t of this.alive()) {
          const rx = t.x - p.x;
          const rz = t.z - p.z;
          const d = Math.hypot(rx, rz);
          if (d > r + t.size * 0.5) continue;
          const ang = Math.abs(Math.atan2(rx * dz - rz * dx, rx * dx + rz * dz));
          // the X is turned so one of its four arms points at the enemy you're aiming at
          const arm = ang % (Math.PI / 2);
          const onX = pattern === 'x' ? Math.min(arm, Math.PI / 2 - arm) < 0.35 : true;
          if ((ang <= half || d < 1.6) && onX) this.strike(t, dmg, true, color);
        }
        if (pattern === 'x') for (let i = 0; i < 4; i++) {
          const a = yaw + Math.PI / 4 + (i * Math.PI) / 2 - Math.PI / 4;
          this.beamLine(p.x, p.z, p.x + Math.sin(a) * r, p.z + Math.cos(a) * r, color, 0.9, 0.3);
        }
        else if (pattern === 'spear') this.beamLine(p.x, p.z, p.x + dx * r, p.z + dz * r, color, 1.1, 0.3);
        else this.slash(r, Math.min(half, Math.PI), yaw, color);
        break;
      }
      case 'beam': {
        const beams = w.prism ? [0.35, -0.35] : (w.beams ?? 1) === 4 ? [0, Math.PI / 2, Math.PI, -Math.PI / 2] : (w.beams ?? 1) === 3 ? [-0.5, 0, 0.5] : [0];
        const len = 60 * reach;
        for (const a of beams) {
          const bx = Math.sin(yaw + a);
          const bz = Math.cos(yaw + a);
          for (const t of this.alive()) {
            const along = (t.x - p.x) * bx + (t.z - p.z) * bz;
            const across = Math.abs((t.x - p.x) * bz - (t.z - p.z) * bx);
            if (along > 0 && along < len && across < 2.4 + t.size * 0.5) this.strike(t, dmg, true, color);
          }
          this.beamLine(p.x, p.z, p.x + bx * len, p.z + bz * len, color, 1.3, 0.45);
        }
        this.shake(0.35);
        break;
      }
      case 'nova':
      case 'pulse': {
        // a domain: everything inside the dome
        const r = ((w.radius ?? 1) + 1) * TILE * 1.4 * reach;
        this.dome(p.x, p.z, r, color, 0.9);
        this.area(p.x, p.z, r, dmg, color);
        break;
      }
      case 'zone': {
        // a domain that stays where you cast it and hurts every tick
        const r = ((w.radius ?? 1) + 1.5) * TILE * 1.3 * reach;
        const seconds = (w.durationMs ?? 3000) / 1000;
        const cx = p.x;
        const cz = p.z;
        const dome = new THREE.Mesh(geo.dome, solid(color, 0.38));
        const edge = new THREE.Mesh(geo.dome, new THREE.MeshBasicMaterial({ color: lighter(color), wireframe: true, transparent: true, opacity: 0.7 }));
        const floor = new THREE.Mesh(geo.disc, solid(color, 0.45, true));
        floor.rotation.x = -Math.PI / 2;
        floor.position.y = 0.3;
        floor.scale.setScalar(1);
        const g = new THREE.Group();
        g.add(dome, edge, floor);
        g.position.set(cx, this.y(cx, cz), cz);
        g.scale.setScalar(r);
        let tick = 0;
        this.add(g, seconds, (k, dt) => {
          (dome.material as THREE.MeshBasicMaterial).opacity = 0.38 * (1 - k * 0.6);
          g.rotation.y += dt;
          tick -= dt;
          if (tick <= 0) {
            tick = 0.6;
            this.area(cx, cz, r, dmg * 0.5, color);
            this.ring(cx, cz, r, lighter(color), 0.4);
          }
        });
        break;
      }
      case 'wave': {
        const width = (w.width ?? 3) * TILE * reach;
        const range = (w.range ?? 6) * TILE * reach;
        const speed = (w.speed ?? 7) * TILE;
        const hit = new Set<string>();
        const wall = new THREE.Mesh(new THREE.BoxGeometry(width, 2.8, 0.8), solid(color, 0.8));
        const crest = new THREE.Mesh(new THREE.BoxGeometry(width, 0.35, 0.9), solid('#ffffff'));
        crest.position.y = 1.4;
        const g = new THREE.Group();
        g.add(wall, crest);
        const sx = p.x;
        const sz = p.z;
        g.rotation.y = yaw;
        this.add(g, range / speed, (k) => {
          const d = k * range;
          const wx = sx + dx * d;
          const wz = sz + dz * d;
          g.position.set(wx, this.y(wx, wz) + 1.4, wz);
          (wall.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - k * 0.5);
          for (const t of this.alive()) {
            if (hit.has(t.id)) continue;
            const along = (t.x - wx) * dx + (t.z - wz) * dz;
            const across = Math.abs((t.x - wx) * dz - (t.z - wz) * dx);
            if (Math.abs(along) < 1.5 + t.size * 0.5 && across < width / 2) {
              hit.add(t.id);
              this.strike(t, dmg, true, color);
            }
          }
        });
        break;
      }
      case 'eruption': {
        const steps = Math.round((w.range ?? 5) * reach);
        for (let i = 1; i <= steps; i++) {
          this.later(i * 0.07, () => {
            const x = p.x + dx * i * TILE;
            const z = p.z + dz * i * TILE;
            const spike = new THREE.Mesh(geo.spike, solid(color));
            spike.position.set(x, this.y(x, z), z);
            this.add(spike, 0.45, (k) => {
              spike.position.y = this.y(x, z) + Math.sin(Math.min(1, k * 2) * Math.PI) * 1.6;
              spike.scale.setScalar(1.3 - k * 0.6);
            });
            this.ring(x, z, TILE, color, 0.3);
            this.area(x, z, TILE * 0.9, dmg * 0.6, color);
          });
        }
        break;
      }
      case 'meteor':
      case 'vortex': {
        const dist = Math.min(40, (w.range ?? 3) * TILE * 1.5) * reach;
        const tx = p.x + dx * dist;
        const tz = p.z + dz * dist;
        if (w.kind === 'meteor') {
          const r = ((w.explode ?? 1) + 0.5) * TILE * 1.3 * reach;
          const rock = new THREE.Group();
          rock.add(new THREE.Mesh(geo.rock, solid(color)), glow('#fb923c', 7));
          const trail = new THREE.Mesh(geo.tail, solid('#fdba74', 0.7));
          trail.scale.set(3, 10, 3);
          trail.position.y = 5;
          rock.add(trail);
          this.add(rock, 0.6, (k) => rock.position.set(tx + (1 - k) * 12, this.y(tx, tz) + (1 - k) * 30, tz));
          this.ring(tx, tz, r, '#ef4444', 0.6);
          this.later(0.6, () => {
            this.dome(tx, tz, r, color, 0.5);
            this.area(tx, tz, r, dmg, color);
            this.shake(0.6);
          });
        } else {
          const r = ((w.radius ?? 2) + 1) * TILE * reach;
          const seconds = (w.durationMs ?? 2500) / 1000;
          const disc = new THREE.Mesh(geo.disc, solid(color, 0.6, true));
          const swirl = new THREE.Mesh(new THREE.RingGeometry(0.3, 1, 6, 1), new THREE.MeshBasicMaterial({ color: lighter(color), wireframe: true, transparent: true, opacity: 0.9, depthTest: false }));
          const g = new THREE.Group();
          g.add(disc, swirl);
          g.rotation.x = -Math.PI / 2;
          g.position.set(tx, this.y(tx, tz) + 0.3, tz);
          g.scale.setScalar(r);
          let tick = 0;
          this.add(g, seconds, (k, dt) => {
            g.rotation.z += dt * 6;
            (disc.material as THREE.MeshBasicMaterial).opacity = 0.6 * (1 - k);
            tick -= dt;
            if (tick <= 0) {
              tick = 0.4;
              for (const t of this.alive())
                if (Math.hypot(t.x - tx, t.z - tz) < r) {
                  t.pull?.(tx, tz, 1.2);
                  this.strike(t, dmg * 0.35, true, color);
                }
            }
          });
        }
        break;
      }
      case 'mine': {
        const r = ((w.radius ?? 1) + 0.6) * TILE * reach;
        const mx = p.x;
        const mz = p.z;
        const mine = new THREE.Group();
        mine.add(new THREE.Mesh(geo.ball, solid(color)), glow(color, 2.5));
        mine.scale.setScalar(1.6);
        mine.position.set(mx, this.y(mx, mz) + 0.4, mz);
        let gone = false;
        this.add(mine, 8, (k) => {
          if (gone) return;
          mine.visible = Math.floor(k * 40) % 2 === 0;
          if (k >= 1 || this.alive().some((t) => Math.hypot(t.x - mx, t.z - mz) < r)) {
            gone = true;
            mine.visible = false;
            this.dome(mx, mz, r * 1.4, color, 0.4);
            this.area(mx, mz, r * 1.4, dmg, color);
            this.shake(0.4);
          }
        });
        break;
      }
      case 'orbit': {
        const count = (w.count ?? 2) + (opts.wide ? 2 : 0);
        const r = ((w.radius ?? 1) + 1) * TILE;
        const orbs = Array.from({ length: count }, () => {
          const m = new THREE.Group();
          m.add(new THREE.Mesh(geo.ball, solid(color)), glow(color, 2.2));
          m.scale.setScalar(1.8);
          return m;
        });
        const group = new THREE.Group();
        orbs.forEach((o) => group.add(o));
        const cooldown = new Map<string, number>();
        let angle = 0;
        this.add(group, (w.durationMs ?? 3000) / 1000, (_, dt) => {
          angle += dt * 4;
          orbs.forEach((o, i) => {
            const a = angle + (i * Math.PI * 2) / count;
            o.position.set(this.ctx.player.x + Math.cos(a) * r, this.ctx.player.y + 1.4, this.ctx.player.z + Math.sin(a) * r);
            for (const t of this.alive()) {
              if ((cooldown.get(t.id) ?? 0) > performance.now()) continue;
              if (Math.hypot(t.x - o.position.x, t.z - o.position.z) < 1.4 + t.size * 0.5) {
                cooldown.set(t.id, performance.now() + 500);
                this.strike(t, dmg * 0.5, true, color);
              }
            }
          });
        });
        break;
      }
      case 'rockfall': {
        const rock = new THREE.Mesh(geo.rock, new THREE.MeshStandardMaterial({ color, flatShading: true }));
        const hit = new Set<string>();
        const sx = p.x;
        const sz = p.z;
        const range = 70 * reach;
        this.add(rock, range / 50, (k, dt) => {
          const d = k * range;
          const x = sx + dx * d;
          const z = sz + dz * d;
          rock.position.set(x, this.y(x, z) + 1.6, z);
          rock.rotation.x += dt * 12;
          for (const t of this.alive())
            if (!hit.has(t.id) && Math.hypot(t.x - x, t.z - z) < 2.6 + t.size * 0.5) {
              hit.add(t.id);
              this.strike(t, dmg, true, color);
            }
        });
        break;
      }
      case 'blitz':
        this.blitz(dmg, color, (w.chain ?? 3) + (opts.wide ? 2 : 0), reach);
        break;
      case 'barrage': {
        const volley = new Set<string>();
        this.muzzle(color, 4);
        for (let i = 0; i < 16; i++) {
          const a = yaw + (i * Math.PI * 2) / 16;
          this.bullet(p.x, p.z, Math.sin(a), Math.cos(a), { damage: dmg, speed: (w.speed ?? 9) * TILE, range: (w.range ?? 5) * TILE * reach, explode: (w.explode ?? 1) * TILE * 1.3, volley, big: true }, color, 1.6);
        }
        break;
      }
      case 'dimension': {
        // the whole area folds: every enemy within a huge reach
        const r = 90;
        for (const t of this.alive()) {
          if (Math.hypot(t.x - p.x, t.z - p.z) > r) continue;
          this.beamLine(t.x, t.z, p.x, p.z, color, 0.7);
          this.strike(t, dmg, true, color);
        }
        this.ring(p.x, p.z, 40, color, 0.8);
        this.ring(p.x, p.z, 25, '#c084fc', 0.6);
        this.dome(p.x, p.z, 18, color, 0.7);
        this.shake(0.7);
        break;
      }
    }
    if (opts.ultimate) this.ring(p.x, p.z, 26, '#fde047', 0.9);
  }

  // Dash Strike: charge forward, hitting everything in the way once.
  dash(damage: number, color: string, distance: number) {
    const p = this.ctx.player;
    const yaw = this.aim(distance + 4);
    const dx = Math.sin(yaw);
    const dz = Math.cos(yaw);
    const sx = p.x;
    const sz = p.z;
    for (const t of this.alive()) {
      const along = (t.x - sx) * dx + (t.z - sz) * dz;
      const across = Math.abs((t.x - sx) * dz - (t.z - sz) * dx);
      if (along > -1 && along < distance + 1 && across < 2.2 + t.size * 0.5) this.strike(t, damage, true, color);
    }
    this.ctx.movePlayer(sx + dx * distance, sz + dz * distance);
    this.beamLine(sx, sz, p.x, p.z, color, 1.2, 0.4);
    this.ring(p.x, p.z, 4, color, 0.3);
    this.shake(0.3);
  }
  // Shockwave: a blast all round you that throws enemies back.
  shockwave(damage: number, color: string, radius: number) {
    const p = this.ctx.player;
    this.dome(p.x, p.z, radius, color, 0.5);
    this.ring(p.x, p.z, radius * 1.2, lighter(color), 0.6);
    for (const t of this.alive())
      if (Math.hypot(t.x - p.x, t.z - p.z) <= radius + t.size * 0.5) {
        this.strike(t, damage, true, color);
        t.pull?.(p.x, p.z, -3); // pushed away
      }
    this.shake(0.45);
  }

  // A totem planted on the ground for a while (Storm Totem, Healing Totem), with a glow and a ring showing its reach.
  totem(x: number, z: number, color: string, seconds: number, radius: number, each?: (k: number, dt: number) => void) {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 2.6, 8), solid('#57534e'));
    pole.position.y = 1.3;
    const top = new THREE.Mesh(geo.ball, solid(color));
    top.scale.setScalar(1.6);
    top.position.y = 2.8;
    const halo = glow(color, 3.5);
    halo.position.y = 2.8;
    const area = new THREE.Mesh(geo.ring, solid(color, 0.6, true));
    area.rotation.x = -Math.PI / 2;
    area.position.y = 0.3;
    area.scale.setScalar(radius);
    g.add(pole, top, halo, area);
    g.position.set(x, this.y(x, z), z);
    this.add(g, seconds, (k, dt) => {
      top.position.y = 2.8 + Math.sin(k * 40) * 0.15;
      (area.material as THREE.MeshBasicMaterial).opacity = 0.35 + Math.sin(k * 30) * 0.2;
      each?.(k, dt);
    });
  }
  // Storm Totem: fires lightning at the nearest enemy every half second.
  turret(x: number, z: number, damage: number, color: string, seconds: number, reach = 22) {
    let tick = 0;
    this.totem(x, z, color, seconds, reach, (_, dt) => {
      tick -= dt;
      if (tick > 0) return;
      tick = 0.55;
      let best: Target | null = null;
      let bd = reach;
      for (const t of this.alive()) {
        const d = Math.hypot(t.x - x, t.z - z);
        if (d < bd) {
          bd = d;
          best = t;
        }
      }
      if (!best) return;
      this.beamLine(x, z, best.x, best.z, color, 0.5, 0.2, this.y(x, z) + 2.8);
      this.strike(best, damage, true, color);
    });
  }
  // A decoy that monsters chase (the game moves them; this only shows it).
  decoy(x: number, z: number, seconds: number) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.3, 0.5), solid('#f472b6'));
    body.position.y = 0.9;
    const head = new THREE.Mesh(geo.ball, solid('#fde68a'));
    head.scale.setScalar(1.3);
    head.position.y = 1.9;
    const mark = glow('#f472b6', 3);
    mark.position.y = 3;
    g.add(body, head, mark);
    g.position.set(x, this.y(x, z), z);
    this.add(g, seconds, (k) => {
      g.rotation.y = Math.sin(k * 30) * 0.4;
      mark.material.opacity = 0.5 + Math.sin(k * 50) * 0.4;
    });
  }
  // A flash where you leave and where you arrive (Blink Stone, Warp Crystal).
  blinkFx(x1: number, z1: number, x2: number, z2: number, color: string) {
    this.impact(x1, z1, color, true);
    this.impact(x2, z2, color, true);
    this.ring(x2, z2, 6, color, 0.5);
    if (Math.hypot(x2 - x1, z2 - z1) < 60) this.beamLine(x1, z1, x2, z2, color, 0.5, 0.3);
  }

  // Leap to the nearest enemy, then on to the next, hitting each.
  private blitz(damage: number, color: string, chain: number, reach: number) {
    const p = this.ctx.player;
    const struck = new Set<string>();
    let fx = p.x;
    let fz = p.z;
    for (let i = 0; i <= chain; i++) {
      let next: Target | null = null;
      let best = (i === 0 ? 16 : 12) * reach;
      for (const t of this.alive()) {
        if (struck.has(t.id)) continue;
        const d = Math.hypot(t.x - fx, t.z - fz);
        if (d < best) {
          best = d;
          next = t;
        }
      }
      if (!next) break;
      struck.add(next.id);
      this.beamLine(fx, fz, next.x, next.z, color, 0.9);
      this.strike(next, damage, true, color);
      fx = next.x;
      fz = next.z;
    }
    if (struck.size) this.ctx.movePlayer(fx - Math.sin(p.yaw) * 1.5, fz - Math.cos(p.yaw) * 1.5);
    else {
      this.ring(p.x, p.z, TILE * 1.5, color, 0.35);
      this.area(p.x, p.z, TILE * 1.5, damage, color);
    }
  }

  update(dt: number) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      if (s.homing) {
        let best: Target | null = null;
        let bd = 30;
        for (const t of this.alive()) {
          if (s.hit.has(t.id)) continue;
          const d = Math.hypot(t.x - s.x, t.z - s.z);
          if (d < bd) {
            bd = d;
            best = t;
          }
        }
        if (best) {
          const want = Math.atan2(best.x - s.x, best.z - s.z);
          const cur = Math.atan2(s.dx, s.dz);
          let diff = want - cur;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const turn = Math.max(-s.homing * dt, Math.min(s.homing * dt, diff));
          s.dx = Math.sin(cur + turn);
          s.dz = Math.cos(cur + turn);
        }
      }
      const step = s.speed * dt;
      s.x += s.dx * step;
      s.z += s.dz * step;
      s.travelled += step;
      s.obj.position.set(s.x, s.y, s.z);
      s.obj.rotation.y = Math.atan2(s.dx, s.dz);
      let gone = s.travelled >= s.range;
      for (const t of this.alive()) {
        if (s.hit.has(t.id) || Math.hypot(t.x - s.x, t.z - s.z) > 0.9 + t.size * 0.6) continue;
        s.hit.add(t.id);
        if (s.explode) {
          this.boom(s, s.x, s.z);
          gone = true;
          break;
        }
        this.strike(t, s.damage, s.big, s.color);
        if (s.pierce-- <= 0) {
          gone = true;
          break;
        }
      }
      if (gone && s.explode && s.travelled >= s.range) this.boom(s, s.x, s.z);
      if (gone) {
        this.ctx.scene.remove(s.obj);
        this.free(s.obj);
        this.shots.splice(i, 1);
      }
    }
    for (let i = this.timed.length - 1; i >= 0; i--) {
      const e = this.timed[i];
      e.life -= dt;
      e.update(Math.min(1, 1 - e.life / e.max), dt);
      if (e.life <= 0) {
        if (e.obj) {
          this.ctx.scene.remove(e.obj);
          this.free(e.obj);
        }
        this.timed.splice(i, 1);
      }
    }
  }
  private free(obj: THREE.Object3D) {
    obj.traverse((o) => {
      const m = o as THREE.Mesh;
      (m.material as THREE.Material | undefined)?.dispose?.();
      if (m.geometry && !shared.has(m.geometry)) m.geometry.dispose();
    });
  }

  // An exploding shot. A barrage bomb sets off every enemy it catches, once each, a moment later.
  private boom(s: Shot, x: number, z: number) {
    this.dome(x, z, s.explode, s.color, 0.35);
    this.impact(x, z, s.color, true);
    for (const t of this.alive()) {
      if (Math.hypot(t.x - x, t.z - z) > s.explode + t.size * 0.5) continue;
      t.hurt(s.damage, true);
      if (s.volley && !s.volley.has(t.id)) {
        s.volley.add(t.id);
        const tx = t.x;
        const tz = t.z;
        this.later(0.16, () => this.boom({ ...s, volley: s.volley }, tx, tz));
      }
    }
  }

  // how many effects are on screen (for tests)
  get busy() {
    return this.shots.length + this.timed.length;
  }

  dispose() {
    for (const s of this.shots) this.ctx.scene.remove(s.obj);
    for (const e of this.timed) if (e.obj) this.ctx.scene.remove(e.obj);
    this.shots = [];
    this.timed = [];
  }
}

// How long a special takes to recharge in the world, from the weapon's own recharge time.
export const specialCooldown = (w: WeaponDef) => (w.kind === 'dimension' ? 1.2 : Math.min(12, Math.max(1.2, (w.cooldownMs / 1000) * 3)));
// How hard a special hits, from the weapon's own damage (so strong weapons stay strong).
export const specialScale = (w: WeaponDef) => (w.kind === 'dimension' ? 3.2 : Math.min(3, Math.max(0.5, w.damage / 2)));
