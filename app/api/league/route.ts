import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '../../../lib/supabase';
import { requireSession } from '../../../lib/collectionServer';
import { isGodly, logAdmin } from '../../../lib/admin';
import { godlyLevels, godlyOwned, hasEverything } from '../../../lib/maxedAccounts';
import { totalPower } from '../../../lib/playerRank';
import { getLevel } from '../../../components/rpg/levels';
import { type Finals, SEASON_DAYS, type Tie, countingFights, legWinner, tierToJoin, zoneOf } from '../../../components/league/rules';
import { type Season, advanceFinals, endSeason, fightsBetween, latestSeasons, levelsFor, membersOf, tablesOf, tickLeague, timesOf } from '../../../lib/leagueServer';

export const dynamic = 'force-dynamic';

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const notReady = () => bad('Leagues aren’t set up yet. The site owner has to run the new SQL.', 503);
const levelInfo = (id: number) => ({ id, name: getLevel(id)?.name ?? `Level ${id}` });

interface Person {
  id: string;
  nickname: string;
  display_name?: string | null;
  owned_characters: string[] | null;
  character_levels: Record<string, number> | null;
}

async function peopleOf(ids: string[]) {
  const out = new Map<string, { name: string; power: number }>();
  if (!ids.length) return out;
  const supabase = getSupabase();
  const { data } = await supabase.from('profiles').select('id, nickname, display_name, owned_characters, character_levels').in('id', ids);
  const rows = (data ?? (await supabase.from('profiles').select('id, nickname, owned_characters, character_levels').in('id', ids)).data ?? []) as unknown as Person[];
  for (const p of rows) {
    const maxed = hasEverything(p.nickname);
    const owned = maxed ? godlyOwned(p.owned_characters ?? []) : p.owned_characters ?? [];
    const levels = maxed ? godlyLevels(p.character_levels ?? {}) : p.character_levels ?? {};
    out.set(p.id, { name: p.display_name || p.nickname, power: totalPower(owned, (h) => levels[h] ?? 1) });
  }
  return out;
}

// A finals round, with how each tie stands so far.
async function finalsView(season: Season, finals: Finals, me: string) {
  const live = finals.stage !== 'done';
  const times = live && finals.mode === 'race' ? await timesOf(season.id, finals.stage as 'semi' | 'final') : {};
  const levels = live ? levelsFor(season, finals.stage as 'semi' | 'final') : null;
  const fights = live && finals.mode === 'pvp' ? await fightsBetween(finals.ties.flatMap((t) => [t.a, t.b]), finals.startedAt, finals.deadline) : [];
  const ids = [...new Set([...finals.ties, ...finals.semis].flatMap((t) => [t.a, t.b]).concat(finals.champion ? [finals.champion] : []))];
  const people = await peopleOf(ids);
  const name = (id: string | null) => (id ? people.get(id)?.name ?? 'A player' : null);
  const tie = (t: Tie, current: boolean) => {
    let a = 0;
    let b = 0;
    let legTimes: { a: (number | null)[]; b: (number | null)[] } | null = null;
    if (current && finals.mode === 'race' && levels) {
      legTimes = { a: levels.map((l) => times[t.a]?.[l] ?? null), b: levels.map((l) => times[t.b]?.[l] ?? null) };
      legTimes.a.forEach((mine, i) => {
        const w = legWinner(mine, legTimes!.b[i]);
        if (w === 'a') a++;
        if (w === 'b') b++;
      });
    } else if (current) {
      for (const f of countingFights([t.a, t.b], fights)) {
        if (f.winner === t.a) a++;
        else b++;
      }
    }
    return { a: t.a, b: t.b, aName: name(t.a), bName: name(t.b), winner: t.winner, legs: current && live ? { a, b } : null, times: legTimes, mine: t.a === me || t.b === me };
  };
  return {
    season: season.number,
    mode: finals.mode,
    stage: finals.stage,
    deadline: finals.deadline,
    levels: levels && finals.mode === 'race' ? levels.map(levelInfo) : null,
    semis: finals.semis.map((t) => tie(t, false)),
    ties: finals.ties.map((t) => tie(t, true)),
    champion: name(finals.champion),
  };
}

