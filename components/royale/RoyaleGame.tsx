'use client';

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import * as THREE from 'three';
import FixedStick from '../FixedStick';
import { loadSettings } from '../rpg/settings';
import { type Tag, buildAvatar, makeTag } from '../world/builders';
import { type LiveTrack, type Sample, addLiveSample, sampleAt } from '../world/realtime';
import { LIVES, MAX_HP, REGEN_AFTER_MS, type Ring, WEAPONS, type WeaponId, ringFor, ringRadius } from './rules';
import { EYE, RUN, World, hitBody, spawnAt, stageOf, step, type StageId } from './stages';
import { buildGun, buildStage, makeSounds } from './scene';

type Shot = [number, string, number, number, number, number, number, number]; // number, weapon, from, to
interface TickPlayer {
  id: string;
  name: string;
  hero: string;
  weapon: string;
  seat: number;
  playing: boolean;
  hp: number;
  lives: number;
  kills: number;
  place: number | null;
  safe: boolean;
  at: number;
  s: { x?: number; y?: number; z?: number; yaw?: number; vx?: number; vz?: number; w?: string; f?: Shot[] };
}
interface Tick {
  now: number;
  status: 'lobby' | 'playing' | 'done';
  round: number;
  ring: Ring | null;
  starters: number;
  winner: string | null;
  startsAt: number;
  feed: { n: number; by: string | null; who: string; with: string; out: boolean }[];
  players: TickPlayer[];
}
interface Hud {
  hp: number;
  lives: number;
  kills: number;
  alive: number;
  slot: number;
  ammo: number;
  reloading: boolean;
  count: number; // seconds to the start (0 = on)
  go: boolean;
  ring: string;
  outside: boolean;
  safe: boolean;
  dash: number;
  zoomed: boolean;
  locked: boolean;
  offline: boolean;
  watching: string | null; // who you're watching, once you're out
}
export interface Result {
  winner: string | null;
  starters: number;
  players: { id: string; name: string; hero: string; kills: number; lives: number; place: number | null }[];
}
interface Props {
  code: string;
  round: number;
  stage: StageId;
  me: string;
  weapon: WeaponId;
  sensitivity: number;
  onOver: (r: Result) => void;
  onGone: () => void;
}
const BEAT_MS = 100; // how often the match talks to the server, at most
const DASH_MS = 170;
const DASH_WAIT_MS = 2600;

