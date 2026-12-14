'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import FixedStick from '../FixedStick';
import FloatingStick from '../FloatingStick';
import HoldButton from '../HoldButton';
import WorldMap, { type MapMarker } from './WorldMap';
import AvatarCreator from './AvatarCreator';
import { ItemBook, MonsterBook } from './Catalogs';
import { CHARACTERS, type Appearance } from '../rpg/pixelArt';
import { rarityOf } from '../rpg/gacha';
import { overallPower } from '../rpg/progression';
import { getSignatureWeapon } from '../rpg/weapons';
import { GRAPHIC_HEROES } from '../rpg/spectacle';
import {
  BIOMES,
  DOME,
  type Island,
  SKY_ISLAND,
  gravityAt,
  inDome,
  TIER_INFO,
  HOUSE_BY_ID,
  LANDMARKS,
  NPCS,
  NPC_INFO,
  NPC_REACH,
  type Npc,
  RELICS,
  RELIC_REACH,
  SECRET_ISLAND,
  SECRET_MIST,
  SECRET_SHRINE,
  SEA_LEVEL,
  START_TOWN,
  TOWNS,
  biomeAt,
  cellOf,
  decodeSeen,
  emptySeen,
  encodeSeen,
  groundHeight,
  islandAt,
  isSeen,
  reveal,
  townAt,
} from './atlas';
import { HABITATS, MONSTER_BY_ID, type Monster, SPAWNS, type Spawn, humanName, isHuman } from './monsters';
import { ITEM_BY_ID, ITEMS, PICKUP_REACH, RARITY, type Spawned } from './items';
import { ARTS, type ArtId, BOAT_SPEED, FLIGHT, MASTERY_LEVELS, MAX_SMITH, POINTS_PER_LEVEL, SHOP_WARES, STATS, SWITCH_COST, WARE_BY_ID, type Stats, bountyFor, dayOf, emptyStats, masteryLevel, PROFICIENCY, PROFICIENCY_FOR, PROFICIENCY_ICON, pointsFor, totalKills, KILLS_PER_POINT, proficiencyBonus, smithBonus, smithCost, spent, statBonus } from './economy';
import { COLORS, type Look, SKINS } from './look';
import { type FlightGear, buildDigSpot, buildQuirkBlock, buildQuirkPad, buildQuirkTile, buildSpring, buildDome, buildFlightGear, buildPad, buildPerson, buildPortal, buildRaidBoss, buildSign, buildSkyIsland, buildSparkle, buildSpeedTile, buildTownsperson, buildUpdraft } from './builders';
import { CHUNK, buildAvatar, buildAvatarFromLook, buildBoat, buildHabitat, buildItemModel, buildLandmark, buildMonster, buildNpc, buildScenery, buildTerrain, buildTown, disposeShared, makeBubble, makeTag, type Tag } from './builders';
import { WorldCombat, specialCooldown, specialScale, type Target } from './combat3d';
import { type LiveTrack, type Move, type Sample, IDLE_EVERY_MS, SEND_EVERY_MS, addLiveSample, openLive, sampleAt } from './realtime';
import { BODY, JUMP_SPEED, floorAt, headroom, slide, stepBody } from './solids';
import { SKY_CEILING, canTakeOff, stepFlight, FLIGHT_LEVELS, GROUND_REFILL, MAX_FLIGHT, START_COST, flightFor, flightLevel, flightOf, flightStep, trainCost } from './flight';
import { FOODS, FOODS_BY_ROLE, MASTER_REWARD, PEOPLE, PERSON_REACH, type Person, SPAR_PRICE, SPAR_ROLES, favouriteOf, jobFor, jokeOf, personY, serviceKey, serviceOf, storyOf } from './people';
import { TELEPORT_ISLANDS } from './teleport';
import { DIG_REACH, DIG_SPOTS, QUIRK_BLOCKS, QUIRK_PADS, QUIRK_SPRINGS, QUIRK_TILES, QUIRK_XP, type QuirkId, describeIsland, farIslandFor, quirkOf, windOf } from './quirks';
import { PADS, PAD_LAUNCH, PAD_REACH, PORTALS, PORTAL_REACH, SECRETS, SECRET_REACH, SECRET_SHOW, SIGNS, SIGN_REACH, SPEED_TILES, UPDRAFTS } from './specials';
import { TEAMS, TEAM_BY_ID } from './teams';
import { type AdminTier, atLeast } from '../admin/tiers';
import { RAIDS, RAID_REACH, RAID_RESPAWN_MS, type Raid } from './raids';
import { ABILITIES, ABILITY_BY_KEY, type AbilityId, DASH_DISTANCE, WAVE_RADIUS } from './abilities';
import { levelFromXp, playerDamage, playerMaxHp, skillDamage, xpToReach } from './rules';

// The open world: 51 islands far apart in one shared world, with a secret one hidden in the mist. The only warp is a Warp Crystal card: otherwise swim,
// fly or sail. Towns have eight kinds of townspeople, every monster lives in its own habitat, items lie about and
// move, landmarks can be climbed by jumping, and every hero attacks like their weapon in the normal game.

interface Props {
  heroId: string;
  appearance: Appearance;
  heroLevel: number;
  me: { id: string; name: string } | null;
  onChangeHero: () => void;
}
interface Prog {
  xp: number;
  coins: number;
  crystals: number;
  inv: Record<string, number>;
  smith: number;
  stats: Partial<Stats>;
  mastery: Record<string, number>;
  arts: Record<string, string[]>;
  look: Look | null;
  bounty: { town: string; day: number; base: number } | null;
  bountyDone: string[];
  relics: string[];
  secretDone: boolean;
  owned: { id: string; uses: number }[];
  kills: Record<string, number>;
  house: string | null;
  flight: { level: number; xp: number };
  bonusPoints: number;
  met: string[];
  tier: AdminTier | null;
  secretPasses: number;
  secretUntil: number;
  found: string[];
  quests: Record<string, { monster: string; need: number; base: number; day: number }>;
  questsDone: string[];
  served: string[];
  dug: string[];
}
interface Hud {
  hp: number;
  maxHp: number;
  level: number;
  xp: number;
  from: number;
  to: number;
  skill: number;
  energy: number;
  maxEnergy: number;
  flying: boolean;
  boat: boolean;
  place: string;
  action: string | null;
  pvp: boolean;
  online: number;
  live: boolean;
  cds: number[];
  abilities: { id: AbilityId; left: number; total: number; locked: boolean }[];
  raid: { name: string; icon: string; hp: number; max: number; mine: number; fighters: number } | null;
  flightName: string;
  boosts: { icon: string; left: number }[];
}
interface ChatLine {
  id: number;
  name: string;
  body: string;
  mine: boolean;
}
interface Ctl {
  setPvp: (on: boolean) => void;
  useSlot: (i: number) => void;
  warp: (to: string) => void;
  useWare: (id: string) => void;
  interact: () => void;
  ability: (id: AbilityId) => void;
  act: (body: Record<string, unknown>) => Promise<string>;
  recall: () => void;
  usePass: () => void;
  talkDo: (person: Person, what: string, extra?: Record<string, unknown>) => Promise<string>;
  deleteChat: (id: number) => void;
  visitors: (sign: string) => void;
  admin: (body: Record<string, unknown>) => Promise<string>;
  joinTeam: (team: string) => Promise<string>;
  saveLook: (look: Look) => Promise<string | null>;
  chat: (text: string) => Promise<string | null>;
  state: () => { x: number; z: number; seen: Uint8Array; others: MapMarker[]; house: { x: number; z: number } | null };
}
// giants, tiny folk and slow time change the monsters of an island; some islands give more XP
function quirkMonster(m: Monster, island: string): Monster {
  const q = quirkOf(island)?.id;
  if (!q || m.id === 'warden') return m;
  let out = m;
  if (q === 'giants') out = { ...m, hp: m.hp * 2, damage: Math.round(m.damage * 1.3), size: m.size * 1.7, name: `Giant ${m.name}` };
  if (q === 'tiny') out = { ...m, hp: Math.max(1, Math.round(m.hp * 0.6)), damage: Math.max(1, Math.round(m.damage * 0.7)), size: m.size * 0.55, speed: m.speed * 1.5, name: `Tiny ${m.name}` };
  if (q === 'slowtime') out = { ...m, speed: m.speed * 0.5 };
  const xp = QUIRK_XP[q];
  return xp ? { ...out, xp: Math.round(out.xp * xp) } : out;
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
  duel?: boolean; // a fighter you hired: fights you even in town
}
interface Remote {
  id: string;
  name: string;
  hero: string;
  lookKey: string;
  avatar: ReturnType<typeof buildAvatar>;
  tag: Tag;
  samples: Sample[];
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  level: number;
  pvp: boolean;
  bubble: THREE.Sprite | null;
  bubbleUntil: number;
  gear: FlightGear;
  track: LiveTrack;
  team?: string | null;
}
interface Bit {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
  spin: number;
  size: number;
}

const LOCAL_SAVE = 'timeCrystalWorldGuest';
const STICK_KEY = 'timeCrystalWorldStick';
// the island chat is the site's everyone-chat, so it works straight away and players on the site can talk to you
const CHAT = 'world';
const MAX_LIVE_FOES = 60;
const SLOTS = 5;
const barOf = (a: string[]) => Array.from({ length: SLOTS }, (_, i) => a[i] ?? '');
const EMPTY_PROG: Prog = { xp: 0, coins: 0, crystals: 5, inv: {}, smith: 0, stats: {}, mastery: {}, arts: {}, look: null, bounty: null, bountyDone: [], relics: [], secretDone: false, owned: [], kills: {}, house: null, flight: { level: 0, xp: 0 }, bonusPoints: 0, met: [], tier: null, secretPasses: 0, secretUntil: 0, found: [], quests: {}, questsDone: [], served: [], dug: [] };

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
const avatarOf = (hero: string, look: Look | null, appearance: Appearance) => (look ? buildAvatarFromLook(look, { colors: COLORS, skins: SKINS }) : buildAvatar(hero, appearance));
const typing = () => {
  const el = document.activeElement as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA');
};

