'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import KdvPortrait from './KdvPortrait';
import { POSITION_BY_ID } from './database';
import { type BattleEvent, type BattleState, type Fighter, MAX_ROUNDS } from './engine';

// The match as you watch it: both teams on the pitch, every strike, dodge and heal played one after another,
// the scoreboard, and who scored.

// Where each spot stands (percent), for the left team; the right team is mirrored. Same order as the squad:
// Guardian, Warden, Breaker, Striker, Weaver, Mender, Seer.
const SPOTS: [number, number][] = [[7, 50], [19, 50], [40, 27], [40, 73], [30, 50], [19, 15], [19, 85]];
const spotOf = (side: number, index: number) => {
  const [x, y] = SPOTS[index % SPOTS.length];
  return { x: side === 0 ? x : 100 - x, y };
};
const STEP_MS: Record<BattleEvent['t'], number> = { sub: 900, unleash: 800, hit: 520, miss: 420, heal: 320 };

interface Playing {
  frames: BattleState[];
  from: BattleState; // how things stood before the frame being played
  frame: number;
  step: number; // events of this frame already shown
}

// Works out what the pitch should show part-way through a round.
export function snapshot(p: Playing) {
  const target = p.frames[p.frame];
  const before = p.frame === 0 ? p.from : p.frames[p.frame - 1];
  const hp = new Map<string, number>();
  target.sides.forEach((side, i) => {
    for (const f of side.field) hp.set(`${i}:${f.id}`, before.sides[i].field.find((x) => x.id === f.id)?.hp ?? f.maxHp);
  });
  const events = target.events ?? [];
  const kos = [before.sides[0].kos, before.sides[1].kos];
  const scorers = [...(before.scorers ?? [])];
  for (const e of events.slice(0, p.step)) {
    if (e.t === 'heal') hp.set(`${e.side}:${e.to}`, e.hp);
    if (e.t !== 'hit') continue;
    const victimSide = 1 - e.side;
    hp.set(`${victimSide}:${e.to}`, e.hp);
    if (e.ko) {
      kos[e.side]++;
      const scorer = target.sides[e.side].field.find((f) => f.id === e.from);
      const victim = target.sides[victimSide].field.find((f) => f.id === e.to);
      scorers.push({ round: target.round, side: e.side, by: scorer?.name ?? '?', victim: victim?.name ?? '?' });
    }
  }
  return { target, hp, kos, scorers, current: p.step > 0 ? events[p.step - 1] : null };
}

