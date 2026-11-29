import Link from 'next/link';
import KdvHub from '../../components/kdv/KdvHub';
import { KDV_MEANING, KDV_NAME } from '../../components/kdv/database';

export default function KdvPage() {
  return (
    <main className="container">
      <Link href="/" className="back-link">
        ← Back home
      </Link>
      <h1>🏆 {KDV_NAME}</h1>
      <p>
        <em>{KDV_MEANING}.</em> Draw your cards, build a team and battle: shout your orders each round, unleash your stars and make substitutions. The rest is down to
        chance and your cards’ overalls.
      </p>
      <KdvHub />
    </main>
  );
}
