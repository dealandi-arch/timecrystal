'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { CharacterSelectScreen } from '../rpg/TimeCrystalRPG';
import { CHARACTERS, type Appearance } from '../rpg/pixelArt';
import { useProfile } from '../profile/ProfileContext';
import { useProgression } from '../profile/ProgressionContext';
import { shownName } from '../profile/displayName';
import { ISLANDS } from './atlas';
import { PROFICIENCY, PROFICIENCY_ICON, SWITCH_COST, masteryLevel } from './economy';

// Three.js only loads when the island opens.
const WorldGame = dynamic(() => import('./WorldGame'), { ssr: false, loading: () => <p>Sailing to the islands…</p> });

// Pick a hero and you wake up wherever you left off. Changing your island hero costs Mastery Crystals.
export default function WorldHub() {
  const { profile, loading } = useProfile();
  const { levelOf } = useProgression();
  const [hero, setHero] = useState<string | null>(null);
  const [appearance, setAppearance] = useState<Appearance>('human');
  const [saved, setSaved] = useState<{ hero: string | null; crystals: number; mastery: Record<string, number> } | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // a stable "me", so the world doesn't restart every time this page redraws
  const meId = profile?.id ?? null;
  const meName = profile ? shownName(profile) : null;
  const me = useMemo(() => (meId && meName ? { id: meId, name: meName } : null), [meId, meName]);

  // the island is invite-only: admins, and the players an admin lets in
  const [access, setAccess] = useState<{ allowed: boolean; signedIn: boolean; tier: string | null } | null>(null);
  useEffect(() => {
    if (loading) return;
    fetch('/api/world/access', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setAccess(d))
      .catch(() => setAccess({ allowed: false, signedIn: !!meId, tier: null }));
  }, [loading, meId]);

  const loadSaved = useCallback(async () => {
    if (!meId) return setSaved(null);
    try {
      const r = await fetch('/api/world', { cache: 'no-store' });
      if (r.ok) {
        const d = await r.json();
        setSaved({ hero: d.hero ?? null, crystals: d.crystals ?? 0, mastery: d.mastery ?? {} });
      }
    } catch {
      /* not known yet */
    }
  }, [meId]);
  useEffect(() => {
    if (!loading) void loadSaved();
  }, [loading, loadSaved]);

  async function enter(id: string) {
    setProblem(null);
    if (!me) return setHero(id); // guests can swap freely; nothing is kept on a server
    setBusy(true);
    try {
      const r = await fetch('/api/world/act', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'hero', hero: id }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return setProblem(d?.error ?? 'Couldn’t pick that hero.');
      setSaved({ hero: id, crystals: d.crystals ?? saved?.crystals ?? 0, mastery: saved?.mastery ?? {} });
      setPending(null);
      setHero(id);
    } catch {
      setProblem('No connection.');
    } finally {
      setBusy(false);
    }
  }
  function choose(id: string) {
    if (me && saved?.hero && saved.hero !== id) setPending(id);
    else void enter(id);
  }

  if (loading || !access) return <p>Loading…</p>;
  if (!access.allowed)
    return (
      <div className="world-locked">
        <h2>🏝 The Island is invite-only</h2>
        <p>
          {access.signedIn
            ? 'Right now the island world is open to admins and the players they invite. Ask an admin to let you in, and you’ll get a notification when they do.'
            : 'Sign in first. The island world is open to admins and the players they invite.'}
        </p>
      </div>
    );
  if (!hero) {
    const nameOf = (id: string | null | undefined) => CHARACTERS.find((c) => c.id === id)?.name ?? id;
    return (
      <div>
        <p>
          Explore {ISLANDS.length} islands in one shared world, far apart across the sea. Swim, fly or buy a boat to get around (the only warp is a rare Warp Crystal card). Every town has a shop, a navigator, a healer, a tailor, a blacksmith, a bounty master, a guide and a card keeper. Every monster lives in its own habitat, and you can jump your way up the landmarks. Some say a secret island hides in the mist.
          {!profile && ' Sign in to be seen by other players, chat, collect item cards and keep your progress on your profile; as a guest it’s kept in this browser.'}
        </p>
        {me && saved?.hero && (
          <p className="gacha-fine">
            Your island hero is <b>{nameOf(saved.hero)}</b> ({PROFICIENCY_ICON[masteryLevel(saved.mastery[saved.hero] ?? 0)]} {PROFICIENCY[masteryLevel(saved.mastery[saved.hero] ?? 0)]}). Changing to another hero costs 💠{SWITCH_COST} Mastery Crystals (you have 💠{saved.crystals}).{' '}
            <button className="ability-btn" disabled={busy} onClick={() => void enter(saved.hero!)}>
              ▶ Play as {nameOf(saved.hero)}
            </button>
          </p>
        )}
        {problem && <p className="event-error">{problem}</p>}
        {pending && (
          <div className="world-confirm">
            <p>
              Switch your island hero from <b>{nameOf(saved?.hero)}</b> to <b>{nameOf(pending)}</b> for 💠{SWITCH_COST}?
            </p>
            <button className="ability-btn" disabled={busy || (saved?.crystals ?? 0) < SWITCH_COST} onClick={() => void enter(pending)}>
              {(saved?.crystals ?? 0) < SWITCH_COST ? `Not enough crystals (💠${saved?.crystals ?? 0})` : `Switch for 💠${SWITCH_COST}`}
            </button>{' '}
            <button className="ability-btn story-skip" onClick={() => setPending(null)}>
              Keep {nameOf(saved?.hero)}
            </button>
          </div>
        )}
        <CharacterSelectScreen appearance={appearance} onAppearanceChange={setAppearance} showNemesis={false} onChoose={choose} />
      </div>
    );
  }
  return (
    <WorldGame
      heroId={hero}
      appearance={appearance}
      heroLevel={levelOf(hero)}
      me={me}
      onChangeHero={() => {
        setHero(null);
        void loadSaved();
      }}
    />
  );
}
