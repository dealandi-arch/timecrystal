import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '../../../lib/supabase';
import { requireSession } from '../../../lib/collectionServer';
import { replayTaps } from '../../../components/stack/replay';

export const dynamic = 'force-dynamic';

// Crystal Stack's world rank.
//   GET                                   the top 20, your best and your place
//   POST { action: 'submit', score }      save a finished tower (your best, and the run for division points)
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const notReady = () => bad('The Crystal Stack rank isn’t set up yet. The site owner has to run the new SQL.', 503);
const MAX_SCORE = 100000; // just a sanity bound for the number column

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
  // older pages still ask for a start ticket first: hand one out, it isn't checked any more
  if (body?.action === 'start') return NextResponse.json({ ticket: 'ok' });
  if (body?.action !== 'submit') return bad('Unknown action.');

  // No cheat checks: the score your game shows is the score that's saved. (Taps, when sent, are only used if
  // no score came with them.)
  const claimed = Math.floor(Number(body?.score));
  const score = Number.isFinite(claimed) && claimed >= 0 ? Math.min(claimed, MAX_SCORE) : replayTaps(body?.taps).score;
  if (score <= 0) {
    const out = await board(me);
    return out ? NextResponse.json({ score: 0, ...out }) : notReady();
  }
  const supabase = getSupabase();
  const { data: old, error } = await supabase.from('stack_scores').select('best').eq('profile_id', me).maybeSingle();
  if (error) return notReady();
  const best = (old as { best: number } | null)?.best ?? 0;
  const at = new Date().toISOString();
  if (score > best) {
    const saved = await supabase.from('stack_scores').upsert({ profile_id: me, best: score, best_at: at });
    if (saved.error) return bad('Your best couldn’t be saved. It will be sent again.', 500);
  }
  // Every run is kept with its time, so a season's best can be told apart from an old one (for division points).
  await supabase.from('stack_runs').insert({ profile_id: me, score, at });
  const out = await board(me);
  return NextResponse.json({ score, newBest: score > best, ...(out ?? {}) });
}
