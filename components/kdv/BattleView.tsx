'use client';

import { useEffect, useState } from 'react';
import MatchStage from './MatchStage';
import { POSITION_BY_ID } from './database';
import { type BattleState, type Command, type Fighter, MAX_ROUNDS, SHOUTS, type Shout, type Side, healthShare } from './engine';

function FighterRow({ f, benched }: { f: Fighter; benched?: boolean }) {
  const share = Math.max(0, f.hp / f.maxHp);
  const position = POSITION_BY_ID[f.pos];
  return (
    <li className={`kdv-fighter${f.hp <= 0 ? ' out' : ''}${benched ? ' benched' : ''}`}>
      <span title={position.name}>{position.icon}</span>
      <span className="kdv-fighter-name">
        {f.name} <b>{f.ovr}</b>
        {f.unleashed ? ' 💥' : ''}
      </span>
      <span className="kdv-hp" aria-label={`${f.hp} of ${f.maxHp} health`}>
        <i style={{ width: `${share * 100}%`, background: share > 0.5 ? '#4ade80' : share > 0.25 ? '#facc15' : '#f87171' }} />
      </span>
    </li>
  );
}

function Team({ side, yours }: { side: Side; yours: boolean }) {
  return (
    <div className={`kdv-team${yours ? ' yours' : ''}`}>
      <h3>
        {side.crest} {side.name} {yours && <small>(you)</small>}
      </h3>
      <p className="gacha-fine">
        {Math.round(healthShare(side) * 100)}% health · {side.kos} knockout{side.kos === 1 ? '' : 's'}
      </p>
      <ul>
        {side.field.map((f) => (
          <FighterRow key={f.id} f={f} />
        ))}
      </ul>
      {side.bench.length > 0 && (
        <>
          <p className="gacha-fine">Bench</p>
          <ul>
            {side.bench.map((f) => (
              <FighterRow key={f.id} f={f} benched />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

// A battle, and your orders for the next round: what to shout, who to unleash, who to go after, and substitutions.
export default function BattleView({
  state,
  side,
  onOrder,
  onAuto,
  busy,
  waiting,
  banner,
  frames,
  reward,
}: {
  state: BattleState;
  side: 0 | 1;
  onOrder: (command: Command) => void;
  onAuto?: () => void;
  busy?: boolean;
  waiting?: string; // set when your orders are in and the round hasn't played yet
  banner?: string; // your club's banner (merch)
  frames?: BattleState[] | null; // rounds to watch (when more than one was played)
  reward?: number; // Maromono earned, shown after you've watched the end
}) {
  const [replaying, setReplaying] = useState(false);
  const [shout, setShout] = useState<Shout>('focus');
  const [unleash, setUnleash] = useState('');
  const [target, setTarget] = useState('');
  const [subOut, setSubOut] = useState('');
  const [subIn, setSubIn] = useState('');
  const mine = state.sides[side];
  const theirs = state.sides[side === 0 ? 1 : 0];

  // Orders that only make sense for one round are cleared when it has been played.
  useEffect(() => {
    setUnleash('');
    setSubOut('');
    setSubIn('');
    setTarget((t) => (theirs.field.some((f) => f.id === t && f.hp > 0) ? t : ''));
  }, [state.round]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = () => onOrder({ shout, unleash: unleash || null, target: target || null, sub: subOut && subIn ? { out: subOut, in: subIn } : null });
  const result = state.winner === null ? 'It’s a draw: 1 point each.' : state.winner === side ? 'You win! 3 points.' : 'You lost this one.';

  return (
    <div className="kdv-battle">
      <MatchStage state={state} frames={frames} yourSide={side} banner={banner} onBusyChange={setReplaying} />

      {replaying ? null : state.over ? (
        <div className="pvp-result">
          <h2>{result}</h2>
          <p>
            Knockouts {mine.kos}–{theirs.kos}
            {reward ? ` · You earned Ⓜ${reward} Maromono` : ''}
          </p>
        </div>
      ) : waiting ? (
        <p className="event-ok">{waiting}</p>
      ) : (
        <div className="kdv-orders">
          <h2>
            Your orders for round {state.round + 1} of {MAX_ROUNDS}
          </h2>
          <p>
            <strong>Shout to your team</strong>
          </p>
          <div className="kdv-shouts" role="group" aria-label="Shout">
            {SHOUTS.map((s) => (
              <button key={s.id} type="button" className={`kdv-shout${shout === s.id ? ' on' : ''}`} onClick={() => setShout(s.id)} aria-pressed={shout === s.id}>
                <b>
                  {s.icon} {s.label}
                </b>
                <small>{s.effect}</small>
              </button>
            ))}
          </div>
          <div className="vote-picks">
            <label>
              💥 Unleash one of yours (once each)
              <select value={unleash} onChange={(e) => setUnleash(e.target.value)}>
                <option value="">Nobody</option>
                {mine.field
                  .filter((f) => f.hp > 0 && !f.unleashed)
                  .map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} (hits 70% harder, but takes 30% more)
                    </option>
                  ))}
              </select>
            </label>
            <label>
              🎯 “Everyone get…”
              <select value={target} onChange={(e) => setTarget(e.target.value)}>
                <option value="">Anyone</option>
                {theirs.field
                  .filter((f) => f.hp > 0)
                  .map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.hp} health)
                    </option>
                  ))}
              </select>
            </label>
            {mine.bench.length > 0 && (
              <>
                <label>
                  🔁 Take off
                  <select value={subOut} onChange={(e) => setSubOut(e.target.value)}>
                    <option value="">No substitution</option>
                    {mine.field.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name} {f.hp <= 0 ? '(knocked out)' : `(${f.hp} health)`}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Bring on
                  <select value={subIn} onChange={(e) => setSubIn(e.target.value)} disabled={!subOut}>
                    <option value="">Choose a sub</option>
                    {mine.bench.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name} · {POSITION_BY_ID[f.pos].name} {f.ovr}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}
          </div>
          <button className="event-play" onClick={send} disabled={busy || (!!subOut && !subIn)}>
            ▶ Play the round
          </button>{' '}
          {onAuto && (
            <button className="ability-btn story-skip" onClick={onAuto} disabled={busy}>
              ⏩ Simulate the rest (all chance)
            </button>
          )}
        </div>
      )}

      {!replaying && (
        <>
          <details className="kdv-squads">
            <summary>Squads, health and benches</summary>
            <div className="kdv-pitch">
              <Team side={mine} yours />
              <Team side={theirs} yours={false} />
            </div>
          </details>
          {(state.events?.length ?? 0) > 0 && (
            <details className="kdv-squads">
              <summary>Everything that happened last round</summary>
              <ul className="kdv-log">
                {state.events.map((e, i) => (
                  <li key={`${state.round}-${i}`}>{e.text}</li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </div>
  );
}
