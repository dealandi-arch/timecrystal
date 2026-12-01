'use client';

import { useState } from 'react';
import { CHARACTERS } from '../rpg/pixelArt';
import { RARITY_INFO, isHidden, rarityOf } from '../rpg/gacha';
import { useCollection } from '../profile/CollectionContext';

// The level maker's character rule: anyone, or only the characters ticked here.
export default function HeroRule({ heroes, onChange }: { heroes: string[]; onChange: (heroes: string[]) => void }) {
  const { isUnlocked } = useCollection();
  const [search, setSearch] = useState('');
  // Hidden characters only show up if you have them, so the list doesn't give them away.
  const shown = CHARACTERS.filter((c) => (!isHidden(c.id) || isUnlocked(c.id) || heroes.includes(c.id)) && c.name.toLowerCase().includes(search.trim().toLowerCase()));
  const toggle = (id: string) => onChange(heroes.includes(id) ? heroes.filter((h) => h !== id) : [...heroes, id]);
  const commons = CHARACTERS.filter((c) => rarityOf(c.id) === 'common').map((c) => c.id);
  return (
    <details className="hero-rule">
      <summary>
        🎭 Allowed characters: <b>{heroes.length ? `only ${heroes.length}` : 'anyone'}</b>
      </summary>
      <p className="gacha-fine">
        Tick characters to allow only those. With none ticked, anyone can play. Players still need to have the character, so allow at least one Common if you want everybody to be able to play. You need one yourself to
        verify the level.
      </p>
      <p>
        <button className="ability-btn story-skip" onClick={() => onChange([])}>
          Allow anyone
        </button>{' '}
        <button className="ability-btn story-skip" onClick={() => onChange(commons)}>
          Commons only
        </button>{' '}
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Find a character" aria-label="Find a character" />
      </p>
      <div className="hero-rule-list">
        {shown.map((c) => (
          <label key={c.id} className={heroes.includes(c.id) ? 'on' : ''}>
            <input type="checkbox" checked={heroes.includes(c.id)} onChange={() => toggle(c.id)} />
            {c.name}
            <small style={{ color: RARITY_INFO[rarityOf(c.id)].color }}>{RARITY_INFO[rarityOf(c.id)].name}</small>
          </label>
        ))}
      </div>
    </details>
  );
}
