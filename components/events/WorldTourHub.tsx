'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import TimeCrystalRPG from '../rpg/TimeCrystalRPG';
import { CHARACTERS, getCharacterLook, getSpriteCanvas } from '../rpg/pixelArt';
import { getSignatureWeapon } from '../rpg/weapons';
import { worldTourLevel } from '../rpg/worldTourLevels';
import {
  WORLD_HEROES,
  WORLD_TOUR_CARDS_NEEDED,
  WORLD_TOUR_CARDS_PER_DAY,
  WORLD_TOUR_END,
  WORLD_TOUR_START,
  worldTourOpen,
  worldTourOver,
} from '../rpg/worldTour';
import { useProfile } from '../profile/ProfileContext';
import { useCollection } from '../profile/CollectionContext';

interface TourView {
  cards: Record<string, number>;
  today: Record<string, number>;
  owned: string[];
}

function Portrait({ heroId }: { heroId: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const hero = CHARACTERS.find((c) => c.id === heroId);
    const ctx = ref.current?.getContext('2d');
    if (!hero || !ctx) return;
    const look = getCharacterLook(hero, 'human');
    const sprite = getSpriteCanvas(`tour:${heroId}`, look.sprite, look.palette, 5);
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, 80, 80);
    ctx.drawImage(sprite, 0, 0, 80, 80);
  }, [heroId]);
  return <canvas ref={ref} width={80} height={80} className="tour-portrait" aria-hidden="true" />;
}

function timeLeft(now: number): string {
  if (now < WORLD_TOUR_START) return 'The tour hasn’t started yet.';
  if (worldTourOver(now)) return 'The tour is over. Heroes you collected are yours to keep.';
  const left = WORLD_TOUR_END - now;
  const days = Math.floor(left / 86400000);
  const hours = Math.floor((left % 86400000) / 3600000);
  return `⏳ ${days} day${days === 1 ? '' : 's'} and ${hours} hour${hours === 1 ? '' : 's'} left`;
}

export default function WorldTourHub() {
  const { profile, loading } = useProfile();
  const { reload } = useCollection();
  const [tour, setTour] = useState<TourView | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!profile) return;
    fetch('/api/world-tour', { cache: 'no-store' })
      .then(async (r) => {
        const data = await r.json().catch(() => ({}));
        if (!r.ok) setMessage({ ok: false, text: data?.error ?? 'Could not load your cards.' });
        else setTour(data);
      })
      .catch(() => setMessage({ ok: false, text: 'Could not load your cards.' }));
  }, [profile]);

  const claim = useCallback(
    async (heroId: string, stats: { timeMs: number; usedAbility: boolean; replay?: unknown }, ticket: string | null) => {
      const res = await fetch('/api/world-tour', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ heroId, timeMs: stats.timeMs, ticket, usedAbility: stats.usedAbility, replay: stats.replay }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setMessage({ ok: false, text: data?.error ?? 'Your card couldn’t be saved.' });
      else {
        setTour(data);
        setMessage({ ok: true, text: data.message });
        if (data.unlocked) reload();
      }
    },
    [reload]
  );

  const hero = WORLD_HEROES.find((h) => h.id === playing);
  const play = useMemo(() => {
    const level = hero ? worldTourLevel(hero.id) : undefined;
    if (!hero || !level) return null;
    return {
      levels: [level],
      chapters: [{ title: hero.levelName, text: hero.story }],
      pathName: `World Tour · ${hero.country}`,
      pathIcon: hero.flag,
      onRun: (stats: { timeMs: number; usedAbility: boolean; replay?: unknown }, ticket: string | null) => void claim(hero.id, stats, ticket),
      finale: { title: `${hero.country} cleared`, text: 'Play it again for another card, or pick another country.' },
    };
  }, [hero, claim]);

  if (loading) return <p>Loading…</p>;

  if (hero && play) {
    const cards = tour?.cards[hero.id] ?? 0;
    const owned = tour?.owned.includes(hero.id);
    return (
      <div>
        <p>
          <button className="ability-btn story-skip" onClick={() => { setPlaying(null); setMessage(null); }}>
            ← All countries
          </button>{' '}
          <button className="ability-btn story-skip" onClick={() => { setRound((r) => r + 1); setMessage(null); }}>
            ↺ Play again
          </button>{' '}
          <strong>
            {hero.flag} {hero.country}: {hero.name} · {owned ? 'collected ✔' : `🃏 ${cards}/${WORLD_TOUR_CARDS_NEEDED}`}
          </strong>
        </p>
        {message && <p className={message.ok ? 'event-ok' : 'event-error'}>{message.text}</p>}
        <TimeCrystalRPG key={`${hero.id}-${round}`} mode="custom" custom={play} />
      </div>
    );
  }

  const collected = tour?.owned.length ?? 0;
  return (
    <div>
      <p>
        <strong>{now === null ? '' : timeLeft(now)}</strong>
        {profile && tour ? ` · ${collected}/${WORLD_HEROES.length} heroes collected` : ''}
      </p>
      <p>
        Travel through {WORLD_HEROES.length} countries. Clear a country’s level to earn one card of its hero, up to {WORLD_TOUR_CARDS_PER_DAY} cards a day for each country.
        Collect {WORLD_TOUR_CARDS_NEEDED} cards to keep the hero. Help abilities don’t earn cards.
      </p>
      {!profile && <p className="event-error">Sign in to collect cards. You can still play the levels.</p>}
      {message && <p className={message.ok ? 'event-ok' : 'event-error'}>{message.text}</p>}
      <div className="tour-grid">
        {WORLD_HEROES.map((w, i) => {
          const cards = tour?.cards[w.id] ?? 0;
          const owned = tour?.owned.includes(w.id) ?? false;
          const today = tour?.today[w.id] ?? 0;
          return (
            <div key={w.id} className={`tour-card${owned ? ' owned' : ''}`}>
              <span className="tour-stop">
                Stop {i + 1} · {w.flag} {w.country}
              </span>
              <Portrait heroId={w.id} />
              <strong>{w.name}</strong>
              <small>{w.levelName}</small>
              <small>⚔ {getSignatureWeapon(w.id).name}</small>
              <div className="tour-pips" aria-label={`${cards} of ${WORLD_TOUR_CARDS_NEEDED} cards`}>
                {Array.from({ length: WORLD_TOUR_CARDS_NEEDED }, (_, n) => (
                  <i key={n} className={owned || n < cards ? 'on' : ''} />
                ))}
              </div>
              <small>{owned ? 'Collected ✔' : worldTourOpen(now ?? Date.now()) ? `Today: ${today}/${WORLD_TOUR_CARDS_PER_DAY} cards` : 'Cards are closed'}</small>
              <button className="ability-btn" onClick={() => { setPlaying(w.id); setRound((r) => r + 1); setMessage(null); }}>
                Play
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
