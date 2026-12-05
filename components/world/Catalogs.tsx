'use client';

import { BIOMES } from './atlas';
import { ITEMS, RARITY } from './items';
import { HABITAT_INFO, MONSTERS, habitatOf } from './monsters';
import { usesOf } from './items';

// The two catalog books. A monster's page fills in the first time you defeat one; an item's card appears once you've
// collected it, and shows how many players can own it.

export function MonsterBook({ kills, onClose }: { kills: Record<string, number>; onClose: () => void }) {
  const found = MONSTERS.filter((m) => (kills[m.id] ?? 0) > 0).length;
  return (
    <div className="world-panel">
      <div className="world-panel-head">
        <h2>📖 Monster book</h2>
        <small>
          {found}/{MONSTERS.length} found · defeat a monster to fill in its page
        </small>
        <button className="ability-btn story-skip" onClick={onClose}>
          ✕ Close
        </button>
      </div>
      <div className="world-cards">
        {MONSTERS.map((m) => {
          const n = kills[m.id] ?? 0;
          return n > 0 ? (
            <article key={m.id} className="world-card">
              <header style={{ background: `linear-gradient(135deg, ${m.color}, ${m.accent})` }}>
                <b>{m.name}</b>
                <small>Lv {m.level}</small>
              </header>
              <p className="gacha-fine">{m.blurb}</p>
              <ul>
                <li>❤ {m.hp} health</li>
                <li>⚔ {m.damage} damage{m.ranged ? ` · shoots from ${m.ranged}` : ''}</li>
                <li>✨ {m.xp} XP</li>
                <li>🌍 {m.biomes.map((b) => BIOMES[b].name).join(', ')}</li>
                <li>🏠 Lives in: {HABITAT_INFO[habitatOf(m.id)].name}</li>
                <li>🎁 {m.drop}</li>
              </ul>
              <small>Defeated: {n}</small>
            </article>
          ) : (
            <article key={m.id} className="world-card unknown">
              <header>
                <b>???</b>
                <small>Lv ?</small>
              </header>
              <p className="gacha-fine">Not found yet.</p>
            </article>
          );
        })}
      </div>
    </div>
  );
}

export function ItemBook({ catalog, mine: mineUses, onClose }: { catalog: { id: string; owners: number; cap: number }[]; mine: { id: string; uses: number }[]; onClose: () => void }) {
  const mine = mineUses.map((m) => m.id);
  const owners = new Map(catalog.map((c) => [c.id, c.owners]));
  return (
    <div className="world-panel">
      <div className="world-panel-head">
        <h2>🎴 Item cards</h2>
        <small>
          {mine.length}/{ITEMS.length} collected · find them lying on the islands (they move about)
        </small>
        <button className="ability-btn story-skip" onClick={onClose}>
          ✕ Close
        </button>
      </div>
      <div className="world-cards">
        {ITEMS.map((item) => {
          const has = mine.includes(item.id);
          const info = RARITY[item.rarity];
          const count = owners.get(item.id) ?? 0;
          return has ? (
            <article key={item.id} className="world-card item" style={{ borderColor: info.color }}>
              <header style={{ background: info.color }}>
                <b>
                  {item.icon} {item.name}
                </b>
                <small>{info.name}</small>
              </header>
              <p>{item.blurb}</p>
              <ul>
                <li>{item.seconds ? `⏱ lasts ${item.seconds}s` : '⚡ instant'}</li>
                <li>🔁 ready again after {item.cooldown}s</li>
                <li>
                  🎟 {mineUses.find((m) => m.id === item.id)?.uses ?? usesOf(item)} of {usesOf(item)} uses left (then it goes back out into the world)
                </li>
                {item.pvp && <li>⚔ helps in player fights</li>}
              </ul>
              <small>
                Owned by {count} of {item.cap} players
              </small>
            </article>
          ) : (
            <article key={item.id} className="world-card unknown" style={{ borderColor: info.color }}>
              <header style={{ background: '#334155' }}>
                <b>? ? ?</b>
                <small style={{ color: info.color }}>{info.name}</small>
              </header>
              <p className="gacha-fine">Find it on an island to see this card. It has {usesOf(item)} uses.</p>
              <small>
                Owned by {count} of {item.cap} players
              </small>
            </article>
          );
        })}
      </div>
    </div>
  );
}
