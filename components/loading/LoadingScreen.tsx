'use client';

import { useEffect, useRef, useState } from 'react';
import { applyAnimations, loadSettings } from '../rpg/settings';

// The first few seconds on the site: a spinning 3D crystal while everything loads (the page, fonts, the 3D engine and
// your profile), so nothing half-loaded can go wrong. Shown once per visit (per tab), at least 2 seconds, at most 7.
const SEEN_KEY = 'timeCrystalLoaded';
const MIN_MS = 2000;
const MAX_MS = 7000;

export default function LoadingScreen() {
  const [phase, setPhase] = useState<'show' | 'fade' | 'gone'>('show');
  const [progress, setProgress] = useState(0.08);
  const holder = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let seen = false;
    try {
      seen = window.sessionStorage.getItem(SEEN_KEY) === '1';
      window.sessionStorage.setItem(SEEN_KEY, '1');
    } catch {
      /* no storage: show it */
    }
    const animated = loadSettings().animations;
    applyAnimations(animated);
    if (seen || !animated) {
      setPhase('gone');
      return;
    }
    document.documentElement.classList.add('tc-loading');
    const start = performance.now();
    let stopped = false;
    let cleanup3d: (() => void) | null = null;

    // the crystal
    import('three')
      .then((THREE) => {
        if (stopped || !holder.current) return;
        const el = holder.current;
        const size = Math.min(320, Math.round(window.innerWidth * 0.6));
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
        renderer.setSize(size, size);
        el.appendChild(renderer.domElement);
        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 50);
        camera.position.set(0, 0.4, 6.2);
        scene.add(new THREE.AmbientLight('#7dd3fc', 0.5));
        const key = new THREE.PointLight('#e0f2fe', 60, 20);
        key.position.set(3, 4, 4);
        const rim = new THREE.PointLight('#c084fc', 40, 20);
        rim.position.set(-4, -2, 2);
        scene.add(key, rim);
        const crystal = new THREE.Group();
        const geo = new THREE.OctahedronGeometry(1.15, 0);
        geo.scale(1, 1.75, 1);
        const body = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: '#67e8f9', emissive: '#0e7490', emissiveIntensity: 0.55, metalness: 0.1, roughness: 0.08, clearcoat: 1, flatShading: true, transparent: true, opacity: 0.92 }));
        const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: '#f0f9ff', transparent: true, opacity: 0.8 }));
        const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
        core.scale.y = 1.7;
        crystal.add(body, edges, core);
        scene.add(crystal);
        // shards orbiting it
        const shards: THREE.Mesh[] = [];
        for (let i = 0; i < 9; i++) {
          const s = new THREE.Mesh(new THREE.TetrahedronGeometry(0.12 + (i % 3) * 0.05, 0), new THREE.MeshStandardMaterial({ color: i % 2 ? '#a78bfa' : '#67e8f9', emissive: i % 2 ? '#7c3aed' : '#0891b2', emissiveIntensity: 0.8, flatShading: true }));
          s.userData = { a: (i / 9) * Math.PI * 2, r: 1.9 + (i % 3) * 0.3, y: ((i % 4) - 1.5) * 0.5, sp: 0.6 + (i % 3) * 0.25 };
          shards.push(s);
          scene.add(s);
        }
        const ring = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.015, 8, 96), new THREE.MeshBasicMaterial({ color: '#67e8f9', transparent: true, opacity: 0.35 }));
        ring.rotation.x = Math.PI / 2.3;
        scene.add(ring);
        let raf = 0;
        const t0 = performance.now();
        const frame = () => {
          const t = (performance.now() - t0) / 1000;
          crystal.rotation.y = t * 1.4;
          crystal.position.y = Math.sin(t * 2) * 0.12;
          (body.material as THREE.MeshPhysicalMaterial).emissiveIntensity = 0.45 + Math.sin(t * 3) * 0.15;
          core.rotation.y = -t * 2.5;
          for (const s of shards) {
            const u = s.userData as { a: number; r: number; y: number; sp: number };
            const a = u.a + t * u.sp;
            s.position.set(Math.cos(a) * u.r, u.y + Math.sin(t * 1.5 + u.a) * 0.15, Math.sin(a) * u.r * 0.55);
            s.rotation.x = t * 2;
            s.rotation.y = t * 1.3;
          }
          ring.rotation.z = t * 0.3;
          renderer.render(scene, camera);
          raf = requestAnimationFrame(frame);
        };
        frame();
        cleanup3d = () => {
          cancelAnimationFrame(raf);
          renderer.dispose();
          renderer.domElement.remove();
        };
        setProgress((p) => Math.max(p, 0.45));
      })
      .catch(() => undefined); // no WebGL: the glowing CSS crystal stays

    // what we wait for: the page and its pictures, the fonts, and your profile check
    const waits: Promise<unknown>[] = [
      new Promise<void>((ok) => (document.readyState === 'complete' ? ok() : window.addEventListener('load', () => ok(), { once: true }))).then(() => setProgress((p) => Math.max(p, 0.7))),
      (document.fonts?.ready ?? Promise.resolve()).then(() => setProgress((p) => Math.max(p, 0.55))),
      fetch('/api/auth/me', { cache: 'no-store' }).catch(() => undefined).then(() => setProgress((p) => Math.max(p, 0.85))),
    ];
    const done = Promise.race([Promise.all(waits), new Promise((ok) => setTimeout(ok, MAX_MS))]);
    let fadeTimer = 0;
    void done.then(() => {
      const left = Math.max(0, MIN_MS - (performance.now() - start));
      fadeTimer = window.setTimeout(() => {
        if (stopped) return;
        setProgress(1);
        setPhase('fade');
        fadeTimer = window.setTimeout(() => {
          setPhase('gone');
          document.documentElement.classList.remove('tc-loading');
          cleanup3d?.();
        }, 600);
      }, left);
    });
    return () => {
      stopped = true;
      clearTimeout(fadeTimer);
      cleanup3d?.();
      document.documentElement.classList.remove('tc-loading');
    };
  }, []);

  if (phase === 'gone') return null;
  return (
    <div className={`tc-loader${phase === 'fade' ? ' fade' : ''}`} role="status" aria-live="polite" aria-label="Loading Time Crystal">
      <div className="tc-loader-stage">
        <div className="tc-loader-glow" />
        <div className="tc-loader-fallback" aria-hidden="true" />
        <div ref={holder} className="tc-loader-canvas" />
      </div>
      <h1 className="tc-loader-title">Time Crystal</h1>
      <div className="tc-loader-bar">
        <span style={{ width: `${Math.round(progress * 100)}%` }} />
      </div>
      <p className="tc-loader-tip">Gathering the shards…</p>
    </div>
  );
}
