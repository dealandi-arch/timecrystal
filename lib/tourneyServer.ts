import { getSupabase } from './supabase';
import { addNotification } from './notify';
import { loadKdvRow, recordAppearances, saveOf, writeKdv } from './kdvServer';
import { TOURNAMENT_REWARD, type CardProgress } from '../components/kdv/economy';
import { type BattleState, type Command, type SquadEntry, aiCommand, autoPlay, fullTimeScore, newBattle, playRound } from '../components/kdv/engine';
import { aiSquad, yourSquad } from '../components/kdv/league';
import { type Pairing, type Plan, type Settings, type Stage, aiName, aiTeamId, cleanSettings, isAI, nextPlan, roundName } from '../components/kdv/tourney';

// Runs tournaments. There's no timer on the server: whenever anyone looks (the tournament page, a match, or the
// quiet check every signed-in player's page makes), whatever is due happens: no-shows are forfeited, slow orders
// are given by the computer, and the next round is drawn.

export interface TeamSheet {
  teamName: string;
  picks: Record<string, string>;
  cards?: Record<string, CardProgress>;
  crest?: string;
}
export interface Entry {
  tournament_id: number;
  profile_id: string;
  team: TeamSheet;
}
export interface MatchRow {
  id: number;
  tournament_id: number;
  a_id: string;
  b_id: string;
  status: 'waiting' | 'live' | 'done';
  winner_id: string | null;
  a_kos: number;
  b_kos: number;
  state: BattleState | null;
  orders: { a?: Command; b?: Command } | null;
  round_started_at: string | null;
  rev: number | null;
  round: number;
  stage: Stage;
  group_no: number;
  leg: number;
  deadline: string | null;
  a_here: boolean;
  b_here: boolean;
  forfeit: 'a' | 'b' | 'both' | null;
}
export interface Tournament {
  id: number;
  name: string;
  status: 'signup' | 'running' | 'finished';
  settings: Partial<Settings> | null;
  plan: Plan | null; // empty for tournaments started before tournament settings existed
  rev: number | null;
  champion: string | null;
  champion_id: string | null;
  created_at: string;
}
export const TOURNAMENT_COLUMNS = 'id, name, status, settings, plan, rev, champion, champion_id, created_at';

export const settingsOf = (t: Tournament): Settings =>
  // An older tournament (no settings saved) is a one-leg league played any time.
  t.settings && Object.keys(t.settings).length ? cleanSettings(t.settings) : cleanSettings({ format: 'league', live: false, includeAI: false, size: 20, prize: 0 });

export async function loadTournament(id: number): Promise<Tournament | null> {
  const { data, error } = await getSupabase().from('kdv_tournaments').select(TOURNAMENT_COLUMNS).eq('id', id).maybeSingle();
  return error || !data ? null : (data as unknown as Tournament);
}
export async function entriesOf(id: number): Promise<Entry[]> {
  return ((await getSupabase().from('kdv_entries').select('tournament_id, profile_id, team').eq('tournament_id', id)).data ?? []) as Entry[];
}
export async function loadMatch(id: number): Promise<MatchRow | null> {
  const { data, error } = await getSupabase().from('kdv_matches').select('*').eq('id', id).maybeSingle();
  return error || !data ? null : (data as unknown as MatchRow);
}
export async function matchesOf(id: number): Promise<MatchRow[]> {
  return ((await getSupabase().from('kdv_matches').select('*').eq('tournament_id', id)).data ?? []) as unknown as MatchRow[];
}

// Saves a change only if nobody else changed the match in the meantime.
export async function writeMatch(row: MatchRow, patch: Record<string, unknown>): Promise<boolean> {
  const rev = row.rev ?? 0;
  const { data, error } = await getSupabase().from('kdv_matches').update({ ...patch, rev: rev + 1 }).eq('id', row.id).eq('rev', rev).select('id');
  return !error && !!data?.length;
}

export function squadFor(id: string, entries: Entry[], settings: Settings): SquadEntry | null {
  if (isAI(id)) return aiSquad(aiTeamId(id));
  const entry = entries.find((e) => e.profile_id === id);
  return entry ? yourSquad(entry.team.teamName, entry.team.picks, { cards: settings.upgrades ? entry.team.cards : undefined, crest: entry.team.crest }) : null;
}
export const teamNameOf = (id: string, entries: Entry[]) => (isAI(id) ? aiName(id) : entries.find((e) => e.profile_id === id)?.team.teamName ?? 'Unknown');

const seedOf = (plan: Plan | null, id: string) => {
  const i = plan?.seeds.indexOf(id) ?? -1;
  return i < 0 ? 999 : i;
};

// The result of a finished battle. A knockout match can't be drawn: the healthier side goes through, then the higher seed.
export function resultPatch(state: BattleState, row: { a_id: string; b_id: string; stage: Stage }, plan: Plan | null): Record<string, unknown> {
  let winner = state.winner === null ? null : state.winner === 0 ? row.a_id : row.b_id;
  if (!winner && row.stage === 'knockout') {
    const gap = fullTimeScore(state.sides[0]) - fullTimeScore(state.sides[1]);
    winner = gap > 0 ? row.a_id : gap < 0 ? row.b_id : seedOf(plan, row.a_id) <= seedOf(plan, row.b_id) ? row.a_id : row.b_id;
  }
  return { state, orders: {}, status: 'done', winner_id: winner, a_kos: state.sides[0].kos, b_kos: state.sides[1].kos, finished_at: new Date().toISOString() };
}

