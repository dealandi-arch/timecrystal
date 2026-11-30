import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '../../../lib/supabase';
import { requireSession } from '../../../lib/collectionServer';
import { isAdmin, logAdmin } from '../../../lib/admin';
import { addNotification } from '../../../lib/notify';

export const dynamic = 'force-dynamic';

const KINDS = ['idea', 'bug', 'report', 'other'];
const PER_DAY = 5;
const MAX_LENGTH = 1000;

interface Row {
  id: number;
  profile_id: string;
  kind: string;
  message: string;
  status: 'open' | 'done';
  reply: string | null;
  created_at: string;
}

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const notReady = () => bad('Feedback isn’t set up yet. Run the latest supabase/schema.sql.', 500);
const shape = (r: Row, from?: string) => ({ id: r.id, kind: r.kind, message: r.message, status: r.status, reply: r.reply, createdAt: r.created_at, from });

// GET            your own feedback and the replies
// GET ?inbox=1   admins: everyone's feedback, open ones first
export async function GET(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const supabase = getSupabase();
  if (req.nextUrl.searchParams.get('inbox')) {
    if (!(await isAdmin(auth.profileId))) return bad('Admins only.', 403);
    const { data, error } = await supabase.from('feedback').select('*').order('status', { ascending: false }).order('id', { ascending: false }).limit(60);
    if (error) return notReady();
    const rows = (data ?? []) as Row[];
    const ids = [...new Set(rows.map((r) => r.profile_id))];
    const people = ids.length ? (((await supabase.from('profiles').select('id, nickname').in('id', ids)).data ?? []) as { id: string; nickname: string }[]) : [];
    const names = new Map(people.map((p) => [p.id, p.nickname]));
    return NextResponse.json({ items: rows.map((r) => shape(r, names.get(r.profile_id) ?? 'Unknown')) });
  }
  const { data, error } = await supabase.from('feedback').select('*').eq('profile_id', auth.profileId).order('id', { ascending: false }).limit(20);
  if (error) return notReady();
  return NextResponse.json({ items: ((data ?? []) as Row[]).map((r) => shape(r)) });
}

// POST { kind, message }                      send feedback to the admins (up to 5 a day)
// POST { action: 'reply', id, reply }         admins: answer it (the player is told) and mark it done
// POST { action: 'done', id }                 admins: mark it done without a reply
export async function POST(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const body = await req.json().catch(() => null);
  const supabase = getSupabase();

  if (body?.action === 'reply' || body?.action === 'done') {
    if (!(await isAdmin(auth.profileId))) return bad('Admins only.', 403);
    const id = Number(body.id);
    const reply = String(body.reply ?? '').trim().slice(0, MAX_LENGTH);
    if (body.action === 'reply' && !reply) return bad('Write a reply first.');
    const { data, error } = await supabase
      .from('feedback')
      .update({ status: 'done', ...(body.action === 'reply' ? { reply, replied_by: auth.profileId } : {}) })
      .eq('id', id)
      .select('profile_id');
    if (error) return notReady();
    if (!data?.length) return bad('That feedback doesn’t exist.', 404);
    const to = (data[0] as { profile_id: string }).profile_id;
    if (body.action === 'reply') await addNotification(to, 'info', 'An admin answered your feedback', reply);
    await logAdmin(auth.profileId, to, 'feedback', body.action === 'reply' ? `replied to #${id}` : `closed #${id}`);
    return NextResponse.json({ ok: true });
  }

  const kind = KINDS.includes(body?.kind) ? (body.kind as string) : 'other';
  const message = String(body?.message ?? '').trim();
  if (message.length < 5 || message.length > MAX_LENGTH) return bad(`Write between 5 and ${MAX_LENGTH} characters.`);
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count, error: countError } = await supabase.from('feedback').select('id', { count: 'exact', head: true }).eq('profile_id', auth.profileId).gte('created_at', since);
  if (countError) return notReady();
  if ((count ?? 0) >= PER_DAY) return bad(`You can send ${PER_DAY} messages a day. Try again tomorrow.`, 429);
  const { error } = await supabase.from('feedback').insert({ profile_id: auth.profileId, kind, message });
  if (error) return notReady();
  const { data: admins } = await supabase.from('profiles').select('id').eq('is_admin', true);
  for (const a of (admins ?? []) as { id: string }[]) {
    if (a.id !== auth.profileId) await addNotification(a.id, 'info', 'New feedback', `A player sent ${kind === 'idea' ? 'an idea' : kind === 'bug' ? 'a bug report' : kind === 'report' ? 'a report' : 'a message'}. Read it in the Admin panel.`);
  }
  return NextResponse.json({ ok: true });
}
