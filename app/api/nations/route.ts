import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '../../../lib/supabase';
import { requireSession } from '../../../lib/collectionServer';
import { addNotification } from '../../../lib/notify';
import { shownNameOf } from '../../../lib/profileFields';
import { CITIES, CITY_BY_ID, DEEDS_PER_DAY, DEED_BY_ID, FESTIVAL_AFTER, MILESTONES, NATIONS, NATION_BY_ID, SWITCH_WAIT_MS, type NationId, cityLevelNeeds, dayNumber, isNation } from '../../../components/nations/data';

export const dynamic = 'force-dynamic';

// Nations: one shared map for everyone.
//   GET                                   everything: nations, cities, exploring, the live feed, who's online, you
//   POST { action: 'join', nation }       join a nation (you can switch once a day)
//   POST { action: 'deed', deed, city?, target? }   one of your deeds for today
//   POST { action: 'shout', text }        say something on the live feed
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const notReady = () => bad('Nations isn’t set up yet. The site owner has to run the new SQL (nations_players, nations_state, nations_feed).', 503);
const ONLINE_MS = 2 * 60_000;

interface Player {
  profile_id: string;
  name: string;
  nation: NationId;
  day: number;
  used: number;
  deeds: number;
  festival_day: number;
  joined_at: string;
  last_seen: string;
}
interface StateRow {
  id: string;
  data: Record<string, number | boolean>;
}

async function nameOf(id: string) {
  const { data } = await getSupabase().from('profiles').select('nickname, display_name').eq('id', id).maybeSingle();
  return shownNameOf(data as { nickname: string; display_name?: string | null } | null);
}
async function state(): Promise<Map<string, Record<string, number | boolean>> | null> {
  const { data, error } = await getSupabase().from('nations_state').select('id, data');
  if (error) return null;
  return new Map(((data ?? []) as StateRow[]).map((r) => [r.id, r.data ?? {}]));
}
// add to a shared counter, safely when many players do it at once
async function bump(id: string, change: (old: Record<string, number | boolean>) => Record<string, number | boolean>): Promise<Record<string, number | boolean>> {
  const supabase = getSupabase();
  for (let attempt = 0; attempt < 6; attempt++) {
    const { data } = await supabase.from('nations_state').select('data, v').eq('id', id).maybeSingle();
    const row = data as { data: Record<string, number | boolean>; v: number } | null;
    if (!row) {
      const fresh = change({});
      const { error } = await supabase.from('nations_state').insert({ id, data: fresh, v: 1 });
      if (!error) return fresh;
      continue;
    }
    const next = change(row.data ?? {});
    const { data: done } = await supabase.from('nations_state').update({ data: next, v: row.v + 1 }).eq('id', id).eq('v', row.v).select('id');
    if (done?.length) return next;
  }
  throw new Error('busy');
}
async function feed(profileId: string, name: string, nation: string, kind: string, text: string) {
  await getSupabase().from('nations_feed').insert({ profile_id: profileId, name, nation, kind, text });
}
async function notifyNation(nation: string, title: string, message: string, except?: string) {
  const { data } = await getSupabase().from('nations_players').select('profile_id').eq('nation', nation).limit(500);
  for (const r of (data ?? []) as { profile_id: string }[]) if (r.profile_id !== except) await addNotification(r.profile_id, 'info', title, message);
}
async function notifyEveryone(title: string, message: string) {
  const { data } = await getSupabase().from('nations_players').select('profile_id').limit(2000);
  for (const r of (data ?? []) as { profile_id: string }[]) await addNotification(r.profile_id, 'info', title, message);
}

