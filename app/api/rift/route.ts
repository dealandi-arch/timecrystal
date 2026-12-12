import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '../../../lib/supabase';
import { requireSession, secureRandom } from '../../../lib/collectionServer';
import { fastestPossibleMs } from '../../../lib/runCheck';
import { godlyOwned, hasEverything } from '../../../lib/maxedAccounts';
import { CHARACTERS } from '../../../components/rpg/pixelArt';
import { rarityOf } from '../../../components/rpg/gacha';
import { MAX_RIFT_SHARDS_PER_DAY, buildFloor, floorShards, offerBoons } from '../../../components/rift/rules';

export const dynamic = 'force-dynamic';

// Rift Run. The server keeps each run: how deep you are, your boons, and what you may choose next.
//   GET                                  your record, the leaderboard and any run in progress
//   POST { action: 'start', heroId }     a new run (ends any other)
//   POST { action: 'enter', runId }      step onto the next floor (or back onto one you left part-way)
//   POST { action: 'clear', runId, timeMs }
//   POST { action: 'pick', runId, boon } choose one of the offered boons
//   POST { action: 'fall', runId }       knocked out (or giving up)

interface Run {
  id: number;
  profile_id: string;
  hero_id: string;
  seed: number;
  floor: number; // floors cleared
  status: 'active' | 'over';
  boons: string[];
  offered: string[] | null;
  in_floor: boolean;
  floor_started_at: string | null;
  rev: number;
}
interface Record_ {
  profile_id: string;
  best_floor: number;
  best_hero: string | null;
  best_at: string | null;
  day: string | null;
  day_shards: number;
}

const CLOCK_TOLERANCE_MS = 1500;
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const notReady = () => bad('Rift Run isn’t set up yet. The site owner has to run the new SQL.', 503);
const today = () => new Date().toISOString().slice(0, 10);

async function activeRun(me: string): Promise<{ ready: boolean; run: Run | null }> {
  const { data, error } = await getSupabase().from('rift_runs').select('*').eq('profile_id', me).eq('status', 'active').order('id', { ascending: false }).limit(1).maybeSingle();
  return { ready: !error, run: (data as unknown as Run | null) ?? null };
}
async function recordOf(me: string): Promise<Record_ | null> {
  const { data } = await getSupabase().from('rift_players').select('*').eq('profile_id', me).maybeSingle();
  return (data as unknown as Record_ | null) ?? null;
}
async function writeRun(run: Run, patch: Partial<Run> & Record<string, unknown>): Promise<boolean> {
  const { data, error } = await getSupabase().from('rift_runs').update({ ...patch, rev: run.rev + 1 }).eq('id', run.id).eq('rev', run.rev).select('id');
  if (error || !data?.length) return false;
  Object.assign(run, patch, { rev: run.rev + 1 });
  return true;
}
const publicRun = (run: Run) => ({ id: run.id, heroId: run.hero_id, seed: run.seed, floor: run.floor, boons: run.boons, offered: run.offered });

// Runs that reached floor 73 were offered nothing to choose (every boon was used up), so they couldn't go on.
// They get a proper choice now.
async function unstick(run: Run) {
  if (run.offered && run.offered.length === 0) await writeRun(run, { offered: offerBoons(run.boons, run.floor, secureRandom) });
}

async function overview(me: string, run: Run | null) {
  const supabase = getSupabase();
  const { data: top } = await supabase.from('rift_players').select('*').gt('best_floor', 0).order('best_floor', { ascending: false }).order('best_at', { ascending: true }).limit(20);
  const rows = (top ?? []) as unknown as Record_[];
  const { data: people } = rows.length ? await supabase.from('profiles').select('id, nickname').in('id', rows.map((r) => r.profile_id)) : { data: [] };
  const names = new Map(((people ?? []) as { id: string; nickname: string }[]).map((p) => [p.id, p.nickname]));
  const mine = await recordOf(me);
  let rank: number | null = null;
  if (mine?.best_floor) {
    const { count } = await supabase.from('rift_players').select('profile_id', { count: 'exact', head: true }).gt('best_floor', mine.best_floor);
    rank = (count ?? 0) + 1;
  }
  return {
    me,
    best: mine?.best_floor ?? 0,
    rank,
    shardsToday: mine?.day === today() ? mine.day_shards : 0,
    board: rows.map((r) => ({ id: r.profile_id, name: names.get(r.profile_id) ?? 'A player', floor: r.best_floor, hero: CHARACTERS.find((c) => c.id === r.best_hero)?.name ?? '' })),
    run: run ? publicRun(run) : null,
  };
}

export async function GET(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const { ready, run } = await activeRun(auth.profileId);
  if (!ready) return notReady();
  if (run) await unstick(run);
  // Leaving in the middle of a floor keeps your run: it's saved after the last floor you cleared, and you carry on
  // from there (that floor starts again).
  let left = false;
  if (run?.in_floor && (await writeRun(run, { in_floor: false, floor_started_at: null }))) left = true;
  return NextResponse.json({ ...(await overview(auth.profileId, run)), ...(left ? { message: `You left in the middle of floor ${run!.floor + 1}. Your run is saved after floor ${run!.floor}: press Continue to carry on.` } : {}) });
}

