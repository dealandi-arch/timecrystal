'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import MatchStage from './MatchStage';
import KdvRules from './KdvRules';
import { useProfile } from '../profile/ProfileContext';
import { useCollection } from '../profile/CollectionContext';
import KdvCard from './KdvCard';
import BattleView from './BattleView';
import Tournaments from './Tournaments';
import KdvShop from './KdvShop';
import { BOOSTS, type CardProgress, type Equipped, MARO, boostedOvr, merchValue } from './economy';
import { KDV_PLAYERS, KDV_PLAYER_BY_ID, KDV_TEAMS, KDV_TEAM_BY_ID, POSITIONS, POSITION_BY_ID, type Position } from './database';
import { ALL_SLOTS, type AiMatch, MATCHDAYS, STARTER_SLOTS, SUB_SLOTS, type TableRow, YOU, aiBattle, squadComplete, squadOverall, yourOpponent } from './league';
import { type BattleState, type Command, playToEnd, seededRandom } from './engine';

interface View {
  teamName: string;
  choices: Record<string, string[]>;
  picks: Record<string, string>;
  redraws: number;
  cost: { shards: number; aizodon: number };
  shards: number;
  aizodon: number;
  season: { n: number; day: number; table: TableRow[]; lastResults: string[]; lastMatches?: AiMatch[]; done: boolean } | null;
  match: { state: BattleState; opponent: string; day: number; reward?: number } | null;
  maromono: number;
  cards: Record<string, CardProgress>;
  bought: string[];
  boosts: Record<string, number>;
  merch: string[];
  equipped: Equipped;
  exchanged: number;
  myCupHeroes: string[];
  message?: string;
  frames?: BattleState[];
}

const slotName = (slot: string) => (SUB_SLOTS.includes(slot) ? `Sub ${SUB_SLOTS.indexOf(slot) + 1}` : POSITION_BY_ID[slot as Position].name);
const slotIcon = (slot: string) => (SUB_SLOTS.includes(slot) ? '🔁' : POSITION_BY_ID[slot as Position].icon);
const teamAverage = (id: string) => {
  const squad = KDV_PLAYERS.filter((p) => p.teamId === id);
  return Math.round(squad.reduce((n, p) => n + p.ovr, 0) / squad.length);
};

