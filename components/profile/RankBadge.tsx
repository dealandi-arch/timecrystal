import { PLAYER_RANKS, rankFor, rankIndex, rankProgress } from '../../lib/playerRank';

export function RankBadge({ power }: { power: number }) {
  const rank = rankFor(power);
  return (
    <span className="rank-badge" style={{ borderColor: rank.color, color: rank.color }} title={`Player rank: ${rank.name}`}>
      {rank.icon} {rank.name}
    </span>
  );
}

// Your rank, how far the next one is, and the whole ladder.
export function RankLadder({ power }: { power: number }) {
  const at = rankIndex(power);
  const progress = rankProgress(power);
  return (
    <div className="rank-ladder">
      <p>
        <RankBadge power={power} />{' '}
        {progress ? (
          <small>
            {progress.needed.toLocaleString()} more Total OVRL to reach {progress.next.name}
          </small>
        ) : (
          <small>The highest rank there is.</small>
        )}
      </p>
      {progress && (
        <div className="rank-bar" role="progressbar" aria-valuenow={Math.round(progress.share * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={`Progress to ${progress.next.name}`}>
          <span style={{ width: `${progress.share * 100}%`, background: progress.next.color }} />
        </div>
      )}
      <details>
        <summary>All {PLAYER_RANKS.length} ranks</summary>
        <ol>
          {PLAYER_RANKS.map((r, i) => (
            <li key={r.name} className={i === at ? 'on' : i < at ? 'passed' : ''} style={{ color: r.color }}>
              {r.icon} {r.name} <small>{r.from.toLocaleString()}+</small>
            </li>
          ))}
        </ol>
      </details>
    </div>
  );
}
