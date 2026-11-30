'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CHARACTERS } from '../rpg/pixelArt';
import { CUP_HEROES, RARITY_INFO } from '../rpg/gacha';
import KdvCard from './KdvCard';
import { KDV_PLAYERS, KDV_PLAYER_BY_ID, OVR_MAX, POSITIONS, type Position } from './database';
import {
  BOOSTS,
  type CardProgress,
  EVOS,
  type Equipped,
  LEAGUE_REWARD,
  MARO,
  MAX_UPGRADE,
  MERCH,
  MERCH_KINDS,
  OVR_PER_UPGRADE,
  TOURNAMENT_REWARD,
  UPGRADE_COSTS,
  boostedOvr,
  cardPrice,
  freshCard,
} from './economy';

interface ShopView {
  maromono: number;
  picks: Record<string, string>;
  cards: Record<string, CardProgress>;
  bought: string[];
  boosts: Record<string, number>;
  merch: string[];
  equipped: Equipped;
  exchanged: number;
  myCupHeroes: string[];
}

// The Club shop: everything Maromono buys. The server checks every purchase.
export default function KdvShop({ view, busy, locked, act }: { view: ShopView; busy: boolean; locked: boolean; act: (body: Record<string, unknown>) => Promise<boolean> }) {
  const [section, setSection] = useState<'cards' | 'market' | 'boosts' | 'merch' | 'heroes'>('cards');
  const earned = Math.max(0, view.maromono - view.exchanged);
  const [pos, setPos] = useState<Position>('STR');
  const mine = [...new Set([...Object.values(view.picks), ...view.bought])].filter((id) => KDV_PLAYER_BY_ID.has(id));
  const cannot = (cost: number) => busy || view.maromono < cost;
  const market = KDV_PLAYERS.filter((p) => p.pos === pos).sort((a, b) => b.ovr - a.ovr);

  return (
    <div>
      <p>
        <strong>
          {MARO} {view.maromono} Maromono
        </strong>{' '}
        <small>
          Earned only by playing. League: win {MARO}
          {LEAGUE_REWARD.win}, draw {MARO}
          {LEAGUE_REWARD.draw}, loss {MARO}
          {LEAGUE_REWARD.loss} (half if you simulate), plus a bonus at the end of each season. Tournaments: win {MARO}
          {TOURNAMENT_REWARD.win}, draw {MARO}
          {TOURNAMENT_REWARD.draw}, loss {MARO}
          {TOURNAMENT_REWARD.loss}.
        </small>
      </p>
      <div className="rank3d-tabs" role="tablist">
        {(
          [
            ['cards', 'Upgrades & evos'],
            ['market', 'Buy players'],
            ['boosts', 'Boosts'],
            ['merch', 'Merch'],
            ['heroes', '🌟 Heroes'],
          ] as const
        ).map(([id, label]) => (
          <button key={id} role="tab" aria-selected={section === id} className={section === id ? 'on' : ''} onClick={() => setSection(id)}>
            {label}
          </button>
        ))}
      </div>
      {locked && <p className="event-error">Finish your match before changing your cards.</p>}

      {section === 'cards' && (
        <>
          <p className="gacha-fine">
            An upgrade adds {OVR_PER_UPGRADE} overall (up to {MAX_UPGRADE} times). An evolution needs the card to have played, and won, for you. No card goes above {OVR_MAX}. A card you improve is
            yours to keep. Upgrades and evolutions also count in tournaments.
          </p>
          {mine.length === 0 && <p>Pick some players first (My squad).</p>}
          <div className="kdv-shop-grid">
            {mine.map((id) => {
              const player = KDV_PLAYER_BY_ID.get(id)!;
              const card = view.cards[id] ?? freshCard();
              const maxed = boostedOvr(player.ovr, card) >= OVR_MAX;
              const upgrade = card.level < MAX_UPGRADE && !maxed ? UPGRADE_COSTS[card.level] : null;
              const next = EVOS.find((e) => e.stage === card.evo + 1);
              const ready = !!next && card.matches >= next.matches && card.wins >= next.wins;
              return (
                <div key={id} className="kdv-item">
                  <KdvCard playerId={id} progress={card} disabled />
                  <small>
                    {card.matches} match{card.matches === 1 ? '' : 'es'} · {card.wins} win{card.wins === 1 ? '' : 's'}
                  </small>
                  {upgrade !== null ? (
                    <button className="ability-btn" disabled={locked || cannot(upgrade)} onClick={() => act({ action: 'upgrade', id })}>
                      ⬆ Upgrade {MARO}
                      {upgrade} ({card.level}/{MAX_UPGRADE})
                    </button>
                  ) : (
                    <small>{maxed ? `At the ${OVR_MAX} limit` : 'Fully upgraded'}</small>
                  )}
                  {next ? (
                    <>
                      <button className="ability-btn" disabled={locked || !ready || cannot(next.cost)} onClick={() => act({ action: 'evolve', id })}>
                        ✨ Evolve: {next.name} {MARO}
                        {next.cost}
                      </button>
                      <small>
                        +{next.ovr} overall, {next.trait}. Needs {Math.min(card.matches, next.matches)}/{next.matches} matches
                        {next.wins ? `, ${Math.min(card.wins, next.wins)}/${next.wins} wins` : ''}.
                      </small>
                    </>
                  ) : (
                    <small>✨ Fully evolved</small>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {section === 'market' && (
        <>
          <p className="gacha-fine">Buy exactly the player you want. They stay in your club, and you can put them in your team from My squad.</p>
          <label>
            Position{' '}
            <select value={pos} onChange={(e) => setPos(e.target.value as Position)}>
              {POSITIONS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <div className="kdv-choices">
            {market.map((p) => {
              const owned = mine.includes(p.id);
              const price = cardPrice(p.ovr);
              return (
                <KdvCard
                  key={p.id}
                  playerId={p.id}
                  progress={view.cards[p.id]}
                  note={owned ? 'In your club' : `${MARO}${price}`}
                  disabled={locked || owned || cannot(price)}
                  onClick={() => window.confirm(`Buy ${p.name} (${p.ovr}) for ${price} Maromono?`) && act({ action: 'buyCard', id: p.id })}
                />
              );
            })}
          </div>
        </>
      )}

      {section === 'boosts' && (
        <>
          <p className="gacha-fine">Each boost is used up by one league match: choose it before kick-off. Boosts don’t work in tournaments, so those stay fair.</p>
          <div className="kdv-shop-grid">
            {BOOSTS.map((b) => (
              <div key={b.id} className="kdv-item">
                <span className="big">{b.icon}</span>
                <strong>{b.name}</strong>
                <small>{b.effect}</small>
                <small>You have {view.boosts[b.id] ?? 0}</small>
                <button className="ability-btn" disabled={cannot(b.cost)} onClick={() => act({ action: 'buyBoost', boost: b.id })}>
                  Buy {MARO}
                  {b.cost}
                </button>
              </div>
            ))}
          </div>
        </>
      )}

      {section === 'heroes' && (
        <>
          <p className="gacha-fine">
            Heroes for the main game. They never drop and aren’t in the gacha: buy one with Maromono <b>earned in the Cup</b> (you have {MARO}
            {earned} earned), or be given one by the Godly Admin. Maromono from the <Link href="/exchange">currency exchange</Link> doesn’t count here.
          </p>
          <div className="kdv-shop-grid">
            {CUP_HEROES.map((h) => {
              const hero = CHARACTERS.find((c) => c.id === h.id)!;
              const owned = view.myCupHeroes.includes(h.id);
              return (
                <div key={h.id} className={`kdv-item${owned ? ' on' : ''}`}>
                  <span className="rarity-badge" style={{ background: RARITY_INFO[h.rarity].color, position: 'static' }}>
                    {RARITY_INFO[h.rarity].name}
                  </span>
                  <strong>{hero.name}</strong>
                  <small>{hero.stats.passiveDesc}</small>
                  {owned ? (
                    <small>You have them ✔</small>
                  ) : (
                    <button className="ability-btn" disabled={busy || earned < h.price} onClick={() => window.confirm(`Buy ${hero.name} for ${h.price} Maromono?`) && act({ action: 'buyHero', heroId: h.id })}>
                      Buy {MARO}
                      {h.price}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {section === 'merch' && (
        <>
          <p className="gacha-fine">Looks only: merch never changes who wins.</p>
          {MERCH_KINDS.map((kind) => (
            <section key={kind.id}>
              <h3>{kind.name}</h3>
              <p className="gacha-fine">{kind.about}</p>
              <div className="kdv-shop-grid">
                {MERCH.filter((m) => m.kind === kind.id).map((m) => {
                  const owned = view.merch.includes(m.id);
                  const on = view.equipped[m.kind] === m.id;
                  return (
                    <div key={m.id} className={`kdv-item${on ? ' on' : ''}`}>
                      {m.kind === 'crest' && <span className="big">{m.value}</span>}
                      {m.kind === 'banner' && <span className={`kdv-swatch banner-${m.value}`} />}
                      {m.kind === 'frame' && <span className={`kdv-swatch kdv-card frame-${m.value}`} style={{ minHeight: 0 }} />}
                      <strong>{m.name}</strong>
                      {!owned ? (
                        <button className="ability-btn" disabled={cannot(m.cost)} onClick={() => act({ action: 'buyMerch', item: m.id })}>
                          Buy {MARO}
                          {m.cost}
                        </button>
                      ) : on ? (
                        <button className="ability-btn story-skip" disabled={busy} onClick={() => act({ action: 'equip', item: null, kind: m.kind })}>
                          Take off
                        </button>
                      ) : (
                        <button className="ability-btn" disabled={busy} onClick={() => act({ action: 'equip', item: m.id })}>
                          Wear it
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </>
      )}
    </div>
  );
}
