import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '../../../../lib/supabase';
import { requireSession } from '../../../../lib/collectionServer';
import { cleanCode, damageOf } from '../../../../components/royale/rules';

export const dynamic = 'force-dynamic';

// A match, several times a second: POST { code, round, state, hits }. Everything happens in one database step
// (royale_tick in supabase/schema.sql): it saves where you are, applies the hits you landed, and answers with everyone.
// What a hit is worth comes from the weapon table here.
const num = (v: unknown, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(Number(v)) ? Number(v) : 0));
const near = (v: number) => Math.round(v * 100) / 100;

export async function POST(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const body = await req.json().catch(() => null);
  const code = cleanCode(body?.code);
  if (!code) return NextResponse.json({ error: 'That isn’t a room code.' }, { status: 400 });
  const s = body?.state;
  const state = s
    ? {
        x: near(num(s.x, -200, 200)),
        y: near(num(s.y, 0, 80)),
        z: near(num(s.z, -200, 200)),
        yaw: near(num(s.yaw, -1000, 1000)),
        vx: near(num(s.vx, -60, 60)),
        vz: near(num(s.vz, -60, 60)),
        w: String(s.w ?? '').slice(0, 10),
        // shots just fired, so others see and hear them: [number, weapon, from x/y/z, to x/y/z]
        f: (Array.isArray(s.f) ? s.f : []).slice(-6).map((f: unknown[]) => [Math.floor(num(f?.[0], 0, 1e6)), String(f?.[1] ?? '').slice(0, 10), ...[2, 3, 4, 5, 6, 7].map((i) => near(num(f?.[i], -400, 400)))]),
      }
    : null;
  const hits = (Array.isArray(body?.hits) ? body.hits : [])
    .slice(0, 40)
    .map((h: { t?: unknown; w?: unknown; b?: unknown; h?: unknown; k?: unknown }) => ({ t: String(h?.t ?? ''), w: String(h?.w ?? '').slice(0, 10), d: damageOf(h?.w, h?.b, h?.h, h?.k) }))
    .filter((h: { d: number }) => h.d > 0);
  const { data, error } = await getSupabase().rpc('royale_tick', { p_code: code, p_me: auth.profileId, p_state: state, p_hits: hits, p_round: Math.floor(num(body?.round, 0, 1e9)) });
  if (error) return NextResponse.json({ error: 'The match server is busy.' }, { status: 503 });
  if (!data) return NextResponse.json({ error: 'That room has closed.', gone: true }, { status: 404 });
  return NextResponse.json(data);
}
