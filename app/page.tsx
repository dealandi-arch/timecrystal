import Link from 'next/link';
import WalletBar from '../components/profile/WalletBar';
import AuthWidget from '../components/profile/AuthWidget';
import { WhatsNewButton } from '../components/UpdateLog';

// The home page: your account along the top, the three main ways to play, then everything else in groups, each with
// a link to its tutorial.
type Item = { href: string; icon: string; label: string; note?: string };
const MAIN: (Item & { main: string })[] = [
  { href: '/play', icon: '⚔️', label: 'Basic levels', note: 'Pick a hero and clear the levels', main: 'play' },
  { href: '/levels', icon: '🧱', label: 'Public levels', note: 'Levels made by players, new every day', main: 'levels' },
  { href: '/world', icon: '🏝', label: 'The Island', note: 'A 3D world of strange islands', main: 'island' },
];
const GROUPS: { id: string; icon: string; title: string; items: Item[] }[] = [
  {
    id: 'events',
    icon: '🎟️',
    title: 'Events',
    items: [
      { href: '/events', icon: '🎟️', label: 'Events', note: 'Tryouts and special levels' },
      { href: '/world-tour', icon: '🌍', label: 'World Tour', note: 'Collect country heroes' },
      { href: '/kdv', icon: '🏆', label: 'Cup of Unity', note: 'Team battle card game' },
      { href: '/daily', icon: '🎡', label: 'Daily wheel & quests', note: 'A free spin every day' },
      { href: '/events/rank', icon: '🏅', label: 'Event Rank' },
    ],
  },
  {
    id: 'worlds',
    icon: '🌐',
    title: 'Worlds & kingdoms',
    items: [
      { href: '/regnum', icon: '👑', label: 'Regnum', note: 'Rule a kingdom' },
      { href: '/nations', icon: '🗺', label: 'Nations', note: 'One live map for everyone' },
      { href: '/world', icon: '🏝', label: 'The Island', note: 'Invite-only 3D world' },
    ],
  },
  {
    id: 'modes',
    icon: '🎮',
    title: 'More ways to play',
    items: [
      { href: '/royale', icon: '🏟️', label: 'Crystal Royale', note: 'Battle royale with friends' },
      { href: '/academy', icon: '⛩', label: 'Daisanshinkan Academy', note: 'Classes, grades, houses' },
      { href: '/story', icon: '📖', label: 'Story mode' },
      { href: '/paths', icon: '🗺️', label: 'Paths', note: '6 stories' },
      { href: '/3d', icon: '🧊', label: '3D maps' },
      { href: '/craze', icon: '👾', label: 'Multienemy Craze' },
      { href: '/watch', icon: '🎬', label: 'Story animation' },
    ],
  },
  {
    id: 'heroes',
    icon: '🃏',
    title: 'Heroes & money',
    items: [
      { href: '/gacha', icon: '🃏', label: 'Card gacha', note: 'Summon heroes' },
      { href: '/level-up', icon: '⬆️', label: 'Level up', note: 'Make heroes stronger' },
      { href: '/trade', icon: '🤝', label: 'Trading' },
      { href: '/exchange', icon: '💱', label: 'Currency exchange' },
      { href: '/heroes', icon: '🗳️', label: 'Vote: best heroes' },
    ],
  },
  {
    id: 'community',
    icon: '👥',
    title: 'Community',
    items: [
      { href: '/profiles', icon: '👥', label: 'Players' },
      { href: '/chat', icon: '💬', label: 'Chat' },
      { href: '/feedback', icon: '✉️', label: 'Feedback to admins' },
    ],
  },
];
// where division points come from, under the big Divisions card
const DIVISION_WAYS: Item[] = [
  { href: '/pvp', icon: '🏁', label: 'Race tracks & Player Fights' },
  { href: '/rift', icon: '🌀', label: 'Rift Run' },
  { href: '/stack', icon: '💎', label: 'Crystal Stack' },
  { href: '/regnum', icon: '👑', label: 'Regnum Glory' },
];
const RANKS: Item[] = [
  { href: '/quests', icon: '📜', label: 'Rank quests', note: 'Go up a rank for good' },
  { href: '/rank', icon: '📊', label: 'Average World Rank' },
  { href: '/3d/rank', icon: '🏆', label: '3D World Rank' },
  { href: '/levels/rank', icon: '🥇', label: 'Public Levels Rank' },
];

const Tile = ({ item }: { item: Item }) => (
  <Link href={item.href} className="home-tile">
    <span className="home-tile-icon" aria-hidden="true">
      {item.icon}
    </span>
    <span className="home-tile-text">
      <b>{item.label}</b>
      {item.note && <small>{item.note}</small>}
    </span>
  </Link>
);

export default function Home() {
  return (
    <main className="container home">
      <header className="home-top">
        <Link href="/" className="home-logo">
          💠 Time Crystal
        </Link>
        <nav className="home-top-links">
          <Link href="/tutorials" className="auth-link home-tutorials">
            📘 Tutorials
          </Link>
          <AuthWidget inline />
        </nav>
      </header>

      <section className="hero home-hero">
        <h1>Time Crystal</h1>
        <p>The Time Crystal has shattered. Pick a hero, fight through the broken timelines, and bring the shards home.</p>
        <WalletBar />
        <div className="home-main">
          {MAIN.map((b) => (
            <Link key={b.href} href={b.href} className={`home-button main main-${b.main}`}>
              <span aria-hidden="true">{b.icon}</span>
              <span className="home-main-text">
                {b.label}
                <small>{b.note}</small>
              </span>
            </Link>
          ))}
        </div>
        <p className="home-nudge">
          🧱 <b>Try the public levels!</b> Hundreds of levels made by players, new ones every day, with their own world records and a rank. <Link href="/levels">Play one now</Link>, or <Link href="/levels/new">make your own</Link>.
        </p>
        <WhatsNewButton />
      </section>

      <section className="home-group home-compete">
        <div className="home-group-head">
          <h2>🏅 Compete</h2>
          <Link href="/tutorials#compete" className="home-howto">
            📘 How it works
          </Link>
        </div>
        <Link href="/league" className="home-divisions">
          <span className="home-divisions-icon" aria-hidden="true">
            🏅
          </span>
          <span className="home-divisions-text">
            <b>Divisions</b>
            <small>Everyone is in one. Score points each 14-day season to go up, and stay out of the bottom to avoid the drop.</small>
          </span>
          <span className="home-divisions-go">Open my division →</span>
        </Link>
        <p className="home-steps-title">Score division points five ways:</p>
        <div className="home-tiles">
          {DIVISION_WAYS.map((i) => (
            <Tile key={i.href} item={i} />
          ))}
        </div>
        <p className="home-steps-title">Ranks and records:</p>
        <div className="home-tiles">
          {RANKS.map((i) => (
            <Tile key={i.href} item={i} />
          ))}
        </div>
      </section>

      {GROUPS.map((g) => (
        <section key={g.id} className="home-group">
          <div className="home-group-head">
            <h2>
              {g.icon} {g.title}
            </h2>
            <Link href={`/tutorials#${g.id}`} className="home-howto">
              📘 How it works
            </Link>
          </div>
          <div className="home-tiles">
            {g.items.map((i) => (
              <Tile key={i.href} item={i} />
            ))}
          </div>
        </section>
      ))}
    </main>
  );
}
