'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useCollection } from '../profile/CollectionContext';
import { useProfile } from '../profile/ProfileContext';
import { UNLOCKABLE_CHARACTERS } from '../rpg/gacha';
import { CHARACTERS } from '../rpg/pixelArt';
import { CODE_LENGTH, LIVES, PRIMARIES, WEAPONS, type WeaponId, cleanCode, isPrimary } from './rules';
import { STAGES, STAGE_IDS, type StageId, stageOf } from './stages';
import type { Result } from './RoyaleGame';

const RoyaleGame = dynamic(() => import('./RoyaleGame'), { ssr: false, loading: () => <p>Loading the stage…</p> });

interface RoomPlayer {
  id: string;
  name: string;
  hero: string;
  weapon: string;
  vote: StageId | null;
  playing: boolean;
  lives: number;
  kills: number;
  wins: number;
  place: number | null;
}
interface Room {
  me: string;
  code: string;
  host: string;
  status: 'lobby' | 'playing' | 'done';
  mode: 'vote' | 'host';
  hostStage: StageId | null;
  stage: StageId | null;
  tied: number;
  round: number;
  starters: number;
  winner: string | null;
  max: number;
  players: RoomPlayer[];
}
const SAVED = 'timeCrystalRoyale'; // your hero, weapon and mouse speed
const ROOM_KEY = 'timeCrystalRoyaleRoom'; // the room this tab is in, so a reload brings you back
const heroName = (id: string) => CHARACTERS.find((c) => c.id === id)?.name ?? id;

// A little map of a stage from above.
function StageMap({ id }: { id: StageId }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current;
    const g = c?.getContext('2d');
    if (!c || !g) return;
    const s = stageOf(id);
    const k = c.width / (s.info.radius * 2 + 10);
    g.clearRect(0, 0, c.width, c.height);
    g.fillStyle = s.info.floor;
    g.beginPath();
    g.arc(c.width / 2, c.height / 2, s.info.radius * k, 0, 7);
    g.fill();
    for (const b of [...s.blocks].sort((p, q) => p.top - q.top)) {
      g.fillStyle = b.color;
      g.fillRect(c.width / 2 + (b.x - b.w / 2) * k, c.height / 2 + (b.z - b.d / 2) * k, Math.max(1, b.w * k), Math.max(1, b.d * k));
    }
    g.strokeStyle = s.info.line;
    g.lineWidth = 3;
    g.beginPath();
    g.arc(c.width / 2, c.height / 2, s.info.radius * k, 0, 7);
    g.stroke();
  }, [id]);
  return <canvas ref={ref} width={140} height={140} className="royale-thumb" aria-hidden="true" />;
}