// Real players earn Maromono when a tournament match ends, and their cards get it on their record.
async function payPlayers(row: MatchRow, state: BattleState, winner: string | null) {
  for (const [side, profileId] of [row.a_id, row.b_id].entries()) {
    if (isAI(profileId)) continue;
    for (let attempt = 0; attempt < 4; attempt++) {
      const player = await loadKdvRow(profileId);
      if (!player) break;
      const save = saveOf(player);
      const result = winner === null ? 'draw' : winner === profileId ? 'win' : 'loss';
      save.maromono += TOURNAMENT_REWARD[result];
      recordAppearances(save, state.sides[side].field.map((f) => f.id), result === 'win');
      if (await writeKdv(profileId, player, save)) break;
    }
  }
}

// Plays the next round(s) of a battle if the orders are in (or are too late).
export async function advanceMatch(row: MatchRow, t: Tournament): Promise<MatchRow> {
  if (row.status !== 'live' || !row.state) return row;
  const settings = settingsOf(t);
  const orders = row.orders ?? {};
  const have = [isAI(row.a_id) || !!orders.a, isAI(row.b_id) || !!orders.b];
  const waited = row.round_started_at ? (Date.now() - new Date(row.round_started_at).getTime()) / 1000 : 0;
  const late = waited > settings.orderSeconds;
  const everyone = have[0] && have[1] && !!(orders.a || orders.b);
  // In a live tournament the clock runs even if nobody sends anything. Otherwise one order has to be in.
  if (!everyone && !(late && (settings.live || orders.a || orders.b))) return row;

  let state: BattleState;
  if (settings.live && waited > settings.orderSeconds * 4 && !orders.a && !orders.b) {
    state = autoPlay(row.state); // both left: the computer plays it out
  } else {
    state = playRound(row.state, [orders.a ?? aiCommand(row.state, 0), orders.b ?? aiCommand(row.state, 1)]);
  }
  const patch: Record<string, unknown> = state.over ? resultPatch(state, row, t.plan) : { state, orders: {}, round_started_at: new Date().toISOString() };
  // Only the request that actually saves the final round pays out, so nobody is paid twice.
  if ((await writeMatch(row, patch)) && state.over) await payPlayers(row, state, patch.winner_id as string | null);
  return (await loadMatch(row.id)) ?? row;
}

// Time's up for arriving: whoever isn't there loses.
async function expireMatch(row: MatchRow, t: Tournament): Promise<void> {
  if (row.status !== 'waiting' || !row.deadline || new Date(row.deadline).getTime() > Date.now()) return;
  if (row.a_here && row.b_here) return void (await startBattle(row, t, await entriesOf(t.id)));
  let winner: string | null = null;
  let forfeit: 'a' | 'b' | 'both';
  if (row.a_here) [winner, forfeit] = [row.a_id, 'b'];
  else if (row.b_here) [winner, forfeit] = [row.b_id, 'a'];
  else {
    forfeit = 'both';
    // Someone has to go through in a knockout: the higher seed.
    if (row.stage === 'knockout') winner = seedOf(t.plan, row.a_id) <= seedOf(t.plan, row.b_id) ? row.a_id : row.b_id;
  }
  if (!(await writeMatch(row, { status: 'done', forfeit, winner_id: winner, finished_at: new Date().toISOString() }))) return;
  const entries = await entriesOf(t.id);
  for (const [side, id] of [row.a_id, row.b_id].entries()) {
    const missed = forfeit === 'both' || forfeit === (side === 0 ? 'a' : 'b');
    if (!isAI(id) && missed) await addNotification(id, 'warning', `⌛ ${t.name}: you didn’t arrive in time`, `Your match against ${teamNameOf(side === 0 ? row.b_id : row.a_id, entries)} went down as ${winner === id ? 'a walkover (you go through as the higher seed)' : 'a loss'}.`);
  }
}

export async function startBattle(row: MatchRow, t: Tournament, entries: Entry[]): Promise<boolean> {
  const settings = settingsOf(t);
  const a = squadFor(row.a_id, entries, settings);
  const b = squadFor(row.b_id, entries, settings);
  if (!a || !b) return false;
  return writeMatch(row, { status: 'live', state: newBattle(a, b), orders: {}, round_started_at: new Date().toISOString(), a_here: true, b_here: true });
}

const key = (p: { a_id: string; b_id: string }) => `${p.a_id}|${p.b_id}`;

