import Link from 'next/link';
import HeroVote from '../../components/profile/HeroVote';

export default function HeroesPage() {
  return (
    <main className="container">
      <Link href="/" className="back-link">
        ← Back home
      </Link>
      <h1>Best Heroes</h1>
      <p>The players decide. The ranking below is made only from the votes, and it keeps moving as people vote.</p>
      <HeroVote />
    </main>
  );
}
