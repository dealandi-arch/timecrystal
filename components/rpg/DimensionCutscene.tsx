'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { CHARACTERS, getCharacterLook, getSpriteCanvas } from './pixelArt';

// Avcooon's "Dimension": a short cinematic, drawn live in 3D. The raccoon rises, a tesseract (a four-dimensional
// cube, turned through the fourth dimension and flattened into three) unfolds around him, space spirals inward,
// collapses to a point and bursts. Click or tap to skip.

const FULL_MS = 3400;
const SHORT_MS = 1400; // the version played over a live fight, which you can still see through

// The 16 corners of a four-dimensional cube, and the 32 edges between them.
const CORNERS4 = Array.from({ length: 16 }, (_, i) => [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1, i & 8 ? 1 : -1]);
const EDGES4: [number, number][] = [];
for (let i = 0; i < 16; i++) for (const bit of [1, 2, 4, 8]) if (!(i & bit)) EDGES4.push([i, i | bit]);

// Turns the cube through two planes that involve the fourth axis, then flattens it into 3D.
export function projectTesseract(angle: number, scale: number): [number, number, number][] {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const c2 = Math.cos(angle * 0.6);
  const s2 = Math.sin(angle * 0.6);
  return CORNERS4.map(([x, y, z, w]) => {
    const x1 = x * c - w * s;
    const w1 = x * s + w * c;
    const z1 = z * c2 - w1 * s2;
    const w2 = z * s2 + w1 * c2;
    const k = scale / (3 - w2);
    return [x1 * k, y * k, z1 * k];
  });
}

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