// Creates any match of the open round that doesn't exist yet. Two computer teams play straight away.
async function openRound(t: Tournament, plan: Plan, existing: MatchRow[]): Promise<boolean> {
  const settings = settingsOf(t);
  const have = new Set(existing.filter((m) => m.round === plan.round).map(key));
  const missing = plan.open.filter((p) => !have.has(key({ a_id: p.a, b_id: p.b })));
  if (!missing.length) return false;
  const entries = await entriesOf(t.id);
  const supabase = getSupabase();
  const told = new Set<string>();
  for (const p of missing as Pairing[]) {
    const base = { tournament_id: t.id, round: plan.round, stage: p.stage, group_no: p.group, leg: p.leg, a_id: p.a, b_id: p.b };
    let record: Record<string, unknown>;
    if (isAI(p.a) && isAI(p.b)) {
      const end = autoPlay(newBattle(aiSquad(aiTeamId(p.a)), aiSquad(aiTeamId(p.b))));
      record = { ...base, a_here: true, b_here: true, ...resultPatch(end, { a_id: p.a, b_id: p.b, stage: p.stage }, plan) };
    } else {
      record = { ...base, status: 'waiting', a_here: isAI(p.a), b_here: isAI(p.b), deadline: settings.live ? new Date(Date.now() + settings.noShowMinutes * 60000).toISOString() : null };
    }
    const { error } = await supabase.from('kdv_matches').insert(record);
    if (error) continue; // someone else just created it
    for (const [id, other] of [[p.a, p.b], [p.b, p.a]]) {
      if (isAI(id) || told.has(id) || (isAI(p.a) && isAI(p.b))) continue;
      told.add(id);
      await addNotification(
        id,
        'info',
        `🏆 ${t.name}: ${roundName(plan)}`,
        settings.live
          ? `You play ${teamNameOf(other, entries)} now. Press Join within ${settings.noShowMinutes} minutes or you lose automatically.`
          : 'Your matches are ready. Open the Cup of Unity and go to Tournaments.'
      );
    }
  }
  return true;
}

async function crown(t: Tournament, championId: string) {
  const settings = settingsOf(t);
  const entries = await entriesOf(t.id);
  const name = teamNameOf(championId, entries);
  const rev = t.rev ?? 0;
  const { data } = await getSupabase()
    .from('kdv_tournaments')
    .update({ status: 'finished', champion: name, champion_id: championId, finished_at: new Date().toISOString(), rev: rev + 1 })
    .eq('id', t.id)
    .eq('rev', rev)
    .select('id');
  if (!data?.length) return; // another request crowned them first (so the prize is only paid once)
  if (!isAI(championId) && settings.prize) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const player = await loadKdvRow(championId);
      if (!player) break;
      const save = saveOf(player);
      save.maromono += settings.prize;
      if (await writeKdv(championId, player, save)) break;
    }
  }
  for (const e of entries) {
    await addNotification(
      e.profile_id,
      'info',
      `🏆 ${t.name} is over`,
      e.profile_id === championId ? `You’re the champion!${settings.prize ? ` You won Ⓜ${settings.prize}.` : ''}` : `${name} won it.`
    );
  }
}

// Does everything that is due in one tournament.
export async function tick(id: number): Promise<void> {
  // Each pass finishes at most one round; rounds between computer teams pass straight through.
  for (let pass = 0; pass < 60; pass++) {
    const t = await loadTournament(id);
    if (!t || t.status !== 'running' || !t.plan) return;
    const plan = t.plan;
    let rows = await matchesOf(id);
    if (await openRound(t, plan, rows)) rows = await matchesOf(id);
    for (const row of rows.filter((m) => m.round === plan.round && m.status !== 'done')) {
      if (row.status === 'waiting') await expireMatch(row, t);
      else await advanceMatch(row, t);
    }
    rows = await matchesOf(id);
    const wanted = new Set(plan.open.map((p) => key({ a_id: p.a, b_id: p.b })));
    const finished = rows.filter((m) => m.round === plan.round && m.status === 'done' && wanted.has(key(m)));
    if (finished.length < wanted.size) return;
    const next = nextPlan(plan, rows, settingsOf(t));
    if (next.done) return crown(t, next.champion);
    const rev = t.rev ?? 0;
    const { data } = await getSupabase().from('kdv_tournaments').update({ plan: next.plan, rev: rev + 1 }).eq('id', id).eq('rev', rev).select('id');
    if (!data?.length) return; // another request is already moving it on
  }
}

export async function tickRunning(): Promise<void> {
  const { data } = await getSupabase().from('kdv_tournaments').select('id').eq('status', 'running').order('id', { ascending: false }).limit(6);
  for (const t of (data ?? []) as { id: number }[]) await tick(t.id);
}

// The Godly Admin can have the computer play out whatever is holding a round up. Nobody is paid for those.
export async function settleRound(t: Tournament): Promise<number> {
  if (!t.plan) return 0;
  const entries = await entriesOf(t.id);
  const settings = settingsOf(t);
  let settled = 0;
  for (const row of (await matchesOf(t.id)).filter((m) => m.round === t.plan!.round && m.status !== 'done')) {
    const a = squadFor(row.a_id, entries, settings);
    const b = squadFor(row.b_id, entries, settings);
    if (!a || !b) continue;
    const end = autoPlay(row.state ?? newBattle(a, b));
    if (await writeMatch(row, resultPatch(end, row, t.plan))) settled++;
  }
  await tick(t.id);
  return settled;
}
