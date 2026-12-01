import Link from 'next/link';
import LeagueHub from '../../components/league/LeagueHub';

export default function LeaguePage() {
  return (
    <main className="container">
      <Link href="/" className="back-link">
        ← Back home
      </Link>
      <h1>🏅 Divisions</h1>
      <p>Everyone is in a division. Score points on the race tracks, in Player Fights and in the Rift to climb, avoid the drop, and reach the finals.</p>
      <LeagueHub />
    </main>
  );
}
