import type { Metadata } from 'next';
import Link from 'next/link';
import Preferences, { AnimationChoice } from '../../components/push/Preferences';

export const metadata: Metadata = { title: 'Preferences' };

export default function SettingsPage() {
  return (
    <main className="container">
      <Link href="/" className="back-link">
        ← Back home
      </Link>
      <h1>⚙️ Preferences</h1>
      <AnimationChoice />
      <Preferences />
    </main>
  );
}
