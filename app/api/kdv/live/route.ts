import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '../../../../lib/collectionServer';
import { type MatchRow, type Tournament, advanceMatch, entriesOf, loadMatch, loadTournament, settingsOf, teamNameOf, tick, writeMatch } from '../../../../lib/tourneyServer';
import { cleanCommand } from '../../../../components/kdv/engine';
import { isAI } from '../../../../components/kdv/tourney';

export const dynamic = 'force-dynamic';

// A live tournament battle.
//   GET ?id=            the match as you see it
//   POST { id, command } your orders for the next round
// The round plays when the orders are in. If a player takes longer than the tournament allows, the computer gives
// their orders so the match can't get stuck.

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const secondsUntil = (time: number) => Math.max(0, Math.ceil((time - Date.now()) / 1000));

async function view(row: MatchRow, t: Tournament, me: string) {
  const side: 0 | 1 = row.a_id === me ? 0 : 1;
  const orders = row.orders ?? {};
  const settings = settingsOf(t);
  const started = row.round_started_at ? new Date(row.round_started_at).getTime() : Date.now();
  const opponent = side === 0 ? row.b_id : row.a_id;
  // Your opponent's orders are never sent to you before the round is played.
  return {
    id: row.id,
    status: row.status,
    side,
    state: row.state,
    sent: !!(side === 0 ? orders.a : orders.b),
    opponentSent: isAI(opponent) || !!(side === 0 ? orders.b : orders.a),
    opponentIsAI: isAI(opponent),
    opponentName: teamNameOf(opponent, await entriesOf(t.id)),
    orderSeconds: settings.orderSeconds,
    secondsLeft: secondsUntil(started + settings.orderSeconds * 1000),
    arriveSeconds: row.status === 'waiting' && row.deadline ? secondsUntil(new Date(row.deadline).getTime()) : null,
    forfeit: row.forfeit ?? null,
    youWon: row.status === 'done' ? row.winner_id === me : null,
    draw: row.status === 'done' && !row.winner_id && row.forfeit !== 'both',
  };
}

// Brings the match (and its tournament) up to date, then returns it.
async function refresh(id: number, me: string) {
  let row = await loadMatch(id);
  if (!row || (row.a_id !== me && row.b_id !== me)) return null;
  let t = await loadTournament(row.tournament_id);
  if (!t) return null;
  if (t.plan) await tick(t.id);
  row = (await loadMatch(id)) ?? row;
  if (!t.plan) row = await advanceMatch(row, t); // older tournaments have no rounds to move on
  t = (await loadTournament(row.tournament_id)) ?? t;
  return { row, t };
}

export async function GET(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const found = await refresh(Number(req.nextUrl.searchParams.get('id')), auth.profileId);
  return found ? NextResponse.json(await view(found.row, found.t, auth.profileId)) : bad('That match doesn’t exist.', 404);
}

export async function POST(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const me = auth.profileId;
  const body = await req.json().catch(() => null);
  const id = Number(body?.id);
  for (let attempt = 0; attempt < 3; attempt++) {
    const row = await loadMatch(id);
    if (!row || (row.a_id !== me && row.b_id !== me)) return bad('That match doesn’t exist.', 404);
    const t = await loadTournament(row.tournament_id);
    if (!t) return bad('That match doesn’t exist.', 404);
    if (row.status !== 'live' || !row.state) return NextResponse.json(await view(row, t, me));
    const side: 0 | 1 = row.a_id === me ? 0 : 1;
    const slot = side === 0 ? 'a' : 'b';
    if (!row.orders?.[slot]) {
      // orders can't be changed once sent
      const orders = { ...(row.orders ?? {}), [slot]: cleanCommand(row.state, side, body?.command) };
      if (!(await writeMatch(row, { orders }))) continue; // the other player wrote at the same moment: try again
    }
    const after = await advanceMatch((await loadMatch(id)) ?? row, t);
    if (after.status === 'done' && t.plan) await tick(t.id);
    return NextResponse.json(await view(after, t, me));
  }
  return bad('The match was busy. Try again.', 409);
}
