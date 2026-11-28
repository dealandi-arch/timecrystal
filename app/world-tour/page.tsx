import Link from 'next/link';
import WorldTourHub from '../../components/events/WorldTourHub';

export default function WorldTourPage() {
  return (
    <main className="container">
      <Link href="/" className="back-link">
        ← Back home
      </Link>
      <h1>🌍 World Tour</h1>
      <WorldTourHub />
    </main>
  );
}
