'use client';

import { useEffect, useRef, useState, type PointerEvent } from 'react';

// On-screen controls for phones and tablets (shown by CSS only on touch devices), made for two hands:
// - Left side: a joystick fixed in place, well in from the corner. Touch anywhere on that side and the
//   knob points from the middle of the stick toward your thumb.
// - Right side: the fire zone. Hold anywhere on it to attack, with the weapon, skill and jump buttons
//   close by, and an auto-fire switch for one-handed play.
// They press the same keys the keyboard does, so the game loop treats both alike.

type Direction = 'arrowup' | 'arrowdown' | 'arrowleft' | 'arrowright';

interface TouchControlsProps {
  onPress: (key: string) => void;
  onRelease: (key: string) => void;
  onToggleWeapon: () => void;
  weaponName: string;
  weaponColor: string;
  skillName?: string;
  skillReady?: boolean;
  skillWait?: number;
  onSkill?: () => void;
  onJump?: () => void;
}

const STICK_TRAVEL = 46; // px the knob can move from the centre of the stick
const DEAD_ZONE = 8; // px of drag before the hero starts moving
// Once moving one way, the other axis has to be clearly bigger before the direction flips,
// so a thumb near a diagonal doesn't flicker between two directions.
const SWITCH_BIAS = 1.35;
const AUTO_FIRE_KEY = 'timeCrystalAutoFire';

interface Stick {
  knobX: number; // knob offset from the base
  knobY: number;
}

