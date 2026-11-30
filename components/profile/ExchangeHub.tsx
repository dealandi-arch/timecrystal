'use client';

import { useEffect, useState } from 'react';
import { CURRENCY_INFO, type Currency, EXCHANGES, MAX_MAROMONO_FROM_EXCHANGE_PER_DAY } from '../kdv/economy';
import { useProfile } from './ProfileContext';
import { useCollection } from './CollectionContext';

interface View {
  balances: Record<Currency, number>;
  earned: number;
  leftToday: number;
  message?: string;
}

export default function ExchangeHub() {
  const { profile, loading } = useProfile();
  const { reload } = useCollection();
  const [view, setView] = useState<View | null>(null);
  const [times, setTimes] = useState<Record<string, number>>({});
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!profile) return;
    fetch('/api/exchange', { cache: 'no-store' })
      .then(async (r) => {
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data?.error ?? 'Could not open the exchange.');
        setView(data);
      })
      .catch((e) => setNote({ ok: false, text: e instanceof Error ? e.message : 'Could not open the exchange.' }));
  }, [profile]);

  async function trade(id: string, count: number) {
    setBusy(true);
    setNote(null);
    const res = await fetch('/api/exchange', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, times: count }) });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setNote({ ok: false, text: data?.error ?? 'That trade didn’t work.' });
    setView(data);
    setNote({ ok: true, text: data.message });
    reload();
  }

  if (loading) return <p>Loading…</p>;
  if (!profile) return <p>Sign in to use the currency exchange.</p>;
  if (!view) return note ? <p className="event-error">{note.text}</p> : <p>Loading…</p>;
  const money = (c: Currency, n: number) => `${CURRENCY_INFO[c].icon} ${n} ${CURRENCY_INFO[c].name}`;
  return (
    <div>
      <p className="kdv-wallet">
        {money('maromono', view.balances.maromono)} · {money('shards', view.balances.shards)} · {money('aizodon', view.balances.aizodon)}
      </p>
      <p className="gacha-fine">
        You can get up to {MAX_MAROMONO_FROM_EXCHANGE_PER_DAY} Maromono a day here ({view.leftToday} left today). Maromono you buy here works in the Cup shop, but heroes can only be bought
        with Maromono earned in the Cup (you have Ⓜ{view.earned} earned). Trading there and back always costs a little.
      </p>
      {note && <p className={note.ok ? 'event-ok' : 'event-error'}>{note.text}</p>}
      <ul className="pvp-list">
        {EXCHANGES.map((x) => {
          const n = times[x.id] ?? 1;
          const cost = x.giveAmount * n;
          const gain = x.getAmount * n;
          return (
            <li key={x.id}>
              <span>
                {money(x.give, cost)} ➜ <strong>{money(x.get, gain)}</strong>
              </span>
              <label>
                ×{' '}
                <select value={n} onChange={(e) => setTimes((t) => ({ ...t, [x.id]: Number(e.target.value) }))} aria-label="How many">
                  {[1, 5, 10, 25, 50, 100].map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <button className="ability-btn" disabled={busy || view.balances[x.give] < cost || (x.get === 'maromono' && gain > view.leftToday)} onClick={() => trade(x.id, n)}>
                Trade
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
