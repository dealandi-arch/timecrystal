import Link from 'next/link';
import WorldHub from '../../components/world/WorldHub';

export default function WorldPage() {
  return (
    <main className="container wide">
      <Link href="/" className="back-link">
        ← Back home
      </Link>
      <h1>🏝 The Island</h1>
      <WorldHub />
    </main>
  );
}
