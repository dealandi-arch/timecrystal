import Link from 'next/link';
import ExchangeHub from '../../components/profile/ExchangeHub';

export default function ExchangePage() {
  return (
    <main className="container">
      <Link href="/" className="back-link">
        ← Back home
      </Link>
      <h1>💱 Currency exchange</h1>
      <ExchangeHub />
    </main>
  );
}
