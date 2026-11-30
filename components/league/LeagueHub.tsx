'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import TimeCrystalRPG from '../rpg/TimeCrystalRPG';
import { getLevel } from '../rpg/levels';
import { useProfile } from '../profile/ProfileContext';
import { RankBadge } from '../profile/RankBadge';
import { formatTime } from '../profile/formatTime';
import { CHAMPION_SHARDS, FINALISTS, FINALS_ROUND_DAYS, LEAGUE_SIZE, MODE_NAMES, type Mode, RUNNER_UP_SHARDS, type Zone } from './rules';

interface Row {
  id: string;
  position: number;
  name: string;
  power: number;
  p: number;
  w: number;
  d: number;
  l: number;
  pts: number;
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
  times: { a: (number | null)[]; b: (number | null)[] } | null;
  mine: boolean;
}
interface FinalsView {
  season: number;
  mode: Mode;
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
  joined: boolean;
  myTier: number | null;
  tiers: { tier: number; mode: Mode; rows: Row[] }[];
  finals: FinalsView | null;
  moreFinals: FinalsView[];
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

// One league track, played on its own. A finished run is checked by the server like any other, then counted.
function Track({ levelId, onBack }: { levelId: number; onBack: () => void }) {
  const custom = useMemo(() => {
    const level = getLevel(levelId);
    return level ? { levels: [level], finale: { title: 'League run finished!', text: 'If your clear was saved (see the message on the win screen), your best time now counts in the league. Play it again to go faster.' } } : null;
  }, [levelId]);
  return (
    <div>
      <button className="ability-btn story-skip" onClick={onBack}>
        ← Back to the league
      </button>
      <p className="gacha-fine">Your best time on this track counts. Runs where you use a help ability don’t.</p>
      {custom ? <TimeCrystalRPG key={levelId} mode="custom" custom={custom} /> : <p className="event-error">That track doesn’t exist.</p>}
    </div>
  );
}

function FinalsBox({ f, onRace }: { f: FinalsView; onRace: (level: number) => void }) {
  const tie = (t: TieView, key: string) => (
    <li key={key} className={t.mine ? 'on' : ''}>
      <span>
        <b className={t.winner === t.a ? 'won' : ''}>{t.aName}</b> {t.legs ? `${t.legs.a}–${t.legs.b}` : 'v'} <b className={t.winner === t.b ? 'won' : ''}>{t.bName}</b>
        {t.times && (
          <small>
            {' '}
            · {t.times.a.map(time).join(' / ')} v {t.times.b.map(time).join(' / ')}
          </small>
        )}
      </span>
    </li>
  );
  const mine = f.ties.some((t) => t.mine) && f.stage !== 'done';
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
      {mine && f.mode === 'race' && f.levels && (
        <p>
          Your two legs:{' '}
          {f.levels.map((l, i) => (
            <button key={l.id + '-' + i} className="ability-btn" onClick={() => onRace(l.id)}>
              🏁 Leg {i + 1}: {l.name}
            </button>
          ))}
        </p>
      )}
      {mine && f.mode === 'pvp' && (
        <p className="gacha-fine">
          Play your opponent twice in <Link href="/pvp">Player Fights</Link> before time runs out.
        </p>
      )}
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

  const load = useCallback(async () => {
    const res = await fetch('/api/league', { cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    if (res.ok) setView(data);
    else setNote({ ok: false, text: data?.error ?? 'Could not load the leagues.' });
  }, []);

  useEffect(() => {
    if (profile && track === null) load();
  }, [profile, track, load]);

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
  if (!profile) return <p>Sign in to join a league.</p>;
  if (track !== null) return <Track levelId={track} onBack={() => setTrack(null)} />;
  if (!view) return note ? <p className="event-error">{note.text}</p> : <p>Loading…</p>;

  const shownTier = view.tiers.find((t) => t.tier === (tier ?? view.myTier ?? 1)) ?? view.tiers[0];
  return (
    <div>
      {note && <p className={note.ok ? 'event-ok' : 'event-error'}>{note.text}</p>}
      <details className="kdv-organise">
        <summary>📜 How the leagues work</summary>
        <ul>
          <li>Each league has up to {LEAGUE_SIZE} players. When the lowest one is full, a new league opens below it. A season lasts 14 days.</li>
          <li>
            <b>🏁 Race league:</b> two legs, one on each of the season’s two tracks. You’re compared with everyone in your league on each track: the faster time wins the leg (3 points, or 1 each for a dead heat). A time beats no
            time. Level on points? Legs won, then tracks finished, then total time.
          </li>
          <li>
            <b>⚔️ PvP league:</b> two legs against each player. Your first two finished Player Fights against someone this season count: 3 points a win. Level? Wins, then fewest defeats.
          </li>
          <li>
            At the end of the season, League 1’s top {FINALISTS} play a finals tournament (1 v 4 and 2 v 3, then the final: two legs each, {FINALS_ROUND_DAYS} days a round). A tie that stays level goes to the higher league finisher.
            The champion wins 💎 {CHAMPION_SHARDS}, the runner-up 💎 {RUNNER_UP_SHARDS}.
          </li>
          <li>Up to 3 go down from the bottom of each league (18th to 20th when it’s full) and up to 3 come up from the league below. You have to have played to go up. In small leagues, fewer move.</li>
        </ul>
      </details>

      {view.season ? (
        <p>
          <strong>Season {view.season.number}</strong> · {timeLeft(view.season.endsAt)}
        </p>
      ) : (
        <p>No season is running yet. Join to start the first one.</p>
      )}

      {!view.joined ? (
        <button className="ability-btn" disabled={busy} onClick={() => act({ action: 'join' })}>
          Join the league
        </button>
      ) : (
        <button className="ability-btn story-skip" disabled={busy} onClick={() => window.confirm('Leave the league? Your results this season are removed, and rejoining puts you in the lowest league.') && act({ action: 'leave' })}>
          Leave the league
        </button>
      )}

      {view.finals && <FinalsBox f={view.finals} onRace={setTrack} />}
      {view.moreFinals.map((f) => (
        <FinalsBox key={f.season} f={f} onRace={setTrack} />
      ))}

      {shownTier && (
        <>
          {view.tiers.length > 1 && (
            <div className="rank3d-tabs" role="tablist">
              {view.tiers.map((t) => (
                <button key={t.tier} role="tab" aria-selected={t.tier === shownTier.tier} className={t.tier === shownTier.tier ? 'on' : ''} onClick={() => setTier(t.tier)}>
                  League {t.tier}
                  {t.tier === view.myTier ? ' (you)' : ''}
                </button>
              ))}
            </div>
          )}
          <h3>
            League {shownTier.tier} · {MODE_NAMES[shownTier.mode]} <small>({shownTier.rows.length}/{LEAGUE_SIZE})</small>
          </h3>
          {view.godly && (
            <p>
              <button className="ability-btn story-skip" disabled={busy} onClick={() => act({ action: 'setMode', tier: shownTier.tier, mode: shownTier.mode === 'race' ? 'pvp' : 'race' })}>
                👑 Make this a {shownTier.mode === 'race' ? 'PvP' : 'race'} league
              </button>
            </p>
          )}
          {view.joined && view.myTier === shownTier.tier && shownTier.mode === 'race' && view.season && (
            <p>
              {view.season.levels.map((l, i) => (
                <button key={l.id + '-' + i} className="ability-btn" onClick={() => setTrack(l.id)}>
                  🏁 Race leg {i + 1}: {l.name}
                </button>
              ))}
            </p>
          )}
          <div style={{ overflowX: 'auto' }}>
            <table className="profile-runs-table rank3d-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Player</th>
                  <th title="Legs decided">P</th>
                  <th>W</th>
                  <th>D</th>
                  <th>L</th>
                  {shownTier.mode === 'race' && (
                    <>
                      <th>Leg 1</th>
                      <th>Leg 2</th>
                    </>
                  )}
                  <th>Pts</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {shownTier.rows.map((r) => (
                  <tr key={r.id} className={`${r.id === view.me ? 'me' : ''}${r.zone ? ` zone-${r.zone}` : ''}`}>
                    <td>{r.position}</td>
                    <td>
                      <Link href={`/profiles/${r.id}`}>{r.name}</Link> <RankBadge power={r.power} />
                      {r.zone && <small className="zone-label"> {ZONES[r.zone]}</small>}
                    </td>
                    <td>{r.p}</td>
                    <td>{r.w}</td>
                    <td>{r.d}</td>
                    <td>{r.l}</td>
                    {shownTier.mode === 'race' && (
                      <>
                        <td>{time(r.times[0])}</td>
                        <td>{time(r.times[1])}</td>
                      </>
                    )}
                    <td>
                      <strong>{r.pts}</strong>
                    </td>
                    <td>
                      {shownTier.mode === 'pvp' && view.joined && view.myTier === shownTier.tier && r.id !== view.me && (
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
            <button className="ability-btn story-skip" disabled={busy} onClick={() => window.confirm('End this league season now? Finals, promotions and relegations happen straight away.') && act({ action: 'endSeason' })}>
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
