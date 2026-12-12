import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '../../../lib/supabase';
import { requireSession } from '../../../lib/collectionServer';
import { addNotification } from '../../../lib/notify';
import { shownNameOf } from '../../../lib/profileFields';
import {
  ALLIANCE_BANNERS,
  ALLIANCE_BOSS_HP,
  ALLIANCE_COST,
  ALLIANCE_MAX,
  BOSS_GLORY,
  type BuildingId,
  type Job,
  type Kingdom,
  type Outcome,
  type Slot,
  advance,
  assign,
  attackCamp,
  bossHit,
  build,
  campsFor,
  canPay,
  cleanKingdom,
  craft,
  dayOf,
  delve,
  demolish,
  eat,
  enterRealm,
  equip,
  hire,
  newKingdom,
  powerOf,
  raidPlayer,
  upgrade,
} from '../../../components/regnum/rules';

export const dynamic = 'force-dynamic';

// Regnum: your kingdom, kept on the server (it grows while you're away).
//   GET                       your kingdom (brought up to date), today's camps, rivals to raid, your alliance, the rankings
//   POST { action, ... }      name, build, upgrade, demolish, hire, assign, craft, equip, eat, delve, realm, camp, raid,
//                             allianceCreate, allianceJoin, allianceLeave, donate, boss
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const notReady = () => bad('Regnum isn’t set up yet. The site owner has to run the new SQL (regnum_kingdoms, regnum_alliances, regnum_glory).', 503);

interface Row {
  profile_id: string;
  name: string;
  data: Kingdom;
  power: number;
  alliance: string | null;
  v: number;
}
interface AllianceRow {
  id: string;
  name: string;
  banner: string;
  leader: string;
  data: { treasury: number; boss: { hp: number; week: number; hits: Record<string, number> }; log: string[] };
  v: number;
}
const weekOf = (now: number) => Math.floor(now / (7 * 86400000));

async function loadRow(id: string): Promise<Row | null | 'error'> {
  const { data, error } = await getSupabase().from('regnum_kingdoms').select('*').eq('profile_id', id).maybeSingle();
  if (error) return 'error';
  return data as Row | null;
}
async function saveRow(row: Row, k: Kingdom): Promise<boolean> {
  const { data } = await getSupabase()
    .from('regnum_kingdoms')
    .update({ data: k, power: powerOf(k), name: row.name, v: row.v + 1, updated_at: new Date().toISOString() })
    .eq('profile_id', row.profile_id)
    .eq('v', row.v)
    .select('profile_id');
  return !!data?.length;
}
async function addGlory(id: string, glory: number) {
  if (glory > 0) await getSupabase().from('regnum_glory').insert({ profile_id: id, glory: Math.round(glory) });
}
async function allianceOf(id: string | null): Promise<AllianceRow | null> {
  if (!id) return null;
  const { data } = await getSupabase().from('regnum_alliances').select('*').eq('id', id).maybeSingle();
  return data as AllianceRow | null;
}
async function changeAlliance(id: string, fn: (a: AllianceRow) => AllianceRow | string): Promise<AllianceRow | string> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const a = await allianceOf(id);
    if (!a) return 'That alliance doesn’t exist any more.';
    const next = fn(JSON.parse(JSON.stringify(a)));
    if (typeof next === 'string') return next;
    const { data } = await getSupabase().from('regnum_alliances').update({ data: next.data, name: next.name, banner: next.banner, leader: next.leader, v: a.v + 1 }).eq('id', id).eq('v', a.v).select('id');
    if (data?.length) return next;
  }
  return 'Busy. Try again.';
}

