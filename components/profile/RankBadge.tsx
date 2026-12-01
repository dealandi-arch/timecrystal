import Link from 'next/link';
import { PLAYER_RANKS } from '../../lib/playerRank';

export function RankBadge({ rank }: { rank: number }) {
  const info = PLAYER_RANKS[rank] ?? PLAYER_RANKS[0];
  return (
    <span className="rank-badge" style={{ borderColor: info.color, color: info.color }} title={`Player rank: ${info.name}`}>
      {info.icon} {info.name}
    </span>
  );
}

// A player's rank and the whole ladder.
export function RankLadder({ rank, mine }: { rank: number; mine: boolean }) {
  return (
    <div className="rank-ladder">
      <p>
        <RankBadge rank={rank} />{' '}
        {mine ? (
          <Link href="/quests">📜 {rank + 1 < PLAYER_RANKS.length ? `See the quests for ${PLAYER_RANKS[rank + 1].name}` : 'See your quests'}</Link>
        ) : (
          <small>Ranks are earned by completing skill quests.</small>
        )}
      </p>
      <details>
        <summary>All {PLAYER_RANKS.length} ranks</summary>
        <ol>
          {PLAYER_RANKS.map((r, i) => (
            <li key={r.name} className={i === rank ? 'on' : i < rank ? 'passed' : ''} style={{ color: r.color }}>
              {r.icon} {r.name}
            </li>
          ))}
        </ol>
      </details>
    </div>
  );
}
