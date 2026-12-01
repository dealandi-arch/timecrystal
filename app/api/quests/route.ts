import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '../../../lib/collectionServer';
import { QUESTS, checkQuests, ranksOf } from '../../../lib/questServer';
import { PLAYER_RANKS, questIdsFor } from '../../../lib/playerRank';

export const dynamic = 'force-dynamic';

// GET            checks your quests and returns them all.
// GET ?mine=1    just your saved rank (the quick one, used beside your name)
export async function GET(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  if (req.nextUrl.searchParams.get('mine')) {
    return NextResponse.json({ rank: (await ranksOf([auth.profileId])).get(auth.profileId) ?? 0 });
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
