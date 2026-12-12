import Link from 'next/link';
import RegnumGame from '../../components/regnum/RegnumGame';

export default function RegnumPage() {
  return (
    <main className="container wide">
      <Link href="/" className="back-link">
        ← Back home
      </Link>
      <h1>👑 Regnum</h1>
      <p className="gacha-fine">Regnum is Latin for “kingdom”. Build your land, put your people to work, craft, delve the mines, step through portals, fight, raid rivals and join an alliance. Your kingdom keeps working while you’re away, and the Glory you win counts in the divisions.</p>
      <RegnumGame />
    </main>
  );
}
