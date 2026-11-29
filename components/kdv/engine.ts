import { type KdvPlayer, type Position } from './database';

// The Cup of Unity battle: two teams of 7, up to 3 subs each, 10 rounds. Both sides give their orders, then the
// round plays out by chance, weighted by each card's overall. Used by the server (so results can't be faked).

export const MAX_ROUNDS = 10;
export const DRAW_MARGIN = 0.03; // full-time scores closer than this are a draw
export const KO_WEIGHT = 0.05; // at full time, each knockout is worth this much extra team health

export type Shout = 'attack' | 'hold' | 'focus' | 'counter' | 'rally';
export const SHOUTS: { id: Shout; label: string; icon: string; effect: string }[] = [
  { id: 'attack', label: 'All out attack!', icon: '🔥', effect: 'Hit 30% harder, but take 20% more damage.' },
  { id: 'hold', label: 'Hold the line!', icon: '🛡️', effect: 'Take 30% less damage, but hit 20% softer.' },
  { id: 'focus', label: 'Hunt their weakest!', icon: '🎯', effect: 'Most attacks go for their most hurt player.' },
  { id: 'counter', label: 'Counter-attack!', icon: '↩️', effect: 'Strong if they go all out. Slightly weak if they don’t.' },
  { id: 'rally', label: 'Rally!', icon: '📣', effect: 'Everyone standing recovers some health, but hits much softer.' },
];

export interface Command {
  shout: Shout;
  unleash?: string | null; // one of your fighters goes all out this round (once per fighter per match)
  target?: string | null; // tell everyone to pile onto one of theirs
  sub?: { out: string; in: string } | null; // made before the round starts
}

export interface Fighter {
  id: string;
  name: string;
  pos: Position;
  ovr: number;
  hp: number;
  maxHp: number;
  unleashed: boolean; // has no all-out moves left
  charges: number; // all-out moves left (a Unity Legend has two)
  power: number; // attack multiplier from evolutions and boosts
  crit: number; // extra chance of a big hit
}

export interface Side {
  name: string;
  crest: string;
  field: Fighter[];
  bench: Fighter[];
  kos: number; // opponents this side has knocked out
}

// One moment of a round, in order, so it can be watched back. `hp` is the target's health right after it.
export type BattleEvent =
  | { t: 'sub'; side: number; id: string; text: string }
  | { t: 'unleash'; side: number; id: string; text: string }
  | { t: 'hit'; side: number; from: string; to: string; amount: number; crit: boolean; ko: boolean; hp: number; text: string }
  | { t: 'miss'; side: number; from: string; to: string; text: string }
  | { t: 'heal'; side: number; from: string | null; to: string; amount: number; hp: number; text: string };

// A score: one fighter knocking out another.
export interface Score {
  round: number;
  side: number; // the side that scored
  by: string; // the scorer's name
  victim: string;
}

export interface BattleState {
  round: number; // rounds played
  sides: [Side, Side];
  events: BattleEvent[]; // the last round, moment by moment
  scorers: Score[]; // every knockout of the match, in order
  log: string[]; // what happened in the last round
  over: boolean;
  winner: 0 | 1 | null; // null while playing, or a draw once over
}

export interface SquadEntry {
  name: string;
  crest: string;
  field: (KdvPlayer & { evo?: number })[];
  bench: (KdvPlayer & { evo?: number })[];
  boost?: { health: number; attack: number; crit: number }; // a one-match boost for the whole team
}

export function makeFighter(p: KdvPlayer & { evo?: number }, boost?: SquadEntry['boost']): Fighter {
  const evo = p.evo ?? 0;
  const hp = Math.round((80 + p.ovr) * (p.pos === 'GRD' ? 1.3 : 1) * (evo >= 1 ? 1.08 : 1) * (boost?.health ?? 1));
  return { id: p.id, name: p.name, pos: p.pos, ovr: p.ovr, hp, maxHp: hp, unleashed: false, charges: evo >= 3 ? 2 : 1, power: (evo >= 2 ? 1.08 : 1) * (boost?.attack ?? 1), crit: boost?.crit ?? 0 };
}