async function overview(me: string) {
  await tickLeague();
  const { ready, running, past } = await latestSeasons();
  if (!ready) return null;
  const godly = await isGodly(me);
  const shownFinals = past.find((s) => s.status === 'finals' && s.finals) ?? past.find((s) => s.finals) ?? null;
  const finals = shownFinals?.finals ? await finalsView(shownFinals, shownFinals.finals, me) : null;
  const olderFinals = past.filter((s) => s.status === 'finals' && s.finals && s.id !== shownFinals?.id);
  if (!running) return { me, godly, season: null, joined: false, myTier: null, tiers: [], finals, moreFinals: [] };
  const members = await membersOf(running.id);
  const tables = await tablesOf(running, members);
  const people = await peopleOf(members.map((m) => m.profile_id));
  const mine = members.find((m) => m.profile_id === me);
  const tierCount = tables.length;
  return {
    me,
    godly,
    season: { number: running.number, endsAt: running.ends_at, days: SEASON_DAYS, levels: levelsFor(running, 'season').map(levelInfo) },
    joined: !!mine,
    myTier: mine?.tier ?? null,
    tiers: tables.map((t) => ({
      tier: t.tier,
      mode: t.mode,
      rows: t.rows.map((r, i) => ({
        ...r,
        position: i + 1,
        name: people.get(r.id)?.name ?? 'A player',
        power: people.get(r.id)?.power ?? 0,
        zone: zoneOf(i + 1, t.rows.length, t.tier, tierCount),
      })),
    })),
    finals,
    moreFinals: await Promise.all(olderFinals.map((s) => finalsView(s, s.finals!, me))),
  };
}

export async function GET(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const out = await overview(auth.profileId);
  return out ? NextResponse.json(out) : notReady();
}

// POST { action }
//   join, leave
//   Godly Admin only: setMode { tier, mode }, endSeason, advanceFinals
export async function POST(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const me = auth.profileId;
  const body = await req.json().catch(() => null);
  const action = String(body?.action ?? '');
  const supabase = getSupabase();
  await tickLeague();
  const { ready, running, past } = await latestSeasons();
  if (!ready) return notReady();
  const reply = async (message: string) => {
    const out = await overview(me);
    return out ? NextResponse.json({ ...out, message }) : notReady();
  };

  if (action === 'join') {
    let season = running;
    if (!season) {
      const now = new Date();
      // (the database allows only one running season, so two first joiners can't make two)
      await supabase.from('league_seasons').insert({ number: (past[0]?.number ?? 0) + 1, status: 'running', starts_at: now.toISOString(), ends_at: new Date(now.getTime() + SEASON_DAYS * 86400000).toISOString(), modes: past[0]?.modes ?? {}, finals: null, rev: 0 });
      season = (await latestSeasons()).running;
      if (!season) return notReady();
    }
    const members = await membersOf(season.id);
    if (members.some((m) => m.profile_id === me)) return bad('You’re already in the league.');
    const sizes: Record<number, number> = {};
    for (const m of members) sizes[m.tier] = (sizes[m.tier] ?? 0) + 1;
    const tier = tierToJoin(sizes);
    const { error } = await supabase.from('league_members').insert({ season_id: season.id, profile_id: me, tier, joined_at: new Date().toISOString() });
    return error ? bad('That didn’t work. Try again.', 409) : reply(`Welcome to League ${tier}!`);
  }

  if (action === 'leave') {
    if (!running) return bad('There’s no season to leave.');
    await supabase.from('league_members').delete().eq('season_id', running.id).eq('profile_id', me);
    await supabase.from('league_times').delete().eq('season_id', running.id).eq('profile_id', me);
    return reply('You left the league. You can join again; you’d start in the lowest league.');
  }

  if (!['setMode', 'endSeason', 'advanceFinals'].includes(action)) return bad('Unknown action.');
  if (!(await isGodly(me))) return bad('Only the Godly Admin runs the leagues.', 403);

  if (action === 'setMode') {
    const tier = Number(body?.tier);
    const mode = body?.mode;
    if (!running || !Number.isInteger(tier) || tier < 1 || tier > 99 || (mode !== 'race' && mode !== 'pvp')) return bad('Pick a league and its rules.');
    await supabase.from('league_seasons').update({ modes: { ...(running.modes ?? {}), [String(tier)]: mode }, rev: running.rev + 1 }).eq('id', running.id).eq('rev', running.rev);
    return reply(`League ${tier} is now a ${mode === 'race' ? 'race' : 'PvP'} league.`);
  }

  if (action === 'endSeason') {
    if (!running) return bad('No season is running.');
    const done = await endSeason(running);
    if (done) await logAdmin(me, me, 'endLeagueSeason', `season ${running.number}`);
    return done ? reply(`Season ${running.number} is over.`) : bad('The season just changed. Try again.', 409);
  }

  const waiting = past.find((s) => s.status === 'finals');
  if (!waiting) return bad('No finals are being played.');
  const done = await advanceFinals(waiting);
  if (done) await logAdmin(me, me, 'advanceLeagueFinals', `season ${waiting.number}`);
  return done ? reply('That finals round is decided.') : bad('The finals just changed. Try again.', 409);
}
