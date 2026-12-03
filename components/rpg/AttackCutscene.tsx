'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { CHARACTERS, getCharacterLook, getSpriteCanvas } from './pixelArt';
import { GRAPHIC_HEROES } from './spectacle';
import { getSignatureWeapon } from './weapons';
import { projectTesseract } from './DimensionCutscene';

// The seven graphic characters each have a short cinematic for their special attack, drawn live in 3D like Avcooon's
// Dimension. The enemies you're about to hit are in the scene: they take the damage during the animation, flash,
// and the ones that don't survive break apart and vanish. The game applies the real damage right after.
//   full: the first special in each level. The game waits, and a tap skips it.
//   short: later ones, a quick version over the live game.

export interface CutsceneEnemy {
  x: number; // 0 to 1 across the map
  y: number; // 0 to 1 down the map
  hp: number;
}
export const FULL_MS = 3600;
export const SHORT_MS = 1500;

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const ease = (k: number) => k * k * (3 - 2 * k);
const span = (k: number, a: number, b: number) => ease(clamp((k - a) / (b - a)));
const lin = (k: number, a: number, b: number) => clamp((k - a) / (b - a));
const noise = (n: number) => {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
};

function glowTexture(inner: string, outer: string): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  if (g) {
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, inner);
    grad.addColorStop(0.4, outer);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(c);
}

function textSprite(text: string, color: string) {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 64;
  const g = c.getContext('2d');
  if (g) {
    g.font = 'bold 44px sans-serif';
    g.textAlign = 'center';
    g.lineWidth = 7;
    g.strokeStyle = '#020617';
    g.fillStyle = color;
    g.strokeText(text, 80, 46);
    g.fillText(text, 80, 46);
  }
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false }));
  sprite.scale.set(3.6, 1.45, 1);
  sprite.renderOrder = 10;
  return sprite;
}

interface EnemyRig {
  group: THREE.Group;
  body: THREE.Mesh;
  base: THREE.Vector3;
  hitAt: number; // when in the cinematic (0 to 1) the damage lands
  dies: boolean;
  number: THREE.Sprite;
  bits: THREE.Mesh[];
  angle: number;
}

export interface Built {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  update: (k: number) => void;
  title: string;
  word: string;
  color: string;
  dispose: () => void;
}