// A match of Crystal Royale, seen through your own eyes. Movement and aiming happen here at once; health, lives and
// who wins always come from the server.
export default function RoyaleGame({ code, round, stage: stageId, me, weapon, sensitivity, onOver, onGone }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mapRef = useRef<HTMLCanvasElement | null>(null);
  const flashRef = useRef<HTMLDivElement | null>(null);
  const markRef = useRef<HTMLDivElement | null>(null);
  const touch = useRef({ x: 0, y: 0, fire: false, aim: false, jump: false, dash: false, reload: false, next: false, tapFire: false, tapJump: false, lookX: 0, lookY: 0 });
  const cb = useRef({ onOver, onGone, sensitivity });
  cb.current = { onOver, onGone, sensitivity };
  const [hud, setHud] = useState<Hud>({ hp: MAX_HP, lives: LIVES, kills: 0, alive: 0, slot: 0, ammo: WEAPONS[weapon].mag, reloading: false, count: 9, go: false, ring: '', outside: false, safe: false, dash: 0, zoomed: false, locked: false, offline: false, watching: null });
  const [feed, setFeed] = useState<{ n: number; text: string }[]>([]);
  const [big, setBig] = useState<{ id: number; text: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    } catch {
      setError('Your browser couldn’t start 3D. Turn on hardware acceleration, or try another browser.');
      return;
    }
    const calm = !loadSettings().animations;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false; // the stage never moves, so its shadows are drawn once
    renderer.shadowMap.needsUpdate = true;
    const stage = stageOf(stageId);
    const world = new World(stage);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(78, 16 / 9, 0.05, 900);
    scene.add(camera);
    const look = buildStage(scene, stage);
    const sounds = makeSounds(() => loadSettings().sfxOn);
    let gone = false;
    let raf = 0;

    // ----- you -----
    const body = { x: 0, y: 0, z: 0, vy: 0, grounded: true, coyote: 0, buffer: 0 };
    let yaw = 0;
    let pitch = 0;
    let vx = 0;
    let vz = 0;
    const slots: WeaponId[] = [weapon, 'spark', 'blade'];
    const ammo = slots.map((w) => WEAPONS[w].mag);
    let slot = 0;
    let reloadAt = 0; // when the reload finishes (0 = not reloading)
    let readyAt = 0; // when you can fire again
    let kick = 0;
    let swing = 0;
    let dashAt = -1e9;
    let dashX = 0;
    let dashZ = 0;
    let placed = false;
    let lives = LIVES;
    let hp = MAX_HP;
    let alive = false; // you, playing and not out
    let aiming = false;
    const guns = slots.map((w) => {
      const g = buildGun(w);
      g.visible = false;
      camera.add(g);
      return g;
    });
    camera.add(new THREE.PointLight('#ffffff', 1.2, 4));

    // ----- everyone else -----
    interface Other {
      p: TickPlayer;
      rig: ReturnType<typeof buildAvatar>;
      tag: Tag;
      gun: THREE.Group;
      gunId: string;
      samples: Sample[];
      track: LiveTrack;
      lastShot: number;
      x: number;
      y: number;
      z: number;
      yaw: number;
      walk: number;
      up: boolean; // can be seen and hit
    }
    const others = new Map<string, Other>();
    const dispose = (o: THREE.Object3D) =>
      o.traverse((c) => {
        const mesh = c as THREE.Mesh;
        const mat = mesh.material as (THREE.Material & { map?: THREE.Texture | null }) | undefined;
        mat?.map?.dispose?.();
        if (!(c as THREE.Sprite).isSprite) mesh.geometry?.dispose?.();
        mat?.dispose?.();
      });
    const giveGun = (o: Other, id: string) => {
      if (o.gunId === id || !WEAPONS[id as WeaponId]) return;
      o.gunId = id;
      o.rig.group.remove(o.gun);
      dispose(o.gun);
      o.gun = buildGun(id as WeaponId);
      o.gun.rotation.y += Math.PI;
      o.gun.scale.setScalar(1.7);
      o.gun.position.set(0.75, 2, 0.75);
      o.rig.group.add(o.gun);
    };

    // ----- the match, from the server -----
    let tick: Tick | null = null;
    let clock = 0; // server time minus ours
    let bestTrip = Infinity;
    let ring: Ring = ringFor(stage.info.radius, 4);
    let lastFeed = -1;
    let over = false;
    let fails = 0;
    let shotN = 0;
    const fired: Shot[] = [];
    let hits: { t: string; w: WeaponId; b: number; h: number; k?: number }[] = [];
    const matchMs = () => (tick ? Date.now() + clock - tick.startsAt : -1e9);
    const shout = (text: string) => setBig({ id: Math.random(), text });
    const flash = (color: string, strength: number) => {
      if (!flashRef.current) return;
      flashRef.current.style.background = color;
      flashRef.current.style.opacity = String(strength);
    };
    const place = (mine: TickPlayer, seats: number) => {
      const s = spawnAt(world, mine.seat, seats, LIVES - mine.lives, ringRadius(ring, Math.max(0, matchMs())));
      Object.assign(body, { x: s.x, y: s.y, z: s.z, vy: 0, grounded: true, coyote: 0, buffer: 0 });
      yaw = s.yaw;
      pitch = 0;
      vx = vz = 0;
      slots.forEach((w, i) => (ammo[i] = WEAPONS[w].mag));
      reloadAt = 0;
      placed = true;
    };

    function receive(d: Tick, sentAt: number) {
      const trip = Date.now() - sentAt;
      if (trip < bestTrip + 40) {
        clock = d.now - (sentAt + trip / 2);
        bestTrip = Math.min(bestTrip, trip);
      }
      tick = d;
      if (d.ring) ring = d.ring;
      const names = new Map(d.players.map((p) => [p.id, p.id === me ? 'You' : p.name]));
      const mine = d.players.find((p) => p.id === me);
      const seats = Math.max(1, d.starters);
      if (mine?.playing) {
        if (!placed) place(mine, seats);
        else if (mine.lives < lives && mine.lives > 0) {
          place(mine, seats);
          shout(`${mine.lives} ${mine.lives === 1 ? 'life' : 'lives'} left`);
          flash('#38bdf8', 0.6);
          sounds.lost();
        } else if (mine.lives <= 0 && lives > 0) {
          shout(mine.place ? `You’re out: #${mine.place}` : 'You’re out');
          sounds.lost();
        } else if (mine.hp < hp - 1) {
          flash('#ef4444', Math.min(0.6, 0.2 + (hp - mine.hp) / 120));
          sounds.hurt();
        }
        lives = mine.lives;
        hp = mine.hp;
        alive = mine.lives > 0 && d.status === 'playing';
      } else alive = false;

      for (const p of d.players) {
        if (p.id === me) continue;
        let o = others.get(p.id);
        if (!o) {
          const rig = buildAvatar(p.hero, 'original');
          const tag = makeTag(p.name, '', 1);
          tag.sprite.position.y = 5;
          rig.group.add(tag.sprite);
          rig.group.visible = false;
          scene.add(rig.group);
          o = { p, rig, tag, gun: new THREE.Group(), gunId: '', samples: [], track: {}, lastShot: p.s.f?.[p.s.f.length - 1]?.[0] ?? 0, x: 0, y: 0, z: 0, yaw: 0, walk: 0, up: false };
          others.set(p.id, o);
        }
        // someone who just came back jumps to their new place instead of sliding there
        if (p.lives !== o.p.lives) {
          if (o.up) burst(o.x, o.y + 1.8, o.z, '#f0abfc', 16);
          o.samples.length = 0;
        }
        o.p = p;
        if (p.s.x !== undefined) {
          const last = o.samples[o.samples.length - 1];
          if (last && Math.hypot(last.x - p.s.x, last.z - (p.s.z ?? 0)) > 25) o.samples.length = 0;
          addLiveSample(o.samples, o.track, { id: p.id, x: p.s.x, y: p.s.y ?? 0, z: p.s.z ?? 0, yaw: p.s.yaw ?? 0, vx: p.s.vx ?? 0, vz: p.s.vz ?? 0, t: p.at }, Date.now());
        }
        giveGun(o, p.s.w ?? p.weapon);
        o.tag.set(p.name, '❤'.repeat(Math.max(0, p.lives)), p.hp / MAX_HP, p.safe ? '#7dd3fc' : '#ffffff');
        for (const f of p.s.f ?? [])
          if (f[0] > o.lastShot) {
            o.lastShot = f[0];
            seeShot(f);
          }
      }
      for (const [id, o] of others)
        if (!d.players.some((p) => p.id === id)) {
          scene.remove(o.rig.group);
          dispose(o.rig.group);
          others.delete(id);
        }

      for (const e of d.feed)
        if (e.n > lastFeed) {
          lastFeed = e.n;
          const who = names.get(e.who) ?? 'Someone';
          const text = e.with === 'ring' ? `🔴 ${who} ${who === 'You' ? 'were' : 'was'} caught by the ring` : `${names.get(e.by ?? '') ?? 'Someone'} ${WEAPONS[e.with as WeaponId]?.icon ?? '💥'} ${who}`;
          setFeed((f) => [...f.slice(-4), { n: e.n, text: text + (e.out ? ' · OUT' : '') }]);
          if (e.by === me && e.who !== me) {
            shout(e.out ? `${who} is out!` : `Got ${who}!`);
            sounds.knock();
          }
        }
      if (d.status !== 'playing' && !over) {
        over = true;
        if (document.pointerLockElement === canvas) document.exitPointerLock?.();
        cb.current.onOver({ winner: d.winner, starters: d.starters, players: d.players.filter((p) => p.playing).map((p) => ({ id: p.id, name: p.name, hero: p.hero, kills: p.kills, lives: p.lives, place: p.place })) });
      }
    }

    // one beat after another, never two at once; hits that couldn't be sent go with the next one
    async function beats() {
      while (!gone && !over) {
        const sentAt = Date.now();
        const sending = hits;
        hits = [];
        try {
          const r = await fetch('/api/royale/tick', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code, round, hits: sending, state: placed ? { x: body.x, y: body.y, z: body.z, yaw, vx, vz, w: slots[slot], f: fired } : null }),
            signal: AbortSignal.timeout(8000),
          });
          if (gone) return;
          if (r.status === 404) return cb.current.onGone();
          if (!r.ok) throw new Error('busy');
          const d = (await r.json()) as Tick;
          if (gone) return;
          fails = 0;
          if (d.round !== round) return cb.current.onGone();
          receive(d, sentAt);
        } catch {
          fails++;
          hits = [...sending, ...hits].slice(-40);
          await new Promise((ok) => setTimeout(ok, Math.min(2000, 200 * fails)));
        }
        await new Promise((ok) => setTimeout(ok, Math.max(15, BEAT_MS - (Date.now() - sentAt))));
      }
    }
    void beats();

    // ----- shots and sparks -----
    const fx: { obj: THREE.Object3D; born: number; life: number; run?: (k: number, dt: number) => void }[] = [];
    const addFx = (obj: THREE.Object3D, life: number, run?: (k: number, dt: number) => void) => {
      scene.add(obj);
      fx.push({ obj, born: performance.now(), life, run });
    };
    const trail = (from: THREE.Vector3, to: THREE.Vector3, color: string, thick: number) => {
      const length = from.distanceTo(to);
      if (length < 0.5) return;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(thick, thick, length), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false }));
      mesh.position.copy(from).lerp(to, 0.5);
      mesh.lookAt(to);
      addFx(mesh, 130, (k) => ((mesh.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - k)));
    };
    function burst(x: number, y: number, z: number, color: string, count: number) {
      const points = new Float32Array(count * 3).map((_, i) => [x, y, z][i % 3]);
      const speeds = Array.from({ length: count * 3 }, (_, i) => (Math.random() - (i % 3 === 1 ? 0.2 : 0.5)) * 14);
      const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(points, 3));
      const mat = new THREE.PointsMaterial({ color, size: 0.35, transparent: true });
      const cloud = new THREE.Points(geo, mat);
      cloud.frustumCulled = false;
      addFx(cloud, 420, (k, dt) => {
        for (let i = 0; i < points.length; i++) {
          points[i] += speeds[i] * dt;
          if (i % 3 === 1) speeds[i] -= 22 * dt;
        }
        geo.attributes.position.needsUpdate = true;
        mat.opacity = 1 - k;
      });
    }
    const BLAST = WEAPONS.comet.blast!;
    function boom(x: number, y: number, z: number) {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.7, depthWrite: false }));
      ball.position.set(x, y, z);
      addFx(ball, 320, (k) => {
        ball.scale.setScalar(0.5 + BLAST.radius * Math.sqrt(k));
        (ball.material as THREE.MeshBasicMaterial).opacity = 0.65 * (1 - k);
      });
      if (!calm) burst(x, y, z, '#fb923c', 26);
      sounds.boom(Math.hypot(x - camera.position.x, z - camera.position.z));
    }
    const shells: { mesh: THREE.Mesh; dx: number; dy: number; dz: number; left: number; mine: boolean }[] = [];
    function shell(x: number, y: number, z: number, dx: number, dy: number, dz: number, left: number, mine: boolean) {
      const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.4), new THREE.MeshBasicMaterial({ color: '#fde047' }));
      mesh.position.set(x, y, z);
      scene.add(mesh);
      shells.push({ mesh, dx, dy, dz, left, mine });
    }
    const a3 = new THREE.Vector3();
    const b3 = new THREE.Vector3();
    // a shot someone else fired
    function seeShot([, id, x, y, z, tx, ty, tz]: Shot) {
      const w = WEAPONS[id as WeaponId];
      if (!w) return;
      sounds.shot(id, Math.hypot(x - camera.position.x, z - camera.position.z));
      if (id === 'blade') return;
      a3.set(x, y, z);
      b3.set(tx, ty, tz);
      if (w.blast) {
        const d = b3.clone().sub(a3);
        const length = d.length() || 1;
        d.divideScalar(length);
        shell(x, y, z, d.x, d.y, d.z, length, false);
      } else {
        trail(a3, b3, w.color, id === 'lance' ? 0.16 : 0.07);
        burst(tx, ty, tz, w.color, 4);
      }
    }
    function marked(head: boolean) {
      sounds.hit(head);
      const m = markRef.current;
      if (!m) return;
      m.className = `royale-mark${head ? ' head' : ''}`;
      void m.offsetWidth; // start its little animation again
      m.classList.add('on');
    }

    const dir = new THREE.Vector3();
    function fire(now: number) {
      const id = slots[slot];
      const w = WEAPONS[id];
      if (now < readyAt || reloadAt) return;
      if (w.mag && ammo[slot] <= 0) return reload(now);
      readyAt = now + w.fireMs;
      if (w.mag) ammo[slot]--;
      const eye = { x: body.x, y: body.y + EYE, z: body.z };
      const at = new Map<string, { b: number; h: number }>();
      let end = { ...eye };
      swing = 1;
      sounds.shot(id);
      if (id === 'blade') {
        for (const [pid, o] of others) {
          if (!o.up || o.p.safe) continue;
          const dx = o.x - eye.x;
          const dz = o.z - eye.z;
          const d = Math.hypot(dx, dz);
          if (d > w.range || Math.abs(o.y - body.y) > 3) continue;
          if (d > 1 && (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / d < 0.7) continue;
          at.set(pid, { b: 1, h: 0 });
        }
      } else {
        const loose = w.spread * (aiming ? 0.45 : 1) * (body.grounded ? 1 : 1.5) * (Math.hypot(vx, vz) > 3 ? 1.15 : 1);
        for (let i = 0; i < w.pellets; i++) {
          const a = Math.random() * Math.PI * 2;
          const s = Math.sqrt(Math.random()) * loose;
          const p = pitch + Math.sin(a) * s;
          const y = yaw + Math.cos(a) * s;
          dir.set(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p));
          let t = world.ray(eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, w.range);
          if (w.blast) shell(eye.x, eye.y - 0.1, eye.z, dir.x, dir.y, dir.z, w.range, true);
          else {
            let who: string | null = null;
            let head = false;
            for (const [pid, o] of others) {
              if (!o.up) continue;
              const h = hitBody(eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, o.x, o.y, o.z);
              if (h && h.t < t) {
                t = h.t;
                who = o.p.safe ? null : pid;
                head = h.head;
              }
            }
            if (who) {
              const n = at.get(who) ?? { b: 0, h: 0 };
              if (head) n.h++;
              else n.b++;
              at.set(who, n);
            }
          }
          end = { x: eye.x + dir.x * t, y: eye.y + dir.y * t, z: eye.z + dir.z * t };
          if (!w.blast) {
            guns[slot].updateWorldMatrix(true, false);
            a3.set(0, 0.04, -0.9).applyMatrix4(guns[slot].matrixWorld);
            b3.set(end.x, end.y, end.z);
            trail(a3, b3, w.color, id === 'lance' ? 0.14 : 0.05);
            if (i < 4 && t < w.range - 0.1) burst(end.x, end.y, end.z, w.color, 4);
          }
        }
      }
      for (const [pid, n] of at) {
        hits.push({ t: pid, w: id, b: n.b, h: n.h });
        marked(n.h > 0);
      }
      fired.push([++shotN, id, eye.x, eye.y - 0.3, eye.z, end.x, end.y, end.z]);
      if (fired.length > 6) fired.shift();
      kick += w.kick * (aiming ? 0.6 : 1);
    }
    function reload(now: number) {
      const w = WEAPONS[slots[slot]];
      if (reloadAt || !w.mag || ammo[slot] >= w.mag) return;
      reloadAt = now + w.reloadMs;
    }
    function swap(to: number, now: number) {
      if (to === slot || to < 0 || to >= slots.length) return;
      slot = to;
      reloadAt = 0;
      readyAt = Math.max(readyAt, now + 220);
    }

    // ----- keys, mouse and fingers -----
    const keys = new Set<string>();
    let mouse = false;
    let right = false;
    let fireWas = false;
    let jumpWas = false;
    let tapFire = false; // a tap shorter than one frame still counts (slow phones)
    let tapJump = false;
    let watch = 0;
    const typing = (e: Event) => /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName ?? '');
    const down = (e: KeyboardEvent) => {
      if (typing(e) || over) return;
      const k = e.key.toLowerCase();
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', '1', '2', '3'].includes(k)) e.preventDefault();
      if (e.repeat) return;
      keys.add(k);
      if (k === 'f') tapFire = true;
      if (k === ' ') tapJump = true;
      if (k === 'r') reload(performance.now());
      if (k === '1' || k === '2' || k === '3') swap(Number(k) - 1, performance.now());
      if (k === 'q') swap((slot + 1) % slots.length, performance.now());
      if (k === 'shift' || k === 'e') touch.current.dash = true;
    };
    const up = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
    const locked = () => document.pointerLockElement === canvas;
    const move = (e: MouseEvent) => {
      if (!locked()) return;
      const k = 0.0022 * cb.current.sensitivity * (camera.fov / 78);
      yaw -= e.movementX * k;
      pitch -= e.movementY * k;
    };
    const press = (e: MouseEvent) => {
      if (over) return;
      if (!alive) watch++;
      if (!locked()) {
        if (alive) void Promise.resolve(canvas.requestPointerLock?.()).catch(() => undefined);
        return;
      }
      if (e.button === 0) mouse = tapFire = true;
      if (e.button === 2) right = true;
    };
    const release = (e: MouseEvent) => {
      if (e.button === 0) mouse = false;
      if (e.button === 2) right = false;
    };
    const wheel = (e: WheelEvent) => {
      if (!locked()) return;
      e.preventDefault();
      swap((slot + (e.deltaY > 0 ? 1 : slots.length - 1)) % slots.length, performance.now());
    };
    const blur = () => {
      keys.clear();
      mouse = right = false;
    };
    const menu = (e: Event) => e.preventDefault();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    document.addEventListener('mousemove', move);
    canvas.addEventListener('mousedown', press);
    window.addEventListener('mouseup', release);
    canvas.addEventListener('wheel', wheel, { passive: false });
    canvas.addEventListener('contextmenu', menu);

    // ----- every frame -----
    let last = performance.now();
    let lastHud = '';
    let lastCount = 99;
    let mapAt = 0;
    let bob = 0;
    function frame(now: number) {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const w = canvas!.clientWidth;
      const h = canvas!.clientHeight;
      const ratio = Math.min(1.75, window.devicePixelRatio || 1);
      if (w && h && (canvas!.width !== Math.floor(w * ratio) || canvas!.height !== Math.floor(h * ratio))) {
        renderer.setPixelRatio(ratio);
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
      }
      const ms = matchMs();
      const on = ms >= 0 && !over;
      const radius = ringRadius(ring, Math.max(0, ms));
      const t = touch.current;

      // looking round
      const turn = 0.006 * cb.current.sensitivity * (camera.fov / 78);
      yaw -= t.lookX * turn;
      pitch -= t.lookY * turn;
      t.lookX = t.lookY = 0;
      const arrows = 2.4 * dt;
      if (keys.has('arrowleft')) yaw += arrows;
      if (keys.has('arrowright')) yaw -= arrows;
      if (keys.has('arrowup')) pitch += arrows;
      if (keys.has('arrowdown')) pitch -= arrows;
      pitch = Math.max(-1.45, Math.min(1.45, pitch));

      if (alive && placed) {
        const gun = WEAPONS[slots[slot]];
        if (t.next) {
          t.next = false;
          swap((slot + 1) % slots.length, now);
        }
        if (t.reload) {
          t.reload = false;
          reload(now);
        }
        aiming = (right || t.aim) && !reloadAt && slots[slot] !== 'blade';
        let f = (keys.has('w') ? 1 : 0) - (keys.has('s') ? 1 : 0) + t.y;
        let s = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0) + t.x;
        const len = Math.hypot(f, s);
        if (len > 1) {
          f /= len;
          s /= len;
        }
        // forward is (sin yaw, cos yaw); right is (-cos yaw, sin yaw)
        const speed = on ? RUN * gun.speed * (aiming ? 0.6 : 1) : 0;
        const wantX = (Math.sin(yaw) * f - Math.cos(yaw) * s) * speed;
        const wantZ = (Math.cos(yaw) * f + Math.sin(yaw) * s) * speed;
        const grip = Math.min(1, dt * (body.grounded ? 14 : 5));
        vx += (wantX - vx) * grip;
        vz += (wantZ - vz) * grip;
        if (t.dash) {
          t.dash = false;
          if (on && now - dashAt > DASH_WAIT_MS) {
            dashAt = now;
            const l = Math.hypot(wantX, wantZ);
            dashX = l > 1 ? wantX / l : Math.sin(yaw);
            dashZ = l > 1 ? wantZ / l : Math.cos(yaw);
          }
        }
        const dashing = now - dashAt < DASH_MS;
        const mx = dashing ? dashX * 42 : vx;
        const mz = dashing ? dashZ * 42 : vz;
        const jump = keys.has(' ') || t.jump || tapJump;
        step(world, body, mx * dt, mz * dt, on && jump && !jumpWas, dt);
        jumpWas = jump && !tapJump;
        tapJump = t.tapJump;
        t.tapJump = false;
        if (body.grounded) bob += Math.hypot(vx, vz) * dt * 0.9;
        if (reloadAt && now >= reloadAt) {
          ammo[slot] = gun.mag;
          reloadAt = 0;
        }
        const pull = mouse || t.fire || keys.has('f') || tapFire || t.tapFire;
        if (on && pull && (gun.auto || !fireWas)) fire(now);
        fireWas = mouse || t.fire || keys.has('f');
        tapFire = t.tapFire = false;
        pitch = Math.min(1.45, pitch + kick * Math.min(1, dt * 18));
        kick *= Math.max(0, 1 - dt * 18);
        camera.position.set(body.x, body.y + EYE + (calm ? 0 : Math.sin(bob) * 0.05), body.z);
        camera.rotation.set(pitch, yaw + Math.PI, 0, 'YXZ');
        const fov = aiming ? gun.zoom : dashing && !calm ? 86 : 78;
        camera.fov += (fov - camera.fov) * Math.min(1, dt * 14);
      } else camera.fov = 70;
      camera.updateProjectionMatrix();

      // where everyone is, a moment in the past so they move smoothly
      let left = alive ? 1 : 0;
      for (const o of others.values()) {
        const gap = o.samples.length > 3 ? (o.samples[o.samples.length - 1].at - o.samples[0].at) / (o.samples.length - 1) : 150;
        const s = sampleAt(o.samples, Date.now() - Math.min(400, gap * 1.2));
        const playing = o.p.playing && o.p.lives > 0;
        if (playing) left++;
        o.up = playing && !!s;
        o.rig.group.visible = o.up;
        if (!s || !o.up) continue;
        o.walk += Math.min(1, Math.hypot(s.x - o.x, s.z - o.z)) * 0.9;
        o.x = s.x;
        o.y = s.y;
        o.z = s.z;
        o.yaw += Math.atan2(Math.sin(s.yaw - o.yaw), Math.cos(s.yaw - o.yaw)) * Math.min(1, dt * 14);
        o.rig.group.position.set(o.x, o.y, o.z);
        o.rig.group.rotation.y = o.yaw;
        const swingLeg = Math.sin(o.walk * 2) * 0.6;
        o.rig.legL.rotation.x = swingLeg;
        o.rig.legR.rotation.x = -swingLeg;
        o.rig.armR.rotation.x = -1.3;
        o.rig.armL.rotation.x = -1.1;
        // names don't show through walls (that would give people away)
        const [ex, ey, ez] = [o.x - camera.position.x, o.y + 3 - camera.position.y, o.z - camera.position.z];
        const d = Math.hypot(ex, ey, ez) || 1;
        o.tag.sprite.visible = d < 90 && world.ray(camera.position.x, camera.position.y, camera.position.z, ex / d, ey / d, ez / d, d) > d - 1.2;
      }

      // out, or waiting for the next match: watch someone who's still in
      let watching: string | null = null;
      if (!alive && tick) {
        const inIt = [...others.values()].filter((o) => o.up);
        const o = inIt[watch % Math.max(1, inIt.length)];
        if (o) {
          watching = o.p.name;
          const back = Math.max(1, Math.min(8, world.ray(o.x, o.y + 4, o.z, -Math.sin(o.yaw), 0.1, -Math.cos(o.yaw), 8.5) - 0.5));
          camera.position.lerp(a3.set(o.x - Math.sin(o.yaw) * back, o.y + 4.8, o.z - Math.cos(o.yaw) * back), Math.min(1, dt * 8));
          camera.lookAt(o.x + Math.sin(o.yaw) * 5, o.y + 2.5, o.z + Math.cos(o.yaw) * 5);
        } else {
          const a = calm ? 0 : now / 9000;
          camera.position.set(Math.sin(a) * stage.info.radius * 0.6, 34, Math.cos(a) * stage.info.radius * 0.6);
          camera.lookAt(0, 4, 0);
        }
      }

      const scoped = aiming && slots[slot] === 'lance' && camera.fov < 35;
      guns.forEach((g, i) => {
        g.visible = alive && i === slot && !scoped;
        if (!g.visible) return;
        const blade = slots[i] === 'blade';
        const ease = Math.min(1, dt * 14);
        g.position.x += ((aiming ? 0.02 : 0.36) - g.position.x) * ease;
        g.position.y += (-(aiming ? 0.22 : 0.33) - (reloadAt ? 0.35 : 0) + (calm ? 0 : Math.sin(bob) * 0.012) - g.position.y) * ease;
        g.position.z = -0.62 + (blade ? 0 : swing * 0.09);
        g.rotation.x = blade ? 0.5 - swing * 1.3 : swing * 0.07;
      });
      swing = Math.max(0, swing - dt * 7);

      // flying shells
      for (let i = shells.length - 1; i >= 0; i--) {
        const s = shells[i];
        const p = s.mesh.position;
        const go = Math.min(s.left, BLAST.speed * dt);
        let far = Math.min(go, world.ray(p.x, p.y, p.z, s.dx, s.dy, s.dz, go + 0.01));
        let end = far < go || s.left <= go;
        if (s.mine)
          for (const o of others.values()) {
            const hit = o.up ? hitBody(p.x, p.y, p.z, s.dx, s.dy, s.dz, o.x, o.y, o.z) : null;
            if (hit && hit.t <= far) {
              far = hit.t;
              end = true;
            }
          }
        p.set(p.x + s.dx * far, p.y + s.dy * far, p.z + s.dz * far);
        s.left -= go;
        s.mesh.rotation.y += dt * 12;
        if (!end) continue;
        boom(p.x, p.y, p.z);
        if (s.mine && alive) {
          for (const [pid, o] of others) {
            const d = Math.hypot(o.x - p.x, o.y + 1.6 - p.y, o.z - p.z);
            if (!o.up || o.p.safe || d > BLAST.radius) continue;
            hits.push({ t: pid, w: 'comet', b: 1, h: 0, k: Math.max(0.35, 1.15 - d / BLAST.radius) });
            marked(false);
          }
          // your own blast throws you up (it doesn't hurt): a way to reach high places
          const d = Math.hypot(body.x - p.x, body.y + 1 - p.y, body.z - p.z);
          if (d < BLAST.radius) {
            body.vy = Math.max(body.vy, 17 * (1.1 - d / BLAST.radius));
            body.grounded = false;
            body.coyote = 0;
          }
        }
        scene.remove(s.mesh);
        dispose(s.mesh);
        shells.splice(i, 1);
      }
      for (let i = fx.length - 1; i >= 0; i--) {
        const f = fx[i];
        const k = (now - f.born) / f.life;
        if (k < 1) f.run?.(Math.max(0, k), dt);
        else {
          scene.remove(f.obj);
          dispose(f.obj);
          fx.splice(i, 1);
        }
      }
      if (flashRef.current) {
        const o = Number(flashRef.current.style.opacity) || 0;
        if (o > 0) flashRef.current.style.opacity = String(Math.max(0, o - dt * 1.3));
      }

      look.update(calm ? 0 : now / 1000, radius);
      renderer.render(scene, camera);

      // ----- the numbers on the screen -----
      const count = tick ? (ms < 0 ? Math.ceil(-ms / 1000) : 0) : 9;
      if (count !== lastCount) {
        if (count < 4 && lastCount !== 99) sounds.beep(count === 0);
        if (count === 0 && lastCount < 9) shout('GO!');
        lastCount = count;
      }
      const secs = (v: number) => `${Math.floor(v / 60000)}:${String(Math.floor((v % 60000) / 1000)).padStart(2, '0')}`;
      const at = alive ? body : camera.position;
      const gun = WEAPONS[slots[slot]];
      const mine = tick?.players.find((p) => p.id === me);
      const next: Hud = {
        hp,
        lives,
        kills: mine?.kills ?? 0,
        alive: left,
        slot,
        ammo: gun.mag ? ammo[slot] : -1,
        reloading: !!reloadAt,
        count,
        go: on,
        ring: ms < ring.t0 ? `Ring closes in ${secs(ring.t0 - Math.max(0, ms))}` : ms < ring.t1 ? `Ring closing: ${secs(ring.t1 - ms)}` : 'Ring closed!',
        outside: alive && on && Math.hypot(at.x, at.z) > radius,
        safe: !!mine?.safe && on,
        dash: Math.max(0, Math.ceil((DASH_WAIT_MS - (now - dashAt)) / 1000)),
        zoomed: scoped,
        locked: locked(),
        offline: fails > 3,
        watching: alive ? null : watching ?? (tick && !over ? '' : null),
      };
      const key = JSON.stringify(next);
      if (key !== lastHud) {
        lastHud = key;
        setHud(next);
      }
      if (now - mapAt > 120) {
        mapAt = now;
        drawMap(mapRef.current, at.x, at.z, alive ? yaw : null, radius);
      }
    }
    function drawMap(c: HTMLCanvasElement | null, x: number, z: number, facing: number | null, radius: number) {
      const g = c?.getContext('2d');
      if (!c || !g) return;
      const R = stage.info.radius;
      const k = c.width / (R * 2 + 8);
      // seen from above with x growing to the left, so that it matches turning left and right
      const X = (v: number) => c.width / 2 - v * k;
      const Y = (v: number) => c.height / 2 - v * k;
      g.clearRect(0, 0, c.width, c.height);
      g.fillStyle = 'rgba(2,6,23,0.75)';
      g.beginPath();
      g.arc(c.width / 2, c.height / 2, R * k, 0, 7);
      g.fill();
      for (const b of stage.blocks) {
        if (b.glow || b.top < 1) continue;
        g.fillStyle = `rgba(148,163,184,${Math.min(0.85, 0.25 + b.top * 0.05)})`;
        g.fillRect(X(b.x + b.w / 2), Y(b.z + b.d / 2), Math.max(1, b.w * k), Math.max(1, b.d * k));
      }
      g.strokeStyle = '#fb7185';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(c.width / 2, c.height / 2, Math.max(1, radius * k), 0, 7);
      g.stroke();
      if (facing === null) return;
      g.save();
      g.translate(X(x), Y(z));
      g.rotate(-facing);
      g.fillStyle = '#67e8f9';
      g.beginPath();
      g.moveTo(0, -7);
      g.lineTo(5, 5);
      g.lineTo(-5, 5);
      g.fill();
      g.restore();
    }
    raf = requestAnimationFrame(frame);
    // only while developing: lets the automatic tests steer
    if (process.env.NODE_ENV !== 'production')
      (window as unknown as Record<string, unknown>).__royale = {
        body,
        others,
        world,
        face: (y: number, p: number) => {
          yaw = y;
          pitch = p;
        },
        info: () => ({ yaw, pitch, lives, hp, alive, ms: matchMs(), slot, ammo: [...ammo], over, frames: renderer.info.render.frame, calls: renderer.info.render.calls }),
      };

    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
      document.removeEventListener('mousemove', move);
      canvas.removeEventListener('mousedown', press);
      window.removeEventListener('mouseup', release);
      canvas.removeEventListener('wheel', wheel);
      canvas.removeEventListener('contextmenu', menu);
      if (document.pointerLockElement === canvas) document.exitPointerLock?.();
      for (const o of others.values()) dispose(o.rig.group);
      for (const s of shells) dispose(s.mesh);
      for (const f of fx) dispose(f.obj);
      guns.forEach(dispose);
      look.dispose();
      sounds.close();
      renderer.dispose();
    };
  }, [code, round, stageId, me, weapon]);

  const slots: WeaponId[] = [weapon, 'spark', 'blade'];
  // one finger at a time turns you (the empty part of the screen, or the fire button, so you can aim while firing)
  const finger = useRef<{ id: number; x: number; y: number } | null>(null);
  const grab = (e: ReactPointerEvent<HTMLElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    finger.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };
  const drag = (e: ReactPointerEvent) => {
    const f = finger.current;
    if (!f || f.id !== e.pointerId) return;
    touch.current.lookX += e.clientX - f.x;
    touch.current.lookY += e.clientY - f.y;
    finger.current = { id: f.id, x: e.clientX, y: e.clientY };
  };
  const drop = (e: ReactPointerEvent) => {
    if (finger.current?.id === e.pointerId) finger.current = null;
  };
  if (error) return <p className="event-error">{error}</p>;
  const out = hud.watching !== null;
  return (
    <div className="royale-stage">
      <canvas ref={canvasRef} className="royale-canvas" />
      <div ref={flashRef} className="royale-flash" />
      {hud.zoomed && <div className="royale-scope" />}
      {!out && <div className="royale-cross" aria-hidden="true" />}
      <div ref={markRef} className="royale-mark" aria-hidden="true" />

      <div className="royale-top">
        <canvas ref={mapRef} width={150} height={150} className="royale-map" aria-label="Map of the stage" />
        <div className="royale-info">
          <strong>👥 {hud.alive} left</strong>
          <span className={hud.outside ? 'danger' : ''}>{hud.ring}</span>
          {hud.offline && <span className="danger">📶 Reconnecting…</span>}
        </div>
        <ul className="royale-feed">
          {feed.map((f) => (
            <li key={f.n}>{f.text}</li>
          ))}
        </ul>
      </div>

      {hud.outside && <div className="royale-warn">⚠ Get back inside the ring!</div>}
      {hud.count > 0 && <div className="royale-count">{hud.count > 6 ? 'Getting ready…' : hud.count}</div>}
      {big && hud.count === 0 && (
        <div key={big.id} className="royale-big">
          {big.text}
        </div>
      )}
      {!!hud.watching && <div className="royale-watching">👁 Watching {hud.watching}. Click for the next player.</div>}

      {!out && (
        <div className="royale-bottom">
          <div className="royale-life">
            <span aria-label={`${hud.lives} lives`}>
              {'❤️'.repeat(Math.max(0, hud.lives))}
              {'🖤'.repeat(Math.max(0, LIVES - hud.lives))}
            </span>
            <div className={`royale-hp${hud.safe ? ' safe' : ''}`}>
              <i style={{ width: `${hud.hp}%` }} />
              <b>{hud.safe ? '🛡 Safe' : hud.hp}</b>
            </div>
            <small>
              🎯 {hud.kills} · dash {hud.dash > 0 ? `${hud.dash}s` : 'ready'}
            </small>
          </div>
          <div className="royale-guns">
            {slots.map((w, i) => (
              <div key={w} className={i === hud.slot ? 'on' : ''} style={{ borderColor: WEAPONS[w].color }}>
                <span>{WEAPONS[w].icon}</span>
                <small>
                  {i + 1} {WEAPONS[w].name}
                </small>
              </div>
            ))}
            <strong>{hud.reloading ? 'Reloading…' : hud.ammo < 0 ? '∞' : `${hud.ammo}/${WEAPONS[slots[hud.slot]].mag}`}</strong>
          </div>
        </div>
      )}
      {hud.go && !hud.locked && !out && <div className="royale-click">Click to aim with the mouse</div>}

      {!out && (
        <>
          <div className="royale-look" onPointerDown={grab} onPointerMove={drag} onPointerUp={drop} onPointerCancel={drop} />
          <FixedStick
            onMove={(x, y) => {
              touch.current.x = x;
              touch.current.y = y;
            }}
          />
          <div className="royale-buttons">
            {(
              [
                ['reload', '↻', 'Reload'],
                ['next', '⇄', 'Next weapon'],
                ['dash', '⇢', 'Dash'],
                ['aim', '⌖', 'Aim'],
                ['jump', '⤒', 'Jump'],
                ['fire', '🔫', 'Fire'],
              ] as const
            ).map(([k, icon, label]) => {
              const off = (e: ReactPointerEvent) => {
                if (k === 'fire' || k === 'jump') touch.current[k] = false;
                if (k === 'fire') drop(e);
              };
              return (
                <button
                  key={k}
                  type="button"
                  aria-label={label}
                  className={k}
                  onPointerDown={(e) => {
                    if (k === 'fire') grab(e);
                    else e.preventDefault();
                    touch.current[k] = k === 'aim' ? !touch.current.aim : true;
                    if (k === 'fire') touch.current.tapFire = true;
                    if (k === 'jump') touch.current.tapJump = true;
                  }}
                  onPointerMove={k === 'fire' ? drag : undefined}
                  onPointerUp={off}
                  onPointerCancel={off}
                  onContextMenu={(e) => e.preventDefault()}
                >
                  {icon}
                </button>
              );
            })}
          </div>
        </>
      )}
      <p className="royale-help">
        WASD move · Space jump · Shift dash · Click fire · Right click aim · R reload · 1 2 3 or wheel: change weapon · Esc frees the mouse. Health comes back {REGEN_AFTER_MS / 1000}s after the last hit.
      </p>
    </div>
  );
}
