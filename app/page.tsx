import Link from 'next/link';
import WalletBar from '../components/profile/WalletBar';
import { WhatsNewButton } from '../components/UpdateLog';

// Every place to go, as buttons on the first screen (no scrolling needed).
const BUTTONS = [
  { href: '/play', icon: '⚔️', label: 'Basic levels', main: 'play' },
  { href: '/levels', icon: '🧱', label: 'Public levels', main: 'levels' },
  { href: '/world', icon: '🏝', label: 'The Island', main: 'island' },
  { href: '/regnum', icon: '👑', label: 'Regnum (new: rule a kingdom)' },
  { href: '/nations', icon: '🗺', label: 'Nations (a shared map game)' },
  { href: '/stack', icon: '💎', label: 'Crystal Stack (new game)' },
  { href: '/quests', icon: '📜', label: 'Rank quests' },
  { href: '/rift', icon: '🌀', label: 'Rift Run (new mode)' },
  { href: '/league', icon: '🏅', label: 'Divisions' },
  { href: '/exchange', icon: '💱', label: 'Currency exchange' },
  { href: '/kdv', icon: '🏆', label: 'Cup of Unity (KDV)' },
  { href: '/world-tour', icon: '🌍', label: 'World Tour event' },
  { href: '/paths', icon: '🗺️', label: 'Paths (6 stories)' },
  { href: '/story', icon: '📖', label: 'Story mode' },
  { href: '/3d', icon: '🧊', label: '3D maps' },
  { href: '/craze', icon: '👾', label: 'Multienemy Craze' },
  { href: '/pvp', icon: '🏁', label: 'PvP: Fights & Races' },
  { href: '/daily', icon: '🎡', label: 'Daily wheel & quests' },
  { href: '/events', icon: '🎟️', label: 'Events' },
  { href: '/gacha', icon: '🃏', label: 'Card gacha' },
  { href: '/trade', icon: '🤝', label: 'Trading' },
  { href: '/level-up', icon: '⬆️', label: 'Level up' },
  { href: '/feedback', icon: '✉️', label: 'Feedback to admins' },
  { href: '/chat', icon: '💬', label: 'Chat' },
  { href: '/profiles', icon: '👥', label: 'Players' },
  { href: '/rank', icon: '📊', label: 'Average World Rank' },
  { href: '/heroes', icon: '🗳️', label: 'Vote: best heroes' },
  { href: '/3d/rank', icon: '🏆', label: '3D World Rank' },
  { href: '/events/rank', icon: '🏅', label: 'Event Rank' },
  { href: '/levels/rank', icon: '🥇', label: 'Public Levels Rank' },
  { href: '/watch', icon: '🎬', label: 'Story animation' },
];

export default function Home() {
  return (
    <main className="container home">
      <section className="hero home-hero">
        <h1>Time Crystal</h1>
        <p>The Time Crystal has shattered. Pick a hero, fight through the broken timelines, and bring the shards home.</p>
        <WalletBar />
        <div className="home-buttons">
          {BUTTONS.map((b) => (
            <Link key={b.href} href={b.href} className={`home-button${'main' in b && b.main ? ` main main-${b.main}` : ''}`}>
              <span aria-hidden="true">{b.icon}</span>
              {b.label}
            </Link>
          ))}
        </div>
        <p className="home-nudge">
          🧱 <b>Try the public levels!</b> Hundreds of levels made by players, new ones every day, with their own world records and a rank. <Link href="/levels">Play one now</Link>, or <Link href="/levels">make your own</Link>.
        </p>
        <WhatsNewButton />
      </section>
    </main>
  );
}
