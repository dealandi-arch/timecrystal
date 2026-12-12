import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '../../../../lib/supabase';
import { logAdmin, requireAdmin } from '../../../../lib/admin';
import { notifyMany } from '../../../../lib/notify';

export const dynamic = 'force-dynamic';

// A notice from the admins to every player: it pops up on the site, and on the phones and computers of everyone who
// turned on notifications.  POST { title, message }   (Co-Godly and Godly Admins)
export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req, 'co');
  if (!admin.ok) return admin.response;
  const body = await req.json().catch(() => null);
  const title = String(body?.title ?? '').trim().slice(0, 80);
  const message = String(body?.message ?? '').trim().slice(0, 500);
  if (!title || !message) return NextResponse.json({ error: 'Write a title and a message.' }, { status: 400 });
  const ids: string[] = [];
  for (let from = 0; from < 200000; from += 1000) {
    const { data } = await getSupabase().from('profiles').select('id').order('id', { ascending: true }).range(from, from + 999);
    ids.push(...((data ?? []) as { id: string }[]).map((p) => p.id));
    if ((data ?? []).length < 1000) break;
  }
  const sent = await notifyMany(ids, 'info', `📣 ${title}`, message, 'notice');
  await logAdmin(admin.adminId, admin.adminId, 'notice', `“${title}” to ${sent} players`);
  return NextResponse.json({ ok: true, message: `Notice sent to ${sent} players.` });
}
