'use client';

import { useCallback, useEffect, useState } from 'react';
import BattleView from './BattleView';
import type { BattleState, Command } from './engine';
import { DEFAULT_SETTINGS, FORMATS, GROUP_CHOICES, NO_SHOW_CHOICES, ORDER_CHOICES, PRIZE_CHOICES, SIZE_CHOICES, type Settings, describeSettings } from './tourney';

interface TeamInfo {
  id: string;
  teamName: string;
  player: string;
  overall: number;
}
interface Standing extends TeamInfo {
  p: number;
  w: number;
  d: number;
  l: number;
  kf: number;
  ka: number;
  pts: number;
}
interface Match {
  id: number;
  round: number;
  stage: 'league' | 'group' | 'knockout';
  leg: number;
  a: string;
  b: string;
  aName: string;
  bName: string;
  aKos: number;
  bKos: number;
  status: 'waiting' | 'live' | 'done';
  winner: string | null;
  forfeit: 'a' | 'b' | 'both' | null;
  deadline: string | null;
  mine: boolean;
  iAmHere: boolean;
  theyAreHere: boolean;
}
interface Tournament {
  id: number;
  name: string;
  status: 'signup' | 'running' | 'finished';
  settings: Settings;
  about: string;
  champion: string | null;
  championId: string | null;
  round: { number: number; name: string } | null;
  legacy: boolean;
  joined: boolean;
  players: number;
  teams: TeamInfo[];
  groups: Standing[][];
  matches: Match[];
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
  opponentIsAI: boolean;
  opponentName: string;
  orderSeconds: number;
  secondsLeft: number;
  arriveSeconds: number | null;
  forfeit: 'a' | 'b' | 'both' | null;
  youWon: boolean | null;
  draw: boolean;
}

const STATUS = { signup: 'Sign-ups open', running: 'Being played', finished: 'Finished' };
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

// A live battle.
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
      ) : live.status === 'waiting' ? (
        <p className="event-ok">
          You’re here. Waiting for {live.opponentName}.{' '}
          {live.arriveSeconds !== null ? `If they don’t arrive in ${clock(live.arriveSeconds)}, you win.` : 'They’ve been told you’re ready. You can leave and come back.'}
        </p>
      ) : !live.state ? (
        <p className={live.youWon ? 'event-ok' : 'event-error'}>
          {live.forfeit === 'both' ? 'Neither side arrived in time.' : live.youWon ? `${live.opponentName} didn’t arrive in time. You win!` : 'You didn’t arrive in time, so you lost this one.'}
        </p>
      ) : (
        <>
          {live.status === 'live' && (
            <p className="gacha-fine">
              {live.opponentIsAI ? 'You’re playing a computer team.' : live.opponentSent ? 'Your opponent’s orders are in.' : 'Your opponent is still deciding.'} Anyone who takes over {live.orderSeconds} seconds has their
              orders given by the computer. ⏱ {live.secondsLeft}s
            </p>
          )}
          <BattleView state={live.state} side={live.side} onOrder={order} busy={busy} waiting={live.sent ? `Orders sent. Waiting for your opponent (${live.secondsLeft}s).` : undefined} />
        </>
      )}
    </div>
  );
}

