'use client';

import { useEffect, useState } from 'react';
import { RANKED_HEROES } from '../rpg/heroRank';
import { useProfile } from './ProfileContext';

interface Standing {
  heroId: string;
  points: number;
  firsts: number;
}
interface Results {
  standings: Standing[];
  voters: number;
  mine: string[];
}

const PLACES = ['🥇', '🥈', '🥉'];
const HEROES = [...RANKED_HEROES].sort((a, b) => a.name.localeCompare(b.name));
const nameOf = (id: string) => HEROES.find((h) => h.id === id)?.name ?? id;

// The players' Top 3: everyone picks their three best heroes (3, 2 and 1 points).
export default function HeroVote() {
  const { profile } = useProfile();
  const [results, setResults] = useState<Results | null>(null);
  const [picks, setPicks] = useState(['', '', '']);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let first = true;
    const load = () =>
      fetch('/api/hero-votes', { cache: 'no-store' })
        .then(async (r) => {
          const data = await r.json().catch(() => ({}));
          if (!r.ok) throw new Error(data?.error ?? 'Could not load the vote.');
          setResults(data);
          if (first && data.mine?.length === 3) setPicks(data.mine);
          first = false;
        })
        .catch((e) => setMessage({ ok: false, text: e instanceof Error ? e.message : 'Could not load the vote.' }));
    load();
    const timer = window.setInterval(load, 15000); // the ranking moves as people vote
    return () => window.clearInterval(timer);
  }, [profile?.id]);

  const complete = picks.every(Boolean) && new Set(picks).size === 3;

  async function vote() {
    setBusy(true);
    setMessage(null);
    const res = await fetch('/api/hero-votes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ picks }) });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setMessage({ ok: false, text: data?.error ?? 'Your vote couldn’t be saved.' });
    setResults(data);
    setMessage({ ok: true, text: 'Your vote is in. You can change it whenever you like.' });
  }

  return (
    <section>
      <h2>🗳️ Players’ Top 3</h2>
      {!results ? (
        !message && <p>Loading the vote…</p>
      ) : results.standings.length === 0 ? (
        <p>No votes yet. Cast the first one!</p>
      ) : (
        <>
          <div className="vote-podium">
            {results.standings.slice(0, 3).map((s, i) => (
              <div key={s.heroId} className="vote-place">
                <b>{PLACES[i]}</b>
                <strong>{nameOf(s.heroId)}</strong>
                <small>
                  {s.points} point{s.points === 1 ? '' : 's'} · {s.firsts} first-place
                </small>
              </div>
            ))}
          </div>
          <p className="gacha-fine">
            {results.voters} player{results.voters === 1 ? ' has' : 's have'} voted.
          </p>
          <h3>The ranking so far</h3>
          <table className="profile-runs-table rank3d-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Hero</th>
                <th>Points</th>
                <th>1st picks</th>
              </tr>
            </thead>
            <tbody>
              {results.standings.map((s, i) => (
                <tr key={s.heroId}>
                  <td>{i + 1}</td>
                  <td>{nameOf(s.heroId)}</td>
                  <td>
                    <strong>{s.points}</strong>
                  </td>
                  <td>{s.firsts}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      <h3>{results?.mine.length === 3 ? 'Change your vote' : 'Cast your vote'}</h3>
      {!profile ? (
        <p>Sign in to vote.</p>
      ) : (
        <div className="vote-picks">
          {[0, 1, 2].map((slot) => (
            <label key={slot}>
              {PLACES[slot]} {['1st (3 points)', '2nd (2 points)', '3rd (1 point)'][slot]}
              <select value={picks[slot]} onChange={(e) => setPicks((p) => p.map((v, i) => (i === slot ? e.target.value : v)))}>
                <option value="">Pick a hero</option>
                {HEROES.map((h) => (
                  <option key={h.id} value={h.id} disabled={picks.includes(h.id) && picks[slot] !== h.id}>
                    {h.name}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <button className="ability-btn" onClick={vote} disabled={!complete || busy}>
            Vote
          </button>
        </div>
      )}
      {message && <p className={message.ok ? 'event-ok' : 'event-error'}>{message.text}</p>}
    </section>
  );
}
