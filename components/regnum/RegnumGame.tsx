'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ALLIANCE_BANNERS,
  ALLIANCE_COST,
  ATTACKS_PER_DAY,
  BACKPACK_SLOTS,
  BUILDINGS,
  BUILDING_BY_ID,
  type BuildingId,
  DELVE_FOOD,
  ITEMS,
  ITEM_BY_ID,
  JOBS,
  type Job,
  type Kingdom,
  MAX_LEVEL,
  RECIPES,
  REALMS,
  RESOURCES,
  type Slot,
  attackOf,
  armyOf,
  buildingLevels,
  canPay,
  costOf,
  defenceOf,
  employed,
  maxDelve,
  maxHp,
  mineDepth,
  population,
  portalLevel,
  production,
  regnumPoints,
  soldierRoom,
  storeCap,
  wallOf,
  workshopLevel,
} from './rules';

// Regnum: the screen. The server keeps the kingdom; this shows it, ticks the resources up between visits, and sends
// what you do.

interface Player {
  id: string;
  name: string;
  kingdom?: string;
  banner?: string;
  power: number;
  alliance: string | null;
  shielded: boolean;
}
interface View {
  ready: boolean;
  signedIn?: boolean;
  me: { id: string; name: string };
  kingdom: Kingdom;
  power: number;
  camps: { id: string; name: string; icon: string; level: number; hp: number; atk: number; def: number; reward: Record<string, number>; drops: string[] }[];
  top: Player[];
  rivals: Player[];
  alliance: { id: string; name: string; banner: string; leader: string; treasury: number; boss: { hp: number; max: number; hitToday: boolean }; log: string[]; members: { profile_id: string; name: string; power: number }[] } | null;
  alliances: { id: string; name: string; banner: string; members: number }[];
}
type Tab = 'kingdom' | 'people' | 'backpack' | 'craft' | 'mines' | 'portals' | 'battles' | 'alliance' | 'rankings';
const TABS: { id: Tab; icon: string; name: string }[] = [
  { id: 'kingdom', icon: '🏰', name: 'Kingdom' },
  { id: 'people', icon: '👥', name: 'People' },
  { id: 'backpack', icon: '🎒', name: 'Backpack' },
  { id: 'craft', icon: '🔨', name: 'Craft' },
  { id: 'mines', icon: '⛏', name: 'Mines' },
  { id: 'portals', icon: '🌀', name: 'Portals' },
  { id: 'battles', icon: '⚔', name: 'Battles' },
  { id: 'alliance', icon: '🤝', name: 'Alliance' },
  { id: 'rankings', icon: '🏆', name: 'Rankings' },
];
const SLOTS: { id: Slot; name: string; icon: string }[] = [
  { id: 'weapon', name: 'Weapon', icon: '🗡' },
  { id: 'armor', name: 'Armour', icon: '🛡' },
  { id: 'tool', name: 'Tool', icon: '⛏' },
  { id: 'trinket', name: 'Trinket', icon: '💍' },
];
const fmt = (n: number) => (n >= 10000 ? `${(n / 1000).toFixed(1)}k` : Math.floor(n).toLocaleString());
const bagText = (bag: Record<string, number | undefined>) =>
  Object.entries(bag)
    .filter(([, n]) => n)
    .map(([r, n]) => `${RESOURCES.find((x) => x.id === r)?.icon ?? ''}${fmt(n!)}`)
    .join(' ');