// What the organiser decides when making a tournament.
function Organise({ onCreate }: { onCreate: (name: string, settings: Settings) => void }) {
  const [name, setName] = useState('');
  const [s, setS] = useState<Settings>(DEFAULT_SETTINGS);
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS((old) => ({ ...old, [k]: v }));
  const number = (label: string, k: 'size' | 'noShowMinutes' | 'orderSeconds' | 'groupSize' | 'qualifiers' | 'legs' | 'prize', choices: number[], show: (n: number) => string = String) => (
    <label>
      {label}
      <select value={s[k]} onChange={(e) => set(k, Number(e.target.value))}>
        {choices.map((c) => (
          <option key={c} value={c}>
            {show(c)}
          </option>
        ))}
      </select>
    </label>
  );
  const yes = (label: string, k: 'live' | 'includeAI' | 'upgrades') => (
    <label className="kdv-check">
      <input type="checkbox" checked={s[k]} onChange={(e) => set(k, e.target.checked)} /> {label}
    </label>
  );
  return (
    <details className="kdv-organise">
      <summary>👑 Organise a tournament</summary>
      <div className="kdv-settings">
        <label>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Tournament name" />
        </label>
        <label>
          Format
          <select value={s.format} onChange={(e) => set('format', e.target.value as Settings['format'])}>
            {FORMATS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
          <small>{FORMATS.find((f) => f.id === s.format)!.about}</small>
        </label>
        {number('Places', 'size', SIZE_CHOICES)}
        {yes('Live: rounds open one after another, and you must arrive in time', 'live')}
        {s.live && number('Time to arrive', 'noShowMinutes', NO_SHOW_CHOICES, (n) => `${n} minutes`)}
        {yes('Computer teams fill the empty places', 'includeAI')}
        {number('Time to give orders', 'orderSeconds', ORDER_CHOICES, (n) => `${n} seconds`)}
        {s.format !== 'knockout' && number('Legs', 'legs', [1, 2], (n) => (n === 1 ? 'Play each other once' : 'Play each other twice'))}
        {s.format === 'groups' && number('Teams in a group (about)', 'groupSize', GROUP_CHOICES)}
        {s.format === 'groups' && number('Go through from each group', 'qualifiers', [1, 2])}
        {yes('Card upgrades and evolutions count', 'upgrades')}
        {number('Champion’s prize', 'prize', PRIZE_CHOICES, (n) => (n ? `Ⓜ${n}` : 'No prize'))}
      </div>
      <p className="gacha-fine">{describeSettings(s)}</p>
      <button
        className="ability-btn"
        disabled={name.trim().length < 3}
        onClick={() => {
          onCreate(name, s);
          setName('');
        }}
      >
        Open sign-ups
      </button>
    </details>
  );
}

function Result({ m }: { m: Match }) {
  if (m.status !== 'done') return <small>{m.status === 'live' ? '🔴 Being played' : 'Not played yet'}</small>;
  if (m.forfeit) return <small>{m.forfeit === 'both' ? 'Neither arrived' : `${m.forfeit === 'a' ? m.aName : m.bName} didn’t arrive`}</small>;
  return (
    <small>
      {m.aKos}–{m.bKos}
      {!m.winner && ' (draw)'}
    </small>
  );
}

// Tournaments in the Cup of Unity. Only the Godly Admin organises them; everyone with a full squad can join.
export default function Tournaments() {
  const [data, setData] = useState<Overview | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [openMatch, setOpenMatch] = useState<number | null>(null);
  const [, setNow] = useState(0);

  const load = useCallback(async () => {
    const res = await fetch('/api/kdv/tournaments', { cache: 'no-store' });
    const d = await res.json().catch(() => ({}));
    if (res.ok) setData(d);
    else setMessage({ ok: false, text: d?.error ?? 'Could not load tournaments.' });
  }, []);

  useEffect(() => {
    if (openMatch !== null) return;
    load();
    const timer = window.setInterval(load, 5000);
    const tick = window.setInterval(() => setNow((n) => n + 1), 1000);
    return () => {
      window.clearInterval(timer);
      window.clearInterval(tick);
    };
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

  const left = (deadline: string) => Math.max(0, Math.ceil((new Date(deadline).getTime() - Date.now()) / 1000));

  return (
    <div>
      <p>
        Leagues, knockouts and group stages. In a <b>live</b> tournament the matchups are drawn as soon as it starts, each round follows the last one, and if you don’t press Join in time you lose automatically.
        Only the Godly Admin can organise one.
      </p>
      {data?.godly && <Organise onCreate={(name, settings) => act({ action: 'create', name, settings })} />}
      {message && <p className={message.ok ? 'event-ok' : 'event-error'}>{message.text}</p>}
      {data && data.tournaments.length === 0 && <p>No tournaments yet.</p>}
      {data?.tournaments.map((t) => {
        const waiting = t.matches.filter((m) => m.mine && m.status !== 'done');
        const knockout = t.matches.filter((m) => m.stage === 'knockout');
        const rounds = [...new Set(knockout.map((m) => m.round))];
        const current = t.matches.filter((m) => m.round === t.round?.number && m.stage !== 'knockout');
        return (
          <section key={t.id} className="kdv-tournament">
            <h3>
              {t.settings.live && t.status === 'running' ? '🔴 ' : '🏆 '}
              {t.name} <small>· {STATUS[t.status]}{t.status === 'running' && t.round ? ` · ${t.round.name}${t.round.name === 'League' || t.round.name === 'Group stage' ? (t.settings.live ? `, round ${t.round.number}` : '') : ''}` : ''}</small>
            </h3>
            <p className="gacha-fine">{t.about}</p>
            {t.champion && (
              <p className="event-ok">
                👑 Champion: <b>{t.champion}</b>
              </p>
            )}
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
                  <small>
                    {t.players}/{t.settings.size} players joined
                  </small>{' '}
                </>
              )}
              {data.godly && t.status === 'signup' && (
                <button className="ability-btn" onClick={() => act({ action: 'start', id: t.id })} disabled={t.players < 1 || (!t.settings.includeAI && t.players < 2)}>
                  ▶ Start it
                </button>
              )}
              {data.godly && t.status === 'running' && (
                <>
                  {!t.legacy && (
                    <button className="ability-btn story-skip" onClick={() => window.confirm('Let the computer play out every unfinished match in this round?') && act({ action: 'settle', id: t.id })}>
                      Play out this round
                    </button>
                  )}{' '}
                  <button className="ability-btn story-skip" onClick={() => window.confirm(`End “${t.name}” now, with no champion?`) && act({ action: 'finish', id: t.id })}>
                    End tournament
                  </button>
                </>
              )}
            </p>

            {t.status === 'running' && waiting.length > 0 && (
              <ul className="pvp-list">
                {waiting.map((m) => (
                  <li key={m.id}>
                    <span>
                      ⚔️ <b>{m.aName}</b> v <b>{m.bName}</b>
                      {t.settings.legs === 2 && m.stage !== 'knockout' && <small> · leg {m.leg}</small>}
                      {m.deadline && m.status === 'waiting' && (
                        <small>
                          {' '}
                          · ⏱ {clock(left(m.deadline))} to arrive{m.theyAreHere ? ' · your opponent is here' : ''}
                        </small>
                      )}
                    </span>
                    {m.status === 'waiting' && !m.iAmHere ? (
                      <button className="ability-btn" onClick={() => act({ action: 'arrive', id: t.id, matchId: m.id })}>
                        Join
                      </button>
                    ) : (
                      <button className="ability-btn" onClick={() => setOpenMatch(m.id)}>
                        {m.status === 'live' ? 'Go to match' : 'Waiting…'}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {t.status === 'signup' ? (
              t.teams.length === 0 ? (
                <p className="gacha-fine">Nobody has joined yet.</p>
              ) : (
                <p>{t.teams.map((e) => `${e.teamName} (${e.player} · ${e.overall})`).join(', ')}</p>
              )
            ) : (
              t.groups.map((rows, g) => (
                <table key={g} className="profile-runs-table rank3d-table">
                  {t.groups.length > 1 && <caption>Group {String.fromCharCode(65 + g)}</caption>}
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
                      {t.legacy && <th />}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((s, i) => {
                      const old = t.legacy ? t.matches.find((m) => m.mine && (m.a === s.id || m.b === s.id)) : undefined;
                      return (
                        <tr key={s.id} className={s.id === data.me ? 'me' : ''}>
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
                          {t.legacy && (
                            <td>
                              {t.joined && s.id !== data.me && old?.status !== 'done' && (
                                <button className="ability-btn" onClick={() => act({ action: 'play', id: t.id, opponentId: s.id })}>
                                  {!old ? 'Play' : old.status === 'live' ? 'Resume' : old.a === data.me ? 'Waiting…' : 'They’re ready: Play'}
                                </button>
                              )}
                              {old?.status === 'done' && <small>{!old.winner ? 'Drew' : old.winner === data.me ? 'You beat them' : 'They beat you'}</small>}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ))
            )}

            {t.status === 'running' && current.length > 0 && (
              <details>
                <summary>This round’s matches ({current.length})</summary>
                <ul className="pvp-list">
                  {current.map((m) => (
                    <li key={m.id}>
                      <span>
                        {m.aName} v {m.bName}
                      </span>
                      <Result m={m} />
                    </li>
                  ))}
                </ul>
              </details>
            )}

            {rounds.length > 0 && (
              <div className="kdv-bracket">
                {rounds.map((r) => {
                  const games = knockout.filter((m) => m.round === r);
                  return (
                    <div key={r}>
                      <h4>{games.length === 1 ? 'Final' : games.length === 2 ? 'Semi-finals' : games.length <= 4 ? 'Quarter-finals' : `Knockout`}</h4>
                      {games.map((m) => (
                        <div key={m.id} className={`kdv-tie${m.mine ? ' on' : ''}`}>
                          <span className={m.winner === m.a ? 'won' : ''}>{m.aName}</span>
                          <span className={m.winner === m.b ? 'won' : ''}>{m.bName}</span>
                          <Result m={m} />
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
