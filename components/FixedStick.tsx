'use client';

import { useRef, useState, type PointerEvent } from 'react';

// A touch joystick that stays in one place, well in from the corner. It reports x and y from -1 to 1
// (y is up). Only shown on touch screens.
const TRAVEL = 48;

export default function FixedStick({ onMove }: { onMove: (x: number, y: number) => void }) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const pointer = useRef<number | null>(null);

  function steer(e: PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    let x = e.clientX - (rect.left + rect.width / 2);
    let y = e.clientY - (rect.top + rect.height / 2);
    const length = Math.hypot(x, y);
    if (length > TRAVEL) {
      x = (x / length) * TRAVEL;
      y = (y / length) * TRAVEL;
    }
    setKnob({ x, y });
    onMove(x / TRAVEL, -y / TRAVEL);
  }
  function release(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerId !== pointer.current) return;
    pointer.current = null;
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  }

  return (
    <div
      className="fixed-stick"
      role="group"
      aria-label="Move: use the joystick"
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (pointer.current !== null) return;
        pointer.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        steer(e);
      }}
      onPointerMove={(e) => e.pointerId === pointer.current && steer(e)}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <i style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
    </div>
  );
}
