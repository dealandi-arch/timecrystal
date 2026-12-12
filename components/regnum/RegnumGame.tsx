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
  ITEM_BY_ID,
  JOBS,
  type Job,
  type Kingdom,
  LAND,
  MAX_LEVEL,
  RECIPES,
  REALMS,
  RESOURCES,
  type Res,
  type Slot,
  armyOf,
  attackOf,
  canPay,
  costOf,
  defenceOf,
  employed,
  hireCost,
  housing,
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
import { BuildingArt, MAP, MapBackdrop, ResArt, drawingOf, roman } from './art';

// Regnum: one page, like an old map spread out on a table. Your land is in the middle; tap a parcel to build on it,
// right there on the map. Everything else in your kingdom is laid out around it, on the same page.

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
  camps: { id: string; name: string; icon: string; level: number; hp: number; atk: number; def: number; reward: Partial<Record<Res, number>>; drops: string[] }[];
  top: Player[];
  rivals: Player[];
  alliance: { id: string; name: string; banner: string; leader: string; treasury: number; boss: { hp: number; max: number; hitToday: boolean }; log: string[]; members: { profile_id: string; name: string; power: number }[] } | null;
  alliances: { id: string; name: string; banner: string; members: number }[];
}
const SLOTS: { id: Slot; name: string }[] = [
  { id: 'weapon', name: 'Weapon' },
  { id: 'armor', name: 'Armour' },
  { id: 'tool', name: 'Tool' },
  { id: 'trinket', name: 'Trinket' },
];
const fmt = (n: number) => (n >= 10000 ? `${(n / 1000).toFixed(1)}k` : Math.floor(n).toLocaleString());
// costs and rewards, written with the inked resource drawings
function Cost({ bag }: { bag: Partial<Record<string, number>> }) {
  const parts = Object.entries(bag).filter(([, n]) => n);
  return (
    <span className="regnum-cost">
      {parts.map(([r, n]) => (
        <span key={r}>
          <ResArt id={r as Res} size={15} />
          {fmt(n!)}
        </span>
      ))}
    </span>
  );
}
// where each parcel sits on the map: a little uneven, like land drawn by hand
const plotAt = (i: number) => {
  const c = i % 6;
  const r = Math.floor(i / 6);
  const wobble = ((i * 37) % 7) - 3;
  return { x: MAP.x0 + c * MAP.cell + wobble, y: MAP.y0 + r * MAP.cell + (((i * 53) % 5) - 2), tilt: ((i * 29) % 5) - 2 };
};