async function view(me: string, row: Row, k: Kingdom) {
  const supabase = getSupabase();
  const now = Date.now();
  const [{ data: top }, alliance, { data: rivals }, { data: alliances }] = await Promise.all([
    supabase.from('regnum_kingdoms').select('profile_id, name, power, alliance, data').order('power', { ascending: false }).limit(20),
    allianceOf(row.alliance),
    supabase.from('regnum_kingdoms').select('profile_id, name, power, alliance, data').neq('profile_id', me).gte('power', Math.floor(powerOf(k) * 0.5)).lte('power', Math.ceil(powerOf(k) * 2 + 50)).limit(30),
    supabase.from('regnum_alliances').select('id, name, banner, leader, data').limit(100),
  ]);
  const { data: members } = row.alliance ? await supabase.from('regnum_kingdoms').select('profile_id, name, power').eq('alliance', row.alliance).limit(ALLIANCE_MAX) : { data: [] };
  const { data: memberCounts } = await supabase.from('regnum_kingdoms').select('alliance').not('alliance', 'is', null).limit(5000);
  const counts = new Map<string, number>();
  for (const r of (memberCounts ?? []) as { alliance: string }[]) counts.set(r.alliance, (counts.get(r.alliance) ?? 0) + 1);
  const pick = (r: { profile_id: string; name: string; power: number; alliance: string | null; data: Kingdom }) => ({ id: r.profile_id, name: r.name, kingdom: r.data?.name, banner: r.data?.banner, power: r.power, alliance: r.alliance, shielded: (r.data?.shieldUntil ?? 0) > now });
  return {
    ready: true,
    me: { id: me, name: row.name },
    kingdom: k,
    power: powerOf(k),
    camps: campsFor(dayOf(now)),
    top: ((top ?? []) as Row[]).map(pick),
    rivals: ((rivals ?? []) as Row[]).filter((r) => r.alliance === null || r.alliance !== row.alliance).map(pick),
    alliance: alliance
      ? { id: alliance.id, name: alliance.name, banner: alliance.banner, leader: alliance.leader, treasury: alliance.data.treasury, boss: { hp: alliance.data.boss.week === weekOf(now) ? alliance.data.boss.hp : ALLIANCE_BOSS_HP, max: ALLIANCE_BOSS_HP, hitToday: alliance.data.boss.week === weekOf(now) && alliance.data.boss.hits[me] === dayOf(now) }, log: alliance.data.log.slice(0, 20), members: (members ?? []) as unknown[] }
      : null,
    alliances: ((alliances ?? []) as AllianceRow[]).map((a) => ({ id: a.id, name: a.name, banner: a.banner, members: counts.get(a.id) ?? 0 })),
  };
}

export async function GET(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return NextResponse.json({ ready: true, signedIn: false });
  const me = auth.profileId;
  const now = Date.now();
  for (let attempt = 0; attempt < 3; attempt++) {
    let row = await loadRow(me);
    if (row === 'error') return NextResponse.json({ ready: false });
    if (!row) {
      const { data } = await getSupabase().from('profiles').select('nickname, display_name').eq('id', me).maybeSingle();
      const name = shownNameOf(data as { nickname: string; display_name?: string | null } | null);
      const k = newKingdom(now, `${name}’s Kingdom`);
      const { error } = await getSupabase().from('regnum_kingdoms').insert({ profile_id: me, name, data: k, power: powerOf(k), alliance: null, v: 1 });
      if (error) continue;
      row = { profile_id: me, name, data: k, power: powerOf(k), alliance: null, v: 1 };
    }
    const k = cleanKingdom(row.data, now);
    advance(k, now);
    if (await saveRow(row, k)) return NextResponse.json(await view(me, { ...row, v: row.v + 1 }, k));
  }
  return bad('Busy. Try again.', 409);
}

