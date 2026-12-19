'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { CHARACTERS, getCharacterLook, getSpriteCanvas } from '../rpg/pixelArt';
import {
  AIM_ASSIST_RAD,
  ARENA_D,
  ARENA_W,
  BULLET_LIFE_S,
  BULLET_SPEED,
  FIGHT_MS,
  GRAVITY,
  HIT_R_ATTACKER,
  HIT_R_VICTIM,
  JUMP_SPEED,
  MAX_HITS_SENT,
  MAX_SHOTS_SENT,
  PLAYER_H,
  PLAYER_R,
  SHOT_FAN_RAD,
  SPAWN,
  STEP_UP,
  type ArenaShot,
  pointBlocked,
  surfaceHeightAt,
  walkBlocked,
} from './arenaConfig';
import { buildArena } from './arenaScenery';
import AttackCutscene from '../rpg/AttackCutscene';
import { GRAPHIC_HEROES } from '../rpg/spectacle';
import { loadSettings } from '../rpg/settings';
import FixedStick from '../FixedStick';
import { type AbilityStats, abilityOf, fightStatsOf, simulateHp } from './fightHeroes';

const SEND_EVERY_MS = 110;

interface Props {
  matchId: number;
  side: 'a' | 'b';
  heroId: string;
  opponentName: string;
  view: '2d' | '3d';
  onMatch: (match: any) => void; // eslint-disable-line @typescript-eslint/no-explicit-any
}

interface Bullet {
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  dz: number;
  age: number;
  life: number;
  speed: number;
  mine: boolean;
  ability: boolean;
  homing: number;
  pierce: number;
  freezeMs: number;
  spent: boolean;
  bomb: { hits: number; ab: AbilityStats } | null; // a barrage bomb; all 16 share the count of hits
  mesh: THREE.Mesh;
}

interface Fx {
  obj: THREE.Object3D;
  born: number;
  life: number;
  update?: (k: number) => void;
}

interface Body {
  x: number;
  z: number;
  y: number; // feet
}

function heroTexture(id: string): THREE.Texture {
  const hero = CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
  const look = getCharacterLook(hero, 'human');
  const tex = new THREE.CanvasTexture(getSpriteCanvas(`fight:${hero.id}`, look.sprite, look.palette, 8));
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// A fighter standing in the arena: the hero's sprite, a shadow, and a name + health bar above their head.
// (Seen from above in the 2D view, the bar sits above the sprite on screen and shows how high they are.)
function makeFighter(heroId: string, name: string, color: string, topDown: boolean) {
  const group = new THREE.Group();
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: heroTexture(heroId), transparent: true }));
  sprite.scale.set(topDown ? 2.4 : 2.7, topDown ? 2.4 : 2.7, 1);
  sprite.position.y = 1.35;
  group.add(sprite);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.85, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35 }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.05;
  group.add(shadow);
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 48;
  const barTex = new THREE.CanvasTexture(canvas);
  const bar = new THREE.Sprite(new THREE.SpriteMaterial({ map: barTex, transparent: true, depthTest: false }));
  bar.scale.set(3.6, 0.9, 1);
  bar.position.y = 3.3;
  if (topDown) bar.position.set(0, 3.3, -2.1);
  group.add(bar);
  let lastKey = '';
  function setBar(hp: number, max: number, height = 0) {
    const key = `${Math.round(hp)}/${max}/${topDown ? Math.round(height) : 0}`;
    if (key === lastKey) return;
    lastKey = key;
    const c = canvas.getContext('2d');
    if (!c) return;
    c.clearRect(0, 0, 192, 48);
    c.font = 'bold 20px sans-serif';
    c.textAlign = 'center';
    c.fillStyle = '#fff';
    c.strokeStyle = 'rgba(0,0,0,0.8)';
    c.lineWidth = 4;
    const label = topDown && height > 0.6 ? `${name} ▲${Math.round(height)}` : name;
    c.strokeText(label, 96, 18);
    c.fillText(label, 96, 18);
    c.fillStyle = 'rgba(0,0,0,0.65)';
    c.fillRect(8, 26, 176, 16);
    const frac = Math.max(0, Math.min(1, hp / max));
    c.fillStyle = frac > 0.5 ? '#4ade80' : frac > 0.25 ? '#facc15' : '#f87171';
    c.fillRect(10, 28, 172 * frac, 12);
    c.strokeStyle = color;
    c.lineWidth = 2;
    c.strokeRect(8, 26, 176, 16);
    barTex.needsUpdate = true;
  }
  return { group, setBar };
}