export function buildCutscene(heroId: string, enemies: CutsceneEnemy[], damage: number, compact: boolean): Built {
  const theme = GRAPHIC_HEROES[heroId] ?? GRAPHIC_HEROES.avcooon;
  const style = theme.style;
  const color = new THREE.Color(theme.color);
  const glow = new THREE.Color(theme.glow);
  const scene = new THREE.Scene();
  const backdrops: Record<string, string> = { dimension: '#02030a', code: '#020a06', shockwave: '#1a0b05', storm: '#0b1220', arcade: '#10062a', void: '#020006', cyber: '#030a1a' };
  if (!compact) {
    scene.background = new THREE.Color(backdrops[style] ?? '#02030a');
    scene.fog = new THREE.Fog(backdrops[style] ?? '#02030a', 22, 60);
  }
  const camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 120);
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(o: T) => (disposables.push(o), o);
  scene.add(new THREE.AmbientLight('#ffffff', 0.7));
  const sun = new THREE.DirectionalLight(theme.color, 1.2);
  sun.position.set(4, 12, 8);
  scene.add(sun);

  // the ground and the hero
  if (!compact) {
    const floor = new THREE.Mesh(track(new THREE.CircleGeometry(40, 48)), track(new THREE.MeshStandardMaterial({ color: '#0b1020', roughness: 0.9 })));
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);
    const grid = new THREE.GridHelper(80, 40, theme.color, theme.glow);
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.35;
    grid.position.y = 0.02;
    scene.add(grid);
  }
  const hero = CHARACTERS.find((c) => c.id === heroId) ?? CHARACTERS[0];
  const look = getCharacterLook(hero, heroId === 'avcooon' ? 'original' : 'human');
  const spriteTex = track(new THREE.CanvasTexture(getSpriteCanvas(`cut:${heroId}`, look.sprite, look.palette, 12)));
  spriteTex.magFilter = THREE.NearestFilter;
  spriteTex.minFilter = THREE.NearestFilter;
  spriteTex.colorSpace = THREE.SRGBColorSpace;
  const heroSprite = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: spriteTex, transparent: true })));
  heroSprite.position.set(0, 2.2, 6);
  heroSprite.scale.setScalar(4.4);
  heroSprite.renderOrder = 5;
  scene.add(heroSprite);
  const aura = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: track(glowTexture('#ffffffcc', theme.color + '66')), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
  aura.position.copy(heroSprite.position);
  scene.add(aura);

  // the enemies about to be hit
  const bitGeo = track(new THREE.BoxGeometry(0.3, 0.3, 0.3));
  const shown = enemies.slice(0, 14);
  const rigs: EnemyRig[] = shown.map((e, i) => {
    const group = new THREE.Group();
    const mat = track(new THREE.MeshStandardMaterial({ color: '#f472b6', roughness: 0.6, emissive: '#000000' }));
    const body = new THREE.Mesh(track(new THREE.BoxGeometry(1.5, 1.8, 1.2)), mat);
    body.position.y = 0.9;
    group.add(body);
    for (const side of [-0.32, 0.32]) {
      const eye = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.28, 0.1)), track(new THREE.MeshBasicMaterial({ color: '#fff' })));
      eye.position.set(side, 1.2, 0.62);
      group.add(eye);
    }
    const base = new THREE.Vector3((e.x - 0.5) * 22, 0, (e.y - 0.5) * 13 - 3);
    group.position.copy(base);
    scene.add(group);
    const number = textSprite(String(damage), theme.color);
    number.visible = false;
    scene.add(number);
    const bits = Array.from({ length: 12 }, (_, b) => {
      const m = new THREE.Mesh(bitGeo, track(new THREE.MeshBasicMaterial({ color: b % 3 ? theme.color : theme.glow, transparent: true })));
      m.visible = false;
      scene.add(m);
      return m;
    });
    return { group, body, base, hitAt: 0.5, dies: e.hp <= damage, number, bits, angle: i * 2.4 };
  });

  // timing: each theme decides when its attack reaches each enemy
  const hero0 = new THREE.Vector3(0, 0, 6);
  const order = [...rigs].sort((a, b) => a.base.distanceTo(hero0) - b.base.distanceTo(hero0));
  const IMPACT = 0.5;
  order.forEach((r, rank) => {
    if (style === 'shockwave') r.hitAt = 0.3 + Math.min(0.3, rank * 0.035);
    else if (style === 'storm') r.hitAt = 0.4 + Math.min(0.3, rank * 0.04);
    else if (style === 'arcade') r.hitAt = 0.38 + Math.min(0.3, rank * 0.045);
    else if (style === 'cyber') r.hitAt = 0.22 + lin(r.base.distanceTo(hero0), 0, 24) * 0.42;
    else if (style === 'code') r.hitAt = 0.44 + Math.min(0.2, rank * 0.02);
    else r.hitAt = IMPACT + Math.min(0.1, rank * 0.008);
  });

  // ----- the theme's own scenery -----
  const center = new THREE.Vector3(0, 4.2, -2);
  let themeUpdate: (k: number) => void = () => undefined;

  if (style === 'dimension') {
    const lineMat = (c: THREE.Color) => track(new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
    const cubes = [
      { scale: 8.5, speed: 1, mat: lineMat(color) },
      { scale: 5, speed: -1.7, mat: lineMat(glow) },
    ].map((spec) => {
      const geo = track(new THREE.BufferGeometry());
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(32 * 6), 3));
      const lines = new THREE.LineSegments(geo, spec.mat);
      lines.position.copy(center);
      scene.add(lines);
      return { ...spec, geo };
    });
    const EDGES: [number, number][] = [];
    for (let i = 0; i < 16; i++) for (const bit of [1, 2, 4, 8]) if (!(i & bit)) EDGES.push([i, i | bit]);
    const COUNT = 520;
    const starGeo = track(new THREE.BufferGeometry());
    starGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3));
    const stars = new THREE.Points(starGeo, track(new THREE.PointsMaterial({ color: theme.color, size: 0.2, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
    scene.add(stars);
    const rings = [0, 1, 2].map((i) => {
      const ring = new THREE.Mesh(track(new THREE.TorusGeometry(1, 0.05, 8, 80)), track(new THREE.MeshBasicMaterial({ color: i % 2 ? glow : color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
      ring.position.copy(center);
      scene.add(ring);
      return ring;
    });
    themeUpdate = (k) => {
      const open = span(k, 0.05, 0.4);
      const fold = span(k, IMPACT, 0.7);
      const burst = span(k, 0.82, 1);
      cubes.forEach((c) => {
        const size = c.scale * open * (1 - fold * 0.95) + burst * c.scale * 2.2;
        const pts = projectTesseract(k * 5.5 * c.speed + 0.6, size);
        const attr = c.geo.getAttribute('position') as THREE.BufferAttribute;
        EDGES.forEach(([a, b], i) => {
          attr.setXYZ(i * 2, ...pts[a]);
          attr.setXYZ(i * 2 + 1, ...pts[b]);
        });
        attr.needsUpdate = true;
        c.mat.opacity = 0.95 * (1 - burst);
      });
      const sp = starGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < COUNT; i++) {
        const a = noise(i) * Math.PI * 2 + k * (3 + noise(i * 3) * 5);
        const r = (2 + noise(i * 7) * 14) * (1 - span(k, 0.1, IMPACT + 0.1) * 0.92) + burst * 18;
        sp.setXYZ(i, center.x + Math.cos(a) * r, center.y + (noise(i * 11) - 0.5) * 9 * (1 - fold * 0.8), center.z + Math.sin(a) * r);
      }
      sp.needsUpdate = true;
      rings.forEach((ring, i) => {
        ring.rotation.set(Math.PI / 2 + Math.sin(k * 3 + i) * 0.6, k * 4 + i, 0);
        const wave = (k * 2.4 + i / 3) % 1;
        ring.scale.setScalar(burst > 0 ? 3 + burst * (14 + i * 6) : Math.max(0.1, (1 - wave) * 8 * open * (1 - fold) + 0.1));
        (ring.material as THREE.MeshBasicMaterial).opacity = burst > 0 ? 1 - burst : wave * open;
      });
      // the enemies are dragged into the fold, then crushed
      rigs.forEach((r) => {
        const pull = span(k, 0.12, r.hitAt);
        r.group.position.set(r.base.x * (1 - pull * 0.8), r.base.y + pull * 2.2, r.base.z + (center.z - r.base.z) * pull * 0.8);
        r.group.rotation.y = pull * 8;
        r.group.scale.y = k > r.hitAt ? 1 - Math.min(0.8, (k - r.hitAt) * 8) : 1;
      });
    };
  } else if (style === 'code') {
    const N = 900;
    const rainGeo = track(new THREE.BufferGeometry());
    rainGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    const rain = new THREE.Points(rainGeo, track(new THREE.PointsMaterial({ color: theme.color, size: 0.22, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
    scene.add(rain);
    const boxes = rigs.map(() => {
      const m = new THREE.LineSegments(track(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1))), track(new THREE.LineBasicMaterial({ color: theme.glow, transparent: true })));
      m.visible = false;
      scene.add(m);
      return m;
    });
    const sparks = track(new THREE.PointsMaterial({ color: theme.glow, size: 0.3, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    themeUpdate = (k) => {
      const p = rainGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < N; i++) {
        const col = Math.floor(noise(i * 1.3) * 40);
        p.setXYZ(i, (col - 20) * 0.9, 16 - ((k * (6 + noise(col) * 8) * 4 + noise(i) * 16) % 16), -10 + noise(col * 5) * 16);
      }
      p.needsUpdate = true;
      sparks.opacity = 1 - k;
      rigs.forEach((r, i) => {
        const box = boxes[i];
        const t = lin(k, r.hitAt - 0.16, r.hitAt);
        box.visible = k > r.hitAt - 0.16 && k < r.hitAt + 0.18;
        box.position.set(r.base.x, 0.9, r.base.z);
        box.scale.setScalar(5.5 - t * 3.6 + (k > r.hitAt ? Math.sin((k - r.hitAt) * 90) * 0.2 : 0));
        (box.material as THREE.LineBasicMaterial).opacity = k > r.hitAt ? 1 - lin(k, r.hitAt, r.hitAt + 0.18) : 1;
        (r.body.material as THREE.MeshStandardMaterial).color.set(k > r.hitAt - 0.05 && Math.floor(k * 60) % 2 ? '#4ade80' : '#f472b6');
      });
    };
  } else if (style === 'shockwave') {
    const balls = Array.from({ length: 16 }, (_, i) => {
      const m = new THREE.Mesh(track(new THREE.SphereGeometry(0.45, 12, 10)), track(new THREE.MeshBasicMaterial({ color: i % 2 ? color : glow })));
      scene.add(m);
      return { m, a: (i * Math.PI * 2) / 16 };
    });
    const blasts = rigs.map(() => {
      const m = new THREE.Mesh(track(new THREE.SphereGeometry(1, 16, 12)), track(new THREE.MeshBasicMaterial({ color: theme.color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
      m.visible = false;
      scene.add(m);
      return m;
    });
    const wave = new THREE.Mesh(track(new THREE.RingGeometry(0.9, 1, 48)), track(new THREE.MeshBasicMaterial({ color: theme.glow, transparent: true, side: THREE.DoubleSide, depthWrite: false })));
    wave.rotation.x = -Math.PI / 2;
    wave.position.set(0, 0.05, 6);
    scene.add(wave);
    themeUpdate = (k) => {
      const fly = span(k, 0.08, 0.62);
      balls.forEach((b) => {
        b.m.position.set(Math.cos(b.a) * 17 * fly, 1.2 + Math.sin(fly * Math.PI) * 1.2, 6 + Math.sin(b.a) * 17 * fly);
        b.m.visible = k > 0.08 && k < 0.66;
        b.m.scale.setScalar(1 + Math.sin(k * 40 + b.a) * 0.15);
      });
      wave.scale.setScalar(Math.max(0.1, fly * 20));
      (wave.material as THREE.MeshBasicMaterial).opacity = 1 - fly;
      rigs.forEach((r, i) => {
        const t = lin(k, r.hitAt, r.hitAt + 0.16);
        blasts[i].visible = k >= r.hitAt && t < 1;
        blasts[i].position.set(r.base.x, 1, r.base.z);
        blasts[i].scale.setScalar(0.6 + t * 3.6);
        (blasts[i].material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - t);
      });
    };
  } else if (style === 'storm') {
    const cloudMat = track(new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 1, emissive: '#1e293b' }));
    const clouds = Array.from({ length: 16 }, (_, i) => {
      const m = new THREE.Mesh(track(new THREE.SphereGeometry(2 + noise(i) * 2, 10, 8)), cloudMat);
      m.position.set((noise(i * 3) - 0.5) * 30, 11 + noise(i * 5) * 2, (noise(i * 7) - 0.5) * 18 - 3);
      scene.add(m);
      return m;
    });
    const N = 500;
    const dropGeo = track(new THREE.BufferGeometry());
    dropGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    scene.add(new THREE.Points(dropGeo, track(new THREE.PointsMaterial({ color: '#bae6fd', size: 0.14, transparent: true }))));
    const bolts = rigs.map(() => {
      const geo = track(new THREE.BufferGeometry());
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9 * 3), 3));
      const line = new THREE.Line(geo, track(new THREE.LineBasicMaterial({ color: '#ffffff', linewidth: 3 })));
      line.visible = false;
      scene.add(line);
      return { line, geo };
    });
    const bolt = new THREE.PointLight('#e0f2fe', 0, 60);
    bolt.position.set(0, 9, -2);
    scene.add(bolt);
    themeUpdate = (k) => {
      const darkness = span(k, 0, 0.3);
      clouds.forEach((c, i) => ((c.position.x += Math.sin(k * 4 + i) * 0.004), c.scale.setScalar(0.4 + darkness * 0.9)));
      cloudMat.emissive.set(k > 0.4 && Math.floor(k * 40) % 3 === 0 ? '#e0f2fe' : '#1e293b');
      const dp = dropGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < N; i++) dp.setXYZ(i, (noise(i) - 0.5) * 36, 12 - ((k * 30 + noise(i * 3) * 12) % 12), (noise(i * 7) - 0.5) * 20 - 3);
      dp.needsUpdate = true;
      let flashing = 0;
      rigs.forEach((r, i) => {
        const t = lin(k, r.hitAt, r.hitAt + 0.12);
        const on = k >= r.hitAt && t < 1;
        bolts[i].line.visible = on;
        if (on) {
          flashing++;
          const a = bolts[i].geo.getAttribute('position') as THREE.BufferAttribute;
          for (let j = 0; j < 9; j++) {
            const f = j / 8;
            a.setXYZ(j, r.base.x + (j && j < 8 ? (noise(j + Math.floor(k * 90) + i) - 0.5) * 2.4 : 0), 12 * (1 - f) + 1.8 * f, r.base.z + (j && j < 8 ? (noise(j * 2 + i) - 0.5) * 1.2 : 0));
          }
          a.needsUpdate = true;
        }
      });
      bolt.intensity = flashing ? 6 + flashing : 0;
      if (scene.background) (scene.background as THREE.Color).set(flashing ? '#4b5d7a' : backdrops.storm);
    };
  } else if (style === 'arcade') {
    const confetti = new THREE.InstancedMesh(track(new THREE.BoxGeometry(0.4, 0.4, 0.4)), track(new THREE.MeshBasicMaterial({ color: '#ffffff' })), 160);
    const hues = Array.from({ length: 160 }, (_, i) => new THREE.Color().setHSL((i * 37) % 360 / 360, 0.9, 0.6));
    hues.forEach((c, i) => confetti.setColorAt(i, c));
    scene.add(confetti);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    themeUpdate = (k) => {
      for (let i = 0; i < 160; i++) {
        const t = lin(k, 0.12 + noise(i) * 0.25, 0.95);
        const ang = noise(i * 3) * Math.PI * 2;
        const v = 5 + noise(i * 5) * 12;
        e.set(t * 9, t * 7, 0);
        q.setFromEuler(e);
        m4.compose(new THREE.Vector3(Math.cos(ang) * v * t, 1.5 + 11 * t - 14 * t * t + noise(i * 9) * 2, 6 + Math.sin(ang) * v * t * 0.6 - t * 8), q, new THREE.Vector3().setScalar(t > 0 ? 1 - t * 0.4 : 0));
        confetti.setMatrixAt(i, m4);
      }
      confetti.instanceMatrix.needsUpdate = true;
      rigs.forEach((r) => {
        r.group.position.y = r.base.y + (k > r.hitAt && !r.dies ? Math.abs(Math.sin((k - r.hitAt) * 30)) * 0.6 : 0);
      });
    };
  } else if (style === 'void') {
    const hole = new THREE.Mesh(track(new THREE.SphereGeometry(1, 28, 20)), track(new THREE.MeshBasicMaterial({ color: '#000000' })));
    hole.position.copy(center);
    scene.add(hole);
    const disc = new THREE.Mesh(track(new THREE.TorusGeometry(1, 0.22, 10, 72)), track(new THREE.MeshBasicMaterial({ color: theme.color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
    disc.position.copy(center);
    disc.rotation.x = Math.PI / 2.4;
    scene.add(disc);
    const disc2 = new THREE.Mesh(track(new THREE.TorusGeometry(1, 0.08, 8, 72)), track(new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
    disc2.position.copy(center);
    disc2.rotation.x = Math.PI / 2.4;
    scene.add(disc2);
    const N = 700;
    const starGeo = track(new THREE.BufferGeometry());
    starGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    scene.add(new THREE.Points(starGeo, track(new THREE.PointsMaterial({ color: '#ddd6fe', size: 0.16, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))));
    themeUpdate = (k) => {
      const grow = span(k, 0.05, 0.45);
      const collapse = span(k, 0.85, 1);
      hole.scale.setScalar(Math.max(0.01, (0.4 + grow * 2.6) * (1 - collapse)));
      disc.scale.setScalar(Math.max(0.01, (1 + grow * 6) * (1 - collapse)));
      disc2.scale.setScalar(Math.max(0.01, (1 + grow * 4.6) * (1 - collapse)));
      disc.rotation.z = k * 6;
      disc2.rotation.z = -k * 9;
      const sp = starGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < N; i++) {
        const a = noise(i) * Math.PI * 2 + k * 6 * (1.4 - noise(i * 3));
        const r = (3 + noise(i * 7) * 20) * (1 - span(k, 0.1, 0.9) * 0.95);
        sp.setXYZ(i, center.x + Math.cos(a) * r, center.y + (noise(i * 11) - 0.5) * 8 * (r / 20), center.z + Math.sin(a) * r);
      }
      sp.needsUpdate = true;
      // the enemies are pulled in and stretched towards it
      rigs.forEach((r, i) => {
        const pull = span(k, 0.2, r.hitAt + 0.14);
        const a = r.angle + pull * 7;
        const dist = (1 - pull) * Math.hypot(r.base.x - center.x, r.base.z - center.z);
        r.group.position.set(center.x + Math.cos(a) * dist, r.base.y + pull * (center.y - 1), center.z + Math.sin(a) * dist);
        r.group.scale.set(1 - pull * 0.6, 1 + pull * 1.5, 1 - pull * 0.6);
        void i;
      });
    };
  } else {
    // cyber
    const wave = new THREE.Mesh(track(new THREE.RingGeometry(0.93, 1, 64)), track(new THREE.MeshBasicMaterial({ color: theme.color, transparent: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })));
    wave.rotation.x = -Math.PI / 2;
    wave.position.set(0, 0.08, 6);
    scene.add(wave);
    const wave2 = new THREE.Mesh(track(new THREE.RingGeometry(0.8, 1, 6)), track(new THREE.MeshBasicMaterial({ color: theme.glow, transparent: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })));
    wave2.rotation.x = -Math.PI / 2;
    wave2.position.set(0, 0.1, 6);
    scene.add(wave2);
    const N = 420;
    const dataGeo = track(new THREE.BufferGeometry());
    dataGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    scene.add(new THREE.Points(dataGeo, track(new THREE.PointsMaterial({ color: theme.color, size: 0.2, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))));
    const hex = rigs.map(() => {
      const m = new THREE.Mesh(track(new THREE.RingGeometry(0.6, 1, 6)), track(new THREE.MeshBasicMaterial({ color: theme.glow, transparent: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })));
      m.visible = false;
      scene.add(m);
      return m;
    });
    themeUpdate = (k) => {
      const reach = span(k, 0.12, 0.66) * 26;
      wave.scale.setScalar(Math.max(0.1, reach));
      wave2.scale.setScalar(Math.max(0.1, reach * 0.8));
      wave2.rotation.z = k * 6;
      (wave.material as THREE.MeshBasicMaterial).opacity = 1 - lin(k, 0.5, 0.75);
      (wave2.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - lin(k, 0.5, 0.75));
      const dp = dataGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < N; i++) {
        const a = noise(i) * Math.PI * 2;
        const r = noise(i * 3) * reach;
        dp.setXYZ(i, Math.cos(a) * r, 0.3 + ((k * 14 + noise(i * 5) * 8) % 8), 6 + Math.sin(a) * r);
      }
      dp.needsUpdate = true;
      rigs.forEach((r, i) => {
        const t = lin(k, r.hitAt, r.hitAt + 0.2);
        hex[i].visible = k >= r.hitAt && t < 1;
        hex[i].position.set(r.base.x, 0.2 + t * 3, r.base.z);
        hex[i].rotation.x = -Math.PI / 2;
        hex[i].scale.setScalar(1 + t * 3);
        (hex[i].material as THREE.MeshBasicMaterial).opacity = 1 - t;
      });
    };
  }

  // ----- what every theme shares: the hits, the numbers and the vanishing -----
  const update = (k: number) => {
    themeUpdate(k);
    // the camera moves in on the action, then pulls back
    const orbit = (k - 0.5) * (style === 'dimension' || style === 'void' ? 1.2 : 0.5);
    const dist = 17 - span(k, 0, 0.5) * 3 + span(k, 0.85, 1) * 3;
    camera.position.set(Math.sin(orbit) * dist, 8.5 - span(k, 0, 0.5) * 1.5, 6 + Math.cos(orbit) * dist * 0.75);
    const shake = Math.max(0, 1 - Math.abs(k - IMPACT) * 14) * 0.35;
    camera.position.x += Math.sin(k * 700) * shake;
    camera.position.y += Math.cos(k * 610) * shake;
    camera.lookAt(0, 2, 0);
    heroSprite.position.y = 2.2 + Math.sin(k * 12) * 0.12 + span(k, 0, 0.3) * 0.8;
    aura.position.copy(heroSprite.position);
    aura.scale.setScalar(6 + Math.sin(k * 30) * 0.5 + span(k, 0.2, IMPACT) * 4);
    rigs.forEach((r) => {
      const since = k - r.hitAt;
      const hurt = since >= 0;
      (r.body.material as THREE.MeshStandardMaterial).emissive.set(hurt && since < 0.1 ? '#ffffff' : '#000000');
      if (style !== 'dimension' && style !== 'void') {
        r.group.position.set(r.base.x + (hurt && since < 0.25 ? Math.sin(since * 200) * 0.25 : 0), r.base.y, r.base.z);
      }
      if (hurt) {
        r.number.visible = true;
        r.number.position.set(r.group.position.x, 3.2 + since * 7, r.group.position.z);
        (r.number.material as THREE.SpriteMaterial).opacity = 1 - lin(since, 0.2, 0.45);
      } else r.number.visible = false;
      // the ones that don't survive come apart
      const gone = r.dies && since > 0.1;
      r.group.visible = !gone;
      r.bits.forEach((b, i) => {
        const tau = since - 0.1;
        b.visible = r.dies && tau > 0 && tau < 0.5;
        if (!b.visible) return;
        const a = noise(i + r.angle * 9) * Math.PI * 2;
        const v = 2 + noise(i * 3) * 4;
        b.position.set(r.group.position.x + Math.cos(a) * v * tau, 1 + tau * (4 + noise(i * 5) * 5) - tau * tau * 14, r.group.position.z + Math.sin(a) * v * tau);
        b.scale.setScalar(Math.max(0.01, 1 - tau * 2));
        b.rotation.set(tau * 8, tau * 6, 0);
        (b.material as THREE.MeshBasicMaterial).opacity = 1 - tau * 2;
      });
    });
  };

  return {
    scene,
    camera,
    update,
    title: getSignatureWeapon(heroId).name.toUpperCase(),
    word: shown.length >= 3 ? `${theme.word} ×${shown.length}` : theme.word,
    color: theme.color,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

export default function AttackCutscene({ heroId, enemies, damage, short = false, onDone }: { heroId: string; enemies: CutsceneEnemy[]; damage: number; short?: boolean; onDone: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const holderRef = useRef<HTMLDivElement | null>(null);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const finished = useRef(false);
  const [title, setTitle] = useState<{ text: string; sub: string; color: string } | null>(null);
  const built = useMemo(() => ({ heroId, enemies, damage }), []); // eslint-disable-line react-hooks/exhaustive-deps

  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    doneRef.current();
  };

  useEffect(() => {
    finished.current = false;
    const canvas = canvasRef.current;
    const holder = holderRef.current;
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const length = reduced ? 700 : short ? SHORT_MS : FULL_MS;
    let renderer: THREE.WebGLRenderer | null = null;
    try {
      if (canvas) renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch {
      renderer = null;
    }
    if (!renderer || !holder || !canvas) {
      const timer = window.setTimeout(finish, Math.min(length, 900));
      return () => window.clearTimeout(timer);
    }
    const gl = renderer;
    gl.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    gl.setClearColor(0x000000, short ? 0 : 1);
    const scene = buildCutscene(built.heroId, built.enemies, built.damage, short);
    let raf = 0;
    let shown = '';
    const began = performance.now();
    const frame = (now: number) => {
      const k = Math.min(1, (now - began) / length);
      const w = holder.clientWidth;
      const h = holder.clientHeight;
      if (w && h && (canvas.width !== Math.floor(w * gl.getPixelRatio()) || canvas.height !== Math.floor(h * gl.getPixelRatio()))) {
        gl.setSize(w, h, false);
        scene.camera.aspect = w / h;
        scene.camera.updateProjectionMatrix();
      }
      scene.update(k);
      const phase = k > 0.78 ? 'word' : k > 0.22 ? 'title' : '';
      if (phase !== shown) {
        shown = phase;
        setTitle(phase === 'title' ? { text: scene.title, sub: '', color: scene.color } : phase === 'word' ? { text: scene.word, sub: scene.title, color: scene.color } : null);
      }
      gl.render(scene.scene, scene.camera);
      if (k < 1) raf = requestAnimationFrame(frame);
      else finish();
    };
    raf = requestAnimationFrame(frame);
    const safety = window.setTimeout(finish, length + 2500);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(safety);
      scene.dispose();
      gl.dispose();
    };
    // finish() only uses refs
  }, [built, short]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div ref={holderRef} className={`dimension attack-cutscene${short ? ' overlay' : ''}`} onClick={short ? undefined : finish} role="img" aria-label="Special attack">
      <canvas ref={canvasRef} />
      {title && (
        <strong key={title.text} className="dimension-title" style={{ color: '#fff', textShadow: `0 0 14px ${title.color}, 0 0 38px ${title.color}, 0 3px 0 #000` }}>
          {title.text}
          {title.sub && <small>{title.sub}</small>}
        </strong>
      )}
      {!short && <small className="dimension-skip">Tap to skip</small>}
    </div>
  );
}