export async function POST(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const me = auth.profileId;
  const body = await req.json().catch(() => null);
  const action = String(body?.action ?? '');
  const now = Date.now();
  const supabase = getSupabase();

  for (let attempt = 0; attempt < 4; attempt++) {
    const row = await loadRow(me);
    if (row === 'error') return notReady();
    if (!row) return bad('Open Regnum first to found your kingdom.');
    const k = cleanKingdom(row.data, now);
    advance(k, now);
    let out: Outcome;
    let extra: Record<string, unknown> = {};
    let allianceChange: string | null | undefined;

    switch (action) {
      case 'name': {
        const name = String(body?.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 30);
        if (!name) return bad('Name your kingdom.');
        k.name = name;
        if (typeof body?.banner === 'string' && ALLIANCE_BANNERS.includes(body.banner)) k.banner = body.banner;
        out = { ok: true, message: `Your kingdom is now ${k.banner} ${k.name}.`, glory: 0 };
        break;
      }
      case 'build':
        out = build(k, Number(body?.plot), String(body?.building) as BuildingId);
        break;
      case 'upgrade':
        out = upgrade(k, Number(body?.plot));
        break;
      case 'demolish':
        out = demolish(k, Number(body?.plot));
        break;
      case 'hire':
        out = hire(k, Number(body?.count ?? 1));
        break;
      case 'assign':
        out = assign(k, (body?.jobs ?? {}) as Partial<Record<Job, number>>);
        break;
      case 'craft':
        out = craft(k, String(body?.id ?? ''), Number(body?.times ?? 1));
        break;
      case 'equip':
        out = equip(k, body?.id === null ? null : String(body?.id ?? ''), String(body?.slot) as Slot);
        break;
      case 'eat':
        out = eat(k, String(body?.id ?? ''));
        break;
      case 'delve':
        out = delve(k, Number(body?.depth));
        break;
      case 'realm':
        out = enterRealm(k, String(body?.id ?? ''));
        break;
      case 'camp': {
        const camp = campsFor(dayOf(now)).find((c) => c.id === body?.id);
        if (!camp) return bad('That camp has moved on.');
        out = attackCamp(k, camp);
        break;
      }
      case 'raid': {
        const target = String(body?.target ?? '');
        if (target === me) return bad('You can’t raid yourself.');
        const theirRow = await loadRow(target);
        if (!theirRow || theirRow === 'error') return bad('That kingdom isn’t there.');
        if (row.alliance && theirRow.alliance === row.alliance) return bad('They’re in your alliance!');
        const them = cleanKingdom(theirRow.data, now);
        advance(them, now);
        const result = raidPlayer(k, them, now);
        out = result.outcome;
        if (out.ok) {
          // their side first: if it changed meanwhile, try the whole thing again
          if (!(await saveRow(theirRow, them))) continue;
          await addNotification(target, 'warning', result.won ? `⚔ ${k.name} raided your kingdom!` : `🛡 You held off ${k.name}!`, result.won ? `${row.name} took some of your resources. Build walls and train soldiers in Regnum!` : `${row.name} attacked your kingdom in Regnum, and your defences held.`);
        }
        break;
      }
      case 'allianceCreate': {
        if (row.alliance) return bad('Leave your alliance first.');
        const name = String(body?.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 24);
        const banner = ALLIANCE_BANNERS.includes(body?.banner) ? body.banner : ALLIANCE_BANNERS[0];
        if (name.length < 3) return bad('Give your alliance a name (3 letters or more).');
        if (!canPay(k, ALLIANCE_COST)) return bad(`Founding an alliance costs 🪙${ALLIANCE_COST.gold}.`);
        const id = `a${now.toString(36)}${Math.floor(Math.random() * 1e4)}`;
        const { error } = await supabase.from('regnum_alliances').insert({ id, name, banner, leader: me, data: { treasury: 0, boss: { hp: ALLIANCE_BOSS_HP, week: weekOf(now), hits: {} }, log: [`${banner} ${row.name} founded ${name}.`] }, v: 1 });
        if (error) return notReady();
        k.res.gold -= ALLIANCE_COST.gold ?? 0;
        allianceChange = id;
        out = { ok: true, message: `${banner} You founded the alliance ${name}!`, glory: 10 };
        break;
      }
      case 'allianceJoin': {
        if (row.alliance) return bad('Leave your alliance first.');
        const a = await allianceOf(String(body?.id ?? ''));
        if (!a) return bad('That alliance doesn’t exist.');
        const { count } = await supabase.from('regnum_kingdoms').select('profile_id', { count: 'exact', head: true }).eq('alliance', a.id);
        if ((count ?? 0) >= ALLIANCE_MAX) return bad('That alliance is full.');
        allianceChange = a.id;
        await changeAlliance(a.id, (x) => ({ ...x, data: { ...x.data, log: [`👋 ${row.name} joined.`, ...x.data.log].slice(0, 40) } }));
        await addNotification(a.leader, 'info', `${a.banner} A new member!`, `${row.name} joined your Regnum alliance ${a.name}.`);
        out = { ok: true, message: `${a.banner} Welcome to ${a.name}!`, glory: 0 };
        break;
      }
      case 'allianceLeave': {
        if (!row.alliance) return bad('You’re not in an alliance.');
        await changeAlliance(row.alliance, (x) => ({ ...x, data: { ...x.data, log: [`🚪 ${row.name} left.`, ...x.data.log].slice(0, 40) } }));
        allianceChange = null;
        out = { ok: true, message: 'You left your alliance.', glory: 0 };
        break;
      }
      case 'donate': {
        if (!row.alliance) return bad('Join an alliance first.');
        const gold = Math.max(1, Math.min(Math.floor(k.res.gold), Math.floor(Number(body?.gold) || 0)));
        if (!(gold > 0) || k.res.gold < gold) return bad('You don’t have that much gold.');
        const done = await changeAlliance(row.alliance, (x) => ({ ...x, data: { ...x.data, treasury: x.data.treasury + gold, log: [`🪙 ${row.name} gave ${gold} gold.`, ...x.data.log].slice(0, 40) } }));
        if (typeof done === 'string') return bad(done);
        k.res.gold -= gold;
        out = { ok: true, message: `You gave 🪙${gold} to the alliance treasury.`, glory: Math.floor(gold / 50) };
        break;
      }
      case 'boss': {
        // the alliance boss: everyone hits it once a day; beating it in the week pays everyone who helped
        if (!row.alliance) return bad('Join an alliance first.');
        const hit = bossHit(k);
        const today = dayOf(now);
        let beaten = false;
        let helpers: string[] = [];
        const done = await changeAlliance(row.alliance, (x) => {
          const week = weekOf(now);
          const boss = x.data.boss.week === week ? x.data.boss : { hp: ALLIANCE_BOSS_HP, week, hits: {} };
          if (boss.hits[me] === today) return 'You’ve already fought the alliance boss today.';
          if (boss.hp <= 0) return 'Your alliance already beat this week’s boss!';
          boss.hits = { ...boss.hits, [me]: today };
          boss.hp = Math.max(0, boss.hp - hit);
          beaten = boss.hp <= 0;
          helpers = Object.keys(boss.hits);
          return { ...x, data: { ...x.data, boss, log: [beaten ? `🐲 ${row.name} landed the final blow! The boss is beaten.` : `⚔ ${row.name} hit the boss for ${hit}.`, ...x.data.log].slice(0, 40) } };
        });
        if (typeof done === 'string') return bad(done);
        k.res.crowns += beaten ? 10 : 3;
        if (beaten) for (const h of helpers) if (h !== me) await addNotification(h, 'info', `${done.banner} Alliance boss beaten!`, `${done.name} beat this week’s alliance boss in Regnum. +${BOSS_GLORY} Glory for everyone who fought.`);
        if (beaten) for (const h of helpers) if (h !== me) await addGlory(h, BOSS_GLORY);
        out = { ok: true, message: beaten ? `🐲 You landed the final blow on the alliance boss! +${BOSS_GLORY} Glory to everyone who fought.` : `⚔ You hit the alliance boss for ${hit}.`, glory: beaten ? BOSS_GLORY : 5 };
        break;
      }
      default:
        return bad('Unknown action.');
    }
    if (!out.ok) return bad(out.error);
    k.glory += out.glory;
    const patch: Record<string, unknown> = {};
    if (allianceChange !== undefined) patch.alliance = allianceChange;
    const { data: saved } = await supabase
      .from('regnum_kingdoms')
      .update({ data: k, power: powerOf(k), v: row.v + 1, updated_at: new Date().toISOString(), ...patch })
      .eq('profile_id', me)
      .eq('v', row.v)
      .select('profile_id');
    if (!saved?.length) continue;
    await addGlory(me, out.glory);
    extra = { fight: out.fight ?? null };
    const fresh = { ...row, v: row.v + 1, alliance: allianceChange !== undefined ? allianceChange : row.alliance };
    return NextResponse.json({ message: out.message, glory: out.glory, ...extra, ...(await view(me, fresh, k)) });
  }
  return bad('Busy. Try again.', 409);
}
