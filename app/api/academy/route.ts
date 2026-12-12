import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '../../../lib/supabase';
import { requireSession } from '../../../lib/collectionServer';
import { addNotification } from '../../../lib/notify';
import { CLASSES, CLASS_IDS, type ClassId, GRADE_CREDITS, GRADUATE_AT, GRADUATION_SHARDS, HOUSES, HOUSE_IDS, type HouseId, SHARDS_PER_CREDIT, dayOf, gradeOf, sane, timetable, weekStart, yearOf } from '../../../components/academy/rules';

export const dynamic = 'force-dynamic';

// Daisanshinkan Academy.
//   GET                                     you, today's timetable, the House Cup and the top students
//   POST { action: 'enrol', house }         join a house (once)
//   POST { action: 'lesson', classId, score }  hand in a class: your best today in each class counts
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const notReady = () => bad('The Academy isn’t set up yet. The site owner has to run the new SQL (academy_students, academy_lessons).', 503);

interface Student {
  profile_id: string;
  house: HouseId;
  credits: number;
  best: Record<string, number> | null; // "day:class" → best credits that day
  graduated: boolean;
  rev: number;
}

async function giveShards(profileId: string, amount: number) {
  const supabase = getSupabase();
  for (let attempt = 0; attempt < 4; attempt++) {
    const { data } = await supabase.from('profiles').select('emerald_shards').eq('id', profileId).maybeSingle();
    if (!data) return;
    const had = (data as { emerald_shards: number }).emerald_shards ?? 0;
    const { data: done } = await supabase.from('profiles').update({ emerald_shards: had + amount }).eq('id', profileId).eq('emerald_shards', had).select('id');
    if (done?.length) return;
  }
}

async function view(me: string) {
  const supabase = getSupabase();
  const now = Date.now();
  const day = dayOf(now);
  const { data: mine, error } = await supabase.from('academy_students').select('profile_id, house, credits, best, graduated, rev').eq('profile_id', me).maybeSingle();
  if (error) return null;
  const student = mine as Student | null;
  // the House Cup: credits earned this week
  const { data: week } = await supabase.from('academy_lessons').select('house, credits').gte('at', new Date(weekStart(now)).toISOString()).limit(20000);
  const cup = Object.fromEntries(HOUSE_IDS.map((h) => [h, 0])) as Record<HouseId, number>;
  for (const r of (week ?? []) as { house: HouseId; credits: number }[]) if (cup[r.house] !== undefined) cup[r.house] += r.credits;
  const { data: topRows } = await supabase.from('academy_students').select('profile_id, house, credits').order('credits', { ascending: false }).limit(10);
  const top = (topRows ?? []) as { profile_id: string; house: HouseId; credits: number }[];
  const { data: people } = top.length ? await supabase.from('profiles').select('id, nickname, display_name').in('id', top.map((t) => t.profile_id)) : { data: [] };
  const names = new Map(((people ?? []) as { id: string; nickname: string; display_name?: string | null }[]).map((p) => [p.id, p.display_name || p.nickname]));
  const today = timetable(day);
  return {
    day,
    timetable: today,
    student: student
      ? {
          house: student.house,
          credits: student.credits,
          year: yearOf(student.credits).name,
          graduated: student.graduated,
          today: Object.fromEntries(today.map((c) => [c, student.best?.[`${day}:${c}`] ?? 0])),
        }
      : null,
    cup,
    weekEnds: new Date(weekStart(now) + 7 * 86400000).toISOString(),
    top: top.map((t) => ({ id: t.profile_id, name: names.get(t.profile_id) ?? 'A student', house: t.house, credits: t.credits, year: yearOf(t.credits).name })),
  };
}

export async function GET(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const out = await view(auth.profileId);
  return out ? NextResponse.json(out) : notReady();
}

