import Link from 'next/link';
import RegnumGame from '../../components/regnum/RegnumGame';

export default function RegnumPage() {
  return (
    <main className="container wide">
      {/* old-book lettering for the map */}
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cinzel:wght@500;700&family=IM+Fell+English:ital@0;1&display=swap" />
      <Link href="/" className="back-link">
        ← Back home
      </Link>
      <h1 className="regnum-heading">Regnum</h1>
      <p className="gacha-fine">Latin for “kingdom”. Raise your land, hire your people, fill your pack, delve, step through portals, fight and join an alliance. Your kingdom works while you’re away, and its Glory counts in the divisions.</p>
      <RegnumGame />
    </main>
  );
}