// A new best, and today's Emerald Shards (up to a daily limit).
async function recordClear(me: string, run: Run): Promise<{ shards: number; newBest: boolean }> {
  const supabase = getSupabase();
  const old = await recordOf(me);
  const had = old?.day === today() ? old.day_shards : 0;
  const shards = Math.max(0, Math.min(floorShards(run.floor), MAX_RIFT_SHARDS_PER_DAY - had));
  const newBest = run.floor > (old?.best_floor ?? 0);
  await supabase.from('rift_players').upsert({
    profile_id: me,
    best_floor: newBest ? run.floor : old?.best_floor ?? 0,
    best_hero: newBest ? run.hero_id : old?.best_hero ?? null,
    best_at: newBest ? new Date().toISOString() : old?.best_at ?? null,
    day: today(),
    day_shards: had + shards,
  });
  for (let attempt = 0; shards > 0 && attempt < 4; attempt++) {
    const { data } = await supabase.from('profiles').select('emerald_shards').eq('id', me).maybeSingle();
    if (!data) break;
    const balance = (data as { emerald_shards: number }).emerald_shards ?? 0;
    const { data: done } = await supabase.from('profiles').update({ emerald_shards: balance + shards }).eq('id', me).eq('emerald_shards', balance).select('id');
    if (done?.length) break;
  }
  return { shards, newBest };
}

export async function POST(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const me = auth.profileId;
  const body = await req.json().catch(() => null);
  const action = String(body?.action ?? '');
  const supabase = getSupabase();
  const { ready, run } = await activeRun(me);
  if (!ready) return notReady();
  if (run) await unstick(run);

  if (action === 'start') {
    const heroId = String(body?.heroId ?? '');
    if (!CHARACTERS.some((c) => c.id === heroId)) return bad('Pick a hero.');
    if (rarityOf(heroId) !== 'common') {
      const { data } = await supabase.from('profiles').select('nickname, owned_characters').eq('id', me).maybeSingle();
      const row = data as { nickname: string; owned_characters: string[] | null } | null;
      const owned = hasEverything(row?.nickname) ? godlyOwned(row?.owned_characters ?? []) : row?.owned_characters ?? [];
      if (!owned.includes(heroId)) return bad('You haven’t unlocked that hero.', 403);
    }
    await supabase.from('rift_runs').update({ status: 'over' }).eq('profile_id', me).eq('status', 'active');
    const { data: created, error } = await supabase
      .from('rift_runs')
      .insert({ profile_id: me, hero_id: heroId, seed: 1 + Math.floor(secureRandom() * 2147483000), floor: 0, status: 'active', boons: [], offered: null, in_floor: false, floor_started_at: null, rev: 0 })
      .select('*')
      .single();
    if (error || !created) return notReady();
    return NextResponse.json({ run: publicRun(created as unknown as Run) });
  }

  if (!run || run.id !== Number(body?.runId)) return bad('That run is over.', 409);
  const busy = () => bad('Your run changed at the same time. Reload the page.', 409);

  if (action === 'enter') {
    if (run.offered) return bad('Choose a boon first.');
    // (if you left a floor part-way, it simply starts again)
    return (await writeRun(run, { in_floor: true, floor_started_at: new Date().toISOString() })) ? NextResponse.json({ run: publicRun(run) }) : busy();
  }

  if (action === 'clear') {
    if (!run.in_floor || !run.floor_started_at) return bad('You’re not on a floor.');
    const timeMs = Number(body?.timeMs);
    const floor = run.floor + 1;
    const real = Date.now() - new Date(run.floor_started_at).getTime();
    // The floor has to have really been open that long, and nobody can cross it faster than the fastest hero walks.
    if (!Number.isFinite(timeMs) || timeMs <= 0 || timeMs > real + CLOCK_TOLERANCE_MS || timeMs < fastestPossibleMs(buildFloor(run.seed, floor)) || real < 1000) {
      await writeRun(run, { status: 'over' });
      return bad('That clear couldn’t be checked, so the run is over.');
    }
    if (!(await writeRun(run, { floor, in_floor: false, offered: offerBoons(run.boons, floor, secureRandom) }))) return busy();
    const reward = await recordClear(me, run);
    return NextResponse.json({ run: publicRun(run), ...reward });
  }

  if (action === 'pick') {
    const boon = String(body?.boon ?? '');
    if (!run.offered?.includes(boon)) return bad('That boon isn’t on offer.');
    return (await writeRun(run, { boons: [...run.boons, boon], offered: null })) ? NextResponse.json({ run: publicRun(run) }) : busy();
  }

  if (action === 'fall') {
    if (!(await writeRun(run, { status: 'over', in_floor: false }))) return busy();
    return NextResponse.json({ ...(await overview(me, null)), cleared: run.floor });
  }

  return bad('Unknown action.');
}
