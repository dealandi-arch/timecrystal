'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import TimeCrystalRPG from '../rpg/TimeCrystalRPG';
import { getLevel } from '../rpg/levels';
import { useProfile } from '../profile/ProfileContext';
import { RankBadge } from '../profile/RankBadge';
import { formatTime } from '../profile/formatTime';
import { GLORY_PER_POINT, REGNUM_POINT_CAP } from '../regnum/rules';
import { CHAMPION_SHARDS, FIGHT_LOSS_POINTS, FIGHT_WIN_POINTS, FINALISTS, FINALS_ROUND_DAYS, LEAGUE_SIZE, PLACE_POINTS, RIFT_POINT_CAP, RUNNER_UP_SHARDS, STACK_MIN_SCORE, type Zone } from './rules';

interface Row {
  id: string;
  position: number;
  name: string;
  rank: number;
  pts: number;
  track: number;
  fight: number;
  rift: number;
  stack: number;
  stackBest: number;
  regnum?: number;
  glory?: number;
  w: number;
  l: number;
  times: (number | null)[];
  zone: Zone;
}
interface TieView {
  a: string;
  b: string;
  aName: string;
  bName: string;
  winner: string | null;
  legs: { a: number; b: number } | null;
  ways: { name: string; way: string; a: number | null; b: number | null; won: 'a' | 'b' | null }[] | null;
  aSkipped: boolean;
  bSkipped: boolean;
  times: { a: (number | null)[]; b: (number | null)[] } | null;
  mine: boolean;
}
interface FinalsView {
  season: number;
  stage: 'semi' | 'final' | 'done';
  deadline: string;
  levels: { id: number; name: string }[] | null;
  semis: TieView[];
  ties: TieView[];
  champion: string | null;
}
interface View {
  me: string;
  godly: boolean;
  season: { number: number; endsAt: string; days: number; levels: { id: number; name: string }[] } | null;
  myTier: number | null;
  divisions: number;
  tier: { tier: number; rows: Row[] } | null;
  finals: FinalsView | null;
  moreFinals: FinalsView[];
  history?: { season: number; champion: string | null; runnerUp: string | null; semifinalists: string[] }[];
  message?: string;
}

const ZONES: Record<Exclude<Zone, null>, string> = { finals: '🏆 Finals', up: '⬆ Promotion', down: '⬇ Relegation' };
const time = (t: number | null) => (t === null ? '–' : formatTime(t));
const timeLeft = (iso: string) => {
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return 'ending now';
  const hours = Math.floor(ms / 3600000);
  return hours >= 24 ? `${Math.floor(hours / 24)} days ${hours % 24}h left` : hours >= 1 ? `${hours}h left` : `${Math.ceil(ms / 60000)} min left`;
};

// One division track, played on its own. A finished run is checked by the server like any other, then counted.
function Track({ levelId, onBack }: { levelId: number; onBack: () => void }) {
  const custom = useMemo(() => {
    const level = getLevel(levelId);
    return level ? { levels: [level], finale: { title: 'Division run finished!', text: 'If your clear was saved (see the message on the win screen), your best time now counts. Play it again to go faster.' } } : null;
  }, [levelId]);
  return (
    <div>
      <button className="ability-btn story-skip" onClick={onBack}>
        ← Back to the divisions
      </button>
      <p className="gacha-fine">Your best time on this track counts. Runs where you use a help ability don’t.</p>
      {custom ? <TimeCrystalRPG key={levelId} mode="custom" custom={custom} /> : <p className="event-error">That track doesn’t exist.</p>}
    </div>
  );
}

// where to play each way of a finals tie
const WAY_LINK: Record<string, string> = { rift: '/rift', stack: '/stack', regnum: '/regnum', fight: '/pvp' };
const wayValue = (way: string, v: number | null) => (v === null ? '–' : way.startsWith('race') ? time(v) : way === 'rift' ? `floor ${v}` : String(v));

