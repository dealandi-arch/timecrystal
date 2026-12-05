import * as THREE from 'three';
import type { WeaponDef } from '../rpg/weapons';

// Attacks in the world work like each hero's weapon in the normal game: Gamer sprays a wide fan of bullets, Genesis
// opens a domain, Chronomancer fires a lance, Parkster leaps from enemy to enemy, Avcooon folds space... One tile of
// the normal game is TILE units here.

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
}
export interface SpecialOptions {
  wide?: boolean; // the Wide Reach art
  ultimate?: boolean; // the Ultimate art
}

interface Shot {
  mesh: THREE.Mesh;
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
  ball: new THREE.SphereGeometry(0.35, 10, 8),
  ring: new THREE.RingGeometry(0.88, 1, 48),
  dome: new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2),
  disc: new THREE.CircleGeometry(1, 40),
  beam: new THREE.CylinderGeometry(0.28, 0.28, 1, 8, 1, true),
  spike: new THREE.ConeGeometry(0.7, 2.6, 6),
  rock: new THREE.DodecahedronGeometry(1.6, 0),
};
const basic = (color: string, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, side: THREE.DoubleSide, depthWrite: opacity >= 1, blending: opacity < 1 ? THREE.AdditiveBlending : THREE.NormalBlending });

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
    this.timed.push({ life: seconds, max: seconds, update: (k) => {
      if (k >= 1 && !done) {
        done = true;
        run();
      }
    } });
  }
  private y(x: number, z: number) {
    return Math.max(this.ctx.ground(x, z), -0.6);
  }
  private alive() {
    return this.ctx.targets().filter((t) => t.alive());
  }
  // everything inside a circle
  private area(x: number, z: number, radius: number, damage: number, big = true) {
    for (const t of this.alive()) if (Math.hypot(t.x - x, t.z - z) <= radius + t.size * 0.5) t.hurt(damage, big);
  }
  ring(x: number, z: number, radius: number, color: string, seconds = 0.5) {
    const m = new THREE.Mesh(geo.ring, basic(color, 0.9));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, this.y(x, z) + 0.3, z);
    this.add(m, seconds, (k) => {
      m.scale.setScalar(Math.max(0.05, radius * (0.3 + 0.7 * k)));
      (m.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k);
    });
  }
  private dome(x: number, z: number, radius: number, color: string, seconds: number) {
    const m = new THREE.Mesh(geo.dome, basic(color, 0.35));
    m.position.set(x, this.y(x, z), z);
    this.add(m, seconds, (k) => {
      m.scale.setScalar(Math.max(0.05, radius * Math.min(1, k * 4)));
      (m.material as THREE.MeshBasicMaterial).opacity = 0.35 * (1 - k * k);
    });
  }
  private beamLine(x1: number, z1: number, x2: number, z2: number, color: string, width = 1) {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const m = new THREE.Mesh(geo.beam, basic(color, 0.9));
    m.scale.set(width, len, width);
    m.position.set((x1 + x2) / 2, this.ctx.player.y + 1.5, (z1 + z2) / 2);
    m.rotation.set(Math.PI / 2, 0, -Math.atan2(z2 - z1, x2 - x1) + Math.PI / 2);
    m.rotation.order = 'YXZ';
    m.rotation.set(Math.PI / 2, Math.atan2(x2 - x1, z2 - z1), 0);
    this.add(m, 0.25, (k) => ((m.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k)));
  }
  private bullet(x: number, z: number, dx: number, dz: number, s: Partial<Shot> & { damage: number }, color: string, size = 1) {
    const mesh = new THREE.Mesh(geo.ball, basic(color));
    mesh.scale.setScalar(size);
    const y = this.ctx.player.y + 1.6;
    mesh.position.set(x, y, z);
    this.ctx.scene.add(mesh);
    this.shots.push({ mesh, x, y, z, dx, dz, speed: 30, range: 40, travelled: 0, pierce: 0, homing: 0, explode: 0, hit: new Set(), big: false, ...s });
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
    for (const a of angles) this.bullet(p.x, p.z, Math.sin(yaw + a), Math.cos(yaw + a), { damage, speed: 34, range: 34 }, color, 0.8);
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
    switch (w.kind) {
      case 'shot': {
        const count = (w.count ?? 1) + (opts.wide ? 2 : 0);
        const spread = (((w.spreadDeg ?? 0) + (opts.wide ? 12 : 0)) * Math.PI) / 180;
        const each = count > 1 ? (dmg * 1.6) / count : dmg;
        for (let i = 0; i < count; i++) {
          const a = count === 1 ? 0 : -spread / 2 + (spread * i) / (count - 1);
          this.bullet(p.x, p.z, Math.sin(yaw + a), Math.cos(yaw + a), { damage: each, speed: (w.speed ?? 12) * TILE, range: (w.range ?? 14) * TILE * reach, pierce: w.pierce === Infinity ? 99 : w.pierce ?? 0, homing: w.homing ?? 0, explode: w.explode ? (w.explode + 0.5) * TILE : 0, big: true }, color, (w.size ?? 5) / 5);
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
            if (along > -1 && along < r + 1 && across < 2.4) t.hurt(dmg, true);
          }
          this.beamLine(p.x, p.z, nx, nz, color, 2.2);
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
          if ((ang <= half || d < 1.6) && onX) t.hurt(dmg, true);
        }
        const fan = new THREE.Mesh(new THREE.CircleGeometry(r, 32, -half, half * 2), basic(color, 0.55));
        fan.rotation.set(-Math.PI / 2, 0, yaw - Math.PI / 2);
        fan.position.set(p.x, p.y + 0.6, p.z);
        this.add(fan, 0.25, (k) => ((fan.material as THREE.MeshBasicMaterial).opacity = 0.55 * (1 - k)));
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
            if (along > 0 && along < len && across < 2.4 + t.size * 0.5) t.hurt(dmg, true);
          }
          this.beamLine(p.x, p.z, p.x + bx * len, p.z + bz * len, color, 1.6);
        }
        break;
      }
      case 'nova':
      case 'pulse': {
        // a domain: everything inside the dome
        const r = ((w.radius ?? 1) + 1) * TILE * 1.4 * reach;
        this.dome(p.x, p.z, r, color, 0.9);
        this.ring(p.x, p.z, r, color, 0.6);
        this.area(p.x, p.z, r, dmg);
        break;
      }
      case 'zone': {
        // a domain that stays where you cast it and hurts every tick
        const r = ((w.radius ?? 1) + 1.5) * TILE * 1.3 * reach;
        const seconds = (w.durationMs ?? 3000) / 1000;
        const cx = p.x;
        const cz = p.z;
        const dome = new THREE.Mesh(geo.dome, basic(color, 0.28));
        dome.position.set(cx, this.y(cx, cz), cz);
        dome.scale.setScalar(r);
        let tick = 0;
        this.add(dome, seconds, (k, dt) => {
          (dome.material as THREE.MeshBasicMaterial).opacity = 0.28 * (1 - k * 0.6);
          dome.rotation.y += dt;
          tick -= dt;
          if (tick <= 0) {
            tick = 0.6;
            this.area(cx, cz, r, dmg * 0.5);
          }
        });
        break;
      }
      case 'wave': {
        const width = (w.width ?? 3) * TILE * reach;
        const range = (w.range ?? 6) * TILE * reach;
        const speed = (w.speed ?? 7) * TILE;
        const hit = new Set<string>();
        const wall = new THREE.Mesh(new THREE.BoxGeometry(width, 2.4, 0.6), basic(color, 0.6));
        const sx = p.x;
        const sz = p.z;
        wall.rotation.y = yaw;
        this.add(wall, range / speed, (k) => {
          const d = k * range;
          const wx = sx + dx * d;
          const wz = sz + dz * d;
          wall.position.set(wx, this.y(wx, wz) + 1.2, wz);
          (wall.material as THREE.MeshBasicMaterial).opacity = 0.6 * (1 - k * 0.5);
          for (const t of this.alive()) {
            if (hit.has(t.id)) continue;
            const along = (t.x - wx) * dx + (t.z - wz) * dz;
            const across = Math.abs((t.x - wx) * dz - (t.z - wz) * dx);
            if (Math.abs(along) < 1.5 + t.size * 0.5 && across < width / 2) {
              hit.add(t.id);
              t.hurt(dmg, true);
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
            const spike = new THREE.Mesh(geo.spike, basic(color));
            spike.position.set(x, this.y(x, z), z);
            this.add(spike, 0.45, (k) => {
              spike.position.y = this.y(x, z) + Math.sin(Math.min(1, k * 2) * Math.PI) * 1.3;
              spike.scale.setScalar(1 - k * 0.5);
            });
            this.area(x, z, TILE * 0.9, dmg * 0.6);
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
          const rock = new THREE.Mesh(geo.rock, basic(color));
          this.add(rock, 0.6, (k) => rock.position.set(tx + (1 - k) * 12, this.y(tx, tz) + (1 - k) * 30, tz));
          this.ring(tx, tz, r, '#ef4444', 0.6);
          this.later(0.6, () => {
            this.dome(tx, tz, r, color, 0.5);
            this.area(tx, tz, r, dmg);
          });
        } else {
          const r = ((w.radius ?? 2) + 1) * TILE * reach;
          const seconds = (w.durationMs ?? 2500) / 1000;
          const disc = new THREE.Mesh(geo.disc, basic(color, 0.4));
          disc.rotation.x = -Math.PI / 2;
          disc.position.set(tx, this.y(tx, tz) + 0.3, tz);
          disc.scale.setScalar(r);
          let tick = 0;
          this.add(disc, seconds, (k, dt) => {
            disc.rotation.z += dt * 6;
            (disc.material as THREE.MeshBasicMaterial).opacity = 0.4 * (1 - k);
            tick -= dt;
            if (tick <= 0) {
              tick = 0.4;
              for (const t of this.alive()) if (Math.hypot(t.x - tx, t.z - tz) < r) {
                t.pull?.(tx, tz, 1.2);
                t.hurt(dmg * 0.35, true);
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
        const mine = new THREE.Mesh(geo.ball, basic(color));
        mine.scale.setScalar(1.4);
        mine.position.set(mx, this.y(mx, mz) + 0.4, mz);
        let gone = false;
        this.add(mine, 8, (k) => {
          if (gone) return;
          mine.visible = Math.floor(k * 40) % 2 === 0;
          if (k >= 1 || this.alive().some((t) => Math.hypot(t.x - mx, t.z - mz) < r)) {
            gone = true;
            mine.visible = false;
            this.dome(mx, mz, r * 1.4, color, 0.4);
            this.area(mx, mz, r * 1.4, dmg);
          }
        });
        break;
      }
      case 'orbit': {
        const count = (w.count ?? 2) + (opts.wide ? 2 : 0);
        const r = ((w.radius ?? 1) + 1) * TILE;
        const orbs = Array.from({ length: count }, () => {
          const m = new THREE.Mesh(geo.ball, basic(color));
          m.scale.setScalar(1.6);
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
                t.hurt(dmg * 0.5, true);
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
          for (const t of this.alive()) if (!hit.has(t.id) && Math.hypot(t.x - x, t.z - z) < 2.6 + t.size * 0.5) {
            hit.add(t.id);
            t.hurt(dmg, true);
          }
        });
        break;
      }
      case 'blitz':
        this.blitz(dmg, color, (w.chain ?? 3) + (opts.wide ? 2 : 0), reach);
        break;
      case 'barrage': {
        const volley = new Set<string>();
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
          this.beamLine(t.x, t.z, p.x, p.z, color, 0.8);
          t.hurt(dmg, true);
        }
        this.ring(p.x, p.z, 40, color, 0.8);
        this.ring(p.x, p.z, 25, '#c084fc', 0.6);
        this.dome(p.x, p.z, 18, color, 0.7);
        break;
      }
    }
    if (opts.ultimate) this.ring(p.x, p.z, 26, '#fde047', 0.9);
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
      this.beamLine(fx, fz, next.x, next.z, color, 1.4);
      next.hurt(damage, true);
      fx = next.x;
      fz = next.z;
    }
    if (struck.size) this.ctx.movePlayer(fx - Math.sin(p.yaw) * 1.5, fz - Math.cos(p.yaw) * 1.5);
    else this.area(p.x, p.z, TILE * 1.5, damage);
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
      s.mesh.position.set(s.x, s.y, s.z);
      let gone = s.travelled >= s.range;
      for (const t of this.alive()) {
        if (s.hit.has(t.id) || Math.hypot(t.x - s.x, t.z - s.z) > 0.9 + t.size * 0.6) continue;
        s.hit.add(t.id);
        if (s.explode) {
          this.boom(s, s.x, s.z);
          gone = true;
          break;
        }
        t.hurt(s.damage, s.big);
        if (s.pierce-- <= 0) {
          gone = true;
          break;
        }
      }
      if (gone && s.explode && s.travelled >= s.range) this.boom(s, s.x, s.z);
      if (gone) {
        this.ctx.scene.remove(s.mesh);
        (s.mesh.material as THREE.Material).dispose();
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
          e.obj.traverse((o) => {
            const m = o as THREE.Mesh;
            const mat = m.material as THREE.Material | undefined;
            mat?.dispose?.();
            if (m.geometry && !Object.values(geo).includes(m.geometry as never)) m.geometry.dispose();
          });
        }
        this.timed.splice(i, 1);
      }
    }
  }

  // An exploding shot. A barrage bomb sets off every enemy it catches, once each, a moment later.
  private boom(s: Shot, x: number, z: number) {
    this.dome(x, z, s.explode, s.mesh.material instanceof THREE.MeshBasicMaterial ? `#${s.mesh.material.color.getHexString()}` : '#fb923c', 0.35);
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

  dispose() {
    for (const s of this.shots) this.ctx.scene.remove(s.mesh);
    for (const e of this.timed) if (e.obj) this.ctx.scene.remove(e.obj);
    this.shots = [];
    this.timed = [];
  }
}

// How long a special takes to recharge in the world, from the weapon's own recharge time.
export const specialCooldown = (w: WeaponDef) => (w.kind === 'dimension' ? 1.2 : Math.min(12, Math.max(1.2, (w.cooldownMs / 1000) * 3)));
// How hard a special hits, from the weapon's own damage (so strong weapons stay strong).
export const specialScale = (w: WeaponDef) => (w.kind === 'dimension' ? 3.2 : Math.min(3, Math.max(0.5, w.damage / 2)));
