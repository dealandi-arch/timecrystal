'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { buildAvatarFromLook } from './builders';
import { COLORS, DEFAULT_LOOK, HAIRS, HATS, LOOK_FIELDS, type Look, SHIRTS, SKINS, randomLook } from './look';

// Make your avatar for the world: hairstyle, hair colour, skin, shirt style and colour, trousers and a hat, with a
// 3D preview that turns round. Hundreds of colours to choose from.

const NAMES: Partial<Record<keyof Look, string[]>> = { hair: HAIRS, shirt: SHIRTS, hat: HATS };
const SWATCHES: Partial<Record<keyof Look, string[]>> = { hairColor: COLORS, skin: SKINS, shirtColor: COLORS, pants: COLORS, hatColor: COLORS };

export default function AvatarCreator({ initial, onSave, onClose }: { initial: Look | null; onSave: (look: Look) => Promise<string | null>; onClose: () => void }) {
  const [look, setLook] = useState<Look>(initial ?? DEFAULT_LOOK);
  const [tab, setTab] = useState<keyof Look>('hair');
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stage = useRef<{ scene: THREE.Scene; holder: THREE.Group } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch {
      return;
    }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight('#ffffff', '#64748b', 1.2));
    const sun = new THREE.DirectionalLight('#ffffff', 1);
    sun.position.set(3, 6, 5);
    scene.add(sun);
    const holder = new THREE.Group();
    scene.add(holder);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(2.4, 32), new THREE.MeshStandardMaterial({ color: '#334155' }));
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 50);
    camera.position.set(0, 3, 9.5);
    camera.lookAt(0, 2.1, 0);
    stage.current = { scene, holder };
    let raf = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w && h && (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio()))) {
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      }
      holder.rotation.y = Math.sin(t / 1600) * 0.9;
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      stage.current = null;
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    const s = stage.current;
    if (!s) return;
    s.holder.clear();
    s.holder.add(buildAvatarFromLook(look, { colors: COLORS, skins: SKINS }).group);
  }, [look]);

  async function save() {
    setBusy(true);
    const problem = await onSave(look);
    setBusy(false);
    setNote(problem ? { ok: false, text: problem } : { ok: true, text: 'Saved! Everyone in the world sees your new look.' });
  }

  const set = (field: keyof Look, value: number) => setLook((l) => ({ ...l, [field]: value }));
  const names = NAMES[tab];
  const swatches = SWATCHES[tab];
  const total = LOOK_FIELDS.reduce((n, f) => n * f.count, 1);
  return (
    <div className="world-panel avatar-creator">
      <div className="world-panel-head">
        <h2>🧵 Avatar creator</h2>
        <small>{total.toExponential(1).replace('e+', ' × 10^')} possible looks</small>
        <button className="ability-btn story-skip" onClick={onClose}>
          ✕ Close
        </button>
      </div>
      <div className="avatar-body">
        <div className="avatar-preview">
          <canvas ref={canvasRef} aria-label="Your avatar" />
          <div>
            <button className="ability-btn story-skip" onClick={() => setLook(randomLook())}>
              🎲 Random
            </button>{' '}
            <button className="ability-btn" disabled={busy} onClick={save}>
              {busy ? 'Saving…' : '💾 Save my look'}
            </button>
          </div>
          {note && <p className={note.ok ? 'event-ok' : 'event-error'}>{note.text}</p>}
        </div>
        <div className="avatar-controls">
          <div className="rank3d-tabs" role="tablist">
            {LOOK_FIELDS.map((f) => (
              <button key={f.id} role="tab" aria-selected={tab === f.id} className={tab === f.id ? 'on' : ''} onClick={() => setTab(f.id)}>
                {f.name} <small>({f.count})</small>
              </button>
            ))}
          </div>
          {names && (
            <div className="avatar-names">
              {names.map((n, i) => (
                <button key={n} className={look[tab] === i ? 'on' : ''} onClick={() => set(tab, i)}>
                  {n}
                </button>
              ))}
            </div>
          )}
          {swatches && (
            <div className="avatar-swatches">
              {swatches.map((c, i) => (
                <button key={i} className={look[tab] === i ? 'on' : ''} style={{ background: c }} aria-label={`Colour ${i + 1}`} onClick={() => set(tab, i)} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