export default function TouchControls({ onPress, onRelease, onToggleWeapon, weaponName, weaponColor, skillName, skillReady, skillWait, onSkill, onJump }: TouchControlsProps) {
  const [dir, setDir] = useState<Direction | null>(null);
  const [stick, setStick] = useState<Stick | null>(null);
  const [firing, setFiring] = useState(false);
  const [autoFire, setAutoFire] = useState(false);
  const dirRef = useRef<Direction | null>(null);
  const stickPointer = useRef<number | null>(null);
  const firePointers = useRef(new Set<number>());
  const base = useRef({ x: 0, y: 0 }); // the middle of the stick, which never moves
  const baseRef = useRef<HTMLDivElement | null>(null);
  const fireHeld = useRef(false);
  const autoHeld = useRef(false);

  function setDirection(next: Direction | null) {
    if (next === dirRef.current) return;
    if (dirRef.current) onRelease(dirRef.current);
    if (next) {
      onPress(next);
      // A tiny buzz when the direction changes, on phones that support it.
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate?.(8);
    }
    dirRef.current = next;
    setDir(next);
  }

  // Holds the attack key while a finger is on the fire zone, or all the time with auto-fire on.
  function updateFire(auto = autoFire) {
    const holding = firePointers.current.size > 0;
    if (holding !== fireHeld.current) {
      fireHeld.current = holding;
      if (holding) onPress('touchfire');
      else onRelease('touchfire');
    }
    if (auto !== autoHeld.current) {
      autoHeld.current = auto;
      if (auto) onPress('autofire');
      else onRelease('autofire');
    }
    setFiring(holding || auto);
  }

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(AUTO_FIRE_KEY) === 'on';
      setAutoFire(saved);
      if (saved) updateFire(true);
    } catch {
      /* no storage: auto-fire starts off */
    }
    // Let go of everything when the controls go away (level won, page left).
    return () => {
      if (dirRef.current) onRelease(dirRef.current);
      if (fireHeld.current) onRelease('touchfire');
      if (autoHeld.current) onRelease('autofire');
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggleAutoFire() {
    const next = !autoFire;
    setAutoFire(next);
    try {
      window.localStorage.setItem(AUTO_FIRE_KEY, next ? 'on' : 'off');
    } catch {
      /* not remembered */
    }
    updateFire(next);
  }

  // ----- joystick -----
  function local(e: PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function steer(x: number, y: number) {
    let dx = x - base.current.x;
    let dy = y - base.current.y;
    const dist = Math.hypot(dx, dy);
    // The knob stops at the rim; the stick itself stays where it is.
    if (dist > STICK_TRAVEL) {
      dx = (dx / dist) * STICK_TRAVEL;
      dy = (dy / dist) * STICK_TRAVEL;
    }
    setStick({ knobX: dx, knobY: dy });
    if (dist < DEAD_ZONE) {
      setDirection(null);
      return;
    }
    const current = dirRef.current;
    const horizontalNow = current === 'arrowleft' || current === 'arrowright';
    const verticalNow = current === 'arrowup' || current === 'arrowdown';
    let horizontal = Math.abs(dx) > Math.abs(dy);
    if (horizontalNow) horizontal = Math.abs(dy) < Math.abs(dx) * SWITCH_BIAS;
    else if (verticalNow) horizontal = Math.abs(dx) > Math.abs(dy) * SWITCH_BIAS;
    if (horizontal) setDirection(dx > 0 ? 'arrowright' : 'arrowleft');
    else setDirection(dy > 0 ? 'arrowdown' : 'arrowup');
  }

  function stickDown(e: PointerEvent<HTMLDivElement>) {
    if (stickPointer.current !== null) return;
    stickPointer.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = local(e);
    const zone = e.currentTarget.getBoundingClientRect();
    const ring = baseRef.current!.getBoundingClientRect();
    base.current = { x: ring.left + ring.width / 2 - zone.left, y: ring.top + ring.height / 2 - zone.top };
    steer(p.x, p.y);
  }

  function stickMove(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerId !== stickPointer.current) return;
    const p = local(e);
    steer(p.x, p.y);
  }

  function stickUp(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerId !== stickPointer.current) return;
    stickPointer.current = null;
    setStick(null);
    setDirection(null);
  }

  // ----- fire zone -----
  function fireDown(e: PointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest('button:not(.touch-attack)')) return; // the other buttons do their own thing
    e.currentTarget.setPointerCapture(e.pointerId);
    firePointers.current.add(e.pointerId);
    updateFire();
  }

  function fireUp(e: PointerEvent<HTMLDivElement>) {
    if (!firePointers.current.delete(e.pointerId)) return;
    updateFire();
  }

  return (
    <div className="touch-controls" onContextMenu={(e) => e.preventDefault()}>
      <div
        className={`touch-stick-zone${stick ? ' active' : ''}`}
        role="group"
        aria-label="Move: use the joystick"
        onPointerDown={stickDown}
        onPointerMove={stickMove}
        onPointerUp={stickUp}
        onPointerCancel={stickUp}
      >
        <div ref={baseRef} className="touch-stick-base" data-dir={dir ?? ''}>
          <span className={`touch-arrow up ${dir === 'arrowup' ? 'on' : ''}`}>▲</span>
          <span className={`touch-arrow left ${dir === 'arrowleft' ? 'on' : ''}`}>◀</span>
          <span className={`touch-arrow right ${dir === 'arrowright' ? 'on' : ''}`}>▶</span>
          <span className={`touch-arrow down ${dir === 'arrowdown' ? 'on' : ''}`}>▼</span>
          <div className="touch-stick-knob" style={stick ? { transform: `translate(${stick.knobX}px, ${stick.knobY}px)` } : undefined} />
        </div>
        {!stick && <span className="touch-zone-hint">Joystick</span>}
      </div>

      <div className={`touch-fire-zone${firing ? ' firing' : ''}`} role="group" aria-label="Attack: hold anywhere here" onPointerDown={fireDown} onPointerUp={fireUp} onPointerCancel={fireUp}>
        <div className="touch-buttons">
          {skillName && onSkill && (
            <button type="button" className="touch-skill" disabled={!skillReady} aria-label={`Use skill: ${skillName}`} onClick={onSkill}>
              ✦ {skillName}
              {skillWait ? ` ${skillWait}s` : ''}
            </button>
          )}
          <button type="button" className="touch-weapon" style={{ borderColor: weaponColor }} aria-label={`Switch weapon, current: ${weaponName}`} onClick={onToggleWeapon}>
            ⇄ {weaponName}
          </button>
          <button type="button" className={`touch-autofire${autoFire ? ' on' : ''}`} aria-pressed={autoFire} onClick={toggleAutoFire}>
            {autoFire ? '🔥 Auto-fire on (bullets)' : 'Auto-fire off'}
          </button>
        </div>
        {onJump && (
          <button type="button" className="touch-jump" aria-label="Jump" onClick={onJump}>
            ⤒
            <span>Jump</span>
          </button>
        )}
        <button type="button" className={`touch-attack ${firing ? 'on' : ''}`} aria-label="Attack (hold)" tabIndex={-1}>
          ⚔
        </button>
        {!firing && <span className="touch-zone-hint">Hold to attack</span>}
      </div>
    </div>
  );
}
