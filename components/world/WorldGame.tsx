'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import FixedStick from '../FixedStick';
import FloatingStick from '../FloatingStick';
import WorldMap, { type MapMarker } from './WorldMap';
import { ItemBook, MonsterBook } from './Catalogs';
import { CHARACTERS, type Appearance } from '../rpg/pixelArt';
import { rarityOf } from '../rpg/gacha';
import { overallPower } from '../rpg/progression';
import { getSignatureWeapon } from '../rpg/weapons';
import { GRAPHIC_HEROES } from '../rpg/spectacle';
import {
  BIOMES,
  HOUSE_BY_ID,
  ISLANDS,
  type Island,
  LANDMARKS,
  START_TOWN,
  TOWNS,
  decodeSeen,
  emptySeen,
  encodeSeen,
  groundHeight,
  islandAt,
  mergeSeen,
  biomeAt,
  reveal,
  spawnOf,
  townAt,
  SEA_LEVEL,
} from './atlas';
import { MONSTER_BY_ID, MONSTERS, type Monster, SPAWNS, type Spawn } from './monsters';
import { type Chest, ITEM_BY_ID, ITEMS, RARITY, activeChests } from './items';
import { CHUNK, buildAvatar, buildChest, buildLandmark, buildMonster, buildScenery, buildTerrain, buildTown, disposeShared, makeTag, type Tag } from './builders';
import { ATTACK_COOLDOWN_S, ATTACK_REACH, SKILL_COOLDOWN_S, SKILL_RADIUS, levelFromXp, playerDamage, playerMaxHp, skillDamage, xpToReach } from './rules';

// The open world: 19 islands in one shared world. Third person, with towns you can move into, 22 monsters, item cards
// to find, PvP you can switch on, and a map that fills in as you explore. Graphic characters bring giant effects, and
// everything they defeat breaks apart and vanishes.

interface Hud {
  hp: number;
  maxHp: number;
  level: number;
  xp: number;
  from: number;
  to: number;
  skill: number;
  place: string;
  action: string | null;
  pvp: boolean;
  online: number;
  cds: number[];
  boosts: { icon: string; left: number }[];
}
interface Props {
  heroId: string;
  appearance: Appearance;
  heroLevel: number;
  me: { id: string; name: string } | null;
  startIsland: string;
  onChangeHero: () => void;
}
interface Ctl {
  travel: (island: Island) => void;
  setPvp: (on: boolean) => void;
  useSlot: (i: number) => void;
  interact: () => void;
  state: () => { x: number; z: number; seen: Uint8Array; others: MapMarker[]; house: { x: number; z: number } | null };
}
interface Foe {
  spawn: Spawn;
  m: Monster;
  rig: ReturnType<typeof buildMonster>;
  tag: Tag;
  x: number;
  z: number;
  hp: number;
  max: number;
  hitCd: number;
  shotCd: number;
  wander: { x: number; z: number; t: number };
  hurt: number;
  phase: number;
}
interface Remote {
  id: string;
  name: string;
  avatar: ReturnType<typeof buildAvatar>;
  tag: Tag;
  tx: number;
  tz: number;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  level: number;
  pvp: boolean;
  hero: string;
}
interface Bit {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
}
interface Fx {
  obj: THREE.Object3D;
  life: number;
  max: number;
  update: (k: number) => void;
}

const LOCAL_SAVE = 'timeCrystalWorldGuest';
const STICK_KEY = 'timeCrystalWorldStick';
const bar3 = (a: string[]) => [a[0] ?? '', a[1] ?? '', a[2] ?? ''];

function floating(text: string, color: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 56;
  const g = canvas.getContext('2d');
  if (g) {
    g.font = 'bold 36px sans-serif';
    g.textAlign = 'center';
    g.lineWidth = 6;
    g.strokeStyle = '#0f172a';
    g.fillStyle = color;
    g.strokeText(text, 80, 40);
    g.fillText(text, 80, 40);
  }
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthTest: false }));
  sprite.scale.set(3.4, 1.2, 1);
  sprite.renderOrder = 12;
  return sprite;
}

