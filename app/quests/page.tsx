import Link from 'next/link';
import QuestLog from '../../components/profile/QuestLog';

export default function QuestsPage() {
  return (
    <main className="container">
      <Link href="/" className="back-link">
        ← Back home
      </Link>
      <h1>📜 Rank quests</h1>
      <QuestLog />
    </main>
  );
}
