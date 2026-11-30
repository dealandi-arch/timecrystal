import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '../../../../lib/supabase';
import { requireSession } from '../../../../lib/collectionServer';
import { isGodly } from '../../../../lib/admin';
import { addNotification } from '../../../../lib/notify';
import { kdvNotReady, loadKdvRow, saveOf } from '../../../../lib/kdvServer';
import {
  type Entry,
  type MatchRow,
  type Tournament,
  TOURNAMENT_COLUMNS,
  entriesOf,
  loadMatch,
  loadTournament,
  settingsOf,
  settleRound,
  startBattle,
  teamNameOf,
  tick,
  tickRunning,
  writeMatch,
} from '../../../../lib/tourneyServer';
import { newBattle } from '../../../../components/kdv/engine';
import { aiSquad, squadComplete, squadOverall, yourSquad } from '../../../../components/kdv/league';
import { merchValue } from '../../../../components/kdv/economy';
import { aiTeamId, cleanSettings, describeSettings, drawAI, isAI, roundName, startPlan, table } from '../../../../components/kdv/tourney';

export const dynamic = 'force-dynamic';

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const LIST_COLUMNS = 'id, tournament_id, a_id, b_id, status, winner_id, a_kos, b_kos, round, stage, group_no, leg, deadline, a_here, b_here, forfeit';

const aiOverall = (id: string) => {
  const field = aiSquad(aiTeamId(id)).field;
  return Math.round(field.reduce((n, p) => n + p.ovr, 0) / field.length);
};

async function overview(me: string) {
  const supabase = getSupabase();
  const { data: list, error } = await supabase.from('kdv_tournaments').select(TOURNAMENT_COLUMNS).order('id', { ascending: false }).limit(8);
  if (error) return null;
  const tournaments = (list ?? []) as unknown as Tournament[];
  const ids = tournaments.map((t) => t.id);
  const entries = ids.length ? (((await supabase.from('kdv_entries').select('tournament_id, profile_id, team').in('tournament_id', ids)).data ?? []) as Entry[]) : [];
  const matches = ids.length ? (((await supabase.from('kdv_matches').select(LIST_COLUMNS).in('tournament_id', ids)).data ?? []) as unknown as MatchRow[]) : [];
  const playerIds = [...new Set(entries.map((e) => e.profile_id))];
  const people = playerIds.length ? (((await supabase.from('profiles').select('id, nickname').in('id', playerIds)).data ?? []) as { id: string; nickname: string }[]) : [];
  const names = new Map(people.map((p) => [p.id, p.nickname]));

  return {
    me,
    godly: await isGodly(me),
    tournaments: tournaments.map((t) => {
      const settings = settingsOf(t);
      const plan = t.plan;
      const mine = entries.filter((e) => e.tournament_id === t.id);
      const played = matches.filter((m) => m.tournament_id === t.id);
      const everyone = plan ? plan.seeds : mine.map((e) => e.profile_id);
      const info = (id: string) => {
        const entry = mine.find((e) => e.profile_id === id);
        return {
          id,
          teamName: teamNameOf(id, mine),
          player: isAI(id) ? 'Computer' : names.get(id) ?? 'Unknown',
          overall: isAI(id) ? aiOverall(id) : entry ? squadOverall(entry.team.picks, settings.upgrades ? entry.team.cards : undefined) : 0,
        };
      };
      // A pure knockout has no table.
      const groups = plan?.groups.length ? plan.groups : settings.format === 'knockout' && plan ? [] : [everyone];
      return {
        id: t.id,
        name: t.name,
        status: t.status,
        settings,
        about: describeSettings(settings),
        champion: t.champion,
        championId: t.champion_id,
        round: plan ? { number: plan.round, name: roundName(plan) } : null,
        legacy: t.status === 'running' && !plan,
        joined: mine.some((e) => e.profile_id === me),
        players: mine.length,
        teams: everyone.map(info),
        groups: groups.map((members) =>
          table(
            members,
            played.map((m) => ({ ...m, stage: m.stage ?? 'league' })),
            plan?.seeds ?? everyone
          ).map((r) => ({ ...r, ...info(r.id) }))
        ),
        // The knockout, the round being played, and your own matches. (Older league results are in the tables.)
        matches: played
          .filter((m) => m.stage === 'knockout' || m.a_id === me || m.b_id === me || (!!plan && m.round === plan.round))
          .sort((a, b) => a.round - b.round || a.id - b.id)
          .map((m) => ({
            id: m.id,
            round: m.round,
            stage: m.stage,
            leg: m.leg,
            a: m.a_id,
            b: m.b_id,
            aName: teamNameOf(m.a_id, mine),
            bName: teamNameOf(m.b_id, mine),
            aKos: m.a_kos,
            bKos: m.b_kos,
            status: m.status,
            winner: m.winner_id,
            forfeit: m.forfeit,
            deadline: m.deadline,
            mine: m.a_id === me || m.b_id === me,
            iAmHere: m.a_id === me ? !!m.a_here : m.b_id === me ? !!m.b_here : false,
            theyAreHere: m.a_id === me ? !!m.b_here : !!m.a_here,
          })),
      };
    }),
  };
}

