import { NextRequest, NextResponse } from 'next/server';
import { getSupabase, isBackendConfigured } from '../../../../lib/supabase';

export const dynamic = 'force-dynamic';

// The service worker asks what its latest push was about (pushes are sent empty).
//   GET ?endpoint=...
export async function GET(req: NextRequest) {
  const endpoint = req.nextUrl.searchParams.get('endpoint') ?? '';
  if (!endpoint || !isBackendConfigured()) return NextResponse.json({});
  const { data } = await getSupabase().from('push_subscriptions').select('last_title, last_body, last_url, last_at').eq('endpoint', endpoint).maybeSingle();
  const row = data as { last_title: string | null; last_body: string | null; last_url: string | null; last_at: string | null } | null;
  if (!row?.last_title) return NextResponse.json({});
  return NextResponse.json({ title: row.last_title, body: row.last_body ?? '', url: row.last_url ?? '/', tag: row.last_at ?? undefined });
}