export default function Royale() {
  const { profile, loading } = useProfile();
  const { owned } = useCollection();
  const [room, setRoom] = useState<Room | null>(null);
  const [code, setCode] = useState('');
  const [hero, setHero] = useState(CHARACTERS[0].id);
  const [weapon, setWeapon] = useState<WeaponId>('rifle');
  const [sensitivity, setSensitivity] = useState(1);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [copied, setCopied] = useState(false);
  const heroes = useMemo(() => CHARACTERS.filter((c) => !UNLOCKABLE_CHARACTERS.includes(c.id) || owned.includes(c.id)), [owned]);
  const me = profile?.id ?? '';

  const enter = useCallback((r: Room | null) => {
    setRoom(r);
    try {
      if (r) window.sessionStorage.setItem(ROOM_KEY, r.code);
      else window.sessionStorage.removeItem(ROOM_KEY);
    } catch {
      /* no storage */
    }
  }, []);
  const send = useCallback(async (body: Record<string, unknown>): Promise<{ ok: boolean; status: number; data: Room & { error?: string } }> => {
    try {
      const r = await fetch('/api/royale', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      return { ok: r.ok, status: r.status, data: await r.json().catch(() => ({})) };
    } catch {
      return { ok: false, status: 0, data: { error: 'No connection. Try again.' } as Room & { error?: string } };
    }
  }, []);
  const act = async (body: Record<string, unknown>) => {
    setBusy(true);
    setNote(null);
    const r = await send(body);
    setBusy(false);
    if (!r.ok) {
      setNote(r.data.error ?? 'That didn’t work. Try again.');
      return false;
    }
    if (r.data.code) enter(r.data);
    return true;
  };

  // what you chose last time, a code from an invite link, and the room you were in before a reload
  useEffect(() => {
    try {
      const s = JSON.parse(window.localStorage.getItem(SAVED) ?? '{}');
      if (typeof s.hero === 'string' && CHARACTERS.some((c) => c.id === s.hero)) setHero(s.hero);
      if (isPrimary(s.weapon)) setWeapon(s.weapon);
      if (Number(s.sensitivity) >= 0.2 && Number(s.sensitivity) <= 4) setSensitivity(Number(s.sensitivity));
    } catch {
      /* nothing saved */
    }
    const invited = cleanCode(new URLSearchParams(window.location.search).get('room'));
    if (invited) setCode(invited);
  }, []);
  const remember = (patch: { hero?: string; weapon?: WeaponId; sensitivity?: number }) => {
    try {
      window.localStorage.setItem(SAVED, JSON.stringify({ hero, weapon, sensitivity, ...patch }));
    } catch {
      /* no storage */
    }
  };
  useEffect(() => {
    if (!me) return;
    let saved: string | null = null;
    try {
      saved = window.sessionStorage.getItem(ROOM_KEY);
    } catch {
      /* no storage */
    }
    if (!saved) return;
    let off = false;
    fetch(`/api/royale?code=${saved}`, { cache: 'no-store' })
      .then(async (r) => {
        if (off) return;
        if (r.ok) enter(await r.json());
        else if (r.status === 403 || r.status === 404) enter(null);
      })
      .catch(() => undefined);
    return () => {
      off = true;
    };
  }, [me, enter]);

  // keep the room up to date (during a match, the match does that itself)
  const here = room?.code;
  const playing = room?.status === 'playing' && !result;
  useEffect(() => {
    if (!here || playing) return;
    let off = false;
    let timer = 0;
    const look = async () => {
      try {
        const r = await fetch(`/api/royale?code=${here}`, { cache: 'no-store' });
        if (off) return;
        if (r.ok) {
          const d = (await r.json()) as Room;
          if (off) return;
          setRoom(d);
          if (d.status === 'lobby') setResult(null);
        } else if (r.status === 403 || r.status === 404) {
          const d = await r.json().catch(() => ({}));
          setResult(null);
          setNote(d.error ?? 'That room has closed.');
          enter(null);
          return;
        }
      } catch {
        /* try again in a moment */
      }
      if (!off) timer = window.setTimeout(look, 1500);
    };
    timer = window.setTimeout(look, 1500);
    return () => {
      off = true;
      clearTimeout(timer);
    };
  }, [here, playing, enter]);

  // the match ended while the room already says a new one is on: go along
  const round = room?.round;
  const resultRound = useRef(0);
  useEffect(() => {
    if (result && room?.status === 'playing' && round !== resultRound.current) setResult(null);
  }, [result, room?.status, round]);

  const join = (e: FormEvent) => {
    e.preventDefault();
    const c = cleanCode(code);
    if (!c) return setNote(`A room code is ${CODE_LENGTH} letters and numbers.`);
    void act({ action: 'join', code: c, hero, weapon });
  };
  const leave = async () => {
    if (!room) return;
    if (room.status === 'playing' && !result && !window.confirm('Leave the match? You’ll be out.')) return;
    const c = room.code;
    setResult(null);
    enter(null);
    await send({ action: 'leave', code: c });
  };
  const share = async () => {
    if (!room) return;
    const url = `${window.location.origin}/royale?room=${room.code}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Copy this link:', url);
    }
  };

  if (loading) return <p>Loading…</p>;
  if (!profile) return <p>Sign in (at the top of the home page) to play Crystal Royale.</p>;

  // your hero, weapon and mouse speed: the same box before and inside a room
  const kit = (
    <section className="royale-kit">
      <h3>Your kit</h3>
      <label>
        Hero (looks only, everyone is equally strong){' '}
        <select
          value={heroes.some((h) => h.id === hero) ? hero : heroes[0].id}
          onChange={(e) => {
            setHero(e.target.value);
            remember({ hero: e.target.value });
            if (room) void act({ action: 'set', code: room.code, hero: e.target.value });
          }}
        >
          {heroes.map((h) => (
            <option key={h.id} value={h.id}>
              {h.name}
            </option>
          ))}
        </select>
      </label>
      <div className="royale-weapons" role="radiogroup" aria-label="Main weapon">
        {PRIMARIES.map((id) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={weapon === id}
            className={weapon === id ? 'on' : ''}
            style={{ borderColor: WEAPONS[id].color }}
            onClick={() => {
              setWeapon(id);
              remember({ weapon: id });
              if (room) void act({ action: 'set', code: room.code, weapon: id });
            }}
          >
            <b>
              {WEAPONS[id].icon} {WEAPONS[id].name}
            </b>
            <small>{WEAPONS[id].blurb}</small>
          </button>
        ))}
      </div>
      <p className="gacha-fine">
        Everyone also carries the {WEAPONS.spark.icon} {WEAPONS.spark.name} and the {WEAPONS.blade.icon} {WEAPONS.blade.name}.
      </p>
      <label>
        Aiming speed{' '}
        <input
          type="range"
          min={0.3}
          max={3}
          step={0.1}
          value={sensitivity}
          onChange={(e) => {
            setSensitivity(Number(e.target.value));
            remember({ sensitivity: Number(e.target.value) });
          }}
        />{' '}
        {sensitivity.toFixed(1)}
      </label>
    </section>
  );

  if (!room)
    return (
      <div className="royale-home">
        {note && <p className="event-error">{note}</p>}
        <div className="royale-doors">
          <section>
            <h2>Make a room</h2>
            <p>You get a code. Give it to your friends so they can join.</p>
            <button className="ability-btn royale-big-btn" disabled={busy} onClick={() => void act({ action: 'create', hero, weapon })}>
              🏟️ Make a room
            </button>
          </section>
          <section>
            <h2>Join a room</h2>
            <p>Type the code someone gave you.</p>
            <form onSubmit={join}>
              <input className="royale-code-input" value={code} onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 8))} placeholder="CODE" aria-label="Room code" autoComplete="off" autoCapitalize="characters" spellCheck={false} />
              <button className="ability-btn royale-big-btn" disabled={busy}>
                Join
              </button>
            </form>
          </section>
        </div>
        {kit}
      </div>
    );

  const mine = room.players.find((p) => p.id === room.me);
  const host = room.host === room.me;
  const stage = room.stage ? STAGES[room.stage] : null;

  if (room.stage && (room.status !== 'lobby' || result)) {
    const order = [...(result?.players ?? room.players.filter((p) => p.playing))].sort((a, b) => (a.place ?? 99) - (b.place ?? 99) || b.kills - a.kills);
    const over = !!result || room.status === 'done';
    const winner = order.find((p) => p.id === (result?.winner ?? room.winner));
    return (
      <div className="royale-match">
        <div className="royale-bar">
          <span>
            {stage?.icon} <b>{stage?.name}</b>
            {room.mode === 'vote' && room.tied > 1 && room.tied < STAGE_IDS.length && ' · the vote was tied, so it was picked at random'}
            {room.starters === 1 && ' · practice'}
          </span>
          <button className="ability-btn story-skip" onClick={() => void leave()}>
            Leave
          </button>
        </div>
        {(room.status === 'playing' || result) && (
          <RoyaleGame
            key={`${room.code}:${result ? resultRound.current : room.round}`}
            code={room.code}
            round={result ? resultRound.current : room.round}
            stage={room.stage}
            me={room.me}
            weapon={isPrimary(mine?.weapon) ? mine.weapon : weapon}
            sensitivity={sensitivity}
            onOver={(r) => {
              resultRound.current = room.round;
              setResult(r);
            }}
            onGone={() => {
              // the room closed or moved on without us: look again
              fetch(`/api/royale?code=${room.code}`, { cache: 'no-store' })
                .then(async (r) => (r.ok ? setRoom(await r.json()) : (setNote('That room has closed.'), enter(null))))
                .catch(() => undefined);
            }}
          />
        )}
        {over && (
          <section className="royale-result">
            <h2>{winner ? (winner.id === room.me ? '👑 You win!' : `👑 ${winner.name} wins!`) : 'Practice over'}</h2>
            <ol>
              {order.map((p) => (
                <li key={p.id} className={p.id === room.me ? 'me' : ''}>
                  <b>{p.place ? `#${p.place}` : '–'}</b> {p.name} <small>{heroName(p.hero)}</small>
                  <span>🎯 {p.kills}</span>
                </li>
              ))}
            </ol>
            <button className="ability-btn royale-big-btn" disabled={busy} onClick={() => void act({ action: 'again', code: room.code }).then((ok) => ok && setResult(null))}>
              ↻ Back to the room
            </button>
          </section>
        )}
        {note && <p className="event-error">{note}</p>}
      </div>
    );
  }

  const votes = (id: StageId) => room.players.filter((p) => p.vote === id);
  return (
    <div className="royale-lobby">
      <div className="royale-bar">
        <div>
          Room code <strong className="royale-code">{room.code}</strong>{' '}
          <button className="ability-btn story-skip" onClick={() => void share()}>
            {copied ? '✅ Copied' : '🔗 Copy invite link'}
          </button>
        </div>
        <button className="ability-btn story-skip" onClick={() => void leave()}>
          Leave
        </button>
      </div>
      {note && <p className="event-error">{note}</p>}
      <h3>
        Players {room.players.length}/{room.max}
      </h3>
      <ul className="royale-players">
        {room.players.map((p) => (
          <li key={p.id} className={p.id === room.me ? 'me' : ''}>
            {p.id === room.host && '👑 '}
            <b>{p.name}</b> <small>{heroName(p.hero)}</small> {WEAPONS[p.weapon as WeaponId]?.icon}
            {p.wins > 0 && <span> · 🏆 {p.wins}</span>}
          </li>
        ))}
      </ul>
      <h3>{room.mode === 'vote' ? '🗳️ Vote for the stage' : host ? 'Pick the stage' : 'The host picks the stage'}</h3>
      {host && (
        <div className="royale-mode">
          <button className={`ability-btn${room.mode === 'vote' ? ' on' : ''}`} disabled={busy} onClick={() => void act({ action: 'mode', code: room.code, mode: 'vote' })}>
            Everyone votes
          </button>
          <button className={`ability-btn${room.mode === 'host' ? ' on' : ''}`} disabled={busy} onClick={() => void act({ action: 'mode', code: room.code, mode: 'host', stage: room.hostStage })}>
            I pick
          </button>
        </div>
      )}
      <div className="royale-stages">
        {STAGE_IDS.map((id) => {
          const s = STAGES[id];
          const chosen = room.mode === 'vote' ? mine?.vote === id : room.hostStage === id;
          const can = room.mode === 'vote' || host;
          return (
            <button
              key={id}
              type="button"
              className={`royale-card${chosen ? ' on' : ''}`}
              disabled={!can || busy}
              aria-pressed={chosen}
              onClick={() => void act(room.mode === 'vote' ? { action: 'set', code: room.code, vote: chosen ? null : id } : { action: 'mode', code: room.code, mode: 'host', stage: chosen ? null : id })}
            >
              <StageMap id={id} />
              <b>
                {s.icon} {s.name}
              </b>
              <small>{s.blurb}</small>
              {room.mode === 'vote' && <span className="royale-votes">{votes(id).length ? `🗳️ ${votes(id).length} · ${votes(id).map((p) => p.name).join(', ')}` : 'No votes'}</span>}
            </button>
          );
        })}
      </div>
      <p className="gacha-fine">{room.mode === 'vote' ? 'The most votes wins. A tie is settled at random between the tied stages, and with no votes it can be any stage.' : 'If the host doesn’t pick one, it’s random.'}</p>
      {host ? (
        <button className="ability-btn royale-big-btn royale-start" disabled={busy} onClick={() => void act({ action: 'start', code: room.code })}>
          {room.players.length > 1 ? `▶ Start with ${room.players.length} players` : '▶ Practice on your own'}
        </button>
      ) : (
        <p>Waiting for the host to start…</p>
      )}
      {kit}
      <details className="royale-rules">
        <summary>How to play</summary>
        <ul>
          <li>Everyone has {LIVES} lives. Lose all your health and you come back somewhere else with one less. Lose them all and you’re out.</li>
          <li>The red ring closes in. Being outside it hurts, so keep moving towards the middle.</li>
          <li>The last one standing wins.</li>
          <li>Glowing pads throw you up high. Aim for heads: it hurts more.</li>
          <li>On a phone: left thumb moves, drag the right side to look round, and use the buttons to fire, aim, jump, dash and change weapon.</li>
        </ul>
      </details>
    </div>
  );
}
