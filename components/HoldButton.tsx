'use client';

import type { ReactNode } from 'react';

// A button you hold down, that works the same with a finger (phone, iPad) or a mouse (computer). It keeps hold of the
// pointer, so sliding your finger off it still lets go properly.
export default function HoldButton({ className, label, onDown, onUp, children }: { className?: string; label: string; onDown: () => void; onUp?: () => void; children: ReactNode }) {
  const up = () => onUp?.();
  return (
    <button
      type="button"
      className={className}
      aria-label={label}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture?.(e.pointerId);
        onDown();
      }}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={up}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </button>
  );
}
