'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useProfile } from '../profile/ProfileContext';

type Challenge = { id: number; kind: 'race' | 'arena'; opponent: { name: string } | null; status: string };

const TOURNAMENT_POLL_MS = 20000;
type Pending = { id: number; tournament: string; opponent: string; playing: boolean; here: boolean; secondsLeft: number };
const POLL_MS = 8000;
const FAST_POLL_MS = 2000; // while a challenge you sent is waiting, so you're pulled in quickly when it's accepted

// Shows on every page (home included) for signed-in players:
//  - a challenge sent to you pops up with Accept / Decline (it stays open for 10 minutes),
//  - a challenge you sent that gets accepted while you're elsewhere takes you straight into the match
//    (a Player Fight starts with picking your hero).
export default function ChallengeWatcher() {
  const { profile } = useProfile();
  const router = useRouter();
  const pathname = usePathname();
  const [incoming, setIncoming] = useState<Challenge[]>([]);
  const [busy, setBusy] = useState(false);
  const [hidden, setHidden] = useState<number[]>([]);
  const [waitingOnReply, setWaitingOnReply] = useState(false);
  const entered = useRef<Set<number>>(new Set());
  const [pending, setPending] = useState<Pending | null>(null);
  const [snoozed, setSnoozed] = useState<number | null>(null);

  // Live tournaments: this also moves them along, and tells you when your match is on.
  useEffect(() => {
    if (!profile) return;
    const look = async () => {
      try {
        const res = await fetch('/api/kdv/pending', { cache: 'no-store' });
        setPending(res.ok ? (await res.json()).match ?? null : null);
      } catch {
        /* offline: try again next time */
      }
    };
    look();
    const timer = window.setInterval(look, TOURNAMENT_POLL_MS);
    return () => window.clearInterval(timer);
  }, [profile]);

  const check = useCallback(async () => {
    try {
      const res = await fetch('/api/pvp/challenge', { cache: 'no-store' });
      const data = await res.json();
      setIncoming(data.challenges ?? []);
      setWaitingOnReply(((data.outgoing ?? []) as Challenge[]).some((m) => m.status === 'waiting'));
      // My challenge was accepted: go to the match (once per match; the PvP page handles it from there).
      for (const m of (data.outgoing ?? []) as Challenge[]) {
        if (m.status === 'ready' && !entered.current.has(m.id) && !pathname.startsWith('/pvp')) {
          entered.current.add(m.id);
          router.push(`/pvp?match=${m.id}`);
          return;
        }
      }
    } catch {
      /* offline: try again next time */
    }
  }, [pathname, router]);

  useEffect(() => {
    if (!profile) return;
    check();
    const timer = window.setInterval(check, waitingOnReply ? FAST_POLL_MS : POLL_MS);
    const onFocus = () => check();
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [profile, check, waitingOnReply]);

  const shown = incoming.filter((c) => !hidden.includes(c.id));
  if (profile && pending && pending.id !== snoozed && !pathname.startsWith('/kdv') && !pathname.startsWith('/pvp') && shown.length === 0) {
    return (
      <div className="challenge-pop" role="alertdialog" aria-label="Tournament match">
        <strong>🏆 {pending.tournament}</strong>
        <span>
          Your match against {pending.opponent} is {pending.playing ? 'being played' : `on. Arrive within ${Math.max(1, Math.ceil(pending.secondsLeft / 60))} min or you lose`}.
        </span>
        <div>
          <button className="ability-btn" onClick={() => router.push('/kdv?tab=tournaments')}>
            Go to it
          </button>
          <button className="ability-btn story-skip" onClick={() => setSnoozed(pending.id)}>
            Hide
          </button>
        </div>
      </div>
    );
  }
  if (!profile || pathname.startsWith('/pvp') || shown.length === 0) return null;
  const c = shown[0];

  async function accept() {
    setBusy(true);
    const res = await fetch('/api/pvp/challenge', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'accept', matchId: c.id }) });
    setBusy(false);
    if (res.ok) {
      entered.current.add(c.id);
      router.push(`/pvp?match=${c.id}`);
    } else {
      setHidden((h) => [...h, c.id]);
      check();
    }
  }

  async function decline() {
    setHidden((h) => [...h, c.id]);
    await fetch('/api/pvp/leave', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ matchId: c.id }) }).catch(() => {});
  }

  return (
    <div className="challenge-pop" role="alertdialog" aria-label="Challenge">
      <strong>⚔️ {c.opponent?.name ?? 'A player'} challenged you!</strong>
      <span>{c.kind === 'arena' ? 'A Player Fight (PvP): pick a hero and fight.' : 'A live time race.'}</span>
      <div>
        <button className="ability-btn" disabled={busy} onClick={accept}>
          Accept
        </button>
        <button className="ability-btn story-skip" onClick={decline}>
          Decline
        </button>
      </div>
    </div>
  );
}