export async function POST(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const me = auth.profileId;
  const body = await req.json().catch(() => null);
  const supabase = getSupabase();
  const action = String(body?.action ?? '');

  if (action === 'enrol') {
    const house = String(body?.house ?? '') as HouseId;
    if (!HOUSE_IDS.includes(house)) return bad('Pick a house.');
    const { data: had, error } = await supabase.from('academy_students').select('house').eq('profile_id', me).maybeSingle();
    if (error) return notReady();
    if (had) return bad('You’re already a student. Your house is for life!');
    const { error: e2 } = await supabase.from('academy_students').insert({ profile_id: me, house, credits: 0, best: {}, graduated: false, rev: 0, joined_at: new Date().toISOString() });
    if (e2) return notReady();
    const out = await view(me);
    return NextResponse.json({ ...out, message: `🌸 Welcome to Daisanshinkan Academy, student of ${HOUSES[house].kanji} ${HOUSES[house].name}!` });
  }

  if (action === 'lesson') {
    const classId = String(body?.classId ?? '') as ClassId;
    const score = Number(body?.score);
    if (!CLASS_IDS.includes(classId)) return bad('There’s no such class.');
    if (!sane(classId, score)) return bad('That result couldn’t be read. Try the class again.');
    const day = dayOf(Date.now());
    if (!timetable(day).includes(classId)) return bad('That class isn’t on today’s timetable.');
    const grade = gradeOf(classId, score);
    const credits = GRADE_CREDITS[grade];
    for (let attempt = 0; attempt < 4; attempt++) {
      const { data, error } = await supabase.from('academy_students').select('profile_id, house, credits, best, graduated, rev').eq('profile_id', me).maybeSingle();
      if (error) return notReady();
      const s = data as Student | null;
      if (!s) return bad('Enrol in a house first.');
      const key = `${day}:${classId}`;
      const before = s.best?.[key] ?? 0;
      const gained = Math.max(0, credits - before);
      if (!gained) {
        const out = await view(me);
        return NextResponse.json({ ...out, grade, credits: 0, message: `${CLASSES[classId].icon} Grade ${grade}. Your best in ${CLASSES[classId].name} today is still worth ${before} credit${before === 1 ? '' : 's'}.` });
      }
      // only today's best is kept (older days are dropped)
      const best = Object.fromEntries(Object.entries(s.best ?? {}).filter(([k]) => Number(k.split(':')[0]) >= day));
      best[key] = credits;
      const total = s.credits + gained;
      const graduates = !s.graduated && total >= GRADUATE_AT;
      const { data: saved } = await supabase.from('academy_students').update({ credits: total, best, graduated: s.graduated || graduates, rev: s.rev + 1 }).eq('profile_id', me).eq('rev', s.rev).select('profile_id');
      if (!saved?.length) continue;
      await supabase.from('academy_lessons').insert({ profile_id: me, house: s.house, class_id: classId, score, grade, credits: gained, at: new Date().toISOString() });
      const shards = gained * SHARDS_PER_CREDIT + (graduates ? GRADUATION_SHARDS : 0);
      await giveShards(me, shards);
      const movedUp = yearOf(total).name !== yearOf(s.credits).name;
      if (graduates) await addNotification(me, 'info', '🎓 You graduated from Daisanshinkan Academy!', `Congratulations! You earned ${GRADUATE_AT} credits. 💎 ${GRADUATION_SHARDS} graduation gift. You can keep taking classes for your house.`);
      else if (movedUp) await addNotification(me, 'info', `🌸 You’re now a ${yearOf(total).name} at Daisanshinkan`, 'Keep taking classes to graduate.');
      const out = await view(me);
      return NextResponse.json({ ...out, grade, credits: gained, message: `${CLASSES[classId].icon} Grade ${grade}! +${gained} credit${gained === 1 ? '' : 's'} and 💎 ${shards}${graduates ? '. 🎓 You graduated!' : movedUp ? `. You’re now a ${yearOf(total).name}!` : '.'}` });
    }
    return bad('Busy. Try again.', 409);
  }
  return bad('Unknown action.');
}
