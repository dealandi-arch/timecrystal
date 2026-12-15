'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

export interface Profile {
  id: string;
  nickname: string; // username: permanent, used to log in
  displayName?: string; // what everyone sees
  nameChangedAt?: string | null;
  isAdmin?: boolean; // can open /admin and the Admin chat
  adminTier?: 'admin' | 'super' | 'ultra' | 'co' | 'godly' | null;
  email?: string | null; // optional, private: only shown to the player themselves
  avatarColor: string;
  avatarPixels?: string | null;
}

interface AuthResult {
  ok: boolean;
  error?: string;
}

interface ProfileContextValue {
  profile: Profile | null;
  loading: boolean;
  signUp: (nickname: string, password: string, avatarColor: string) => Promise<AuthResult>;
  logIn: (nickname: string, password: string) => Promise<AuthResult>;
  logOut: () => Promise<void>;
  setAvatar: (pixels: string | null, color: string) => void;
  setDisplayName: (displayName: string, changedAt: string) => void;
  setEmail: (email: string | null) => void;
  startRun: (levelId: number) => Promise<string | null>;
  submitRun: (levelId: number, timeMs: number, kills: number, secrets: number, usedAbility: boolean, ticket: string | null, replay?: unknown) => Promise<{ savedAsPersonalBest: boolean; isWorldBest: boolean; skipped?: boolean } | null>;
}

const ProfileContext = createContext<ProfileContextValue | null>(null);
const HEARTBEAT_MS = 2 * 60 * 1000;

async function parseJson(res: Response) {
  return res.json().catch(() => ({}));
}

// Who is signed in: a profile, null (nobody), or 'unknown' when the server couldn't say (busy, or no connection).
async function whoAmI(): Promise<Profile | null | 'unknown'> {
  try {
    const res = await fetch('/api/auth/me', { cache: 'no-store' });
    if (!res.ok) return 'unknown';
    const data = await res.json();
    return data && 'profile' in data ? data.profile : 'unknown';
  } catch {
    return 'unknown';
  }
}

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const signedIn = !!profile;
  const changes = useRef(0); // goes up when you log in or out, so an older, slower check can't undo it

  // While signed in, check in every few minutes so "last online" stays current.
  useEffect(() => {
    if (!signedIn) return;
    const timer = window.setInterval(() => {
      fetch('/api/auth/me').catch(() => {});
    }, HEARTBEAT_MS);
    return () => window.clearInterval(timer);
  }, [signedIn]);

  const setAvatar = useCallback((pixels: string | null, color: string) => {
    setProfile((p) => (p ? { ...p, avatarPixels: pixels, avatarColor: color } : p));
  }, []);

  const setEmail = useCallback((email: string | null) => {
    setProfile((p) => (p ? { ...p, email } : p));
  }, []);

  const setDisplayName = useCallback((displayName: string, changedAt: string) => {
    setProfile((p) => (p ? { ...p, displayName, nameChangedAt: changedAt } : p));
  }, []);

  useEffect(() => {
    let cancelled = false;
    let timer = 0;
    const waits = [1000, 2500, 6000, 15000, 30000]; // a busy server is asked again, instead of showing you as signed out
    const check = async (attempt: number) => {
      const before = changes.current;
      const who = await whoAmI();
      if (cancelled || changes.current !== before) {
        if (!cancelled) setLoading(false);
        return;
      }
      if (who !== 'unknown') {
        setProfile(who);
        setLoading(false);
        return;
      }
      if (attempt >= 1) setLoading(false);
      if (attempt < waits.length) timer = window.setTimeout(() => void check(attempt + 1), waits[attempt]);
    };
    void check(0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  const signUp = useCallback(async (nickname: string, password: string, avatarColor: string): Promise<AuthResult> => {
    let res: Response;
    try {
      res = await fetch('/api/auth/signup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nickname, password, avatarColor }) });
    } catch {
      return { ok: false, error: 'No connection. Check your internet and try again.' };
    }
    const data = await parseJson(res);
    if (!res.ok || !data?.profile) return { ok: false, error: data?.error ?? 'The server didn’t answer properly. Try again in a moment.' };
    changes.current++;
    setProfile(data.profile);
    // make sure the browser really kept the sign-in, so you don't find out on the next page
    if ((await whoAmI()) === null) {
      changes.current++;
      setProfile(null);
      return { ok: false, error: 'Your browser didn’t keep the sign-in. Allow cookies for this site (and leave private mode), then try again.' };
    }
    return { ok: true };
  }, []);

  const logIn = useCallback(async (nickname: string, password: string): Promise<AuthResult> => {
    let res: Response;
    try {
      res = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nickname, password }) });
    } catch {
      return { ok: false, error: 'No connection. Check your internet and try again.' };
    }
    const data = await parseJson(res);
    if (!res.ok || !data?.profile) return { ok: false, error: data?.error ?? 'The server didn’t answer properly. Try again in a moment.' };
    changes.current++;
    setProfile(data.profile);
    // make sure the browser really kept the sign-in, so you don't find out on the next page
    if ((await whoAmI()) === null) {
      changes.current++;
      setProfile(null);
      return { ok: false, error: 'Your browser didn’t keep the sign-in. Allow cookies for this site (and leave private mode), then try again.' };
    }
    return { ok: true };
  }, []);

  const logOut = useCallback(async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    changes.current++;
    setProfile(null);
  }, []);

  // A signed start ticket from the server: finished runs bring it back to prove they really happened.
  const startRun = useCallback(async (levelId: number): Promise<string | null> => {
    try {
      const res = await fetch('/api/runs/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ levelId }) });
      const data = await parseJson(res);
      return typeof data?.ticket === 'string' ? data.ticket : null;
    } catch {
      return null;
    }
  }, []);

  const submitRun = useCallback(
    async (levelId: number, timeMs: number, kills: number, secrets: number, usedAbility: boolean, ticket: string | null, replay?: unknown) => {
      const res = await fetch('/api/runs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ levelId, timeMs, kills, secrets, usedAbility, ticket, replay })
      });
      if (!res.ok) return null;
      return parseJson(res) as Promise<{ savedAsPersonalBest: boolean; isWorldBest: boolean; skipped?: boolean }>;
    },
    []
  );

  const value = useMemo(
    () => ({ profile, loading, signUp, logIn, logOut, startRun, submitRun, setAvatar, setDisplayName, setEmail }),
    [profile, loading, signUp, logIn, logOut, startRun, submitRun, setAvatar, setDisplayName, setEmail]
  );

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfile(): ProfileContextValue {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error('useProfile must be used within a ProfileProvider');
  return ctx;
}