export default function MatchStage({
  state,
  frames,
  yourSide = 0,
  banner,
  onBusyChange,
  autoStart,
}: {
  state: BattleState; // the latest state
  frames?: BattleState[] | null; // the rounds to play through to get there (when more than one)
  yourSide?: number | null; // null when you're only watching
  banner?: string;
  onBusyChange?: (busy: boolean) => void;
  autoStart?: BattleState | null; // watching a whole match: the state to start from
}) {
  const [shown, setShown] = useState<BattleState>(autoStart ?? state);
  const [playing, setPlaying] = useState<Playing | null>(null);
  const [speed, setSpeed] = useState(1);
  const [paused, setPaused] = useState(false);
  const shownRef = useRef(shown);
  shownRef.current = shown;

  // The last round already shown or waiting to be shown, so a repeated update doesn't restart the replay.
  const queued = useRef(shown.round);

  // A new state arrived: play through the rounds that lead to it.
  useEffect(() => {
    const latest = frames?.length ? frames[frames.length - 1].round : state.round;
    if (latest === queued.current) return;
    const from = shownRef.current;
    const todo = (frames?.length ? frames : [state]).filter((f) => f.round > from.round);
    queued.current = latest;
    if (!todo.length || !todo[0].events?.length) {
      setShown(state);
      setPlaying(null);
      return;
    }
    setPlaying({ frames: todo, from, frame: 0, step: 0 });
    setPaused(false);
  }, [state, frames]);

  useEffect(() => onBusyChange?.(!!playing), [playing, onBusyChange]);

  useEffect(() => {
    if (!playing || paused) return;
    const events = playing.frames[playing.frame].events ?? [];
    const last = playing.step >= events.length;
    const wait = last ? 700 : playing.step === 0 ? 450 : STEP_MS[events[playing.step - 1].t];
    const timer = window.setTimeout(() => {
      if (!last) setPlaying({ ...playing, step: playing.step + 1 });
      else if (playing.frame + 1 < playing.frames.length) setPlaying({ ...playing, frame: playing.frame + 1, step: 0 });
      else {
        setShown(playing.frames[playing.frame]);
        setPlaying(null);
      }
    }, wait / speed);
    return () => window.clearTimeout(timer);
  }, [playing, paused, speed]);

  const skip = useCallback(() => {
    if (!playing) return;
    setShown(playing.frames[playing.frames.length - 1]);
    setPlaying(null);
  }, [playing]);

  const view = playing ? snapshot(playing) : null;
  const picture = view?.target ?? shown;
  const hpOf = (side: number, f: Fighter) => view?.hp.get(`${side}:${f.id}`) ?? f.hp;
  const kos = view?.kos ?? [shown.sides[0].kos, shown.sides[1].kos];
  const scorers = view?.scorers ?? shown.scorers ?? [];
  const event = view?.current ?? null;

  // Where the two fighters in the current moment stand.
  const find = (side: number, id: string) => {
    const i = picture.sides[side].field.findIndex((f) => f.id === id);
    return i < 0 ? null : spotOf(side, i);
  };
  const attackFrom = event && (event.t === 'hit' || event.t === 'miss') ? find(event.side, event.from) : null;
  const attackTo = event && (event.t === 'hit' || event.t === 'miss') ? find(1 - event.side, event.to) : null;
  const round = picture.round;
  const progress = Math.min(1, ((playing ? round - 1 : round) + (playing ? playing.step / Math.max(1, picture.events.length) : 0)) / MAX_ROUNDS);

  return (
    <div className="kdv-match">
      <div className="kdv-scoreboard" aria-live="polite">
        <span>
          {picture.sides[0].crest} {picture.sides[0].name}
        </span>
        <b>
          {kos[0]} – {kos[1]}
        </b>
        <span>
          {picture.sides[1].name} {picture.sides[1].crest}
        </span>
      </div>
      <div className="kdv-progress" aria-label={`Round ${round} of ${MAX_ROUNDS}`}>
        <i style={{ width: `${progress * 100}%` }} />
        <small>{shown.over && !playing ? 'Full time' : round === 0 ? 'Kick-off' : `Round ${round} of ${MAX_ROUNDS}`}</small>
      </div>

      <div className={`kdv-stage${banner ? ` banner-${banner}` : ''}`}>
        <span className="kdv-halfway" />
        {picture.sides.map((side, s) =>
          side.field.map((f, i) => {
            const spot = spotOf(s, i);
            const health = hpOf(s, f);
            const attacking = !!attackFrom && !!attackTo && event?.t !== 'heal' && event!.side === s && (event as { from: string }).from === f.id;
            const struck = event?.t === 'hit' && event.side !== s && event.to === f.id;
            const dodged = event?.t === 'miss' && event.side !== s && event.to === f.id;
            const healed = event?.t === 'heal' && event.side === s && event.to === f.id;
            const unleashed = event?.t === 'unleash' && event.side === s && event.id === f.id;
            const arrived = event?.t === 'sub' && event.side === s && event.id === f.id;
            // An attacker runs most of the way to its target and back.
            const left = attacking ? spot.x + (attackTo!.x - spot.x) * 0.62 : spot.x;
            const top = attacking ? spot.y + (attackTo!.y - spot.y) * 0.62 : spot.y;
            return (
              <div
                key={`${s}-${f.id}`}
                className={`kdv-actor side-${s}${health <= 0 ? ' down' : ''}${attacking ? ' attacking' : ''}${struck ? ' struck' : ''}${dodged ? ' dodged' : ''}${healed ? ' healed' : ''}${unleashed ? ' unleashed' : ''}${arrived ? ' arrived' : ''}${s === yourSide ? ' yours' : ''}`}
                style={{ left: `${left}%`, top: `${top}%` }}
                title={`${f.name} · ${POSITION_BY_ID[f.pos].name} ${f.ovr}`}
              >
                <KdvPortrait playerId={f.id} size={44} flip={s === 1} />
                <span className="kdv-actor-hp">
                  <i style={{ width: `${Math.max(0, (health / f.maxHp) * 100)}%`, background: health / f.maxHp > 0.5 ? '#4ade80' : health / f.maxHp > 0.25 ? '#facc15' : '#f87171' }} />
                </span>
                <span className="kdv-actor-name">
                  {POSITION_BY_ID[f.pos].icon} {f.name.split(' ').slice(-1)[0]}
                </span>
                {struck && event?.t === 'hit' && <span className={`kdv-float${event.crit ? ' crit' : ''}`}>−{event.amount}</span>}
                {healed && event?.t === 'heal' && <span className="kdv-float heal">+{event.amount}</span>}
                {dodged && <span className="kdv-float miss">Dodged!</span>}
              </div>
            );
          })
        )}
        {event?.t === 'hit' && event.ko && (
          <div className={`kdv-goal side-${event.side}`} key={`${round}-${playing?.step}`}>
            <b>KNOCKOUT!</b>
            <span>
              {picture.sides[event.side].crest} {scorers[scorers.length - 1]?.by} scores
            </span>
          </div>
        )}
      </div>

      <p className="kdv-commentary">{event ? event.text : shown.log[shown.log.length - 1]}</p>
      {playing && (
        <p className="kdv-controls">
          <button className="ability-btn" onClick={() => setPaused((p) => !p)}>
            {paused ? '▶ Resume' : '⏸ Pause'}
          </button>{' '}
          {[1, 2, 4].map((n) => (
            <button key={n} className={`ability-btn story-skip${speed === n ? ' on' : ''}`} onClick={() => setSpeed(n)} aria-pressed={speed === n}>
              {n}×
            </button>
          ))}{' '}
          <button className="ability-btn story-skip" onClick={skip}>
            ⏭ Skip to the result
          </button>
        </p>
      )}

      <div className="kdv-scorers">
        {[0, 1].map((s) => (
          <div key={s}>
            <strong>
              {picture.sides[s].crest} Scorers
            </strong>
            <ul>
              {scorers.filter((x) => x.side === s).length === 0 && <li className="gacha-fine">None yet</li>}
              {scorers
                .filter((x) => x.side === s)
                .map((x, i) => (
                  <li key={`${x.round}-${x.victim}-${i}`}>
                    ❌ <b>{x.by}</b> <small>knocked out {x.victim} (round {x.round})</small>
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