export async function GET(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  try {
    await tickRunning();
  } catch {
    /* shown as not ready below */
  }
  const out = await overview(auth.profileId);
  return out ? NextResponse.json(out) : kdvNotReady();
}

// POST { action, id, ... }
//   Godly Admin only: create { name, settings }, start { id }, settle { id }, finish { id }
//   Players: join { id }, leave { id }, arrive { id, matchId }, play { id, opponentId } (older tournaments)
export async function POST(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const me = auth.profileId;
  const body = await req.json().catch(() => null);
  const action = String(body?.action ?? '');
  const supabase = getSupabase();
  const reply = async (extra: Record<string, unknown> = {}) => {
    const out = await overview(me);
    return out ? NextResponse.json({ ...out, ...extra }) : kdvNotReady();
  };

  if (['create', 'start', 'settle', 'finish'].includes(action) && !(await isGodly(me))) return bad('Only the Godly Admin can organise tournaments.', 403);

  if (action === 'create') {
    const name = String(body?.name ?? '').replace(/\s+/g, ' ').trim();
    if (name.length < 3 || name.length > 40) return bad('Give the tournament a name of 3 to 40 characters.');
    const { error } = await supabase.from('kdv_tournaments').insert({ name, status: 'signup', created_by: me, settings: cleanSettings(body?.settings) });
    return error ? kdvNotReady() : reply({ message: `“${name}” is open for sign-ups.` });
  }

  const id = Number(body?.id);
  const t = await loadTournament(id);
  if (!t) return bad('That tournament doesn’t exist.', 404);
  const settings = settingsOf(t);

  if (action === 'start') {
    if (t.status !== 'signup') return bad('That tournament has already started.');
    const entries = await entriesOf(id);
    if (entries.length < 1) return bad('At least one real player has to join first.');
    const computers = settings.includeAI ? drawAI(Math.max(0, settings.size - entries.length)) : [];
    if (entries.length + computers.length < 2) return bad('At least two teams are needed. Wait for more players, or make one with computer teams.');
    // Seeded by squad strength (luck settles ties).
    const strength = new Map<string, number>([
      ...entries.map((e): [string, number] => [e.profile_id, squadOverall(e.team.picks, settings.upgrades ? e.team.cards : undefined)]),
      ...computers.map((c): [string, number] => [c, aiOverall(c)]),
    ]);
    const luck = new Map([...strength.keys()].map((k) => [k, Math.random()]));
    const seeds = [...strength.keys()].sort((a, b) => strength.get(b)! - strength.get(a)! || luck.get(a)! - luck.get(b)!);
    const rev = t.rev ?? 0;
    const { data, error } = await supabase
      .from('kdv_tournaments')
      .update({ status: 'running', started_at: new Date().toISOString(), plan: startPlan(seeds, settings), rev: rev + 1 })
      .eq('id', id)
      .eq('rev', rev)
      .select('id');
    if (error) return kdvNotReady();
    if (!data?.length) return bad('That tournament just changed. Try again.', 409);
    await tick(id); // the first matchups are drawn straight away
    return reply({ message: `The tournament has started with ${seeds.length} teams.` });
  }

  if (action === 'settle') {
    if (t.status !== 'running') return bad('This tournament isn’t being played right now.');
    const count = await settleRound(t);
    return reply({ message: count ? `The computer played out ${count} match${count === 1 ? '' : 'es'}.` : 'Nothing was waiting.' });
  }

  if (action === 'finish') {
    if (t.status === 'finished') return bad('It’s already finished.');
    await supabase.from('kdv_tournaments').update({ status: 'finished', finished_at: new Date().toISOString(), rev: (t.rev ?? 0) + 1 }).eq('id', id);
    return reply({ message: 'The tournament is finished. When it’s ended early there’s no champion or prize.' });
  }

  if (action === 'join') {
    if (t.status !== 'signup') return bad('Sign-ups are closed.');
    const row = await loadKdvRow(me);
    if (!row) return kdvNotReady();
    const save = saveOf(row);
    if (!squadComplete(save.picks)) return bad('Pick all 7 starters and 3 subs before joining.');
    const entries = await entriesOf(id);
    if (!entries.some((e) => e.profile_id === me) && entries.length >= settings.size) return bad('This tournament is full.');
    // The squad is locked in as it is when you join. Leave and join again to change it before the start.
    await supabase.from('kdv_entries').delete().eq('tournament_id', id).eq('profile_id', me);
    // Upgrades, evolutions and your crest come with you (one-match boosts don't).
    const cards = Object.fromEntries(Object.values(save.picks).filter((c) => save.cards[c]).map((c) => [c, save.cards[c]]));
    const { error } = await supabase.from('kdv_entries').insert({ tournament_id: id, profile_id: me, team: { teamName: save.teamName, picks: save.picks, cards, crest: merchValue(save.equipped, 'crest') } });
    return error
      ? kdvNotReady()
      : reply({ message: `You’re in. Your squad is locked in.${settings.live ? ` It’s a live tournament: once it starts you have ${settings.noShowMinutes} minutes to arrive for each match.` : ''}` });
  }

  if (action === 'leave') {
    if (t.status !== 'signup') return bad('You can’t leave after it has started.');
    await supabase.from('kdv_entries').delete().eq('tournament_id', id).eq('profile_id', me);
    return reply({ message: 'You left the tournament.' });
  }

  if (action === 'arrive') {
    if (t.status !== 'running') return bad('This tournament isn’t being played right now.');
    await tick(id); // someone out of time is dealt with first
    const matchId = Number(body?.matchId);
    for (let attempt = 0; attempt < 4; attempt++) {
      const match = await loadMatch(matchId);
      if (!match || match.tournament_id !== id || (match.a_id !== me && match.b_id !== me)) return bad('That isn’t your match.', 404);
      if (match.status !== 'waiting') return reply({ matchId });
      const side = match.a_id === me ? 'a' : 'b';
      const opponent = side === 'a' ? match.b_id : match.a_id;
      if (side === 'a' ? match.b_here : match.a_here) {
        if (await startBattle(match, t, await entriesOf(id))) return reply({ matchId });
        continue;
      }
      if (side === 'a' ? match.a_here : match.b_here) return reply({ matchId });
      if (!(await writeMatch(match, side === 'a' ? { a_here: true } : { b_here: true }))) continue;
      await addNotification(opponent, 'info', `⚔️ ${teamNameOf(me, await entriesOf(id))} is waiting for you`, `Your ${t.name} match is ready. Open the Cup of Unity, go to Tournaments and press Join.`);
      return reply({ matchId });
    }
    return bad('The match was busy. Try again.', 409);
  }

  // Tournaments started before settings existed: pick an opponent and play.
  if (action === 'play') {
    if (t.status !== 'running' || t.plan) return bad('Join your match from the list instead.');
    const opponentId = String(body?.opponentId ?? '');
    const entries = await entriesOf(id);
    const mine = entries.find((e) => e.profile_id === me);
    const theirs = entries.find((e) => e.profile_id === opponentId);
    if (!mine || !theirs || opponentId === me) return bad('Pick another player in this tournament.');
    const { data: both } = await supabase.from('kdv_matches').select('*').eq('tournament_id', id).in('a_id', [me, opponentId]).in('b_id', [me, opponentId]);
    const existing = (both ?? [])[0] as MatchRow | undefined;
    if (!existing) {
      const { data, error } = await supabase.from('kdv_matches').insert({ tournament_id: id, a_id: me, b_id: opponentId, status: 'waiting' }).select('id').single();
      if (error || !data) return bad('Your opponent may have just opened this match. Try again.', 409);
      await addNotification(opponentId, 'info', `⚔️ ${mine.team.teamName} is ready to play you`, `Your ${t.name} match is waiting. Open the Cup of Unity, go to Tournaments, and press Play.`);
      return reply({ matchId: (data as { id: number }).id });
    }
    if (existing.status === 'done') return bad('You’ve already played this match.');
    if (existing.status === 'waiting' && existing.a_id !== me) {
      const first = entries.find((e) => e.profile_id === existing.a_id)!;
      const second = entries.find((e) => e.profile_id === existing.b_id)!;
      const squadOf = (e: Entry) => yourSquad(e.team.teamName, e.team.picks, { cards: e.team.cards, crest: e.team.crest });
      await supabase.from('kdv_matches').update({ status: 'live', state: newBattle(squadOf(first), squadOf(second)), orders: {}, round_started_at: new Date().toISOString() }).eq('id', existing.id).eq('status', 'waiting');
    }
    return reply({ matchId: existing.id });
  }

  return bad('Unknown action.');
}
