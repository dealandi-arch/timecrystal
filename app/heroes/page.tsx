import Link from 'next/link';
import { heroRanking } from '../../components/rpg/heroRank';
import HeroVote from '../../components/profile/HeroVote';
import { RARITY_INFO, rarityOf } from '../../components/rpg/gacha';

export default function HeroesPage() {
  const ranking = heroRanking();
  return (
    <main className="container">
      <Link href="/" className="back-link">
        ← Back home
      </Link>
      <h1>Best Heroes</h1>
      <HeroVote />
      <h2>💪 Hero Power Ranking</h2>
      <p>
        Every hero scored from what they bring: their tier (OVRL at level 1), any stats above their tier’s budget, what their signature weapon does per second, and
        25 points for each perk. Higher is stronger. World Tour country heroes aren’t ranked.
      </p>
      <table className="profile-runs-table rank3d-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Hero</th>
            <th>Tier</th>
            <th>Score</th>
            <th>Tier pts</th>
            <th>Stats</th>
            <th>Weapon</th>
            <th>Perks</th>
          </tr>
        </thead>
        <tbody>
          {ranking.map((h) => (
            <tr key={h.hero.id}>
              <td>{h.rank}</td>
              <td>{h.hero.name}</td>
              <td style={{ color: RARITY_INFO[rarityOf(h.hero.id)].color }}>{RARITY_INFO[rarityOf(h.hero.id)].name}</td>
              <td>
                <strong>{h.score}</strong>
              </td>
              <td>{h.tier}</td>
              <td>+{h.stats}</td>
              <td>+{h.weapon}</td>
              <td>+{h.perks}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
