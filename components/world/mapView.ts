import { WORLD_HALF } from './atlas';

// What part of the world the map shows: a centre and a zoom (1 = the whole world). Pure maths, shared by the map and
// its tests.

export interface MapView {
  cx: number;
  cz: number;
  zoom: number;
}
export const MIN_ZOOM = 1;
export const MAX_ZOOM = 24;
export const WHOLE: MapView = { cx: 0, cz: 0, zoom: 1 };

export const spanOf = (v: MapView) => (WORLD_HALF * 2) / v.zoom; // world units across the map

// Keep the view inside the world.
export function clampView(v: MapView): MapView {
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.zoom));
  const half = WORLD_HALF / zoom;
  const lim = WORLD_HALF - half;
  return { zoom, cx: Math.min(lim, Math.max(-lim, v.cx)), cz: Math.min(lim, Math.max(-lim, v.cz)) };
}

// From a point on the map (0..1 across and down) to the world, and back.
export const toWorld = (v: MapView, fx: number, fy: number) => ({ x: v.cx + (fx - 0.5) * spanOf(v), z: v.cz + (fy - 0.5) * spanOf(v) });
export const toMap = (v: MapView, x: number, z: number) => ({ fx: (x - v.cx) / spanOf(v) + 0.5, fy: (z - v.cz) / spanOf(v) + 0.5 });

// Zoom in or out, keeping the point under your finger or mouse in the same place.
export function zoomAt(v: MapView, fx: number, fy: number, factor: number): MapView {
  const at = toWorld(v, fx, fy);
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.zoom * factor));
  const span = (WORLD_HALF * 2) / zoom;
  return clampView({ zoom, cx: at.x - (fx - 0.5) * span, cz: at.z - (fy - 0.5) * span });
}

// Drag the map by a fraction of its width and height.
export const panBy = (v: MapView, dfx: number, dfy: number): MapView => clampView({ ...v, cx: v.cx - dfx * spanOf(v), cz: v.cz - dfy * spanOf(v) });
