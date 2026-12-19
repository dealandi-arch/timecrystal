'use client';

import { useCallback, useEffect, useState } from 'react';
import { useProfile } from '../profile/ProfileContext';
import { loadSettings, persistSettings } from '../rpg/settings';
import { type PushState, disablePush, enablePush, pushState } from './client';

type Topic = 'chat' | 'challenge' | 'league' | 'notice' | 'other';
const TOPICS: { id: Topic; icon: string; label: string; blurb: string }[] = [
  { id: 'challenge', icon: '⚔️', label: 'Battle challenges', blurb: 'Someone challenges you to a Player Fight or a race, or a Cup of Unity match is ready.' },
  { id: 'league', icon: '🏅', label: 'Divisions & finals', blurb: 'Promotions, finals to play, reminders and results.' },
  { id: 'notice', icon: '📣', label: 'Notices from the admins', blurb: 'News and notices for everyone.' },
  { id: 'chat', icon: '💬', label: 'Chat', blurb: 'New chat messages (at most one every 5 minutes).' },
  { id: 'other', icon: '🔔', label: 'Everything else', blurb: 'Rewards, warnings, the Island, trades and more.' },
];

// Animations on or off, for everyone (signed in or not), kept in this browser.
export function AnimationChoice() {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => setOn(loadSettings().animations), []);
  return (
    <section className="prefs">
      <h2>🎬 Animations</h2>
      <label className="settings-row">
        <input
          type="checkbox"
          checked={on ?? true}
          disabled={on === null}
          onChange={(e) => {
            setOn(e.target.checked);
            persistSettings({ ...loadSettings(), animations: e.target.checked });
          }}
        />
        <span>
          <strong>Show animations</strong>
          <small>Special-attack cinematics, the loading screen and moving effects. Turn this off for no animations: attacks just hit straight away.</small>
        </span>
      </label>
    </section>
  );
}

// Notifications: turn them on or off in this browser, and choose which kinds you get (on all your devices).
export default function Preferences() {
  const { profile } = useProfile();
  const [state, setState] = useState<PushState | null>(null);
  const [prefs, setPrefs] = useState<Record<Topic, boolean> | null>(null);
  const [devices, setDevices] = useState(0);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setState(await pushState());
    const d = await fetch('/api/push', { cache: 'no-store' })
      .then((r) => r.json())
      .catch(() => null);
    if (d) {
      setPrefs(d.prefs);
      setDevices(d.devices ?? 0);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load, profile]);

  if (!profile) return <p>Sign in (at the top of the home page) to choose your notifications.</p>;
  const post = async (body: Record<string, unknown>) => {
    const r = await fetch('/api/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    return { ok: r.ok, d };
  };

  return (
    <section className="prefs">
      <h2>🔔 Notifications</h2>
      <p>Get told about challenges, your finals, chat and notices on this phone or computer, even when Time Crystal is closed.</p>
      <p>
        This browser:{' '}
        <b>
          {state === null ? '…' : state === 'on' ? '✅ On' : state === 'off' ? 'Off' : state === 'denied' ? '🚫 Blocked' : 'Can’t show notifications'}
        </b>
        {devices > 0 && <small> · on for {devices} of your device{devices === 1 ? '' : 's'}</small>}
      </p>
      {state === 'denied' && <p className="gacha-fine">You blocked notifications for this site. Allow them in your browser’s site settings (the 🔒 next to the address), then come back.</p>}
      {state === 'unsupported' && <p className="gacha-fine">This browser can’t show notifications. On an iPhone or iPad, tap Share → Add to Home Screen, then open Time Crystal from there.</p>}
      <div className="prefs-buttons">
        {state === 'off' && (
          <button
            className="auth-signin-btn"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const r = await enablePush();
              setNote({ ok: r.ok, text: r.message });
              setBusy(false);
              void load();
            }}
          >
            Enable notifications
          </button>
        )}
        {state === 'on' && (
          <>
            <button
              className="ability-btn"
              disabled={busy}
              onClick={async () => {
                const { ok, d } = await post({ action: 'test' });
                setNote({ ok, text: d.message ?? d.error ?? 'Sent.' });
              }}
            >
              Send me a test
            </button>
            <button
              className="ability-btn story-skip"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                await disablePush();
                setNote({ ok: true, text: 'Notifications are off in this browser.' });
                setBusy(false);
                void load();
              }}
            >
              Turn off in this browser
            </button>
          </>
        )}
      </div>
      {note && <p className={note.ok ? 'event-ok' : 'event-error'}>{note.text}</p>}
      {prefs && (
        <>
          <h3>What to tell you about</h3>
          <div className="prefs-topics">
            {TOPICS.map((t) => (
              <label key={t.id} className="settings-row">
                <input
                  type="checkbox"
                  checked={prefs[t.id]}
                  onChange={async (e) => {
                    const next = { ...prefs, [t.id]: e.target.checked };
                    setPrefs(next);
                    const { ok, d } = await post({ action: 'prefs', prefs: next });
                    if (!ok && devices > 0) setNote({ ok: false, text: d.error ?? 'Not saved.' });
                  }}
                />
                <span>
                  <strong>
                    {t.icon} {t.label}
                  </strong>
                  <small>{t.blurb}</small>
                </span>
              </label>
            ))}
          </div>
          {devices === 0 && <p className="gacha-fine">Your choices are saved once notifications are on in a browser.</p>}
        </>
      )}
    </section>
  );
}
