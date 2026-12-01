import Link from 'next/link';
import CrystalStack from '../../components/stack/CrystalStack';

export default function StackPage() {
  return (
    <main className="container">
      <Link href="/" className="back-link">
        ← Back home
      </Link>
      <h1>💎 Crystal Stack</h1>
      <p>Drop slabs to build the tallest crystal tower. Anything that hangs over is cut off, so aim true. A perfect drop keeps the tower wide, and a few in a row make it grow back.</p>
      <CrystalStack />
    </main>
  );
}
