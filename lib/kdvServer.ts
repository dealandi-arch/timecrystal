import { NextResponse } from 'next/server';
import { getSupabase } from './supabase';
import { ALL_SLOTS, type AiMatch, type TableRow, drawChoices, redrawCost, sortTable } from '../components/kdv/league';
import { KDV_PLAYERS, KDV_PLAYER_BY_ID, POSITIONS } from '../components/kdv/database';
import { hasEverything } from './maxedAccounts';
import { CUP_HERO_IDS } from '../components/rpg/gacha';
import type { BattleState } from '../components/kdv/engine';
import { BOOSTS, type CardProgress, type Equipped, MERCH_BY_ID, WELCOME_MAROMONO, freshCard } from '../components/kdv/economy';

// A player's KDV save (profiles.kdv): their squad, redraws, league season and the league match being played.
// Everything is decided here on the server, so squads, results and points can't be made up.

export interface Season {
  n: number;
  day: number; // matchdays played
  table: TableRow[];
  lastResults: string[];
  lastMatches?: AiMatch[]; // the last matchday's AI matches, for watching
  done: boolean;
}

export interface KdvSave {
  teamName: string;
  choices: Record<string, string[]>;
  picks: Record<string, string>;
  redraws: number;
  season: Season | null;
  match: { state: BattleState; opponent: string; day: number; reward?: number } | null;
  // Maromono and what it has bought
  maromono: number;
  cards: Record<string, CardProgress>; // upgrades, evolutions and matches played, by card id
  bought: string[]; // cards bought on the transfer market
  boosts: Record<string, number>; // boost id → how many you have
  merch: string[];
  equipped: Equipped;
  // The currency exchange: how much of the Maromono balance came from it (never counts toward heroes),
  // and how much was exchanged today.
  exchanged: number;
  exchangeDay: { day: string; gained: number };
}

export interface KdvRow {
  nickname: string;
  owned_characters?: string[] | null;
  emerald_shards: number | null;
  aizodon: number | null;
  kdv: Partial<KdvSave> | null;
  kdv_rev: number | null;
}

export const kdvNotReady = () => NextResponse.json({ error: 'The Cup of Unity isn’t set up yet. Run the latest supabase/schema.sql.' }, { status: 500 });

export async function loadKdvRow(profileId: string): Promise<KdvRow | null> {
  const { data, error } = await getSupabase().from('profiles').select('nickname, owned_characters, emerald_shards, aizodon, kdv, kdv_rev').eq('id', profileId).maybeSingle();
  return error || !data ? null : (data as unknown as KdvRow);
}

// The best cards in the Cup: the highest of every position, plus the three best of the rest.
const byStrength = [...KDV_PLAYERS].sort((a, b) => b.ovr - a.ovr || a.id.localeCompare(b.id));
const bestPerPosition = POSITIONS.map((p) => byStrength.find((c) => c.pos === p.id)!.id);
export const BEST_KDV_CARDS: string[] = [...bestPerPosition, ...byStrength.filter((c) => !bestPerPosition.includes(c.id)).slice(0, 3).map((c) => c.id)];

export function saveOf(row: KdvRow): KdvSave {
  const save = readSave(row);
  // The Godly Admin always has the best cards in the club; empty squad spots are filled with them.
  if (hasEverything(row.nickname)) {
    save.bought = [...new Set([...save.bought, ...BEST_KDV_CARDS])];
    ALL_SLOTS.forEach((slot, i) => {
      if (!save.picks[slot] && !Object.values(save.picks).includes(BEST_KDV_CARDS[i])) save.picks[slot] = BEST_KDV_CARDS[i];
    });
  }
  return save;
}

export function readSave(row: KdvRow): KdvSave {
  const s = row.kdv ?? {};
  const picks = Object.fromEntries(Object.entries(s.picks ?? {}).filter(([slot, id]) => ALL_SLOTS.includes(slot) && KDV_PLAYER_BY_ID.has(id)));
  return {
    teamName: s.teamName || `${row.nickname}’s Team`,
    choices: s.choices ?? {},
    picks,
    redraws: s.redraws ?? 0,
    season: s.season ?? null,
    match: s.match ?? null,
    maromono: s.maromono ?? WELCOME_MAROMONO,
    cards: s.cards ?? {},
    bought: (s.bought ?? []).filter((id) => KDV_PLAYER_BY_ID.has(id)),
    boosts: Object.fromEntries(Object.entries(s.boosts ?? {}).filter(([id]) => BOOSTS.some((b) => b.id === id))),
    merch: (s.merch ?? []).filter((id) => MERCH_BY_ID.has(id)),
    equipped: s.equipped ?? {},
    exchanged: s.exchanged ?? 0,
    exchangeDay: s.exchangeDay ?? { day: '', gained: 0 },
  };
}

// After a match: the cards that played get it on their record (it counts toward evolutions).
export function recordAppearances(save: KdvSave, ids: Iterable<string>, won: boolean) {
  const mine = new Set([...Object.values(save.picks), ...save.bought]);
  for (const id of new Set(ids)) {
    if (!mine.has(id)) continue;
    const card = (save.cards[id] ??= freshCard());
    card.matches += 1;
    if (won) card.wins += 1;
  }
}

// The first draw is free: five choices for every slot that has none yet. Returns true if anything was added.
export function fillChoices(save: KdvSave): boolean {
  let added = false;
  for (const slot of ALL_SLOTS) {
    if (save.choices[slot]?.length) continue;
    save.choices[slot] = drawChoices(slot, Object.values(save.picks));
    added = true;
  }
  return added;
}

// Writes the save only if nothing else changed it meanwhile; a payment is only taken if the balance is unchanged too.
export async function writeKdv(profileId: string, row: KdvRow, save: KdvSave, payment?: { column: 'emerald_shards' | 'aizodon'; before: number; after: number }, extra: Record<string, unknown> = {}): Promise<boolean> {
  const rev = row.kdv_rev ?? 0;
  let query = getSupabase()
    .from('profiles')
    .update({ kdv: save, kdv_rev: rev + 1, ...(payment ? { [payment.column]: payment.after } : {}), ...extra })
    .eq('id', profileId)
    .eq('kdv_rev', rev);
  if (payment) query = query.eq(payment.column, payment.before);
  const { data, error } = await query.select('id');
  if (error || !data?.length) return false;
  row.kdv = save;
  row.kdv_rev = rev + 1;
  if (payment) row[payment.column] = payment.after;
  if (Array.isArray(extra.owned_characters)) row.owned_characters = extra.owned_characters as string[];
  return true;
}

export function kdvView(row: KdvRow, save: KdvSave) {
  return {
    teamName: save.teamName,
    choices: save.choices,
    picks: save.picks,
    redraws: save.redraws,
    cost: redrawCost(save.redraws),
    shards: row.emerald_shards ?? 0,
    aizodon: row.aizodon ?? 0,
    season: save.season ? { ...save.season, table: sortTable(save.season.table) } : null,
    match: save.match,
    maromono: save.maromono,
    cards: save.cards,
    bought: save.bought,
    boosts: save.boosts,
    merch: save.merch,
    equipped: save.equipped,
    exchanged: save.exchanged,
    myCupHeroes: CUP_HERO_IDS.filter((id) => hasEverything(row.nickname) || (row.owned_characters ?? []).includes(id)),
  };
}
