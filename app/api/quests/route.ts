import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '../../../lib/collectionServer';
import { QUESTS, checkQuests, ranksOf } from '../../../lib/questServer';
import { PLAYER_RANKS, questIdsFor } from '../../../lib/playerRank';

export const dynamic = 'force-dynamic';

// GET            checks your quests and returns them all.
// GET ?mine=1    just your rank (used beside your name); it checks your quests too
export async function GET(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  if (req.nextUrl.searchParams.get('mine')) {
    // also checks your quests, so a quest you've finished counts as soon as you come back (not only on the Quests page)
    const quick = await checkQuests(auth.profileId).catch(() => null);
    return NextResponse.json({ rank: quick ? quick.rank : (await ranksOf([auth.profileId])).get(auth.profileId) ?? 0 });
  }
  const state = await checkQuests(auth.profileId);
  const byId = new Map(QUESTS.map((q) => [q.id, q]));
  return NextResponse.json({
    rank: state.rank,
    saved: state.saved,
    newlySolved: state.newlySolved.length,
    solvedCount: state.solved.length,
    total: QUESTS.length,
    ranks: PLAYER_RANKS.slice(1).map((_, i) => ({
      rank: i + 1,
      quests: questIdsFor(i + 1).map((id) => ({ id, task: byId.get(id)!.task, solved: state.solved.includes(id) })),
    })),
  });
}
