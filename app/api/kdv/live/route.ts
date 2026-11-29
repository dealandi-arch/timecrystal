import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '../../../../lib/supabase';
import { requireSession } from '../../../../lib/collectionServer';
import { loadKdvRow, recordAppearances, saveOf, writeKdv } from '../../../../lib/kdvServer';
import { TOURNAMENT_REWARD } from '../../../../components/kdv/economy';
import { type BattleState, type Command, aiCommand, cleanCommand, playRound } from '../../../../components/kdv/engine';

export const dynamic = 'force-dynamic';

// A live tournament battle between two players.
//   GET ?id=            the match as you see it
//   POST { id, command } your orders for the next round
// The round plays when both orders are in. If your opponent takes more than 60 seconds after the round opened,
// the computer gives their orders so the match can't get stuck.
const ORDER_SECONDS = 60;

interface Row {
  id: number;
  tournament_id: number;
  a_id: string;
  b_id: string;
  status: 'waiting' | 'live' | 'done';
  state: BattleState | null;
  orders: { a?: Command; b?: Command } | null;
  round_started_at: string | null;
  winner_id: string | null;
  rev: number | null;
}

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

async function load(id: number): Promise<Row | null> {
  const { data, error } = await getSupabase().from('kdv_matches').select('*').eq('id', id).maybeSingle();
  return error || !data ? null : (data as unknown as Row);
}

// Saves a change only if nobody else changed the match in the meantime.
async function write(row: Row, patch: Record<string, unknown>): Promise<boolean> {
  const rev = row.rev ?? 0;
  const { data, error } = await getSupabase().from('kdv_matches').update({ ...patch, rev: rev + 1 }).eq('id', row.id).eq('rev', rev).select('id');
  return !error && !!data?.length;
}

// Both players earn Maromono when a tournament match ends, and their cards get it on their record.
async function payPlayers(row: Row, state: BattleState) {
  for (const [side, profileId] of [row.a_id, row.b_id].entries()) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const player = await loadKdvRow(profileId);
      if (!player) break;
      const save = saveOf(player);
      const result = state.winner === null ? 'draw' : state.winner === side ? 'win' : 'loss';
      save.maromono += TOURNAMENT_REWARD[result];
      recordAppearances(save, state.sides[side].field.map((f) => f.id), result === 'win');
      if (await writeKdv(profileId, player, save)) break;
    }
  }
}

async function advance(row: Row): Promise<Row> {
  if (row.status !== 'live' || !row.state) return row;
  const orders = row.orders ?? {};
  const late = !!row.round_started_at && Date.now() - new Date(row.round_started_at).getTime() > ORDER_SECONDS * 1000;
  if (!((orders.a && orders.b) || (late && (orders.a || orders.b)))) return row;
  const a = orders.a ?? aiCommand(row.state, 0);
  const b = orders.b ?? aiCommand(row.state, 1);
  const state = playRound(row.state, [a, b]);
  const patch: Record<string, unknown> = { state, orders: {}, round_started_at: new Date().toISOString() };
  if (state.over) {
    patch.status = 'done';
    patch.winner_id = state.winner === null ? null : state.winner === 0 ? row.a_id : row.b_id;
    patch.a_kos = state.sides[0].kos;
    patch.b_kos = state.sides[1].kos;
    patch.finished_at = new Date().toISOString();
  }
  // Only the request that actually saves the final round pays out, so nobody is paid twice.
  if ((await write(row, patch)) && state.over) await payPlayers(row, state);
  return (await load(row.id)) ?? row;
}

function view(row: Row, me: string) {
  const side: 0 | 1 = row.a_id === me ? 0 : 1;
  const orders = row.orders ?? {};
  const started = row.round_started_at ? new Date(row.round_started_at).getTime() : Date.now();
  // Your opponent's orders are never sent to you before the round is played.
  return {
    id: row.id,
    status: row.status,
    side,
    state: row.state,
    sent: !!(side === 0 ? orders.a : orders.b),
    opponentSent: !!(side === 0 ? orders.b : orders.a),
    secondsLeft: Math.max(0, Math.ceil((started + ORDER_SECONDS * 1000 - Date.now()) / 1000)),
  };
}

export async function GET(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const row = await load(Number(req.nextUrl.searchParams.get('id')));
  if (!row || (row.a_id !== auth.profileId && row.b_id !== auth.profileId)) return bad('That match doesn’t exist.', 404);
  return NextResponse.json(view(await advance(row), auth.profileId));
}

export async function POST(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const me = auth.profileId;
  const body = await req.json().catch(() => null);
  const id = Number(body?.id);
  for (let attempt = 0; attempt < 3; attempt++) {
    const row = await load(id);
    if (!row || (row.a_id !== me && row.b_id !== me)) return bad('That match doesn’t exist.', 404);
    if (row.status !== 'live' || !row.state) return NextResponse.json(view(row, me));
    const side: 0 | 1 = row.a_id === me ? 0 : 1;
    const key = side === 0 ? 'a' : 'b';
    if (row.orders?.[key]) return NextResponse.json(view(await advance(row), me)); // orders can't be changed once sent
    const orders = { ...(row.orders ?? {}), [key]: cleanCommand(row.state, side, body?.command) };
    if (!(await write(row, { orders }))) continue; // the other player wrote at the same moment: try again
    const fresh = (await load(id)) ?? row;
    return NextResponse.json(view(await advance(fresh), me));
  }
  return bad('The match was busy. Try again.', 409);
}
