import type { Metadata } from 'next';
import Link from 'next/link';
import Royale from '../../components/royale/Royale';

export const metadata: Metadata = { title: 'Crystal Royale' };

export default function RoyalePage() {
  return (
    <main className="container royale-page">
      <Link href="/" className="back-link">
        ← Back home
      </Link>
      <h1>🏟️ Crystal Royale</h1>
      <p>A battle royale for up to 12 players. Three lives each, a closing ring, and the last one standing wins.</p>
      <Royale />
    </main>
  );
}
