'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import FixedStick from '../FixedStick';
import { CHARACTERS, type Appearance, getCharacterLook } from '../rpg/pixelArt';
import { rarityOf } from '../rpg/gacha';
import { overallPower } from '../rpg/progression';
import { getSignatureWeapon } from '../rpg/weapons';
import { GRAPHIC_HEROES } from '../rpg/spectacle';
import {
  ATTACK_COOLDOWN_S,
  ATTACK_REACH,
  ISLAND_RADIUS,
  KINDS,
  type Kind,
  RESPAWN_S,
  SKILL_COOLDOWN_S,
  SKILL_RADIUS,
  VILLAGE,
  groundHeight,
  levelFromXp,
  playerDamage,
  playerMaxHp,
  skillDamage,
  spawnPoints,
  xpFor,
  xpToReach,
  zoneAt,
} from './rules';

// The open world: a 3D island in the style of a blocky online adventure. Third person, a village to start in,
// a beach, a forest and a mountain, with enemies to defeat for XP. Graphic characters get bigger attack effects, and
// everything they defeat breaks apart and vanishes.

interface Hud {
  hp: number;
  maxHp: number;
  level: number;
  xp: number;
  from: number;
  to: number;
  skill: number; // seconds until ready
  zone: string;
  kills: number;
  message: string;
}

const ZONE_NAMES: Record<string, string> = { village: '🏘 Safe village', beach: '🏖 Reef Beach', forest: '🌲 Glade Forest', summit: '⛰ Peak Summit', sea: '🌊 Open sea' };
const LOCAL_XP = 'timeCrystalWorldXp';

const box = (w: number, h: number, d: number, color: string, y = 0, x = 0, z = 0) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true }));
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  return mesh;
};

// A blocky person (or raccoon) from the hero's colours.
function makeAvatar(heroId: string, appearance: Appearance) {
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
  const cap = box(1.02, 0.35, 1.02, hair, 3.55);
  const armL = box(0.45, 1.3, 0.45, skin, 1.95, -0.8);
  const armR = box(0.45, 1.3, 0.45, skin, 1.95, 0.8);
  const legL = box(0.5, 1.2, 0.5, pants, 0.6, -0.28);
  const legR = box(0.5, 1.2, 0.5, pants, 0.6, 0.28);
  for (const eye of [-0.22, 0.22]) {
    const e = box(0.14, 0.14, 0.05, raccoon ? '#a7f3d0' : '#0f172a', 3.1, eye, 0.5);
    e.castShadow = false;
    group.add(e);
  }
  group.add(torso, head, cap, armL, armR, legL, legR);
  if (raccoon) {
    group.add(box(0.28, 0.3, 0.2, '#374151', 3.7, -0.3), box(0.28, 0.3, 0.2, '#374151', 3.7, 0.3));
    group.add(box(0.95, 0.28, 0.06, '#111827', 3.15, 0, 0.5)); // the mask
    for (let i = 0; i < 4; i++) group.add(box(0.4, 0.4, 0.4, i % 2 ? '#e5e7eb' : '#111827', 1.1 + i * 0.1, 0, -0.5 - i * 0.35)); // the ringed tail
  }
  return { group, armL, armR, legL, legR };
}

function label(text: string, sub: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 80;
  const texture = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  const draw = (share: number) => {
    const g = canvas.getContext('2d');
    if (!g) return;
    g.clearRect(0, 0, 256, 80);
    g.font = 'bold 26px sans-serif';
    g.textAlign = 'center';
    g.lineWidth = 5;
    g.strokeStyle = '#0f172a';
    g.fillStyle = '#fff';
    g.strokeText(text, 128, 28);
    g.fillText(text, 128, 28);
    g.font = 'bold 20px sans-serif';
    g.fillStyle = '#fde68a';
    g.strokeText(sub, 128, 52);
    g.fillText(sub, 128, 52);
    g.fillStyle = '#0f172a';
    g.fillRect(40, 60, 176, 12);
    g.fillStyle = share > 0.35 ? '#4ade80' : '#f87171';
    g.fillRect(42, 62, 172 * Math.max(0, share), 8);
    texture.needsUpdate = true;
  };
  draw(1);
  sprite.scale.set(4.4, 1.4, 1);
  return { sprite, draw };
}

