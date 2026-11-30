'use client';

import { useCallback, useEffect, useState } from 'react';
import { useProfile } from './ProfileContext';

interface Item {
  id: number;
  kind: string;
  message: string;
  status: 'open' | 'done';
  reply: string | null;
  createdAt: string;
}

export default function FeedbackForm() {
  const { profile, loading } = useProfile();
  const [kind, setKind] = useState('idea');
  const [message, setMessage] = useState('');
  const [items, setItems] = useState<Item[]>([]);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch('/api/feedback', { cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    if (res.ok) setItems(data.items);
    else setNote({ ok: false, text: data?.error ?? 'Could not load your messages.' });
  }, []);
  useEffect(() => {
    if (profile) load();
  }, [profile, load]);

  async function send() {
    setBusy(true);
    setNote(null);
    const res = await fetch('/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind, message }) });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setNote({ ok: false, text: data?.error ?? 'Your message wasn’t sent.' });
    setMessage('');
    setNote({ ok: true, text: 'Sent to the admins. You’ll get a notification if they reply.' });
    load();
  }

  if (loading) return <p>Loading…</p>;
  if (!profile) return <p>Sign in to send feedback to the admins.</p>;
  return (
    <div>
      <div className="feedback-form">
        <label>
          What is it?{' '}
          <select value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="idea">💡 An idea</option>
            <option value="bug">🐞 Something is broken</option>
            <option value="report">🚩 A report about a player</option>
            <option value="other">✉️ Something else</option>
          </select>
        </label>
        <p>
          <textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={1000} placeholder="Tell the admins…" aria-label="Your message" />
        </p>
        <button className="ability-btn" disabled={busy || message.trim().length < 5} onClick={send}>
          Send to the admins
        </button>
      </div>
      {note && <p className={note.ok ? 'event-ok' : 'event-error'}>{note.text}</p>}
      {items.length > 0 && <h2>Your messages</h2>}
      {items.map((i) => (
        <div key={i.id} className="feedback-item">
          <small>
            {new Date(i.createdAt).toLocaleString()} · {i.status === 'done' ? 'Answered' : 'Waiting'}
          </small>
          <p>{i.message}</p>
          {i.reply && <p className="feedback-reply">Admin: {i.reply}</p>}
        </div>
      ))}
    </div>
  );
}