export default function RegnumGame() {
  const [view, setView] = useState<View | null>(null);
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
      return true;
    } catch {
      setNote({ ok: false, text: 'No connection.' });
    } finally {
      setBusy(false);
    }
  }

  if (!view) return <p className="regnum-loading">Unrolling the map…</p>;
  if (!view.ready) return <p className="event-error">Regnum isn’t set up yet: the site owner has to run the new SQL.</p>;
  if (!view.kingdom) return <p className="regnum-loading">Sign in to found your kingdom.</p>;
  const k = view.kingdom;
  const rate = production(k);
  const hours = Math.min(12, (now - loadedAt.current) / 3600_000);
  const cap = storeCap(k);
  const res = Object.fromEntries(RESOURCES.map((r) => [r.id, Math.max(0, r.id === 'crowns' ? k.res[r.id] + rate[r.id] * hours : Math.min(r.id === 'gems' || r.id === 'mana' ? cap / 4 : cap, k.res[r.id] + rate[r.id] * hours))])) as Record<Res, number>;
  const picked = plot !== null ? k.land[plot] : null;
  const bagItems = Object.entries(k.bag).filter(([, n]) => n > 0);
  const nextHire = hireCost(k.citizens);
  const raidsLeft = Math.max(0, ATTACKS_PER_DAY - (k.attacksDay === Math.floor(now / 86400000) ? k.attacksToday : 0));
  const at = plot !== null ? plotAt(plot) : null;

  return (
    <div className="regnum">
      {/* the ledger along the top: health, power and stores */}
      <div className="regnum-ledger">
        <span title="Your health">
          ❤ {Math.round(k.hp)}/{maxHp(k)}
        </span>
        <span title="Power">⚔ {view.power.toLocaleString()}</span>
        <span title={`Glory: every Glory you earn this season is a division point (all-time ${regnumPoints(k.glory)})`}>✶ {k.glory.toLocaleString()} Glory</span>
        {RESOURCES.map((r) => (
          <span key={r.id} title={`${r.name}: ${rate[r.id] >= 0 ? '+' : ''}${rate[r.id].toFixed(1)} an hour`} className={rate[r.id] < 0 ? 'neg' : ''}>
            <ResArt id={r.id} />
            {fmt(res[r.id])}
            <small>
              {rate[r.id] >= 0 ? '+' : ''}
              {rate[r.id] >= 10 || rate[r.id] <= -10 ? Math.round(rate[r.id]) : rate[r.id].toFixed(1)}
            </small>
          </span>
        ))}
      </div>
      {note && <p className={`regnum-note ${note.ok ? 'ok' : 'err'}`}>{note.text}</p>}

      <div className="regnum-layout">
        {/* ----- the map ----- */}
        <div className="regnum-mapwrap">
          <svg className="regnum-map" viewBox={`0 0 ${MAP.w} ${MAP.h}`} role="img" aria-label={`Map of ${k.name}`}>
            <MapBackdrop name={k.name} banner={k.banner} />
            {Array.from({ length: LAND }, (_, i) => {
              const p = k.land[i];
              const pos = plotAt(i);
              return (
                <g key={i} transform={`translate(${pos.x} ${pos.y}) rotate(${pos.tilt} 30 30)`} className={`regnum-parcel${plot === i ? ' on' : ''}`} onClick={() => setPlot(plot === i ? null : i)} role="button" aria-label={p ? `${BUILDING_BY_ID.get(p.b)!.name}, level ${p.lv}` : 'Empty land'}>
                  <rect x="3" y="3" width="54" height="54" rx="6" className="regnum-parcel-ground" />
                  <svg x="7" y="4" width="46" height="46" viewBox="0 0 64 64">
                    {drawingOf(p ? p.b : 'empty')}
                  </svg>
                  {p && (
                    <text x="30" y="55" textAnchor="middle" className="regnum-roman">
                      {roman(p.lv)}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
          {/* the menu for a parcel, on the map itself */}
          {plot !== null && at && (
            <div className="regnum-popover" style={{ left: `${((at.x + 30) / MAP.w) * 100}%`, top: `${((at.y + 64) / MAP.h) * 100}%` }}>
              <button className="regnum-x" onClick={() => setPlot(null)} aria-label="Close">
                ✕
              </button>
              {!picked ? (
                <>
                  <h4>Build here</h4>
                  <div className="regnum-buildlist">
                    {BUILDINGS.map((b) => {
                      const cost = costOf(b, 1);
                      const have = k.land.filter((x) => x?.b === b.id).length;
                      return (
                        <button key={b.id} disabled={busy || have >= b.max || !canPay(k, cost)} onClick={() => act({ action: 'build', plot, building: b.id as BuildingId })} title={b.blurb}>
                          <BuildingArt id={b.id} size={34} />
                          <span>
                            <b>{b.name}</b>
                            <Cost bag={cost} />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                (() => {
                  const def = BUILDING_BY_ID.get(picked.b)!;
                  const next = costOf(def, picked.lv + 1);
                  return (
                    <>
                      <h4>
                        {def.name}, {roman(picked.lv)}
                      </h4>
                      <p>{def.blurb}</p>
                      {def.makes && def.job && (
                        <p className="regnum-fine">
                          About {Math.round((def.rate ?? 0) * picked.lv)} <ResArt id={def.makes} size={14} /> an hour with {picked.lv} {JOBS.find((j) => j.id === def.job)?.name.toLowerCase()}.
                        </p>
                      )}
                      {picked.lv < MAX_LEVEL ? (
                        <button className="regnum-btn" disabled={busy || !canPay(k, next)} onClick={() => act({ action: 'upgrade', plot })}>
                          Raise to {roman(picked.lv + 1)} · <Cost bag={next} />
                        </button>
                      ) : (
                        <p>Built as grand as it gets.</p>
                      )}
                      <button className="regnum-btn quiet" disabled={busy} onClick={() => window.confirm(`Tear down your ${def.name}? You won’t get anything back.`) && act({ action: 'demolish', plot })}>
                        Tear down
                      </button>
                    </>
                  );
                })()
              )}
            </div>
          )}
        </div>

        {/* ----- everything else, on the same page ----- */}
        <div className="regnum-sheets">
          <section className="regnum-sheet">
            <h3>The People</h3>
            <p>
              {population(k)} people live here · room for {housing(k)} · {employed(k)} at work
            </p>
            <p>
              <button className="regnum-btn" disabled={busy || k.citizens >= housing(k) || res.crowns < nextHire} onClick={() => act({ action: 'hire', count: 1 })}>
                Hire someone · <ResArt id="crowns" size={15} />
                {nextHire}
              </button>{' '}
              {k.citizens >= housing(k) && <small className="regnum-fine">Build or raise houses to make room.</small>}
            </p>
            {jobs && (
              <div className="regnum-jobs">
                {JOBS.map((j) => (
                  <div key={j.id} title={j.blurb}>
                    <span>{j.name}</span>
                    <button onClick={() => setJobs({ ...jobs, [j.id]: Math.max(0, jobs[j.id] - 1) })} aria-label={`Fewer ${j.name}`}>
                      −
                    </button>
                    <b>{jobs[j.id]}</b>
                    <button onClick={() => setJobs({ ...jobs, [j.id]: jobs[j.id] + 1 })} disabled={Object.values(jobs).reduce((a, b) => a + b, 0) >= population(k) || (j.id === 'soldier' && jobs.soldier >= soldierRoom(k))} aria-label={`More ${j.name}`}>
                      +
                    </button>
                  </div>
                ))}
              </div>
            )}
            <button className="regnum-btn" disabled={busy} onClick={() => act({ action: 'assign', jobs })}>
              Give out the work
            </button>
            <p className="regnum-fine">Each building needs one worker per level. Everyone eats 1.5 grain an hour. Soldiers need room in the barracks ({soldierRoom(k)}).</p>
          </section>

          <section className="regnum-sheet">
            <h3>The Chronicle</h3>
            <ul className="regnum-chronicle">
              {k.log.slice(0, 8).map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
            <p>
              <input value={rename} onChange={(e) => setRename(e.target.value)} maxLength={30} placeholder="Rename your kingdom" aria-label="Kingdom name" />{' '}
              <button className="regnum-btn quiet" disabled={busy || !rename.trim()} onClick={() => act({ action: 'name', name: rename, banner: k.banner })}>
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
          </section>

          <section className="regnum-sheet">
            <h3>Pack &amp; Arms</h3>
            <div className="regnum-gear">
              {SLOTS.map((s) => {
                const item = k.gear[s.id] ? ITEM_BY_ID.get(k.gear[s.id]!) : null;
                return (
                  <div key={s.id}>
                    <small>{s.name}</small>
                    <b>
                      {item ? (
                        <>
                          <span className="regnum-relic">{item.icon}</span> {item.name}
                        </>
                      ) : (
                        '—'
                      )}
                    </b>
                    {item && (
                      <button className="regnum-x" onClick={() => act({ action: 'equip', id: null, slot: s.id })} aria-label={`Take off ${item.name}`}>
                        ✕
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="regnum-fine">
              Attack {attackOf(k)} · Defence {defenceOf(k)} · Army {armyOf(k)} · Walls {wallOf(k)} · Backpack {bagItems.length}/{BACKPACK_SLOTS}
            </p>
            <div className="regnum-pack">
              {bagItems.map(([id, n]) => {
                const item = ITEM_BY_ID.get(id);
                if (!item) return null;
                const slot = (['weapon', 'armor', 'tool', 'trinket'] as Slot[]).find((s) => s === item.kind);
                const usable = item.kind === 'food' || item.kind === 'potion';
                return (
                  <button
                    key={id}
                    className={`regnum-thing${slot && k.gear[slot] === id ? ' worn' : ''}`}
                    title={`${item.name}: ${item.blurb}${slot ? ' (tap to equip)' : usable ? ' (tap to use)' : ''}`}
                    disabled={busy || (!slot && !usable) || (slot !== undefined && k.gear[slot] === id)}
                    onClick={() => (slot ? act({ action: 'equip', id, slot }) : act({ action: 'eat', id }))}
                  >
                    <span className="regnum-relic">{item.icon}</span>
                    <small>{n}</small>
                  </button>
                );
              })}
              {bagItems.length === 0 && <p className="regnum-fine">Empty. Craft, fight, delve and explore to fill it.</p>}
            </div>
          </section>

          <section className="regnum-sheet">
            <h3>The Workshop {workshopLevel(k) ? roman(workshopLevel(k)) : ''}</h3>
            {workshopLevel(k) === 0 ? (
              <p className="regnum-fine">Build a workshop on your land and set people to work as crafters.</p>
            ) : (
              <div className="regnum-recipes">
                {RECIPES.filter((r) => r.workshop <= workshopLevel(k) + 1).map((r) => {
                  const item = ITEM_BY_ID.get(r.id)!;
                  const ok = workshopLevel(k) >= r.workshop && k.jobs.crafter > 0 && canPay(k, r.needs) && Object.entries(r.items ?? {}).every(([it, c]) => (k.bag[it] ?? 0) >= c);
                  return (
                    <button key={r.id} disabled={busy || !ok} onClick={() => act({ action: 'craft', id: r.id })} title={item.blurb}>
                      <span className="regnum-relic">{item.icon}</span>
                      <span>
                        <b>
                          {item.name}
                          {r.makes ? ` ×${r.makes}` : ''}
                        </b>
                        <span className="regnum-cost">
                          <Cost bag={r.needs} />
                          {Object.entries(r.items ?? {}).map(([it, c]) => (
                            <span key={it}>
                              <span className="regnum-relic small">{ITEM_BY_ID.get(it)?.icon}</span>
                              {c}
                            </span>
                          ))}
                          {r.workshop > workshopLevel(k) && <span>· workshop {roman(r.workshop)}</span>}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          <section className="regnum-sheet">
            <h3>Mines &amp; Portals</h3>
            <p className="regnum-fine">
              Your mine reaches depth {mineDepth(k)}, your pickaxe depth {maxDelve(k)}. Each delve costs {DELVE_FOOD} grain. Deepest: {k.bestDepth}.
            </p>
            <div className="regnum-depths">
              {Array.from({ length: 10 }, (_, i) => i + 1).map((d) => (
                <button key={d} disabled={busy || d > maxDelve(k)} onClick={() => act({ action: 'delve', depth: d }, `Depth ${roman(d)}`)}>
                  {roman(d)}
                </button>
              ))}
            </div>
            <div className="regnum-realms">
              {REALMS.map((r) => (
                <div key={r.id}>
                  <b>
                    {r.name} {k.realms.includes(r.id) ? '✓' : ''}
                  </b>
                  <small>
                    Gate {roman(r.portal)} · key: {ITEM_BY_ID.get(r.key)!.name} ({k.bag[r.key] ?? 0}) · {r.waves.map((w) => w.name).join(', ')}
                  </small>
                  <button className="regnum-btn" disabled={busy || portalLevel(k) < r.portal || !(k.bag[r.key] > 0)} onClick={() => act({ action: 'realm', id: r.id }, r.name)}>
                    Step through
                  </button>
                </div>
              ))}
            </div>
          </section>

          <section className="regnum-sheet">
            <h3>Battles</h3>
            <div className="regnum-camps">
              {view.camps.map((c) => (
                <div key={c.id}>
                  <b>
                    {c.name} <small>{roman(c.level)}</small>
                  </b>
                  <small>
                    ❤{c.hp} ⚔{c.atk} 🛡{c.def} · win <Cost bag={c.reward} />
                  </small>
                  <button className="regnum-btn" disabled={busy} onClick={() => act({ action: 'camp', id: c.id }, c.name)}>
                    Attack
                  </button>
                </div>
              ))}
            </div>
            <h4>Rival kingdoms ({raidsLeft} raids left today)</h4>
            <ul className="regnum-rolls">
              {view.rivals.map((p) => (
                <li key={p.id}>
                  {p.banner} <b>{p.kingdom}</b> <small>{p.name} · ⚔{p.power}</small>
                  <button className="regnum-btn quiet" disabled={busy || p.shielded || raidsLeft <= 0} onClick={() => act({ action: 'raid', target: p.id })}>
                    {p.shielded ? 'Shielded' : 'Raid'}
                  </button>
                </li>
              ))}
              {view.rivals.length === 0 && <li className="regnum-fine">No rivals near your strength yet.</li>}
            </ul>
            {k.shieldUntil > now && <p className="regnum-fine">Your shield holds for {Math.ceil((k.shieldUntil - now) / 3600_000)} more hours.</p>}
          </section>

          <section className="regnum-sheet">
            <h3>The Alliance</h3>
            {view.alliance ? (
              <>
                <p>
                  {view.alliance.banner} <b>{view.alliance.name}</b> · treasury 🪙{view.alliance.treasury.toLocaleString()}
                </p>
                <p>
                  <input type="number" min={1} value={donation} onChange={(e) => setDonation(Number(e.target.value))} style={{ width: '6rem' }} aria-label="Gold to give" />{' '}
                  <button className="regnum-btn quiet" disabled={busy} onClick={() => act({ action: 'donate', gold: donation })}>
                    Give gold
                  </button>
                </p>
                <p className="regnum-fine">This week’s beast</p>
                <div className="regnum-bar">
                  <i style={{ width: `${(view.alliance.boss.hp / view.alliance.boss.max) * 100}%` }} />
                  <span>
                    {view.alliance.boss.hp.toLocaleString()} / {view.alliance.boss.max.toLocaleString()}
                  </span>
                </div>
                <button className="regnum-btn" disabled={busy || view.alliance.boss.hitToday || view.alliance.boss.hp <= 0} onClick={() => act({ action: 'boss' })}>
                  {view.alliance.boss.hp <= 0 ? 'Slain this week' : view.alliance.boss.hitToday ? 'You fought it today' : 'Fight it (once a day)'}
                </button>
                <ul className="regnum-rolls">
                  {view.alliance.members.map((m) => (
                    <li key={m.profile_id}>
                      {m.profile_id === view.alliance!.leader ? '♛ ' : ''}
                      <b>{m.name}</b> <small>⚔{m.power}</small>
                    </li>
                  ))}
                </ul>
                <ul className="regnum-chronicle">
                  {view.alliance.log.slice(0, 6).map((l, i) => (
                    <li key={i}>{l}</li>
                  ))}
                </ul>
                <button className="regnum-btn quiet" disabled={busy} onClick={() => window.confirm('Leave your alliance?') && act({ action: 'allianceLeave' })}>
                  Leave the alliance
                </button>
              </>
            ) : (
              <>
                <ul className="regnum-rolls">
                  {view.alliances.map((a) => (
                    <li key={a.id}>
                      {a.banner} <b>{a.name}</b> <small>{a.members} members</small>
                      <button className="regnum-btn quiet" disabled={busy} onClick={() => act({ action: 'allianceJoin', id: a.id })}>
                        Join
                      </button>
                    </li>
                  ))}
                  {view.alliances.length === 0 && <li className="regnum-fine">No alliances yet. Found the first!</li>}
                </ul>
                <p>
                  <input value={aName} onChange={(e) => setAName(e.target.value)} maxLength={24} placeholder="Name of a new alliance" aria-label="Alliance name" />
                </p>
                <div className="regnum-banners">
                  {ALLIANCE_BANNERS.map((b) => (
                    <button key={b} className={aBanner === b ? 'on' : ''} onClick={() => setABanner(b)} aria-label={`Banner ${b}`}>
                      {b}
                    </button>
                  ))}
                </div>
                <button className="regnum-btn" disabled={busy || aName.trim().length < 3} onClick={() => act({ action: 'allianceCreate', name: aName, banner: aBanner })}>
                  Found it · 🪙{ALLIANCE_COST.gold}
                </button>
              </>
            )}
          </section>

          <section className="regnum-sheet">
            <h3>The Great Houses</h3>
            <ol className="regnum-rolls">
              {view.top.map((p) => (
                <li key={p.id} className={p.id === view.me.id ? 'mine' : ''}>
                  {p.banner} <b>{p.kingdom}</b> <small>{p.name} · ⚔{p.power.toLocaleString()}</small>
                </li>
              ))}
            </ol>
            <p className="regnum-fine">
              Glory counts in the <Link href="/league">divisions</Link>: every 25 Glory this season is a point.
            </p>
          </section>
        </div>
      </div>

      {fight && (
        <div className="regnum-fight" role="dialog" aria-label="Battle">
          <h3>{fight.title}</h3>
          <ol>
            {fight.rounds.slice(0, fight.shown).map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ol>
          {fight.shown >= fight.rounds.length && <p className={`regnum-note ${fight.won ? 'ok' : 'err'}`}>{fight.won ? 'Victory!' : 'Defeat.'}</p>}
          <button className="regnum-btn quiet" onClick={() => setFight(null)}>
            Close
          </button>
        </div>
      )}
    </div>
  );
}
