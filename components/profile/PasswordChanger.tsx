'use client';

import { useState } from 'react';

// On your own profile: change your password (current one first, then the new one twice).
export default function PasswordChanger() {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [peek, setPeek] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  async function save() {
    setNote(null);
    if (!current || !next) return setNote({ ok: false, text: 'Fill in both passwords.' });
    if (next !== again) return setNote({ ok: false, text: 'The new passwords don’t match.' });
    setBusy(true);
    try {
      const r = await fetch('/api/auth/password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ current, next }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) setNote({ ok: false, text: d?.error ?? 'That didn’t work.' });
      else {
        setNote({ ok: true, text: d.message ?? 'Password changed.' });
        setCurrent('');
        setNext('');
        setAgain('');
      }
    } catch {
      setNote({ ok: false, text: 'No connection.' });
    } finally {
      setBusy(false);
    }
  }

  if (!open)
    return (
      <div>
        <button className="ability-btn profile-edit-avatar" onClick={() => setOpen(true)}>
          🔑 Change password
        </button>
        {note?.ok && <p className="event-ok">{note.text}</p>}
      </div>
    );
  const type = peek ? 'text' : 'password';
  return (
    <div className="password-changer">
      <label>
        Current password
        <input type={type} value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />
      </label>
      <label>
        New password (8 or more characters)
        <input type={type} value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" />
      </label>
      <label>
        New password again
        <input
          type={type}
          value={again}
          onChange={(e) => setAgain(e.target.value)}
          autoComplete="new-password"
          onKeyDown={(e) => {
            if (e.key === 'Enter') void save();
          }}
        />
      </label>
      <label className="password-peek">
        <input type="checkbox" checked={peek} onChange={(e) => setPeek(e.target.checked)} /> 👁 Show passwords
      </label>
      {note && <p className={note.ok ? 'event-ok' : 'event-error'}>{note.text}</p>}
      <div className="password-actions">
        <button className="ability-btn" disabled={busy} onClick={() => void save()}>
          {busy ? 'Saving…' : 'Save new password'}
        </button>
        <button
          className="ability-btn story-skip"
          onClick={() => {
            setOpen(false);
            setNote(null);
          }}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
