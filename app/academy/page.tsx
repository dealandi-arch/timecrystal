import type { Metadata } from 'next';
import Link from 'next/link';
import Academy from '../../components/academy/Academy';

export const metadata: Metadata = { title: 'Daisanshinkan Academy' };

export default function AcademyPage() {
  return (
    <main className="container academy-page">
      <Link href="/" className="back-link">
        ← Back home
      </Link>
      <h1>
        <span className="academy-gate">⛩</span> Daisanshinkan Academy <small className="academy-sub">第三神館 · the Third Divine Hall</small>
      </h1>
      <p>A school for heroes. Join a house, take three classes a day, earn your grades and credits, climb from 1st year to graduation, and win the House Cup.</p>
      <Academy />
    </main>
  );
}