export async function GET(req: NextRequest) {
  const auth = requireSession(req);
  const me = auth.ok ? auth.profileId : null;
  const supabase = getSupabase();
  const s = await state();
  if (!s) return NextResponse.json({ ready: false });
  const { data: players, error } = await supabase.from('nations_players').select('*').limit(5000);
  if (error) return NextResponse.json({ ready: false });
  const list = (players ?? []) as Player[];
  const now = Date.now();
  const today = dayNumber(now);
  let mine = me ? list.find((p) => p.profile_id === me) ?? null : null;
  if (mine) {
    await supabase.from('nations_players').update({ last_seen: new Date(now).toISOString() }).eq('profile_id', mine.profile_id);
    if (mine.day !== today) mine = { ...mine, used: 0, day: today };
  }
  const world = s.get('world') ?? {};
  const { data: feedRows } = await supabase.from('nations_feed').select('id, name, nation, kind, text, at').order('id', { ascending: false }).limit(40);
  return NextResponse.json({
    ready: true,
    me: mine ? { nation: mine.nation, used: mine.used, left: Math.max(0, DEEDS_PER_DAY - mine.used), deeds: mine.deeds, festivalToday: mine.festival_day === today, joinedAt: mine.joined_at } : null,
    signedIn: !!me,
    nations: NATIONS.map((n) => ({ id: n.id, points: Number(s.get(`nation:${n.id}`)?.points ?? 0), members: list.filter((p) => p.nation === n.id).length, open: !n.locked || !!world.shraveaOpen })),
    cities: CITIES.map((c) => ({ id: c.id, level: Number(s.get(`city:${c.id}`)?.level ?? 1), progress: Number(s.get(`city:${c.id}`)?.progress ?? 0) })),
    world: { explored: Number(world.explored ?? 0), shraveaOpen: !!world.shraveaOpen },
    feed: (feedRows ?? []) as unknown[],
    online: list.filter((p) => now - new Date(p.last_seen).getTime() < ONLINE_MS).map((p) => ({ name: p.name, nation: p.nation })),
    top: [...list].sort((a, b) => b.deeds - a.deeds).slice(0, 10).map((p) => ({ name: p.name, nation: p.nation, deeds: p.deeds })),
  });
}