function floating(text: string, color: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 48;
  const g = canvas.getContext('2d');
  if (g) {
    g.font = 'bold 34px sans-serif';
    g.textAlign = 'center';
    g.lineWidth = 6;
    g.strokeStyle = '#0f172a';
    g.fillStyle = color;
    g.strokeText(text, 64, 36);
    g.fillText(text, 64, 36);
  }
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthTest: false }));
  sprite.scale.set(3, 1.1, 1);
  return sprite;
}

interface Foe {
  kind: Kind;
  home: { x: number; z: number };
  group: THREE.Group;
  body: THREE.Mesh;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  dead: number; // seconds until it's back (0 = alive)
  hitCooldown: number;
  wander: { x: number; z: number; t: number };
  tag: ReturnType<typeof label>;
  hurt: number;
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

export default function WorldGame({ heroId, appearance, heroLevel, signedIn, onChangeHero }: { heroId: string; appearance: Appearance; heroLevel: number; signedIn: boolean; onChangeHero: () => void }) {
  const holderRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const flashRef = useRef<HTMLDivElement | null>(null);
  const input = useRef({ moveX: 0, moveY: 0, attack: false, skill: false, jump: false });
  const [hud, setHud] = useState<Hud>({ hp: 100, maxHp: 100, level: 1, xp: 0, from: 0, to: 60, skill: 0, zone: '', kills: 0, message: '' });
  const [error, setError] = useState<string | null>(null);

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
    const hero = CHARACTERS.find((c) => c.id === heroId) ?? CHARACTERS[0];
    const weapon = getSignatureWeapon(heroId);
    const graphic = GRAPHIC_HEROES[heroId];
    const power = Math.min(2.2, Math.max(0.8, overallPower(rarityOf(heroId), heroLevel) / 420));
    const speed = Math.min(11, Math.max(6.5, 7.5 * (140 / hero.stats.moveMs)));
    const effectColor = graphic?.color ?? weapon.color;
    const glowColor = graphic?.glow ?? weapon.color;

    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#7dd3fc');
    scene.fog = new THREE.Fog('#bae6fd', 60, 190);
    const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 400);
    scene.add(new THREE.HemisphereLight('#e0f2fe', '#3f6212', 0.9));
    const sun = new THREE.DirectionalLight('#fff7ed', 1.4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 120 });
    scene.add(sun, sun.target);

    // ----- the ground and the sea -----
    const SEG = 150;
    const size = ISLAND_RADIUS * 2 + 40;
    const groundGeo = new THREE.PlaneGeometry(size, size, SEG, SEG);
    groundGeo.rotateX(-Math.PI / 2);
    const pos = groundGeo.getAttribute('position');
    const colors = new Float32Array(pos.count * 3);
    const tint = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = groundHeight(x, z);
      pos.setY(i, h);
      const d = Math.hypot(x, z);
      const grain = (Math.sin(x * 0.9) * Math.cos(z * 0.8) + 1) * 0.04;
      if (h < 0.1) tint.set('#c2a878');
      else if (h > 12.5) tint.set('#f8fafc');
      else if (h > 8) tint.set('#78716c');
      else if (d > 43) tint.set('#f2d49b');
      else if (Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < VILLAGE.radius) tint.set('#a8a29e');
      else tint.set(d < 20 ? '#65a30d' : '#4ade80');
      tint.offsetHSL(0, 0, grain - 0.04);
      colors.set([tint.r, tint.g, tint.b], i * 3);
    }
    groundGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    groundGeo.computeVertexNormals();
    const ground = new THREE.Mesh(groundGeo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }));
    ground.receiveShadow = true;
    scene.add(ground);
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshStandardMaterial({ color: '#0ea5e9', transparent: true, opacity: 0.82, roughness: 0.25, metalness: 0.2 }));
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = -0.55;
    scene.add(sea);

    // ----- trees, rocks, the village -----
    const rng = (() => {
      let n = 7;
      return () => ((n = (n * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    })();
    const treeSpots: { x: number; z: number; s: number }[] = [];
    for (let tries = 0; treeSpots.length < 170 && tries < 3000; tries++) {
      const x = (rng() - 0.5) * ISLAND_RADIUS * 2;
      const z = (rng() - 0.5) * ISLAND_RADIUS * 2;
      const zone = zoneAt(x, z);
      if ((zone === 'forest' && rng() < 0.9) || (zone === 'beach' && rng() < 0.12)) treeSpots.push({ x, z, s: 0.8 + rng() * 0.8 });
    }
    const trunks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.7, 2.6, 0.7), new THREE.MeshStandardMaterial({ color: '#7c4a21', flatShading: true }), treeSpots.length);
    const leaves = new THREE.InstancedMesh(new THREE.BoxGeometry(3, 2.6, 3), new THREE.MeshStandardMaterial({ color: '#15803d', flatShading: true }), treeSpots.length);
    const crowns = new THREE.InstancedMesh(new THREE.BoxGeometry(2, 1.6, 2), new THREE.MeshStandardMaterial({ color: '#22c55e', flatShading: true }), treeSpots.length);
    const m4 = new THREE.Matrix4();
    treeSpots.forEach((t, i) => {
      const y = groundHeight(t.x, t.z);
      m4.compose(new THREE.Vector3(t.x, y + 1.3 * t.s, t.z), new THREE.Quaternion(), new THREE.Vector3(t.s, t.s, t.s));
      trunks.setMatrixAt(i, m4);
      m4.compose(new THREE.Vector3(t.x, y + 3.6 * t.s, t.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rng() * 3, 0)), new THREE.Vector3(t.s, t.s, t.s));
      leaves.setMatrixAt(i, m4);
      m4.compose(new THREE.Vector3(t.x, y + 5.3 * t.s, t.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rng() * 3, 0)), new THREE.Vector3(t.s, t.s, t.s));
      crowns.setMatrixAt(i, m4);
    });
    for (const mesh of [trunks, leaves, crowns]) {
      mesh.castShadow = true;
      scene.add(mesh);
    }
    for (let i = 0; i < 60; i++) {
      const x = (rng() - 0.5) * ISLAND_RADIUS * 2;
      const z = (rng() - 0.5) * ISLAND_RADIUS * 2;
      if (zoneAt(x, z) === 'sea' || zoneAt(x, z) === 'village') continue;
      const s = 0.6 + rng() * 1.6;
      const rock = box(s * 1.6, s, s * 1.3, '#78716c', groundHeight(x, z) + s * 0.4, x, z);
      rock.rotation.y = rng() * 3;
      scene.add(rock);
    }
    // the village: huts round a fire, a banner, a fence
    const huts: [number, number, string][] = [[-6, 3, '#f59e0b'], [6, 3, '#ef4444'], [-5, -5, '#38bdf8'], [5, -5, '#a78bfa']];
    for (const [dx, dz, color] of huts) {
      const x = VILLAGE.x + dx;
      const z = VILLAGE.z + dz;
      const y = groundHeight(x, z);
      scene.add(box(4, 2.6, 4, '#d6b98c', y + 1.3, x, z));
      const roof = new THREE.Mesh(new THREE.ConeGeometry(3.6, 2, 4), new THREE.MeshStandardMaterial({ color, flatShading: true }));
      roof.position.set(x, y + 3.6, z);
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      scene.add(roof);
      scene.add(box(0.9, 1.5, 0.1, '#422006', y + 0.75, x, z + 2.02));
    }
    const fireY = groundHeight(VILLAGE.x, VILLAGE.z);
    scene.add(box(1.4, 0.4, 1.4, '#57534e', fireY + 0.2, VILLAGE.x, VILLAGE.z));
    const fire = box(0.7, 1, 0.7, '#fb923c', fireY + 0.9, VILLAGE.x, VILLAGE.z);
    (fire.material as THREE.MeshStandardMaterial).emissive.set('#f97316');
    scene.add(fire);
    const fireLight = new THREE.PointLight('#fb923c', 2, 18);
    fireLight.position.set(VILLAGE.x, fireY + 2, VILLAGE.z);
    scene.add(fireLight);
    scene.add(box(0.3, 7, 0.3, '#422006', groundHeight(VILLAGE.x, VILLAGE.z - 8) + 3.5, VILLAGE.x, VILLAGE.z - 8));
    scene.add(box(3, 1.8, 0.1, effectColor, groundHeight(VILLAGE.x, VILLAGE.z - 8) + 6, VILLAGE.x + 1.5, VILLAGE.z - 8));
    // a lighthouse on the summit, so there's something to climb towards
    const peak = groundHeight(0, 0);
    scene.add(box(2.4, 5, 2.4, '#f8fafc', peak + 2.5, 0, 0), box(2.8, 0.6, 2.8, '#ef4444', peak + 5.3, 0, 0));
    const beacon = box(1.4, 1.4, 1.4, '#fde047', peak + 6.4, 0, 0);
    (beacon.material as THREE.MeshStandardMaterial).emissive.set('#facc15');
    scene.add(beacon);

    // ----- you -----
    const avatar = makeAvatar(heroId, appearance);
    scene.add(avatar.group);
    const me = { x: VILLAGE.x, z: VILLAGE.z + 4, y: 0, vy: 0, yaw: Math.PI, hp: 100, max: 100, attack: 0, skill: 0, regen: 0, swing: 0, grounded: true, dead: 0 };
    me.y = groundHeight(me.x, me.z);
    const myTag = label(hero.name, '');
    myTag.sprite.position.y = 4.9;
    avatar.group.add(myTag.sprite);

    // ----- enemies -----
    const foes: Foe[] = [];
    for (const kind of KINDS) {
      for (const home of spawnPoints(kind)) {
        const group = new THREE.Group();
        const s = kind.size;
        const mat = (c: string) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.7 });
        let body: THREE.Mesh;
        if (kind.id === 'slime') {
          body = new THREE.Mesh(new THREE.BoxGeometry(2 * s, 1.7 * s, 2 * s), new THREE.MeshStandardMaterial({ color: kind.color, transparent: true, opacity: 0.8, flatShading: true }));
          body.position.y = 0.85 * s;
        } else if (kind.id === 'crab') {
          body = new THREE.Mesh(new THREE.BoxGeometry(1.8 * s, 0.8 * s, 1.3 * s), mat(kind.color));
          body.position.y = 0.6 * s;
          for (const side of [-1, 1]) {
            const claw = box(0.6 * s, 0.5 * s, 0.9 * s, '#b91c1c', 0.9 * s, side * 1.2 * s, 0.8 * s);
            group.add(claw);
          }
        } else if (kind.id === 'wolf') {
          body = new THREE.Mesh(new THREE.BoxGeometry(1.1 * s, 1.1 * s, 2.4 * s), mat(kind.color));
          body.position.y = 1.2 * s;
          group.add(box(0.9 * s, 0.9 * s, 0.9 * s, '#cbd5e1', 1.6 * s, 0, 1.5 * s), box(0.3 * s, 0.3 * s, 1.2 * s, '#cbd5e1', 1.3 * s, 0, -1.7 * s));
          for (const lx of [-0.4, 0.4]) for (const lz of [-0.8, 0.8]) group.add(box(0.3 * s, 0.9 * s, 0.3 * s, '#64748b', 0.45 * s, lx * s, lz * s));
        } else {
          body = new THREE.Mesh(new THREE.BoxGeometry(2.4 * s, 2.6 * s, 1.8 * s), mat(kind.color));
          body.position.y = 2.2 * s;
          group.add(box(1.4 * s, 1.2 * s, 1.3 * s, '#a8a29e', 4 * s * 0.65, 0, 0), box(0.9 * s, 2 * s, 0.9 * s, '#57534e', 2.3 * s, -1.7 * s, 0), box(0.9 * s, 2 * s, 0.9 * s, '#57534e', 2.3 * s, 1.7 * s, 0));
        }
        body.castShadow = true;
        group.add(body);
        for (const eye of [-0.28, 0.28]) {
          const e = box(0.22 * s, 0.22 * s, 0.1, kind.eye, body.position.y + (kind.id === 'golem' ? 1.6 : 0.2) * s, eye * s * 1.5, kind.id === 'wolf' ? 2 * s : 0.9 * s);
          (e.material as THREE.MeshStandardMaterial).emissive.set(kind.eye);
          group.add(e);
        }
        const tag = label(kind.name, `Lv ${kind.level}`);
        tag.sprite.position.y = 3.4 * s + 1;
        group.add(tag.sprite);
        group.position.set(home.x, groundHeight(home.x, home.z), home.z);
        scene.add(group);
        foes.push({ kind, home, group, body, x: home.x, z: home.z, hp: kind.hp, maxHp: kind.hp, dead: 0, hitCooldown: 0, wander: { x: home.x, z: home.z, t: 0 }, tag, hurt: 0 });
      }
    }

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
      mesh.position.set(x, groundHeight(x, z) + 0.35, z);
      addFx(mesh, seconds, (k) => {
        mesh.scale.setScalar(Math.max(0.1, radius * k));
        (mesh.material as THREE.MeshBasicMaterial).opacity = 1 - k;
      });
    }
    function pillar(x: number, z: number, color: string, seconds: number, tall: number) {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, tall, 12, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
      mesh.position.set(x, groundHeight(x, z) + tall / 2, z);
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

    // ----- progress: XP, saved on the profile (or in this browser for guests) -----
    let xp = 0;
    let unsaved = 0;
    let kills = 0;
    let message = '';
    let messageT = 0;
    const say = (text: string, seconds = 2.5) => {
      message = text;
      messageT = seconds;
    };
    const level = () => levelFromXp(xp);
    const setHealth = () => {
      me.max = playerMaxHp(level());
    };
    async function loadXp() {
      try {
        if (signedIn) {
          const r = await fetch('/api/world', { cache: 'no-store' });
          if (r.ok) xp = (await r.json()).xp ?? 0;
        } else xp = Math.max(0, Number(window.localStorage.getItem(LOCAL_XP)) || 0);
      } catch {
        /* start from zero */
      }
      setHealth();
      me.hp = me.max;
    }
    async function saveXp(keepalive = false) {
      if (!unsaved) return;
      const gained = unsaved;
      unsaved = 0;
      try {
        if (signedIn) {
          const r = await fetch('/api/world', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ gained }), keepalive });
          if (!r.ok) unsaved += gained;
        } else window.localStorage.setItem(LOCAL_XP, String(xp));
      } catch {
        unsaved += gained;
      }
    }
    function gain(amount: number, x: number, z: number) {
      const before = level();
      xp += amount;
      unsaved += amount;
      number(x, groundHeight(x, z) + 4, z, `+${amount} XP`, '#fde047');
      if (level() > before) {
        setHealth();
        me.hp = me.max;
        say(`⭐ Level ${level()}!`, 3.5);
        ring(me.x, me.z, 7, '#fde047', 0.9);
        shatter(me.x, me.y + 2, me.z, 24, '#fde047', '#fff');
      }
    }
    loadXp();
    const saver = window.setInterval(() => void saveXp(), 12000);

    // ----- fighting -----
    function hurtFoe(foe: Foe, amount: number, big = false) {
      if (foe.dead) return;
      foe.hp -= amount;
      foe.hurt = 0.2;
      foe.tag.draw(Math.max(0, foe.hp / foe.maxHp));
      number(foe.x, groundHeight(foe.x, foe.z) + 3.2 * foe.kind.size, foe.z, String(amount), big ? effectColor : '#fff');
      if (foe.hp > 0) return;
      // it comes apart and vanishes
      foe.dead = RESPAWN_S;
      foe.group.visible = false;
      kills++;
      shatter(foe.x, groundHeight(foe.x, foe.z) + 1.4 * foe.kind.size, foe.z, graphic ? 26 : 12, graphic ? effectColor : foe.kind.color, glowColor);
      gain(xpFor(foe.kind, level()), foe.x, foe.z);
    }
    const alive = () => foes.filter((f) => !f.dead);
    function attack() {
      if (me.attack > 0 || me.dead) return;
      me.attack = ATTACK_COOLDOWN_S;
      me.swing = 0.25;
      // turn towards the nearest enemy that's close, so it works without careful aiming
      let near: Foe | null = null;
      let nearD = 7;
      for (const f of alive()) {
        const d = Math.hypot(f.x - me.x, f.z - me.z);
        if (d < nearD) {
          nearD = d;
          near = f;
        }
      }
      if (near) me.yaw = Math.atan2(near.x - me.x, near.z - me.z);
      const dx = Math.sin(me.yaw);
      const dz = Math.cos(me.yaw);
      const arc = new THREE.Mesh(new THREE.RingGeometry(1.2, ATTACK_REACH + 0.4, 24, 1, -Math.PI / 3, (Math.PI * 2) / 3), new THREE.MeshBasicMaterial({ color: effectColor, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
      arc.rotation.x = -Math.PI / 2;
      arc.rotation.z = me.yaw - Math.PI / 2;
      arc.position.set(me.x, me.y + 0.5, me.z);
      addFx(arc, 0.22, (k) => ((arc.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - k)));
      for (const f of alive()) {
        const rx = f.x - me.x;
        const rz = f.z - me.z;
        const d = Math.hypot(rx, rz);
        if (d < ATTACK_REACH + f.kind.size && (d < 1.4 || (rx * dx + rz * dz) / d > 0.35)) hurtFoe(f, playerDamage(level(), power));
      }
    }
    function skill() {
      if (me.skill > 0 || me.dead) return;
      me.skill = SKILL_COOLDOWN_S;
      const targets = alive().filter((f) => Math.hypot(f.x - me.x, f.z - me.z) <= SKILL_RADIUS * (graphic ? 1.5 : 1));
      // the more enemies around, the bigger the show
      const crowd = Math.min(1, targets.length / 8);
      const reach = (graphic ? 11 : 7) + crowd * (graphic ? 8 : 3);
      ring(me.x, me.z, reach, effectColor, 0.8);
      ring(me.x, me.z, reach * 0.6, glowColor, 0.6);
      if (graphic) ring(me.x, me.z, reach * 1.25, effectColor, 1);
      shatter(me.x, me.y + 1, me.z, 16 + Math.round(crowd * 30), effectColor, glowColor);
      flash(graphic ? 0.25 + crowd * 0.4 : 0.12);
      say(graphic && targets.length >= 3 ? `${GRAPHIC_HEROES[heroId].word} ×${targets.length}` : weapon.name, 1.6);
      for (const f of targets) {
        pillar(f.x, f.z, effectColor, graphic ? 0.9 : 0.5, graphic ? 26 : 12);
        hurtFoe(f, skillDamage(level(), power), true);
      }
    }

    // ----- input -----
    const keys = new Set<string>();
    let camYaw = Math.PI;
    let camPitch = 0.45;
    const kd = (e: KeyboardEvent) => {
      keys.add(e.key.toLowerCase());
      if (e.key === ' ') e.preventDefault();
    };
    const ku = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
    let dragging: number | null = null;
    let last = { x: 0, y: 0 };
    const down = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button === 0) {
        attack();
        return;
      }
      // right mouse button, or a finger on the right half of the screen, turns the camera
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

    // ----- every frame -----
    let raf = 0;
    let prev = performance.now();
    let hudAt = 0;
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
      if (keys.has('arrowleft') || keys.has('q')) camYaw += 2 * dt;
      if (keys.has('arrowright') || keys.has('e')) camYaw -= 2 * dt;

      if (me.dead > 0) {
        me.dead -= dt;
        if (me.dead <= 0) {
          me.x = VILLAGE.x;
          me.z = VILLAGE.z + 4;
          me.hp = me.max;
          avatar.group.visible = true;
        }
      } else {
        // moving, relative to the camera
        const forward = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0) + input.current.moveY;
        const right = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0) + input.current.moveX;
        const len = Math.hypot(forward, right);
        if (len > 0.05) {
          const k = Math.min(1, len) / len;
          const fx_ = -Math.sin(camYaw);
          const fz_ = -Math.cos(camYaw);
          const mx = (fx_ * forward + -fz_ * right) * k;
          const mz = (fz_ * forward + fx_ * right) * k;
          me.x += mx * speed * dt;
          me.z += mz * speed * dt;
          me.yaw = Math.atan2(mx, mz);
          const edge = Math.hypot(me.x, me.z);
          if (edge > ISLAND_RADIUS - 1) {
            me.x *= (ISLAND_RADIUS - 1) / edge;
            me.z *= (ISLAND_RADIUS - 1) / edge;
          }
        }
        // jumping and the ground
        const floor = groundHeight(me.x, me.z);
        if ((keys.has(' ') || input.current.jump) && me.grounded) {
          me.vy = 9;
          me.grounded = false;
        }
        me.vy -= 26 * dt;
        me.y += me.vy * dt;
        if (me.y <= floor) {
          me.y = floor;
          me.vy = 0;
          me.grounded = true;
        }
        me.attack -= dt;
        me.skill -= dt;
        me.regen += dt;
        if ((keys.has('f') || input.current.attack) && me.attack <= 0) attack();
        if ((keys.has('r') || keys.has('x') || input.current.skill) && me.skill <= 0) skill();
        input.current.skill = false;
        if (me.hp < me.max && me.regen > 5) me.hp = Math.min(me.max, me.hp + me.max * 0.03 * dt);
        if (zoneAt(me.x, me.z) === 'village') me.hp = Math.min(me.max, me.hp + me.max * 0.12 * dt);
      }
      avatar.group.position.set(me.x, me.y, me.z);
      avatar.group.rotation.y = me.yaw;
      const walking = Math.hypot(input.current.moveX, input.current.moveY) > 0.05 || ['w', 'a', 's', 'd', 'arrowup', 'arrowdown'].some((k) => keys.has(k));
      const t = now / 1000;
      const stride = walking && me.grounded ? Math.sin(t * 11) * 0.8 : 0;
      avatar.legL.rotation.x = stride;
      avatar.legR.rotation.x = -stride;
      avatar.armL.rotation.x = -stride;
      avatar.armR.rotation.x = me.swing > 0 ? -2 + me.swing * 4 : stride;
      me.swing -= dt;

      // enemies
      const inVillage = zoneAt(me.x, me.z) === 'village';
      for (const f of foes) {
        if (f.dead) {
          f.dead -= dt;
          if (f.dead <= 0) {
            f.hp = f.maxHp;
            f.x = f.home.x;
            f.z = f.home.z;
            f.group.visible = true;
            f.tag.draw(1);
          }
          continue;
        }
        const dx = me.x - f.x;
        const dz = me.z - f.z;
        const d = Math.hypot(dx, dz);
        const aggro = f.kind.id === 'golem' ? 11 : 14;
        let tx = f.x;
        let tz = f.z;
        let sp = 0;
        if (me.dead <= 0 && !inVillage && d < aggro && Math.hypot(f.x - f.home.x, f.z - f.home.z) < 32) {
          tx = me.x;
          tz = me.z;
          sp = f.kind.speed * 1.35;
        } else {
          f.wander.t -= dt;
          if (f.wander.t <= 0) {
            f.wander = { x: f.home.x + (Math.random() - 0.5) * 12, z: f.home.z + (Math.random() - 0.5) * 12, t: 2 + Math.random() * 3 };
          }
          tx = f.wander.x;
          tz = f.wander.z;
          sp = f.kind.speed * 0.35;
        }
        const vx = tx - f.x;
        const vz = tz - f.z;
        const vd = Math.hypot(vx, vz);
        if (vd > (tx === me.x ? 1.6 + f.kind.size : 0.4)) {
          f.x += (vx / vd) * sp * dt;
          f.z += (vz / vd) * sp * dt;
          f.group.rotation.y = Math.atan2(vx, vz);
        }
        if (zoneAt(f.x, f.z) === 'village') {
          f.x -= (VILLAGE.x - f.x) * 0.05;
        }
        f.group.position.set(f.x, groundHeight(f.x, f.z) + (f.kind.id === 'slime' ? Math.abs(Math.sin(t * 4 + f.home.x)) * 0.5 : 0), f.z);
        f.hitCooldown -= dt;
        if (me.dead <= 0 && !inVillage && d < 1.8 + f.kind.size && f.hitCooldown <= 0) {
          f.hitCooldown = 1.1;
          me.hp -= f.kind.damage;
          me.regen = 0;
          number(me.x, me.y + 4.2, me.z, `-${f.kind.damage}`, '#f87171');
          if (me.hp <= 0) {
            me.dead = RESPAWN_S - 5;
            avatar.group.visible = false;
            shatter(me.x, me.y + 2, me.z, 18, '#f87171', '#fff');
            say('You were defeated. Back to the village…', 3.5);
          }
        }
        f.hurt -= dt;
        (f.body.material as THREE.MeshStandardMaterial).emissive.set(f.hurt > 0 ? '#ffffff' : '#000000');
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
      tmp.set(me.x + Math.sin(camYaw) * Math.cos(camPitch) * dist, me.y + 2.5 + Math.sin(camPitch) * dist, me.z + Math.cos(camYaw) * Math.cos(camPitch) * dist);
      tmp.y = Math.max(tmp.y, groundHeight(tmp.x, tmp.z) + 1.2);
      camera.position.lerp(tmp, Math.min(1, dt * 10));
      camera.lookAt(me.x, me.y + 2.4, me.z);
      sun.position.set(me.x + 25, me.y + 45, me.z + 18);
      sun.target.position.set(me.x, me.y, me.z);
      sea.position.y = -0.55 + Math.sin(t) * 0.08;
      fire.scale.y = 0.9 + Math.sin(t * 9) * 0.2;
      fireLight.intensity = 1.8 + Math.sin(t * 13) * 0.4;
      beacon.rotation.y = t;
      messageT -= dt;
      renderer.render(scene, camera);

      if (now - hudAt > 100) {
        hudAt = now;
        const lv = level();
        setHud({ hp: Math.max(0, Math.round(me.hp)), maxHp: me.max, level: lv, xp, from: xpToReach(lv), to: xpToReach(lv + 1), skill: Math.max(0, Math.ceil(me.skill)), zone: ZONE_NAMES[zoneAt(me.x, me.z)] ?? '', kills, message: messageT > 0 ? message : '' });
      }
    }
    raf = requestAnimationFrame(frame);
    const onHide = () => void saveXp(true);
    window.addEventListener('pagehide', onHide);

    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(saver);
      window.removeEventListener('pagehide', onHide);
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      canvas.removeEventListener('contextmenu', noMenu);
      void saveXp(true);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
        const mat = m.material as (THREE.Material & { map?: THREE.Texture | null }) | THREE.Material[] | undefined;
        for (const one of Array.isArray(mat) ? mat : [mat]) {
          (one as (THREE.Material & { map?: THREE.Texture | null }) | undefined)?.map?.dispose?.();
          one?.dispose?.();
        }
      });
      renderer.dispose();
    };
  }, [heroId, appearance, heroLevel, signedIn]);

  if (error) return <p className="event-error">{error}</p>;
  const share = hud.to > hud.from ? Math.min(1, (hud.xp - hud.from) / (hud.to - hud.from)) : 1;
  return (
    <div className="world" ref={holderRef}>
      <canvas ref={canvasRef} />
      <div className="world-flash" ref={flashRef} />
      <div className="world-hud">
        <div className="world-bars">
          <strong>
            Lv {hud.level} · {CHARACTERS.find((c) => c.id === heroId)?.name}
          </strong>
          <div className="world-bar hp" title="Health">
            <i style={{ width: `${(hud.hp / hud.maxHp) * 100}%` }} />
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
        </div>
        <div className="world-where">
          {hud.zone} · {hud.kills} defeated
          <button className="ability-btn story-skip" onClick={onChangeHero}>
            Change hero
          </button>
        </div>
      </div>
      {hud.message && <div className="world-message">{hud.message}</div>}
      <p className="world-help">Move: WASD · Attack: click or F · Special: R · Jump: Space · Turn the camera: right-drag, or Q / E</p>
      <FixedStick onMove={(x, y) => ((input.current.moveX = x), (input.current.moveY = y))} />
      <div className="world-buttons">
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
    </div>
  );
}