export function newBattle(a: SquadEntry, b: SquadEntry): BattleState {
  const side = (s: SquadEntry): Side => ({ name: s.name, crest: s.crest, field: s.field.map((p) => makeFighter(p, s.boost)), bench: s.bench.map((p) => makeFighter(p, s.boost)), kos: 0 });
  return { round: 0, sides: [side(a), side(b)], events: [], scorers: [], log: ['The two teams line up.'], over: false, winner: null };
}

const standing = (s: Side) => s.field.filter((f) => f.hp > 0);
const countOf = (s: Side, pos: Position) => standing(s).filter((f) => f.pos === pos).length;
export const healthShare = (s: Side) => s.field.reduce((n, f) => n + Math.max(0, f.hp), 0) / Math.max(1, s.field.reduce((n, f) => n + f.maxHp, 0));

// Who is ahead at full time: the share of health left, plus a bonus for every knockout.
export const fullTimeScore = (s: Side) => healthShare(s) + KO_WEIGHT * s.kos;

function shoutMods(mine: Shout, theirs: Shout): { atk: number; taken: number } {
  switch (mine) {
    case 'attack': return { atk: 1.3, taken: 1.2 };
    case 'hold': return { atk: 0.75, taken: 0.78 };
    case 'focus': return { atk: 1.1, taken: 1 };
    case 'counter': return theirs === 'attack' ? { atk: 1.2, taken: 0.88 } : { atk: 0.9, taken: 1.04 };
    default: return { atk: 0.6, taken: 1 };
  }
}

const mostHurt = (list: Fighter[]) => list.reduce((best, f) => (f.hp / f.maxHp < best.hp / best.maxHp ? f : best), list[0]);

// Is this order allowed? Bad parts are dropped, so a stale or made-up order can't do anything it shouldn't.
export function cleanCommand(state: BattleState, sideIndex: 0 | 1, raw: unknown): Command {
  const c = (raw ?? {}) as Partial<Command>;
  const me = state.sides[sideIndex];
  const them = state.sides[sideIndex === 0 ? 1 : 0];
  const shout = SHOUTS.some((s) => s.id === c.shout) ? (c.shout as Shout) : 'hold';
  const sub = c.sub && me.field.some((f) => f.id === c.sub!.out) && me.bench.some((f) => f.id === c.sub!.in) ? { out: c.sub.out, in: c.sub.in } : null;
  const unleash = typeof c.unleash === 'string' && me.field.some((f) => f.id === c.unleash && f.hp > 0 && !f.unleashed) ? c.unleash : null;
  const target = typeof c.target === 'string' && them.field.some((f) => f.id === c.target && f.hp > 0) ? c.target : null;
  return { shout, sub, unleash, target };
}