function FinalsBox({ f, me, onRace, onSkip, busy }: { f: FinalsView; me: string; onRace: (level: number) => void; onSkip: () => void; busy: boolean }) {
  const tie = (t: TieView, key: string) => (
    <li key={key} className={t.mine ? 'on' : ''}>
      <span>
        <b className={t.winner === t.a ? 'won' : ''}>{t.aName}</b>
        {t.aSkipped && <small> (skipped, out)</small>} {t.legs ? `${t.legs.a}–${t.legs.b}` : 'v'} <b className={t.winner === t.b ? 'won' : ''}>{t.bName}</b>
        {t.bSkipped && <small> (skipped, out)</small>}
      </span>
      {t.mine && t.ways && (
        <table className="finals-ways">
          <tbody>
            {t.ways.map((w, i) => (
              <tr key={w.way + i}>
                <td>{WAY_LINK[w.way] ? <Link href={WAY_LINK[w.way]}>{w.name}</Link> : w.name}</td>
                <td className={w.won === 'a' ? 'won' : ''}>{w.way === 'fight' ? (w.won === 'a' ? 'won' : 'lost') : wayValue(w.way, w.a)}</td>
                <td className={w.won === 'b' ? 'won' : ''}>{w.way === 'fight' ? (w.won === 'b' ? 'won' : 'lost') : wayValue(w.way, w.b)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </li>
  );
  const myTie = f.stage !== 'done' ? f.ties.find((t) => t.mine) : undefined;
  const iSkipped = !!myTie && ((myTie.a === me && myTie.aSkipped) || (myTie.b === me && myTie.bSkipped));
  return (
    <section className="kdv-tournament">
      <h3>
        🏆 Season {f.season} finals <small>· {f.stage === 'semi' ? 'Semi-finals' : f.stage === 'final' ? 'Final' : 'Finished'}{f.stage !== 'done' ? ` · ${timeLeft(f.deadline)}` : ''}</small>
      </h3>
      {f.champion && (
        <p className="event-ok">
          👑 Champion: <b>{f.champion}</b>
        </p>
      )}
      {f.semis.length > 0 && <ul className="pvp-list">{f.semis.map((t, i) => tie(t, `semi${i}`))}</ul>}
      <ul className="pvp-list">{f.ties.map((t, i) => tie(t, `tie${i}`))}</ul>
      {iSkipped && <p className="event-error">You skipped this tie, so you’re out of the finals.</p>}
      {myTie && f.levels && !iSkipped && (
        <div>
          <p>
            <b>Play your tie now.</b> Only what you play during this round counts. Win more ways than your opponent to go through:
          </p>
          <p>
            {f.levels.map((l, i) => (
              <button key={l.id + '-' + i} className="ability-btn" onClick={() => onRace(l.id)}>
                🏁 Race leg {i + 1}: {l.name}
              </button>
            ))}{' '}
            <Link className="ability-btn story-skip" href="/rift">
              🌀 Rift
            </Link>{' '}
            <Link className="ability-btn story-skip" href="/stack">
              💎 Crystal Stack
            </Link>{' '}
            <Link className="ability-btn story-skip" href="/regnum">
              👑 Regnum
            </Link>{' '}
            <Link className="ability-btn story-skip" href="/pvp">
              ⚔ Player Fight
            </Link>
          </p>
          <p>
            <button
              className="ability-btn finals-skip"
              disabled={busy}
              onClick={() => window.confirm('Skip your finals tie? You’ll be eliminated, and your opponent goes through.') && onSkip()}
            >
              ⏭ Skip (you’ll be eliminated)
            </button>
          </p>
        </div>
      )}
    </section>
  );
}

function WinnersHistory({ rows }: { rows: NonNullable<View['history']> }) {
  if (!rows.length) return null;
  return (
    <section className="kdv-tournament">
      <h3>📜 Winners history</h3>
      <table className="finals-history">
        <thead>
          <tr>
            <th>Season</th>
            <th>👑 Champion</th>
            <th>🥈 Runner-up</th>
            <th>Semi-finalists</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((h) => (
            <tr key={h.season}>
              <td>{h.season}</td>
              <td>
                <b>{h.champion ?? '–'}</b>
              </td>
              <td>{h.runnerUp ?? '–'}</td>
              <td>{h.semifinalists.join(', ') || '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export default function LeagueHub() {
  const { profile, loading } = useProfile();
  const [view, setView] = useState<View | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [tier, setTier] = useState<number | null>(null);
  const [track, setTrack] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (which?: number | null) => {
    const res = await fetch(`/api/league${which ? `?tier=${which}` : ''}`, { cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    if (res.ok) setView(data);
    else setNote({ ok: false, text: data?.error ?? 'Could not load the divisions.' });
  }, []);

  useEffect(() => {
    if (profile && track === null) load(tier);
  }, [profile, track, tier, load]);

  async function act(body: Record<string, unknown>) {
    setBusy(true);
    setNote(null);
    const res = await fetch('/api/league', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setNote({ ok: false, text: data?.error ?? 'That didn’t work.' });
    setView(data);
    if (data.message) setNote({ ok: true, text: data.message });
  }

  async function challenge(id: string) {
    setNote(null);
    const res = await fetch('/api/pvp/challenge', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'send', who: id, kind: 'arena' }) });
    const data = await res.json().catch(() => ({}));
    setNote(res.ok ? { ok: true, text: `Challenge sent to ${data.opponentName}. It’s open for 10 minutes; you’ll be taken to the fight when they accept.` } : { ok: false, text: data?.error ?? 'The challenge didn’t send.' });
  }

  if (loading) return <p>Loading…</p>;
  if (!profile) return <p>Sign in to see your division.</p>;
  if (track !== null) return <Track levelId={track} onBack={() => setTrack(null)} />;
  if (!view) return note ? <p className="event-error">{note.text}</p> : <p>Loading…</p>;

  const shown = view.tier;
  const own = !!shown && view.myTier === shown.tier;
  return (
    <div>
      {note && <p className={note.ok ? 'event-ok' : 'event-error'}>{note.text}</p>}
      <details className="kdv-organise">
        <summary>📜 How divisions and points work</summary>
        <ul>
          <li>
            Everyone is in a division automatically. New accounts start in the lowest one. Each division has up to {LEAGUE_SIZE} players, and a season lasts 14 days.
          </li>
          <li>
            <b>Your points come from four places at once:</b>
          </li>
          <li>
            🏁 <b>Race tracks.</b> Each season has two tracks. On each, everyone in your division with a time is placed by speed, and gets {PLACE_POINTS.slice(0, 4).join(', ')}… points for 1st, 2nd, 3rd, 4th (down to {PLACE_POINTS[PLACE_POINTS.length - 1]}
            for 9th, then 1 point for any time).
          </li>
          <li>
            ⚔️ <b>Player Fights.</b> Against each player in your division, your first two fights count: {FIGHT_WIN_POINTS} points for a win and {FIGHT_LOSS_POINTS} just for playing.
          </li>
          <li>
            🌀 <b>Rift Run.</b> One point for every floor of your deepest Rift run this season (up to {RIFT_POINT_CAP}).
          </li>
          <li>
            👑 <b>Regnum.</b> Rule your kingdom: every {GLORY_PER_POINT} Glory you earn this season is a point (up to {REGNUM_POINT_CAP}). <Link href="/regnum">Play Regnum</Link>.
          </li>
          <li>
            💎 <b>Crystal Stack (pure skill).</b> Everyone in your division with a tower of {STACK_MIN_SCORE} or more is placed by their best tower this season, with the same points as a race track. <Link href="/stack">Play Crystal Stack</Link>.
          </li>
          <li>
            At the end of the season, Division 1’s top {FINALISTS} play a finals tournament (1 v 4 and 2 v 3, then the final: {FINALS_ROUND_DAYS} days a round. A tie is won in many ways, played only during the round: two race legs, the deepest Rift run, the tallest Crystal Stack, the most Regnum Glory and up to two Player Fights. Pressing Skip puts you out). The champion wins 💎 {CHAMPION_SHARDS} and the runner-up
            💎 {RUNNER_UP_SHARDS}.
          </li>
          <li>The bottom 3 of each division (18th to 20th when it’s full) go down, and the top 3 of the division below come up.</li>
          <li>You have to have scored to go up. If someone in the top 3 has 0 points, they stay where they are, and the 1st place of the division below jumps straight up two divisions in their place. Divisions stay the same size: the bottom of the table goes down.</li>
        </ul>
      </details>

      {view.season ? (
        <p>
          <strong>Season {view.season.number}</strong> · {timeLeft(view.season.endsAt)} · {view.divisions} division{view.divisions === 1 ? '' : 's'}
          {view.myTier && <> · you’re in <b>Division {view.myTier}</b></>}
        </p>
      ) : (
        <p>The first season is starting. Reload in a moment.</p>
      )}

      {view.finals && <FinalsBox f={view.finals} me={view.me} onRace={setTrack} onSkip={() => act({ action: 'skipFinals' })} busy={busy} />}
      {view.moreFinals.map((f) => (
        <FinalsBox key={f.season} f={f} me={view.me} onRace={setTrack} onSkip={() => act({ action: 'skipFinals' })} busy={busy} />
      ))}
      {view.history && <WinnersHistory rows={view.history} />}

      {shown && (
        <>
          <p>
            <label>
              Division{' '}
              <select value={shown.tier} onChange={(e) => setTier(Number(e.target.value))}>
                {Array.from({ length: view.divisions }, (_, i) => i + 1).map((t) => (
                  <option key={t} value={t}>
                    Division {t}
                    {t === view.myTier ? ' (yours)' : ''}
                  </option>
                ))}
              </select>
            </label>{' '}
            {view.myTier && view.myTier !== shown.tier && (
              <button className="ability-btn story-skip" onClick={() => setTier(view.myTier)}>
                Back to mine
              </button>
            )}
          </p>
          <h3>
            Division {shown.tier} <small>({shown.rows.length}/{LEAGUE_SIZE})</small>
          </h3>
          {own && view.season && (
            <p>
              {view.season.levels.map((l, i) => (
                <button key={l.id + '-' + i} className="ability-btn" onClick={() => setTrack(l.id)}>
                  🏁 Track {i + 1}: {l.name}
                </button>
              ))}{' '}
              <Link href="/pvp" className="ability-btn">
                ⚔️ Player Fights
              </Link>{' '}
              <Link href="/rift" className="ability-btn">
                🌀 Rift Run
              </Link>{' '}
              <Link href="/stack" className="ability-btn">
                💎 Crystal Stack
              </Link>{' '}
              <Link href="/regnum" className="ability-btn">
                👑 Regnum
              </Link>
            </p>
          )}
          <div style={{ overflowX: 'auto' }}>
            <table className="profile-runs-table rank3d-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Player</th>
                  <th title="Race track points">🏁</th>
                  <th title="Player Fight points">⚔️</th>
                  <th title="Rift points">🌀</th>
                  <th title="Crystal Stack points">💎</th>
                  <th title="Regnum points (from Glory)">👑</th>
                  <th>Pts</th>
                  <th>Best times</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {shown.rows.map((r) => (
                  <tr key={r.id} className={`${r.id === view.me ? 'me' : ''}${r.zone ? ` zone-${r.zone}` : ''}`}>
                    <td>{r.position}</td>
                    <td>
                      <Link href={`/profiles/${r.id}`}>{r.name}</Link> <RankBadge rank={r.rank} />
                      {r.zone && <small className="zone-label"> {ZONES[r.zone]}</small>}
                    </td>
                    <td>{r.track}</td>
                    <td>{r.fight}</td>
                    <td>{r.rift}</td>
                    <td>
                      {r.stack}
                      {r.stackBest ? <small> ({r.stackBest})</small> : null}
                    </td>
                    <td>
                      {r.regnum ?? 0}
                      {r.glory ? <small> ({r.glory})</small> : null}
                    </td>
                    <td>
                      <strong>{r.pts}</strong>
                    </td>
                    <td>
                      <small>{r.times.map(time).join(' / ')}</small>
                    </td>
                    <td>
                      {own && r.id !== view.me && (
                        <button className="ability-btn" onClick={() => challenge(r.id)}>
                          Challenge
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {view.godly && (
        <p>
          {view.season && (
            <button className="ability-btn story-skip" disabled={busy} onClick={() => window.confirm('End this season now? Finals, promotions and relegations happen straight away.') && act({ action: 'endSeason' })}>
              👑 End the season now
            </button>
          )}{' '}
          {[view.finals, ...view.moreFinals].some((f) => f && f.stage !== 'done') && (
            <button className="ability-btn story-skip" disabled={busy} onClick={() => window.confirm('Decide the current finals round now, with the results so far?') && act({ action: 'advanceFinals' })}>
              👑 Decide this finals round now
            </button>
          )}
        </p>
      )}
    </div>
  );
}
