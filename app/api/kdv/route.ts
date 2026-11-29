import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '../../../lib/collectionServer';
import { type KdvRow, type KdvSave, fillChoices, kdvNotReady, kdvView, loadKdvRow, saveOf, writeKdv } from '../../../lib/kdvServer';
import { type BattleState, aiCommand, autoPlay, cleanCommand, newBattle, playRound } from '../../../components/kdv/engine';
import {
  ALL_SLOTS,
  MATCHDAYS,
  YOU,
  addResult,
  aiSquad,
  drawChoices,
  newTable,
  playAiMatches,
  redrawCost,
  squadComplete,
  yourOpponent,
  yourSquad,
} from '../../../components/kdv/league';

export const dynamic = 'force-dynamic';

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const busy = () => bad('Your Cup save changed at the same time. Try again.', 409);

// Your squad, league and current match. The first visit makes your free first draw.
export async function GET(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const row = await loadKdvRow(auth.profileId);
  if (!row) return kdvNotReady();
  const save = saveOf(row);
  if (fillChoices(save) && !(await writeKdv(auth.profileId, row, save))) return busy();
  return NextResponse.json(kdvView(row, save));
}

const matchLive = (save: KdvSave) => !!save.match && !save.match.state.over;

// A finished league match: add it to the table, play the other nine matches, and move to the next matchday.
function finishLeagueMatch(save: KdvSave, state: BattleState) {
  const season = save.season;
  const match = save.match;
  if (!season || !match || match.day !== season.day) return;
  addResult(season.table, YOU, match.opponent, state.winner, state.sides[0].kos, state.sides[1].kos);
  const yours = `💎 ${save.teamName} ${state.sides[0].kos}–${state.sides[1].kos} ${state.sides[1].name} ${state.sides[1].crest}`;
  season.lastResults = [yours, ...playAiMatches(season.table, season.day)];
  season.day += 1;
  season.done = season.day >= MATCHDAYS;
}

// POST { action, ... }
//   name { teamName }          pick { slot, id }                redraw { slot, currency: 'shards' | 'aizodon' }
//   newSeason                  kickoff                          order { command }          auto (finish by chance)
export async function POST(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const body = await req.json().catch(() => null);
  const action = String(body?.action ?? '');
  const row: KdvRow | null = await loadKdvRow(auth.profileId);
  if (!row) return kdvNotReady();
  const save = saveOf(row);
  fillChoices(save);
  const done = async (message?: string, payment?: Parameters<typeof writeKdv>[3]) =>
    (await writeKdv(auth.profileId, row, save, payment)) ? NextResponse.json({ ...kdvView(row, save), message }) : busy();

  if (action === 'name') {
    const name = String(body?.teamName ?? '').replace(/\s+/g, ' ').trim();
    if (name.length < 2 || name.length > 24 || !/^[\p{L}\p{N} '’.-]+$/u.test(name)) return bad('Team names are 2 to 24 letters, numbers and spaces.');
    save.teamName = name;
    return done('Team name saved.');
  }

  if (action === 'pick' || action === 'redraw') {
    if (matchLive(save)) return bad('Finish your match before changing your squad.');
    const slot = String(body?.slot ?? '');
    if (!ALL_SLOTS.includes(slot)) return bad('Unknown squad spot.');
    if (action === 'pick') {
      const id = String(body?.id ?? '');
      if (!save.choices[slot]?.includes(id)) return bad('That card isn’t one of your choices.');
      if (Object.entries(save.picks).some(([s, p]) => p === id && s !== slot)) return bad('That card is already in your squad.');
      save.picks[slot] = id;
      return done();
    }
    const currency = body?.currency === 'aizodon' ? 'aizodon' : 'shards';
    const cost = redrawCost(save.redraws)[currency];
    const column = currency === 'aizodon' ? 'aizodon' : 'emerald_shards';
    const before = (currency === 'aizodon' ? row.aizodon : row.emerald_shards) ?? 0;
    if (before < cost) return bad(`This redraw costs ${cost} ${currency === 'aizodon' ? 'Aizodon' : 'Emerald Shards'}. You have ${before}.`);
    // Five new cards: none from your squad, and none you were just offered.
    save.choices[slot] = drawChoices(slot, [...Object.values(save.picks), ...(save.choices[slot] ?? [])]);
    save.redraws += 1;
    return done('Five new cards. Your current player stays until you pick another.', { column, before, after: before - cost });
  }

  if (action === 'newSeason') {
    if (save.season && !save.season.done) return bad('Finish this season first.');
    save.season = { n: (save.season?.n ?? 0) + 1, day: 0, table: newTable(), lastResults: [], done: false };
    save.match = null;
    save.redraws = 0;
    return done(`Season ${save.season.n} begins. Redraw prices are back to the start.`);
  }

  if (action === 'kickoff') {
    if (!squadComplete(save.picks)) return bad('Pick all 7 starters and 3 subs first.');
    if (!save.season || save.season.done) return bad('Start a new season first.');
    if (matchLive(save)) return done();
    const opponent = yourOpponent(save.season.day);
    save.match = { state: newBattle(yourSquad(save.teamName, save.picks), aiSquad(opponent)), opponent, day: save.season.day };
    return done();
  }

  if (action === 'order' || action === 'auto') {
    if (!save.match || save.match.state.over) return bad('There’s no match being played.');
    let state = save.match.state;
    state = action === 'auto' ? autoPlay(state) : playRound(state, [cleanCommand(state, 0, body?.command), aiCommand(state, 1)]);
    save.match = { ...save.match, state };
    if (state.over) finishLeagueMatch(save, state);
    return done();
  }

  return bad('Unknown action.');
}
