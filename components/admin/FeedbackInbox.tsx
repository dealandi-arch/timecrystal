'use client';

import { useCallback, useEffect, useState } from 'react';

interface Item {
  id: number;
  kind: string;
  message: string;
  status: 'open' | 'done';
  reply: string | null;
  createdAt: string;
  from?: string;
}

const KIND_ICON: Record<string, string> = { idea: '💡', bug: '🐞', report: '🚩', other: '✉️' };

// Players' feedback, for every admin tier to read and answer.
export default function FeedbackInbox() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [replies, setReplies] = useState<Record<number, string>>({});
  const [showDone, setShowDone] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch('/api/feedback?inbox=1', { cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    if (res.ok) setItems(data.items);
    else setError(data?.error ?? 'Could not load feedback.');
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  async function act(body: Record<string, unknown>) {
    setError(null);
    const res = await fetch('/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) setError(data?.error ?? 'That didn’t work.');
    load();
  }

  const open = items?.filter((i) => i.status === 'open') ?? [];
  const shown = showDone ? items ?? [] : open;
  return (
    <section>
      <h2>✉️ Feedback ({open.length} waiting)</h2>
      {error && <p className="event-error">{error}</p>}
      <label>
        <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /> Show answered ones too
      </label>
      {items && shown.length === 0 && <p className="gacha-fine">Nothing waiting.</p>}
      {shown.map((i) => (
        <div key={i.id} className="feedback-item">
          <strong>
            {KIND_ICON[i.kind]} {i.from} <small>· {new Date(i.createdAt).toLocaleString()}</small>
          </strong>
          <p>{i.message}</p>
          {i.reply && <p className="feedback-reply">{i.reply}</p>}
          {i.status === 'open' && (
            <div className="event-code">
              <input value={replies[i.id] ?? ''} onChange={(e) => setReplies((r) => ({ ...r, [i.id]: e.target.value }))} placeholder="Reply to the player" aria-label="Reply" maxLength={1000} />
              <button className="ability-btn" disabled={!replies[i.id]?.trim()} onClick={() => act({ action: 'reply', id: i.id, reply: replies[i.id] })}>
                Send reply
              </button>
              <button className="ability-btn story-skip" onClick={() => act({ action: 'done', id: i.id })}>
                Mark done
              </button>
            </div>
          )}
        </div>
      ))}
    </section>
  );
}