export default function KdvHub() {
  const { profile, loading } = useProfile();
  const { reload: reloadWallet } = useCollection();
  const [view, setView] = useState<View | null>(null);
  const [tab, setTab] = useState<'squad' | 'league' | 'shop' | 'tournaments' | 'teams' | 'rules'>('squad');
  // A link from a tournament pop-up opens straight on the tournaments tab.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('tab') === 'tournaments') setTab('tournaments');
  }, []);
  const [frames, setFrames] = useState<BattleState[] | null>(null);
  const [replay, setReplay] = useState<AiMatch | null>(null);
  const [boost, setBoost] = useState('');
  const [slot, setSlot] = useState<string>('GRD');
  const [teamName, setTeamName] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [watching, setWatching] = useState(false);

  useEffect(() => {
    if (!profile) return;
    fetch('/api/kdv', { cache: 'no-store' })
      .then(async (r) => {
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data?.error ?? 'Could not load the Cup.');
        setView(data);
        setTeamName(data.teamName);
      })
      .catch((e) => setMessage({ ok: false, text: e instanceof Error ? e.message : 'Could not load the Cup.' }));
  }, [profile]);

  const act = useCallback(
    async (body: Record<string, unknown>) => {
      setBusy(true);
      setMessage(null);
      const res = await fetch('/api/kdv', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      setBusy(false);
      if (!res.ok) {
        setMessage({ ok: false, text: data?.error ?? 'That didn’t work.' });
        return false;
      }
      setView(data);
      setFrames(data.frames ?? null);
      // A match round's result is shown by the match itself, once you've watched it.
      if (data.message && body.action !== 'order' && body.action !== 'auto') setMessage({ ok: true, text: data.message });
      if (body.action === 'redraw' || body.action === 'buyHero') reloadWallet();
      return true;
    },
    [reloadWallet]
  );

  // Watching an AI match again: the same teams and seed play out exactly as they did.
  const watched = useMemo(() => {
    if (!replay) return null;
    const start = aiBattle(replay.home, replay.away);
    const all = playToEnd(start, seededRandom(replay.seed));
    return { start, all, end: all[all.length - 1] };
  }, [replay]);

  if (loading) return <p>Loading…</p>;
  if (!profile) return <p className="event-error">Sign in to build your Cup squad.</p>;
  if (!view) return message ? <p className="event-error">{message.text}</p> : <p>Loading…</p>;

  const complete = squadComplete(view.picks);
  const playing = !!view.match && !view.match.state.over;
  const season = view.season;
  const nextOpponent = season && !season.done ? KDV_TEAM_BY_ID.get(yourOpponent(season.day)) : null;
  const crest = merchValue(view.equipped, 'crest') ?? '💎';
  const title = merchValue(view.equipped, 'title');
  const banner = merchValue(view.equipped, 'banner');
  const frame = merchValue(view.equipped, 'frame');
  const overall = squadOverall(view.picks, view.cards);
  const rowName = (id: string) => (id === YOU ? `${crest} ${view.teamName}` : `${KDV_TEAM_BY_ID.get(id)?.crest} ${KDV_TEAM_BY_ID.get(id)?.name}`);
  const choose = (s: string) => {
    setSlot(s);
    setMessage(null);
  };

  return (
    <div className="kdv">
      <p className="kdv-wallet">
        {MARO} {view.maromono} Maromono · 💎 {view.shards} Emerald Shards · ⬡ {view.aizodon} Aizodon · Squad overall {overall || '–'}
        {title && <span className="verified-badge"> {title}</span>}
      </p>
      <div className="rank3d-tabs" role="tablist">
        {(
          [
            ['squad', 'My squad'],
            ['league', 'League vs AI'],
            ['shop', `${MARO} Club shop`],
            ['tournaments', 'Tournaments'],
            ['teams', 'The teams'],
            ['rules', '📖 Rules'],
          ] as const
        ).map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => { setTab(id); setMessage(null); setFrames(null); setReplay(null); }}>
            {label}
          </button>
        ))}
      </div>
      {message && <p className={message.ok ? 'event-ok' : 'event-error'}>{message.text}</p>}

      {tab === 'squad' && (
        <div>
          <div className="event-code">
            <input value={teamName} onChange={(e) => setTeamName(e.target.value)} maxLength={24} aria-label="Team name" />
            <button className="ability-btn" disabled={busy || teamName.trim() === view.teamName} onClick={() => act({ action: 'name', teamName })}>
              Save team name
            </button>
          </div>
          <p>
            7 starters and 3 subs. Each spot offers 5 cards: pick one. Don’t like them? Redraw for 5 new ones. Each redraw costs more than the last, and prices reset when
            a new league season starts.
          </p>
          <div className="kdv-slots">
            {ALL_SLOTS.map((s) => {
              const picked = KDV_PLAYER_BY_ID.get(view.picks[s]);
              return (
                <button key={s} className={`kdv-slot${slot === s ? ' on' : ''}${picked ? ' filled' : ''}`} onClick={() => choose(s)}>
                  <small>
                    {slotIcon(s)} {slotName(s)}
                  </small>
                  <strong>{picked ? picked.name : 'Empty'}</strong>
                  <b>{picked ? boostedOvr(picked.ovr, view.cards[picked.id]) : '+'}</b>
                </button>
              );
            })}
          </div>
          <h3>
            {slotIcon(slot)} {slotName(slot)}: your 5 choices
          </h3>
          <p className="gacha-fine">{STARTER_SLOTS.includes(slot as Position) ? POSITION_BY_ID[slot as Position].role : 'A sub can be any position, and keeps that position’s job when they come on.'}</p>
          {playing && <p className="event-error">Finish your match before changing your squad.</p>}
          <div className="kdv-choices">
            {view.picks[slot] && !view.choices[slot]?.includes(view.picks[slot]) && !view.bought.includes(view.picks[slot]) && (
              <KdvCard playerId={view.picks[slot]} progress={view.cards[view.picks[slot]]} frame={frame} selected disabled note="Current player" />
            )}
            {(view.choices[slot] ?? []).map((id) => {
              const elsewhere = Object.entries(view.picks).some(([s, p]) => p === id && s !== slot);
              return (
                <KdvCard
                  key={id}
                  playerId={id}
                  progress={view.cards[id]}
                  frame={view.picks[slot] === id ? frame : undefined}
                  selected={view.picks[slot] === id}
                  disabled={busy || playing || elsewhere}
                  note={elsewhere ? 'Already in your squad' : undefined}
                  onClick={async () => {
                    if ((await act({ action: 'pick', slot, id })) && !view.picks[slot]) {
                      const next = ALL_SLOTS.find((s) => s !== slot && !view.picks[s]);
                      if (next) setSlot(next);
                    }
                  }}
                />
              );
            })}
          </div>
          {view.bought.some((id) => SUB_SLOTS.includes(slot) || KDV_PLAYER_BY_ID.get(id)?.pos === slot) && (
            <>
              <h3>From your club</h3>
              <p className="gacha-fine">Cards you’ve bought or improved. They’re yours to use any time.</p>
              <div className="kdv-choices">
                {view.bought
                  .filter((id) => (SUB_SLOTS.includes(slot) || KDV_PLAYER_BY_ID.get(id)?.pos === slot) && !view.choices[slot]?.includes(id))
                  .map((id) => {
                    const elsewhere = Object.entries(view.picks).some(([s, p]) => p === id && s !== slot);
                    return (
                      <KdvCard
                        key={id}
                        playerId={id}
                        progress={view.cards[id]}
                        frame={view.picks[slot] === id ? frame : undefined}
                        selected={view.picks[slot] === id}
                        disabled={busy || playing || elsewhere}
                        note={elsewhere ? 'Already in your squad' : undefined}
                        onClick={() => act({ action: 'pick', slot, id })}
                      />
                    );
                  })}
              </div>
            </>
          )}
          <p>
            <button className="ability-btn" disabled={busy || playing || view.shards < view.cost.shards} onClick={() => act({ action: 'redraw', slot, currency: 'shards' })}>
              🔄 Redraw for 💎 {view.cost.shards}
            </button>{' '}
            <button className="ability-btn" disabled={busy || playing || view.aizodon < view.cost.aizodon} onClick={() => act({ action: 'redraw', slot, currency: 'aizodon' })}>
              🔄 Redraw for ⬡ {view.cost.aizodon}
            </button>{' '}
            <small>Redraws this season: {view.redraws}</small>
          </p>
        </div>
      )}

      {tab === 'league' && (
        <div>
          <p>20 teams, and you play each of the other 19 once. A win is 3 points and a draw 1. The AI teams play each other every matchday and earn points too. Play whenever you like.</p>
          {watched && replay ? (
            <>
              <p>
                <button className="ability-btn story-skip" onClick={() => setReplay(null)}>
                  ← Back to the league
                </button>
              </p>
              <MatchStage key={`${replay.home}-${replay.away}-${replay.seed}`} state={watched.end} frames={watched.all} autoStart={watched.start} yourSide={null} />
            </>
          ) : (playing || watching) && view.match ? (
            <>
              <BattleView
                key={view.match.day}
                banner={banner}
                frames={frames}
                reward={view.match.reward}
                state={view.match.state}
                side={0}
                busy={busy}
                onOrder={(command: Command) => { setWatching(true); act({ action: 'order', command }); }}
                onAuto={() => { setWatching(true); act({ action: 'auto' }); }}
              />
              {view.match.state.over && (
                <button className="event-play" onClick={() => { setWatching(false); setFrames(null); }}>
                  See the league table ▸
                </button>
              )}
            </>
          ) : (
            <>
              {!season || season.done ? (
                <>
                  {season?.done && (
                    <div className="pvp-result">
                      <h2>
                        Season {season.n} champions: {rowName(season.table[0].id)}
                      </h2>
                      <p>You finished #{season.table.findIndex((r) => r.id === YOU) + 1} of 20.</p>
                    </div>
                  )}
                  <button className="event-play" disabled={busy} onClick={() => act({ action: 'newSeason' })}>
                    Start season {(season?.n ?? 0) + 1}
                  </button>
                </>
              ) : (
                nextOpponent && (
                  <div className={`kdv-next${banner ? ` banner-${banner}` : ''}`} style={{ borderColor: nextOpponent.color }}>
                    <small>
                      Season {season.n} · Matchday {season.day + 1} of {MATCHDAYS}
                    </small>
                    <h3>
                      {crest} {view.teamName} <span>vs</span> {nextOpponent.crest} {nextOpponent.name}
                    </h3>
                    <p>
                      <em>{nextOpponent.meaning}</em> · “{nextOpponent.motto}” · Their overall {teamAverage(nextOpponent.id)}, yours {overall || '–'}
                    </p>
                    <p className="vote-picks">
                      <label>
                        One-match boost
                        <select value={view.boosts[boost] ? boost : ''} onChange={(e) => setBoost(e.target.value)}>
                          <option value="">No boost</option>
                          {BOOSTS.filter((b) => (view.boosts[b.id] ?? 0) > 0).map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.icon} {b.name} (you have {view.boosts[b.id]})
                            </option>
                          ))}
                        </select>
                      </label>
                    </p>
                    <button className="event-play" disabled={busy || !complete} onClick={() => { setWatching(true); act({ action: 'kickoff', boost: view.boosts[boost] ? boost : undefined }); }}>
                      ⚔️ Kick off
                    </button>
                    {!complete && <p className="event-error">Pick all 7 starters and 3 subs first (My squad).</p>}
                  </div>
                )
              )}
              {season && (
                <>
                  <h3>League table</h3>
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
                      </tr>
                    </thead>
                    <tbody>
                      {season.table.map((r, i) => (
                        <tr key={r.id} className={r.id === YOU ? 'me' : ''}>
                          <td>{i + 1}</td>
                          <td>{rowName(r.id)}</td>
                          <td>{r.p}</td>
                          <td>{r.w}</td>
                          <td>{r.d}</td>
                          <td>{r.l}</td>
                          <td>
                            {r.kf}–{r.ka}
                          </td>
                          <td>
                            <strong>{r.pts}</strong>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {season.lastResults.length > 0 && (
                    <>
                      <h3>Last matchday</h3>
                      {season.lastMatches ? (
                        <ul className="kdv-log">
                          <li>{season.lastResults[0]}</li>
                          {season.lastMatches.map((m) => (
                            <li key={`${m.home}-${m.away}`}>
                              {rowName(m.home)} <b>{m.homeKos}–{m.awayKos}</b> {rowName(m.away)}{' '}
                              <button className="ability-btn story-skip" onClick={() => setReplay(m)}>
                                ▶ Watch
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <ul className="kdv-log">
                          {season.lastResults.map((line) => (
                            <li key={line}>{line}</li>
                          ))}
                        </ul>
                      )}
                    </>
                  )}
                </>
              )}
            </>
          )}
        </div>
      )}

      {tab === 'shop' && <KdvShop view={view} busy={busy} locked={playing} act={act} />}

      {tab === 'tournaments' && <Tournaments />}

      {tab === 'rules' && <KdvRules />}

      {tab === 'teams' && (
        <div>
          <p>
            {KDV_TEAMS.length} clubs and {KDV_PLAYERS.length} player cards, one of each position per club. With your team, that makes 20 in the league.
          </p>
          {KDV_TEAMS.map((t) => (
            <details key={t.id} className="kdv-club" style={{ borderColor: t.color }}>
              <summary>
                {t.crest} <strong>{t.name}</strong> <em>({t.meaning})</em> · overall {teamAverage(t.id)} · “{t.motto}”
              </summary>
              <div className="kdv-choices">
                {POSITIONS.map((p) => (
                  <KdvCard key={p.id} playerId={`${t.id}-${p.id}`} disabled />
                ))}
              </div>
            </details>
          ))}
        </div>
      )}
    </div>
  );
}
