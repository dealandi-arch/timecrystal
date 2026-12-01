'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import { CharacterSelectScreen } from '../rpg/TimeCrystalRPG';
import type { Appearance } from '../rpg/pixelArt';
import { useProfile } from '../profile/ProfileContext';
import { useProgression } from '../profile/ProgressionContext';

// Three.js only loads when the island opens.
const WorldGame = dynamic(() => import('./WorldGame'), { ssr: false, loading: () => <p>Sailing to the island…</p> });

export default function WorldHub() {
  const { profile, loading } = useProfile();
  const { levelOf } = useProgression();
  const [hero, setHero] = useState<string | null>(null);
  const [appearance, setAppearance] = useState<Appearance>('human');

  if (loading) return <p>Loading…</p>;
  if (!hero) {
    return (
      <div>
        <p>
          Explore a 3D island and fight for XP. Start in the safe village, then take on crabs on the beach, slimes and wolves in the forest and golems on the mountain. Every hero plays here, and some have giant effects.
          {!profile && ' Sign in to keep your XP on your profile; as a guest it’s kept in this browser.'}
        </p>
        <CharacterSelectScreen appearance={appearance} onAppearanceChange={setAppearance} showNemesis={false} onChoose={setHero} />
      </div>
    );
  }
  return <WorldGame heroId={hero} appearance={appearance} heroLevel={levelOf(hero)} signedIn={!!profile} onChangeHero={() => setHero(null)} />;
}
