import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '../../../lib/collectionServer';
import { type KdvRow, type KdvSave, kdvNotReady, loadKdvRow, saveOf, writeKdv } from '../../../lib/kdvServer';
import { CURRENCY_INFO, type Currency, EXCHANGES, MAX_MAROMONO_FROM_EXCHANGE_PER_DAY } from '../../../components/kdv/economy';

export const dynamic = 'force-dynamic';

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const today = () => new Date().toISOString().slice(0, 10);

function view(row: KdvRow, save: KdvSave) {
  const used = save.exchangeDay.day === today() ? save.exchangeDay.gained : 0;
  return {
    balances: { maromono: save.maromono, shards: row.emerald_shards ?? 0, aizodon: row.aizodon ?? 0 },
    earned: Math.max(0, save.maromono - save.exchanged),
    leftToday: Math.max(0, MAX_MAROMONO_FROM_EXCHANGE_PER_DAY - used),
  };
}

export async function GET(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const row = await loadKdvRow(auth.profileId);
  return row ? NextResponse.json(view(row, saveOf(row))) : kdvNotReady();
}

// POST { id, times }  make one of the listed trades, up to 100 times at once.
export async function POST(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const body = await req.json().catch(() => null);
  const trade = EXCHANGES.find((x) => x.id === body?.id);
  const times = Number(body?.times ?? 1);
  if (!trade || !Number.isInteger(times) || times < 1 || times > 100) return bad('Pick a trade, 1 to 100 at a time.');
  const row = await loadKdvRow(auth.profileId);
  if (!row) return kdvNotReady();
  const save = saveOf(row);
  const cost = trade.giveAmount * times;
  const gain = trade.getAmount * times;
  const balances: Record<Currency, number> = { maromono: save.maromono, shards: row.emerald_shards ?? 0, aizodon: row.aizodon ?? 0 };
  if (balances[trade.give] < cost) return bad(`You need ${cost} ${CURRENCY_INFO[trade.give].name}. You have ${balances[trade.give]}.`);

  const column = (currency: 'shards' | 'aizodon') => (currency === 'shards' ? ('emerald_shards' as const) : ('aizodon' as const));
  let payment: { column: 'emerald_shards' | 'aizodon'; before: number; after: number };
  if (trade.get === 'maromono') {
    const used = save.exchangeDay.day === today() ? save.exchangeDay.gained : 0;
    if (used + gain > MAX_MAROMONO_FROM_EXCHANGE_PER_DAY) return bad(`You can get up to ${MAX_MAROMONO_FROM_EXCHANGE_PER_DAY} Maromono a day here. ${MAX_MAROMONO_FROM_EXCHANGE_PER_DAY - used} left today.`);
    save.maromono += gain;
    save.exchanged += gain; // spendable in the Cup shop, but not on heroes
    save.exchangeDay = { day: today(), gained: used + gain };
    const give = trade.give as 'shards' | 'aizodon';
    payment = { column: column(give), before: balances[give], after: balances[give] - cost };
  } else {
    save.maromono -= cost;
    save.exchanged = Math.max(0, save.exchanged - cost); // exchanged Maromono is spent first
    const get = trade.get as 'shards' | 'aizodon';
    payment = { column: column(get), before: balances[get], after: balances[get] + gain };
  }
  if (!(await writeKdv(auth.profileId, row, save, payment))) return bad('Your balance changed at the same time. Try again.', 409);
  return NextResponse.json({ ...view(row, save), message: `Traded ${cost} ${CURRENCY_INFO[trade.give].name} for ${gain} ${CURRENCY_INFO[trade.get].name}.` });
}
