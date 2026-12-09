import Link from 'next/link';
import NationsGame from '../../components/nations/NationsGame';

export default function NationsPage() {
  return (
    <main className="container wide">
      <Link href="/" className="back-link">
        ← Back home
      </Link>
      <h1>🗺 Nations</h1>
      <p className="gacha-fine">One shared map for everyone. Join a nation, do your deeds each day, build its cities and chart the unknown together. Everything happens live.</p>
      <NationsGame />
    </main>
  );
}
