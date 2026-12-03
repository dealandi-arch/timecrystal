'use client';

import { useRef, useState, type PointerEvent } from 'react';

// The easy-play joystick: put your thumb down anywhere on this side of the screen and the stick appears under it. Drag
// to move; let go and it goes away. Touch only (a mouse click is for attacking). Reports x and y from -1 to 1, y up.
const TRAVEL = 56;

export default function FloatingStick({ onMove }: { onMove: (x: number, y: number) => void }) {
  const [stick, setStick] = useState<{ bx: number; by: number; kx: number; ky: number } | null>(null);
  const pointer = useRef<number | null>(null);
  const origin = useRef({ x: 0, y: 0 });

  function local(e: PointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function steer(e: PointerEvent<HTMLDivElement>) {
    const p = local(e);
    let dx = p.x - origin.current.x;
    let dy = p.y - origin.current.y;
    const len = Math.hypot(dx, dy);
    if (len > TRAVEL) {
      dx = (dx / len) * TRAVEL;
      dy = (dy / len) * TRAVEL;
    }
    setStick({ bx: origin.current.x, by: origin.current.y, kx: dx, ky: dy });
    onMove(dx / TRAVEL, -dy / TRAVEL);
  }
  function release(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerId !== pointer.current) return;
    pointer.current = null;
    setStick(null);
    onMove(0, 0);
  }

  return (
    <div
      className="floating-stick"
      aria-label="Move: touch anywhere here"
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse' || pointer.current !== null) return;
        pointer.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        origin.current = local(e);
        steer(e);
      }}
      onPointerMove={(e) => e.pointerId === pointer.current && steer(e)}
      onPointerUp={release}
      onPointerCancel={release}
    >
      {stick ? (
        <div className="floating-stick-base" style={{ left: stick.bx, top: stick.by }}>
          <i style={{ transform: `translate(${stick.kx}px, ${stick.ky}px)` }} />
        </div>
      ) : (
        <span className="floating-stick-hint">Touch here to move</span>
      )}
    </div>
  );
}
