'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useProfile } from '../profile/ProfileContext';
import { ASK_EVERY_MS, ASK_KEY, enablePush, pushSupported, syncPush } from './client';

// The first time a signed-in player comes in, ask to turn on notifications. "Not now" asks again 5 days later.
// It can be turned on any time in Preferences.
export default function NotifyAsk() {
  const { profile } = useProfile();
  const [show, setShow] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (!profile || !pushSupported()) return;
    if (Notification.permission === 'granted') {
      void syncPush(); // already allowed: keep this browser signed up
      return;
    }
    if (Notification.permission === 'denied') return;
    let asked = 0;
    try {
      asked = Number(window.localStorage.getItem(ASK_KEY)) || 0;
    } catch {
      /* no storage */
    }
    if (Date.now() - asked < ASK_EVERY_MS) return;
    const t = setTimeout(() => setShow(true), 2500); // let the page settle first
    return () => clearTimeout(t);
  }, [profile]);

  const later = () => {
    try {
      window.localStorage.setItem(ASK_KEY, String(Date.now()));
    } catch {
      /* no storage */
    }
    setShow(false);
  };
  if (!show) return null;
  return (
    <div className="notify-ask" role="dialog" aria-label="Turn on notifications">
      <b>🔔 Turn on notifications?</b>
      <p>Hear about battle challenges, your finals, chat and notices from the admins, even when Time Crystal is closed.</p>
      {note && <p className="event-error">{note}</p>}
      <div className="notify-ask-buttons">
        <button
          className="auth-signin-btn"
          onClick={async () => {
            const r = await enablePush();
            if (r.ok) setShow(false);
            else {
              setNote(r.message);
              later();
            }
          }}
        >
          Enable
        </button>
        <button className="auth-link" onClick={later}>
          Not now
        </button>
        <Link href="/settings" className="notify-ask-more" onClick={later}>
          Choose what
        </Link>
      </div>
    </div>
  );
}
