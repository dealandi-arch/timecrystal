import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '../../../lib/supabase';
import { requireSession } from '../../../lib/collectionServer';
import { createRunTicket, readRunTicket } from '../../../lib/runCheck';
import { STACK_LEVEL_ID, replayTaps } from '../../../components/stack/replay';

export const dynamic = 'force-dynamic';

// Crystal Stack's world rank.
//   GET                                   the top 20, your best and your place
//   POST { action: 'start' }              a start ticket (a run has to have really taken as long as it says)
//   POST { action: 'submit', taps, ticket } the server replays your taps, so the score can't be typed in
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const notReady = () => bad('The Crystal Stack rank isn’t set up yet. The site owner has to run the new SQL.', 503);
const SLACK_MS = 2500;

async function board(me: string) {
  const supabase = getSupabase();
  const { data, error } = await supabase.from('stack_scores').select('profile_id, best').gt('best', 0).order('best', { ascending: false }).order('best_at', { ascending: true }).limit(20);
  if (error) return null;
  const rows = (data ?? []) as { profile_id: string; best: number }[];
  const { data: people } = rows.length ? await supabase.from('profiles').select('id, nickname, display_name').in('id', rows.map((r) => r.profile_id)) : { data: [] };
  const names = new Map(((people ?? []) as { id: string; nickname: string; display_name?: string | null }[]).map((p) => [p.id, p.display_name || p.nickname]));
  const { data: mine } = await supabase.from('stack_scores').select('best').eq('profile_id', me).maybeSingle();
  const best = (mine as { best: number } | null)?.best ?? 0;
  let place: number | null = null;
  if (best > 0) {
    const { count } = await supabase.from('stack_scores').select('profile_id', { count: 'exact', head: true }).gt('best', best);
    place = (count ?? 0) + 1;
  }
  return { best, place, top: rows.map((r) => ({ id: r.profile_id, name: names.get(r.profile_id) ?? 'A player', score: r.best })) };
}

export async function GET(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const out = await board(auth.profileId);
  return out ? NextResponse.json(out) : notReady();
}

export async function POST(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const me = auth.profileId;
  const body = await req.json().catch(() => null);
  if (body?.action === 'start') return NextResponse.json({ ticket: createRunTicket(me, STACK_LEVEL_ID) });
  if (body?.action !== 'submit') return bad('Unknown action.');

  const started = readRunTicket(body?.ticket, me, STACK_LEVEL_ID);
  if (started === null) return bad('That run couldn’t be checked. Reload and play again.');
  const replay = replayTaps(body?.taps);
  if (!replay.ok) return bad(replay.reason ?? 'That run couldn’t be checked.');
  // The run can't have lasted longer than the time since it was started.
  if (replay.lastTapMs > Date.now() - started + SLACK_MS) return bad('Those taps don’t match how long you really played.');
  const supabase = getSupabase();
  if (replay.score <= 0) return NextResponse.json({ score: 0, ...(await board(me)) });

  const { data: old, error } = await supabase.from('stack_scores').select('best').eq('profile_id', me).maybeSingle();
  if (error) return notReady();
  const best = (old as { best: number } | null)?.best ?? 0;
  const at = new Date().toISOString();
  if (replay.score > best) await supabase.from('stack_scores').upsert({ profile_id: me, best: replay.score, best_at: at });
  // Every run is kept with its time, so a season's best can be told apart from an old one (for division points).
  await supabase.from('stack_runs').insert({ profile_id: me, score: replay.score, at });
  return NextResponse.json({ score: replay.score, newBest: replay.score > best, ...(await board(me)) });
}
