import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '../../../../lib/supabase';
import { loadWorld, requireWorld, teamOf, teamsEvent } from '../../../../lib/worldServer';
import { TEAMS, isTeam } from '../../../../components/world/teams';

export const dynamic = 'force-dynamic';

// Teams Battle.
//   GET                       the event, your team, each team's points and members, and the top players
//   POST { action: 'join', team }   pick your team for this season (once)
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function GET(req: NextRequest) {
  const auth = await requireWorld(req);
  if (!auth.ok) return auth.response;
  const event = await teamsEvent();
  const { data, error } = await getSupabase().from('world_teams').select('profile_id, team, points, name, season').eq('season', event.season).order('points', { ascending: false }).limit(1000);
  if (error) return NextResponse.json({ event, ready: false, mine: null, teams: TEAMS.map((t) => ({ id: t.id, points: 0, members: 0 })), top: [] });
  const rows = (data ?? []) as { profile_id: string; team: string; points: number; name: string }[];
  const teams = TEAMS.map((t) => ({ id: t.id, points: rows.filter((r) => r.team === t.id).reduce((n, r) => n + r.points, 0), members: rows.filter((r) => r.team === t.id).length }));
  const mine = rows.find((r) => r.profile_id === auth.profileId);
  return NextResponse.json({ event, ready: true, mine: mine ? { team: mine.team, points: mine.points } : null, teams, top: rows.slice(0, 10).map((r) => ({ name: r.name, team: r.team, points: r.points })) });
}

export async function POST(req: NextRequest) {
  const auth = await requireWorld(req);
  if (!auth.ok) return auth.response;
  const body = await req.json().catch(() => null);
  if (body?.action !== 'join') return bad('Unknown action.');
  if (!isTeam(body?.team)) return bad('Pick one of the four teams.');
  const event = await teamsEvent();
  if (!event.active) return bad('Teams Battle isn’t on right now.');
  if (await teamOf(auth.profileId, event.season)) return bad('You’ve already picked your team this season.');
  const { name } = await loadWorld(auth.profileId);
  const { error } = await getSupabase().from('world_teams').upsert({ profile_id: auth.profileId, team: body.team, points: 0, season: event.season, name });
  if (error) return bad('Teams Battle isn’t set up yet. The site owner has to run the new SQL.', 503);
  const team = TEAMS.find((t) => t.id === body.team)!;
  return NextResponse.json({ message: `${team.icon} You joined ${team.name}! ${team.motto}`, mine: { team: team.id, points: 0 } });
}