export default function DimensionCutscene({ onDone, overlay = false }: { onDone: () => void; overlay?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const holderRef = useRef<HTMLDivElement | null>(null);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const finished = useRef(false);
  const [title, setTitle] = useState('');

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
    const length = reduced ? 600 : overlay ? SHORT_MS : FULL_MS;
    let renderer: THREE.WebGLRenderer | null = null;
    try {
      if (canvas) renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch {
      renderer = null; // no 3D on this device: just wait out the moment
    }
    if (!renderer || !holder || !canvas) {
      const timer = window.setTimeout(finish, Math.min(length, 800));
      return () => window.clearTimeout(timer);
    }
    const gl = renderer;
    gl.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    gl.setClearColor(0x02030a, overlay ? 0.35 : 0.97);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 100);
    const additive = (color: number, opacity: number) => new THREE.LineBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });

    // two tesseracts, one inside the other, turning opposite ways
    const tesseracts = [
      { scale: 7, speed: 1, color: 0xa3e635 },
      { scale: 4, speed: -1.7, color: 0xc084fc },
    ].map((spec) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(EDGES4.length * 6), 3));
      const lines = new THREE.LineSegments(geo, additive(spec.color, 0.95));
      scene.add(lines);
      const dots = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0xffffff, size: 0.18, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      dots.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(48), 3));
      scene.add(dots);
      return { ...spec, geo, lines, dots };
    });

    // a spiral of stars and leaves being pulled in
    const COUNT = 900;
    const seeds = Array.from({ length: COUNT }, (_, i) => ({ a: (i * 2.399963) % (Math.PI * 2), r: 2 + ((i * 37) % 100) / 8, y: (((i * 53) % 100) / 100 - 0.5) * 7, v: 0.4 + ((i * 29) % 100) / 100 }));
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3));
    const starColors = new Float32Array(COUNT * 3);
    seeds.forEach((_, i) => new THREE.Color([0xa3e635, 0x34d399, 0xc084fc, 0xffffff][i % 4]).toArray(starColors, i * 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
    const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ size: 0.11, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    scene.add(stars);

    // gravity rings
    const rings = [0, 1, 2, 3].map((i) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.035, 8, 90), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xc084fc : 0xa3e635, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      scene.add(ring);
      return ring;
    });

    // Avcooon, floating in the middle, with an aura
    const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(217,249,157,0.95)', 'rgba(101,163,13,0.45)'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    scene.add(aura);
    const hero = CHARACTERS.find((c) => c.id === 'avcooon')!;
    const look = getCharacterLook(hero, 'original');
    const tex = new THREE.CanvasTexture(getSpriteCanvas('dimension:avcooon', look.sprite, look.palette, 12));
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.colorSpace = THREE.SRGBColorSpace;
    const raccoon = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    raccoon.renderOrder = 5;
    scene.add(raccoon);
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(190,242,100,0.8)'), transparent: true, blending: THREE.AdditiveBlending, depthTest: false }));
    flash.renderOrder = 6;
    scene.add(flash);

    const ease = (k: number) => k * k * (3 - 2 * k);
    const span = (k: number, a: number, b: number) => ease(Math.min(1, Math.max(0, (k - a) / (b - a))));
    let raf = 0;
    let shownTitle = '';
    const began = performance.now();
    const frame = (now: number) => {
      const k = Math.min(1, (now - began) / length);
      const w = holder.clientWidth;
      const h = holder.clientHeight;
      if (w && h && (canvas.width !== Math.floor(w * gl.getPixelRatio()) || canvas.height !== Math.floor(h * gl.getPixelRatio()))) {
        gl.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      }
      const open = span(k, 0.08, 0.42); // the tesseract unfolds...
      const collapse = span(k, 0.7, 0.84); // ...folds to a point...
      const burst = span(k, 0.84, 1); // ...and bursts
      const orbit = k * 2.6;
      const dist = 11 - span(k, 0, 0.7) * 2.5 + burst * 3;
      camera.position.set(Math.sin(orbit) * dist, 1.2 + Math.sin(k * 5) * 0.8, Math.cos(orbit) * dist);
      if (collapse > 0 && burst < 1) camera.position.x += Math.sin(now / 18) * 0.15 * (1 - burst);
      camera.lookAt(0, 0, 0);

      for (const t of tesseracts) {
        const size = t.scale * open * (1 - collapse * 0.96) + burst * t.scale * 2.4;
        const points = projectTesseract(k * 5.5 * t.speed + 0.6, size);
        const lines = t.geo.getAttribute('position') as THREE.BufferAttribute;
        EDGES4.forEach(([a, b], i) => {
          lines.setXYZ(i * 2, ...points[a]);
          lines.setXYZ(i * 2 + 1, ...points[b]);
        });
        lines.needsUpdate = true;
        const corners = t.dots.geometry.getAttribute('position') as THREE.BufferAttribute;
        points.forEach((p, i) => corners.setXYZ(i, ...p));
        corners.needsUpdate = true;
        (t.lines.material as THREE.LineBasicMaterial).opacity = 0.95 * (1 - burst);
        (t.dots.material as THREE.PointsMaterial).opacity = 1 - burst;
      }

      const pos = starGeo.getAttribute('position') as THREE.BufferAttribute;
      seeds.forEach((s, i) => {
        const pull = Math.max(0.03, 1 - span(k, 0.15, 0.84) * s.v);
        const r = s.r * pull * (1 - collapse * 0.9) + burst * s.r * 2.2;
        const a = s.a + k * (3 + s.v * 5);
        pos.setXYZ(i, Math.cos(a) * r, s.y * (pull * (1 - collapse * 0.9) + burst * 1.8), Math.sin(a) * r);
      });
      pos.needsUpdate = true;

      rings.forEach((ring, i) => {
        const wave = (k * 2.6 + i / rings.length) % 1;
        const size = burst > 0 ? burst * (6 + i * 2.5) : (1 - wave) * 7 * open * (1 - collapse) + 0.05;
        ring.scale.setScalar(size);
        ring.rotation.set(Math.PI / 2 + Math.sin(k * 3 + i) * 0.7, k * 4 + i, 0);
        (ring.material as THREE.MeshBasicMaterial).opacity = burst > 0 ? 1 - burst : wave * open;
      });

      const rise = span(k, 0, 0.3);
      raccoon.position.set(0, -2.2 + rise * 2.2 + Math.sin(k * 14) * 0.12, 0);
      raccoon.scale.setScalar((2.1 + span(k, 0.5, 0.7) * 0.7) * (1 - collapse * 0.5 + burst * 0.7));
      aura.position.copy(raccoon.position);
      aura.scale.setScalar(4 + Math.sin(k * 30) * 0.4 + collapse * 2);
      flash.scale.setScalar(0.1 + collapse * 3 + burst * 40);
      (flash.material as THREE.SpriteMaterial).opacity = burst > 0 ? Math.max(0, 1 - burst * 1.15) : collapse * 0.8;

      const words = k > 0.84 ? 'FOURTH DIMENSION' : k > 0.28 ? 'DIMENSION' : '';
      if (words !== shownTitle) {
        shownTitle = words;
        setTitle(words);
      }
      gl.render(scene, camera);
      if (k < 1) raf = requestAnimationFrame(frame);
      else finish();
    };
    raf = requestAnimationFrame(frame);
    // If the tab is hidden (animation frames stop), don't leave the game waiting forever.
    const safety = window.setTimeout(finish, length + 2500);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(safety);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
        const mat = m.material as (THREE.Material & { map?: THREE.Texture | null }) | undefined;
        mat?.map?.dispose?.();
        mat?.dispose?.();
      });
      gl.dispose();
    };
    // finish() only uses refs, so the cutscene is set up once.
  }, [overlay]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div ref={holderRef} className={`dimension${overlay ? ' overlay' : ''}`} onClick={overlay ? undefined : finish} role="img" aria-label="Avcooon opens the fourth dimension">
      <canvas ref={canvasRef} />
      {title && (
        <strong key={title} className="dimension-title">
          {title}
        </strong>
      )}
      {!overlay && <small className="dimension-skip">Tap to skip</small>}
    </div>
  );
}
