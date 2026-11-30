import Link from 'next/link';
import RiftHub from '../../components/rift/RiftHub';

export default function RiftPage() {
  return (
    <main className="container">
      <Link href="/" className="back-link">
        ← Back home
      </Link>
      <h1>🌀 Rift Run</h1>
      <RiftHub />
    </main>
  );
}
