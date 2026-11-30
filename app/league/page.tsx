import Link from 'next/link';
import LeagueHub from '../../components/league/LeagueHub';

export default function LeaguePage() {
  return (
    <main className="container">
      <Link href="/" className="back-link">
        ← Back home
      </Link>
      <h1>🏅 Leagues</h1>
      <p>One ladder for everyone: race or fight your way up, avoid the drop, and reach the finals.</p>
      <LeagueHub />
    </main>
  );
}