// Plays one round. Returns a new state; the old one is left alone.
export function playRound(previous: BattleState, commands: [Command, Command], random: () => number = Math.random): BattleState {
  if (previous.over) return previous;
  const state: BattleState = JSON.parse(JSON.stringify(previous));
  state.round++;
  const log: string[] = [];
  const events: BattleEvent[] = [];
  state.scorers ??= []; // matches saved before scorers were recorded

  // Substitutions happen first: the new fighter takes the old one's place, at full health.
  state.sides.forEach((side, i) => {
    const sub = commands[i].sub;
    if (!sub) return;
    const out = side.field.findIndex((f) => f.id === sub.out);
    const inn = side.bench.findIndex((f) => f.id === sub.in);
    if (out < 0 || inn < 0) return;
    log.push(`🔁 ${side.name}: ${side.bench[inn].name} comes on for ${side.field[out].name}.`);
    events.push({ t: 'sub', side: i, id: side.bench[inn].id, text: log[log.length - 1] });
    side.field[out] = side.bench[inn];
    side.bench.splice(inn, 1);
  });

  // If a whole team is down but still has subs, the best one comes on by themselves.
  for (const side of state.sides) {
    if (standing(side).length || !side.bench.length) continue;
    const best = [...side.bench].sort((x, y) => y.ovr - x.ovr)[0];
    side.bench.splice(side.bench.indexOf(best), 1);
    log.push('🆘 ' + side.name + ': ' + best.name + ' rushes on!');
    events.push({ t: 'sub', side: state.sides.indexOf(side), id: best.id, text: log[log.length - 1] });
    side.field[0] = best;
  }

  for (const [i, side] of state.sides.entries()) {
    const shout = SHOUTS.find((s) => s.id === commands[i].shout)!;
    log.push(`${side.crest} “${shout.label}”`);
  }

  // Both teams attack at the same time, from how they stood at the start of the round.
  interface Hit { from: Fighter; to: Fighter; amount: number; crit: boolean; side: number }
  const hits: Hit[] = [];
  state.sides.forEach((side, i) => {
    const foe = state.sides[1 - i];
    const mine = shoutMods(commands[i].shout, commands[1 - i].shout);
    const theirs = shoutMods(commands[1 - i].shout, commands[i].shout);
    const teamAttack = 1 + 0.08 * Math.min(2, countOf(side, 'WVR'));
    const foeGuard = 1 - 0.08 * Math.min(2, countOf(foe, 'WRD'));
    const foeDodge = 0.05 + 0.06 * Math.min(2, countOf(foe, 'SEE'));
    for (const f of standing(side)) {
      const unleashed = commands[i].unleash === f.id && !f.unleashed;
      const strikes = f.pos === 'STR' ? 2 : 1;
      const power = f.pos === 'BRK' ? 1.35 : f.pos === 'STR' ? 0.65 : f.pos === 'MND' ? 0.45 : f.pos === 'GRD' ? 0.75 : f.pos === 'WRD' ? 0.85 : 1;
      if (unleashed) {
        log.push(`💥 ${f.name} is unleashed!`);
        events.push({ t: 'unleash', side: i, id: f.id, text: log[log.length - 1] });
      }
      for (let k = 0; k < strikes; k++) {
        const targets = standing(foe);
        if (!targets.length) break;
        const ordered = commands[i].target ? targets.find((t) => t.id === commands[i].target) : undefined;
        let to = targets[Math.floor(random() * targets.length)];
        if (ordered && random() < 0.65) to = ordered;
        else if (commands[i].shout === 'focus' && random() < 0.7) to = mostHurt(targets);
        const guard = targets.find((t) => t.pos === 'GRD');
        if (guard && to !== guard && random() < 0.3) to = guard;
        if (random() < foeDodge) {
          hits.push({ from: f, to, amount: 0, crit: false, side: i });
          continue;
        }
        const crit = random() < (f.pos === 'SEE' ? 0.22 : 0.08) + (f.crit ?? 0);
        // A defender who has been unleashed this round is wide open.
        const exposed = commands[1 - i].unleash === to.id ? 1.3 : 1;
        const amount = f.ovr * 0.22 * power * teamAttack * mine.atk * theirs.taken * foeGuard * exposed * (unleashed ? 1.7 : 1) * (crit ? 1.6 : 1) * (f.power ?? 1) * (0.7 + random() * 0.6);
        hits.push({ from: f, to, amount: Math.max(1, Math.round(amount)), crit, side: i });
      }
      if (unleashed) {
        f.charges = (f.charges ?? 1) - 1;
        f.unleashed = f.charges <= 0;
      }
    }
  });

  // Strikes land in a mixed-up order (it doesn't change who gets hurt, only who gets the score).
  for (let i = hits.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [hits[i], hits[j]] = [hits[j], hits[i]];
  }
  for (const hit of hits) {
    if (hit.to.hp <= 0) continue;
    if (!hit.amount) {
      events.push({ t: 'miss', side: hit.side, from: hit.from.id, to: hit.to.id, text: `💨 ${hit.to.name} dodges ${hit.from.name}.` });
      continue;
    }
    hit.to.hp = Math.max(0, hit.to.hp - hit.amount);
    const ko = hit.to.hp === 0;
    let text = `⚔️ ${hit.from.name} hits ${hit.to.name} for ${hit.amount}.`;
    if (hit.crit) {
      text = `⭐ ${hit.from.name} lands a huge hit on ${hit.to.name} (${hit.amount}).`;
      log.push(text);
    }
    if (ko) {
      state.sides[hit.side].kos++;
      state.scorers.push({ round: state.round, side: hit.side, by: hit.from.name, victim: hit.to.name });
      text = `❌ ${hit.from.name} knocks out ${hit.to.name}!`;
      log.push(text);
    }
    events.push({ t: 'hit', side: hit.side, from: hit.from.id, to: hit.to.id, amount: hit.amount, crit: hit.crit, ko, hp: hit.to.hp, text });
  }

  // Healing and rallying, for whoever is still up.
  state.sides.forEach((side, i) => {
    for (const mender of standing(side).filter((f) => f.pos === 'MND')) {
      const hurt = standing(side).filter((f) => f.hp < f.maxHp);
      if (!hurt.length) break;
      const who = mostHurt(hurt);
      const gain = Math.min(who.maxHp - who.hp, Math.round(mender.ovr * 0.2));
      who.hp += gain;
      events.push({ t: 'heal', side: i, from: mender.id, to: who.id, amount: gain, hp: who.hp, text: `💚 ${mender.name} heals ${who.name} (+${gain}).` });
    }
    if (commands[i].shout === 'rally') {
      for (const f of standing(side)) {
        const gain = Math.min(f.maxHp - f.hp, Math.round(f.maxHp * 0.04));
        if (gain <= 0) continue;
        f.hp += gain;
        events.push({ t: 'heal', side: i, from: null, to: f.id, amount: gain, hp: f.hp, text: `📣 ${f.name} rallies (+${gain}).` });
      }
    }
  });

  const up = state.sides.map((s) => standing(s).length);
  const canReplace = state.sides.map((s) => s.bench.length > 0);
  const wiped = [up[0] === 0 && !canReplace[0], up[1] === 0 && !canReplace[1]];
  if (wiped[0] || wiped[1]) {
    state.over = true;
    state.winner = wiped[0] && wiped[1] ? null : wiped[0] ? 1 : 0;
  } else if (state.round >= MAX_ROUNDS) {
    state.over = true;
    const diff = fullTimeScore(state.sides[0]) - fullTimeScore(state.sides[1]);
    state.winner = Math.abs(diff) <= DRAW_MARGIN ? null : diff > 0 ? 0 : 1;
  }
  if (state.over) log.push(state.winner === null ? '🤝 Full time: it’s a draw.' : `🏆 ${state.sides[state.winner].name} win!`);
  state.log = log;
  state.events = events;
  return state;
}

