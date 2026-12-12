import type { Metadata } from 'next';
import Link from 'next/link';
import { GUIDE_GROUPS } from '../../components/tutorials';

export const metadata: Metadata = { title: 'Tutorials' };

// How everything works, grouped like the home page. Each group has its own anchor (/tutorials#events).
export default function TutorialsPage() {
  return (
    <main className="container tutorials">
      <Link href="/" className="back-link">
        ← Back home
      </Link>
      <h1>📘 Tutorials</h1>
      <p>Everything in Time Crystal, a few steps each. Pick a group, or scroll.</p>
      <nav className="tutorial-index">
        {GUIDE_GROUPS.map((g) => (
          <a key={g.id} href={`#${g.id}`} className="auth-link">
            {g.icon} {g.title}
          </a>
        ))}
      </nav>
      {GUIDE_GROUPS.map((g) => (
        <section key={g.id} id={g.id} className="tutorial-group">
          <h2>
            {g.icon} {g.title}
          </h2>
          <p className="tutorial-blurb">{g.blurb}</p>
          <div className="tutorial-cards">
            {g.guides.map((guide) => (
              <article key={guide.id} id={`${g.id}-${guide.id}`} className="tutorial-card">
                <h3>
                  {guide.icon} {guide.title}
                </h3>
                <ol>
                  {guide.steps.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ol>
                {guide.href !== '/' && (
                  <Link href={guide.href} className="tutorial-go">
                    Go to {guide.title} →
                  </Link>
                )}
              </article>
            ))}
          </div>
        </section>
      ))}
    </main>
  );
}
