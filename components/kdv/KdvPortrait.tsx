'use client';

import { useEffect, useRef } from 'react';
import { getSpriteCanvas } from '../rpg/pixelArt';
import { kdvLook } from './looks';

// A Cup player's pixel-art portrait.
export default function KdvPortrait({ playerId, size = 64, flip = false }: { playerId: string; size?: number; flip?: boolean }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    const look = kdvLook(playerId);
    const sprite = getSpriteCanvas(`kdv:${playerId}`, look.sprite, look.palette, 4);
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, 64, 64);
    ctx.drawImage(sprite, 0, 0, 64, 64);
  }, [playerId]);
  return <canvas ref={ref} width={64} height={64} className="kdv-portrait" style={{ width: size, height: size, transform: flip ? 'scaleX(-1)' : undefined }} aria-hidden="true" />;
}
