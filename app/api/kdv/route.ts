import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '../../../lib/collectionServer';
import { type KdvRow, type KdvSave, fillChoices, kdvNotReady, kdvView, loadKdvRow, recordAppearances, saveOf, writeKdv } from '../../../lib/kdvServer';
import {
  BOOSTS,
  EVOS,
  LEAGUE_REWARD,
  MARO,
  MAX_UPGRADE,
  MERCH_BY_ID,
  UPGRADE_COSTS,
  boostedOvr,
  cardPrice,
  freshCard,
  merchValue,
  seasonReward,
} from '../../../components/kdv/economy';
import { KDV_PLAYER_BY_ID, OVR_MAX } from '../../../components/kdv/database';
import { CUP_HEROES } from '../../../components/rpg/gacha';
import { hasEverything } from '../../../lib/maxedAccounts';
import { type BattleState, aiCommand, cleanCommand, newBattle, playRound, playToEnd } from '../../../components/kdv/engine';
import {
  ALL_SLOTS,
  MATCHDAYS,
  STARTER_SLOTS,
  YOU,
  addResult,
  aiSquad,
  drawChoices,
  newTable,
  playAiMatches,
  sortTable,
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

// A finished league match: add it to the table, play the other nine matches, move to the next matchday and pay out.
function finishLeagueMatch(save: KdvSave, state: BattleState, played: string[], simulated: boolean) {
  const season = save.season;
  const match = save.match;
  if (!season || !match || match.day !== season.day) return;
  addResult(season.table, YOU, match.opponent, state.winner, state.sides[0].kos, state.sides[1].kos);
  const yours = `💎 ${save.teamName} ${state.sides[0].kos}–${state.sides[1].kos} ${state.sides[1].name} ${state.sides[1].crest}`;
  const others = playAiMatches(season.table, season.day);
  season.lastResults = [yours, ...others.lines];
  season.lastMatches = others.matches;
  season.day += 1;
  season.done = season.day >= MATCHDAYS;

  const result = state.winner === null ? 'draw' : state.winner === 0 ? 'win' : 'loss';
  let reward = Math.round(LEAGUE_REWARD[result] * (simulated ? 0.5 : 1));
  if (season.done) reward += seasonReward(sortTable(season.table).findIndex((r) => r.id === YOU) + 1);
  save.maromono += reward;
  match.reward = reward;
  recordAppearances(save, [...STARTER_SLOTS.map((s) => save.picks[s]), ...played, ...state.sides[0].field.map((f) => f.id)], result === 'win');
}

// POST { action, ... }
//   name { teamName }          pick { slot, id }                redraw { slot, currency: 'shards' | 'aizodon' }
//   newSeason                  kickoff { boost? }               order { command }          auto (finish by chance)
// Main-game heroes: buyHero { heroId }
// Maromono shop: upgrade { id }  evolve { id }  buyCard { id }  buyBoost { boost }  buyMerch { item }  equip { item | null, kind }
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
      const player = KDV_PLAYER_BY_ID.get(id);
      const fromMarket = save.bought.includes(id) && !!player && (slot.startsWith('SUB') || player.pos === slot);
      if (!save.choices[slot]?.includes(id) && !fromMarket) return bad('That card isn’t one of your choices.');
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
    // A boost is used up by this match.
    const boost = body?.boost ? BOOSTS.find((b) => b.id === body.boost) : undefined;
    if (body?.boost) {
      if (!boost || (save.boosts[boost.id] ?? 0) < 1) return bad('You don’t have that boost.');
      save.boosts[boost.id] -= 1;
    }
    const squad = yourSquad(save.teamName, save.picks, { cards: save.cards, crest: merchValue(save.equipped, 'crest'), boost });
    save.match = { state: newBattle(squad, aiSquad(opponent)), opponent, day: save.season.day };
    return done(boost ? `${boost.icon} ${boost.name} is working for this match.` : undefined);
  }

  if (action === 'order' || action === 'auto') {
    if (!save.match || save.match.state.over) return bad('There’s no match being played.');
    let state = save.match.state;
    const before = state.sides[0].field.map((f) => f.id); // who was on before this order (subbed-off players still played)
    // Every round played is sent back, so the page can show it happening.
    const frames = action === 'auto' ? playToEnd(state) : [playRound(state, [cleanCommand(state, 0, body?.command), aiCommand(state, 1)])];
    state = frames[frames.length - 1];
    save.match = { ...save.match, state };
    if (state.over) finishLeagueMatch(save, state, before, action === 'auto');
    if (!(await writeKdv(auth.profileId, row, save))) return busy();
    return NextResponse.json({ ...kdvView(row, save), frames, message: state.over && save.match.reward ? `You earned ${MARO}${save.match.reward}.` : undefined });
  }

  // ----- the Maromono shop -----
  const spend = (cost: number) => {
    if (save.maromono < cost) return false;
    save.maromono -= cost;
    save.exchanged = Math.max(0, save.exchanged - cost); // exchanged Maromono is spent first
    return true;
  };
  const short = (cost: number) => bad(`That costs ${MARO}${cost}. You have ${MARO}${save.maromono}.`);

  if (['upgrade', 'evolve', 'buyCard'].includes(action)) {
    if (matchLive(save)) return bad('Finish your match before changing your cards.');
    const id = String(body?.id ?? '');
    const player = KDV_PLAYER_BY_ID.get(id);
    if (!player) return bad('Unknown card.');
    const owned = Object.values(save.picks).includes(id) || save.bought.includes(id);

    if (action === 'buyCard') {
      if (owned) return bad('You already have that card.');
      const price = cardPrice(player.ovr);
      if (!spend(price)) return short(price);
      save.bought.push(id);
      return done(`${player.name} joins your club. Put them in your team from My squad.`);
    }
    if (!owned) return bad('You can only improve cards in your squad or ones you’ve bought.');
    const card = save.cards[id] ?? freshCard();

    if (action === 'upgrade') {
      if (card.level >= MAX_UPGRADE) return bad('That card is fully upgraded.');
      if (boostedOvr(player.ovr, card) >= OVR_MAX) return bad(`That card is already ${OVR_MAX}, the highest there is.`);
      const cost = UPGRADE_COSTS[card.level];
      if (!spend(cost)) return short(cost);
      save.cards[id] = { ...card, level: card.level + 1 };
      if (!save.bought.includes(id)) save.bought.push(id); // a card you've paid to improve is yours to keep
      return done(`${player.name} is now ${boostedOvr(player.ovr, save.cards[id])}.`);
    }
    const next = EVOS.find((e) => e.stage === card.evo + 1);
    if (!next) return bad('That card is fully evolved.');
    if (card.matches < next.matches || card.wins < next.wins) return bad(`To become ${next.name}, this card needs ${next.matches} matches and ${next.wins} wins for you.`);
    if (!spend(next.cost)) return short(next.cost);
    save.cards[id] = { ...card, evo: next.stage };
    if (!save.bought.includes(id)) save.bought.push(id);
    return done(`✨ ${player.name} evolved: ${next.name}! Now ${boostedOvr(player.ovr, save.cards[id])}, and ${next.trait}.`);
  }

  if (action === 'buyHero') {
    // A main-game hero, paid for with Maromono earned in the Cup.
    const hero = CUP_HEROES.find((x) => x.id === body?.heroId);
    if (!hero) return bad('That hero isn’t for sale.');
    const owned = row.owned_characters ?? [];
    if (hasEverything(row.nickname) || owned.includes(hero.id)) return bad('You already have that hero.');
    // Maromono bought at the currency exchange can't be used here: heroes have to be earned in the Cup.
    const earned = Math.max(0, save.maromono - (save.exchanged ?? 0));
    if (earned < hero.price) return bad(`That costs ${MARO}${hero.price} earned in the Cup. You have ${MARO}${earned} earned.`);
    save.maromono -= hero.price;
    return (await writeKdv(auth.profileId, row, save, undefined, { owned_characters: [...owned, hero.id] }))
      ? NextResponse.json({ ...kdvView(row, save), message: 'They’re yours! Pick your new hero from the hero list in the main game.' })
      : busy();
  }

  if (action === 'buyBoost') {
    const boost = BOOSTS.find((b) => b.id === body?.boost);
    if (!boost) return bad('Unknown boost.');
    if ((save.boosts[boost.id] ?? 0) >= 20) return bad('You can hold up to 20 of each boost.');
    if (!spend(boost.cost)) return short(boost.cost);
    save.boosts[boost.id] = (save.boosts[boost.id] ?? 0) + 1;
    return done(`${boost.icon} Bought ${boost.name}. Choose it before a league match.`);
  }

  if (action === 'buyMerch' || action === 'equip') {
    const item = MERCH_BY_ID.get(String(body?.item ?? ''));
    if (action === 'equip' && body?.item === null) {
      const kind = String(body?.kind ?? '') as keyof typeof save.equipped;
      delete save.equipped[kind];
      return done();
    }
    if (!item) return bad('Unknown item.');
    if (action === 'buyMerch') {
      if (save.merch.includes(item.id)) return bad('You already own that.');
      if (!spend(item.cost)) return short(item.cost);
      save.merch.push(item.id);
    } else if (!save.merch.includes(item.id)) return bad('Buy it first.');
    save.equipped[item.kind] = item.id;
    return done(action === 'buyMerch' ? `${item.name} bought and put on.` : undefined);
  }

  return bad('Unknown action.');
}