export default function WorldGame({ heroId, appearance, heroLevel, me, onChangeHero }: Props) {
  // only the id and name matter: a new `me` object each render must not restart the world
  const meId = me?.id ?? null;
  const meName = me?.name ?? 'Guest';
  const holderRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const flashRef = useRef<HTMLDivElement | null>(null);
  const ctl = useRef<Ctl | null>(null);
  const input = useRef({ moveX: 0, moveY: 0, attack: false, skill: false, jump: false, jumpTap: false, descend: false });
  const panelRef = useRef<string | null>(null);
  const [panel, setPanel] = useState<'map' | 'monsters' | 'items' | 'hero' | 'npc' | 'avatar' | 'warp' | 'talk' | 'visitors' | 'admin' | 'team' | null>(null);
  const [npc, setNpc] = useState<Npc | null>(null);
  const [talk, setTalk] = useState<Person | null>(null);
  const [talkNote, setTalkNote] = useState<string>('');
  const [visitors, setVisitors] = useState<{ sign: string; count: number; visitors: { name: string; at: string; me?: boolean }[]; ready?: boolean } | null>(null);
  const [teams, setTeams] = useState<{ event: { season: number; active: boolean }; ready: boolean; mine: { team: string; points: number } | null; teams: { id: string; points: number; members: number }[]; top: { name: string; team: string; points: number }[] } | null>(null);
  const [adminData, setAdminData] = useState<{ tier: AdminTier; ready: boolean; access: { id: string; name: string }[]; online: { id: string; name: string; x: number; z: number }[]; event: { season: number; active: boolean } } | null>(null);
  const [adminWho, setAdminWho] = useState('');
  const [adminGive, setAdminGive] = useState({ coins: 10000, crystals: 50 });
  const chatListRef = useRef<HTMLUListElement | null>(null);
  const [hud, setHud] = useState<Hud>({ hp: 100, maxHp: 100, level: 1, xp: 0, from: 0, to: 60, skill: 0, energy: 100, maxEnergy: 100, flying: false, boat: false, place: '', action: null, pvp: false, online: 1, live: false, cds: [0, 0, 0, 0, 0], boosts: [], abilities: [], flightName: '', raid: null });
  const [prog, setProg] = useState<Prog>(EMPTY_PROG);
  const [toast, setToast] = useState<{ text: string; id: number } | null>(null);
  const [bar, setBar] = useState<string[]>(barOf([]));
  const [catalog, setCatalog] = useState<{ id: string; owners: number; cap: number }[]>([]);
  const [chat, setChat] = useState<ChatLine[]>([]);
  const [chatOpen, setChatOpen] = useState(true);
  const [draft, setDraft] = useState('');
  const [stick, setStick] = useState<'easy' | 'fixed'>('easy');
  const [full, setFull] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mapTick, setMapTick] = useState(0);
  const [statDraft, setStatDraft] = useState<Stats>(emptyStats());
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const barRef = useRef<string[]>(barOf([]));
  const progRef = useRef(prog);
  progRef.current = prog;

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STICK_KEY);
      if (saved === 'fixed' || saved === 'easy') setStick(saved);
    } catch {
      /* the default */
    }
  }, []);
  useEffect(() => {
    if (teams?.ready && teams.event.active && !teams.mine && panel === null) setPanel('team');
  }, [teams, panel]);
  useEffect(() => {
    const ul = chatListRef.current;
    if (ul) ul.scrollTop = ul.scrollHeight;
  }, [chat, chatOpen]);
  useEffect(() => {
    if (panel !== 'talk') setTalkNote('');
  }, [panel]);
  useEffect(() => {
    panelRef.current = panel;
    setNote(null);
    if (panel === 'hero') setStatDraft({ ...emptyStats(), ...progRef.current.stats });
  }, [panel]);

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
  useEffect(() => {
    if (panel !== 'map') return;
    const t = window.setInterval(() => setMapTick((n) => n + 1), 700);
    return () => window.clearInterval(t);
  }, [panel]);

  const refreshCatalog = useCallback(async () => {
    if (!meId) return;
    try {
      const r = await fetch('/api/world/items', { cache: 'no-store' });
      if (r.ok) setCatalog((await r.json()).catalog ?? []);
    } catch {
      /* offline */
    }
  }, [meId]);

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
    const signedIn = !!meId;
    const hero = CHARACTERS.find((c) => c.id === heroId) ?? CHARACTERS[0];
    const weapon = getSignatureWeapon(heroId);
    const graphic = GRAPHIC_HEROES[heroId];
    const power = Math.min(2.2, Math.max(0.8, overallPower(rarityOf(heroId), heroLevel) / 420));
    const baseSpeed = Math.min(11, Math.max(6.5, 7.5 * (140 / hero.stats.moveMs)));
    const effectColor = graphic?.color ?? weapon.color;
    const glowColor = graphic?.glow ?? weapon.color;
    const P: Prog = JSON.parse(JSON.stringify(EMPTY_PROG));
    const publish = () => setProg(JSON.parse(JSON.stringify(P)));

    renderer.setPixelRatio(Math.min(1.75, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#7dd3fc');
    scene.fog = new THREE.Fog('#bae6fd', 90, 260);
    const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 600);
    const hemi = new THREE.HemisphereLight('#e0f2fe', '#3f6212', 0.95);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight('#fff7ed', 1.35);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 160 });
    scene.add(sun, sun.target);
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), new THREE.MeshStandardMaterial({ color: '#0ea5e9', transparent: true, opacity: 0.84, roughness: 0.25, metalness: 0.2 }));
    sea.rotation.x = -Math.PI / 2;
    scene.add(sea);
    // the mist round the Secret Isle
    const mist = new THREE.Mesh(new THREE.CylinderGeometry(SECRET_MIST, SECRET_MIST, 80, 48, 1, true), new THREE.MeshBasicMaterial({ color: '#e9d5ff', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
    mist.position.set(SECRET_ISLAND.x, 20, SECRET_ISLAND.z);
    scene.add(mist);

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

    // ----- you: the same body the climbing rules move -----
    const player = { x: START_TOWN.x, z: START_TOWN.z + 3, y: 0, vy: 0, coyote: 0, buffer: 0, yaw: Math.PI, hp: 100, max: 100, attack: 0, skill: 0, regen: 0, swing: 0, grounded: true, dead: 0, pvp: false, swim: false, energy: 100, flying: false, boat: false, vx: 0, vz: 0, outOfStamina: false, flyMode: 'straight' as 'up' | 'down' | 'straight' };
    const fly = () => flightFor(heroId, P.flight.xp, P.stats.agility ?? 0);
    const staminaMax = () => fly().stamina;
    let unsavedFlown = 0;
    player.y = Math.max(groundHeight(player.x, player.z), SEA_LEVEL - 0.4);
    let avatar = avatarOf(heroId, null, appearance);
    scene.add(avatar.group);
    const myTag = makeTag(meName, 'Lv 1', 1, '#fde68a');
    myTag.sprite.position.y = 4.9;
    avatar.group.add(myTag.sprite);
    const myGear = buildFlightGear(flightOf(heroId).gear, effectColor);
    avatar.group.add(myGear.group);
    const boatMesh = buildBoat();
    boatMesh.visible = false;
    scene.add(boatMesh);
    const myBubble: { sprite: THREE.Sprite | null; until: number } = { sprite: null, until: 0 };
    function setMyLook(look: Look | null) {
      scene.remove(avatar.group);
      avatar.group.remove(myTag.sprite);
      if (myBubble.sprite) avatar.group.remove(myBubble.sprite);
      avatar = avatarOf(heroId, look, appearance);
      avatar.group.add(myTag.sprite);
      if (myBubble.sprite) avatar.group.add(myBubble.sprite);
      avatar.group.add(myGear.group);
      scene.add(avatar.group);
    }
    function moveTo(x: number, z: number) {
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) queue.push([Math.floor(x / CHUNK) + dx, Math.floor(z / CHUNK) + dz]);
      player.x = x;
      player.z = z;
      player.y = inDome(x, z) ? groundHeight(x, z) : Math.max(floorAt(x, z, 999), SEA_LEVEL - 0.4);
      player.vy = 0;
      player.grounded = true;
      player.flying = false;
      wantChunks(x, z);
    }
    moveTo(player.x, player.z);
    for (let i = 0; i < 9; i++) buildOne();

    // ----- things that appear as you come near: towns, landmarks, townspeople, habitats, relics -----
    const near = new Map<string, THREE.Object3D>();
    const folk = new Map<string, { p: Person; av: ReturnType<typeof buildPerson>; x: number; z: number; tx: number; tz: number; t: number; line: number; bubble: THREE.Sprite | null; bubbleUntil: number }>();
    const houseTags = new Map<string, Tag>();
    const townById = new Map(TOWNS.map((t) => [t.id, t]));
    function syncNearby() {
      const showWithin = (id: string, x: number, z: number, radius: number, make: () => THREE.Object3D) => {
        const d = Math.hypot(x - player.x, z - player.z);
        const have = near.get(id);
        if (!have && d < radius) {
          const obj = make();
          scene.add(obj);
          near.set(id, obj);
        } else if (have && d > radius + 60) {
          scene.remove(have);
          near.delete(id);
        }
      };
      const drop = (id: string) => {
        const had = near.get(id);
        if (had) {
          scene.remove(had);
          near.delete(id);
        }
      };
      for (const town of TOWNS) {
        showWithin(town.id, town.x, town.z, 320, () => {
          const g = buildTown(town);
          for (const h of town.houses) {
            const tag = makeTag('Free house', `needs level ${town.minLevel}`, 1, '#e2e8f0');
            tag.sprite.position.set(h.x, groundHeight(h.x, h.z) + 7, h.z);
            g.add(tag.sprite);
            houseTags.set(h.id, tag);
          }
          const label = makeTag(town.name, `${TIER_INFO[town.tier].name} · ${town.ground.name} · safe`, 1, '#fde047');
          label.sprite.position.set(town.x, groundHeight(town.x, town.z) + 10, town.z);
          label.sprite.scale.set(8, 2.5, 1);
          g.add(label.sprite);
          return g;
        });
      }
      for (const l of LANDMARKS) showWithin(l.id, l.x, l.z, 380, () => buildLandmark(l));
      for (const n of NPCS) {
        showWithin(n.id, n.x, n.z, 120, () => {
          const info = NPC_INFO[n.kind];
          const g = buildTownsperson(n.id, info.color, info.icon, n.name, ({ shop: 1, navigator: 12, healer: 9, tailor: 3, smith: 11, bounty: 4, guide: 2, cards: 7, sky: 15, harbor: 12 } as Record<string, number>)[n.kind] ?? 0);
          const town = townById.get(n.town);
          g.position.set(n.x, groundHeight(n.x, n.z), n.z);
          if (town) g.rotation.y = Math.atan2(town.x - n.x, town.z - n.z);
          return g;
        });
      }
      for (const p of PEOPLE) {
        if (Math.abs(p.x - player.x) > 180 || Math.abs(p.z - player.z) > 180) {
          if (near.has(`person:${p.id}`)) {
            scene.remove(near.get(`person:${p.id}`)!);
            near.delete(`person:${p.id}`);
            folk.delete(p.id);
          }
          continue;
        }
        showWithin(`person:${p.id}`, p.x, p.z, 110, () => {
          const av = buildPerson(p);
          av.group.position.set(p.x, personY(p), p.z);
          folk.set(p.id, { p, av, x: p.x, z: p.z, tx: p.x, tz: p.z, t: Math.random() * 3, line: 0, bubble: null, bubbleUntil: 0 });
          return av.group;
        });
        if (!near.has(`person:${p.id}`)) folk.delete(p.id);
      }
      for (const h of HABITATS) {
        showWithin(h.id, h.x, h.z, 200, () => {
          const g = buildHabitat(h.habitat, MONSTER_BY_ID.get(h.kind)?.color ?? '#ffffff');
          g.position.set(h.x, groundHeight(h.x, h.z), h.z);
          return g;
        });
      }
      // relics only glow when you're close
      for (const r of RELICS) {
        if (P.relics.includes(r.id)) drop(`relic:${r.id}`);
        else
          showWithin(`relic:${r.id}`, r.x, r.z, 25, () => {
            const g = buildItemModel('timeshard', '#f0abfc');
            g.position.set(r.x, groundHeight(r.x, r.z) + 0.5, r.z);
            g.scale.setScalar(1.6);
            return g;
          });
      }
      showWithin('sky-island', SKY_ISLAND.x, SKY_ISLAND.z, 520, () => {
        const g = buildSkyIsland(SKY_ISLAND.r, SKY_ISLAND.top);
        g.position.set(SKY_ISLAND.x, 0, SKY_ISLAND.z);
        return g;
      });
      showWithin('dome', DOME.x, DOME.z, 360, () => {
        const g = buildDome(DOME.r, DOME.floor);
        g.position.set(DOME.x, 0, DOME.z);
        return g;
      });
      for (const p of PORTALS)
        showWithin(`portal:${p.id}`, p.x, p.z, 170, () => {
          const g = buildPortal(p.color, p.name);
          g.position.set(p.x, p.y, p.z);
          return g;
        });
      for (const s of SIGNS)
        showWithin(`sign:${s.id}`, s.x, s.z, 110, () => {
          const g = buildSign(s.name);
          g.position.set(s.x, s.y, s.z);
          return g;
        });
      for (const s of SECRETS) {
        if (P.found.includes(s.id)) drop(`secret:${s.id}`);
        else
          showWithin(`secret:${s.id}`, s.x, s.z, SECRET_SHOW, () => {
            const g = buildSparkle();
            g.position.set(s.x, s.y, s.z);
            return g;
          });
      }
      PADS.forEach((p, i) =>
        showWithin(`pad:${i}`, p.x, p.z, 160, () => {
          const g = buildPad();
          g.position.set(p.x, p.y, p.z);
          return g;
        })
      );
      SPEED_TILES.forEach((p, i) =>
        showWithin(`tile:${i}`, p.x, p.z, 160, () => {
          const g = buildSpeedTile();
          g.position.set(p.x, p.y + 0.02, p.z);
          g.rotation.y = p.yaw;
          return g;
        })
      );
      QUIRK_BLOCKS.forEach((b, i) =>
        showWithin(`qb:${i}`, b.x, b.z, 170, () => {
          const g = buildQuirkBlock(b);
          g.position.set(b.x, b.bottom, b.z);
          return g;
        })
      );
      QUIRK_PADS.forEach((q, i) =>
        showWithin(`qp:${i}`, q.x, q.z, 160, () => {
          const g = buildQuirkPad(q.kind);
          g.position.set(q.x, q.y, q.z);
          return g;
        })
      );
      QUIRK_TILES.forEach((q, i) =>
        showWithin(`qt:${i}`, q.x, q.z, 160, () => {
          const g = buildQuirkTile(q.kind);
          g.position.set(q.x, q.y + 0.02, q.z);
          g.rotation.y = q.yaw;
          return g;
        })
      );
      QUIRK_SPRINGS.forEach((q, i) =>
        showWithin(`qs:${i}`, q.x, q.z, 160, () => {
          const g = buildSpring(q.r);
          g.position.set(q.x, q.y, q.z);
          return g;
        })
      );
      const today = dayOf(Date.now());
      for (const d of DIG_SPOTS) {
        if (P.dug.includes(`${d.id}:${today}`)) drop(`dig:${d.id}`);
        else
          showWithin(`dig:${d.id}`, d.x, d.z, 120, () => {
            const g = buildDigSpot();
            g.position.set(d.x, d.y, d.z);
            return g;
          });
      }
      UPDRAFTS.forEach((u, i) =>
        showWithin(`updraft:${i}`, u.x, u.z, 300, () => {
          const g = buildUpdraft(u.r);
          g.position.set(u.x, SKY_ISLAND.top - 20, u.z);
          return g;
        })
      );
      if (P.relics.length >= RELICS.length && !P.secretDone)
        showWithin('shrine', SECRET_SHRINE.x, SECRET_SHRINE.z, 200, () => {
          const g = buildItemModel('wardencrown', '#fde047');
          g.position.set(SECRET_SHRINE.x, groundHeight(SECRET_SHRINE.x, SECRET_SHRINE.z) + 0.5, SECRET_SHRINE.z);
          g.scale.setScalar(2.2);
          return g;
        });
      else drop('shrine');
    }

    // ----- effects -----
    const bits: Bit[] = [];
    const fxList: { obj: THREE.Object3D; life: number; max: number; update: (k: number) => void }[] = [];
    const bitGeo = new THREE.BoxGeometry(0.4, 0.4, 0.4);
    // things break into shards of different shapes that fly, spin, bounce off the ground and fade, with a flash
    const shardGeos = [bitGeo, new THREE.TetrahedronGeometry(0.35, 0), new THREE.OctahedronGeometry(0.28, 0), new THREE.BoxGeometry(0.6, 0.15, 0.3)];
    function shatter(x: number, y: number, z: number, count: number, color: string, glow: string) {
      const n = Math.min(90, Math.round(count * 1.4));
      for (let i = 0; i < n; i++) {
        const mesh = new THREE.Mesh(shardGeos[i % shardGeos.length], new THREE.MeshBasicMaterial({ color: i % 3 ? color : glow, transparent: true }));
        mesh.position.set(x + (Math.random() - 0.5), y + (Math.random() - 0.5), z + (Math.random() - 0.5));
        mesh.rotation.set(Math.random() * 6, Math.random() * 6, 0);
        const a = Math.random() * Math.PI * 2;
        const v = 3 + Math.random() * 7;
        const size = 0.6 + Math.random() * 1.1;
        mesh.scale.setScalar(size);
        scene.add(mesh);
        bits.push({ mesh, vx: Math.cos(a) * v, vy: 4 + Math.random() * 8, vz: Math.sin(a) * v, life: 1.1 + Math.random() * 0.5, max: 1.4, spin: (Math.random() - 0.5) * 14, size });
      }
      if (count >= 12) combat.impact(x, z, glow, count >= 24);
    }
    function number(x: number, y: number, z: number, text: string, color: string) {
      const sprite = floating(text, color);
      sprite.position.set(x, y, z);
      scene.add(sprite);
      fxList.push({
        obj: sprite,
        life: 0.9,
        max: 0.9,
        update: (k) => {
          sprite.position.y = y + k * 2.4;
          (sprite.material as THREE.SpriteMaterial).opacity = 1 - k * k;
        },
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

    // ----- progress -----
    let unsavedXp = 0;
    let seen = emptySeen();
    const unsavedKills: Record<string, number> = {};
    let houses: Record<string, string> = {};
    const level = () => levelFromXp(P.xp);
    const bonus = () => statBonus(P.stats);
    const arts = () => P.arts[heroId] ?? [];
    const effects = { speed: 0, speedMult: 1, dmg: 0, dmgMult: 1, jump: 0, jumpMult: 1, xp: 0, xpMult: 1, magnet: 0, magnetR: 0, ghost: 0, maxHp: 0, maxMult: 1, guard: 0, guardMult: 1, shield: 0, shieldUntil: 0, slow: 0, root: 0, heal: 0, healX: 0, healZ: 0, healRate: 0, decoy: 0, decoyX: 0, decoyZ: 0, swim: 0, regen: 0 };
    const HEAL_REACH = 8;
    const DECOY_REACH = 30;
    const cdUntil: Record<string, number> = {};
    const maxHpNow = () => Math.round((playerMaxHp(level()) + bonus().hp) * (effects.maxHp > Date.now() ? effects.maxMult : 1));
    const merge = (d: Record<string, unknown>) => {
      for (const k of ['coins', 'crystals', 'inv', 'smith', 'stats', 'arts', 'look', 'bounty', 'bountyDone', 'relics', 'secretDone', 'xp', 'mastery', 'flight', 'bonusPoints', 'met', 'tier', 'secretPasses', 'secretUntil', 'found', 'quests', 'questsDone', 'served', 'dug'] as const) if (k in d && d[k] !== undefined && d[k] !== null) (P as unknown as Record<string, unknown>)[k] = d[k];
      if ('look' in d && d.look === null) P.look = null;
      if ('bounty' in d && d.bounty === null) P.bounty = null;
    };

    async function loadProgress() {
      try {
        if (signedIn) {
          const r = await fetch('/api/world', { cache: 'no-store' });
          if (r.ok) {
            const d = await r.json();
            merge(d);
            P.kills = d.monsters ?? {};
            P.house = d.house ?? null;
            seen = decodeSeen(d.seen);
            barRef.current = barOf(d.bar ?? []);
            setBar(barRef.current);
            if (P.look) setMyLook(P.look);
            // carry on where you were (or wake up at home)
            if (d.pos && Number.isFinite(d.pos.x) && Number.isFinite(d.pos.z)) moveTo(d.pos.x, d.pos.z);
            else {
              const p = respawnPoint();
              moveTo(p.x, p.z);
            }
          }
          const items = await fetch('/api/world/items', { cache: 'no-store' })
            .then((x) => (x.ok ? x.json() : null))
            .catch(() => null);
          if (items) {
            P.owned = items.mine ?? [];
            setCatalog(items.catalog ?? []);
            syncItems(items.spawns ?? []);
          }
        } else {
          const local = JSON.parse(window.localStorage.getItem(LOCAL_SAVE) ?? '{}');
          P.xp = Math.max(0, Number(local.xp) || 0);
          seen = decodeSeen(local.seen);
          P.kills = local.monsters ?? {};
          if (local.pos && Number.isFinite(local.pos.x)) moveTo(local.pos.x, local.pos.z);
        }
      } catch {
        /* start fresh */
      }
      player.max = maxHpNow();
      player.hp = player.max;
      player.energy = staminaMax();
      reveal(seen, player.x, player.z, 80);
      publish();
    }
    async function saveProgress(keepalive = false) {
      const gained = unsavedXp;
      const bookDelta = { ...unsavedKills };
      unsavedXp = 0;
      for (const k of Object.keys(unsavedKills)) delete unsavedKills[k];
      const pos = { x: player.x, z: player.z };
      try {
        if (signedIn) {
          const flown = Math.round(unsavedFlown * 10) / 10;
          unsavedFlown = 0;
          const r = await fetch('/api/world', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ gained, seen: encodeSeen(seen), monsters: bookDelta, bar: barRef.current.filter(Boolean), pos, flown }), keepalive });
          if (!r.ok) unsavedFlown += flown;
          if (!r.ok) throw new Error('not saved');
          const d = await r.json();
          const before = P.crystals;
          merge({ coins: d.coins, crystals: d.crystals, mastery: d.mastery, flight: d.flight });
          if (P.crystals > before) say(`💠 Proficiency rank up! +${P.crystals - before} Mastery Crystals`);
          publish();
        } else window.localStorage.setItem(LOCAL_SAVE, JSON.stringify({ xp: P.xp, seen: encodeSeen(seen), monsters: P.kills, pos }));
      } catch {
        unsavedXp += gained;
        for (const [k, n] of Object.entries(bookDelta)) unsavedKills[k] = (unsavedKills[k] ?? 0) + n;
      }
    }
    function gain(amount: number, x: number, z: number) {
      const before = level();
      const got = Math.max(1, Math.round(amount * (effects.xp > Date.now() ? effects.xpMult : 1)));
      P.xp += got;
      unsavedXp += got;
      number(x, Math.max(groundHeight(x, z), 0) + 4, z, `+${got} XP`, '#fde047');
      if (level() > before) {
        player.max = maxHpNow();
        player.hp = player.max;
        say(`⭐ Level ${level()}! +${POINTS_PER_LEVEL * (level() - before)} stat points to spend (📈)`);
        combat.ring(player.x, player.z, 7, '#fde047', 0.9);
        shatter(player.x, player.y + 2, player.z, 24, '#fde047', '#ffffff');
        publish();
      }
    }
    // proficiency: counted here as you fight (the server keeps the real total, and pays crystals for each rank)
    function earnProficiency(points: number, x: number, z: number) {
      if (!signedIn || points <= 0) return;
      const before = masteryLevel(P.mastery[heroId] ?? 0);
      P.mastery = { ...P.mastery, [heroId]: (P.mastery[heroId] ?? 0) + points };
      number(x, Math.max(groundHeight(x, z), 0) + 5.4, z, `+${points} ✦`, '#c4b5fd');
      const after = masteryLevel(P.mastery[heroId]);
      if (after > before) {
        say(`${PROFICIENCY_ICON[after]} ${hero.name} is now ${PROFICIENCY[after]}! (+${4 * after}% damage)`);
        combat.ring(player.x, player.z, 9, '#c4b5fd', 1);
      }
    }
    const xpOf = (m: Monster) => {
      const gap = level() - m.level;
      return Math.round(m.xp * (gap <= 2 ? 1 : Math.max(0.1, 1 - (gap - 2) * 0.12)));
    };

    // ----- monsters, living in their habitats -----
    const foes = new Map<string, Foe>();
    const deadUntil = new Map<string, number>();
    const shots: { mesh: THREE.Mesh; vx: number; vz: number; life: number; damage: number }[] = [];
    function removeFoe(f: Foe) {
      foes.delete(f.spawn.id);
      scene.remove(f.rig.group);
      (f.rig.body.material as THREE.Material).dispose();
    }
    function syncFoes() {
      const now = Date.now();
      for (const f of [...foes.values()]) if (Math.hypot(f.x - player.x, f.z - player.z) > 240) removeFoe(f);
      if (foes.size >= MAX_LIVE_FOES) return;
      const wanted = SPAWNS.filter((s) => !foes.has(s.id) && Math.abs(s.x - player.x) < 170 && Math.abs(s.z - player.z) < 170 && (deadUntil.get(s.id) ?? 0) < now)
        .map((s) => ({ s, d: Math.hypot(s.x - player.x, s.z - player.z) }))
        .filter((o) => o.d < 170 && (o.s.kind !== 'warden' || P.relics.length >= RELICS.length))
        .sort((a, b) => a.d - b.d)
        .slice(0, MAX_LIVE_FOES - foes.size);
      for (const { s } of wanted) {
        const base = MONSTER_BY_ID.get(s.kind);
        if (!base) continue;
        const m = quirkMonster(base, s.island);
        const rig = buildMonster(m, s.id);
        const tag = makeTag(isHuman(m) ? `${humanName(s.id)} · ${m.name}` : m.name, `Lv ${m.level}`, 1, '#ffffff');
        tag.sprite.position.y = rig.height + 1.6;
        rig.group.add(tag.sprite);
        rig.group.position.set(s.x, groundHeight(s.x, s.z), s.z);
        scene.add(rig.group);
        foes.set(s.id, { spawn: s, m, rig, tag, x: s.x, z: s.z, hp: m.hp, max: m.hp, hitCd: 0, shotCd: 2, wander: { x: s.x, z: s.z, t: 0 }, hurt: 0, phase: Math.random() * 6 });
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
      shakeAmt = Math.max(shakeAmt, 0.35);
      if (flashRef.current) {
        flashRef.current.style.background = '#ef4444';
        flashRef.current.style.opacity = '0.3';
      }
      combat.impact(player.x, player.z, '#ef4444', false);
      number(player.x, player.y + 4.4, player.z, `-${Math.round(dmg)}`, '#f87171');
      if (player.hp <= 0) die();
    }
    function respawnPoint() {
      const mine = P.house ? HOUSE_BY_ID.get(P.house) : null;
      if (mine) return { x: mine.house.x + Math.sin(mine.house.yaw) * 4.5, z: mine.house.z + Math.cos(mine.house.yaw) * 4.5 };
      const town = [...TOWNS].sort((a, b) => Math.hypot(a.x - player.x, a.z - player.z) - Math.hypot(b.x - player.x, b.z - player.z))[0] ?? START_TOWN;
      return { x: town.x, z: town.z + 3 };
    }
    function die() {
      player.dead = 3.2;
      player.boat = false;
      player.flying = false;
      avatar.group.visible = false;
      shatter(player.x, player.y + 2, player.z, 18, '#f87171', '#ffffff');
      say('You were defeated. Waking up in the nearest town (or your house)…');
    }
    function hurtFoe(f: Foe, amount: number, big = false) {
      if (f.hp <= 0 || !foes.has(f.spawn.id)) return;
      amount = Math.max(1, Math.round(amount));
      f.hp -= amount;
      f.hurt = 0.2;
      f.tag.set(f.m.name, `Lv ${f.m.level}`, Math.max(0, f.hp / f.max), '#ffffff');
      number(f.x, groundHeight(f.x, f.z) + f.rig.height + 0.6, f.z, String(amount), big ? effectColor : '#ffffff');
      if (f.hp > 0) return;
      removeFoe(f);
      deadUntil.set(f.spawn.id, Date.now() + (f.m.id === 'warden' ? 300000 : 25000));
      shatter(f.x, groundHeight(f.x, f.z) + f.rig.height / 2, f.z, graphic ? 28 : 12, graphic ? effectColor : f.m.color, glowColor);
      P.kills[f.m.id] = (P.kills[f.m.id] ?? 0) + 1;
      if (signedIn && totalKills(P.kills) % KILLS_PER_POINT === 0) say(`📈 +1 stat point for beating ${KILLS_PER_POINT} more monsters!`);
      unsavedKills[f.m.id] = (unsavedKills[f.m.id] ?? 0) + 1;
      if (P.kills[f.m.id] === 1) say(`📖 New in your monster book: ${f.m.name}`);
      const xpGot = xpOf(f.m);
      gain(xpGot, f.x, f.z);
      earnProficiency(xpGot + Math.min(xpGot * 2, PROFICIENCY_FOR.kill(f.m.level) + (f.m.id === 'warden' ? PROFICIENCY_FOR.warden : 0) + (P.kills[f.m.id] === 1 ? PROFICIENCY_FOR.firstOfKind : 0)), f.x, f.z);
      publish();
    }

    // ----- attacks: like the hero's weapon in the normal game -----
    const asTarget = (f: Foe): Target => ({
      id: f.spawn.id,
      get x() {
        return f.x;
      },
      get z() {
        return f.z;
      },
      size: f.m.size * 1.4,
      alive: () => f.hp > 0 && foes.has(f.spawn.id),
      hurt: (amount, big) => hurtFoe(f, amount, big),
      pull: (x, z, k) => {
        f.x += (x - f.x) * 0.25 * k;
        f.z += (z - f.z) * 0.25 * k;
      },
    });
    let shakeAmt = 0;
    const combat = new WorldCombat({
      scene,
      shake: (n) => (shakeAmt = Math.max(shakeAmt, n)),
      targets: () => [...[...foes.values()].map(asTarget), ...raidTargets()],
      player,
      ground: (x, z) => Math.max(groundHeight(x, z), SEA_LEVEL),
      movePlayer: (x, z) => {
        const m = slide(player.x, player.z, player.y, x - player.x, z - player.z);
        player.x = m.x;
        player.z = m.z;
      },
    });
    const dmgMult = () => bonus().damage * smithBonus(P.smith) * proficiencyBonus(P.mastery[heroId] ?? 0) * (effects.dmg > Date.now() ? effects.dmgMult : 1);
    const remotes = new Map<string, Remote>();
    function attack() {
      if (player.attack > 0 || player.dead > 0 || panelRef.current) return;
      player.attack = Math.max(0.18, weapon.cooldownMs / 1000) * (arts().includes('overdrive') ? 0.8 : 1);
      attackTotal = player.attack;
      player.swing = 0.25;
      const damage = playerDamage(level(), power) * dmgMult();
      combat.basic(damage, effectColor, { afterimage: arts().includes('afterimage'), blitz: heroId === 'parkster' });
      // other players, if you both have PvP on (and you're not in a town)
      if (player.pvp && signedIn && !townAt(player.x, player.z)) {
        const dx = Math.sin(player.yaw);
        const dz = Math.cos(player.yaw);
        for (const r of remotes.values()) {
          if (!r.pvp) continue;
          const rx = r.x - player.x;
          const rz = r.z - player.z;
          const d = Math.hypot(rx, rz);
          if (d < 30 && (d < 2 || (rx * dx + rz * dz) / d > 0.85)) {
            void fetch('/api/world/hit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ target: r.id }) })
              .then((res) => res.json())
              .then((d2) => {
                if (d2?.damage > 0) {
                  r.hp = Math.max(0, r.hp - d2.damage);
                  number(r.x, groundHeight(r.x, r.z) + 4.5, r.z, String(d2.damage), '#f87171');
                }
              })
              .catch(() => undefined);
          }
        }
      }
    }
    function skill() {
      if (player.skill > 0 || player.dead > 0 || panelRef.current) return;
      const a = arts();
      player.skill = specialCooldown(weapon) * bonus().skillCooldown * (a.includes('overdrive') ? 0.7 : 1);
      skillTotal = player.skill;
      const damage = skillDamage(level(), power) * specialScale(weapon) * dmgMult() * bonus().skillDamage;
      const opts = { wide: a.includes('wide'), ultimate: a.includes('ultimate') };
      combat.special(weapon, damage, opts);
      if (a.includes('twin')) window.setTimeout(() => combat.special(weapon, damage * 0.6, opts), 300);
      if (graphic || opts.ultimate) {
        flash(0.35);
        combat.ring(player.x, player.z, 16, glowColor, 0.8);
      }
      say(`✦ ${weapon.name}`);
    }

    // ----- the ability bar: dash, shockwave and ultimate, each with its own cooldown -----
    let attackTotal = 0.4;
    let skillTotal = 1;
    const abilityUntil: Record<string, number> = {};
    const rank = () => masteryLevel(P.mastery[heroId] ?? 0);
    function fireAbility(id: AbilityId) {
      if (id === 'fly') {
        if (player.dead > 0 || player.boat || panelRef.current) return;
        if (player.flying) {
          player.flying = false; // land: you drop from here
          return;
        }
        if (!canTakeOff(player.energy, staminaMax())) return say(`🪽 Not enough stamina to fly yet (${Math.round(player.energy)}/${Math.round(staminaMax())}). Stand on the ground to refill it.`);
        player.outOfStamina = false;
        player.flying = true;
        player.grounded = false;
        player.vy = fly().climb;
        player.y += 0.3;
        return;
      }
      if (id === 'attack') return attack();
      if (id === 'special') return skill();
      if (player.dead > 0 || panelRef.current) return;
      const a = ABILITIES.find((x) => x.id === id)!;
      if (a.needsRank && rank() < a.needsRank) return say(`${a.icon} ${a.name} unlocks at ${PROFICIENCY[a.needsRank]} proficiency with this hero.`);
      const now = Date.now();
      if ((abilityUntil[id] ?? 0) > now) return;
      abilityUntil[id] = now + (a.cooldown ?? 5) * 1000 * bonus().skillCooldown;
      if (id === 'dash') combat.dash(playerDamage(level(), power) * 1.8 * dmgMult(), effectColor, DASH_DISTANCE);
      if (id === 'wave') combat.shockwave(skillDamage(level(), power) * 0.8 * dmgMult() * bonus().skillDamage, effectColor, WAVE_RADIUS);
      if (id === 'ult') {
        const damage = skillDamage(level(), power) * specialScale(weapon) * dmgMult() * bonus().skillDamage * 1.5;
        combat.special(weapon, damage, { wide: true, ultimate: true });
        flash(0.6);
        combat.ring(player.x, player.z, 30, glowColor, 1);
        say(`🌟 ${weapon.name}: ULTIMATE`);
      }
    }

    // ----- boss raids: shared bosses, fought by everyone together -----
    interface LiveRaid {
      raid: Raid;
      rig: ReturnType<typeof buildRaidBoss> | null;
      tag: Tag | null;
      altar: THREE.Group | null;
      hp: number;
      max: number;
      defeatedAt: string | null;
      backAt: number | null;
      mine: number;
      fighters: number;
      pending: number;
      x: number;
      z: number;
      cd: number;
      hurt: number;
      claiming: boolean;
    }
    const raidLive = new Map<string, LiveRaid>(RAIDS.map((r) => [r.id, { raid: r, rig: null, tag: null, altar: null, hp: r.hp, max: r.hp, defeatedAt: null, backAt: null, mine: 0, fighters: 0, pending: 0, x: r.x, z: r.z, cd: 4, hurt: 0, claiming: false }]));
    let raidsReady = false;
    let lastRaidPoll = 0;
    const raidAlive = (L: LiveRaid) => raidsReady && !L.defeatedAt && L.hp > 0;
    function raidTargets(): Target[] {
      const out: Target[] = [];
      for (const L of raidLive.values()) {
        if (!L.rig || !raidAlive(L)) continue;
        out.push({
          id: `raid:${L.raid.id}`,
          get x() {
            return L.x;
          },
          get z() {
            return L.z;
          },
          size: L.raid.boss.size * 1.8,
          alive: () => raidAlive(L),
          hurt: (amount, big) => {
            const n = Math.max(1, Math.round(amount));
            L.hp = Math.max(0, L.hp - n);
            L.pending += n;
            L.mine += n;
            L.hurt = 0.15;
            number(L.x, groundHeight(L.x, L.z) + (L.rig?.height ?? 8) + 1, L.z, String(n), big ? effectColor : '#ffffff');
          },
        });
      }
      return out;
    }
    async function pollRaids(force = false) {
      if (!signedIn || document.hidden) return;
      const close = RAIDS.some((r) => Math.hypot(r.x - player.x, r.z - player.z) < 400);
      if (!force && !close && Date.now() - lastRaidPoll < 30000) return;
      lastRaidPoll = Date.now();
      try {
        const r = await fetch('/api/world/raid', { cache: 'no-store' });
        if (!r.ok) {
          raidsReady = false;
          return;
        }
        raidsReady = true;
        const d = await r.json();
        for (const s of d.raids ?? []) applyRaid(s);
      } catch {
        /* offline */
      }
    }
    function applyRaid(s: { id: string; hp: number; max: number; defeatedAt: string | null; backAt: number | null; mine: number; fighters: number; claimable: boolean }) {
      const L = raidLive.get(s.id);
      if (!L) return;
      const wasUp = !L.defeatedAt && L.hp > 0;
      L.hp = Math.max(0, s.hp - L.pending);
      L.max = s.max;
      L.defeatedAt = s.defeatedAt;
      L.backAt = s.backAt;
      L.mine = Math.max(L.mine, s.mine);
      L.fighters = s.fighters;
      if (wasUp && s.defeatedAt && L.rig) {
        shatter(L.x, groundHeight(L.x, L.z) + 4, L.z, 80, L.raid.boss.color, '#fde047');
        say(`${L.raid.icon} ${L.raid.name} has been beaten!`);
      }
      if (s.claimable && !L.claiming) void claimRaid(L);
    }
    async function sendRaid(L: LiveRaid) {
      if (L.pending < 1) return;
      const damage = Math.round(L.pending);
      L.pending = 0;
      try {
        const r = await fetch('/api/world/raid', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'hit', raid: L.raid.id, damage }) });
        const d = await r.json().catch(() => ({}));
        if (d?.raid) applyRaid(d.raid);
      } catch {
        L.pending += damage;
      }
    }
    async function claimRaid(L: LiveRaid) {
      L.claiming = true;
      try {
        const r = await fetch('/api/world/raid', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'claim', raid: L.raid.id }) });
        const d = await r.json().catch(() => ({}));
        if (r.ok) {
          merge({ coins: d.coins, crystals: d.crystals, xp: d.xp, bonusPoints: d.bonusPoints, mastery: d.mastery });
          say(d.message);
          flash(0.5);
          publish();
        }
      } catch {
        /* the next poll will try again */
      }
      L.claiming = false;
    }
    function raidFoe(kind: string, x: number, z: number) {
      const m = MONSTER_BY_ID.get(kind);
      if (!m || foes.size > MAX_LIVE_FOES + 10) return;
      const s: Spawn = { id: `raidadd:${kind}:${Math.random().toString(36).slice(2)}`, kind, x, z, island: '' };
      const rig = buildMonster(m);
      const tag = makeTag(m.name, `Lv ${m.level}`, 1, '#fca5a5');
      tag.sprite.position.y = rig.height + 1.6;
      rig.group.add(tag.sprite);
      rig.group.position.set(x, groundHeight(x, z), z);
      scene.add(rig.group);
      foes.set(s.id, { spawn: s, m, rig, tag, x, z, hp: m.hp, max: m.hp, hitCd: 0, shotCd: 2, wander: { x, z, t: 0 }, hurt: 0, phase: 0 });
    }
    function updateRaids(dt: number, t: number) {
      for (const L of raidLive.values()) {
        const d = Math.hypot(L.raid.x - player.x, L.raid.z - player.z);
        const show = d < 230;
        // the boss itself
        if (show && raidAlive(L) && !L.rig) {
          L.rig = buildRaidBoss(L.raid.boss);
          L.tag = makeTag(`${L.raid.icon} ${L.raid.name}`, 'RAID BOSS', 1, '#fca5a5');
          L.tag.sprite.position.y = L.rig.height + 3;
          L.tag.sprite.scale.set(9, 2.8, 1);
          L.rig.group.add(L.tag.sprite);
          scene.add(L.rig.group);
        }
        if (L.rig && (!show || !raidAlive(L))) {
          scene.remove(L.rig.group);
          L.rig = null;
          L.tag = null;
        }
        // where it waits to come back
        const waiting = show && !!L.defeatedAt;
        if (waiting && !L.altar) {
          L.altar = new THREE.Group();
          const tag = makeTag(`${L.raid.icon} ${L.raid.name}`, 'beaten', 1, '#94a3b8');
          tag.sprite.position.y = 4;
          L.altar.add(tag.sprite, buildItemModel('wardencrown', '#94a3b8'));
          L.altar.position.set(L.raid.x, groundHeight(L.raid.x, L.raid.z), L.raid.z);
          L.altar.userData.tag = tag;
          scene.add(L.altar);
        }
        if (L.altar && !waiting) {
          scene.remove(L.altar);
          L.altar = null;
        }
        if (L.altar && L.backAt) (L.altar.userData.tag as Tag).set(`${L.raid.icon} ${L.raid.name}`, `back in ${Math.max(0, Math.ceil((L.backAt - Date.now()) / 60000))} min`, 1, '#94a3b8');
        if (!L.rig) continue;
        // it fights whoever comes near, but stays by its arena
        const toPlayer = Math.hypot(player.x - L.x, player.z - L.z);
        const engaged = player.dead <= 0 && toPlayer < 45 && Math.hypot(player.x - L.raid.x, player.z - L.raid.z) < RAID_REACH;
        if (engaged && toPlayer > L.raid.boss.size * 2.2) {
          L.x += ((player.x - L.x) / toPlayer) * L.raid.boss.speed * dt;
          L.z += ((player.z - L.z) / toPlayer) * L.raid.boss.speed * dt;
        }
        const leash = Math.hypot(L.x - L.raid.x, L.z - L.raid.z);
        if (leash > 22) {
          L.x = L.raid.x + ((L.x - L.raid.x) / leash) * 22;
          L.z = L.raid.z + ((L.z - L.raid.z) / leash) * 22;
        }
        const gy = groundHeight(L.x, L.z);
        L.rig.group.position.set(L.x, Math.max(gy, SEA_LEVEL) + (L.raid.boss.shape === 'bird' || L.raid.boss.shape === 'dragon' ? 3 + Math.sin(t * 1.5) : 0), L.z);
        if (engaged) L.rig.group.rotation.y = Math.atan2(player.x - L.x, player.z - L.z);
        L.rig.legs.forEach((leg, i) => (leg.rotation.x = engaged ? Math.sin(t * 6 + i) * 0.4 : 0));
        const aura = L.rig.group.getObjectByName('aura');
        if (aura) aura.rotation.z = t;
        L.hurt -= dt;
        (L.rig.body.material as THREE.MeshStandardMaterial).emissive?.set(L.hurt > 0 ? '#ffffff' : '#000000');
        L.tag?.set(`${L.raid.icon} ${L.raid.name}`, `RAID · ${Math.ceil(L.hp).toLocaleString()} / ${L.max.toLocaleString()} · ${L.fighters} fighting`, L.hp / Math.max(1, L.max), '#fca5a5');
        // its attacks: every boss fights in its own way, and faster when it's badly hurt
        if (!engaged) continue;
        L.cd -= dt;
        if (L.cd > 0) continue;
        const enraged = L.hp < L.max * 0.3;
        L.cd = enraged ? 2.4 : 3.6;
        bossMove(L, enraged, gy, t);
      }
    }
    // ground hazards left by bosses (lava pools, vines): they hurt while you stand in them
    const hazards: { x: number; z: number; r: number; until: number; tick: number; damage: number; mesh: THREE.Mesh; root?: boolean }[] = [];
    function hazard(x: number, z: number, r: number, seconds: number, damage: number, color: string, root = false) {
      const mesh = new THREE.Mesh(new THREE.CircleGeometry(r, 28), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, depthWrite: false }));
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, Math.max(groundHeight(x, z), SEA_LEVEL) + 0.2, z);
      scene.add(mesh);
      hazards.push({ x, z, r, until: Date.now() + seconds * 1000, tick: 0, damage, mesh, root });
    }
    function updateHazards(dt: number) {
      const now = Date.now();
      for (let i = hazards.length - 1; i >= 0; i--) {
        const h = hazards[i];
        h.tick -= dt;
        if (h.tick <= 0 && Math.hypot(player.x - h.x, player.z - h.z) < h.r && player.y - groundHeight(player.x, player.z) < 2.5) {
          h.tick = 0.6;
          hurtMe(h.damage);
          if (h.root) effects.root = Math.max(effects.root, now + 1200);
        }
        (h.mesh.material as THREE.MeshBasicMaterial).opacity = 0.45 + Math.sin(now / 120) * 0.15;
        if (now > h.until) {
          scene.remove(h.mesh);
          h.mesh.geometry.dispose();
          (h.mesh.material as THREE.Material).dispose();
          hazards.splice(i, 1);
        }
      }
    }
    // later(ms, fn): like setTimeout, but never runs once you've left the island (that used to crash bosses)
    let gone = false;
    const later = (ms: number, fn: () => void) => window.setTimeout(() => !gone && fn(), ms);
    const grounded = () => player.y - groundHeight(player.x, player.z) < 1.2;
    function telegraph(x: number, z: number, r: number, color: string, ms: number, hit: () => void) {
      combat.ring(x, z, r, color, ms / 1000);
      later(ms, () => {
        combat.impact(x, z, color, true);
        if (Math.hypot(player.x - x, player.z - z) < r && player.dead <= 0) hit();
      });
    }
    function bossShots(L: LiveRaid, count: number, speed: number, damage: number, color: string, y: number, spin = 0) {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + spin;
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.8, 10, 8), new THREE.MeshBasicMaterial({ color }));
        ball.position.set(L.x, y + 3, L.z);
        scene.add(ball);
        shots.push({ mesh: ball, vx: Math.sin(a) * speed, vz: Math.cos(a) * speed, life: 2.6, damage });
      }
    }
    function bossMove(L: LiveRaid, enraged: boolean, gy: number, t: number) {
      const dmg = L.raid.boss.damage;
      const pick = Math.floor(Math.random() * 3);
      const name = `${L.raid.icon} ${L.raid.name}`;
      switch (L.raid.id) {
        case 'magma':
          if (pick === 0) {
            // lava pools round you
            for (let i = 0; i < (enraged ? 5 : 3); i++) {
              const px = player.x + (Math.random() - 0.5) * 14;
              const pz = player.z + (Math.random() - 0.5) * 14;
              telegraph(px, pz, 4, '#ef4444', 1000, () => hurtMe(dmg * 0.5));
              later(1000, () => hazard(px, pz, 4, 6, dmg * 0.25, '#f97316'));
            }
          } else if (pick === 1) {
            say(`${name}: meteor rain!`);
            for (let i = 0; i < (enraged ? 9 : 6); i++) {
              const px = player.x + (Math.random() - 0.5) * 22;
              const pz = player.z + (Math.random() - 0.5) * 22;
              later(i * 220, () => telegraph(px, pz, 3.5, '#fb923c', 900, () => hurtMe(dmg * 0.9)));
            }
          } else telegraph(player.x, player.z, 8, '#ef4444', 1100, () => hurtMe(dmg * 1.4));
          break;
        case 'frost':
          if (pick === 0) {
            // ice breath: a cone in front of it (get out of the way!)
            const a = Math.atan2(player.x - L.x, player.z - L.z);
            say(`${name} breathes ice!`);
            for (let k = 1; k <= 6; k++) combat.ring(L.x + Math.sin(a) * k * 4, L.z + Math.cos(a) * k * 4, k * 0.9, '#7dd3fc', 1.1);
            later(1100, () => {
              const pa = Math.atan2(player.x - L.x, player.z - L.z);
              let diff = Math.abs(pa - a);
              if (diff > Math.PI) diff = Math.PI * 2 - diff;
              if (diff < 0.5 && Math.hypot(player.x - L.x, player.z - L.z) < 26) {
                hurtMe(dmg * 1.1);
                Object.assign(effects, { slow: Date.now() + 3000 });
                say('❄️ You’re frozen and slowed!');
              }
            });
          } else if (pick === 1) bossShots(L, enraged ? 16 : 12, 14, dmg * 0.55, '#bae6fd', gy + 3, t);
          else for (let k = 0; k < 3; k++) later(k * 400, () => telegraph(player.x, player.z, 5, '#38bdf8', 800, () => hurtMe(dmg * 0.8)));
          break;
        case 'pharaoh':
          if (pick === 0) {
            // it vanishes and appears behind you
            shatter(L.x, gy + 3, L.z, 30, '#fde047', '#ca8a04');
            L.x = player.x - Math.sin(player.yaw) * 5;
            L.z = player.z - Math.cos(player.yaw) * 5;
            say(`${name} appears behind you!`);
            telegraph(L.x, L.z, 6, '#facc15', 700, () => hurtMe(dmg * 1.2));
          } else if (pick === 1) {
            say(`${name} calls up a sandstorm: it’s pulling you in!`);
            sandstorm = { until: Date.now() + 3000, x: L.x, z: L.z, damage: dmg * 0.15 };
          } else {
            for (let i = 0; i < 4; i++) raidFoe(L.raid.adds, L.x + Math.cos(i * 1.6) * 8, L.z + Math.sin(i * 1.6) * 8);
            say(`${name} raises its guards!`);
          }
          break;
        case 'titan':
          if (pick === 0) {
            // a shockwave along the ground: jump over it!
            say(`${name} slams the ground. Jump!`);
            const sx = L.x;
            const sz = L.z;
            let r0 = 0;
            const wave = () => {
              r0 += 3;
              combat.ring(sx, sz, r0, '#84cc16', 0.25);
              const d = Math.hypot(player.x - sx, player.z - sz);
              if (Math.abs(d - r0) < 1.6 && grounded()) hurtMe(dmg * 0.9);
              else if (r0 < 30) later(110, wave);
            };
            later(500, wave);
          } else if (pick === 1) {
            say(`${name} sends vines: don’t get caught!`);
            for (let i = 0; i < 3; i++) {
              const px = player.x + (Math.random() - 0.5) * 10;
              const pz = player.z + (Math.random() - 0.5) * 10;
              telegraph(px, pz, 3, '#166534', 900, () => (effects.root = Date.now() + 2000));
              later(900, () => hazard(px, pz, 3, 4, dmg * 0.2, '#22c55e', true));
            }
          } else {
            const ball = new THREE.Mesh(new THREE.DodecahedronGeometry(1.6, 0), new THREE.MeshStandardMaterial({ color: '#57534e', flatShading: true }));
            const a = Math.atan2(player.x - L.x, player.z - L.z);
            ball.position.set(L.x, gy + 4, L.z);
            scene.add(ball);
            shots.push({ mesh: ball, vx: Math.sin(a) * 18, vz: Math.cos(a) * 18, life: 2.4, damage: dmg * 1.3 });
          }
          break;
        default: // the Storm Roc
          if (pick === 0) {
            say(`${name} calls down lightning!`);
            for (let i = 0; i < (enraged ? 7 : 5); i++) {
              const px = player.x + (Math.random() - 0.5) * 16;
              const pz = player.z + (Math.random() - 0.5) * 16;
              later(i * 180, () => telegraph(px, pz, 3, '#fde047', 800, () => hurtMe(dmg * 0.9)));
            }
          } else if (pick === 1) {
            // a gust that throws you back
            const a = Math.atan2(player.x - L.x, player.z - L.z);
            combat.ring(L.x, L.z, 14, '#e2e8f0', 0.6);
            if (Math.hypot(player.x - L.x, player.z - L.z) < 22) {
              const m = slide(player.x, player.z, player.y, Math.sin(a) * 14, Math.cos(a) * 14);
              player.x = m.x;
              player.z = m.z;
              hurtMe(dmg * 0.5);
              say('💨 Blown back!');
            }
          } else {
            // a dive at you
            say(`${name} dives!`);
            const tx = player.x;
            const tz = player.z;
            telegraph(tx, tz, 6, '#f8fafc', 900, () => hurtMe(dmg * 1.5));
            later(900, () => {
              L.x = tx;
              L.z = tz;
            });
          }
      }
    }
    let sandstorm: { until: number; x: number; z: number; damage: number } | null = null;

    // ----- other players, all in one world -----
    let online = 1;
    let myTeam: string | null = null;
    let live = openLive((m: Move) => {
      const r = remotes.get(m.id);
      if (!r) return; // only people the server says are here
      addLiveSample(r.samples, r.track, m, performance.now());
    });
    async function presence() {
      if (!signedIn || document.hidden) return;
      try {
        const r = await fetch('/api/world/presence', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ x: player.x, z: player.z, yaw: player.yaw, hp: Math.max(0, Math.round(player.hp)), maxHp: player.max, hero: heroId, pvp: player.pvp, vx: player.vx, vz: player.vz }),
        });
        if (!r.ok) return;
        const d = await r.json();
        if (d.hurt > 0) hurtMe(d.hurt);
        if (d.tp && Number.isFinite(d.tp.x)) {
          applyWarp({ x: d.tp.x, z: d.tp.z, y: Number.isFinite(d.tp.y) ? d.tp.y : undefined });
          say(`🌀 ${d.tp.why ?? 'Teleported.'}`);
        }
        myTeam = d.team ?? null;
        const ids = new Set<string>();
        for (const o of (d.others ?? []) as { id: string; name: string; hero: string; x: number; z: number; yaw: number; hp: number; maxHp: number; level: number; pvp: boolean; vx?: number; vz?: number; look?: Look | null; team?: string | null }[]) {
          ids.add(o.id);
          const lookKey = o.look ? JSON.stringify(o.look) : '';
          let rem = remotes.get(o.id);
          if (!rem || rem.hero !== o.hero || rem.lookKey !== lookKey) {
            if (rem) scene.remove(rem.avatar.group);
            const av = avatarOf(o.hero, o.look ?? null, 'human');
            const tag = makeTag(o.name, '', 1, '#ffffff');
            tag.sprite.position.y = 4.9;
            av.group.add(tag.sprite);
            scene.add(av.group);
            const gear = buildFlightGear(flightOf(o.hero).gear, '#a78bfa');
            av.group.add(gear.group);
            rem = { gear, track: rem?.track ?? {}, id: o.id, name: o.name, hero: o.hero, lookKey, avatar: av, tag, samples: rem?.samples ?? [], x: o.x, z: o.z, hp: o.hp, maxHp: o.maxHp, level: o.level, pvp: o.pvp, bubble: null, bubbleUntil: 0 };
            remotes.set(o.id, rem);
          }
          Object.assign(rem, { hp: o.hp, maxHp: o.maxHp, level: o.level, pvp: o.pvp, name: o.name, team: o.team ?? null });
          // without a live connection (or if it went quiet), the server's positions are the updates
          // only if they haven't been heard live lately (mixing the two makes people jump about)
          if (!live || performance.now() - (rem.track.liveAt ?? 0) > 2500) {
            if (rem.track.liveAt) {
              rem.samples.length = 0; // their live updates stopped: start again from the server's
              rem.track = {};
            }
            rem.samples.push({ at: performance.now(), x: o.x, y: Math.max(groundHeight(o.x, o.z), SEA_LEVEL - 0.4), z: o.z, vx: o.vx ?? 0, vz: o.vz ?? 0, yaw: o.yaw });
            if (rem.samples.length > 12) rem.samples.shift();
          }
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
        P.house = d.mine ?? null;
        for (const [id, tag] of houseTags) {
          const found = HOUSE_BY_ID.get(id);
          if (!found) continue;
          const who = houses[id];
          tag.set(who ? who : 'Free house', who ? (id === P.house ? 'Your house' : 'lives here') : `needs level ${found.town.minLevel}`, 1, who ? (id === P.house ? '#fde047' : '#ffffff') : '#e2e8f0');
        }
      } catch {
        /* offline */
      }
    }

    // ----- chat, with speech bubbles over people's heads -----
    let lastChat = 0;
    function bubbleOn(id: string | null, text: string) {
      const sprite = makeBubble(text);
      sprite.position.y = 6.4;
      if (id === null || id === meId) {
        if (myBubble.sprite) avatar.group.remove(myBubble.sprite);
        avatar.group.add(sprite);
        myBubble.sprite = sprite;
        myBubble.until = Date.now() + 6000;
        return;
      }
      const r = remotes.get(id);
      if (!r) return;
      if (r.bubble) r.avatar.group.remove(r.bubble);
      r.avatar.group.add(sprite);
      r.bubble = sprite;
      r.bubbleUntil = Date.now() + 6000;
    }
    async function resyncChat() {
      if (document.hidden || !lastChat) return;
      try {
        const r = await fetch(`/api/chat?channel=${CHAT}`, { cache: 'no-store' });
        if (!r.ok) return;
        const d = await r.json();
        const lines = (d.messages ?? []) as { id: number; body: string; name: string; profileId: string }[];
        setChat(lines.map((l) => ({ id: l.id, name: l.name, body: l.body, mine: l.profileId === meId })).slice(-60));
      } catch {
        /* offline */
      }
    }
    // Teams Battle: the scores, now and then
    async function pollTeams() {
      if (!signedIn || document.hidden) return;
      try {
        const r = await fetch('/api/world/teams', { cache: 'no-store' });
        if (r.ok) setTeams(await r.json());
      } catch {
        /* offline */
      }
    }
    async function pollChat() {
      if (document.hidden) return;
      try {
        const r = await fetch(`/api/chat?channel=${CHAT}${lastChat ? `&after=${lastChat}` : ''}`, { cache: 'no-store' });
        if (!r.ok) return;
        const d = await r.json();
        const lines = (d.messages ?? []) as { id: number; body: string; name: string; profileId: string }[];
        if (!lines.length) return;
        const first = lastChat === 0;
        lastChat = Math.max(lastChat, ...lines.map((l) => l.id));
        setChat((c) => {
          const have = new Set(c.map((l) => l.id));
          return [...c, ...lines.filter((l) => !have.has(l.id)).map((l) => ({ id: l.id, name: l.name, body: l.body, mine: l.profileId === meId }))].slice(-60);
        });
        if (!first) for (const l of lines) if (l.profileId !== meId) bubbleOn(l.profileId, l.body);
      } catch {
        /* offline */
      }
    }

    // ----- items lying out in the world: the real thing, spinning slowly -----
    const itemObjs = new Map<number, { s: Spawned; mesh: THREE.Group }>();
    const picking = new Set<number>();
    function syncItems(list: Spawned[]) {
      const keep = new Set(list.filter((s) => Math.hypot(s.x - player.x, s.z - player.z) < 260).map((s) => s.id));
      for (const [id, o] of itemObjs) {
        if (!keep.has(id)) {
          scene.remove(o.mesh);
          itemObjs.delete(id);
        }
      }
      for (const s of list) {
        if (!keep.has(s.id) || itemObjs.has(s.id) || picking.has(s.id)) continue;
        const item = ITEM_BY_ID.get(s.item);
        if (!item) continue;
        const mesh = buildItemModel(item.id, RARITY[item.rarity].color);
        mesh.scale.setScalar(1.4);
        mesh.position.set(s.x, groundHeight(s.x, s.z), s.z);
        scene.add(mesh);
        itemObjs.set(s.id, { s: { ...s }, mesh });
      }
    }
    async function loadItems() {
      if (!signedIn || document.hidden) return;
      try {
        const r = await fetch('/api/world/items', { cache: 'no-store' });
        if (!r.ok) return;
        const d = await r.json();
        P.owned = d.mine ?? [];
        syncItems(d.spawns ?? []);
        publish();
      } catch {
        /* offline */
      }
    }
    async function pick(o: { s: Spawned; mesh: THREE.Group }) {
      if (!signedIn) {
        say('Sign in to collect item cards.');
        return;
      }
      picking.add(o.s.id);
      scene.remove(o.mesh);
      itemObjs.delete(o.s.id);
      try {
        const r = await fetch('/api/world/items', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'pick', id: o.s.id, x: player.x, z: player.z }) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) {
          say(d?.error ?? 'It was gone.');
          return;
        }
        const item = ITEM_BY_ID.get(d.item);
        if (d.new && item) {
          P.owned = [...P.owned.filter((x) => x.id !== item.id), { id: item.id, uses: d.uses }];
          if (!barRef.current.includes(item.id) && barRef.current.includes('')) {
            const next = [...barRef.current];
            next[next.indexOf('')] = item.id;
            barRef.current = next;
            setBar(next);
          }
          say(`🎴 New card: ${item.icon} ${item.name} (${d.uses} uses)`);
          shatter(player.x, player.y + 2, player.z, 22, RARITY[item.rarity].color, '#ffffff');
          publish();
        } else say(d.message ?? 'You already have this one, so it flew off somewhere else.');
        void refreshCatalog();
      } catch {
        say('No connection.');
      } finally {
        window.setTimeout(() => picking.delete(o.s.id), 15000);
      }
    }

    // ----- using cards and shop wares -----
    function applyItem(id: string) {
      const item = ITEM_BY_ID.get(id);
      if (!item) return;
      const until = Date.now() + item.seconds * 1000;
      switch (item.effect) {
        case 'speed':
          Object.assign(effects, { speed: until, speedMult: item.power });
          break;
        case 'damage':
          Object.assign(effects, { dmg: until, dmgMult: item.power });
          break;
        case 'jump':
          Object.assign(effects, { jump: until, jumpMult: item.power });
          break;
        case 'xp':
          Object.assign(effects, { xp: until, xpMult: item.power });
          break;
        case 'magnet':
          Object.assign(effects, { magnet: until, magnetR: item.power });
          break;
        case 'ghost':
          effects.ghost = until;
          break;
        case 'fireGuard':
          Object.assign(effects, { guard: until, guardMult: item.power });
          break;
        case 'shield':
          Object.assign(effects, { shield: item.power, shieldUntil: until });
          break;
        case 'heal':
          player.hp = Math.min(player.max, player.hp + player.max * item.power);
          break;
        case 'maxHp': {
          const before = player.max;
          Object.assign(effects, { maxHp: until, maxMult: item.power });
          player.max = maxHpNow();
          player.hp += player.max - before;
          break;
        }
        case 'thunder':
          for (const f of [...foes.values()]) if (Math.hypot(f.x - player.x, f.z - player.z) < 34) hurtFoe(f, skillDamage(level(), power) * item.power, true);
          flash(0.4);
          break;
        case 'compass':
          reveal(seen, player.x, player.z, item.power);
          break;
        case 'reset':
          player.skill = 0;
          for (const k of Object.keys(cdUntil)) delete cdUntil[k];
          break;
        case 'xpBurst':
          gain(item.power, player.x, player.z);
          break;
        // active items
        case 'blink': {
          // forward in short steps, so walls still stop you
          const fx = player.x;
          const fz = player.z;
          for (let s = 0; s < 18; s++) {
            const m = slide(player.x, player.z, player.y, (Math.sin(player.yaw) * item.power) / 18, (Math.cos(player.yaw) * item.power) / 18);
            player.x = m.x;
            player.z = m.z;
          }
          combat.blinkFx(fx, fz, player.x, player.z, '#22d3ee');
          break;
        }
        case 'turret':
          combat.turret(player.x + Math.sin(player.yaw) * 2, player.z + Math.cos(player.yaw) * 2, skillDamage(level(), power) * item.power * dmgMult(), '#facc15', item.seconds);
          break;
        case 'healTotem':
          Object.assign(effects, { heal: until, healX: player.x, healZ: player.z, healRate: item.power });
          combat.totem(player.x, player.z, '#4ade80', item.seconds, HEAL_REACH);
          break;
        case 'decoy': {
          const dx = player.x + Math.sin(player.yaw) * 4;
          const dz = player.z + Math.cos(player.yaw) * 4;
          Object.assign(effects, { decoy: until, decoyX: dx, decoyZ: dz });
          combat.decoy(dx, dz, item.seconds);
          break;
        }
        default:
          break; // PvP boosts are kept by the server
      }
      combat.ring(player.x, player.z, 6, RARITY[item.rarity].color, 0.7);
    }
    async function useSlot(i: number, extra: Record<string, unknown> = {}) {
      const id = barRef.current[i];
      if (!id || player.dead > 0) return;
      const item = ITEM_BY_ID.get(id);
      if (!item) return;
      if ((cdUntil[id] ?? 0) > Date.now()) {
        say(`${item.name} needs ${Math.ceil(((cdUntil[id] ?? 0) - Date.now()) / 1000)}s`);
        return;
      }
      if (!signedIn) return;
      if (item.effect === 'warp' && !extra.to) {
        setPanel('warp');
        return;
      }
      try {
        const r = await fetch('/api/world/items', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'use', item: id, ...extra }) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) {
          say(d?.error ?? 'It didn’t work.');
          return;
        }
        cdUntil[id] = Date.now() + item.cooldown * 1000;
        applyItem(id);
        if (d.warp && Number.isFinite(d.warp.x)) {
          const fx = player.x;
          const fz = player.z;
          moveTo(d.warp.x, d.warp.z);
          for (let k = 0; k < 9; k++) buildOne();
          combat.blinkFx(fx, fz, player.x, player.z, '#a855f7');
          flash(0.6);
          say(`🌀 Warped to ${d.warp.name}!`);
          void saveProgress();
        }
        if (d.gone) {
          P.owned = P.owned.filter((o) => o.id !== id);
          barRef.current = barRef.current.map((b) => (b === id ? '' : b));
          setBar(barRef.current);
          say(d.message ?? `${item.name} is used up and went back out into the world.`);
        } else {
          P.owned = P.owned.map((o) => (o.id === id ? { ...o, uses: d.uses } : o));
          say(`${item.icon} ${item.name}: ${d.uses} uses left`);
        }
        publish();
      } catch {
        say('No connection.');
      }
    }
    async function act(body: Record<string, unknown>): Promise<string> {
      const d = await actData(body);
      return (d.message as string) ?? 'Done.';
    }
    async function actData(body: Record<string, unknown>): Promise<Record<string, unknown>> {
      if (!signedIn) throw new Error('Sign in to do that.');
      let r: Response;
      try {
        r = await fetch('/api/world/act', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      } catch {
        throw new Error('No connection.');
      }
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d?.error ?? 'That didn’t work.');
      merge(d);
      publish();
      return d;
    }
    // jumping somewhere the server sent you (a portal, going home, an admin)
    function applyWarp(w: { x: number; z: number; y?: number; name?: string }) {
      const fx = player.x;
      const fz = player.z;
      moveTo(w.x, w.z);
      if (w.y !== undefined && w.y > player.y) player.y = w.y;
      for (let k = 0; k < 9; k++) buildOne();
      combat.blinkFx(fx, fz, player.x, player.z, '#a855f7');
      flash(0.45);
      syncNearby();
    }
    // a fighter you hired, to duel
    function spawnFighter(level: number, seed: string) {
      const base = MONSTER_BY_ID.get('knight');
      if (!base) return;
      const m: Monster = { ...base, name: 'Duelist', level, hp: Math.round(playerMaxHp(level) * 1.6), damage: Math.round(8 + level * 2.2), xp: 40 + level * 15, speed: 4.4 };
      const s: Spawn = { id: `duel:${seed}`, kind: 'knight', x: player.x + Math.sin(player.yaw) * 6, z: player.z + Math.cos(player.yaw) * 6, island: '' };
      const rig = buildMonster(m, s.id);
      const tag = makeTag(`${humanName(s.id)} · Duelist`, `Lv ${level}`, 1, '#fde047');
      tag.sprite.position.y = rig.height + 1.6;
      rig.group.add(tag.sprite);
      rig.group.position.set(s.x, groundHeight(s.x, s.z), s.z);
      scene.add(rig.group);
      foes.set(s.id, { spawn: s, m, rig, tag, x: s.x, z: s.z, hp: m.hp, max: m.hp, hitCd: 1, shotCd: 2, wander: { x: s.x, z: s.z, t: 0 }, hurt: 0, phase: 0, duel: true });
      shatter(s.x, groundHeight(s.x, s.z) + 2, s.z, 14, '#fde047', '#ffffff');
    }
    async function useWare(id: string) {
      const ware = WARE_BY_ID.get(id as never);
      if (!ware || (P.inv[id] ?? 0) < 1 || player.dead > 0) return;
      if (id === 'boat') {
        if (player.boat) return;
        if (!player.swim) {
          say('Launch your boat from the water: wade or swim out first.');
          return;
        }
      }
      try {
        await act({ action: 'use', ware: id });
      } catch (e) {
        say(e instanceof Error ? e.message : 'It didn’t work.');
        return;
      }
      if (id === 'potion') player.hp = Math.min(player.max, player.hp + player.max * 0.5);
      if (id === 'tonic') Object.assign(effects, { speed: Date.now() + 15000, speedMult: 1.5 });
      if (id === 'elixir') Object.assign(effects, { xp: Date.now() + 60000, xpMult: 1.5 });
      if (id === 'bomb') {
        for (const f of [...foes.values()]) if (Math.hypot(f.x - player.x, f.z - player.z) < 10) hurtFoe(f, skillDamage(level(), power) * 1.5, true);
        combat.ring(player.x, player.z, 10, '#f97316', 0.6);
      }
      if (id === 'boat') {
        player.boat = true;
        player.flying = false;
        say('⛵ Full sail! The boat is gone once you reach land.');
        return;
      }
      say(`${ware.icon} ${ware.name}`);
    }

    // ----- talking: townspeople, houses, the shrine -----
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
    const nearestNpc = () => {
      let best: { n: Npc; d: number } | null = null;
      for (const n of NPCS) {
        if (Math.abs(n.x - player.x) > NPC_REACH || Math.abs(n.z - player.z) > NPC_REACH) continue;
        const d = Math.hypot(n.x - player.x, n.z - player.z);
        if (d <= NPC_REACH && (!best || d < best.d)) best = { n, d };
      }
      return best?.n ?? null;
    };
    const nearestPerson = () => {
      let best: { f: ReturnType<typeof folk.get>; d: number } | null = null;
      for (const f of folk.values()) {
        const d = Math.hypot(f!.x - player.x, f!.z - player.z);
        if (d <= PERSON_REACH && (!best || d < best.d)) best = { f, d };
      }
      return best?.f ?? null;
    };
    function applyService(effect: string, d: Record<string, unknown>) {
      const now = Date.now();
      if (effect === 'heal') player.hp = Math.min(player.max, player.hp + player.max * 0.3);
      if (effect === 'fullheal') {
        player.hp = player.max;
        Object.assign(effects, { dmg: now + 60000, dmgMult: 1.15 });
      }
      if (effect === 'power') Object.assign(effects, { dmg: now + 90000, dmgMult: 1.25 });
      if (effect === 'guard') Object.assign(effects, { guard: now + 120000, guardMult: 0.7 });
      if (effect === 'speed') Object.assign(effects, { speed: now + 90000, speedMult: 1.4 });
      if (effect === 'jump') Object.assign(effects, { jump: now + 120000, jumpMult: 2.2 });
      if (effect === 'luck') Object.assign(effects, { xp: now + 120000, xpMult: 1.3 });
      if (effect === 'regen') effects.regen = now + 120000;
      if (effect === 'swim') effects.swim = now + 180000;
      if (effect === 'stamina') player.energy = staminaMax();
      if (effect === 'totem') Object.assign(effects, { heal: now + 60000, healX: player.x, healZ: player.z, healRate: 0.06 });
      const shown = (d.reveal ?? d.mark) as { x: number; z: number; r?: number } | undefined;
      if (shown) reveal(seen, shown.x, shown.z, shown.r ?? 30);
      shatter(player.x, player.y + 2.5, player.z, 16, '#a7f3d0', '#fde047');
    }
    async function talkTo(f: NonNullable<ReturnType<typeof nearestPerson>>) {
      const line = f.p.lines[f.line++ % f.p.lines.length];
      if (f.bubble) f.av.group.remove(f.bubble);
      f.bubble = makeBubble(line);
      f.bubble.position.y = 6.2;
      f.av.group.add(f.bubble);
      f.bubbleUntil = Date.now() + 6000;
      say(`${f.p.icon} ${f.p.name}: “${line}”`);
      if (f.p.role === 'master' && signedIn && !P.met.includes(f.p.id)) {
        try {
          say(await act({ action: 'meet', person: f.p.id }));
          shatter(player.x, player.y + 2, player.z, 26, '#fde047', '#ffffff');
        } catch {
          /* maybe next time */
        }
      }
    }
    const nearestSign = () => SIGNS.find((s) => Math.hypot(s.x - player.x, s.z - player.z) < SIGN_REACH && Math.abs(s.y - player.y) < 5) ?? null;
    function openVisitors(id: string) {
      setPanel('visitors');
      setVisitors(null);
      fetch(`/api/world/visit?sign=${encodeURIComponent(id)}`, { cache: 'no-store' })
        .then((r) => r.json())
        .then((d) => setVisitors(d))
        .catch(() => setVisitors({ sign: '', count: 0, visitors: [] }));
    }
    const atShrine = () => P.relics.length >= RELICS.length && !P.secretDone && Math.hypot(player.x - SECRET_SHRINE.x, player.z - SECRET_SHRINE.z) < 10;
    async function interact() {
      const n = nearestNpc();
      if (n) {
        if (n.kind === 'healer') {
          player.hp = player.max;
          say(`${NPC_INFO.healer.icon} ${n.name}: “${NPC_INFO.healer.line}”`);
          shatter(player.x, player.y + 2, player.z, 14, '#4ade80', '#ffffff');
          return;
        }
        setNpc(n);
        setPanel(n.kind === 'tailor' ? 'avatar' : 'npc');
        return;
      }
      const person = nearestPerson();
      if (person) {
        void talkTo(person);
        setTalk(person.p);
        setPanel('talk');
        return;
      }
      const sign = nearestSign();
      if (sign) return openVisitors(sign.id);
      if (atShrine()) {
        try {
          say(await act({ action: 'secret' }));
          shatter(player.x, player.y + 2, player.z, 40, '#f0abfc', '#fde047');
        } catch (e) {
          say(e instanceof Error ? e.message : 'Not yet.');
        }
        return;
      }
      const id = nearestHouse();
      if (!id || !signedIn) return;
      try {
        const r = await fetch('/api/world/houses', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(id === P.house ? { action: 'leave' } : { action: 'occupy', house: id }) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) {
          say(d?.error ?? 'You can’t do that.');
          return;
        }
        say(d.message ?? 'Done.');
        await loadHouses();
      } catch {
        say('No connection.');
      }
    }

    ctl.current = {
      setPvp: (on) => {
        player.pvp = on;
        say(on ? '⚔ PvP is on: other players with PvP on can fight you outside towns.' : 'PvP is off.');
      },
      useSlot: (i) => void useSlot(i),
      warp: (to) => {
        const slot = barRef.current.findIndex((b) => ITEM_BY_ID.get(b)?.effect === 'warp');
        if (slot >= 0) void useSlot(slot, { to });
        setPanel(null);
      },
      useWare: (id) => void useWare(id),
      interact: () => void interact(),
      recall: () => {
        actData({ action: 'recall' })
          .then((d) => {
            if (d.warp) applyWarp(d.warp as { x: number; z: number });
            say(String(d.message ?? 'Home.'));
          })
          .catch((e) => say(e instanceof Error ? e.message : 'Not now.'));
      },
      usePass: () => {
        actData({ action: 'usePass' })
          .then((d) => {
            if (d.warp) applyWarp(d.warp as { x: number; z: number });
            say(String(d.message ?? '✨'));
          })
          .catch((e) => say(e instanceof Error ? e.message : 'Not now.'));
      },
      talkDo: async (person, what, extra = {}) => {
        const day = dayOf(Date.now());
        if (what === 'chat') {
          const f = folk.get(person.id);
          if (f) void talkTo(f);
          return '';
        }
        if (what === 'jobTake' || what === 'jobClaim') {
          const job = jobFor(person, day);
          const d = await actData({ action: what, person: person.id });
          if (what === 'jobTake' && job) P.quests = { ...P.quests, [person.id]: { monster: job.monster, need: job.need, base: P.kills[job.monster] ?? 0, day } };
          if (what === 'jobClaim') {
            const rest = { ...P.quests };
            delete rest[person.id];
            P.quests = rest;
            P.questsDone = [...P.questsDone, `${person.id}:${day}`];
            shatter(player.x, player.y + 2, player.z, 20, '#4ade80', '#fde047');
          }
          publish();
          return String(d.message ?? 'Done.');
        }
        if (what === 'food') {
          const d = await actData({ action: 'food', person: person.id, food: extra.food });
          const food = String(d.food ?? '');
          if (food === 'bread') player.hp = Math.min(player.max, player.hp + player.max * 0.4);
          if (food === 'apples') player.hp = Math.min(player.max, player.hp + player.max * 0.25);
          if (food === 'fish') {
            player.hp = Math.min(player.max, player.hp + player.max * 0.35);
            effects.swim = Date.now() + 60000;
          }
          if (food === 'stew') Object.assign(effects, { dmg: Date.now() + 60000, dmgMult: 1.25 });
          if (food === 'charm') Object.assign(effects, { xp: Date.now() + 60000, xpMult: 1.3 });
          if (food === 'tea') player.energy = staminaMax();
          return String(d.message ?? 'Yum.');
        }
        if (what === 'spar') {
          const d = await actData({ action: 'spar', person: person.id });
          const fighter = d.fighter as { level: number; seed: string } | undefined;
          if (fighter) spawnFighter(fighter.level, fighter.seed);
          setPanel(null);
          return String(d.message ?? 'Fight!');
        }
        if (what === 'secret') {
          const left = SECRETS.filter((s) => !P.found.includes(s.id)).sort((a, b) => Math.hypot(a.x - player.x, a.z - player.z) - Math.hypot(b.x - player.x, b.z - player.z))[0];
          if (!left) return 'You’ve found every secret there is. Impressive.';
          const dir = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(((Math.atan2(left.x - player.x, -(left.z - player.z)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8];
          return `Psst… they say there’s something hidden about ${Math.round(Math.hypot(left.x - player.x, left.z - player.z))} m to the ${dir}. Look for a sparkle.`;
        }
        if (what === 'directions') {
          const raid = RAIDS.slice().sort((a, b) => Math.hypot(a.x - player.x, a.z - player.z) - Math.hypot(b.x - player.x, b.z - player.z))[0];
          const portal = PORTALS.slice().sort((a, b) => Math.hypot(a.x - player.x, a.z - player.z) - Math.hypot(b.x - player.x, b.z - player.z))[0];
          return `The nearest raid boss is the ${raid.name}, ${Math.round(Math.hypot(raid.x - player.x, raid.z - player.z))} m away. The nearest portal, the ${portal.name}, is ${Math.round(Math.hypot(portal.x - player.x, portal.z - player.z))} m away.`;
        }
        if (what === 'service') {
          const d = await actData({ action: 'service', person: person.id });
          applyService(String(d.effect ?? ''), d);
          publish();
          return String(d.message ?? 'Thank you!');
        }
        if (what === 'about') return storyOf(person);
        if (what === 'favourite') return favouriteOf(person);
        if (what === 'joke') return jokeOf(person, day);
        if (what === 'island') {
          const isl = islandAt(person.x, person.z)?.island;
          const q = isl ? quirkOf(isl.id) : null;
          if (!isl) return 'We’re out at sea, friend!';
          return q ? `This is ${isl.name}. ${q.icon} ${q.name}: ${q.blurb}` : `This is ${isl.name}. Nothing strange here… that I know of.`;
        }
        if (what === 'rumour') return `I heard about ${describeIsland(farIslandFor(`${person.id}:rumour`, day, player.x, player.z), player.x, player.z)}`;
        if (what === 'song') {
          Object.assign(effects, { xp: Date.now() + 90000, xpMult: 1.2 });
          shatter(player.x, player.y + 3, player.z, 12, '#f0abfc', '#fde047');
          return '♪ A rousing song! 20% more XP for a minute and a half. ♪';
        }
        return '';
      },
      deleteChat: (id) => {
        void fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'delete', id }) })
          .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
          .then(({ ok, d }) => {
            if (ok) setChat((c) => c.filter((l) => l.id !== id));
            else say(d?.error ?? 'Couldn’t delete it.');
          })
          .catch(() => say('No connection.'));
      },
      visitors: (sign) => openVisitors(sign),
      admin: async (body) => {
        const r = await fetch('/api/world/admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d?.error ?? 'That didn’t work.');
        if (d.self && Number.isFinite(d.x)) applyWarp({ x: d.x, z: d.z, y: Number.isFinite(d.y) ? d.y : undefined });
        if (d.coins !== undefined) merge({ coins: d.coins, crystals: d.crystals });
        if (body.action === 'teleport' && (body.to as { secret?: boolean })?.secret && d.self) P.secretUntil = Date.now() + 2 * 3600_000;
        publish();
        return d.message ?? 'Done.';
      },
      joinTeam: async (team) => {
        const r = await fetch('/api/world/teams', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'join', team }) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d?.error ?? 'Couldn’t join.');
        myTeam = team;
        void pollTeams();
        return d.message ?? 'Joined!';
      },
      ability: (id) => fireAbility(id),
      act,
      saveLook: async (look) => {
        try {
          await act({ action: 'look', look });
          setMyLook(look);
          return null;
        } catch (e) {
          return e instanceof Error ? e.message : 'Not saved.';
        }
      },
      chat: async (text) => {
        if (!signedIn) return 'Sign in to chat.';
        const r = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ channel: CHAT, body: text }) }).catch(() => null);
        if (!r) return 'No connection.';
        const d = await r.json().catch(() => ({}));
        if (!r.ok) return d?.error ?? 'Not sent.';
        bubbleOn(null, text);
        void pollChat();
    void pollTeams();
        return null;
      },
      state: () => {
        const home = P.house ? HOUSE_BY_ID.get(P.house) : null;
        return {
          x: player.x,
          z: player.z,
          seen,
          others: [...remotes.values()].map((r) => ({ x: r.x, z: r.z, color: r.pvp ? '#f87171' : '#4ade80' })),
          house: home ? { x: home.house.x, z: home.house.z } : null,
        };
      },
    };

    // ----- input -----
    const keys = new Set<string>();
    let camYaw = Math.PI;
    let camPitch = 0.45;
    let jumpWas = false;
    const kd = (e: KeyboardEvent) => {
      if (typing()) return;
      const k = e.key.toLowerCase();
      const toggle = (p: 'map' | 'monsters' | 'items' | 'hero') => setPanel((cur) => (cur === p ? null : p));
      if (k === 'm' && !e.repeat) toggle('map');
      else if (k === 'b' && !e.repeat) toggle('monsters');
      else if (k === 'i' && !e.repeat) toggle('items');
      else if (k === 'l' && !e.repeat) toggle('hero');
      else if (k === 'escape') setPanel(null);
      else if (['1', '2', '3', '4', '5'].includes(k)) void useSlot(Number(k) - 1);
      else if (k === 'e' && !e.repeat) void interact();
      else if (!e.repeat && ABILITY_BY_KEY.has(k) && !['f', 'r'].includes(k)) fireAbility(ABILITY_BY_KEY.get(k)!.id);
      else if (k === 'enter' || k === 't') {
        e.preventDefault();
        setChatOpen(true);
        window.setTimeout(() => (document.querySelector('.world-chat input') as HTMLInputElement | null)?.focus(), 0);
      } else {
        if (k === ' ' && !e.repeat) input.current.jumpTap = true;
        keys.add(k);
      }
      if (e.key === ' ' || e.key.startsWith('Arrow')) e.preventDefault();
    };
    const ku = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
    const blur = () => keys.clear();
    let dragging: number | null = null;
    let last = { x: 0, y: 0 };
    const down = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button === 0) {
        attack();
        return;
      }
      if (e.pointerType === 'mouse' ? e.button === 2 : e.clientX > canvas.getBoundingClientRect().left + canvas.clientWidth * 0.45) {
        dragging = e.pointerId;
        last = { x: e.clientX, y: e.clientY };
        canvas.setPointerCapture(e.pointerId);
      }
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== dragging) return;
      camYaw -= (e.clientX - last.x) * 0.006;
      camPitch = Math.min(1.2, Math.max(0.05, camPitch + (e.clientY - last.y) * 0.004));
      last = { x: e.clientX, y: e.clientY };
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId === dragging) dragging = null;
    };
    const noMenu = (e: Event) => e.preventDefault();
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    window.addEventListener('blur', blur);
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('contextmenu', noMenu);

    const timers = [
      window.setInterval(() => void pollRaids(), 3000),
      window.setInterval(() => void resyncChat(), 20000),
      window.setInterval(() => void pollTeams(), 15000),
      window.setInterval(() => raidLive.forEach((L) => void sendRaid(L)), 1000),
      window.setInterval(() => void saveProgress(), 12000),
      window.setInterval(() => void presence(), 1000),
      window.setInterval(() => void loadHouses(), 25000),
      window.setInterval(() => void loadItems(), 10000),
      window.setInterval(() => void pollChat(), 2500),
      window.setInterval(() => syncFoes(), 500),
      window.setInterval(() => syncNearby(), 700),
      window.setInterval(() => wantChunks(player.x, player.z), 300),
    ];
    void loadProgress();
    void loadHouses();
    void pollChat();
    void pollTeams();
    void presence();
    syncFoes();
    syncNearby();
    const onHide = () => void saveProgress(true);
    window.addEventListener('pagehide', onHide);

    // ----- every frame -----
    let raf = 0;
    let prev = performance.now();
    let hudAt = 0;
    let exploreAt = 0;
    let sentAt = 0;
    let where = '';
    let hereQuirk: QuirkId | null = null; // the quirk of the island you're on
    let hereIsland: Island | null = null;
    let iceVX = 0;
    let iceVZ = 0;
    let stormAt = 0;
    let storm: { x: number; z: number; at: number } | null = null;
    let lavaWarned = 0;
    let skyMode = 'day';
    const digging = new Set<string>();
    let mistWarned = 0;
    let lowStaminaWarned = 0;
    let wasUnderSea = false;
    let portalCd = 0;
    const signed = new Set<string>();
    const finding = new Set<string>();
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
      const energyMax = staminaMax();

      if (player.dead > 0) {
        player.dead -= dt;
        if (player.dead <= 0) {
          const p = respawnPoint();
          moveTo(p.x, p.z);
          player.max = maxHpNow();
          player.hp = player.max;
          avatar.group.visible = true;
        }
      } else {
        const busy = !!panelRef.current || typing();
        const forward = busy ? 0 : (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0) + input.current.moveY;
        const right = busy ? 0 : (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0) + input.current.moveX;
        const len = Math.hypot(forward, right);
        const jumpHeld = !busy && (keys.has(' ') || input.current.jump);
        // a tap is remembered until the next frame, so a quick tap on a phone always jumps
        const jumpPressed = !busy && ((jumpHeld && !jumpWas) || input.current.jumpTap);
        input.current.jumpTap = false;
        jumpWas = jumpHeld;
        const ground = groundHeight(player.x, player.z);
        player.swim = !player.boat && !player.flying && !inDome(player.x, player.z) && ground < SEA_LEVEL - 0.2 && player.y <= SEA_LEVEL - 0.1;
        // flying: jump again while in the air to take off. Hold jump to go up, hold Shift (or ⤓) to drop, or just fly
        // straight on. Up and straight use stamina at the same rate; dropping fills it back up.
        if (jumpPressed && !player.grounded && player.coyote <= 0 && !player.boat && !player.flying) {
          if (canTakeOff(player.energy, energyMax)) {
            player.flying = true;
            player.outOfStamina = false;
            player.vy = fly().climb;
          } else if (wall - lowStaminaWarned > 3000) {
            lowStaminaWarned = wall;
            say(`🪽 Not enough stamina to fly yet (${Math.round(player.energy)}/${Math.round(energyMax)}). Stand on the ground to refill it.`);
          }
        }
        const descendHeld = !busy && (keys.has('shift') || input.current.descend);
        let speed = baseSpeed * bonus().speed * (effects.speed > wall ? effects.speedMult : 1);
        if (player.boat) speed = BOAT_SPEED;
        else if (player.flying) speed = fly().speed * bonus().speed * (effects.speed > wall ? effects.speedMult : 1);
        else if (player.swim) speed *= 0.62 * (effects.swim > wall ? 1.8 : 1);
        if (effects.slow > wall) speed *= 0.5;
        let dx = 0;
        let dz = 0;
        if (len > 0.05 && effects.root <= wall) {
          const k = Math.min(1, len) / len;
          const fx = -Math.sin(camYaw);
          const fz = -Math.cos(camYaw);
          const mx = (fx * forward - fz * right) * k;
          const mz = (fz * forward + fx * right) * k;
          dx = mx * speed * dt;
          dz = mz * speed * dt;
          player.yaw = Math.atan2(mx, mz);
        }
        if (sandstorm && sandstorm.until > wall) {
          const sd = Math.hypot(sandstorm.x - player.x, sandstorm.z - player.z);
          if (sd > 3 && sd < 40) {
            dx += ((sandstorm.x - player.x) / sd) * 7 * dt;
            dz += ((sandstorm.z - player.z) / sd) * 7 * dt;
          }
        }
        // the island's quirk changes how you move: mud slows, wind pushes, ice slides, conveyors carry
        if (hereQuirk && hereIsland && !player.boat) {
          if (hereQuirk === 'mud' && player.grounded && !player.swim) {
            dx *= 0.6;
            dz *= 0.6;
          }
          if (hereQuirk === 'winds') {
            const w = windOf(hereIsland);
            const k = player.flying ? 1.2 : player.grounded ? 0.35 : 0.8;
            dx += w.x * k * dt;
            dz += w.z * k * dt;
          }
          if (hereQuirk === 'ice' && player.grounded && !player.swim && dt > 0) {
            const grip = Math.min(1, dt * 1.8);
            iceVX += (dx / dt - iceVX) * grip;
            iceVZ += (dz / dt - iceVZ) * grip;
            dx = iceVX * dt;
            dz = iceVZ * dt;
          } else if (dt > 0) {
            iceVX = dx / dt;
            iceVZ = dz / dt;
          }
        }
        if (player.grounded && !player.flying)
          for (const tile of QUIRK_TILES)
            if (tile.kind === 'conveyor' && Math.abs(tile.x - player.x) < 1.6 && Math.abs(tile.z - player.z) < 2.2 && Math.abs(tile.y - player.y) < 1.5) {
              dx += Math.sin(tile.yaw) * 9 * dt;
              dz += Math.cos(tile.yaw) * 9 * dt;
              break;
            }
        const fromX = player.x;
        const fromZ = player.z;
        if (player.boat) {
          player.x += dx;
          player.z += dz;
          player.y = SEA_LEVEL;
          player.vy = 0;
          // the voyage ends at land, and the boat is gone
          if (groundHeight(player.x, player.z) > SEA_LEVEL - 0.3) {
            player.boat = false;
            player.grounded = true;
            player.y = Math.max(groundHeight(player.x, player.z), SEA_LEVEL - 0.4);
            say('⛵ You reached land. The boat drifts away: it was good for one voyage.');
          }
        } else if (player.flying) {
          const m = slide(player.x, player.z, player.y, dx, dz);
          player.x = m.x;
          player.z = m.z;
          // out of stamina you glide down gently, getting it back on the way
          const wasOut = player.outOfStamina;
          const f = stepFlight({ energy: player.energy, vy: player.vy, outOfStamina: player.outOfStamina }, { up: jumpHeld, down: descendHeld }, dt, fly().climb, energyMax);
          player.energy = f.energy;
          player.vy = f.vy;
          player.outOfStamina = f.outOfStamina;
          player.flyMode = f.mode;
          if (f.outOfStamina && !wasOut) say('🪽 Out of stamina: gliding down. Climb again when the bar is 40% full.');
          const floor = Math.max(floorAt(player.x, player.z, player.y), SEA_LEVEL - 0.4);
          const before = player.y;
          player.y = Math.min(player.y + player.vy * dt, SKY_CEILING);
          if (player.vy > 0) {
            const roof = headroom(player.x, player.z, before);
            if (player.y + BODY > roof) player.y = roof - BODY;
          }
          if (player.y <= floor) {
            player.flying = false; // touching down, you land
            player.grounded = true;
            player.y = floor;
            player.vy = 0;
          }
        } else {
          stepBody(player, dx, dz, jumpPressed, dt, { jumpSpeed: JUMP_SPEED * (effects.jump > wall ? Math.sqrt(effects.jumpMult) : 1), minFloor: inDome(player.x, player.z) ? -Infinity : SEA_LEVEL - 0.4, gravity: hereQuirk === 'lowgrav' ? 0.35 : gravityAt(player.x, player.z) });
          // Bouncia: purple pads throw you into the air, blue tiles make you zoom
          if (player.grounded) {
            for (const p of PADS)
              if (Math.abs(p.x - player.x) < PAD_REACH && Math.abs(p.z - player.z) < PAD_REACH && Math.abs(p.y - player.y) < 1.5) {
                player.vy = PAD_LAUNCH;
                player.grounded = false;
                combat.ring(p.x, p.z, 3, '#c084fc', 0.4);
                break;
              }
            for (const s of SPEED_TILES)
              if (Math.abs(s.x - player.x) < 1.6 && Math.abs(s.z - player.z) < 2.2 && effects.speed < wall + 2500) {
                Object.assign(effects, { speed: wall + 3000, speedMult: 2.2 });
                break;
              }
            // geysers, mushroom caps, gumdrops and steam vents throw you up; sugar and speed tiles make you zoom
            for (const q of QUIRK_PADS)
              if (Math.abs(q.x - player.x) < PAD_REACH && Math.abs(q.z - player.z) < PAD_REACH && Math.abs(q.y - player.y) < 1.5) {
                player.vy = q.launch;
                player.grounded = false;
                combat.ring(q.x, q.z, 3, q.kind === 'geyser' ? '#bae6fd' : q.kind === 'vent' ? '#f5f5f4' : q.kind === 'gumdrop' ? '#f472b6' : '#fde047', 0.4);
                break;
              }
            for (const q of QUIRK_TILES)
              if (q.kind !== 'conveyor' && Math.abs(q.x - player.x) < 1.6 && Math.abs(q.z - player.z) < 2.2 && Math.abs(q.y - player.y) < 1.5 && effects.speed < wall + 2500) {
                Object.assign(effects, { speed: wall + 3000, speedMult: q.kind === 'sugar' ? 1.9 : 2.2 });
                break;
              }
          }
        }
        // the mist keeps you out of the Secret Isle until you have its three relics
        const toSecret = Math.hypot(player.x - SECRET_ISLAND.x, player.z - SECRET_ISLAND.z);
        if (P.relics.length < RELICS.length && P.secretUntil < wall && toSecret < SECRET_MIST) {
          const k = SECRET_MIST / Math.max(1, toSecret);
          player.x = SECRET_ISLAND.x + (player.x - SECRET_ISLAND.x) * k;
          player.z = SECRET_ISLAND.z + (player.z - SECRET_ISLAND.z) * k;
          if (wall - mistWarned > 4000) {
            mistWarned = wall;
            say(`🌫 A thick mist pushes you back. Find the three relics first (${P.relics.length}/${RELICS.length}).`);
          }
        }
        player.x = Math.max(-2990, Math.min(2990, player.x));
        player.z = Math.max(-2990, Math.min(2990, player.z));
        player.vx = (player.x - fromX) / Math.max(dt, 0.001);
        player.vz = (player.z - fromZ) / Math.max(dt, 0.001);
        if (player.grounded && !player.flying) player.energy = Math.min(energyMax, player.energy + GROUND_REFILL * dt);
        for (const u of UPDRAFTS)
          if (Math.hypot(u.x - player.x, u.z - player.z) < u.r && player.y > SKY_ISLAND.top - 30 && player.y < SKY_ISLAND.top + 20) {
            player.energy = Math.min(energyMax, player.energy + 80 * dt);
            if (player.flying) player.vy = Math.max(player.vy, 10);
          }
        player.energy = Math.max(0, player.energy);
        player.attack -= dt;
        player.skill -= dt;
        player.regen += dt;
        if (!busy && (keys.has('f') || input.current.attack) && player.attack <= 0) attack();
        if (!busy && (keys.has('r') || input.current.skill) && player.skill <= 0) skill();
        input.current.skill = false;
        player.max = maxHpNow();
        if (player.hp < player.max && player.regen > 5) player.hp = Math.min(player.max, player.hp + player.max * 0.03 * dt);
        if (effects.heal > wall && Math.hypot(player.x - effects.healX, player.z - effects.healZ) < HEAL_REACH) player.hp = Math.min(player.max, player.hp + player.max * effects.healRate * dt);
        if (inTown) player.hp = Math.min(player.max, player.hp + player.max * 0.12 * dt);
        if (effects.regen > wall) player.hp = Math.min(player.max, player.hp + player.max * 0.02 * dt);
        for (const sp of QUIRK_SPRINGS)
          if (Math.hypot(sp.x - player.x, sp.z - player.z) < sp.r && Math.abs(sp.y - player.y) < 2) {
            player.hp = Math.min(player.max, player.hp + player.max * 0.15 * dt);
            break;
          }
        // hot ground burns if you stand still (never below 1 HP)
        if (hereQuirk === 'lava' && player.grounded && !inTown && !player.swim && player.dead <= 0 && Math.hypot(player.vx, player.vz) < 1) {
          player.hp = Math.max(1, player.hp - player.max * 0.04 * dt);
          player.regen = 0;
          if (wall - lavaWarned > 6000) {
            lavaWarned = wall;
            say('🔥 The ground is hot! Keep moving, or fly.');
          }
        }
        // the endless storm: a warning ring, then lightning
        if (hereQuirk === 'storm' && !inTown && player.dead <= 0) {
          if (!storm && wall > stormAt) {
            const a = Math.random() * Math.PI * 2;
            const r = Math.random() * 7;
            storm = { x: player.x + Math.cos(a) * r, z: player.z + Math.sin(a) * r, at: wall + 1300 };
            combat.ring(storm.x, storm.z, 3.5, '#fde047', 1.3);
          }
          if (storm && wall >= storm.at) {
            shatter(storm.x, groundHeight(storm.x, storm.z) + 1, storm.z, 14, '#fde047', '#ffffff');
            if (flashRef.current) {
              flashRef.current.style.background = '#fef9c3';
              flashRef.current.style.opacity = '0.35';
            }
            if (Math.hypot(storm.x - player.x, storm.z - player.z) < 3.5 && !player.flying) hurtMe(player.max * 0.12);
            storm = null;
            stormAt = wall + 4000 + Math.random() * 4000;
          }
        } else storm = null;
      }
      avatar.group.position.set(player.x, player.boat ? SEA_LEVEL + 0.7 : player.swim ? player.y - 0.9 + Math.sin(t * 3) * 0.1 : player.y, player.z);
      avatar.group.rotation.y = player.yaw;
      avatar.group.rotation.x = player.flying && Math.hypot(player.vx, player.vz) > 1 ? 0.5 : 0;
      boatMesh.visible = player.boat;
      if (player.boat) {
        boatMesh.position.set(player.x, SEA_LEVEL - 0.1 + Math.sin(t * 2) * 0.1, player.z);
        boatMesh.rotation.y = player.yaw;
      }
      const walking = Math.hypot(player.vx, player.vz) > 0.5;
      const stride = walking && (player.grounded || player.swim) ? Math.sin(t * (player.swim ? 6 : 11)) * 0.8 : 0;
      avatar.legL.rotation.x = player.grounded ? stride : 0.5;
      avatar.legR.rotation.x = player.grounded ? -stride : -0.3;
      avatar.armL.rotation.x = player.flying ? -2.6 : -stride;
      avatar.armR.rotation.x = player.flying ? -2.6 : player.swing > 0 ? -2 + player.swing * 4 : stride;
      player.swing -= dt;
      if (myBubble.sprite && wall > myBubble.until) {
        avatar.group.remove(myBubble.sprite);
        myBubble.sprite = null;
      }

      // tell everyone where you are, many times a second while you move
      if (live && meId && now - sentAt > (walking || !player.grounded ? SEND_EVERY_MS : IDLE_EVERY_MS)) {
        sentAt = now;
        live.send({ id: meId, x: player.x, y: player.y, z: player.z, yaw: player.yaw, vx: player.vx, vz: player.vz, t: wall });
      }

      // exploring fills in the map; relics are picked up by walking onto them
      if (now - exploreAt > 400) {
        exploreAt = now;
        reveal(seen, player.x, player.z, 80);
        const spot = islandAt(player.x, player.z);
        const biome = biomeAt(player.x, player.z);
        const onLand = spot && spot.t < 1;
        const nowQuirk = onLand ? quirkOf(spot.island.id) : null;
        hereQuirk = nowQuirk?.id ?? null;
        hereIsland = onLand ? spot.island : null;
        const label = townAt(player.x, player.z)?.name ?? (onLand ? `${spot.island.id === 'secret' ? '✨ ' : ''}${spot.island.name}${nowQuirk ? ` ${nowQuirk.icon}` : ''}${biome ? ` · ${BIOMES[biome].name}` : ''}` : player.boat ? '⛵ At sea' : player.flying ? '🕊 Flying over the sea' : '🌊 Open sea');
        if (label !== where) {
          const islandBefore = where.split(' · ')[0];
          where = label;
          if (onLand && islandBefore !== label.split(' · ')[0] && !townAt(player.x, player.z)) say(`🏝 ${spot.island.name}${nowQuirk ? ` · ${nowQuirk.icon} ${nowQuirk.name}: ${nowQuirk.blurb}` : ''}`);
        }
        for (const r of RELICS) {
          if (P.relics.includes(r.id) || !signedIn || Math.hypot(r.x - player.x, r.z - player.z) > RELIC_REACH) continue;
          P.relics = [...P.relics, r.id]; // shown at once; the server checks and confirms
          act({ action: 'relic', relic: r.id })
            .then((m) => {
              say(m);
              shatter(player.x, player.y + 2, player.z, 30, '#f0abfc', '#ffffff');
            })
            .catch((e) => {
              P.relics = P.relics.filter((x) => x !== r.id);
              say(e instanceof Error ? e.message : 'Try again.');
            });
        }
        if (signedIn && wall > portalCd)
          for (const p of PORTALS)
            if (Math.hypot(p.x - player.x, p.z - player.z) < PORTAL_REACH && Math.abs(p.y - player.y) < 4) {
              portalCd = wall + 4000;
              actData({ action: 'portal', portal: p.id })
                .then((d) => {
                  if (d.warp) applyWarp(d.warp as { x: number; z: number; y?: number });
                  say(String(d.message ?? '🌀'));
                })
                .catch((e) => say(e instanceof Error ? e.message : 'The portal fizzled.'));
              break;
            }
        for (const s of SECRETS) {
          if (!signedIn || P.found.includes(s.id) || finding.has(s.id) || Math.hypot(s.x - player.x, s.z - player.z) > SECRET_REACH || Math.abs(s.y - player.y) > 4) continue;
          finding.add(s.id);
          act({ action: 'secretSpot', spot: s.id })
            .then((m) => {
              P.found = [...P.found, s.id];
              say(m);
              shatter(s.x, s.y + 1, s.z, 40, '#fde047', '#ffffff');
              syncNearby();
              publish();
            })
            .catch((e) => say(e instanceof Error ? e.message : 'Try again.'))
            .finally(() => finding.delete(s.id));
        }
        // buried treasure: walk onto the X
        for (const d of DIG_SPOTS) {
          const key = `${d.id}:${dayOf(wall)}`;
          if (!signedIn || digging.has(d.id) || P.dug.includes(key) || Math.hypot(d.x - player.x, d.z - player.z) > DIG_REACH || Math.abs(d.y - player.y) > 3) continue;
          digging.add(d.id);
          actData({ action: 'dig', spot: d.id })
            .then((r) => {
              say(String(r.message ?? '🗺 Treasure!'));
              shatter(d.x, d.y + 1, d.z, 30, '#fbbf24', '#ffffff');
              syncNearby();
              publish();
            })
            .catch((e) => say(e instanceof Error ? e.message : 'Try again.'))
            .finally(() => digging.delete(d.id));
        }
        for (const s of SIGNS)
          if (signedIn && !signed.has(s.id) && Math.hypot(s.x - player.x, s.z - player.z) < SIGN_REACH) {
            signed.add(s.id);
            void fetch('/api/world/visit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sign: s.id }) }).catch(() => undefined);
          }
      }
      mist.visible = P.relics.length < RELICS.length && P.secretUntil < wall;
      (mist.material as THREE.MeshBasicMaterial).opacity = 0.45 + Math.sin(t) * 0.08;

      // monsters
      const ghost = effects.ghost > wall;
      const decoyOn = effects.decoy > wall;
      for (const f of foes.values()) {
        const dx = player.x - f.x;
        const dz = player.z - f.z;
        const d = Math.hypot(dx, dz);
        let tx = f.wander.x;
        let tz = f.wander.z;
        let sp = f.m.speed * 0.35;
        const lured = decoyOn && Math.hypot(f.x - effects.decoyX, f.z - effects.decoyZ) < DECOY_REACH;
        const chasing = !lured && player.dead <= 0 && (!inTown || !!f.duel) && !ghost && !player.boat && d < (f.duel ? 60 : f.m.ranged ? 22 : 15) && player.y - groundHeight(player.x, player.z) < 12 && (!!f.duel || Math.hypot(f.x - f.spawn.x, f.z - f.spawn.z) < 38);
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
        if (lured) {
          tx = effects.decoyX;
          tz = effects.decoyZ;
          sp = Math.hypot(f.x - tx, f.z - tz) > 1.5 + f.m.size ? f.m.speed * 1.35 : 0;
        }
        const vx = tx - f.x;
        const vz = tz - f.z;
        const vd = Math.hypot(vx, vz);
        if (sp > 0 && vd > 0.4) {
          f.x += (vx / vd) * sp * dt;
          f.z += (vz / vd) * sp * dt;
          f.rig.group.rotation.y = Math.atan2(chasing ? dx : vx, chasing ? dz : vz);
        } else if (chasing) f.rig.group.rotation.y = Math.atan2(dx, dz);
        // monsters don't stand inside each other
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
        if (!f.duel && townAt(f.x, f.z)) {
          f.x = f.spawn.x;
          f.z = f.spawn.z;
        }
        const gy = groundHeight(f.x, f.z);
        const bob = f.m.shape === 'floater' || f.m.shape === 'bird' ? 1.4 + Math.sin(t * 2 + f.phase) * 0.4 : f.m.shape === 'blob' ? Math.abs(Math.sin(t * 4 + f.phase)) * 0.5 : 0;
        f.rig.group.position.set(f.x, Math.max(gy, SEA_LEVEL - 0.2) + bob, f.z);
        f.rig.legs.forEach((leg, i) => (leg.rotation.x = chasing && sp > 0 ? Math.sin(t * 12 + i) * 0.4 : 0));
        f.hitCd -= dt;
        f.shotCd -= dt;
        if (chasing && f.m.ranged && d < f.m.ranged && f.shotCd <= 0) {
          f.shotCd = 2.4;
          const ball = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 8), new THREE.MeshBasicMaterial({ color: f.m.accent }));
          ball.position.set(f.x, gy + f.rig.height * 0.6, f.z);
          scene.add(ball);
          shots.push({ mesh: ball, vx: (dx / d) * 14, vz: (dz / d) * 14, life: 2, damage: f.m.damage });
        } else if (chasing && !f.m.ranged && d < 1.8 + f.m.size && Math.abs(player.y - gy) < 3 && f.hitCd <= 0) {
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
        const hit = Math.hypot(s.mesh.position.x - player.x, s.mesh.position.z - player.z) < 1.3 && Math.abs(s.mesh.position.y - player.y - 1) < 2.5;
        if (hit && player.dead <= 0) hurtMe(s.damage);
        if (s.life <= 0 || hit) {
          scene.remove(s.mesh);
          s.mesh.geometry.dispose();
          (s.mesh.material as THREE.Material).dispose();
          shots.splice(i, 1);
        }
      }
      combat.update(dt);

      // items lying out: walk into one to pick it up (a Magnet Ring pulls them in)
      const magnetR = effects.magnet > wall ? effects.magnetR : 0;
      for (const o of [...itemObjs.values()]) {
        o.mesh.rotation.y = t * 1.2;
        o.mesh.position.y = groundHeight(o.s.x, o.s.z) + 0.3 + Math.sin(t * 2 + o.s.x) * 0.15;
        const dist = Math.hypot(o.s.x - player.x, o.s.z - player.z);
        if (magnetR && dist < magnetR && dist > 2) {
          o.s.x += ((player.x - o.s.x) / dist) * 14 * dt;
          o.s.z += ((player.z - o.s.z) / dist) * 14 * dt;
          o.mesh.position.x = o.s.x;
          o.mesh.position.z = o.s.z;
        }
        if (dist < PICKUP_REACH && Math.abs(player.y - groundHeight(o.s.x, o.s.z)) < 3 && !picking.has(o.s.id) && player.dead <= 0) void pick(o);
      }

      // the people stroll about, and turn to face you when you're near
      for (const f of folk.values()) {
        const toMe = Math.hypot(player.x - f.x, player.z - f.z);
        if (toMe < 4) f.av.group.rotation.y = Math.atan2(player.x - f.x, player.z - f.z);
        else if (f.p.wander > 0) {
          f.t -= dt;
          if (f.t <= 0) {
            f.t = 2 + Math.random() * 4;
            f.tx = f.p.x + (Math.random() - 0.5) * f.p.wander * 2;
            f.tz = f.p.z + (Math.random() - 0.5) * f.p.wander * 2;
          }
          const dx = f.tx - f.x;
          const dz = f.tz - f.z;
          const dd = Math.hypot(dx, dz);
          if (dd > 0.2) {
            f.x += (dx / dd) * 1.4 * dt;
            f.z += (dz / dd) * 1.4 * dt;
            f.av.group.rotation.y = Math.atan2(dx, dz);
          }
          const walkingF = dd > 0.2;
          f.av.legL.rotation.x = walkingF ? Math.sin(t * 8 + f.x) * 0.6 : 0;
          f.av.legR.rotation.x = walkingF ? -Math.sin(t * 8 + f.x) * 0.6 : 0;
        }
        f.av.group.position.set(f.x, f.p.y ?? groundHeight(f.x, f.z), f.z);
        if (f.bubble && wall > f.bubbleUntil) {
          f.av.group.remove(f.bubble);
          f.bubble = null;
        }
      }
      myGear.update(t, player.flying, player.flyMode === 'up');
      if (player.flying) {
        const lvBefore = flightLevel(P.flight.xp);
        unsavedFlown += dt;
        P.flight = { ...P.flight, xp: P.flight.xp + dt };
        const lvAfter = flightLevel(P.flight.xp);
        if (lvAfter > lvBefore) {
          say(`🪽 Flight skill ${lvAfter}! More stamina, speed and climb.`);
          publish();
        }
      }
      updateRaids(dt, t);
      updateHazards(dt);

      // other players: drawn smoothly between their updates
      for (const r of remotes.values()) {
        const p = sampleAt(r.samples, now);
        if (p) {
          r.x = p.x;
          r.z = p.z;
          r.avatar.group.position.set(p.x, Math.max(p.y, SEA_LEVEL - 0.6), p.z);
          r.avatar.group.rotation.y = p.yaw;
        }
        const lastS = r.samples[r.samples.length - 1];
        const moving = !!lastS && Math.hypot(lastS.vx, lastS.vz) > 0.3;
        r.avatar.legL.rotation.x = moving ? Math.sin(t * 11) * 0.8 : 0;
        r.avatar.legR.rotation.x = moving ? -Math.sin(t * 11) * 0.8 : 0;
        r.gear.update(t, r.avatar.group.position.y > groundHeight(r.x, r.z) + 2.2 && r.avatar.group.position.y > SEA_LEVEL + 1.5, false);
        const rt = r.team ? TEAM_BY_ID.get(r.team as never) : null;
        r.tag.set(`${rt ? rt.icon + ' ' : ''}${r.name}`, `Lv ${r.level}${r.pvp ? ' · PvP' : ''}`, r.hp / Math.max(1, r.maxHp), r.pvp ? '#fca5a5' : rt ? rt.color : '#ffffff');
        if (r.bubble && wall > r.bubbleUntil) {
          r.avatar.group.remove(r.bubble);
          r.bubble = null;
        }
      }

      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i];
        b.life -= dt;
        b.vy -= 18 * dt;
        b.mesh.position.x += b.vx * dt;
        b.mesh.position.y += b.vy * dt;
        b.mesh.position.z += b.vz * dt;
        b.mesh.rotation.x += b.spin * dt;
        b.mesh.rotation.z += b.spin * 0.7 * dt;
        // bounce off the ground, losing speed each time
        const floorY = Math.max(groundHeight(b.mesh.position.x, b.mesh.position.z), SEA_LEVEL) + 0.15;
        if (b.mesh.position.y < floorY && b.vy < 0) {
          b.mesh.position.y = floorY;
          b.vy = -b.vy * 0.4;
          b.vx *= 0.6;
          b.vz *= 0.6;
          b.spin *= 0.5;
        }
        b.mesh.scale.setScalar(b.size * Math.min(1, b.life / 0.4));
        (b.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, Math.min(1, b.life / 0.5));
        if (b.life <= 0) {
          scene.remove(b.mesh);
          (b.mesh.material as THREE.Material).dispose();
          bits.splice(i, 1);
        }
      }
      for (let i = fxList.length - 1; i >= 0; i--) {
        const e = fxList[i];
        e.life -= dt;
        e.update(Math.min(1, 1 - e.life / e.max));
        if (e.life <= 0) {
          scene.remove(e.obj);
          const m = (e.obj as THREE.Sprite).material as THREE.SpriteMaterial;
          m.map?.dispose();
          m.dispose();
          fxList.splice(i, 1);
        }
      }
      for (const o of near.values()) {
        const fire = o.getObjectByName('fire');
        const bobber = o.getObjectByName('bob');
        if (bobber) bobber.position.y = 1.4 + Math.sin(t * 3) * 0.3;
        const spin = o.getObjectByName('spin');
        if (spin) spin.rotation.y += dt * 0.6;
        if (fire) fire.scale.y = 0.9 + Math.sin(t * 9) * 0.2;
      }
      if (flashRef.current && Number(flashRef.current.style.opacity) > 0) flashRef.current.style.opacity = String(Math.max(0, Number(flashRef.current.style.opacity) - dt * 1.4));

      const camDist = player.flying ? 14 : player.boat ? 15 : 11;
      tmp.set(player.x + Math.sin(camYaw) * Math.cos(camPitch) * camDist, player.y + 2.5 + Math.sin(camPitch) * camDist, player.z + Math.cos(camYaw) * Math.cos(camPitch) * camDist);
      const underSea = inDome(player.x, player.z) && player.y < SEA_LEVEL - 1;
      tmp.y = Math.max(tmp.y, groundHeight(tmp.x, tmp.z) + 1.2, underSea ? -Infinity : SEA_LEVEL + 1);
      const mode = underSea ? 'sea' : hereQuirk === 'night' ? 'night' : hereQuirk === 'storm' ? 'storm' : 'day';
      if (mode !== skyMode) {
        skyMode = mode;
        wasUnderSea = underSea;
        const [bg, fog, far, sunI, hemiI] = ({ sea: ['#0c4a6e', '#155e75', 120, 1.35, 0.95], night: ['#0b1026', '#111827', 200, 0.25, 0.4], storm: ['#64748b', '#94a3b8', 190, 0.7, 0.7], day: ['#7dd3fc', '#bae6fd', 260, 1.35, 0.95] } as Record<string, [string, string, number, number, number]>)[mode];
        (scene.background as THREE.Color).set(bg);
        (scene.fog as THREE.Fog).color.set(fog);
        (scene.fog as THREE.Fog).far = far;
        sun.intensity = sunI;
        hemi.intensity = hemiI;
      }
      camera.position.lerp(tmp, Math.min(1, dt * 10));
      if (shakeAmt > 0.01) {
        camera.position.x += (Math.random() - 0.5) * shakeAmt;
        camera.position.y += (Math.random() - 0.5) * shakeAmt;
        shakeAmt *= Math.max(0, 1 - dt * 9);
      }
      camera.lookAt(player.x, player.y + 2.4, player.z);
      sun.position.set(player.x + 25, player.y + 45, player.z + 18);
      sun.target.position.set(player.x, player.y, player.z);
      sea.position.set(player.x, SEA_LEVEL + Math.sin(t) * 0.08, player.z);
      renderer.render(scene, camera);

      if (now - hudAt > 100) {
        hudAt = now;
        const lv = level();
        const mt = myTeam ? TEAM_BY_ID.get(myTeam as never) : null;
        myTag.set(`${mt ? mt.icon + ' ' : ''}${meName}`, `Lv ${lv}${player.pvp ? ' · PvP' : ''}`, player.hp / Math.max(1, player.max), player.pvp ? '#fca5a5' : mt ? mt.color : '#fde68a');
        let action: string | null = null;
        const n = nearestNpc();
        const person = n ? null : nearestPerson();
        if (n) action = `${NPC_INFO[n.kind].icon} Talk to ${n.name}`;
        else if (!person && nearestSign()) action = `📜 Guestbook: ${nearestSign()!.name}`;
        else if (person) action = person.p.role === 'master' && signedIn && !P.met.includes(person.p.id) ? `★ Meet ${person.p.name} (+🪙${MASTER_REWARD.coins})` : `💬 Talk to ${person.p.name}`;
        else if (atShrine()) action = '✨ Claim the Secret Isle';
        else {
          const nh = nearestHouse();
          const found = nh ? HOUSE_BY_ID.get(nh) : null;
          if (nh && found && signedIn) {
            const who = houses[nh];
            action = nh === P.house ? 'Move out' : who ? `${who} lives here` : lv >= found.town.minLevel ? 'Move in' : `Needs level ${found.town.minLevel}`;
          }
        }
        setHud({
          hp: Math.max(0, Math.round(player.hp)),
          maxHp: player.max,
          level: lv,
          xp: P.xp,
          from: xpToReach(lv),
          to: xpToReach(lv + 1),
          skill: Math.max(0, Math.ceil(player.skill)),
          energy: Math.round(player.energy),
          maxEnergy: energyMax,
          flying: player.flying,
          boat: player.boat,
          place: where,
          action,
          pvp: player.pvp,
          online,
          live: !!live,
          cds: barRef.current.map((id) => (id ? Math.max(0, Math.ceil(((cdUntil[id] ?? 0) - wall) / 1000)) : 0)),
          flightName: `${fly().icon} ${fly().name} · Flight ${fly().level}`,
          raid: (() => {
            const L = [...raidLive.values()].find((x) => x.rig && Math.hypot(x.x - player.x, x.z - player.z) < 70);
            return L ? { name: L.raid.name, icon: L.raid.icon, hp: Math.ceil(L.hp), max: L.max, mine: L.mine, fighters: L.fighters } : null;
          })(),
          abilities: ABILITIES.map((a) => {
            const left = a.id === 'attack' ? Math.max(0, player.attack) : a.id === 'special' ? Math.max(0, player.skill) : Math.max(0, ((abilityUntil[a.id] ?? 0) - wall) / 1000);
            const total = a.id === 'attack' ? attackTotal : a.id === 'special' ? skillTotal : (a.cooldown ?? 5) * bonus().skillCooldown;
            return { id: a.id, left, total, locked: !!a.needsRank && rank() < a.needsRank };
          }),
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
      gone = true;
      cancelAnimationFrame(raf);
      timers.forEach((id) => window.clearInterval(id));
      window.removeEventListener('pagehide', onHide);
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      window.removeEventListener('blur', blur);
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      canvas.removeEventListener('contextmenu', noMenu);
      void saveProgress(true);
      if (signedIn) void fetch('/api/world/presence', { method: 'DELETE', keepalive: true }).catch(() => undefined);
      live?.close();
      live = null;
      combat.dispose();
      ctl.current = null;
      for (const c of chunks.values()) c.scenery.children.forEach((o) => (o as THREE.InstancedMesh).dispose?.());
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
      });
      disposeShared();
      renderer.dispose();
    };
    // set up once per hero and person: nothing else restarts the world
  }, [heroId, appearance, heroLevel, meId, meName, refreshCatalog]);

  if (error) return <p className="event-error">{error}</p>;
  void mapTick;
  const share = hud.to > hud.from ? Math.min(1, (hud.xp - hud.from) / (hud.to - hud.from)) : 1;
  const state = panel === 'map' ? ctl.current?.state() : undefined;
  const slots = bar.map((id) => ITEMS.find((i) => i.id === id) ?? null);
  const level = hud.level;
  const allPoints = pointsFor(level, totalKills(prog.kills), prog.bonusPoints);
  const free = allPoints - spent(statDraft);
  const unspent = allPoints - spent(prog.stats);
  const mastery = prog.mastery[heroId] ?? 0;
  const mLevel = masteryLevel(mastery);
  const run = async (body: Record<string, unknown>) => {
    try {
      setNote({ ok: true, text: (await ctl.current?.act(body)) ?? 'Done.' });
    } catch (e) {
      setNote({ ok: false, text: e instanceof Error ? e.message : 'That didn’t work.' });
    }
  };
  const bounty = npc?.kind === 'bounty' ? bountyFor(npc.town, dayOf(Date.now())) : null;
  const myBounty = prog.bounty ? bountyFor(prog.bounty.town, prog.bounty.day) : null;
  const boat = WARE_BY_ID.get('boat');
  const setMove = (x: number, y: number) => {
    input.current.moveX = x;
    input.current.moveY = y;
  };

  return (
    <div className={`world${full ? ' fs' : ''}`} ref={holderRef}>
      <canvas ref={canvasRef} />
      <div className="world-flash" ref={flashRef} />
      <div className="world-hud">
        <div className="world-bars">
          <strong>
            {meName} · Lv {hud.level} · {PROFICIENCY_ICON[mLevel]} {PROFICIENCY[mLevel]} · 🪙{prog.coins.toLocaleString()} · 💠{prog.crystals}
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
          <div className="world-bar energy" title="Flying energy: jump, then jump again in the air">
            <i style={{ width: `${(hud.energy / Math.max(1, hud.maxEnergy)) * 100}%` }} />
            <span>{hud.boat ? '⛵ Sailing' : `${hud.flightName} ${hud.energy}/${hud.maxEnergy}${hud.flying ? ' · flying' : ''}`}</span>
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
            {hud.live ? ' · ⚡live' : ''}
          </small>
          <div>
            <button onClick={() => setPanel('hero')} title="Level, stats and mastery (L)">
              📈{unspent > 0 ? ` +${unspent}` : ''}
            </button>
            <button onClick={() => setPanel('map')} title="Map (M)">
              🗺
            </button>
            <button onClick={() => setPanel('monsters')} title="Monster book (B)">
              📖
            </button>
            <button
              onClick={() => {
                setPanel('items');
                void refreshCatalog();
              }}
              title="Item cards (I)"
            >
              🎴
            </button>
            <button onClick={() => setPanel('avatar')} title="Avatar creator">
              🧵
            </button>
            <button className={hud.pvp ? 'on' : ''} onClick={() => ctl.current?.setPvp(!hud.pvp)} title="Turn PvP on or off">
              ⚔ {hud.pvp ? 'on' : 'off'}
            </button>
            <button
              onClick={() => {
                const next = stick === 'easy' ? 'fixed' : 'easy';
                setStick(next);
                try {
                  window.localStorage.setItem(STICK_KEY, next);
                } catch {
                  /* not saved */
                }
              }}
              title="Joystick style"
            >
              🕹 {stick === 'easy' ? 'Easy' : 'Fixed'}
            </button>
            <button onClick={toggleFull} title="Fullscreen">
              {full ? '🗗' : '⛶'}
            </button>
            <button onClick={() => ctl.current?.recall()} title="Go home: your house, or the starting island">
              🏠
            </button>
            <button onClick={() => setPanel('team')} title="Teams Battle">
              🏆
            </button>
            {prog.tier && (
              <button
                onClick={() => {
                  setPanel('admin');
                  setNote(null);
                  fetch('/api/world/admin', { cache: 'no-store' })
                    .then((r) => r.json())
                    .then((d) => setAdminData(d))
                    .catch(() => undefined);
                }}
                title="Admin tools"
              >
                👑
              </button>
            )}
            <button onClick={onChangeHero} title="Change hero">
              ⇄
            </button>
          </div>
        </div>
      </div>
      {hud.raid && (
        <div className="world-raidbar" role="status">
          <b>
            {hud.raid.icon} {hud.raid.name} <small>· raid boss · {hud.raid.fighters} fighting · you: {hud.raid.mine.toLocaleString()}</small>
          </b>
          <div className="world-bar hp">
            <i style={{ width: `${(hud.raid.hp / Math.max(1, hud.raid.max)) * 100}%` }} />
            <span>
              {hud.raid.hp.toLocaleString()} / {hud.raid.max.toLocaleString()}
            </span>
          </div>
        </div>
      )}
      {toast && (
        <div className="world-message" key={toast.id}>
          {toast.text}
        </div>
      )}

      <div className={`world-chat${chatOpen ? '' : ' closed'}`}>
        <button type="button" className="world-chat-toggle" onClick={() => setChatOpen((o) => !o)}>
          💬 {chatOpen ? 'Hide' : 'Chat'}
        </button>
        {chatOpen && (
          <>
            <ul ref={chatListRef}>
              {chat.map((l) => (
                <li key={l.id} className={l.mine ? 'mine' : ''}>
                  <b>{l.name}:</b> {l.body}
                  {atLeast(prog.tier, 'admin') && (
                    <button type="button" className="world-chat-del" title="Delete this message (admins)" aria-label="Delete message" onClick={() => ctl.current?.deleteChat(l.id)}>
                      ✕
                    </button>
                  )}
                </li>
              ))}
              {chat.length === 0 && <li className="gacha-fine">No messages yet. Say hi!</li>}
            </ul>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const text = draft.trim();
                if (!text) {
                  (document.activeElement as HTMLElement | null)?.blur();
                  return;
                }
                setDraft('');
                const problem = await ctl.current?.chat(text);
                if (problem) {
                  setDraft(text); // keep what you wrote
                  setToast({ text: problem, id: Date.now() });
                  return;
                }
                (document.activeElement as HTMLElement | null)?.blur();
              }}
            >
              <input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && (e.target as HTMLInputElement).blur()} maxLength={200} placeholder={me ? 'Say something (Enter)' : 'Sign in to chat'} disabled={!me} aria-label="Chat message" />
            </form>
          </>
        )}
      </div>

      {stick === 'easy' ? <FloatingStick onMove={setMove} /> : <FixedStick onMove={setMove} />}
      <div className="world-abilities" role="toolbar" aria-label="Abilities">
        {hud.abilities.map((s) => {
          const a = ABILITIES.find((x) => x.id === s.id)!;
          const share = s.total > 0 ? Math.min(1, s.left / s.total) : 0;
          return (
            <button
              key={a.id}
              type="button"
              className={`${s.left > 0.05 ? 'cooling' : 'ready'}${s.locked ? ' locked' : ''}`}
              style={{ ['--cd' as string]: `${share * 360}deg` }}
              onPointerDown={(e) => {
                e.preventDefault();
                ctl.current?.ability(a.id);
              }}
              title={`${a.name} (${a.key}): ${a.blurb}${a.needsRank ? ` Unlocks at ${PROFICIENCY[a.needsRank]} proficiency.` : ''}`}
              aria-label={`${a.name}, key ${a.key}`}
            >
              <span>{s.locked ? '🔒' : a.icon}</span>
              <kbd>{a.key}</kbd>
              {s.left > 0.05 && <b>{s.left < 10 ? s.left.toFixed(1) : Math.ceil(s.left)}</b>}
            </button>
          );
        })}
      </div>
      <div className="world-hotbar">
        {slots.map((item, i) => (
          <button key={i} type="button" disabled={!item} onClick={() => ctl.current?.useSlot(i)} style={item ? { borderColor: RARITY[item.rarity].color } : undefined} title={item ? `${item.name}: ${item.blurb}` : 'Empty: find item cards on the islands'}>
            <span>{item ? item.icon : '·'}</span>
            <small>{i + 1}</small>
            {item && <em>{prog.owned.find((o) => o.id === item.id)?.uses ?? ''}</em>}
            {hud.cds[i] > 0 && <b>{hud.cds[i]}</b>}
          </button>
        ))}
        {[...SHOP_WARES.map((w) => w.id as string), 'boat'].map((id) =>
          (prog.inv[id] ?? 0) > 0 ? (
            <button key={id} type="button" className="ware" onClick={() => ctl.current?.useWare(id)} title={WARE_BY_ID.get(id as never)?.blurb}>
              <span>{WARE_BY_ID.get(id as never)?.icon}</span>
              <em>{prog.inv[id]}</em>
            </button>
          ) : null
        )}
      </div>
      <div className="world-buttons">
        {hud.action && (
          <button type="button" className="interact" onClick={() => ctl.current?.interact()}>
            {hud.action} (E)
          </button>
        )}
        <HoldButton
          label="Jump. Jump again in the air to fly"
          onDown={() => {
            input.current.jump = true;
            input.current.jumpTap = true;
          }}
          onUp={() => (input.current.jump = false)}
        >
          {hud.flying ? '🕊' : '⤒'}
        </HoldButton>
        {hud.flying && (
          <HoldButton label="Drop (gets stamina back)" onDown={() => (input.current.descend = true)} onUp={() => (input.current.descend = false)}>
            ⤓
          </HoldButton>
        )}
        <HoldButton className="special" label="Special attack" onDown={() => (input.current.skill = true)}>
          ✦{hud.skill > 0 ? <small>{hud.skill}</small> : null}
        </HoldButton>
        <HoldButton className="big" label="Attack" onDown={() => (input.current.attack = true)} onUp={() => (input.current.attack = false)}>
          ⚔
        </HoldButton>
      </div>
      <p className="world-help">WASD move · Space jump (again in the air to fly; hold to go up) · Shift drop (refills stamina) · Click/F attack · R special · G dash · V shockwave · C ultimate · X fly · 1-5 cards · E talk · Enter chat · L stats · M map · B monsters · I cards · Q/←/→ or right-drag turns the camera</p>


      {teams && (
        <div className="world-teambar" aria-label="Teams Battle scores">
          {TEAMS.map((tm) => {
            const s = teams.teams.find((x) => x.id === tm.id);
            return (
              <span key={tm.id} style={{ borderColor: tm.color, background: teams.mine?.team === tm.id ? tm.color + '55' : undefined }} title={`${tm.name}: ${s?.members ?? 0} players`}>
                {tm.icon} {(s?.points ?? 0).toLocaleString()}
              </span>
            );
          })}
        </div>
      )}
      {panel === 'team' && (
        <div className="world-panel">
          <div className="world-panel-head">
            <h2>🏆 Teams Battle{teams ? ` · season ${teams.event.season}` : ''}</h2>
            <small>Join a team and everything you do scores for it: monsters, raid bosses, hits on other teams, relics, masters, jobs and secrets.</small>
            <button className="ability-btn story-skip" onClick={() => setPanel(null)}>
              ✕ Close
            </button>
          </div>
          {note && <p className={note.ok ? 'event-ok' : 'event-error'}>{note.text}</p>}
          {teams && !teams.ready && <p className="event-error">Teams Battle isn’t set up yet: the site owner has to run the new SQL.</p>}
          <div className="world-cards">
            {TEAMS.map((tm) => {
              const s = teams?.teams.find((x) => x.id === tm.id);
              const mine = teams?.mine?.team === tm.id;
              return (
                <article key={tm.id} className="world-card" style={{ borderColor: tm.color }}>
                  <header style={{ background: tm.color }}>
                    <b>
                      {tm.icon} {tm.name}
                    </b>
                    <small>{(s?.points ?? 0).toLocaleString()} pts</small>
                  </header>
                  <p>“{tm.motto}”</p>
                  <small>{s?.members ?? 0} players</small>
                  {mine ? (
                    <b>✔ Your team ({teams?.mine?.points.toLocaleString()} pts from you)</b>
                  ) : !teams?.mine && teams?.event.active ? (
                    <button
                      className="ability-btn"
                      onClick={() =>
                        ctl.current
                          ?.joinTeam(tm.id)
                          .then((m) => setNote({ ok: true, text: m }))
                          .catch((e) => setNote({ ok: false, text: e instanceof Error ? e.message : 'Couldn’t join.' }))
                      }
                    >
                      Join {tm.name}
                    </button>
                  ) : null}
                </article>
              );
            })}
          </div>
          {teams && teams.top.length > 0 && (
            <>
              <h3>Top players</h3>
              <ol>
                {teams.top.map((p, i) => (
                  <li key={i}>
                    {TEAM_BY_ID.get(p.team as never)?.icon} <b>{p.name}</b>: {p.points.toLocaleString()}
                  </li>
                ))}
              </ol>
            </>
          )}
        </div>
      )}
      {panel === 'visitors' && (
        <div className="world-panel">
          <div className="world-panel-head">
            <h2>📜 {visitors?.sign || 'Guestbook'}</h2>
            <small>{visitors ? `${visitors.count} player${visitors.count === 1 ? '' : 's'} have been here` : 'Reading the guestbook…'}</small>
            <button className="ability-btn story-skip" onClick={() => setPanel(null)}>
              ✕ Close
            </button>
          </div>
          {visitors && visitors.ready === false && <p className="event-error">Guestbooks aren’t set up yet: the site owner has to run the new SQL.</p>}
          <ul className="world-visitors">
            {(visitors?.visitors ?? []).map((v, i) => (
              <li key={i} className={v.me ? 'mine' : ''}>
                <b>{v.name}</b> <small>{new Date(v.at).toLocaleString()}</small>
              </li>
            ))}
          </ul>
        </div>
      )}
      {panel === 'talk' && talk && (
        <div className="world-panel world-talk">
          <div className="world-panel-head">
            <h2>
              {talk.icon} {talk.name}
            </h2>
            <small>{talk.title}</small>
            <button className="ability-btn story-skip" onClick={() => setPanel(null)}>
              ✕ Goodbye
            </button>
          </div>
          {talkNote && <p className="world-talk-line">“{talkNote}”</p>}
          <div className="world-talk-options">
            {(() => {
              const go = (what: string, extra?: Record<string, unknown>) =>
                ctl.current
                  ?.talkDo(talk, what, extra)
                  .then((m) => m && setTalkNote(m))
                  .catch((e) => setTalkNote(e instanceof Error ? e.message : 'Hmm?'));
              const day = dayOf(Date.now());
              const job = talk.role === 'master' ? null : jobFor(talk, day);
              const taken = prog.quests[talk.id];
              const doneToday = prog.questsDone.includes(`${talk.id}:${day}`);
              const foods = talk.role === 'master' ? [] : FOODS_BY_ROLE[talk.role] ?? [];
              return (
                <>
                  <button className="ability-btn story-skip" onClick={() => go('chat')}>
                    💬 What’s new?
                  </button>
                  {job && !doneToday && (!taken || taken.day !== day) && (
                    <button className="ability-btn" disabled={!me} onClick={() => go('jobTake')}>
                      📋 Any work? (beat {job.need} × {MONSTER_BY_ID.get(job.monster)?.name}: 🪙{job.coins}, {job.xp} XP)
                    </button>
                  )}
                  {job && taken && taken.day === day && !doneToday && (
                    <button className="ability-btn" disabled={!me} onClick={() => go('jobClaim')}>
                      ✅ I’ve done it! ({Math.max(0, Math.min(taken.need, (prog.kills[taken.monster] ?? 0) - taken.base))}/{taken.need})
                    </button>
                  )}
                  {doneToday && <small>✔ You’ve done their job today.</small>}
                  {foods.map((id) => (
                    <button key={id} className="ability-btn story-skip" disabled={!me || prog.coins < FOODS[id].price} onClick={() => go('food', { food: id })}>
                      {FOODS[id].icon} Buy {FOODS[id].name} (🪙{FOODS[id].price}): {FOODS[id].blurb}
                    </button>
                  ))}
                  {talk.role !== 'master' && SPAR_ROLES.includes(talk.role) && (
                    <button className="ability-btn" disabled={!me || prog.coins < SPAR_PRICE} onClick={() => go('spar')}>
                      ⚔ Find me a fighter to duel (🪙{SPAR_PRICE})
                    </button>
                  )}
                  {['explorer', 'scholar', 'hermit', 'traveller', 'elder', 'master'].includes(talk.role) && (
                    <button className="ability-btn story-skip" onClick={() => go('secret')}>
                      🗝 Know any secrets?
                    </button>
                  )}
                  {['sailor', 'fisher', 'guard', 'traveller', 'explorer', 'merchant'].includes(talk.role) && (
                    <button className="ability-btn story-skip" onClick={() => go('directions')}>
                      🧭 Where should I go?
                    </button>
                  )}
                  {(talk.role === 'bard' || talk.role === 'dancer') && (
                    <button className="ability-btn story-skip" onClick={() => go('song')}>
                      🎻 Play me a song
                    </button>
                  )}
                  {(() => {
                    const svc = serviceOf(talk);
                    if (!svc) return null;
                    if (prog.served.includes(serviceKey(talk.id, day))) return <small>✔ {talk.name.split(' ')[0]} already helped you today.</small>;
                    return (
                      <button className="ability-btn" disabled={!me || prog.coins < svc.price} onClick={() => go('service')}>
                        {svc.label}
                      </button>
                    );
                  })()}
                  <button className="ability-btn story-skip" onClick={() => go('about')}>
                    🙂 Tell me about yourself
                  </button>
                  <button className="ability-btn story-skip" onClick={() => go('island')}>
                    🏝 What’s special about this island?
                  </button>
                  <button className="ability-btn story-skip" onClick={() => go('rumour')}>
                    👂 Heard any rumours?
                  </button>
                  <button className="ability-btn story-skip" onClick={() => go('joke')}>
                    😄 Tell me a joke
                  </button>
                  <button className="ability-btn story-skip" onClick={() => go('favourite')}>
                    ❤️ What do you love most?
                  </button>
                </>
              );
            })()}
          </div>
        </div>
      )}
      {panel === 'admin' && prog.tier && (
        <div className="world-panel">
          <div className="world-panel-head">
            <h2>👑 Island admin</h2>
            <small>{adminData ? `You are ${adminData.tier}` : 'Loading…'}</small>
            <button className="ability-btn story-skip" onClick={() => setPanel(null)}>
              ✕ Close
            </button>
          </div>
          {note && <p className={note.ok ? 'event-ok' : 'event-error'}>{note.text}</p>}
          {(() => {
            const doIt = (body: Record<string, unknown>) =>
              ctl.current
                ?.admin(body)
                .then((m) => {
                  setNote({ ok: true, text: m });
                  return fetch('/api/world/admin', { cache: 'no-store' })
                    .then((r) => r.json())
                    .then((d) => setAdminData(d));
                })
                .catch((e) => setNote({ ok: false, text: e instanceof Error ? e.message : 'That didn’t work.' }));
            const co = atLeast(prog.tier, 'co');
            return (
              <>
                <h3>Who can play on the island</h3>
                <p className="gacha-fine">Admins can always play. Let other players in by username or #ID.</p>
                <p>
                  <input value={adminWho} onChange={(e) => setAdminWho(e.target.value)} placeholder="username or #ID" maxLength={40} aria-label="Player" />{' '}
                  <button className="ability-btn" disabled={!adminWho.trim()} onClick={() => doIt({ action: 'grant', player: adminWho })}>
                    Let in
                  </button>{' '}
                  <button className="ability-btn story-skip" disabled={!adminWho.trim()} onClick={() => doIt({ action: 'revoke', player: adminWho })}>
                    Take off
                  </button>
                </p>
                {adminData && !adminData.ready && <p className="event-error">The access list needs the new SQL (world_access).</p>}
                <ul className="world-visitors">
                  {(adminData?.access ?? []).map((a) => (
                    <li key={a.id}>
                      <b>{a.name}</b>{' '}
                      <button className="world-chat-del" onClick={() => doIt({ action: 'revoke', player: a.id })} aria-label={`Take ${a.name} off`}>
                        ✕
                      </button>
                    </li>
                  ))}
                </ul>
                {co && (
                  <>
                    <h3>Teleport</h3>
                    <p>
                      <button className="ability-btn" onClick={() => doIt({ action: 'teleport', target: 'me', to: { secret: true } })}>
                        ✨ Take me to the Secret Isle
                      </button>{' '}
                      <select
                        defaultValue=""
                        onChange={(e) => {
                          if (e.target.value) doIt({ action: 'teleport', target: 'me', to: { island: e.target.value } });
                          e.target.value = '';
                        }}
                        aria-label="Teleport me to an island"
                      >
                        <option value="">Teleport me to an island…</option>
                        {TELEPORT_ISLANDS.map((i) => (
                          <option key={i.id} value={i.id}>
                            {i.name}
                          </option>
                        ))}
                      </select>
                    </p>
                    <ul className="world-visitors">
                      {(adminData?.online ?? []).map((p) => (
                        <li key={p.id}>
                          <b>{p.name}</b> <small>({p.x}, {p.z})</small>{' '}
                          {p.id !== meId && (
                            <>
                              <button className="ability-btn story-skip" onClick={() => doIt({ action: 'teleport', target: 'me', to: { player: p.id } })}>
                                Go to them
                              </button>{' '}
                              <button className="ability-btn story-skip" onClick={() => doIt({ action: 'teleport', target: p.id, to: { player: meId } })}>
                                Bring them here
                              </button>{' '}
                              <select
                                defaultValue=""
                                onChange={(e) => {
                                  if (e.target.value) doIt({ action: 'teleport', target: p.id, to: { island: e.target.value } });
                                  e.target.value = '';
                                }}
                                aria-label={`Send ${p.name} to an island`}
                              >
                                <option value="">Send them to an island…</option>
                                {TELEPORT_ISLANDS.map((i) => (
                                  <option key={i.id} value={i.id}>
                                    {i.name}
                                  </option>
                                ))}
                              </select>{' '}
                              <button className="ability-btn story-skip" onClick={() => doIt({ action: 'pass', target: p.id })}>
                                Give a Secret Isle pass
                              </button>
                            </>
                          )}
                        </li>
                      ))}
                      {(adminData?.online ?? []).length === 0 && <li className="gacha-fine">Nobody else is on the island right now.</li>}
                    </ul>
                    <h3>A one-time Secret Isle pass</h3>
                    <p>
                      <button className="ability-btn" onClick={() => doIt({ action: 'pass', target: 'me' })}>
                        ✨ Give myself a pass
                      </button>{' '}
                      <button className="ability-btn story-skip" disabled={!adminWho.trim()} onClick={() => doIt({ action: 'pass', target: adminWho })}>
                        Give {adminWho.trim() || 'the player above'} a pass
                      </button>
                    </p>
                    <h3>Give myself island currencies</h3>
                    <p>
                      🪙 <input type="number" min={0} value={adminGive.coins} onChange={(e) => setAdminGive({ ...adminGive, coins: Number(e.target.value) })} aria-label="Coins" style={{ width: '7rem' }} /> 💠{' '}
                      <input type="number" min={0} value={adminGive.crystals} onChange={(e) => setAdminGive({ ...adminGive, crystals: Number(e.target.value) })} aria-label="Mastery Crystals" style={{ width: '6rem' }} />{' '}
                      <button className="ability-btn" onClick={() => doIt({ action: 'give', coins: adminGive.coins, crystals: adminGive.crystals })}>
                        Give
                      </button>
                    </p>
                    <h3>Teams Battle</h3>
                    <p>
                      Season {adminData?.event.season ?? 1}{' '}
                      <button className="ability-btn story-skip" onClick={() => doIt({ action: 'season' })}>
                        Start a new season (scores reset, everyone picks again)
                      </button>
                    </p>
                  </>
                )}
              </>
            );
          })()}
        </div>
      )}
      {panel === 'map' && state && <WorldMap seen={state.seen} me={state} others={state.others} house={state.house} mode="map" secret={prog.relics.length >= RELICS.length} onClose={() => setPanel(null)} />}
      {panel === 'warp' && (
        <div className="world-panel">
          <div className="world-panel-head">
            <h2>🌀 Warp Crystal: where to?</h2>
            <small>You can warp to any town you’ve found, or your house. Each warp uses one charge.</small>
            <button className="ability-btn story-skip" onClick={() => setPanel(null)}>
              ✕ Close
            </button>
          </div>
          <div className="world-cards">
            {(() => {
              const s = ctl.current?.state();
              const found = s ? TOWNS.filter((t) => isSeen(s.seen, cellOf(t.x, t.z))) : [];
              return (
                <>
                  {s?.house && (
                    <button className="ability-btn" onClick={() => ctl.current?.warp('house')}>
                      🏠 My house
                    </button>
                  )}
                  {found.map((t) => (
                    <button key={t.id} className="ability-btn story-skip" onClick={() => ctl.current?.warp(t.id)}>
                      🏘 {t.name} <small>({Math.round(Math.hypot(t.x - s!.x, t.z - s!.z))} m)</small>
                    </button>
                  ))}
                  {found.length === 0 && !s?.house && <p>You haven’t found any towns yet.</p>}
                </>
              );
            })()}
          </div>
        </div>
      )}
      {panel === 'monsters' && <MonsterBook kills={prog.kills} onClose={() => setPanel(null)} />}
      {panel === 'items' && <ItemBook catalog={catalog.length ? catalog : ITEMS.map((i) => ({ id: i.id, owners: 0, cap: i.cap }))} mine={prog.owned} onClose={() => setPanel(null)} />}
      {panel === 'avatar' && <AvatarCreator initial={prog.look} onSave={async (look) => (ctl.current ? ctl.current.saveLook(look) : 'Not saved.')} onClose={() => setPanel(null)} />}

      {panel === 'hero' && (
        <div className="world-panel">
          <div className="world-panel-head">
            <h2>
              📈 {CHARACTERS.find((c) => c.id === heroId)?.name}: level {level}
            </h2>
            <small>
              🪙{prog.coins.toLocaleString()} · 💠{prog.crystals} Mastery Crystals
            </small>
            <button className="ability-btn story-skip" onClick={() => setPanel(null)}>
              ✕ Close
            </button>
          </div>
          {note && <p className={note.ok ? 'event-ok' : 'event-error'}>{note.text}</p>}
          <h3>
            Stat points{' '}
            <small>
              ({POINTS_PER_LEVEL} every level · {free} to spend)
            </small>
          </h3>
          <div className="world-stats">
            {STATS.map((s) => (
              <div key={s.id}>
                <b>
                  {s.icon} {s.name}: {statDraft[s.id]}
                </b>
                <small>{s.blurb}</small>
                <span>
                  <button disabled={statDraft[s.id] <= 0} onClick={() => setStatDraft({ ...statDraft, [s.id]: statDraft[s.id] - 1 })} aria-label={`Less ${s.name}`}>
                    −
                  </button>
                  <button disabled={free <= 0} onClick={() => setStatDraft({ ...statDraft, [s.id]: statDraft[s.id] + 1 })} aria-label={`More ${s.name}`}>
                    +
                  </button>
                </span>
              </div>
            ))}
          </div>
          <p>
            <button className="ability-btn" disabled={!me} onClick={() => run({ action: 'stats', stats: statDraft })}>
              Save points
            </button>{' '}
            <small className="gacha-fine">Adding points is free; taking any back costs 💠2.</small>
          </p>
          <h3>
            ✦ Proficiency: {PROFICIENCY_ICON[mLevel]} {PROFICIENCY[mLevel]} <small>(rank {mLevel}/10 · +{4 * mLevel}% damage)</small>
          </h3>
          <div className="world-bar prof" title="Proficiency">
            <i style={{ width: `${mLevel >= 10 ? 100 : Math.min(100, ((mastery - MASTERY_LEVELS[mLevel]) / (MASTERY_LEVELS[mLevel + 1] - MASTERY_LEVELS[mLevel])) * 100)}%` }} />
            <span>{mLevel >= 10 ? `${mastery.toLocaleString()} ✦ · top rank` : `${mastery.toLocaleString()} / ${MASTERY_LEVELS[mLevel + 1].toLocaleString()} ✦ to ${PROFICIENCY[mLevel + 1]}`}</span>
          </div>
          <p className="gacha-fine">
            Each hero has its own proficiency, earned by beating things with that hero: every monster (+{PROFICIENCY_FOR.kill(10)} for a level 10 one, more for tougher ones), each new kind for your monster book (+{PROFICIENCY_FOR.firstOfKind}), the Warden (+{PROFICIENCY_FOR.warden.toLocaleString()}), bounties (twice their XP), relics (+{PROFICIENCY_FOR.relic}), the Secret Isle (+{PROFICIENCY_FOR.secret.toLocaleString()}) and hits on players in PvP (+{PROFICIENCY_FOR.pvpHit}). All your XP counts too. Every rank adds 4% damage and pays 💠 Mastery Crystals, for new attack styles or changing your island hero (💠{SWITCH_COST}).
          </p>
          <div className="world-cards">
            {ARTS.map((a) => {
              const has = (prog.arts[heroId] ?? []).includes(a.id);
              return (
                <article key={a.id} className={`world-card${has || mLevel >= a.needs ? '' : ' unknown'}`}>
                  <header style={{ background: has ? '#4ade80' : '#c4b5fd' }}>
                    <b>
                      {a.icon} {a.name}
                    </b>
                    <small>{PROFICIENCY[a.needs]}</small>
                  </header>
                  <p>{a.blurb}</p>
                  {has ? (
                    <small>✔ Learned</small>
                  ) : (
                    <button className="ability-btn" disabled={!me || mLevel < a.needs || prog.crystals < a.cost} onClick={() => run({ action: 'art', hero: heroId, art: a.id as ArtId })}>
                      Learn 💠{a.cost}
                    </button>
                  )}
                </article>
              );
            })}
          </div>
          {prog.secretPasses > 0 && (
            <p>
              <button className="ability-btn" onClick={() => ctl.current?.usePass()}>
                ✨ Use a Secret Isle pass ({prog.secretPasses} left)
              </button>
            </p>
          )}
          <h3>Secret quest</h3>
          <p className="gacha-fine">
            {prog.secretDone
              ? '✨ You’ve claimed the Secret Isle.'
              : prog.relics.length >= RELICS.length
                ? '✨ The mist has lifted. Reach the shrine on the Secret Isle (it’s on your map now). Its guardian won’t make it easy.'
                : `Three relics are hidden on three islands, and they only glow when you’re close. Found: ${prog.relics.length}/${RELICS.length}. People say one lies in the ash, one in the ice and one in the mist…`}
          </p>
        </div>
      )}

      {panel === 'npc' && npc && (
        <div className="world-panel">
          <div className="world-panel-head">
            <h2>
              {NPC_INFO[npc.kind].icon} {npc.name}
            </h2>
            <small>
              🪙{prog.coins.toLocaleString()} · 💠{prog.crystals}
            </small>
            <button className="ability-btn story-skip" onClick={() => setPanel(null)}>
              ✕ Close
            </button>
          </div>
          <p>“{NPC_INFO[npc.kind].line}”</p>
          {note && <p className={note.ok ? 'event-ok' : 'event-error'}>{note.text}</p>}
          {npc.kind === 'shop' && (
            <div className="world-cards">
              {SHOP_WARES.map((w) => (
                <article key={w.id} className="world-card">
                  <header style={{ background: '#fbbf24' }}>
                    <b>
                      {w.icon} {w.name}
                    </b>
                    <small>🪙{w.price}</small>
                  </header>
                  <p>{w.blurb}</p>
                  <small>You carry {prog.inv[w.id] ?? 0}</small>
                  <button className="ability-btn" disabled={!me || prog.coins < w.price} onClick={() => run({ action: 'buy', ware: w.id })}>
                    Buy
                  </button>
                </article>
              ))}
            </div>
          )}
          {(npc.kind === 'navigator' || npc.kind === 'harbor') && boat && (
            <>
              <p>The only warp is a rare Warp Crystal card, and it only takes you to towns you’ve found. Otherwise swim (slowly), fly while your stamina lasts (jump, then jump again in the air), or sail.</p>
              <article className="world-card">
                <header style={{ background: '#7dd3fc' }}>
                  <b>⛵ {boat.name}</b>
                  <small>🪙{boat.price.toLocaleString()}</small>
                </header>
                <p>{boat.blurb}</p>
                <small>{(prog.inv.boat ?? 0) > 0 ? 'You have one ready. Wade into the sea and tap ⛵.' : 'One voyage only. Yes, it really costs that much.'}</small>
                <button className="ability-btn" disabled={!me || (prog.inv.boat ?? 0) > 0 || prog.coins < boat.price} onClick={() => run({ action: 'buy', ware: 'boat' })}>
                  Buy the boat
                </button>
              </article>
              <p>
                <button className="ability-btn story-skip" onClick={() => setPanel('map')}>
                  🗺 Look at the map
                </button>
              </p>
            </>
          )}
          {npc.kind === 'sky' && (() => {
            const lv = flightLevel(prog.flight.xp);
            const style = flightFor(heroId, prog.flight.xp, prog.stats.agility ?? 0);
            const next = lv < MAX_FLIGHT ? flightFor(heroId, FLIGHT_LEVELS[lv + 1], prog.stats.agility ?? 0) : null;
            return (
              <div>
                <p>
                  Your hero flies with <b>{style.icon} {style.name}</b>. Flight skill <b>{lv}/{MAX_FLIGHT}</b>: {Math.round(style.stamina)} stamina, {Math.round(style.speed)} speed.
                </p>
                <div className="world-bar prof" title="Flight skill">
                  <i style={{ width: `${lv >= MAX_FLIGHT ? 100 : Math.min(100, ((prog.flight.xp - FLIGHT_LEVELS[lv]) / (FLIGHT_LEVELS[lv + 1] - FLIGHT_LEVELS[lv])) * 100)}%` }} />
                  <span>{lv >= MAX_FLIGHT ? 'Top level' : `${Math.floor(prog.flight.xp)} / ${FLIGHT_LEVELS[lv + 1]} seconds of flying to level ${lv + 1}`}</span>
                </div>
                <p className="gacha-fine">The skill grows by itself as you fly. Or train here to go up a level straight away.</p>
                {next ? (
                  <button className="ability-btn" disabled={!me || prog.coins < trainCost(lv)} onClick={() => run({ action: 'train' })}>
                    🪽 Train to level {lv + 1} for 🪙{trainCost(lv).toLocaleString()} (stamina {Math.round(style.stamina)} → {Math.round(next.stamina)})
                  </button>
                ) : (
                  <b>You’ve mastered flight.</b>
                )}
              </div>
            );
          })()}
          {npc.kind === 'smith' && (
            <p>
              Your strikes are at +{prog.smith} (each +1 is 6% more damage, up to +{MAX_SMITH}).{' '}
              {prog.smith < MAX_SMITH ? (
                <button className="ability-btn" disabled={!me || prog.coins < smithCost(prog.smith)} onClick={() => run({ action: 'smith' })}>
                  ⚒️ Upgrade for 🪙{smithCost(prog.smith).toLocaleString()}
                </button>
              ) : (
                <b>Fully upgraded.</b>
              )}
            </p>
          )}
          {npc.kind === 'bounty' && bounty && (
            <>
              <p>
                Today’s bounty: defeat{' '}
                <b>
                  {bounty.need} × {MONSTER_BY_ID.get(bounty.monster)?.name}
                </b>{' '}
                for 🪙{bounty.coins}, 💠{bounty.crystals} and {bounty.xp} XP.
              </p>
              {prog.bountyDone.includes(`${npc.town}:${bounty.day}`) ? (
                <p>✔ You’ve done today’s bounty here. Come back tomorrow.</p>
              ) : prog.bounty?.town === npc.town && prog.bounty.day === bounty.day && myBounty ? (
                <p>
                  Progress: {Math.max(0, Math.min(myBounty.need, (prog.kills[myBounty.monster] ?? 0) - prog.bounty.base))}/{myBounty.need}{' '}
                  <button className="ability-btn" disabled={!me} onClick={() => run({ action: 'bountyClaim' })}>
                    Claim the reward
                  </button>
                </p>
              ) : (
                <button className="ability-btn" disabled={!me} onClick={() => run({ action: 'bountyTake', town: npc.town })}>
                  Take the bounty
                </button>
              )}
              <p className="gacha-fine">Kills save every few seconds, so wait a moment before claiming.</p>
            </>
          )}
          {npc.kind === 'guide' && (
            <ul>
              <li>Every monster lives in a habitat: burrows, nests, dens, webs, ponds, hives, ruins, ice caves, lava vents and old groves. Find the habitat and you’ll find the group.</li>
              <li>The landmarks (pyramid, temple, giant trees, lighthouse) can be climbed. Jump from step to step. Each landmark has a master: meet them all for rewards.</li>
              <li>Five raid bosses live on the big islands. Everyone fights the same boss, so bring friends. Everyone who helps shares the reward.</li>
              <li>Every {KILLS_PER_POINT} monsters you beat gives you a stat point. The Sky Trainer can make your flying last longer.</li>
              <li>Each level gives you {POINTS_PER_LEVEL} stat points (📈). Mastery with a hero earns 💠 crystals for new attack styles.</li>
              <li>Swim, fly (jump twice) or buy a Navigator’s boat. The only warp is a rare 🌀 Warp Crystal card, and only to towns you’ve found. Islands far out are tougher.</li>
              <li>Item cards lie on the islands and move every few minutes. Each card has a few uses, then it goes back out into the world.</li>
              <li>Some say three relics hide on three islands, and a fourth island hides in the mist…</li>
            </ul>
          )}
          {npc.kind === 'cards' && (
            <p>
              <button
                className="ability-btn"
                onClick={() => {
                  setPanel('items');
                  void refreshCatalog();
                }}
              >
                🎴 Item cards
              </button>{' '}
              <button className="ability-btn" onClick={() => setPanel('monsters')}>
                📖 Monster book
              </button>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
