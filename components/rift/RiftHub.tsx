'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { CharacterSelectScreen, RiftFloor } from '../rpg/TimeCrystalRPG';
import { CHARACTERS, type Appearance } from '../rpg/pixelArt';
import { useProfile } from '../profile/ProfileContext';
import { useProgression } from '../profile/ProgressionContext';
import { useCollection } from '../profile/CollectionContext';
import { BOON_BY_ID, type BoonId, MAX_RIFT_SHARDS_PER_DAY, SHARDS_PER_BOSS_FLOOR, SHARDS_PER_FLOOR, enemyCount, enemyHealth, isBossFloor } from './rules';

interface Run {
  id: number;
  heroId: string;
  seed: number;
  floor: number; // floors cleared
  boons: string[];
  offered: BoonId[] | null;
}
interface Overview {
  me: string;
  best: number;
  rank: number | null;
  shardsToday: number;
  board: { id: string; name: string; floor: number; hero: string }[];
  run: Run | null;
  message?: string;
}
type Screen = 'lobby' | 'hero' | 'floor' | 'boon' | 'over';

async function send(body: Record<string, unknown>) {
  try {
    const res = await fetch('/api/rift', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return { ok: res.ok, data: await res.json().catch(() => ({})) };
  } catch {
    return { ok: false, data: { error: 'No connection.' } };
  }
}

function Boons({ ids }: { ids: string[] }) {
  if (!ids.length) return null;
  const counts = new Map<string, number>();
  for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  return (
    <p className="rift-stats">
      {[...counts].map(([id, n]) => {
        const b = BOON_BY_ID.get(id as BoonId);
        return b ? (
          <span key={id} title={b.desc}>
            {b.icon} {b.name}
            {n > 1 ? ` ×${n}` : ''}
          </span>
        ) : null;
      })}
    </p>
  );
}

export default function RiftHub() {
  const { profile, loading } = useProfile();
  const { levelOf, equippedSkill } = useProgression();
  const { reload } = useCollection();
  const [data, setData] = useState<Overview | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  const [screen, setScreen] = useState<Screen>('lobby');
  const [appearance, setAppearance] = useState<Appearance>('human');
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reward, setReward] = useState<{ shards: number; newBest: boolean } | null>(null);
  const [cleared, setCleared] = useState(0);
  // The clear is sent as soon as you win; "Choose a boon" waits for the server's answer.
  const clearing = useRef<Promise<{ ok: boolean; data: any }> | null>(null); // eslint-disable-line @typescript-eslint/no-explicit-any

  const load = useCallback(async () => {
    const res = await fetch('/api/rift', { cache: 'no-store' });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return setError(d?.error ?? 'Could not open the Rift.');
    setData(d);
    setRun(d.run);
    if (d.message) setMessage(d.message);
  }, []);

  useEffect(() => {
    if (profile) load();
  }, [profile, load]);

  async function enter(current: Run) {
    setBusy(true);
    setError(null);
    const r = await send({ action: 'enter', runId: current.id });
    setBusy(false);
    if (!r.ok) {
      setError(r.data?.error ?? 'Could not enter the floor.');
      setScreen('lobby');
      return load();
    }
    setRun(r.data.run);
    setReward(null);
    clearing.current = null;
    setScreen('floor');
  }

  async function start(heroId: string) {
    setBusy(true);
    setError(null);
    setMessage(null);
    const r = await send({ action: 'start', heroId });
    setBusy(false);
    if (!r.ok) return setError(r.data?.error ?? 'Could not start.');
    await enter(r.data.run);
  }

  async function afterClear() {
    const r = await clearing.current;
    if (!r?.ok) {
      setError(r?.data?.error ?? 'Your clear didn’t save, so the run ended.');
      setScreen('lobby');
      return load();
    }
    setRun(r.data.run);
    setReward({ shards: r.data.shards, newBest: r.data.newBest });
    reload();
    setScreen('boon');
  }

  async function knockout(current: Run) {
    setCleared(current.floor);
    setScreen('over');
    await send({ action: 'fall', runId: current.id });
    setRun(null);
    load();
  }

  async function pick(boon: BoonId) {
    if (!run) return;
    setBusy(true);
    const r = await send({ action: 'pick', runId: run.id, boon });
    if (!r.ok) {
      setBusy(false);
      return setError(r.data?.error ?? 'That didn’t work.');
    }
    await enter(r.data.run);
  }

  if (loading) return <p>Loading…</p>;
  if (!profile) return <p>Sign in to enter the Rift.</p>;
  if (!data) return error ? <p className="event-error">{error}</p> : <p>Loading…</p>;

  const heroName = (id: string) => CHARACTERS.find((c) => c.id === id)?.name ?? id;

  if (screen === 'floor' && run) {
    const floor = run.floor + 1;
    return (
      <div>
        <p>
          <strong>
            {isBossFloor(floor) ? '👹 Boss floor' : '🌀 Floor'} {floor}
          </strong>{' '}
          <small>Your best: floor {data.best}</small>{' '}
          <button className="ability-btn story-skip" onClick={() => window.confirm('Give up this run?') && knockout(run)}>
            Give up
          </button>
        </p>
        <Boons ids={run.boons} />
        <RiftFloor
          key={`${run.id}-${floor}`}
          heroId={run.heroId}
          seed={run.seed}
          floor={floor}
          boons={run.boons}
          appearance={appearance}
          heroLevel={levelOf(run.heroId)}
          skill={equippedSkill(run.heroId)}
          onClear={(timeMs) => {
            clearing.current = send({ action: 'clear', runId: run.id, timeMs });
          }}
          onNext={afterClear}
          onKnockout={() => knockout(run)}
        />
      </div>
    );
  }

  if (screen === 'boon' && run?.offered) {
    return (
      <div>
        <h2>Floor {run.floor} cleared</h2>
        {reward && (
          <p className="event-ok">
            {reward.newBest ? '🎉 A new personal best! ' : ''}
            {reward.shards ? `+${reward.shards} 💎` : `That’s today’s ${MAX_RIFT_SHARDS_PER_DAY} 💎 already.`}
          </p>
        )}
        {error && <p className="event-error">{error}</p>}
        <p>
          Choose one boon. Next, floor {run.floor + 1}
          {isBossFloor(run.floor + 1) ? ' (a boss floor!)' : ''}: {enemyCount(run.floor + 1)} enemies with {enemyHealth(run.floor + 1)} health.
        </p>
        <div className="rift-boons">
          {run.offered.map((id) => {
            const b = BOON_BY_ID.get(id)!;
            return (
              <button key={id} className={`rift-boon${b.rare ? ' rare' : ''}`} disabled={busy} onClick={() => pick(id)}>
                <span className="big">{b.icon}</span>
                <strong>{b.name}</strong>
                <small>{b.desc}</small>
                {b.rare && <small>✨ Rare</small>}
              </button>
            );
          })}
        </div>
        <Boons ids={run.boons} />
      </div>
    );
  }

  if (screen === 'hero') {
    return (
      <div>
        <button className="ability-btn story-skip" onClick={() => setScreen('lobby')}>
          ← Back
        </button>
        {error && <p className="event-error">{error}</p>}
        <CharacterSelectScreen appearance={appearance} onAppearanceChange={setAppearance} showNemesis={false} onChoose={(id) => !busy && start(id)} />
      </div>
    );
  }

  return (
    <div>
      {screen === 'over' && (
        <div className="kdv-tournament">
          <h2>💥 Run over</h2>
          <p>
            You cleared <strong>{cleared}</strong> floor{cleared === 1 ? '' : 's'}.{' '}
            {data.best > cleared ? `Your best is floor ${data.best}: ${data.best - cleared + 1} more and you’d have beaten it.` : cleared ? 'That’s your best!' : 'The first floor is waiting.'}
          </p>
          <button className="ability-btn" onClick={() => setScreen('hero')}>
            🌀 Go again
          </button>
        </div>
      )}
      <p>
        Endless floors, a new layout every time, and enemies that get tougher and faster. After each floor, pick 1 of 3 boons that stack for the rest of the run. <b>One knockout ends it.</b> Every 5th floor has a boss and
        always offers a rare boon. Each floor pays 💎 {SHARDS_PER_FLOOR} (boss floors 💎 {SHARDS_PER_BOSS_FLOOR}), up to 💎 {MAX_RIFT_SHARDS_PER_DAY} a day. Leaving in the middle of a floor ends the run.
      </p>
      {message && <p className="event-error">{message}</p>}
      {error && <p className="event-error">{error}</p>}
      <p className="rift-stats">
        <span>🏆 Best: floor {data.best}</span>
        {data.rank && <span>🌍 Rank #{data.rank}</span>}
        <span>
          💎 Today: {data.shardsToday}/{MAX_RIFT_SHARDS_PER_DAY}
        </span>
      </p>
      <p>
        {run && (
          <>
            <button
              className="ability-btn"
              disabled={busy}
              onClick={() => (run.offered ? setScreen('boon') : enter(run))}
            >
              ▶ Continue with {heroName(run.heroId)} (floor {run.floor + 1})
            </button>{' '}
          </>
        )}
        {screen !== 'over' && (
          <button className="ability-btn" disabled={busy} onClick={() => (!run || window.confirm('Start again? Your current run will end.')) && setScreen('hero')}>
            🌀 New run
          </button>
        )}
      </p>
      <h2 className="profile-section">Deepest in the world</h2>
      {data.board.length === 0 ? (
        <p className="profile-empty">Nobody has cleared a floor yet. Be the first.</p>
      ) : (
        <table className="profile-runs-table rank3d-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Player</th>
              <th>Hero</th>
              <th>Floor</th>
            </tr>
          </thead>
          <tbody>
            {data.board.map((r, i) => (
              <tr key={r.id} className={r.id === data.me ? 'me' : ''}>
                <td>{i + 1}</td>
                <td>
                  <Link href={`/profiles/${r.id}`}>{r.name}</Link>
                </td>
                <td>{r.hero}</td>
                <td>
                  <strong>{r.floor}</strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