export default function RegnumGame() {
  const [view, setView] = useState<View | null>(null);
  const [tab, setTab] = useState<Tab>('kingdom');
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [plot, setPlot] = useState<number | null>(null);
  const [fight, setFight] = useState<{ won: boolean; rounds: string[]; shown: number; title: string } | null>(null);
  const [now, setNow] = useState(Date.now());
  const [jobs, setJobs] = useState<Record<Job, number> | null>(null);
  const [rename, setRename] = useState('');
  const [aName, setAName] = useState('');
  const [aBanner, setABanner] = useState(ALLIANCE_BANNERS[0]);
  const [donation, setDonation] = useState(50);
  const loadedAt = useRef(Date.now());

  const load = useCallback(async () => {
    try {
      const r = await fetch('/api/regnum', { cache: 'no-store' });
      const d = await r.json();
      setView(d);
      loadedAt.current = Date.now();
      if (d.kingdom) setJobs(d.kingdom.jobs);
    } catch {
      setNote({ ok: false, text: 'No connection.' });
    }
  }, []);
  useEffect(() => {
    void load();
    const refresh = window.setInterval(() => !document.hidden && void load(), 60000);
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      window.clearInterval(refresh);
      window.clearInterval(tick);
    };
  }, [load]);
  // fights play out a round at a time
  useEffect(() => {
    if (!fight || fight.shown >= fight.rounds.length) return;
    const t = window.setTimeout(() => setFight((f) => (f ? { ...f, shown: f.shown + 1 } : f)), 260);
    return () => window.clearTimeout(t);
  }, [fight]);

  async function act(body: Record<string, unknown>, fightTitle?: string) {
    setBusy(true);
    try {
      const r = await fetch('/api/regnum', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return setNote({ ok: false, text: d.error ?? 'That didn’t work.' });
      setNote({ ok: true, text: `${d.message}${d.glory ? ` (+${d.glory} Glory)` : ''}` });
      if (d.kingdom) {
        setView(d);
        loadedAt.current = Date.now();
        setJobs(d.kingdom.jobs);
      }
      if (d.fight && fightTitle) setFight({ won: d.fight.won, rounds: d.fight.rounds, shown: 0, title: fightTitle });
    } catch {
      setNote({ ok: false, text: 'No connection.' });
    } finally {
      setBusy(false);
    }
  }

  if (!view) return <p>Opening the gates…</p>;
  if (!view.ready) return <p className="event-error">Regnum isn’t set up yet: the site owner has to run the new SQL.</p>;
  if (!view.signedIn && !view.kingdom) return <p>Sign in to found your kingdom.</p>;
  const k = view.kingdom;
  // resources keep growing on screen between visits
  const rate = production(k);
  const hours = Math.min(12, (now - loadedAt.current) / 3600_000);
  const cap = storeCap(k);
  const res = Object.fromEntries(RESOURCES.map((r) => [r.id, Math.max(0, Math.min(r.id === 'gems' || r.id === 'mana' ? cap / 4 : cap, k.res[r.id] + rate[r.id] * hours))])) as Record<string, number>;
  const picked = plot !== null ? k.land[plot] : null;
  const bagItems = Object.entries(k.bag).filter(([, n]) => n > 0);

  return (
    <div className="regnum">
      <header className="regnum-head">
        <div>
          <h2>
            {k.banner} {k.name}
          </h2>
          <small>
            ⚡ Power {view.power.toLocaleString()} · 🏅 Glory {k.glory.toLocaleString()} ({regnumPoints(k.glory)} division pts if earned this season) · ⚔ {k.wins} wins
          </small>
        </div>
        <div className="regnum-hp" title="Your health">
          <i style={{ width: `${(k.hp / maxHp(k)) * 100}%` }} />
          <span>
            ❤ {Math.round(k.hp)}/{maxHp(k)}
          </span>
        </div>
      </header>
      <div className="regnum-res">
        {RESOURCES.map((r) => (
          <span key={r.id} title={`${r.name}: ${rate[r.id] >= 0 ? '+' : ''}${rate[r.id].toFixed(1)} an hour (store holds ${fmt(r.id === 'gems' || r.id === 'mana' ? cap / 4 : cap)})`} className={rate[r.id] < 0 ? 'neg' : ''}>
            {r.icon} {fmt(res[r.id])} <small>{rate[r.id] >= 0 ? '+' : ''}{Math.round(rate[r.id])}/h</small>
          </span>
        ))}
      </div>
      <nav className="regnum-tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>
            {t.icon} {t.name}
          </button>
        ))}
      </nav>
      {note && <p className={note.ok ? 'event-ok' : 'event-error'}>{note.text}</p>}

      {fight && (
        <div className="regnum-fight" role="dialog" aria-label="Battle">
          <h3>{fight.title}</h3>
          <ol>
            {fight.rounds.slice(0, fight.shown).map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ol>
          {fight.shown >= fight.rounds.length && <p className={fight.won ? 'event-ok' : 'event-error'}>{fight.won ? '🏆 Victory!' : '💀 Defeat.'}</p>}
          <button className="ability-btn story-skip" onClick={() => setFight(null)}>
            Close
          </button>
        </div>
      )}

      {tab === 'kingdom' && (
        <div className="regnum-kingdom">
          <div className="regnum-land" role="grid" aria-label="Your land">
            {k.land.map((p, i) => (
              <button key={i} className={`regnum-plot${p ? ` b-${p.b}` : ''}${plot === i ? ' on' : ''}`} onClick={() => setPlot(i)} title={p ? `${BUILDING_BY_ID.get(p.b)!.name} (level ${p.lv})` : 'Empty land: tap to build'}>
                {p ? (
                  <>
                    <span>{BUILDING_BY_ID.get(p.b)!.icon}</span>
                    <small>{p.lv}</small>
                  </>
                ) : (
                  <span className="empty">＋</span>
                )}
              </button>
            ))}
          </div>
          <div className="regnum-panel">
            {plot === null && (
              <>
                <h3>Your land</h3>
                <p>Tap a plot to build on it, or a building to upgrade it. People live in houses ({population(k)} now) and work the farms, camps, quarries, mines, markets, workshop and tower. Everyone eats {''}food, so keep your farms going.</p>
                <p className="gacha-fine">Rename: </p>
                <p>
                  <input value={rename} onChange={(e) => setRename(e.target.value)} maxLength={30} placeholder={k.name} aria-label="Kingdom name" />{' '}
                  <button className="ability-btn story-skip" disabled={busy || !rename.trim()} onClick={() => act({ action: 'name', name: rename, banner: k.banner })}>
                    Rename
                  </button>
                </p>
                <div className="regnum-banners">
                  {ALLIANCE_BANNERS.map((b) => (
                    <button key={b} className={k.banner === b ? 'on' : ''} onClick={() => act({ action: 'name', name: k.name, banner: b })} aria-label={`Banner ${b}`}>
                      {b}
                    </button>
                  ))}
                </div>
                <h3>Lately</h3>
                <ul className="regnum-log">
                  {k.log.map((l, i) => (
                    <li key={i}>{l}</li>
                  ))}
                </ul>
              </>
            )}
            {plot !== null && !picked && (
              <>
                <h3>Build here</h3>
                <div className="regnum-cards">
                  {BUILDINGS.map((b) => {
                    const cost = costOf(b, 1);
                    const have = k.land.filter((p) => p?.b === b.id).length;
                    return (
                      <button key={b.id} className="regnum-card" disabled={busy || have >= b.max || !canPay(k, cost)} onClick={() => act({ action: 'build', plot, building: b.id as BuildingId })}>
                        <b>
                          {b.icon} {b.name}
                        </b>
                        <small>{b.blurb}</small>
                        <small>
                          {bagText(cost)} · {have}/{b.max}
                        </small>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
            {plot !== null && picked && (
              <>
                {(() => {
                  const def = BUILDING_BY_ID.get(picked.b)!;
                  const next = costOf(def, picked.lv + 1);
                  return (
                    <>
                      <h3>
                        {def.icon} {def.name}: level {picked.lv}
                      </h3>
                      <p>{def.blurb}</p>
                      {def.makes && def.job && (
                        <p className="gacha-fine">
                          Makes about {Math.round((def.rate ?? 0) * picked.lv)} {RESOURCES.find((r) => r.id === def.makes)?.icon} an hour with {picked.lv} {JOBS.find((j) => j.id === def.job)?.name.toLowerCase()} working it.
                        </p>
                      )}
                      {picked.lv < MAX_LEVEL ? (
                        <button className="ability-btn" disabled={busy || !canPay(k, next)} onClick={() => act({ action: 'upgrade', plot })}>
                          ⬆ Upgrade to level {picked.lv + 1} ({bagText(next)})
                        </button>
                      ) : (
                        <b>Fully upgraded.</b>
                      )}{' '}
                      <button className="ability-btn story-skip" disabled={busy} onClick={() => window.confirm(`Tear down your ${def.name}? You won’t get anything back.`) && act({ action: 'demolish', plot })}>
                        🗑 Tear down
                      </button>
                    </>
                  );
                })()}
              </>
            )}
            {plot !== null && (
              <p>
                <button className="ability-btn story-skip" onClick={() => setPlot(null)}>
                  ← Back
                </button>
              </p>
            )}
          </div>
        </div>
      )}

      {tab === 'people' && jobs && (
        <section>
          <h3>
            Your people: {employed({ ...k, jobs })}/{population(k)} working
          </h3>
          <p className="gacha-fine">Build houses for more people. Each building needs one worker per level to work at full speed. Every person eats {''}1.5 food an hour.</p>
          <div className="regnum-jobs">
            {JOBS.map((j) => (
              <div key={j.id}>
                <b>
                  {j.icon} {j.name}: {jobs[j.id]}
                </b>
                <small>
                  {j.blurb}
                  {j.id === 'soldier' ? ` (barracks hold ${soldierRoom(k)})` : ''}
                </small>
                <span>
                  <button onClick={() => setJobs({ ...jobs, [j.id]: Math.max(0, jobs[j.id] - 1) })} aria-label={`Fewer ${j.name}`}>
                    −
                  </button>
                  <button onClick={() => setJobs({ ...jobs, [j.id]: jobs[j.id] + 1 })} disabled={employed({ ...k, jobs }) >= population(k)} aria-label={`More ${j.name}`}>
                    +
                  </button>
                </span>
              </div>
            ))}
          </div>
          <p>
            <button className="ability-btn" disabled={busy} onClick={() => act({ action: 'assign', jobs })}>
              Give out the jobs
            </button>
          </p>
        </section>
      )}

      {tab === 'backpack' && (
        <section>
          <h3>Equipped</h3>
          <div className="regnum-slots">
            {SLOTS.map((s) => {
              const item = k.gear[s.id] ? ITEM_BY_ID.get(k.gear[s.id]!) : null;
              return (
                <div key={s.id}>
                  <small>
                    {s.icon} {s.name}
                  </small>
                  <b>{item ? `${item.icon} ${item.name}` : '—'}</b>
                  {item && (
                    <button className="world-chat-del" onClick={() => act({ action: 'equip', id: null, slot: s.id })} aria-label={`Take off ${item.name}`}>
                      ✕
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          <p className="gacha-fine">
            ⚔ Attack {attackOf(k)} · 🛡 Defence {defenceOf(k)} · 🪖 Army {armyOf(k)} · 🧱 Walls {wallOf(k)}
          </p>
          <h3>
            🎒 Backpack ({bagItems.length}/{BACKPACK_SLOTS})
          </h3>
          <div className="regnum-bag">
            {bagItems.map(([id, n]) => {
              const item = ITEM_BY_ID.get(id);
              if (!item) return null;
              const slot = (['weapon', 'armor', 'tool', 'trinket'] as Slot[]).find((s) => s === item.kind);
              return (
                <div key={id} className="regnum-item" title={item.blurb}>
                  <span>{item.icon}</span>
                  <b>{item.name}</b>
                  <small>
                    ×{n}
                    {item.atk ? ` · ⚔${item.atk}` : ''}
                    {item.def ? ` · 🛡${item.def}` : ''}
                    {item.hp ? ` · ❤${item.hp}` : ''}
                  </small>
                  {slot && k.gear[slot] !== id && (
                    <button className="ability-btn story-skip" disabled={busy} onClick={() => act({ action: 'equip', id, slot })}>
                      Equip
                    </button>
                  )}
                  {(item.kind === 'food' || item.kind === 'potion') && (
                    <button className="ability-btn story-skip" disabled={busy || k.hp >= maxHp(k)} onClick={() => act({ action: 'eat', id })}>
                      Use
                    </button>
                  )}
                </div>
              );
            })}
            {bagItems.length === 0 && <p>Empty. Craft things, fight, delve and explore to fill it.</p>}
          </div>
        </section>
      )}

      {tab === 'craft' && (
        <section>
          <h3>Workshop (level {workshopLevel(k) || 'none yet'}) · {k.jobs.crafter} crafters</h3>
          {workshopLevel(k) === 0 && <p>Build a workshop and put people to work as crafters.</p>}
          <div className="regnum-cards">
            {RECIPES.map((r) => {
              const item = ITEM_BY_ID.get(r.id)!;
              const ok = workshopLevel(k) >= r.workshop && k.jobs.crafter > 0 && canPay(k, r.needs) && Object.entries(r.items ?? {}).every(([it, c]) => (k.bag[it] ?? 0) >= c);
              return (
                <div key={r.id} className={`regnum-card${workshopLevel(k) < r.workshop ? ' locked' : ''}`}>
                  <b>
                    {item.icon} {item.name}
                    {r.makes ? ` ×${r.makes}` : ''}
                  </b>
                  <small>{item.blurb}</small>
                  <small>
                    {bagText(r.needs)} {Object.entries(r.items ?? {}).map(([it, c]) => `${ITEM_BY_ID.get(it)?.icon}${c}`).join(' ')} · workshop {r.workshop}
                  </small>
                  <button className="ability-btn story-skip" disabled={busy || !ok} onClick={() => act({ action: 'craft', id: r.id })}>
                    Make
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {tab === 'mines' && (
        <section>
          <h3>⛏ The mines</h3>
          <p>
            Your mine goes down to depth {mineDepth(k)}; your pickaxe lets you reach depth {maxDelve(k)}. Each trip takes 🌾{DELVE_FOOD}. Deeper means more ore and gems, mithril from depth 6, dragon scales from depth 9, and tougher cave monsters. Deepest so far: {k.bestDepth}.
          </p>
          <div className="regnum-depths">
            {Array.from({ length: 10 }, (_, i) => i + 1).map((d) => (
              <button key={d} className="ability-btn" disabled={busy || d > maxDelve(k)} onClick={() => act({ action: 'delve', depth: d }, `⛏ Depth ${d}`)}>
                Depth {d}
              </button>
            ))}
          </div>
        </section>
      )}

      {tab === 'portals' && (
        <section>
          <h3>🌀 Portal gate (level {portalLevel(k) || 'none yet'})</h3>
          <p className="gacha-fine">Craft a key in the workshop, then step through. Three waves of the realm’s creatures, a boss at the end, and rare materials for the best weapons and armour.</p>
          <div className="regnum-cards">
            {REALMS.map((r) => (
              <div key={r.id} className="regnum-card">
                <b>
                  {r.icon} {r.name} {k.realms.includes(r.id) ? '✔' : ''}
                </b>
                <small>
                  {r.waves.map((w) => `${w.icon} ${w.name}`).join(' → ')}
                </small>
                <small>
                  Needs portal level {r.portal} and a {ITEM_BY_ID.get(r.key)!.name} (you have {k.bag[r.key] ?? 0}). Loot: {ITEM_BY_ID.get(r.material)!.icon} {ITEM_BY_ID.get(r.material)!.name}, mana, gold.
                </small>
                <button className="ability-btn" disabled={busy || portalLevel(k) < r.portal || !(k.bag[r.key] > 0)} onClick={() => act({ action: 'realm', id: r.id }, `${r.icon} ${r.name}`)}>
                  Enter
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'battles' && (
        <section>
          <h3>⚔ Camps (new ones every day)</h3>
          <div className="regnum-cards">
            {view.camps.map((c) => (
              <div key={c.id} className="regnum-card">
                <b>
                  {c.icon} {c.name} <small>Lv {c.level}</small>
                </b>
                <small>
                  ❤{c.hp} ⚔{c.atk} 🛡{c.def}
                </small>
                <small>
                  Win: {bagText(c.reward)} and maybe {c.drops.map((d) => ITEM_BY_ID.get(d)?.icon).join(' ')}
                </small>
                <button className="ability-btn" disabled={busy} onClick={() => act({ action: 'camp', id: c.id }, `${c.icon} ${c.name}`)}>
                  Attack
                </button>
              </div>
            ))}
          </div>
          <h3>Raid a rival ({Math.max(0, ATTACKS_PER_DAY - (k.attacksDay === Math.floor(now / 86400000) ? k.attacksToday : 0))} raids left today)</h3>
          <p className="gacha-fine">Your attack and army against their walls, army and gear. A good raid takes 12% of their resources. Raiding drops your own shield, and the kingdom you raid gets a shield for 4 hours.</p>
          <ul className="regnum-list">
            {view.rivals.map((p) => (
              <li key={p.id}>
                {p.banner} <b>{p.kingdom}</b> <small>({p.name}, ⚡{p.power})</small>{' '}
                <button className="ability-btn story-skip" disabled={busy || p.shielded} onClick={() => act({ action: 'raid', target: p.id })}>
                  {p.shielded ? '🛡 Shielded' : '⚔ Raid'}
                </button>
              </li>
            ))}
            {view.rivals.length === 0 && <li>No rivals near your strength yet.</li>}
          </ul>
          {k.shieldUntil > now && <p className="gacha-fine">🛡 Your shield lasts {Math.ceil((k.shieldUntil - now) / 3600_000)} more hours.</p>}
        </section>
      )}

      {tab === 'alliance' && (
        <section>
          {view.alliance ? (
            <>
              <h3>
                {view.alliance.banner} {view.alliance.name}
              </h3>
              <p>
                🪙 Treasury {view.alliance.treasury.toLocaleString()} ·{' '}
                <input type="number" min={1} value={donation} onChange={(e) => setDonation(Number(e.target.value))} style={{ width: '6rem' }} aria-label="Gold to give" />{' '}
                <button className="ability-btn story-skip" disabled={busy} onClick={() => act({ action: 'donate', gold: donation })}>
                  Give gold
                </button>
              </p>
              <h4>🐲 This week’s alliance boss</h4>
              <div className="regnum-hp">
                <i style={{ width: `${(view.alliance.boss.hp / view.alliance.boss.max) * 100}%`, background: '#ef4444' }} />
                <span>
                  {view.alliance.boss.hp.toLocaleString()} / {view.alliance.boss.max.toLocaleString()}
                </span>
              </div>
              <p>
                <button className="ability-btn" disabled={busy || view.alliance.boss.hitToday || view.alliance.boss.hp <= 0} onClick={() => act({ action: 'boss' })}>
                  {view.alliance.boss.hp <= 0 ? 'Beaten this week!' : view.alliance.boss.hitToday ? 'You fought it today' : '⚔ Fight it (once a day)'}
                </button>
              </p>
              <h4>Members</h4>
              <ul className="regnum-list">
                {view.alliance.members.map((m) => (
                  <li key={m.profile_id}>
                    {m.profile_id === view.alliance!.leader ? '👑 ' : ''}
                    <b>{m.name}</b> <small>⚡{m.power}</small>
                  </li>
                ))}
              </ul>
              <ul className="regnum-log">
                {view.alliance.log.map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
              <button className="ability-btn story-skip" disabled={busy} onClick={() => window.confirm('Leave your alliance?') && act({ action: 'allianceLeave' })}>
                Leave the alliance
              </button>
            </>
          ) : (
            <>
              <h3>Join an alliance</h3>
              <ul className="regnum-list">
                {view.alliances.map((a) => (
                  <li key={a.id}>
                    {a.banner} <b>{a.name}</b> <small>({a.members} members)</small>{' '}
                    <button className="ability-btn story-skip" disabled={busy} onClick={() => act({ action: 'allianceJoin', id: a.id })}>
                      Join
                    </button>
                  </li>
                ))}
                {view.alliances.length === 0 && <li>No alliances yet. Found the first!</li>}
              </ul>
              <h3>…or found one (🪙{ALLIANCE_COST.gold})</h3>
              <p>
                <input value={aName} onChange={(e) => setAName(e.target.value)} maxLength={24} placeholder="Alliance name" aria-label="Alliance name" />
              </p>
              <div className="regnum-banners">
                {ALLIANCE_BANNERS.map((b) => (
                  <button key={b} className={aBanner === b ? 'on' : ''} onClick={() => setABanner(b)} aria-label={`Banner ${b}`}>
                    {b}
                  </button>
                ))}
              </div>
              <button className="ability-btn" disabled={busy || aName.trim().length < 3} onClick={() => act({ action: 'allianceCreate', name: aName, banner: aBanner })}>
                Found the alliance
              </button>
            </>
          )}
        </section>
      )}

      {tab === 'rankings' && (
        <section>
          <h3>🏆 The strongest kingdoms</h3>
          <ol className="regnum-list">
            {view.top.map((p) => (
              <li key={p.id} className={p.id === view.me.id ? 'mine' : ''}>
                {p.banner} <b>{p.kingdom}</b> <small>({p.name})</small> ⚡{p.power.toLocaleString()}
              </li>
            ))}
          </ol>
          <p className="gacha-fine">
            Glory from building, fighting, delving, portals and alliance bosses counts in the <Link href="/league">divisions</Link>.
          </p>
        </section>
      )}
      <p className="gacha-fine">
        {ITEMS.length} kinds of things to carry · {RECIPES.length} recipes · {BUILDINGS.length} buildings · houses: {buildingLevels(k, 'house')} levels
      </p>
    </div>
  );
}