export async function POST(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const me = auth.profileId;
  const body = await req.json().catch(() => null);
  const supabase = getSupabase();
  const s = await state();
  if (!s) return notReady();
  const now = Date.now();
  const today = dayNumber(now);
  const { data: row, error } = await supabase.from('nations_players').select('*').eq('profile_id', me).maybeSingle();
  if (error) return notReady();
  const mine = row as Player | null;
  const name = await nameOf(me);
  const shraveaOpen = !!s.get('world')?.shraveaOpen;

  if (body?.action === 'join') {
    if (!isNation(body?.nation)) return bad('Pick a nation.');
    const nation = NATION_BY_ID.get(body.nation)!;
    if (nation.locked && !shraveaOpen) return bad('Shravea is still sealed by storms. Explore more to open it!');
    if (mine && mine.nation === nation.id) return bad('You’re already in it.');
    if (mine && now - new Date(mine.joined_at).getTime() < SWITCH_WAIT_MS) return bad('You can switch nations once a day.');
    const { error: e2 } = await supabase.from('nations_players').upsert({ profile_id: me, name, nation: nation.id, day: mine?.day ?? today, used: mine?.used ?? 0, deeds: mine?.deeds ?? 0, festival_day: mine?.festival_day ?? -1, joined_at: new Date(now).toISOString(), last_seen: new Date(now).toISOString() });
    if (e2) return notReady();
    await feed(me, name, nation.id, 'join', `${name} joined ${nation.emblem} ${nation.name}!`);
    return NextResponse.json({ message: `Welcome to ${nation.emblem} ${nation.name}!` });
  }

  if (body?.action === 'shout') {
    if (!mine) return bad('Join a nation first.');
    const text = String(body?.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 140);
    if (!text) return bad('Say something first.');
    await feed(me, name, mine.nation, 'shout', text);
    return NextResponse.json({ ok: true });
  }

  if (body?.action === 'deed') {
    if (!mine) return bad('Join a nation first.');
    const deed = DEED_BY_ID.get(body?.deed);
    if (!deed) return bad('Unknown deed.');
    const used = mine.day === today ? mine.used : 0;
    if (used >= DEEDS_PER_DAY) return bad(`That’s your ${DEEDS_PER_DAY} deeds for today. Come back tomorrow!`);
    const nation = NATION_BY_ID.get(mine.nation)!;
    let points = deed.points;
    let text = '';
    let message = '';
    const nationCities = CITIES.filter((c) => c.nation === nation.id);
    const city = CITY_BY_ID.get(String(body?.city ?? '')) ?? nationCities[0];
    if (deed.id === 'festival') {
      if (used < FESTIVAL_AFTER) return bad(`Do ${FESTIVAL_AFTER} other deeds first today.`);
      if (mine.festival_day === today) return bad('One festival a day.');
    }
    if ((deed.id === 'build' || deed.id === 'defend' || deed.id === 'trade') && city && city.nation !== nation.id) return bad('That city isn’t in your nation.');
    if (deed.id === 'trade') {
      const target = isNation(body?.target) ? body.target : nation.neighbours[0];
      if (!nation.neighbours.includes(target)) return bad('You can only trade with a neighbour.');
      const partner = NATION_BY_ID.get(target)!;
      if (partner.locked && !shraveaOpen) return bad(`${partner.name} is sealed by storms.`);
      if (city?.bonus === 'trade') points *= 2;
      await bump(`nation:${partner.id}`, (old) => ({ ...old, points: Number(old.points ?? 0) + 1 }));
      text = `${name} of ${nation.name} traded with ${partner.emblem} ${partner.name}${city?.bonus === 'trade' ? ` through ${city.name}’s harbour (double!)` : ''}.`;
    } else if (deed.id === 'defend') {
      if (city?.bonus === 'defend') points *= 2;
      text = `${name} stood guard${city ? ` at ${city.name}` : ''} for ${nation.name}${city?.bonus === 'defend' ? ' (double!)' : ''}.`;
    } else if (deed.id === 'explore') {
      const before = Number(s.get('world')?.explored ?? 0);
      const after = await bump('world', (old) => ({ ...old, explored: Number(old.explored ?? 0) + 1 }));
      text = `${name} of ${nation.name} explored the uncharted lands.`;
      for (const m of MILESTONES) {
        if (before < m.at && Number(after.explored) >= m.at) {
          if (m.opens === 'shravea') await bump('world', (old) => ({ ...old, shraveaOpen: true }));
          await feed(me, name, nation.id, 'milestone', `🗺 ${m.text}`);
          await notifyEveryone('🗺 Nations: the map grows!', m.text);
        }
      }
    } else if (deed.id === 'build') {
      if (!city) return bad('Your nation has no city to build.');
      const after = await bump(`city:${city.id}`, (old) => {
        const level = Number(old.level ?? 1);
        const progress = Number(old.progress ?? 0) + 1;
        return progress >= cityLevelNeeds(level) ? { level: level + 1, progress: 0 } : { level, progress };
      });
      text = `${name} helped build ${city.icon} ${city.name}.`;
      if (Number(after.progress) === 0) {
        await feed(me, name, nation.id, 'milestone', `${city.icon} ${city.name} grew to level ${after.level}!`);
        await notifyNation(nation.id, `${city.icon} ${city.name} grew!`, `${city.name} is now level ${after.level}, thanks to everyone in ${nation.name}.`);
        message = ` ${city.name} grew to level ${after.level}!`;
      }
    } else if (deed.id === 'festival') {
      text = `🎉 ${name} threw a festival in ${nation.name}!`;
      await notifyNation(nation.id, `🎉 A festival in ${nation.name}!`, `${name} threw a festival. Come and do your deeds for ${nation.name} today.`, me);
    }
    await bump(`nation:${nation.id}`, (old) => ({ ...old, points: Number(old.points ?? 0) + points }));
    const { error: e3 } = await supabase.from('nations_players').update({ day: today, used: used + 1, deeds: mine.deeds + 1, ...(deed.id === 'festival' ? { festival_day: today } : {}), last_seen: new Date(now).toISOString() }).eq('profile_id', me);
    if (e3) return notReady();
    await feed(me, name, nation.id, deed.id, text);
    return NextResponse.json({ message: `${deed.icon} ${deed.name}: +${points} for ${nation.name}.${message}`, left: DEEDS_PER_DAY - used - 1 });
  }
  return bad('Unknown action.');
}
