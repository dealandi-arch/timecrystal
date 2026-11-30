'use client';

import { useEffect, useState } from 'react';
import { PLAYER_RANKS } from '../../lib/playerRank';
import { useProfile } from './ProfileContext';
import { RankBadge } from './RankBadge';

interface QuestView {
  id: string;
  solved: boolean;
  riddle: string | null;
  hint: string | null;
  answer: string | null;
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
        Every rank hides behind two riddles. Nobody will tell you what they want: work it out, do it, then come back here to claim it. A solved quest stays solved. You rise a rank when both of its quests, and all the
        ones before them, are solved. Riddles further up stay sealed until you get near.
      </p>
      <p>
        <RankBadge rank={view.rank} /> <small>{view.solvedCount} of {view.total} quests solved</small>
      </p>
      {view.newlySolved > 0 && (
        <p className="event-ok">
          🎉 You solved {view.newlySolved} new quest{view.newlySolved === 1 ? '' : 's'}!
        </p>
      )}
      {!view.saved && <p className="event-error">Quests can’t be saved yet. The site owner has to run the new SQL.</p>}
      {view.ranks.map(({ rank, quests }) => {
        const info = PLAYER_RANKS[rank];
        const reached = rank <= view.rank;
        const next = rank === view.rank + 1;
        const sealed = quests.every((q) => q.riddle === null);
        return (
          <section key={rank} className={`quest-rank${next ? ' next' : ''}${sealed ? ' sealed' : ''}`}>
            <h3 style={{ color: info.color }}>
              {info.icon} {info.name} <small>{reached ? '✔ reached' : next ? '← your next rank' : ''}</small>
            </h3>
            <ul>
              {quests.map((q) => (
                <li key={q.id} className={q.solved ? 'solved' : ''}>
                  {q.riddle === null ? (
                    <span>🔒 A sealed riddle</span>
                  ) : (
                    <>
                      <span>
                        {q.solved ? '✅' : '❓'} <em>“{q.riddle}”</em>
                      </span>
                      {q.answer ? (
                        <small>Solved: {q.answer}</small>
                      ) : (
                        <details>
                          <summary>Stuck? Show a hint</summary>
                          <small>{q.hint}</small>
                        </details>
                      )}
                    </>
                  )}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
