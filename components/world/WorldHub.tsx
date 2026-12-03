'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { CharacterSelectScreen } from '../rpg/TimeCrystalRPG';
import type { Appearance } from '../rpg/pixelArt';
import { useProfile } from '../profile/ProfileContext';
import { useProgression } from '../profile/ProgressionContext';
import { shownName } from '../profile/displayName';
import WorldMap from './WorldMap';
import { ISLANDS, decodeSeen, emptySeen } from './atlas';

// Three.js only loads when the island opens.
const WorldGame = dynamic(() => import('./WorldGame'), { ssr: false, loading: () => <p>Sailing to the islands…</p> });
const LOCAL_SAVE = 'timeCrystalWorldGuest';

export default function WorldHub() {
  const { profile, loading } = useProfile();
  const { levelOf } = useProgression();
  const [hero, setHero] = useState<string | null>(null);
  const [island, setIsland] = useState<string | null>(null);
  const [appearance, setAppearance] = useState<Appearance>('human');
  const [seen, setSeen] = useState<Uint8Array>(emptySeen());
  const [level, setLevel] = useState(1);

  // What you've explored so far decides which islands you can pick.
  useEffect(() => {
    if (loading) return;
    (async () => {
      try {
        if (profile) {
          const r = await fetch('/api/world', { cache: 'no-store' });
          if (r.ok) {
            const d = await r.json();
            setSeen(decodeSeen(d.seen));
            setLevel(d.level ?? 1);
          }
        } else setSeen(decodeSeen(JSON.parse(window.localStorage.getItem(LOCAL_SAVE) ?? '{}').seen));
      } catch {
        /* an empty map */
      }
    })();
  }, [profile, loading, island]);

  if (loading) return <p>Loading…</p>;
  if (!hero) {
    return (
      <div>
        <p>
          Explore 19 islands in one shared world: a safe village to start in, forests, deserts, snow, jungle and a volcano, 22 monsters to defeat for XP, item cards to find, towns where you can move into a house, and PvP you can switch on.
          Every hero plays here, and some have giant effects.
          {!profile && ' Sign in to be seen by other players, collect item cards and keep your progress on your profile; as a guest it’s kept in this browser.'}
        </p>
        <CharacterSelectScreen appearance={appearance} onAppearanceChange={setAppearance} showNemesis={false} onChoose={setHero} />
      </div>
    );
  }
  if (!island) {
    return (
      <div>
        <button className="ability-btn story-skip" onClick={() => setHero(null)}>
          ← Change hero
        </button>
        <p className="gacha-fine">
          You’re at world level {level}. You can start on Bacika Island, or on any island you’ve already found.
        </p>
        <WorldMap seen={seen} me={null} mode="pick" onTravel={(i) => setIsland(i.id)} />
      </div>
    );
  }
  return (
    <WorldGame
      heroId={hero}
      appearance={appearance}
      heroLevel={levelOf(hero)}
      me={profile ? { id: profile.id, name: shownName(profile) } : null}
      startIsland={ISLANDS.some((i) => i.id === island) ? island : 'bacika'}
      onChangeHero={() => {
        setIsland(null);
        setHero(null);
      }}
    />
  );
}