export default function WorldGame({ heroId, appearance, heroLevel, me, startIsland, onChangeHero }: Props) {
  const holderRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const flashRef = useRef<HTMLDivElement | null>(null);
  const ctl = useRef<Ctl | null>(null);
  const input = useRef({ moveX: 0, moveY: 0, attack: false, skill: false, jump: false });
  const panelRef = useRef<string | null>(null);
  const [panel, setPanel] = useState<'map' | 'monsters' | 'items' | null>(null);
  const [hud, setHud] = useState<Hud>({ hp: 100, maxHp: 100, level: 1, xp: 0, from: 0, to: 60, skill: 0, place: '', action: null, pvp: false, online: 1, cds: [0, 0, 0], boosts: [] });
  const [toast, setToast] = useState<{ text: string; id: number } | null>(null);
  const [kills, setKills] = useState<Record<string, number>>({});
  const [owned, setOwned] = useState<string[]>([]);
  const [bar, setBar] = useState<string[]>(['', '', '']);
  const [catalog, setCatalog] = useState<{ id: string; owners: number; cap: number }[]>([]);
  const [stick, setStick] = useState<'easy' | 'fixed'>('easy');
  const [full, setFull] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mapTick, setMapTick] = useState(0);
  const barRef = useRef<string[]>(['', '', '']);
  const ownedRef = useRef<string[]>([]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STICK_KEY);
      if (saved === 'fixed' || saved === 'easy') setStick(saved);
    } catch {
      /* the default */
    }
  }, []);
  useEffect(() => {
    panelRef.current = panel;
  }, [panel]);

  const refreshCatalog = useCallback(async () => {
    if (!me) return;
    try {
      const r = await fetch('/api/world/items', { cache: 'no-store' });
      if (!r.ok) return;
      const d = await r.json();
      setCatalog(d.catalog ?? []);
      setOwned(d.mine ?? []);
      ownedRef.current = d.mine ?? [];
    } catch {
      /* offline */
    }
  }, [me]);

  function toggleFull() {
    const el = holderRef.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen?.();
    else if (el.requestFullscreen) void el.requestFullscreen().catch(() => setFull((f) => !f));
    else setFull((f) => !f); // a phone browser that can't: fill the window instead
  }
  useEffect(() => {
    const on = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);
  // a live map while it's open
  useEffect(() => {
    if (panel !== 'map') return;
    const t = window.setInterval(() => setMapTick((n) => n + 1), 700);
    return () => window.clearInterval(t);
  }, [panel]);

  useEffect(() => {
    const holder = holderRef.current;
    const canvas = canvasRef.current;
    if (!holder || !canvas) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    } catch {
      setError('Your device couldn’t start 3D graphics.');
      return;
    }
    const signedIn = !!me;
    const myName = me?.name ?? 'Guest';
    const hero = CHARACTERS.find((c) => c.id === heroId) ?? CHARACTERS[0];
    const weapon = getSignatureWeapon(heroId);
    const graphic = GRAPHIC_HEROES[heroId];
    const power = Math.min(2.2, Math.max(0.8, overallPower(rarityOf(heroId), heroLevel) / 420));
    const baseSpeed = Math.min(11, Math.max(6.5, 7.5 * (140 / hero.stats.moveMs)));
    const effectColor = graphic?.color ?? weapon.color;
    const glowColor = graphic?.glow ?? weapon.color;

    renderer.setPixelRatio(Math.min(1.75, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#7dd3fc');
    scene.fog = new THREE.Fog('#bae6fd', 80, 230);
    const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 520);
    scene.add(new THREE.HemisphereLight('#e0f2fe', '#3f6212', 0.95));
    const sun = new THREE.DirectionalLight('#fff7ed', 1.35);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 140 });
    scene.add(sun, sun.target);
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(1500, 1500), new THREE.MeshStandardMaterial({ color: '#0ea5e9', transparent: true, opacity: 0.84, roughness: 0.25, metalness: 0.2 }));
    sea.rotation.x = -Math.PI / 2;
    scene.add(sea);

    // ----- the ground arrives in chunks around you -----
    const chunks = new Map<string, { terrain: THREE.Mesh | null; scenery: THREE.Group }>();
    const queue: [number, number][] = [];
    const R = 2;
    const key = (cx: number, cz: number) => `${cx},${cz}`;
    function buildOne() {
      const next = queue.shift();
      if (!next) return;
      const [cx, cz] = next;
      if (chunks.has(key(cx, cz))) return;
      const terrain = buildTerrain(cx, cz);
      const scenery = terrain ? buildScenery(cx, cz) : new THREE.Group();
      if (terrain) scene.add(terrain);
      scene.add(scenery);
      chunks.set(key(cx, cz), { terrain, scenery });
    }
    function wantChunks(px: number, pz: number) {
      const ccx = Math.floor(px / CHUNK);
      const ccz = Math.floor(pz / CHUNK);
      const wanted: [number, number][] = [];
      for (let dx = -R; dx <= R; dx++) for (let dz = -R; dz <= R; dz++) if (!chunks.has(key(ccx + dx, ccz + dz)) && !queue.some((q) => q[0] === ccx + dx && q[1] === ccz + dz)) wanted.push([ccx + dx, ccz + dz]);
      wanted.sort((a, b) => Math.hypot(a[0] - ccx, a[1] - ccz) - Math.hypot(b[0] - ccx, b[1] - ccz));
      queue.push(...wanted);
      for (const [k, c] of chunks) {
        const [x, z] = k.split(',').map(Number);
        if (Math.abs(x - ccx) > R + 1 || Math.abs(z - ccz) > R + 1) {
          if (c.terrain) {
            scene.remove(c.terrain);
            c.terrain.geometry.dispose();
          }
          scene.remove(c.scenery);
          c.scenery.children.forEach((o) => (o as THREE.InstancedMesh).dispose?.());
          chunks.delete(k);
        }
      }
    }

    // ----- towns, houses and landmarks -----
    const houseTags = new Map<string, Tag>();
    for (const town of TOWNS) {
      scene.add(buildTown(town));
      for (const h of town.houses) {
        const tag = makeTag('Free house', `needs level ${town.minLevel}`, 1, '#e2e8f0');
        tag.sprite.position.set(h.x, groundHeight(h.x, h.z) + 7, h.z);
        scene.add(tag.sprite);
        houseTags.set(h.id, tag);
      }
      const label = makeTag(town.name, 'Safe town', 1, '#fde047');
      label.sprite.position.set(town.x, groundHeight(town.x, town.z) + 9, town.z);
      label.sprite.scale.set(8, 2.5, 1);
      scene.add(label.sprite);
    }
    for (const l of LANDMARKS) scene.add(buildLandmark(l));

    // ----- you -----
    const startAt = ISLANDS.find((i) => i.id === startIsland) ?? ISLANDS[0];
    const spawnPoint = spawnOf(startAt);
    const player = { x: spawnPoint.x, z: spawnPoint.z, y: 0, vy: 0, yaw: Math.PI, hp: 100, max: 100, attack: 0, skill: 0, regen: 0, swing: 0, grounded: true, dead: 0, pvp: false, swim: false };
    player.y = groundHeight(player.x, player.z);
    const avatar = buildAvatar(heroId, appearance);
    scene.add(avatar.group);
    const myTag = makeTag(myName, 'Lv 1', 1, '#fde68a');
    myTag.sprite.position.y = 4.9;
    avatar.group.add(myTag.sprite);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) queue.push([Math.floor(player.x / CHUNK) + dx, Math.floor(player.z / CHUNK) + dz]);
    for (let i = 0; i < 9; i++) buildOne();
    wantChunks(player.x, player.z);

    // ----- effects -----
    const bits: Bit[] = [];
    const fx: Fx[] = [];
    const bitGeo = new THREE.BoxGeometry(0.4, 0.4, 0.4);
    function shatter(x: number, y: number, z: number, count: number, color: string, glow: string) {
      for (let i = 0; i < count; i++) {
        const mesh = new THREE.Mesh(bitGeo, new THREE.MeshBasicMaterial({ color: i % 3 ? color : glow, transparent: true }));
        mesh.position.set(x, y, z);
        const a = Math.random() * Math.PI * 2;
        const v = 3 + Math.random() * 5;
        scene.add(mesh);
        bits.push({ mesh, vx: Math.cos(a) * v, vy: 4 + Math.random() * 6, vz: Math.sin(a) * v, life: 0.9, max: 0.9 });
      }
    }
    function addFx(obj: THREE.Object3D, seconds: number, update: (k: number) => void) {
      scene.add(obj);
      fx.push({ obj, life: seconds, max: seconds, update });
    }
    function ring(x: number, z: number, radius: number, color: string, seconds: number) {
      const mesh = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48), new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, Math.max(groundHeight(x, z), SEA_LEVEL) + 0.35, z);
      addFx(mesh, seconds, (k) => {
        mesh.scale.setScalar(Math.max(0.1, radius * k));
        (mesh.material as THREE.MeshBasicMaterial).opacity = 1 - k;
      });
    }
    function pillar(x: number, z: number, color: string, seconds: number, tall: number) {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, tall, 12, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
      mesh.position.set(x, Math.max(groundHeight(x, z), SEA_LEVEL) + tall / 2, z);
      addFx(mesh, seconds, (k) => {
        mesh.scale.set(1 - k * 0.6, 1, 1 - k * 0.6);
        (mesh.material as THREE.MeshBasicMaterial).opacity = 0.75 * (1 - k);
      });
    }
    function number(x: number, y: number, z: number, text: string, color: string) {
      const sprite = floating(text, color);
      sprite.position.set(x, y, z);
      addFx(sprite, 0.9, (k) => {
        sprite.position.y = y + k * 2.4;
        (sprite.material as THREE.SpriteMaterial).opacity = 1 - k * k;
      });
    }
    const flash = (strength: number) => {
      if (flashRef.current) {
        flashRef.current.style.background = glowColor;
        flashRef.current.style.opacity = String(strength);
      }
    };
    let toastId = 0;
    const say = (text: string) => setToast({ text, id: ++toastId });

    // ----- your progress: XP, the map, the monster book, your items -----
    let xp = 0;
    let unsavedXp = 0;
    let seen = emptySeen();
    let seenDirty = false;
    const killBook: Record<string, number> = {};
    const unsavedKills: Record<string, number> = {};
    let houses: Record<string, string> = {};
    let myHouse: string | null = null;
    const level = () => levelFromXp(xp);
    const effects = { speed: 0, speedMult: 1, dmg: 0, dmgMult: 1, jump: 0, jumpMult: 1, xp: 0, xpMult: 1, magnet: 0, magnetR: 0, ghost: 0, maxHp: 0, maxMult: 1, guard: 0, guardMult: 1, shield: 0, shieldUntil: 0 };
    const cdUntil: Record<string, number> = {};
    const maxHpNow = () => Math.round(playerMaxHp(level()) * (effects.maxHp > Date.now() ? effects.maxMult : 1));

    async function loadProgress() {
      try {
        if (signedIn) {
          const r = await fetch('/api/world', { cache: 'no-store' });
          if (r.ok) {
            const d = await r.json();
            xp = d.xp ?? 0;
            seen = decodeSeen(d.seen);
            Object.assign(killBook, d.monsters ?? {});
            barRef.current = bar3(d.bar ?? []);
            setBar(barRef.current);
            ownedRef.current = d.items ?? [];
            setOwned(d.items ?? []);
            myHouse = d.house ?? null;
          }
        } else {
          const local = JSON.parse(window.localStorage.getItem(LOCAL_SAVE) ?? '{}');
          xp = Math.max(0, Number(local.xp) || 0);
          seen = decodeSeen(local.seen);
          Object.assign(killBook, local.monsters ?? {});
        }
      } catch {
        /* start fresh */
      }
      setKills({ ...killBook });
      player.max = maxHpNow();
      player.hp = player.max;
      reveal(seen, player.x, player.z, 80);
      seenDirty = true;
    }
    async function saveProgress(keepalive = false) {
      const gained = unsavedXp;
      const bookDelta = { ...unsavedKills };
      if (!gained && !seenDirty && !Object.keys(bookDelta).length) return;
      unsavedXp = 0;
      for (const k of Object.keys(unsavedKills)) delete unsavedKills[k];
      seenDirty = false;
      try {
        if (signedIn) {
          const r = await fetch('/api/world', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ gained, seen: encodeSeen(seen), monsters: bookDelta, bar: barRef.current.filter(Boolean) }), keepalive });
          if (!r.ok) throw new Error('not saved');
        } else window.localStorage.setItem(LOCAL_SAVE, JSON.stringify({ xp, seen: encodeSeen(seen), monsters: killBook }));
      } catch {
        unsavedXp += gained;
        for (const [k, n] of Object.entries(bookDelta)) unsavedKills[k] = (unsavedKills[k] ?? 0) + n;
        seenDirty = true;
      }
    }
    function gain(amount: number, x: number, z: number) {
      const before = level();
      const got = Math.max(1, Math.round(amount * (effects.xp > Date.now() ? effects.xpMult : 1)));
      xp += got;
      unsavedXp += got;
      number(x, Math.max(groundHeight(x, z), 0) + 4, z, `+${got} XP`, '#fde047');
      if (level() > before) {
        player.max = maxHpNow();
        player.hp = player.max;
        say(`⭐ Level ${level()}!`);
        ring(player.x, player.z, 7, '#fde047', 0.9);
        shatter(player.x, player.y + 2, player.z, 24, '#fde047', '#ffffff');
      }
    }
    const xpOf = (m: Monster) => {
      const gap = level() - m.level;
      return Math.round(m.xp * (gap <= 2 ? 1 : Math.max(0.1, 1 - (gap - 2) * 0.12)));
    };
    loadProgress();

    // ----- monsters -----
    const foes = new Map<string, Foe>();
    const deadUntil = new Map<string, number>();
    const shots: { mesh: THREE.Mesh; vx: number; vz: number; vy: number; life: number; damage: number }[] = [];
    function syncFoes() {
      const now = Date.now();
      for (const s of SPAWNS) {
        const d = Math.hypot(s.x - player.x, s.z - player.z);
        const have = foes.get(s.id);
        if (have && d > 240) {
          scene.remove(have.rig.group);
          (have.rig.body.material as THREE.Material).dispose();
          foes.delete(s.id);
        } else if (!have && d < 170 && (deadUntil.get(s.id) ?? 0) < now) {
          const m = MONSTER_BY_ID.get(s.kind)!;
          const rig = buildMonster(m);
          const tag = makeTag(m.name, `Lv ${m.level}`, 1, '#ffffff');
          tag.sprite.position.y = rig.height + 1.6;
          rig.group.add(tag.sprite);
          rig.group.position.set(s.x, groundHeight(s.x, s.z), s.z);
          scene.add(rig.group);
          foes.set(s.id, { spawn: s, m, rig, tag, x: s.x, z: s.z, hp: m.hp, max: m.hp, hitCd: 0, shotCd: 2, wander: { x: s.x, z: s.z, t: 0 }, hurt: 0, phase: Math.random() * 6 });
        }
      }
    }
    function hurtMe(amount: number) {
      if (player.dead > 0) return;
      let dmg = amount * (effects.guard > Date.now() ? effects.guardMult : 1);
      if (effects.shield > 0 && effects.shieldUntil > Date.now()) {
        const soaked = Math.min(effects.shield, dmg);
        effects.shield -= soaked;
        dmg -= soaked;
      }
      if (dmg <= 0) return;
      player.hp -= dmg;
      player.regen = 0;
      number(player.x, player.y + 4.4, player.z, `-${Math.round(dmg)}`, '#f87171');
      if (player.hp <= 0) die();
    }
    function respawnPoint() {
      const mine = myHouse ? HOUSE_BY_ID.get(myHouse) : null;
      if (mine) return { x: mine.house.x, z: mine.house.z + 4 };
      const town = [...TOWNS].sort((a, b) => Math.hypot(a.x - player.x, a.z - player.z) - Math.hypot(b.x - player.x, b.z - player.z))[0] ?? START_TOWN;
      return { x: town.x, z: town.z + 3 };
    }
    function die() {
      player.dead = 3.2;
      avatar.group.visible = false;
      shatter(player.x, player.y + 2, player.z, 18, '#f87171', '#ffffff');
      say('You were defeated. Waking up at home…');
    }
    function hurtFoe(f: Foe, amount: number, big = false) {
      if (f.hp <= 0) return;
      f.hp -= amount;
      f.hurt = 0.2;
      f.tag.set(f.m.name, `Lv ${f.m.level}`, Math.max(0, f.hp / f.max), '#ffffff');
      number(f.x, groundHeight(f.x, f.z) + f.rig.height + 0.6, f.z, String(amount), big ? effectColor : '#ffffff');
      if (f.hp > 0) return;
      // it comes apart and vanishes
      f.rig.group.visible = false;
      deadUntil.set(f.spawn.id, Date.now() + 22000);
      foes.delete(f.spawn.id);
      scene.remove(f.rig.group);
      (f.rig.body.material as THREE.Material).dispose();
      shatter(f.x, groundHeight(f.x, f.z) + f.rig.height / 2, f.z, graphic ? 28 : 12, graphic ? effectColor : f.m.color, glowColor);
      killBook[f.m.id] = (killBook[f.m.id] ?? 0) + 1;
      unsavedKills[f.m.id] = (unsavedKills[f.m.id] ?? 0) + 1;
      if (killBook[f.m.id] === 1) say(`📖 New in your monster book: ${f.m.name}`);
      setKills({ ...killBook });
      gain(xpOf(f.m), f.x, f.z);
    }

    // ----- other players, all in one world -----
    const remotes = new Map<string, Remote>();
    let online = 1;
    async function presence() {
      if (!signedIn || document.hidden) return;
      try {
        const r = await fetch('/api/world/presence', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ x: player.x, z: player.z, yaw: player.yaw, hp: Math.max(0, Math.round(player.hp)), maxHp: player.max, hero: heroId, pvp: player.pvp }) });
        if (!r.ok) return;
        const d = await r.json();
        if (d.hurt > 0) hurtMe(d.hurt);
        const ids = new Set<string>();
        for (const o of d.others as { id: string; name: string; hero: string; x: number; z: number; yaw: number; hp: number; maxHp: number; level: number; pvp: boolean }[]) {
          ids.add(o.id);
          let rem = remotes.get(o.id);
          if (!rem || rem.hero !== o.hero) {
            if (rem) scene.remove(rem.avatar.group);
            const av = buildAvatar(o.hero, 'human');
            const tag = makeTag(o.name, '', 1, '#ffffff');
            tag.sprite.position.y = 4.9;
            av.group.add(tag.sprite);
            scene.add(av.group);
            rem = { id: o.id, name: o.name, avatar: av, tag, tx: o.x, tz: o.z, x: o.x, z: o.z, yaw: o.yaw, hp: o.hp, maxHp: o.maxHp, level: o.level, pvp: o.pvp, hero: o.hero };
            remotes.set(o.id, rem);
          }
          Object.assign(rem, { tx: o.x, tz: o.z, hp: o.hp, maxHp: o.maxHp, level: o.level, pvp: o.pvp, name: o.name });
          rem.yaw = o.yaw;
        }
        for (const [id, rem] of remotes) {
          if (!ids.has(id)) {
            scene.remove(rem.avatar.group);
            remotes.delete(id);
          }
        }
        online = remotes.size + 1;
      } catch {
        /* the next one will do */
      }
    }
    async function loadHouses() {
      if (!signedIn) return;
      try {
        const r = await fetch('/api/world/houses', { cache: 'no-store' });
        if (!r.ok) return;
        const d = await r.json();
        houses = d.houses ?? {};
        myHouse = d.mine ?? null;
        for (const [id, tag] of houseTags) {
          const found = HOUSE_BY_ID.get(id)!;
          const who = houses[id];
          tag.set(who ? who : 'Free house', who ? (id === myHouse ? 'Your house' : 'lives here') : `needs level ${found.town.minLevel}`, 1, who ? (id === myHouse ? '#fde047' : '#ffffff') : '#e2e8f0');
        }
      } catch {
        /* offline */
      }
    }

    // ----- chests: items turn up at random -----
    const chestObjs = new Map<string, { chest: Chest; mesh: THREE.Group }>();
    const claimed = new Set<string>();
    const claiming = new Set<string>();
    function syncChests() {
      const now = Date.now();
      const wanted = activeChests(now).filter((c) => !claimed.has(c.key) && Math.hypot(c.x - player.x, c.z - player.z) < 230);
      const wantedKeys = new Set(wanted.map((c) => c.key));
      for (const [k, o] of chestObjs) {
        if (!wantedKeys.has(k)) {
          scene.remove(o.mesh);
          chestObjs.delete(k);
        }
      }
      for (const c of wanted) {
        if (chestObjs.has(c.key)) continue;
        const item = ITEM_BY_ID.get(c.item)!;
        const mesh = buildChest(RARITY[item.rarity].color);
        mesh.position.set(c.x, groundHeight(c.x, c.z), c.z);
        scene.add(mesh);
        chestObjs.set(c.key, { chest: c, mesh });
      }
    }
    async function claim(c: Chest) {
      if (!signedIn) return say('Sign in to collect item cards.');
      claiming.add(c.key);
      try {
        const r = await fetch('/api/world/items', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'claim', key: c.key, x: player.x, z: player.z }) });
        const d = await r.json().catch(() => ({}));
        claimed.add(c.key);
        if (!r.ok) return say(d?.error ?? 'The chest was empty.');
        const item = ITEM_BY_ID.get(d.item);
        if (d.new && item) {
          ownedRef.current = [...ownedRef.current, item.id];
          setOwned(ownedRef.current);
          if (barRef.current.filter(Boolean).length < 3 && !barRef.current.includes(item.id)) {
            const next = [...barRef.current];
            next[next.indexOf('')] = item.id;
            barRef.current = next;
            setBar(next);
            seenDirty = true;
          }
          say(`🎴 New card: ${item.icon} ${item.name} (${RARITY[item.rarity].name})`);
          shatter(player.x, player.y + 2, player.z, 22, RARITY[item.rarity].color, '#ffffff');
        } else {
          if (d.xp) gain(d.xp, player.x, player.z), (unsavedXp -= d.xp); // already added by the server
          say(d.message ?? 'Collected.');
        }
        void refreshCatalog();
      } catch {
        say('The chest couldn’t be opened. Try again.');
      } finally {
        claiming.delete(c.key);
      }
    }

    // ----- items you can use -----
    function applyItem(id: string) {
      const item = ITEM_BY_ID.get(id);
      if (!item) return;
      const until = Date.now() + item.seconds * 1000;
      switch (item.effect) {
        case 'speed': Object.assign(effects, { speed: until, speedMult: item.power }); break;
        case 'damage': Object.assign(effects, { dmg: until, dmgMult: item.power }); break;
        case 'jump': Object.assign(effects, { jump: until, jumpMult: item.power }); break;
        case 'xp': Object.assign(effects, { xp: until, xpMult: item.power }); break;
        case 'magnet': Object.assign(effects, { magnet: until, magnetR: item.power }); break;
        case 'ghost': effects.ghost = until; break;
        case 'fireGuard': Object.assign(effects, { guard: until, guardMult: item.power }); break;
        case 'shield': Object.assign(effects, { shield: item.power, shieldUntil: until }); break;
        case 'heal': player.hp = Math.min(player.max, player.hp + player.max * item.power); shatter(player.x, player.y + 2, player.z, 12, '#4ade80', '#ffffff'); break;
        case 'maxHp': {
          const before = player.max;
          Object.assign(effects, { maxHp: until, maxMult: item.power });
          player.max = maxHpNow();
          player.hp += player.max - before;
          break;
        }
        case 'thunder':
          for (const f of [...foes.values()]) if (Math.hypot(f.x - player.x, f.z - player.z) < 34) {
            pillar(f.x, f.z, '#e0f2fe', 0.7, 24);
            hurtFoe(f, Math.round(skillDamage(level(), power) * item.power), true);
          }
          flash(0.4);
          break;
        case 'compass':
          reveal(seen, player.x, player.z, item.power);
          seenDirty = true;
          say('🧭 The map opens up around you.');
          break;
        case 'reset':
          player.skill = 0;
          for (const k of Object.keys(cdUntil)) delete cdUntil[k];
          break;
        case 'xpBurst': gain(item.power, player.x, player.z); break;
        default: break; // PvP boosts are kept by the server
      }
      ring(player.x, player.z, 6, RARITY[item.rarity].color, 0.7);
      say(`${item.icon} ${item.name}`);
    }
    async function useSlot(i: number) {
      const id = barRef.current[i];
      if (!id || player.dead > 0) return;
      const item = ITEM_BY_ID.get(id);
      if (!item) return;
      if ((cdUntil[id] ?? 0) > Date.now()) return say(`${item.name} needs ${Math.ceil(((cdUntil[id] ?? 0) - Date.now()) / 1000)}s`);
      if (signedIn) {
        try {
          const r = await fetch('/api/world/items', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'use', item: id }) });
          const d = await r.json().catch(() => ({}));
          if (!r.ok) return say(d?.error ?? 'It didn’t work.');
        } catch {
          return say('No connection.');
        }
      }
      cdUntil[id] = Date.now() + item.cooldown * 1000;
      if (item.effect === 'reset') for (const k of Object.keys(cdUntil)) delete cdUntil[k];
      applyItem(id);
    }

    // ----- fighting -----
    function attack() {
      if (player.attack > 0 || player.dead > 0 || panelRef.current) return;
      player.attack = ATTACK_COOLDOWN_S;
      player.swing = 0.25;
      let near: Foe | null = null;
      let nearD = 7;
      for (const f of foes.values()) {
        const d = Math.hypot(f.x - player.x, f.z - player.z);
        if (d < nearD) {
          nearD = d;
          near = f;
        }
      }
      if (near) player.yaw = Math.atan2(near.x - player.x, near.z - player.z);
      const dx = Math.sin(player.yaw);
      const dz = Math.cos(player.yaw);
      const arc = new THREE.Mesh(new THREE.RingGeometry(1.2, ATTACK_REACH + 0.4, 24, 1, -Math.PI / 3, (Math.PI * 2) / 3), new THREE.MeshBasicMaterial({ color: effectColor, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
      arc.rotation.x = -Math.PI / 2;
      arc.rotation.z = player.yaw - Math.PI / 2;
      arc.position.set(player.x, player.y + 0.5, player.z);
      addFx(arc, 0.22, (k) => ((arc.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - k)));
      const damage = Math.round(playerDamage(level(), power) * (effects.dmg > Date.now() ? effects.dmgMult : 1));
      for (const f of [...foes.values()]) {
        const rx = f.x - player.x;
        const rz = f.z - player.z;
        const d = Math.hypot(rx, rz);
        if (d < ATTACK_REACH + f.m.size && (d < 1.4 || (rx * dx + rz * dz) / d > 0.35)) hurtFoe(f, damage);
      }
      // other players, if you both have PvP on (and you're not in a town)
      if (player.pvp && signedIn && !townAt(player.x, player.z)) {
        for (const r of remotes.values()) {
          if (!r.pvp) continue;
          const rx = r.x - player.x;
          const rz = r.z - player.z;
          const d = Math.hypot(rx, rz);
          if (d < ATTACK_REACH + 1.4 && (d < 1.4 || (rx * dx + rz * dz) / d > 0.3)) {
            void fetch('/api/world/hit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ target: r.id }) })
              .then((res) => res.json())
              .then((d2) => {
                if (d2?.damage > 0) {
                  r.hp = Math.max(0, r.hp - d2.damage);
                  number(r.x, 4.5, r.z, String(d2.damage), '#f87171');
                }
              })
              .catch(() => undefined);
          }
        }
      }
    }
    function skill() {
      if (player.skill > 0 || player.dead > 0 || panelRef.current) return;
      player.skill = SKILL_COOLDOWN_S;
      const reachR = SKILL_RADIUS * (graphic ? 1.5 : 1);
      const targets = [...foes.values()].filter((f) => Math.hypot(f.x - player.x, f.z - player.z) <= reachR);
      const crowd = Math.min(1, targets.length / 8);
      const reach = (graphic ? 11 : 7) + crowd * (graphic ? 8 : 3);
      ring(player.x, player.z, reach, effectColor, 0.8);
      ring(player.x, player.z, reach * 0.6, glowColor, 0.6);
      if (graphic) ring(player.x, player.z, reach * 1.25, effectColor, 1);
      shatter(player.x, player.y + 1, player.z, 16 + Math.round(crowd * 30), effectColor, glowColor);
      flash(graphic ? 0.25 + crowd * 0.4 : 0.12);
      say(graphic && targets.length >= 3 ? `${GRAPHIC_HEROES[heroId].word} ×${targets.length}` : weapon.name);
      const damage = Math.round(skillDamage(level(), power) * (effects.dmg > Date.now() ? effects.dmgMult : 1));
      for (const f of targets) {
        pillar(f.x, f.z, effectColor, graphic ? 0.9 : 0.5, graphic ? 26 : 12);
        hurtFoe(f, damage, true);
      }
    }

    // ----- houses -----
    function nearestHouse() {
      let best: { id: string; d: number } | null = null;
      for (const town of TOWNS) {
        if (Math.hypot(town.x - player.x, town.z - player.z) > 40) continue;
        for (const h of town.houses) {
          const d = Math.hypot(h.x - player.x, h.z - player.z);
          if (d < 6.5 && (!best || d < best.d)) best = { id: h.id, d };
        }
      }
      return best?.id ?? null;
    }
    async function interact() {
      const id = nearestHouse();
      if (!id || !signedIn) return;
      const owner = houses[id];
      try {
        const r = await fetch('/api/world/houses', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(id === myHouse ? { action: 'leave' } : { action: 'occupy', house: id }) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) return say(d?.error ?? 'You can’t do that.');
        say(d.message ?? 'Done.');
        await loadHouses();
      } catch {
        say('No connection.');
      }
      void owner;
    }

    ctl.current = {
      travel: (island) => {
        const p = spawnOf(island);
        player.x = p.x;
        player.z = p.z;
        player.y = groundHeight(p.x, p.z);
        player.vy = 0;
        wantChunks(p.x, p.z);
        say(`🏝 ${island.name}`);
        setPanel(null);
      },
      setPvp: (on) => {
        player.pvp = on;
        say(on ? '⚔ PvP is on: other players with PvP on can fight you outside towns.' : 'PvP is off.');
      },
      useSlot: (i) => void useSlot(i),
      interact: () => void interact(),
      state: () => ({
        x: player.x,
        z: player.z,
        seen,
        others: [...remotes.values()].map((r) => ({ x: r.x, z: r.z, color: r.pvp ? '#f87171' : '#4ade80' })),
        house: myHouse && HOUSE_BY_ID.get(myHouse) ? { x: HOUSE_BY_ID.get(myHouse)!.house.x, z: HOUSE_BY_ID.get(myHouse)!.house.z } : null,
      }),
    };

    // ----- input -----
    const keys = new Set<string>();
    let camYaw = Math.PI;
    let camPitch = 0.45;
    const kd = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['m', 'b', 'i'].includes(k) && !e.repeat) setPanel((p) => (p === (k === 'm' ? 'map' : k === 'b' ? 'monsters' : 'items') ? null : k === 'm' ? 'map' : k === 'b' ? 'monsters' : 'items'));
      else if (k === 'escape') setPanel(null);
      else if (['1', '2', '3'].includes(k)) void useSlot(Number(k) - 1);
      else if (k === 'e' && !e.repeat) void interact();
      else keys.add(k);
      if (e.key === ' ') e.preventDefault();
    };
    const ku = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
    let dragging: number | null = null;
    let last = { x: 0, y: 0 };
    const down = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button === 0) return void attack();
      if (e.pointerType === 'mouse' ? e.button === 2 : e.clientX > canvas.getBoundingClientRect().left + canvas.clientWidth * 0.45) {
        dragging = e.pointerId;
        last = { x: e.clientX, y: e.clientY };
        canvas.setPointerCapture(e.pointerId);
      }
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== dragging) return;
      camYaw -= (e.clientX - last.x) * 0.006;
      camPitch = Math.min(1.2, Math.max(0.1, camPitch + (e.clientY - last.y) * 0.004));
      last = { x: e.clientX, y: e.clientY };
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId === dragging) dragging = null;
    };
    const noMenu = (e: Event) => e.preventDefault();
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('contextmenu', noMenu);

    // ----- timers -----
    const timers = [window.setInterval(() => void saveProgress(), 12000), window.setInterval(() => void presence(), 1000), window.setInterval(() => void loadHouses(), 25000), window.setInterval(() => syncFoes(), 500), window.setInterval(() => syncChests(), 1000), window.setInterval(() => wantChunks(player.x, player.z), 300)];
    void loadHouses();
    void refreshCatalog();
    syncFoes();
    syncChests();
    const onHide = () => void saveProgress(true);
    window.addEventListener('pagehide', onHide);

    // ----- every frame -----
    let raf = 0;
    let prev = performance.now();
    let hudAt = 0;
    let exploreAt = 0;
    let where = '';
    const tmp = new THREE.Vector3();
    function frame(now: number) {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      const w = holder!.clientWidth;
      const h = holder!.clientHeight;
      if (w && h && (canvas!.width !== Math.floor(w * renderer.getPixelRatio()) || canvas!.height !== Math.floor(h * renderer.getPixelRatio()))) {
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      }
      if (queue.length) buildOne();
      const t = now / 1000;
      const wall = Date.now();
      if (keys.has('arrowleft') || keys.has('q')) camYaw += 2 * dt;
      if (keys.has('arrowright')) camYaw -= 2 * dt;
      const inTown = !!townAt(player.x, player.z);

      if (player.dead > 0) {
        player.dead -= dt;
        if (player.dead <= 0) {
          const p = respawnPoint();
          player.x = p.x;
          player.z = p.z;
          player.max = maxHpNow();
          player.hp = player.max;
          avatar.group.visible = true;
          wantChunks(p.x, p.z);
        }
      } else if (!panelRef.current) {
        const forward = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0) + input.current.moveY;
        const right = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0) + input.current.moveX;
        const len = Math.hypot(forward, right);
        const floor = groundHeight(player.x, player.z);
        player.swim = floor < SEA_LEVEL - 0.2;
        const speed = baseSpeed * (effects.speed > wall ? effects.speedMult : 1) * (player.swim ? 0.62 : 1);
        if (len > 0.05) {
          const k = Math.min(1, len) / len;
          const fx_ = -Math.sin(camYaw);
          const fz_ = -Math.cos(camYaw);
          const mx = (fx_ * forward + -fz_ * right) * k;
          const mz = (fz_ * forward + fx_ * right) * k;
          player.x = Math.max(-999, Math.min(999, player.x + mx * speed * dt));
          player.z = Math.max(-999, Math.min(999, player.z + mz * speed * dt));
          player.yaw = Math.atan2(mx, mz);
        }
        const ground = Math.max(groundHeight(player.x, player.z), player.swim ? SEA_LEVEL - 0.4 : -9);
        if ((keys.has(' ') || input.current.jump) && player.grounded) {
          player.vy = 9 * (effects.jump > wall ? Math.sqrt(effects.jumpMult) : 1);
          player.grounded = false;
        }
        player.vy -= 26 * dt;
        player.y += player.vy * dt;
        if (player.y <= ground) {
          player.y = ground;
          player.vy = 0;
          player.grounded = true;
        }
        player.attack -= dt;
        player.skill -= dt;
        player.regen += dt;
        if ((keys.has('f') || input.current.attack) && player.attack <= 0) attack();
        if ((keys.has('r') || keys.has('x') || input.current.skill) && player.skill <= 0) skill();
        input.current.skill = false;
        player.max = maxHpNow();
        if (player.hp < player.max && player.regen > 5) player.hp = Math.min(player.max, player.hp + player.max * 0.03 * dt);
        if (inTown) player.hp = Math.min(player.max, player.hp + player.max * 0.12 * dt);
      }
      avatar.group.position.set(player.x, player.swim ? player.y - 0.9 + Math.sin(t * 3) * 0.1 : player.y, player.z);
      avatar.group.rotation.y = player.yaw;
      const walking = Math.hypot(input.current.moveX, input.current.moveY) > 0.05 || ['w', 'a', 's', 'd', 'arrowup', 'arrowdown'].some((k) => keys.has(k));
      const stride = walking && player.grounded ? Math.sin(t * (player.swim ? 6 : 11)) * 0.8 : 0;
      avatar.legL.rotation.x = stride;
      avatar.legR.rotation.x = -stride;
      avatar.armL.rotation.x = -stride;
      avatar.armR.rotation.x = player.swing > 0 ? -2 + player.swing * 4 : stride;
      player.swing -= dt;

      // exploring fills in the map
      if (now - exploreAt > 400) {
        exploreAt = now;
        if (reveal(seen, player.x, player.z, 80) > 0) seenDirty = true;
        const spot = islandAt(player.x, player.z);
        const biome = biomeAt(player.x, player.z);
        const label = townAt(player.x, player.z)?.name ?? (spot && spot.t < 1 ? `${spot.island.name} · ${biome ? BIOMES[biome].name : ''}` : 'Open sea');
        if (label !== where) {
          const islandChanged = (where.split(' · ')[0] ?? '') !== label.split(' · ')[0];
          where = label;
          if (islandChanged && spot && spot.t < 1) say(`🏝 ${spot.island.name}`);
        }
      }

      // monsters
      const ghost = effects.ghost > wall;
      for (const f of foes.values()) {
        const dx = player.x - f.x;
        const dz = player.z - f.z;
        const d = Math.hypot(dx, dz);
        let tx = f.wander.x;
        let tz = f.wander.z;
        let sp = f.m.speed * 0.35;
        const chasing = player.dead <= 0 && !inTown && !ghost && d < (f.m.ranged ? 20 : 15) && Math.hypot(f.x - f.spawn.x, f.z - f.spawn.z) < 38;
        if (chasing) {
          const keepAway = f.m.ranged ? f.m.ranged * 0.7 : 1.4 + f.m.size;
          if (d > keepAway) {
            tx = player.x;
            tz = player.z;
            sp = f.m.speed * 1.35;
          } else sp = 0;
        } else {
          f.wander.t -= dt;
          if (f.wander.t <= 0) f.wander = { x: f.spawn.x + (Math.random() - 0.5) * 14, z: f.spawn.z + (Math.random() - 0.5) * 14, t: 2 + Math.random() * 3 };
        }
        const vx = tx - f.x;
        const vz = tz - f.z;
        const vd = Math.hypot(vx, vz);
        if (sp > 0 && vd > 0.4) {
          f.x += (vx / vd) * sp * dt;
          f.z += (vz / vd) * sp * dt;
          f.rig.group.rotation.y = Math.atan2(chasing ? dx : vx, chasing ? dz : vz);
        } else if (chasing) f.rig.group.rotation.y = Math.atan2(dx, dz);
        // don't pile up: monsters push each other apart
        for (const o of foes.values()) {
          if (o === f) continue;
          const ox = f.x - o.x;
          const oz = f.z - o.z;
          const od = Math.hypot(ox, oz);
          const min = (f.m.size + o.m.size) * 1.1;
          if (od > 0.01 && od < min) {
            f.x += (ox / od) * (min - od) * 0.5 * Math.min(1, dt * 8);
            f.z += (oz / od) * (min - od) * 0.5 * Math.min(1, dt * 8);
          }
        }
        if (townAt(f.x, f.z)) {
          f.x = f.spawn.x;
          f.z = f.spawn.z;
        }
        const gy = groundHeight(f.x, f.z);
        const bob = f.m.shape === 'floater' || f.m.shape === 'bird' ? 1.4 + Math.sin(t * 2 + f.phase) * 0.4 : f.m.shape === 'blob' ? Math.abs(Math.sin(t * 4 + f.phase)) * 0.5 : 0;
        f.rig.group.position.set(f.x, Math.max(gy, SEA_LEVEL - 0.2) + bob, f.z);
        f.rig.legs.forEach((leg, i) => (leg.rotation.x = chasing ? Math.sin(t * 12 + i) * 0.4 : 0));
        f.hitCd -= dt;
        f.shotCd -= dt;
        if (chasing && f.m.ranged && d < f.m.ranged && f.shotCd <= 0) {
          f.shotCd = 2.4;
          const ball = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 8), new THREE.MeshBasicMaterial({ color: f.m.accent }));
          ball.position.set(f.x, gy + f.rig.height * 0.6, f.z);
          scene.add(ball);
          shots.push({ mesh: ball, vx: (dx / d) * 14, vz: (dz / d) * 14, vy: 0, life: 2, damage: f.m.damage });
        } else if (chasing && !f.m.ranged && d < 1.8 + f.m.size && f.hitCd <= 0) {
          f.hitCd = 1.1;
          hurtMe(f.m.damage);
        }
        f.hurt -= dt;
        (f.rig.body.material as THREE.MeshStandardMaterial).emissive?.set(f.hurt > 0 ? '#ffffff' : '#000000');
      }
      for (let i = shots.length - 1; i >= 0; i--) {
        const s = shots[i];
        s.life -= dt;
        s.mesh.position.x += s.vx * dt;
        s.mesh.position.z += s.vz * dt;
        const closeBy = Math.hypot(s.mesh.position.x - player.x, s.mesh.position.z - player.z) < 1.3;
        if (closeBy && player.dead <= 0) hurtMe(s.damage);
        if (s.life <= 0 || closeBy) {
          scene.remove(s.mesh);
          s.mesh.geometry.dispose();
          (s.mesh.material as THREE.Material).dispose();
          shots.splice(i, 1);
        }
      }

      // chests: you pick one up by walking to it (a Magnet Ring pulls them in)
      const magnetR = effects.magnet > wall ? effects.magnetR : 3;
      for (const [k, o] of chestObjs) {
        o.mesh.rotation.y = t * 1.5;
        o.mesh.position.y = groundHeight(o.chest.x, o.chest.z) + 0.3 + Math.sin(t * 2 + o.chest.x) * 0.2;
        const dist = Math.hypot(o.chest.x - player.x, o.chest.z - player.z);
        if (effects.magnet > wall && dist < magnetR && dist > 2) {
          o.chest.x += ((player.x - o.chest.x) / dist) * 14 * dt;
          o.chest.z += ((player.z - o.chest.z) / dist) * 14 * dt;
          o.mesh.position.x = o.chest.x;
          o.mesh.position.z = o.chest.z;
        }
        if (dist < 3 && !claiming.has(k) && !claimed.has(k) && player.dead <= 0) {
          void claim(o.chest);
          scene.remove(o.mesh);
          chestObjs.delete(k);
        }
      }

      // other players glide to where they are
      for (const r of remotes.values()) {
        r.x += (r.tx - r.x) * Math.min(1, dt * 5);
        r.z += (r.tz - r.z) * Math.min(1, dt * 5);
        r.avatar.group.position.set(r.x, Math.max(groundHeight(r.x, r.z), SEA_LEVEL - 0.6), r.z);
        r.avatar.group.rotation.y = r.yaw;
        const moving = Math.hypot(r.tx - r.x, r.tz - r.z) > 0.4;
        r.avatar.legL.rotation.x = moving ? Math.sin(t * 11) * 0.8 : 0;
        r.avatar.legR.rotation.x = moving ? -Math.sin(t * 11) * 0.8 : 0;
        r.tag.set(r.name, `Lv ${r.level}${r.pvp ? ' · PvP' : ''}`, r.hp / Math.max(1, r.maxHp), r.pvp ? '#fca5a5' : '#ffffff');
      }

      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i];
        b.life -= dt;
        b.vy -= 18 * dt;
        b.mesh.position.x += b.vx * dt;
        b.mesh.position.y += b.vy * dt;
        b.mesh.position.z += b.vz * dt;
        (b.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, b.life / b.max);
        b.mesh.rotation.x += dt * 6;
        if (b.life <= 0) {
          scene.remove(b.mesh);
          (b.mesh.material as THREE.Material).dispose();
          bits.splice(i, 1);
        }
      }
      for (let i = fx.length - 1; i >= 0; i--) {
        const e = fx[i];
        e.life -= dt;
        e.update(Math.min(1, 1 - e.life / e.max));
        if (e.life <= 0) {
          scene.remove(e.obj);
          e.obj.traverse((o) => {
            const m = o as THREE.Mesh;
            m.geometry?.dispose?.();
            const mat = m.material as (THREE.Material & { map?: THREE.Texture | null }) | undefined;
            mat?.map?.dispose?.();
            mat?.dispose?.();
          });
          fx.splice(i, 1);
        }
      }
      if (flashRef.current && Number(flashRef.current.style.opacity) > 0) flashRef.current.style.opacity = String(Math.max(0, Number(flashRef.current.style.opacity) - dt * 1.4));

      // the camera follows from behind and above
      const dist = 11;
      tmp.set(player.x + Math.sin(camYaw) * Math.cos(camPitch) * dist, player.y + 2.5 + Math.sin(camPitch) * dist, player.z + Math.cos(camYaw) * Math.cos(camPitch) * dist);
      tmp.y = Math.max(tmp.y, groundHeight(tmp.x, tmp.z) + 1.2, SEA_LEVEL + 1);
      camera.position.lerp(tmp, Math.min(1, dt * 10));
      camera.lookAt(player.x, player.y + 2.4, player.z);
      sun.position.set(player.x + 25, player.y + 45, player.z + 18);
      sun.target.position.set(player.x, player.y, player.z);
      sea.position.set(player.x, SEA_LEVEL + Math.sin(t) * 0.08, player.z);
      renderer.render(scene, camera);

      if (now - hudAt > 100) {
        hudAt = now;
        const lv = level();
        myTag.set(myName, `Lv ${lv}${player.pvp ? ' · PvP' : ''}`, player.hp / Math.max(1, player.max), player.pvp ? '#fca5a5' : '#fde68a');
        const near = nearestHouse();
        let action: string | null = null;
        if (near) {
          const found = HOUSE_BY_ID.get(near)!;
          const who = houses[near];
          action = !signedIn ? null : near === myHouse ? 'Move out (E)' : who ? `${who} lives here` : lv >= found.town.minLevel ? 'Move in (E)' : `Needs level ${found.town.minLevel}`;
        }
        setHud({
          hp: Math.max(0, Math.round(player.hp)),
          maxHp: player.max,
          level: lv,
          xp,
          from: xpToReach(lv),
          to: xpToReach(lv + 1),
          skill: Math.max(0, Math.ceil(player.skill)),
          place: where,
          action,
          pvp: player.pvp,
          online,
          cds: barRef.current.map((id) => (id ? Math.max(0, Math.ceil(((cdUntil[id] ?? 0) - wall) / 1000)) : 0)),
          boosts: [
            effects.speed > wall ? { icon: '👢', left: Math.ceil((effects.speed - wall) / 1000) } : null,
            effects.dmg > wall ? { icon: '🥊', left: Math.ceil((effects.dmg - wall) / 1000) } : null,
            effects.shield > 0 && effects.shieldUntil > wall ? { icon: '🫧', left: Math.ceil((effects.shieldUntil - wall) / 1000) } : null,
            effects.xp > wall ? { icon: '🍀', left: Math.ceil((effects.xp - wall) / 1000) } : null,
            effects.ghost > wall ? { icon: '🧥', left: Math.ceil((effects.ghost - wall) / 1000) } : null,
            effects.guard > wall ? { icon: '🐉', left: Math.ceil((effects.guard - wall) / 1000) } : null,
            effects.jump > wall ? { icon: '🩴', left: Math.ceil((effects.jump - wall) / 1000) } : null,
            effects.maxHp > wall ? { icon: '❤️‍🔥', left: Math.ceil((effects.maxHp - wall) / 1000) } : null,
          ].filter((b): b is { icon: string; left: number } => !!b),
        });
      }
    }
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      timers.forEach((id) => window.clearInterval(id));
      window.removeEventListener('pagehide', onHide);
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      canvas.removeEventListener('contextmenu', noMenu);
      void saveProgress(true);
      if (signedIn) void fetch('/api/world/presence', { method: 'DELETE', keepalive: true }).catch(() => undefined);
      ctl.current = null;
      for (const c of chunks.values()) c.scenery.children.forEach((o) => (o as THREE.InstancedMesh).dispose?.());
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
        const mat = m.material as (THREE.Material & { map?: THREE.Texture | null }) | THREE.Material[] | undefined;
        for (const one of Array.isArray(mat) ? mat : [mat]) (one as (THREE.Material & { map?: THREE.Texture | null }) | undefined)?.map?.dispose?.();
      });
      disposeShared();
      renderer.dispose();
    };
  }, [heroId, appearance, heroLevel, me, startIsland, refreshCatalog]);

  if (error) return <p className="event-error">{error}</p>;
  const share = hud.to > hud.from ? Math.min(1, (hud.xp - hud.from) / (hud.to - hud.from)) : 1;
  const state = ctl.current?.state();
  const slots = bar.map((id) => ITEMS.find((i) => i.id === id) ?? null);
  void mapTick;

  return (
    <div className={`world${full ? ' fs' : ''}`} ref={holderRef}>
      <canvas ref={canvasRef} />
      <div className="world-flash" ref={flashRef} />
      <div className="world-hud">
        <div className="world-bars">
          <strong>
            {me?.name ?? 'Guest'} · Lv {hud.level}
          </strong>
          <div className="world-bar hp" title="Health">
            <i style={{ width: `${(hud.hp / Math.max(1, hud.maxHp)) * 100}%` }} />
            <span>
              {hud.hp}/{hud.maxHp}
            </span>
          </div>
          <div className="world-bar xp" title="XP">
            <i style={{ width: `${share * 100}%` }} />
            <span>
              {hud.xp - hud.from}/{hud.to - hud.from} XP
            </span>
          </div>
          {hud.boosts.length > 0 && (
            <div className="world-boosts">
              {hud.boosts.map((b) => (
                <span key={b.icon}>
                  {b.icon} {b.left}s
                </span>
              ))}
            </div>
          )}
        </div>
        <div className="world-menu">
          <small>
            {hud.place} · 👥 {hud.online}
          </small>
          <div>
            <button onClick={() => setPanel('map')} title="Map (M)">🗺</button>
            <button onClick={() => setPanel('monsters')} title="Monster book (B)">📖</button>
            <button onClick={() => { setPanel('items'); void refreshCatalog(); }} title="Item cards (I)">🎴</button>
            <button className={hud.pvp ? 'on' : ''} onClick={() => ctl.current?.setPvp(!hud.pvp)} title="Turn PvP on or off">⚔ PvP {hud.pvp ? 'on' : 'off'}</button>
            <button onClick={() => { const next = stick === 'easy' ? 'fixed' : 'easy'; setStick(next); try { window.localStorage.setItem(STICK_KEY, next); } catch { /* not saved */ } }} title="Joystick style">🕹 {stick === 'easy' ? 'Easy' : 'Fixed'}</button>
            <button onClick={toggleFull} title="Fullscreen">{full ? '🗗' : '⛶'}</button>
            <button onClick={onChangeHero} title="Change hero">⇄</button>
          </div>
        </div>
      </div>
      {toast && (
        <div className="world-message" key={toast.id}>
          {toast.text}
        </div>
      )}
      <p className="world-help">Move WASD · Attack click/F · Special R · Jump Space · Items 1-3 · House E · Map M · Monsters B · Cards I · Turn camera: right-drag or Q/←/→</p>

      {stick === 'easy' ? <FloatingStick onMove={(x, y) => ((input.current.moveX = x), (input.current.moveY = y))} /> : <FixedStick onMove={(x, y) => ((input.current.moveX = x), (input.current.moveY = y))} />}
      <div className="world-hotbar">
        {slots.map((item, i) => (
          <button key={i} disabled={!item} onClick={() => ctl.current?.useSlot(i)} style={item ? { borderColor: RARITY[item.rarity].color } : undefined} title={item ? `${item.name}: ${item.blurb}` : 'Empty: find item cards in chests'}>
            <span>{item ? item.icon : '·'}</span>
            <small>{i + 1}</small>
            {hud.cds[i] > 0 && <b>{hud.cds[i]}</b>}
          </button>
        ))}
      </div>
      <div className="world-buttons">
        {hud.action && (
          <button type="button" className="interact" onClick={() => ctl.current?.interact()}>
            🏠 {hud.action}
          </button>
        )}
        <button type="button" aria-label="Jump" onPointerDown={() => (input.current.jump = true)} onPointerUp={() => (input.current.jump = false)} onPointerCancel={() => (input.current.jump = false)}>
          ⤒
        </button>
        <button type="button" className="special" aria-label="Special attack" onPointerDown={() => (input.current.skill = true)}>
          ✦{hud.skill > 0 ? <small>{hud.skill}</small> : null}
        </button>
        <button type="button" className="big" aria-label="Attack" onPointerDown={() => (input.current.attack = true)} onPointerUp={() => (input.current.attack = false)} onPointerCancel={() => (input.current.attack = false)}>
          ⚔
        </button>
      </div>

      {panel === 'map' && state && <WorldMap seen={state.seen} me={state} others={state.others} house={state.house} mode="map" onTravel={(island) => ctl.current?.travel(island)} onClose={() => setPanel(null)} />}
      {panel === 'monsters' && <MonsterBook kills={kills} onClose={() => setPanel(null)} />}
      {panel === 'items' && <ItemBook catalog={catalog.length ? catalog : ITEMS.map((i) => ({ id: i.id, owners: 0, cap: i.cap }))} mine={owned} onClose={() => setPanel(null)} />}
    </div>
  );
}
