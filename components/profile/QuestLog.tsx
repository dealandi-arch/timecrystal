'use client';

import { useEffect, useState } from 'react';
import { PLAYER_RANKS } from '../../lib/playerRank';
import { useProfile } from './ProfileContext';
import { RankBadge } from './RankBadge';

interface QuestView {
  id: string;
  solved: boolean;
  task: string;
}
interface View {
  rank: number;
  saved: boolean;
  newlySolved: number;
  solvedCount: number;
  total: number;
  ranks: { rank: number; quests: QuestView[] }[];
}

export default function QuestLog() {
  const { profile, loading } = useProfile();
  const [view, setView] = useState<View | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    fetch('/api/quests', { cache: 'no-store' })
      .then(async (r) => {
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data?.error ?? 'Could not load your quests.');
        setView(data);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load your quests.'));
  }, [profile]);

  if (loading) return <p>Loading…</p>;
  if (!profile) return <p>Sign in to take on the rank quests.</p>;
  if (error) return <p className="event-error">{error}</p>;
  if (!view) return <p>Checking what you’ve solved…</p>;

  return (
    <div>
      <p>
        Every rank has two hard challenges that test your skill. Complete them in the game, then open this page to claim them. A claimed quest stays done. You rise a rank when both of its quests, and all the ones before
        them, are done. Rift challenges only count with a Common hero.
      </p>
      <p>
        <RankBadge rank={view.rank} /> <small>{view.solvedCount} of {view.total} quests done</small>
      </p>
      {view.newlySolved > 0 && (
        <p className="event-ok">
          🎉 You completed {view.newlySolved} new quest{view.newlySolved === 1 ? '' : 's'}!
        </p>
      )}
      {!view.saved && <p className="event-error">Quests can’t be saved yet. The site owner has to run the new SQL.</p>}
      {view.ranks.map(({ rank, quests }) => {
        const info = PLAYER_RANKS[rank];
        const reached = rank <= view.rank;
        const next = rank === view.rank + 1;
        return (
          <section key={rank} className={`quest-rank${next ? ' next' : ''}`}>
            <h3 style={{ color: info.color }}>
              {info.icon} {info.name} <small>{reached ? '✔ reached' : next ? '← your next rank' : ''}</small>
            </h3>
            <ul>
              {quests.map((q) => (
                <li key={q.id} className={q.solved ? 'solved' : ''}>
                  <span>
                    {q.solved ? '✅' : '⬜'} {q.task}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
