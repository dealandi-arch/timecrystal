import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '../../../../lib/collectionServer';
import { worldAccessOf } from '../../../../lib/worldServer';

export const dynamic = 'force-dynamic';

// May I play on the island? Admins always can; other players only once an admin has let them in.
export async function GET(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return NextResponse.json({ allowed: false, signedIn: false, tier: null });
  const access = await worldAccessOf(auth.profileId);
  return NextResponse.json({ allowed: access.allowed, signedIn: true, tier: access.tier, listReady: access.listReady });
}
