import { NextRequest, NextResponse } from 'next/server';
import { getSupabase, isBackendConfigured } from '../../../lib/supabase';
import { requireSession } from '../../../lib/collectionServer';
import { SESSION_COOKIE_NAME, verifySessionToken } from '../../../lib/session';
import { RANKED_HEROES } from '../../../components/rpg/heroRank';

export const dynamic = 'force-dynamic';

const POINTS = [3, 2, 1]; // 1st, 2nd, 3rd
const PAGE = 1000;
const MAX_PLAYERS = 50000;
const VOTABLE = new Set(RANKED_HEROES.map((h) => h.id));

const notReady = () => NextResponse.json({ error: 'Voting isn’t set up yet. Run the latest supabase/schema.sql.' }, { status: 500 });

// A saved ballot, cleaned: up to 3 different heroes that can still be voted for.
function ballotOf(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((id): id is string => typeof id === 'string' && VOTABLE.has(id)))].slice(0, POINTS.length);
}

async function results(me: string | null) {
  const totals = new Map<string, { points: number; firsts: number }>();
  let voters = 0;
  let mine: string[] = [];
  for (let from = 0; from < MAX_PLAYERS; from += PAGE) {
    const { data, error } = await getSupabase().from('profiles').select('id, hero_votes').order('id', { ascending: true }).range(from, from + PAGE - 1);
    if (error) return null;
    const rows = (data ?? []) as { id: string; hero_votes: unknown }[];
    for (const row of rows) {
      const ballot = ballotOf(row.hero_votes);
      if (row.id === me) mine = ballot;
      if (!ballot.length) continue;
      voters++;
      ballot.forEach((heroId, i) => {
        const t = totals.get(heroId) ?? { points: 0, firsts: 0 };
        t.points += POINTS[i];
        if (i === 0) t.firsts++;
        totals.set(heroId, t);
      });
    }
    if (rows.length < PAGE) break;
  }
  // Most points first; ties go to the hero with more 1st-place votes.
  const standings = [...totals.entries()]
    .map(([heroId, t]) => ({ heroId, ...t }))
    .sort((a, b) => b.points - a.points || b.firsts - a.firsts || a.heroId.localeCompare(b.heroId));
  return { standings, voters, mine };
}

// The vote so far, plus your own ballot if you're signed in.
export async function GET(req: NextRequest) {
  if (!isBackendConfigured()) return NextResponse.json({ standings: [], voters: 0, mine: [] });
  const session = verifySessionToken(req.cookies.get(SESSION_COOKIE_NAME)?.value);
  const out = await results(session?.id ?? null);
  return out ? NextResponse.json(out) : notReady();
}

// Cast or change your vote. { picks: [first, second, third] }  One ballot per account.
export async function POST(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const body = await req.json().catch(() => null);
  const picks = ballotOf(body?.picks);
  if (!Array.isArray(body?.picks) || body.picks.length !== POINTS.length || picks.length !== POINTS.length) {
    return NextResponse.json({ error: 'Pick three different heroes.' }, { status: 400 });
  }
  const { data, error } = await getSupabase().from('profiles').update({ hero_votes: picks }).eq('id', auth.profileId).select('id');
  if (error || !data?.length) return notReady();
  const out = await results(auth.profileId);
  return out ? NextResponse.json(out) : notReady();
}