// A live fight on the Crystal Plaza. 3D: third-person camera, mouse look (click the screen to capture the mouse), WASD to move,
// Space to jump, left click or F to fire where the crosshair points, E or right click for your hero's ability.
// 2D: a top-down view that follows you; the mouse aims, everything else is the same. Climb the ramps to the towers and
// snipe from the high ground. Health comes back a few seconds after the last hit.
export default function FightGame3D({ matchId, side, heroId, opponentName, view, onMatch }: Props) {
  const [cast, setCast] = useState<{ id: number; hero: string; damage: number } | null>(null); // a graphic character's special, shown as a short cinematic
  const holderRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const touch = useRef({ moveX: 0, moveY: 0, fire: false, ability: false, jump: false, dash: false });
  const onMatchRef = useRef(onMatch);
  onMatchRef.current = onMatch;
  const view2d = view === '2d';
  const me0 = fightStatsOf(heroId);
  const ability0 = abilityOf(heroId);
  const [hud, setHud] = useState({ hp: me0?.hp ?? 100, hpMax: me0?.hp ?? 100, oppHp: 100, oppMax: 100, count: 99, left: Math.round(FIGHT_MS / 1000), over: false, cd: 0, high: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    const holder = holderRef.current;
    const myStats = fightStatsOf(heroId);
    const myAbility = abilityOf(heroId);
    if (!canvas || !holder || !myStats || !myAbility) return;

    // ----- scene -----
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(view2d ? 0x0b1226 : 0x93c5fd);
    if (!view2d) scene.fog = new THREE.Fog(0xdbeafe, 130, 460);
    const camera: THREE.PerspectiveCamera | THREE.OrthographicCamera = view2d ? new THREE.OrthographicCamera(-20, 20, 12, -12, 0.1, 400) : new THREE.PerspectiveCamera(72, 16 / 9, 0.1, 900);
    scene.add(new THREE.HemisphereLight(0xdbeafe, 0x334155, 1.25));
    const sun = new THREE.DirectionalLight(0xffffff, 1.1);
    sun.position.set(-30, 60, -20);
    scene.add(sun);
    const scenery = buildArena(scene, view2d);

    function fitCamera(aspect: number) {
      if (view2d) {
        const o = camera as THREE.OrthographicCamera;
        const halfH = 17;
        o.left = -halfH * aspect;
        o.right = halfH * aspect;
        o.top = halfH;
        o.bottom = -halfH;
        o.updateProjectionMatrix();
      } else {
        (camera as THREE.PerspectiveCamera).aspect = aspect;
        camera.updateProjectionMatrix();
      }
    }

    const bulletGeo = new THREE.SphereGeometry(0.24, 10, 10);
    const mineMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });
    const theirMat = new THREE.MeshBasicMaterial({ color: 0xfb923c });

    const spawn = SPAWN[side];
    const me = { x: spawn.x, z: spawn.z, y: surfaceHeightAt(spawn.x, spawn.z), vy: 0, grounded: true };
    let yaw = spawn.yaw;
    let pitch = 0.08;
    const self = makeFighter(heroId, 'You', '#22d3ee', view2d);
    scene.add(self.group);
    let opp: (Body & { yaw: number; hero: string }) | null = null;
    let oppTarget: Body | null = null;
    let oppFighter: ReturnType<typeof makeFighter> | null = null;
    let oppStats: ReturnType<typeof fightStatsOf> = null;
    let oppAbility: AbilityStats | null = null;
    let oppHp = { hp: 100, max: 100 };

    const bullets: Bullet[] = [];
    const fx: Fx[] = [];
    const myShots: ArenaShot[] = [];
    const myHits: number[] = [];
    const myAbilityHits: number[] = [];
    let landed = 0;
    let abilityLanded = 0;
    let shotN = 0;
    let lastOppShot = -1;
    let startLocal: number | null = null;
    let finished = false;
    let dead = false;
    let sending = false;
    let lastSend = 0;
    let lastFire = 0;
    let abilityReadyAt = 0;
    let slowUntil = 0;
    let shown = { hp: myStats.hp, hpMax: myStats.hp, oppHp: 100, oppMax: 100, count: 99, left: Math.round(FIGHT_MS / 1000), over: false, cd: 0, high: 0 };

    // ----- 2D aiming: the mouse points on the floor under the cursor -----
    const aim2d = { x: spawn.x + Math.sin(spawn.yaw) * 8, z: spawn.z + Math.cos(spawn.yaw) * 8 };
    const mouseClient = { x: 0, y: 0, set: false };
    const raycaster = new THREE.Raycaster();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hitPoint = new THREE.Vector3();
    function aimFromClient(cx: number, cy: number) {
      const rect = canvas!.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      raycaster.setFromCamera(new THREE.Vector2(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1), camera);
      if (raycaster.ray.intersectPlane(groundPlane, hitPoint)) {
        aim2d.x = hitPoint.x;
        aim2d.z = hitPoint.z;
      }
    }

    // ----- input -----
    const keys = new Set<string>();
    let mouseFire = false;
    let abilityQueued = false;
    let jumpQueued = false;
    let dashQueued = false;
    let touchJumpWas = false;
    let airJumps = 0; // extra jumps used since leaving the ground (parkour: one)
    let dashUntil = 0;
    let dashReadyAt = 0;
    const dashDir = { x: 0, z: 1 };
    const kd = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (k === 'e' && !keys.has('e')) abilityQueued = true;
      if (k === 'q' && !keys.has('q')) dashQueued = true;
      if ((k === ' ' || k === 'k') && !keys.has(k)) jumpQueued = true;
      keys.add(k);
    };
    const ku = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
    const mm = (e: MouseEvent) => {
      if (view2d) {
        mouseClient.x = e.clientX;
        mouseClient.y = e.clientY;
        mouseClient.set = true;
        return;
      }
      if (document.pointerLockElement !== canvas) return;
      yaw -= e.movementX * 0.0025;
      pitch = Math.max(-0.45, Math.min(0.7, pitch - e.movementY * 0.002));
    };
    const md = (e: MouseEvent) => {
      if (!view2d && document.pointerLockElement !== canvas) canvas.requestPointerLock?.();
      if (view2d) {
        mouseClient.x = e.clientX;
        mouseClient.y = e.clientY;
        mouseClient.set = true;
      }
      if (e.button === 0) mouseFire = true;
      if (e.button === 2) abilityQueued = true;
    };
    const mu = (e: MouseEvent) => {
      if (e.button === 0) mouseFire = false;
    };
    const noMenu = (e: Event) => e.preventDefault();
    const touchLook = (e: Event) => {
      const d = (e as CustomEvent<{ dx: number; dy: number }>).detail;
      yaw -= d.dx * 0.006;
      pitch = Math.max(-0.45, Math.min(0.7, pitch - d.dy * 0.004));
    };
    const touchAim = (e: Event) => {
      const d = (e as CustomEvent<{ x: number; y: number }>).detail;
      mouseClient.x = d.x;
      mouseClient.y = d.y;
      mouseClient.set = true;
    };
    window.addEventListener('fight-look', touchLook);
    window.addEventListener('fight-aim', touchAim);
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    document.addEventListener('mousemove', mm);
    canvas.addEventListener('mousedown', md);
    canvas.addEventListener('contextmenu', noMenu);
    window.addEventListener('mouseup', mu);

    // ----- effects -----
    function addFx(obj: THREE.Object3D, life: number, update?: (k: number) => void) {
      scene.add(obj);
      fx.push({ obj, born: performance.now(), life, update });
    }
    function disposeObj(obj: THREE.Object3D) {
      obj.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
        const mat = m.material as THREE.Material | undefined;
        mat?.dispose?.();
      });
    }
    function flatMaterial(color: string, opacity: number) {
      return new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false });
    }
    function ringFx(x: number, y: number, z: number, radius: number, color: string, life: number, grow: boolean) {
      const mesh = new THREE.Mesh(new THREE.RingGeometry(radius * 0.92, radius, 40), flatMaterial(color, 0.7));
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, y + 0.12, z);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(radius, 40), flatMaterial(color, 0.2));
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(x, y + 0.1, z);
      const group = new THREE.Group();
      group.add(mesh, disc);
      addFx(group, life, (k) => {
        group.scale.set(grow ? 0.25 + 0.75 * k : 1, 1, grow ? 0.25 + 0.75 * k : 1);
        (mesh.material as THREE.MeshBasicMaterial).opacity = grow ? 0.7 : 0.35 + 0.5 * k;
      });
    }
    function sectorFx(x: number, y: number, z: number, dx: number, dz: number, reach: number, circle: boolean, color: string) {
      const arc = circle ? Math.PI * 2 : (Math.PI * 2) / 3;
      const geo = new THREE.CircleGeometry(reach, 24, circle ? 0 : -arc / 2, arc);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, flatMaterial(color, 0.55));
      mesh.position.set(x, y + 0.9, z);
      mesh.rotation.y = -Math.atan2(dz, dx);
      addFx(mesh, 220, (k) => ((mesh.material as THREE.MeshBasicMaterial).opacity = 0.55 * (1 - k)));
    }
    function beamFx(x: number, y: number, z: number, ex: number, ey: number, ez: number, color: string) {
      const len = Math.hypot(ex - x, ey - y, ez - z);
      const geo = new THREE.CylinderGeometry(0.16, 0.16, len, 8);
      geo.rotateX(Math.PI / 2);
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }));
      mesh.position.set((x + ex) / 2, (y + ey) / 2, (z + ez) / 2);
      mesh.lookAt(ex, ey, ez);
      addFx(mesh, 200, (k) => ((mesh.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k)));
    }

    // ----- hits -----
    function registerHit(mine: boolean, byAbility: boolean, freezeMs: number) {
      if (mine) {
        if (byAbility) abilityLanded++;
        else landed++;
      } else if (startLocal !== null) {
        const t = Math.round(Date.now() - startLocal);
        if (byAbility && myAbilityHits.length < MAX_HITS_SENT) myAbilityHits.push(t);
        else if (!byAbility && myHits.length < MAX_HITS_SENT) myHits.push(t);
        if (freezeMs > 0) slowUntil = performance.now() + freezeMs;
      }
    }
    const targetOf = (mine: boolean): Body | null => (mine ? opp : me);
    const hitRadius = (mine: boolean) => (mine ? HIT_R_ATTACKER : HIT_R_VICTIM);

    // Works out one attack (mine, or the opponent's seen on my screen). Shots fly; everything else goes off at once or after a delay.
    function resolveAttack(s: ArenaShot, mine: boolean, ab: AbilityStats | null, age = 0) {
      const kind = s.k ?? 's';
      // A graphic character's special plays its cinematic (one at a time).
      if (s.ab && ab) {
        const who = mine ? heroId : opp?.hero;
        if (who && GRAPHIC_HEROES[who] && loadSettings().animations) setCast((c) => c ?? { id: Date.now(), hero: who, damage: ab.damage });
      }
      const color = mine ? ab?.color ?? '#67e8f9' : ab?.color ?? '#fb923c';
      if (kind === 's') {
        const isAb = !!s.ab && !!ab;
        // A barrage is sent as one shot; both screens fan it out into the same 16 bombs.
        const volley = isAb && ab!.kind === 'barrage' ? { hits: 0, ab: ab! } : null;
        if (volley) {
          const base = Math.atan2(s.dz, s.dx);
          for (let i = 0; i < ab!.count; i++) {
            const angle = base + (i * Math.PI * 2) / ab!.count;
            const mesh = new THREE.Mesh(bulletGeo, new THREE.MeshBasicMaterial({ color }));
            mesh.position.set(s.x, s.y, s.z);
            mesh.scale.setScalar(2);
            scene.add(mesh);
            bullets.push({ x: s.x, y: s.y, z: s.z, dx: Math.cos(angle), dy: 0, dz: Math.sin(angle), age, life: ab!.life, speed: ab!.speed, mine, ability: true, homing: 0, pierce: 0, freezeMs: 0, spent: false, bomb: volley, mesh });
          }
          return;
        }
        const mesh = new THREE.Mesh(bulletGeo, isAb ? new THREE.MeshBasicMaterial({ color }) : mine ? mineMat : theirMat);
        mesh.position.set(s.x, s.y, s.z);
        if (isAb) mesh.scale.setScalar(1.3);
        scene.add(mesh);
        bullets.push({
          x: s.x, y: s.y, z: s.z, dx: s.dx, dy: s.dy, dz: s.dz, age,
          life: isAb ? ab!.life : BULLET_LIFE_S,
          speed: isAb ? ab!.speed : BULLET_SPEED,
          mine,
          ability: isAb,
          homing: isAb ? ab!.homing : 0,
          pierce: isAb ? ab!.pierce : 0,
          freezeMs: isAb ? ab!.freezeMs : 0,
          spent: false,
          bomb: null,
          mesh,
        });
        return;
      }
      if (kind === 'm' && !s.ab) {
        // A kick (a normal attack for heroes who don't shoot).
        const reach = (mine ? myStats : oppStats)?.melee?.reach ?? 0;
        if (!reach) return;
        sectorFx(s.x, s.y, s.z, s.dx, s.dz, reach, false, '#fb923c');
        const t = targetOf(mine);
        if (!t || Math.abs(t.y - s.y) > 3.2) return;
        const rx = t.x - s.x;
        const rz = t.z - s.z;
        const dist = Math.hypot(rx, rz);
        const along = (rx * s.dx + rz * s.dz) / (Math.hypot(s.dx, s.dz) || 1);
        if (dist < reach + hitRadius(mine) * 0.5 && (dist < 1.4 || Math.acos(Math.min(1, Math.max(-1, along / (dist || 1)))) < Math.PI / 2.5)) registerHit(mine, false, 0);
        return;
      }
      if (!ab) return;
      const target = targetOf(mine);
      if (kind === 'm') {
        sectorFx(s.x, s.y, s.z, s.dx, s.dz, ab.reach, ab.circle, color);
        if (!target || Math.abs(target.y - s.y) > 3.2) return;
        const rx = target.x - s.x;
        const rz = target.z - s.z;
        const dist = Math.hypot(rx, rz);
        const hl = Math.hypot(s.dx, s.dz) || 1;
        const along = (rx * s.dx + rz * s.dz) / hl;
        const across = Math.abs(rx * s.dz - rz * s.dx) / hl;
        const inFront = ab.dash ? along > 0 && along < ab.reach && across < 1.8 : dist < ab.reach + hitRadius(mine) * 0.4 && along > -0.3 && Math.acos(Math.min(1, Math.max(-1, along / (dist || 1)))) < Math.PI / 3;
        if (ab.circle ? dist < ab.reach + 0.6 : inFront) registerHit(mine, true, ab.freezeMs);
      } else if (kind === 'b') {
        // Step along the line until something solid; hit if the target is close to it.
        let ex = s.x;
        let ey = s.y;
        let ez = s.z;
        let hit = false;
        for (let d = 0.5; d <= ab.reach; d += 0.5) {
          ex = s.x + s.dx * d;
          ey = s.y + s.dy * d;
          ez = s.z + s.dz * d;
          if (pointBlocked(ex, ey, ez)) break;
          if (target && ey > target.y - 0.2 && ey < target.y + PLAYER_H && Math.hypot(ex - target.x, ez - target.z) < hitRadius(mine) * 0.9) {
            hit = true;
            break;
          }
        }
        beamFx(s.x, s.y, s.z, ex, ey, ez, color);
        if (hit) registerHit(mine, true, ab.freezeMs);
      } else {
        // An area: marked now, goes off after the delay (bursts go off almost at once).
        const delay = Math.max(120, ab.delayMs);
        ringFx(s.x, s.y, s.z, ab.radius, color, delay, true);
        window.setTimeout(() => {
          if (finished) return;
          const t = targetOf(mine);
          ringFx(s.x, s.y, s.z, ab.radius, color, 260, false);
          // Dimension reaches everywhere, at any height.
          const reached = ab.kind === 'dimension' || (!!t && Math.abs(t.y - s.y) < 3.6 && Math.hypot(t.x - s.x, t.z - s.z) < ab.radius + (mine ? 0.5 : 0));
          if (t && reached) registerHit(mine, true, ab.freezeMs);
        }, delay);
      }
    }

    // A barrage bomb goes off, then sets off two more blasts further along the way it was flying.
    function bombChain(b: { x: number; y: number; z: number; dx: number; dz: number; mine: boolean }, volley: { hits: number; ab: AbilityStats }) {
      const { x, y, z, dx, dz, mine } = b;
      const ab = volley.ab;
      for (let link = 0; link < 3; link++) {
        window.setTimeout(() => {
          if (finished) return;
          const px = x + dx * link * 3;
          const pz = z + dz * link * 3;
          if (px < 0 || pz < 0 || px > ARENA_W || pz > ARENA_D || (link > 0 && pointBlocked(px, y, pz))) return;
          ringFx(px, Math.max(surfaceHeightAt(px, pz), y - 1.4), pz, ab.radius, link === 1 ? '#fde047' : ab.color, 240, false);
          const t = targetOf(mine);
          if (t && volley.hits < ab.perCast && Math.abs(t.y + 1.2 - y) < 3.2 && Math.hypot(t.x - px, t.z - pz) < ab.radius) {
            volley.hits++;
            registerHit(mine, true, 0);
          }
        }, link * 150);
      }
    }

    // ----- network -----
    function send(ready: boolean) {
      if (sending) return;
      sending = true;
      lastSend = performance.now();
      const ms = ready && startLocal !== null ? Math.max(0, Math.round(Date.now() - startLocal)) : -1;
      fetch('/api/pvp/arena', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: matchId, hero: heroId, x: me.x, z: me.z, h: me.y, yaw, ms, landed, abilityLanded,
          hits: myHits.slice(0, MAX_HITS_SENT), abilityHits: myAbilityHits.slice(0, MAX_HITS_SENT), shots: myShots,
        }),
      })
        .then((r) => r.json())
        .then((data) => {
          if (!data?.match) return;
          const m = data.match;
          onMatchRef.current(m);
          if (m.startAt) startLocal = m.startAt - (m.serverNow - Date.now()); // corrected for the server clock
          const a = data.arena;
          if (a?.opponent) {
            oppTarget = { x: a.opponent.x, z: a.opponent.z, y: a.opponent.h ?? 0 };
            if (a.opponent.hero && (!opp || opp.hero !== a.opponent.hero)) {
              if (oppFighter) scene.remove(oppFighter.group);
              oppFighter = makeFighter(a.opponent.hero, opponentName, '#fb923c', view2d);
              scene.add(oppFighter.group);
              oppStats = fightStatsOf(a.opponent.hero);
              oppAbility = abilityOf(a.opponent.hero);
              opp = { x: a.opponent.x, z: a.opponent.z, y: a.opponent.h ?? 0, yaw: a.opponent.yaw ?? 0, hero: a.opponent.hero };
            }
            if (opp) opp.yaw = a.opponent.yaw ?? opp.yaw;
            const fresh = (a.opponent.shots as ArenaShot[]).filter((s) => s.n > lastOppShot).sort((p, q) => p.n - q.n);
            for (const s of fresh) {
              resolveAttack(s, false, oppAbility, 0.07);
              lastOppShot = s.n;
            }
          }
          if (a) oppHp = { hp: a.hpOpponent, max: a.hpMaxOpponent };
          if (m.finished || m.status === 'cancelled') finished = true;
        })
        .catch(() => {})
        .finally(() => {
          sending = false;
        });
    }

    // ----- aiming and firing -----
    const dirVec = new THREE.Vector3();
    function pushShot(s: ArenaShot) {
      myShots.push(s);
      if (myShots.length > MAX_SHOTS_SENT) myShots.shift();
    }
    // Where a shot starts and which way it goes. A shot pointed near the opponent snaps onto them (aim assist).
    function aimDirection(fx_: number, fz_: number) {
      let sx = me.x + fx_ * 0.8;
      let sy = me.y + 1.5;
      let sz = me.z + fz_ * 0.8;
      let dx: number;
      let dy: number;
      let dz: number;
      if (view2d) {
        const ax = aim2d.x - me.x;
        const az = aim2d.z - me.z;
        const l = Math.hypot(ax, az) || 1;
        dx = ax / l;
        dy = 0;
        dz = az / l;
        sx = me.x + dx * 0.8;
        sz = me.z + dz * 0.8;
      } else {
        camera.getWorldDirection(dirVec);
        const aimX = camera.position.x + dirVec.x * 80;
        const aimY = camera.position.y + dirVec.y * 80;
        const aimZ = camera.position.z + dirVec.z * 80;
        const l = Math.hypot(aimX - sx, aimY - sy, aimZ - sz) || 1;
        dx = (aimX - sx) / l;
        dy = (aimY - sy) / l;
        dz = (aimZ - sz) / l;
      }
      if (opp) {
        const tx = opp.x - sx;
        const ty = opp.y + 1.2 - sy;
        const tz = opp.z - sz;
        const tl = Math.hypot(tx, ty, tz);
        if (tl > 1 && tl < 110) {
          const dot = (dx * tx + dy * ty + dz * tz) / tl;
          if (Math.acos(Math.min(1, Math.max(-1, dot))) < AIM_ASSIST_RAD) {
            dx = tx / tl;
            dy = ty / tl;
            dz = tz / tl;
          }
        }
      }
      return { sx, sy, sz, dx, dy, dz };
    }
    function fireBasic(fx_: number, fz_: number) {
      const aim = aimDirection(fx_, fz_);
      // Every shot is three bullets in a tight fan.
      for (const off of [0, -SHOT_FAN_RAD, SHOT_FAN_RAD]) {
        const c = Math.cos(off);
        const sn = Math.sin(off);
        const s: ArenaShot = { n: ++shotN, x: aim.sx, y: aim.sy, z: aim.sz, dx: aim.dx * c - aim.dz * sn, dy: aim.dy, dz: aim.dx * sn + aim.dz * c, k: 's', ab: 0 };
        pushShot(s);
        resolveAttack(s, true, null);
      }
    }
    // Parkour Blitz: if the opponent is in range and roughly where you're aiming, leap straight to them (up onto
    // towers too). Otherwise spring forward. Returns the way the kick that follows should face.
    function parkourBlitz(dir: { x: number; z: number }) {
      const from = { x: me.x, y: me.y, z: me.z };
      let landed_ = false;
      if (opp) {
        const tx = opp.x - me.x;
        const tz = opp.z - me.z;
        const d = Math.hypot(tx, tz) || 1;
        const facing = (dir.x * tx + dir.z * tz) / d;
        if (d <= myStats!.blitz!.range && Math.abs(opp.y - me.y) <= 10 && facing > Math.cos(0.7)) {
          // Land just short of them, on their level.
          for (const gap of [2, 1.4, 2.8]) {
            const x = opp.x - (tx / d) * Math.min(gap, d);
            const z = opp.z - (tz / d) * Math.min(gap, d);
            if (walkBlocked(x, z, opp.y, PLAYER_R)) continue;
            me.x = x;
            me.z = z;
            me.y = Math.max(surfaceHeightAt(x, z), opp.y);
            me.vy = 0;
            me.grounded = false;
            dir = { x: tx / d, z: tz / d };
            landed_ = true;
            break;
          }
        }
      }
      if (!landed_) {
        for (let step = 0; step < 12; step++) {
          const x = me.x + dir.x * 0.5;
          const z = me.z + dir.z * 0.5;
          if (walkBlocked(x, z, me.y, PLAYER_R)) break;
          me.x = x;
          me.z = z;
        }
      }
      if (Math.hypot(me.x - from.x, me.z - from.z) > 0.5) beamFx(from.x, from.y + 1.2, from.z, me.x, me.y + 1.2, me.z, '#fb923c');
      return dir;
    }
    function castAbility(now: number, fx_: number, fz_: number) {
      abilityReadyAt = now + myAbility!.cooldownMs;
      const ab = myAbility!;
      const aim = aimDirection(fx_, fz_);
      if (ab.kind === 'volley') {
        for (let i = 0; i < ab.count; i++) {
          const off = ab.count > 1 ? (i / (ab.count - 1) - 0.5) * ((ab.spreadDeg * Math.PI) / 180) : 0;
          const c = Math.cos(off);
          const sn = Math.sin(off);
          const s: ArenaShot = { n: ++shotN, x: aim.sx, y: aim.sy, z: aim.sz, dx: aim.dx * c - aim.dz * sn, dy: aim.dy, dz: aim.dx * sn + aim.dz * c, k: 's', ab: 1 };
          pushShot(s);
          resolveAttack(s, true, ab);
        }
        return;
      }
      if (ab.kind === 'barrage') {
        const bx = view2d ? aim.dx : fx_;
        const bz = view2d ? aim.dz : fz_;
        const l = Math.hypot(bx, bz) || 1;
        const s: ArenaShot = { n: ++shotN, x: me.x, y: me.y + 1.4, z: me.z, dx: bx / l, dy: 0, dz: bz / l, k: 's', ab: 1 };
        pushShot(s);
        resolveAttack(s, true, ab);
        return;
      }
      if (ab.kind === 'strike') {
        const fx2 = view2d ? aim.dx : fx_;
        const fz2 = view2d ? aim.dz : fz_;
        const s: ArenaShot = { n: ++shotN, x: me.x, y: me.y, z: me.z, dx: fx2, dy: 0, dz: fz2, k: 'm', ab: 1 };
        pushShot(s);
        resolveAttack(s, true, ab);
        if (ab.dash) {
          // Lunge forward as far as nothing is in the way.
          for (let d = 0.5; d <= ab.reach; d += 0.5) {
            const nx = me.x + fx2 * 0.5;
            const nz = me.z + fz2 * 0.5;
            if (walkBlocked(nx, nz, me.y, PLAYER_R)) break;
            me.x = nx;
            me.z = nz;
          }
        }
        return;
      }
      if (ab.kind === 'beam') {
        const s: ArenaShot = { n: ++shotN, x: aim.sx, y: aim.sy, z: aim.sz, dx: aim.dx, dy: aim.dy, dz: aim.dz, k: 'b', ab: 1 };
        pushShot(s);
        resolveAttack(s, true, ab);
        return;
      }
      // burst: around you. blast: under your feet (mines) or where you're aiming on the ground.
      let cx = me.x;
      let cz = me.z;
      if ((ab.kind === 'blast' || ab.kind === 'dimension') && !ab.atFeet) {
        if (view2d) {
          const ax = aim2d.x - me.x;
          const az = aim2d.z - me.z;
          const l = Math.hypot(ax, az) || 1;
          const reach = Math.min(l, 45);
          cx = me.x + (ax / l) * reach;
          cz = me.z + (az / l) * reach;
        } else {
          // march along the crosshair until it meets the ground or a wall
          let px = aim.sx;
          let py = aim.sy;
          let pz = aim.sz;
          for (let d = 0; d < 60; d += 0.5) {
            const nx = aim.sx + aim.dx * d;
            const ny = aim.sy + aim.dy * d;
            const nz = aim.sz + aim.dz * d;
            if (pointBlocked(nx, ny, nz)) break;
            px = nx;
            py = ny;
            pz = nz;
          }
          void py;
          cx = px;
          cz = pz;
        }
        cx = Math.min(ARENA_W - 1, Math.max(1, cx));
        cz = Math.min(ARENA_D - 1, Math.max(1, cz));
      }
      const s: ArenaShot = { n: ++shotN, x: cx, y: surfaceHeightAt(cx, cz), z: cz, dx: fx_, dy: 0, dz: fz_, k: 'a', ab: 1 };
      pushShot(s);
      resolveAttack(s, true, ab);
    }

    function update(dt: number, now: number) {
      const open = startLocal !== null && Date.now() >= startLocal;
      if (finished || dead) return;
      if (view2d) yaw = Math.atan2(aim2d.x - me.x, aim2d.z - me.z);
      const fx_ = Math.sin(yaw);
      const fz_ = Math.cos(yaw);
      const rx = -fz_;
      const rz = fx_;
      if (!view2d) {
        if (keys.has('arrowleft')) yaw += 2.2 * dt;
        if (keys.has('arrowright')) yaw -= 2.2 * dt;
        if (keys.has('arrowup')) pitch = Math.min(0.7, pitch + 1.2 * dt);
        if (keys.has('arrowdown')) pitch = Math.max(-0.45, pitch - 1.2 * dt);
      }
      if (open) {
        let moveX: number;
        let moveZ: number;
        if (view2d) {
          // the screen's "up" is -z
          moveX = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0) + touch.current.moveX;
          moveZ = (keys.has('s') ? 1 : 0) - (keys.has('w') ? 1 : 0) - touch.current.moveY;
        } else {
          const mf = (keys.has('w') ? 1 : 0) - (keys.has('s') ? 1 : 0) + touch.current.moveY;
          const mr = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0) + touch.current.moveX;
          moveX = fx_ * mf + rx * mr;
          moveZ = fz_ * mf + rz * mr;
        }
        const len = Math.hypot(moveX, moveZ);
        if (len > 1) {
          moveX /= len;
          moveZ /= len;
        }
        if (len > 0.01) {
          const speed = myStats!.speed * (now < slowUntil ? 0.45 : 1);
          const nx = me.x + moveX * speed * dt;
          if (!walkBlocked(nx, me.z, me.y, PLAYER_R)) me.x = nx;
          const nz = me.z + moveZ * speed * dt;
          if (!walkBlocked(me.x, nz, me.y, PLAYER_R)) me.z = nz;
        }
        if (touch.current.jump && !touchJumpWas) jumpQueued = true;
        touchJumpWas = touch.current.jump;
        const jumpHeld = keys.has(' ') || keys.has('k') || touch.current.jump;
        if (me.grounded) airJumps = 0;
        if (me.grounded && (jumpHeld || jumpQueued)) {
          me.vy = JUMP_SPEED * (myStats!.parkour ? 1.15 : 1);
          me.grounded = false;
        } else if (jumpQueued && myStats!.parkour && airJumps < 1) {
          airJumps++;
          me.vy = JUMP_SPEED * 1.1;
        }
        // Wall run: hold jump while pushing into a wall and Parkster climbs it.
        if (myStats!.parkour && jumpHeld && len > 0.01 && (walkBlocked(me.x + moveX * 0.5, me.z, me.y, PLAYER_R) || walkBlocked(me.x, me.z + moveZ * 0.5, me.y, PLAYER_R))) {
          me.vy = Math.max(me.vy, 9);
          me.grounded = false;
          airJumps = 0;
        }
        // Free Run: a burst of speed the way you're moving (or facing).
        if (myStats!.parkour && (dashQueued || touch.current.dash) && now >= dashReadyAt) {
          dashReadyAt = now + 2500;
          dashUntil = now + 230;
          dashDir.x = len > 0.01 ? moveX : fx_;
          dashDir.z = len > 0.01 ? moveZ : fz_;
        }
        if (now < dashUntil) {
          const nx = me.x + dashDir.x * 46 * dt;
          if (!walkBlocked(nx, me.z, me.y, PLAYER_R)) me.x = nx;
          const nz = me.z + dashDir.z * 46 * dt;
          if (!walkBlocked(me.x, nz, me.y, PLAYER_R)) me.z = nz;
        }
        jumpQueued = false;
        dashQueued = false;
        // The hero's ability.
        if ((abilityQueued || touch.current.ability) && now >= abilityReadyAt) castAbility(now, fx_, fz_);
        abilityQueued = false;
        // Normal shot: three bullets where the crosshair points.
        if ((mouseFire || keys.has('f') || touch.current.fire) && now - lastFire > myStats!.fireMs) {
          lastFire = now;
          if (myStats!.melee) {
            const aim = aimDirection(fx_, fz_);
            const l = Math.hypot(aim.dx, aim.dz) || 1;
            let dir = { x: aim.dx / l, z: aim.dz / l };
            if (myStats!.blitz) dir = parkourBlitz(dir);
            const s: ArenaShot = { n: ++shotN, x: me.x, y: me.y, z: me.z, dx: dir.x, dy: 0, dz: dir.z, k: 'm', ab: 0 };
            pushShot(s);
            resolveAttack(s, true, null);
          } else fireBasic(fx_, fz_);
        }
      } else {
        abilityQueued = false;
        jumpQueued = false;
        dashQueued = false;
      }

      // Gravity and ground: walk up ramps, hop onto crates, drop off ledges.
      const ground = surfaceHeightAt(me.x, me.z);
      if (me.grounded) {
        if (ground >= me.y - 0.001 && ground - me.y <= STEP_UP) me.y = ground;
        else if (ground < me.y && me.y - ground <= STEP_UP) me.y = ground;
        else if (ground < me.y) {
          me.grounded = false;
          me.vy = 0;
        } else me.y = ground;
      }
      if (!me.grounded) {
        me.vy -= GRAVITY * dt;
        me.y += me.vy * dt;
        if (me.y <= ground && me.vy <= 0) {
          me.y = ground;
          me.vy = 0;
          me.grounded = true;
        }
      }

      // Shots fly, hit the ground and towers, and hit fighters (mine on them, theirs on me).
      for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i];
        const target = targetOf(b.mine);
        if (b.homing > 0 && target) {
          const ax = target.x - b.x;
          const az = target.z - b.z;
          const l = Math.hypot(ax, az) || 1;
          const k = Math.min(1, b.homing * dt * 0.5);
          b.dx += (ax / l - b.dx) * k;
          b.dz += (az / l - b.dz) * k;
          const n = Math.hypot(b.dx, b.dy, b.dz) || 1;
          b.dx /= n;
          b.dy /= n;
          b.dz /= n;
        }
        b.x += b.dx * b.speed * dt;
        b.y += b.dy * b.speed * dt;
        b.z += b.dz * b.speed * dt;
        b.age += dt;
        let gone = b.age > b.life;
        let touching = false;
        gone = gone || pointBlocked(b.x, b.y, b.z);
        touching = !!target && b.y > target.y - 0.3 && b.y < target.y + PLAYER_H && Math.hypot(b.x - target.x, b.z - target.z) < hitRadius(b.mine);
        if (b.bomb) {
          // A bomb goes off on whatever stops it; its blasts do the hitting.
          if (touching) gone = true;
          if (gone) bombChain(b, b.bomb);
        } else if (!gone && open && !b.spent && touching) {
          registerHit(b.mine, b.ability, b.freezeMs);
          b.spent = true; // one bullet can only hit once
          if (b.pierce > 0) b.pierce--;
          else gone = true;
        }
        b.mesh.position.set(b.x, b.y, b.z);
        if (gone) {
          scene.remove(b.mesh);
          if (b.ability) (b.mesh.material as THREE.Material).dispose();
          bullets.splice(i, 1);
        }
      }
    }

    // ----- render loop -----
    let raf = 0;
    let last = performance.now();
    function loop(now: number) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const w = holder!.clientWidth;
      const h = holder!.clientHeight;
      if (w > 0 && h > 0 && (canvas!.width !== Math.floor(w * renderer.getPixelRatio()) || canvas!.height !== Math.floor(h * renderer.getPixelRatio()))) {
        renderer.setSize(w, h, false);
        fitCamera(w / h);
      }
      if (opp && oppTarget) {
        const k = Math.min(1, dt * 12);
        opp.x += (oppTarget.x - opp.x) * k;
        opp.z += (oppTarget.z - opp.z) * k;
        opp.y += (oppTarget.y - opp.y) * k;
      }
      if (view2d) {
        // Top-down: the camera follows you, and the cursor points at the floor under it.
        camera.up.set(0, 0, -1);
        camera.position.set(me.x, 100, me.z);
        camera.lookAt(me.x, 0, me.z);
        camera.updateMatrixWorld();
        if (mouseClient.set) aimFromClient(mouseClient.x, mouseClient.y);
      } else {
        // Over the shoulder, looking where you aim (and never inside a tower).
        const fx_ = Math.sin(yaw);
        const fz_ = Math.cos(yaw);
        const cx = me.x - fx_ * 6.2 - fz_ * 1.3;
        const cz = me.z - fz_ * 6.2 + fx_ * 1.3;
        camera.position.set(cx, Math.max(me.y + 3.1 + Math.max(0, pitch) * 3, surfaceHeightAt(cx, cz) + 1.2), cz);
        camera.lookAt(me.x + fx_ * 10, me.y + 1.7 + pitch * 9, me.z + fz_ * 10);
        camera.updateMatrixWorld();
      }
      update(dt, now);
      scenery.update(now / 1000);

      // Effects fade out.
      for (let i = fx.length - 1; i >= 0; i--) {
        const f = fx[i];
        const k = (now - f.born) / f.life;
        if (k >= 1) {
          scene.remove(f.obj);
          disposeObj(f.obj);
          fx.splice(i, 1);
        } else f.update?.(k);
      }

      const ms = startLocal === null ? 0 : Math.max(0, Date.now() - startLocal);
      const events = [
        ...myHits.map((t) => ({ t, dmg: oppStats?.damage ?? 8 })),
        ...myAbilityHits.map((t) => ({ t, dmg: oppAbility?.damage ?? 22 })),
      ];
      const sim = simulateHp(events, myStats!.hp, ms);
      if (sim.deadAt !== null && !dead) dead = true;
      self.group.position.set(me.x, me.y, me.z);
      self.setBar(sim.hp, myStats!.hp, me.y);
      if (oppFighter && opp) {
        oppFighter.group.position.set(opp.x, opp.y, opp.z);
        oppFighter.setBar(oppHp.hp, oppHp.max, opp.y);
      }
      if (now - lastSend > SEND_EVERY_MS) send(startLocal !== null && Date.now() >= startLocal);
      renderer.render(scene, camera);

      const wait = startLocal === null ? Infinity : startLocal - Date.now();
      const count = wait === Infinity ? 99 : wait > 0 ? Math.ceil(wait / 1000) : 0;
      const left = count > 0 ? Math.round(FIGHT_MS / 1000) : Math.max(0, Math.ceil((FIGHT_MS - ms) / 1000));
      const cd = Math.max(0, Math.ceil((abilityReadyAt - now) / 1000));
      const next = { hp: Math.round(sim.hp), hpMax: myStats!.hp, oppHp: Math.round(oppHp.hp), oppMax: oppHp.max, count, left, over: finished || dead, cd, high: Math.round(me.y) };
      if (next.hp !== shown.hp || next.oppHp !== shown.oppHp || next.oppMax !== shown.oppMax || next.count !== shown.count || next.left !== shown.left || next.over !== shown.over || next.cd !== shown.cd || next.high !== shown.high) {
        shown = next;
        setHud(next);
      }
      if ((finished || dead) && document.pointerLockElement === canvas) document.exitPointerLock?.();
      raf = requestAnimationFrame(loop);
    }
    raf = requestAnimationFrame(loop);
    send(false); // tell the server I'm in the arena with my hero

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('fight-look', touchLook);
      window.removeEventListener('fight-aim', touchAim);
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      document.removeEventListener('mousemove', mm);
      canvas.removeEventListener('mousedown', md);
      canvas.removeEventListener('contextmenu', noMenu);
      window.removeEventListener('mouseup', mu);
      if (document.pointerLockElement === canvas) document.exitPointerLock?.();
      scenery.dispose();
      renderer.dispose();
    };
  }, [matchId, side, heroId, opponentName, view2d]);

  // On-screen controls for phones: left half = move stick, right half = look around (or aim, in 2D), plus fire, ability and jump buttons.
  const look = useRef<{ id: number; x: number; y: number } | null>(null);
  const hero = CHARACTERS.find((c) => c.id === heroId);

  return (
    <div className="fight">
      <div className="fight-hud">
        <div className="fight-bar">
          <span>
            You · {hero?.name} {hud.hp}/{hud.hpMax}
          </span>
          <div>
            <i style={{ width: `${Math.max(0, Math.min(100, (hud.hp / hud.hpMax) * 100))}%` }} />
          </div>
        </div>
        <strong>
          ⏱ {Math.floor(hud.left / 60)}:{String(hud.left % 60).padStart(2, '0')}
          {hud.high > 0 ? ` · ▲${hud.high}` : ''}
        </strong>
        <div className="fight-bar opp">
          <span>
            {opponentName} {hud.oppHp}/{hud.oppMax}
          </span>
          <div>
            <i style={{ width: `${Math.max(0, Math.min(100, (hud.oppHp / hud.oppMax) * 100))}%` }} />
          </div>
        </div>
      </div>
      <div className="fight-stage" ref={holderRef}>
        <canvas ref={canvasRef} className="fight-canvas" />
        {!view2d && <div className="fight-cross" aria-hidden="true" />}
        {cast && <AttackCutscene key={cast.id} short heroId={cast.hero} enemies={[{ x: 0.5, y: 0.35, hp: 9999 }]} damage={cast.damage} onDone={() => setCast(null)} />}
        {ability0 && (
          <div className={`fight-ability${hud.cd > 0 ? ' cooling' : ''}`} style={{ borderColor: ability0.color }}>
            <strong>E · {ability0.name}</strong>
            <span>{hud.cd > 0 ? `${hud.cd}s` : 'Ready'}</span>
          </div>
        )}
        {!hud.over && hud.count > 0 && (
          <div className="game-overlay race-count">
            <h2>{hud.count > 4 ? 'Waiting for your opponent…' : hud.count}</h2>
          </div>
        )}
        <FixedStick
          onMove={(x, y) => {
            touch.current.moveX = x;
            touch.current.moveY = y;
          }}
        />
        <div
          className="fight-zone fight-zone-look"
          onPointerDown={(e) => {
            look.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
            (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
            if (view2d) window.dispatchEvent(new CustomEvent('fight-aim', { detail: { x: e.clientX, y: e.clientY } }));
          }}
          onPointerMove={(e) => {
            const l = look.current;
            if (!l || l.id !== e.pointerId) return;
            if (view2d) {
              window.dispatchEvent(new CustomEvent('fight-aim', { detail: { x: e.clientX, y: e.clientY } }));
              return;
            }
            const dx = e.clientX - l.x;
            const dy = e.clientY - l.y;
            l.x = e.clientX;
            l.y = e.clientY;
            window.dispatchEvent(new CustomEvent('fight-look', { detail: { dx, dy } }));
          }}
          onPointerUp={() => (look.current = null)}
          onPointerCancel={() => (look.current = null)}
        />
        {me0?.parkour && (
          <button
            className="fight-fire fight-dash-btn"
            onPointerDown={(e) => {
              e.preventDefault();
              touch.current.dash = true;
            }}
            onPointerUp={() => (touch.current.dash = false)}
            onPointerLeave={() => (touch.current.dash = false)}
            onPointerCancel={() => (touch.current.dash = false)}
          >
            ⇢
          </button>
        )}
        <button
          className="fight-fire fight-jump-btn"
          onPointerDown={(e) => {
            e.preventDefault();
            touch.current.jump = true;
          }}
          onPointerUp={() => (touch.current.jump = false)}
          onPointerLeave={() => (touch.current.jump = false)}
          onPointerCancel={() => (touch.current.jump = false)}
        >
          ⤒
        </button>
        <button
          className="fight-fire fight-ability-btn"
          onPointerDown={(e) => {
            e.preventDefault();
            touch.current.ability = true;
          }}
          onPointerUp={() => (touch.current.ability = false)}
          onPointerLeave={() => (touch.current.ability = false)}
          onPointerCancel={() => (touch.current.ability = false)}
        >
          ✦
        </button>
        <button
          className="fight-fire"
          onPointerDown={(e) => {
            e.preventDefault();
            touch.current.fire = true;
          }}
          onPointerUp={() => (touch.current.fire = false)}
          onPointerLeave={() => (touch.current.fire = false)}
          onPointerCancel={() => (touch.current.fire = false)}
        >
          🔫
        </button>
      </div>
      <p className="arena-help">
        {view2d ? 'Top-down view: the mouse aims. ' : 'Click the screen to aim with the mouse. '}
        Move: WASD. Jump: Space. {me0?.melee ? 'Parkour Blitz: aim near your opponent and click or F to leap straight at them and kick, from up to 20 away. Double jump: press Space again in the air. Wall run: hold Space while pushing into a wall. Free Run dash: Q (⇢ on a phone). ' : 'Fire (3 bullets): click or F. '}Ability: E or right click ({ability0?.desc}). Climb the ramps to the towers and snipe from the high ground. Your
        health comes back a few seconds after the last hit. On a phone: left thumb moves, right thumb {view2d ? 'aims' : 'looks'}, 🔫 fires, ✦ is your ability and ⤒ jumps.
      </p>
    </div>
  );
}