// The computer's orders: mostly chance, with a little sense.
export function aiCommand(state: BattleState, sideIndex: 0 | 1, random: () => number = Math.random): Command {
  const me = state.sides[sideIndex];
  const them = state.sides[sideIndex === 0 ? 1 : 0];
  const share = healthShare(me);
  const pick = (weights: [Shout, number][]) => {
    let r = random() * weights.reduce((n, w) => n + w[1], 0);
    for (const [shout, w] of weights) if ((r -= w) <= 0) return shout;
    return weights[0][0];
  };
  const shout = share < 0.35 ? pick([['rally', 4], ['hold', 3], ['focus', 2], ['counter', 1]]) : pick([['attack', 30], ['hold', 20], ['focus', 25], ['counter', 15], ['rally', 10]]);
  const down = me.field.find((f) => f.hp <= 0);
  const fresh = [...me.bench].sort((a, b) => b.ovr - a.ovr)[0];
  const stars = standing(me).filter((f) => !f.unleashed).sort((a, b) => b.ovr - a.ovr);
  const targets = standing(them);
  return {
    shout,
    sub: down && fresh ? { out: down.id, in: fresh.id } : null,
    unleash: stars.length && random() < 0.25 ? stars[0].id : null,
    target: targets.length && random() < 0.2 ? mostHurt(targets).id : null,
  };
}

// A random number generator that always gives the same run for the same seed, so a match can be watched again.
export function seededRandom(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Every round from here to full time (the computer gives both sides' orders), one state per round.
export function playToEnd(state: BattleState, random: () => number = Math.random): BattleState[] {
  const frames: BattleState[] = [];
  let s = state;
  while (!s.over) {
    s = playRound(s, [aiCommand(s, 0, random), aiCommand(s, 1, random)], random);
    frames.push(s);
  }
  return frames;
}

// Plays a battle to the end with the computer giving both sides' orders.
export function autoPlay(state: BattleState, random: () => number = Math.random): BattleState {
  let s = state;
  while (!s.over) s = playRound(s, [aiCommand(s, 0, random), aiCommand(s, 1, random)], random);
  return s;
}
