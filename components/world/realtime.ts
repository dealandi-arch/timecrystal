import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';

// Smooth movement for the shared world: each player broadcasts where they are many times a second over a live
// connection (Supabase Realtime), and everyone draws the others in between updates. It only turns on when the site
// has NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY; without them the world falls back to its once-a-second
// updates. Movement is only for looks: names, health and fights always come from the server.

export interface Move {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  t: number; // the sender's clock, ms
}
export const SEND_EVERY_MS = 80; // about 12 times a second while you move
export const IDLE_EVERY_MS = 1000;

export interface Live {
  send: (m: Move) => void;
  close: () => void;
}

export function openLive(onMove: (m: Move) => void): Live | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  let client: SupabaseClient;
  let channel: RealtimeChannel;
  try {
    client = createClient(url, key, { auth: { persistSession: false }, realtime: { params: { eventsPerSecond: 20 } } });
    channel = client.channel('world-moves', { config: { broadcast: { self: false, ack: false } } });
    channel.on('broadcast', { event: 'm' }, ({ payload }) => {
      const m = payload as Move;
      if (m && typeof m.id === 'string' && [m.x, m.y, m.z, m.yaw, m.vx, m.vz, m.t].every(Number.isFinite)) onMove(m);
    });
    channel.subscribe();
  } catch {
    return null;
  }
  return {
    send: (m) => void channel.send({ type: 'broadcast', event: 'm', payload: m }).catch(() => undefined),
    close: () => void client.removeChannel(channel),
  };
}

// Where to draw someone right now, from their last few updates: in between two of them a little in the past, or, if
// the latest is late, a short guess ahead along their speed. Keeps others moving smoothly between updates.
export interface Sample {
  at: number; // when it arrived (local ms)
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
}
export const INTERP_DELAY_MS = 110;
export function sampleAt(samples: Sample[], now: number): { x: number; y: number; z: number; yaw: number } | null {
  if (!samples.length) return null;
  const t = now - INTERP_DELAY_MS;
  for (let i = samples.length - 1; i > 0; i--) {
    const a = samples[i - 1];
    const b = samples[i];
    if (a.at <= t && t <= b.at) {
      const k = (t - a.at) / Math.max(1, b.at - a.at);
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k, yaw: b.yaw };
    }
  }
  const last = samples[samples.length - 1];
  const ahead = Math.min(0.5, Math.max(0, (t - last.at) / 1000));
  return { x: last.x + last.vx * ahead, y: last.y, z: last.z + last.vz * ahead, yaw: last.yaw };
}

// Add a live update to someone's samples. Updates are placed by when they were SENT (adjusted to our clock), not
// when they happened to arrive, so network hiccups don't make people stutter; late or repeated ones are dropped.
export interface LiveTrack {
  offset?: number; // our clock minus theirs, at the quickest delivery seen
  lastT?: number;
  liveAt?: number; // when we last heard from them live
}
export function addLiveSample(samples: Sample[], track: LiveTrack, m: Move, arrival: number): void {
  if (track.lastT !== undefined && m.t <= track.lastT) return; // old news
  const gap = arrival - m.t;
  // the quickest delivery is the truest offset; let it creep up slowly in case clocks drift
  track.offset = track.offset === undefined ? gap : Math.min(gap, track.offset + 3);
  track.lastT = m.t;
  track.liveAt = arrival;
  samples.push({ at: m.t + track.offset, x: m.x, y: m.y, z: m.z, vx: m.vx, vz: m.vz, yaw: m.yaw });
  if (samples.length > 14) samples.shift();
}
