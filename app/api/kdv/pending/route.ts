import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '../../../../lib/supabase';
import { requireSession } from '../../../../lib/collectionServer';
import { entriesOf, teamNameOf, tickRunning } from '../../../../lib/tourneyServer';
import { tickLeague } from '../../../../lib/leagueServer';

export const dynamic = 'force-dynamic';

// The quiet check every signed-in player's page makes: it moves live tournaments along, and says whether a match
// of yours is waiting for you.
export async function GET(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const me = auth.profileId;
  try {
    await tickRunning();
    await tickLeague().catch(() => {}); // seasons start and end on their own
    const supabase = getSupabase();
    const open = async (side: 'a_id' | 'b_id') =>
      ((await supabase.from('kdv_matches').select('id, tournament_id, a_id, b_id, status, deadline, a_here, b_here').eq(side, me).in('status', ['waiting', 'live']).limit(20)).data ?? []) as {
        id: number;
        tournament_id: number;
        a_id: string;
        b_id: string;
        status: string;
        deadline: string | null;
        a_here: boolean;
        b_here: boolean;
      }[];
    // Only live matches have a deadline; those are the urgent ones.
    const urgent = [...(await open('a_id')), ...(await open('b_id'))].filter((m) => m.deadline).sort((a, b) => a.deadline!.localeCompare(b.deadline!));
    const m = urgent[0];
    if (!m) return NextResponse.json({ match: null });
    const { data: t } = await supabase.from('kdv_tournaments').select('name, status').eq('id', m.tournament_id).maybeSingle();
    if (!t || (t as { status: string }).status !== 'running') return NextResponse.json({ match: null });
    const entries = await entriesOf(m.tournament_id);
    return NextResponse.json({
      match: {
        id: m.id,
        tournamentId: m.tournament_id,
        tournament: (t as { name: string }).name,
        opponent: teamNameOf(m.a_id === me ? m.b_id : m.a_id, entries),
        playing: m.status === 'live',
        here: m.a_id === me ? m.a_here : m.b_here,
        secondsLeft: Math.max(0, Math.ceil((new Date(m.deadline!).getTime() - Date.now()) / 1000)),
      },
    });
  } catch {
    return NextResponse.json({ match: null }); // tournaments not set up yet
  }
}
