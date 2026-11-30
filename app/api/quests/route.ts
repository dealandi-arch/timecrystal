import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '../../../lib/collectionServer';
import { QUESTS, checkQuests, ranksOf } from '../../../lib/questServer';
import { PLAYER_RANKS, questIdsFor } from '../../../lib/playerRank';

export const dynamic = 'force-dynamic';

// GET            checks your quests and returns them. Riddles above your next rank stay sealed.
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
    ranks: PLAYER_RANKS.slice(1).map((_, i) => {
      const rank = i + 1;
      const open = rank <= state.rank + 1;
      return {
        rank,
        quests: questIdsFor(rank).map((id) => {
          const quest = byId.get(id)!;
          const solved = state.solved.includes(id);
          // The answer is only ever sent for a quest you've solved.
          return { id, solved, riddle: open || solved ? quest.riddle : null, hint: open || solved ? quest.hint : null, answer: solved ? quest.answer : null };
        }),
      };
    }),
  });
}
