'use client';

import { useState } from 'react';

// Co-Godly and Godly Admins: send a notice to every player. It pops up on the site, and on the phones and computers
// of everyone who turned on notifications.
export default function NoticeSender() {
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  async function send() {
    if (!title.trim() || !message.trim()) return setNote({ ok: false, text: 'Write a title and a message.' });
    if (!window.confirm(`Send “${title.trim()}” to every player?`)) return;
    setBusy(true);
    setNote(null);
    const r = await fetch('/api/admin/notice', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title, message }) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    setNote({ ok: r.ok, text: d.message ?? d.error ?? 'That didn’t work.' });
    if (r.ok) {
      setTitle('');
      setMessage('');
    }
  }
  return (
    <section className="notice-sender">
      <h2>📣 Send a notice to everyone</h2>
      <input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder="Title (e.g. Double XP weekend!)" aria-label="Notice title" />
      <textarea value={message} maxLength={500} rows={3} onChange={(e) => setMessage(e.target.value)} placeholder="Your message" aria-label="Notice message" />
      <button className="ability-btn" disabled={busy} onClick={() => void send()}>
        {busy ? 'Sending…' : '📣 Send notice'}
      </button>
      {note && <p className={note.ok ? 'event-ok' : 'event-error'}>{note.text}</p>}
    </section>
  );
}
