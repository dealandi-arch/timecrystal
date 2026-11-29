import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '../../../../lib/supabase';
import { requireSession } from '../../../../lib/collectionServer';
import { isGodly } from '../../../../lib/admin';
import { addNotification } from '../../../../lib/notify';
import { kdvNotReady, loadKdvRow, saveOf } from '../../../../lib/kdvServer';
import { newBattle } from '../../../../components/kdv/engine';
import { squadComplete, squadOverall, yourSquad } from '../../../../components/kdv/league';
import { type CardProgress, merchValue } from '../../../../components/kdv/economy';

export const dynamic = 'force-dynamic';

interface Entry {
  tournament_id: number;
  profile_id: string;
  team: { teamName: string; picks: Record<string, string>; cards?: Record<string, CardProgress>; crest?: string };
}
interface MatchRow {
  id: number;
  tournament_id: number;
  a_id: string;
  b_id: string;
  status: 'waiting' | 'live' | 'done';
  winner_id: string | null;
  a_kos: number;
  b_kos: number;
}
type Tournament = { id: number; name: string; status: 'signup' | 'running' | 'finished'; created_at: string };

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

async function overview(me: string) {
  const supabase = getSupabase();
  const { data: list, error } = await supabase.from('kdv_tournaments').select('id, name, status, created_at').order('id', { ascending: false }).limit(8);
  if (error) return null;
  const tournaments = (list ?? []) as Tournament[];
  const ids = tournaments.map((t) => t.id);
  const entries = ids.length ? (((await supabase.from('kdv_entries').select('tournament_id, profile_id, team').in('tournament_id', ids)).data ?? []) as Entry[]) : [];
  const matches = ids.length ? (((await supabase.from('kdv_matches').select('id, tournament_id, a_id, b_id, status, winner_id, a_kos, b_kos').in('tournament_id', ids)).data ?? []) as MatchRow[]) : [];
  const playerIds = [...new Set(entries.map((e) => e.profile_id))];
  const people = playerIds.length ? (((await supabase.from('profiles').select('id, nickname').in('id', playerIds)).data ?? []) as { id: string; nickname: string }[]) : [];
  const names = new Map(people.map((p) => [p.id, p.nickname]));

  return {
    me,
    godly: await isGodly(me),
    tournaments: tournaments.map((t) => {
      const mine = entries.filter((e) => e.tournament_id === t.id);
      const played = matches.filter((m) => m.tournament_id === t.id);
      // The tournament table: a win is 3 points, a draw 1.
      const standings = mine
        .map((e) => {
          const row = { profileId: e.profile_id, player: names.get(e.profile_id) ?? 'Unknown', teamName: e.team.teamName, overall: squadOverall(e.team.picks, e.team.cards), p: 0, w: 0, d: 0, l: 0, kf: 0, ka: 0, pts: 0 };
          for (const m of played) {
            if (m.status !== 'done' || (m.a_id !== e.profile_id && m.b_id !== e.profile_id)) continue;
            const isA = m.a_id === e.profile_id;
            row.p++;
            row.kf += isA ? m.a_kos : m.b_kos;
            row.ka += isA ? m.b_kos : m.a_kos;
            if (!m.winner_id) {
              row.d++;
              row.pts += 1;
            } else if (m.winner_id === e.profile_id) {
              row.w++;
              row.pts += 3;
            } else row.l++;
          }
          return row;
        })
        .sort((a, b) => b.pts - a.pts || b.kf - b.ka - (a.kf - a.ka) || b.kf - a.kf || a.teamName.localeCompare(b.teamName));
      return {
        id: t.id,
        name: t.name,
        status: t.status,
        standings,
        joined: mine.some((e) => e.profile_id === me),
        myMatches: played.filter((m) => m.a_id === me || m.b_id === me).map((m) => ({ id: m.id, opponentId: m.a_id === me ? m.b_id : m.a_id, status: m.status, iStarted: m.a_id === me, youWon: m.status === 'done' ? m.winner_id === me : null, draw: m.status === 'done' && !m.winner_id })),
      };
    }),
  };
}

export async function GET(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const out = await overview(auth.profileId);
  return out ? NextResponse.json(out) : kdvNotReady();
}

