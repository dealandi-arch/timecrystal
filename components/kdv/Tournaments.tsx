'use client';

import { useCallback, useEffect, useState } from 'react';
import BattleView from './BattleView';
import type { BattleState, Command } from './engine';

interface Standing {
  profileId: string;
  player: string;
  teamName: string;
  overall: number;
  p: number;
  w: number;
  d: number;
  l: number;
  kf: number;
  ka: number;
  pts: number;
}
interface MyMatch {
  id: number;
  opponentId: string;
  status: 'waiting' | 'live' | 'done';
  iStarted: boolean;
  youWon: boolean | null;
  draw: boolean;
}
interface Tournament {
  id: number;
  name: string;
  status: 'signup' | 'running' | 'finished';
  standings: Standing[];
  joined: boolean;
  myMatches: MyMatch[];
}
interface Overview {
  me: string;
  godly: boolean;
  tournaments: Tournament[];
}
interface Live {
  id: number;
  status: 'waiting' | 'live' | 'done';
  side: 0 | 1;
  state: BattleState | null;
  sent: boolean;
  opponentSent: boolean;
  secondsLeft: number;
}

const STATUS = { signup: 'Sign-ups open', running: 'Being played', finished: 'Finished' };

// A live battle against another player.
function LiveMatch({ id, onClose }: { id: number; onClose: () => void }) {
  const [live, setLive] = useState<Live | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/kdv/live?id=${id}`, { cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    if (res.ok) setLive(data);
    else setError(data?.error ?? 'Could not load the match.');
  }, [id]);

  useEffect(() => {
    load();
    const timer = window.setInterval(load, 2000);
    return () => window.clearInterval(timer);
  }, [load]);

  async function order(command: Command) {
    setBusy(true);
    setError(null);
    const res = await fetch('/api/kdv/live', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, command }) });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (res.ok) setLive(data);
    else setError(data?.error ?? 'Your orders weren’t sent.');
  }

  return (
    <div>
      <button className="ability-btn story-skip" onClick={onClose}>
        ← Back to tournaments
      </button>
      {error && <p className="event-error">{error}</p>}
      {!live ? (
        <p>Loading…</p>
      ) : live.status === 'waiting' || !live.state ? (
        <p className="event-ok">Waiting for your opponent to press Play. They’ve been told you’re ready. You can leave and come back.</p>
      ) : (
        <>
          {live.status === 'live' && (
            <p className="gacha-fine">
              {live.opponentSent ? 'Your opponent’s orders are in.' : 'Your opponent is still deciding.'} If either of you takes over a minute, the computer gives those orders.
            </p>
          )}
          <BattleView state={live.state} side={live.side} onOrder={order} busy={busy} waiting={live.sent ? `Orders sent. Waiting for your opponent (${live.secondsLeft}s).` : undefined} />
        </>
      )}
    </div>
  );
}

// Tournaments between real players. Only the Godly Admin organises them; everyone with a full squad can join.
export default function Tournaments() {
  const [data, setData] = useState<Overview | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [name, setName] = useState('');
  const [openMatch, setOpenMatch] = useState<number | null>(null);

  const load = useCallback(async () => {
    const res = await fetch('/api/kdv/tournaments', { cache: 'no-store' });
    const d = await res.json().catch(() => ({}));
    if (res.ok) setData(d);
    else setMessage({ ok: false, text: d?.error ?? 'Could not load tournaments.' });
  }, []);

  useEffect(() => {
    if (openMatch !== null) return;
    load();
    const timer = window.setInterval(load, 6000);
    return () => window.clearInterval(timer);
  }, [load, openMatch]);

  async function act(body: Record<string, unknown>) {
    setMessage(null);
    const res = await fetch('/api/kdv/tournaments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return setMessage({ ok: false, text: d?.error ?? 'That didn’t work.' });
    setData(d);
    if (d.message) setMessage({ ok: true, text: d.message });
    if (d.matchId) setOpenMatch(d.matchId);
  }

  if (openMatch !== null) return <LiveMatch id={openMatch} onClose={() => setOpenMatch(null)} />;

  return (
    <div>
      <p>Play real people. Everyone in a tournament plays everyone else once: a win is 3 points, a draw 1. Only the Godly Admin can organise one.</p>
      {data?.godly && (
        <div className="event-code">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Tournament name" aria-label="Tournament name" maxLength={40} />
          <button className="ability-btn" disabled={name.trim().length < 3} onClick={() => { act({ action: 'create', name }); setName(''); }}>
            👑 Organise a tournament
          </button>
        </div>
      )}
      {message && <p className={message.ok ? 'event-ok' : 'event-error'}>{message.text}</p>}
      {data && data.tournaments.length === 0 && <p>No tournaments yet.</p>}
      {data?.tournaments.map((t) => (
        <section key={t.id} className="kdv-tournament">
          <h3>
            🏆 {t.name} <small>· {STATUS[t.status]}</small>
          </h3>
          <p>
            {t.status === 'signup' && (
              <>
                <button className="ability-btn" onClick={() => act({ action: 'join', id: t.id })}>
                  {t.joined ? 'Update my squad' : 'Join with my squad'}
                </button>{' '}
                {t.joined && (
                  <button className="ability-btn story-skip" onClick={() => act({ action: 'leave', id: t.id })}>
                    Leave
                  </button>
                )}{' '}
              </>
            )}
            {data.godly && t.status === 'signup' && (
              <button className="ability-btn" onClick={() => act({ action: 'start', id: t.id })} disabled={t.standings.length < 2}>
                ▶ Start it ({t.standings.length} joined)
              </button>
            )}
            {data.godly && t.status === 'running' && (
              <button className="ability-btn story-skip" onClick={() => window.confirm(`End “${t.name}” now?`) && act({ action: 'finish', id: t.id })}>
                End tournament
              </button>
            )}
          </p>
          {t.standings.length === 0 ? (
            <p className="gacha-fine">Nobody has joined yet.</p>
          ) : (
            <table className="profile-runs-table rank3d-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Team</th>
                  <th>P</th>
                  <th>W</th>
                  <th>D</th>
                  <th>L</th>
                  <th>KOs</th>
                  <th>Pts</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {t.standings.map((s, i) => {
                  const match = t.myMatches.find((m) => m.opponentId === s.profileId);
                  return (
                    <tr key={s.profileId} className={s.profileId === data.me ? 'me' : ''}>
                      <td>{i + 1}</td>
                      <td>
                        {s.teamName} <small>({s.player} · {s.overall})</small>
                      </td>
                      <td>{s.p}</td>
                      <td>{s.w}</td>
                      <td>{s.d}</td>
                      <td>{s.l}</td>
                      <td>
                        {s.kf}–{s.ka}
                      </td>
                      <td>
                        <strong>{s.pts}</strong>
                      </td>
                      <td>
                        {t.status === 'running' && t.joined && s.profileId !== data.me && match?.status !== 'done' && (
                          <button className="ability-btn" onClick={() => act({ action: 'play', id: t.id, opponentId: s.profileId })}>
                            {!match ? 'Play' : match.status === 'live' ? 'Resume' : match.iStarted ? 'Waiting…' : 'They’re ready: Play'}
                          </button>
                        )}
                        {match?.status === 'done' && <small>{match.draw ? 'Drew' : match.youWon ? 'You beat them' : 'They beat you'}</small>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>
      ))}
    </div>
  );
}