// POST { action, id, ... }
//   Godly Admin only: create { name }, start { id }, finish { id }
//   Players: join { id }, leave { id }, play { id, opponentId }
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

  if (['create', 'start', 'finish'].includes(action) && !(await isGodly(me))) return bad('Only the Godly Admin can organise tournaments.', 403);

  if (action === 'create') {
    const name = String(body?.name ?? '').replace(/\s+/g, ' ').trim();
    if (name.length < 3 || name.length > 40) return bad('Give the tournament a name of 3 to 40 characters.');
    const { error } = await supabase.from('kdv_tournaments').insert({ name, status: 'signup', created_by: me });
    return error ? kdvNotReady() : reply({ message: `“${name}” is open for sign-ups.` });
  }

  const id = Number(body?.id);
  const { data: found } = await supabase.from('kdv_tournaments').select('id, name, status').eq('id', id).maybeSingle();
  const t = found as Tournament | null;
  if (!t) return bad('That tournament doesn’t exist.', 404);
  const entriesOf = async () => (((await supabase.from('kdv_entries').select('tournament_id, profile_id, team').eq('tournament_id', id)).data ?? []) as Entry[]);

  if (action === 'start') {
    if (t.status !== 'signup') return bad('That tournament has already started.');
    const entries = await entriesOf();
    if (entries.length < 2) return bad('At least two players have to join before it can start.');
    await supabase.from('kdv_tournaments').update({ status: 'running', started_at: new Date().toISOString() }).eq('id', id);
    for (const e of entries) await addNotification(e.profile_id, 'info', `🏆 ${t.name} has started`, 'Open the Cup of Unity, go to Tournaments, and play your matches. Everyone plays everyone once.');
    return reply({ message: 'The tournament has started.' });
  }

  if (action === 'finish') {
    if (t.status === 'finished') return bad('It’s already finished.');
    await supabase.from('kdv_tournaments').update({ status: 'finished', finished_at: new Date().toISOString() }).eq('id', id);
    return reply({ message: 'The tournament is finished.' });
  }

  if (action === 'join') {
    if (t.status !== 'signup') return bad('Sign-ups are closed.');
    const row = await loadKdvRow(me);
    if (!row) return kdvNotReady();
    const save = saveOf(row);
    if (!squadComplete(save.picks)) return bad('Pick all 7 starters and 3 subs before joining.');
    // The squad is locked in as it is when you join. Leave and join again to change it before the start.
    await supabase.from('kdv_entries').delete().eq('tournament_id', id).eq('profile_id', me);
    // Upgrades, evolutions and your crest come with you (one-match boosts don't).
    const cards = Object.fromEntries(Object.values(save.picks).filter((c) => save.cards[c]).map((c) => [c, save.cards[c]]));
    const { error } = await supabase.from('kdv_entries').insert({ tournament_id: id, profile_id: me, team: { teamName: save.teamName, picks: save.picks, cards, crest: merchValue(save.equipped, 'crest') } });
    return error ? kdvNotReady() : reply({ message: 'You’re in. Your squad is locked in for this tournament.' });
  }

  if (action === 'leave') {
    if (t.status !== 'signup') return bad('You can’t leave after it has started.');
    await supabase.from('kdv_entries').delete().eq('tournament_id', id).eq('profile_id', me);
    return reply({ message: 'You left the tournament.' });
  }

  if (action === 'play') {
    if (t.status !== 'running') return bad('This tournament isn’t being played right now.');
    const opponentId = String(body?.opponentId ?? '');
    const entries = await entriesOf();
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
      // The second player arrives: the battle begins. The first player is side A.
      const first = entries.find((e) => e.profile_id === existing.a_id)!;
      const second = entries.find((e) => e.profile_id === existing.b_id)!;
      const squadOf = (e: Entry) => yourSquad(e.team.teamName, e.team.picks, { cards: e.team.cards, crest: e.team.crest });
      const state = newBattle(squadOf(first), squadOf(second));
      await supabase.from('kdv_matches').update({ status: 'live', state, orders: {}, round_started_at: new Date().toISOString() }).eq('id', existing.id).eq('status', 'waiting');
    }
    return reply({ matchId: existing.id });
  }

  return bad('Unknown action.');
}
