'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useProfile } from './ProfileContext';
import { RankBadge } from './RankBadge';
import Avatar from './Avatar';
import { shownName } from './displayName';
import { AVATAR_COLORS } from './avatarData';

// inline: sits in a page's top bar (the home page) instead of floating in the corner
export default function AuthWidget({ inline = false }: { inline?: boolean } = {}) {
  const { profile, loading, signUp, logIn, logOut } = useProfile();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'signup' | 'login'>('signup');
  const [nickname, setNickname] = useState('');
  const [password, setPassword] = useState('');
  const [peek, setPeek] = useState(false);
  const [avatarColor, setAvatarColor] = useState(AVATAR_COLORS[0]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [rank, setRank] = useState<number | null>(null);
  const profileId = profile?.id;
  useEffect(() => {
    setRank(null);
    if (!profileId) return;
    fetch('/api/quests?mine=1', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setRank(d.rank))
      .catch(() => {});
  }, [profileId]);

  if (loading) return null;

  if (profile) {
    return (
      <div className={`auth-widget${inline ? ' auth-inline' : ''}`}>
        <Avatar nickname={shownName(profile)} color={profile.avatarColor} pixels={profile.avatarPixels} size={28} />
        <span className="auth-nickname">{shownName(profile)}</span>
        <span className="auth-id">Initial ID {profile.id}</span>
        {rank !== null && (
          <Link href="/quests" title="Rank quests">
            <RankBadge rank={rank} />
          </Link>
        )}
        <Link href={`/profiles/${profile.id}`} className="auth-link">
          My profile
        </Link>
        <Link href="/settings" className="auth-link" title="Notifications and preferences">
          ⚙️ Preferences
        </Link>
        <Link href="/profiles" className="auth-link">
          Browse
        </Link>
        <Link href="/chat" className="auth-link">
          💬 Chat
        </Link>
        {!inline && (
          <Link href="/tutorials" className="auth-link">
            📘 Tutorials
          </Link>
        )}
        {profile.isAdmin && (
          <Link href="/admin" className="auth-link auth-admin">
            🛡 Admin
          </Link>
        )}
        <button className="auth-link" onClick={() => logOut()}>
          Log out
        </button>
      </div>
    );
  }

  async function submit() {
    setError(null);
    if (!nickname.trim() || !password) {
      setError('Enter a nickname and password.');
      return;
    }
    setBusy(true);
    const result = mode === 'signup' ? await signUp(nickname, password, avatarColor) : await logIn(nickname, password);
    setBusy(false);
    if (!result.ok) {
      setError(result.error ?? 'Something went wrong.');
      return;
    }
    setOpen(false);
    setNickname('');
    setPassword('');
  }

  return (
    <div className={`auth-widget${inline ? ' auth-inline' : ''}`}>
      {inline ? (
        <>
          <button
            className="auth-signin-btn"
            onClick={() => {
              setMode('signup');
              setOpen((v) => !v || mode !== 'signup');
            }}
          >
            Sign up
          </button>
          <button
            className="auth-link auth-login-btn"
            onClick={() => {
              setMode('login');
              setOpen((v) => !v || mode !== 'login');
            }}
          >
            Log in
          </button>
        </>
      ) : (
        <>
          <button className="auth-signin-btn" onClick={() => setOpen((v) => !v)}>
            Sign in
          </button>
          <Link href="/tutorials" className="auth-link">
            📘 Tutorials
          </Link>
        </>
      )}
      {open && (
        <div className="auth-popover">
          <div className="auth-tabs">
            <button className={mode === 'signup' ? 'active' : ''} onClick={() => setMode('signup')}>
              Sign up
            </button>
            <button className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>
              Log in
            </button>
          </div>
          <input
            type="text"
            placeholder="Nickname"
            value={nickname}
            // when signing up, letters you can't use are left out as you type
            onChange={(e) => setNickname(mode === 'signup' ? e.target.value.replace(/[^A-Za-z0-9_\- ]/g, '').replace(/^ +/, '').slice(0, 20) : e.target.value.slice(0, 40))}
            maxLength={mode === 'signup' ? 20 : 40}
            autoComplete="username"
          />
          <div className="auth-password">
            <input
              type={peek ? 'text' : 'password'}
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void submit();
              }}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            />
            <button type="button" className="auth-peek" onClick={() => setPeek((v) => !v)} aria-label={peek ? 'Hide password' : 'Show password'} title={peek ? 'Hide password' : 'Show password'}>
              {peek ? (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                  <line x1="1" y1="1" x2="23" y2="23" />
                </svg>
              ) : (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
              )}
            </button>
          </div>
          {mode === 'signup' && password && (() => {
            const score = (password.length >= 12 ? 1 : 0) + (/[A-Z]/.test(password) && /[a-z]/.test(password) ? 1 : 0) + (/[0-9]/.test(password) ? 1 : 0) + (/[^A-Za-z0-9]/.test(password) ? 1 : 0);
            const level = password.length < 8 ? 0 : Math.min(4, score + 1);
            const label = ['Too short: use 8 or more', 'Okay', 'Good', 'Strong', 'Very strong'][level];
            return (
              <div className={`auth-strength s${level}`}>
                <span />
                <small>{label}</small>
              </div>
            );
          })()}
          {mode === 'signup' && (
            <>
              <p className="auth-avatar-label">Pick an avatar color</p>
              <div className="avatar-picker">
                {AVATAR_COLORS.map((c) => (
                  <button
                    key={c}
                    className={`avatar-swatch${avatarColor === c ? ' selected' : ''}`}
                    style={{ background: c }}
                    onClick={() => setAvatarColor(c)}
                    aria-label={`Choose color ${c}`}
                  />
                ))}
              </div>
            </>
          )}
          {error && <p className="auth-error">{error}</p>}
          <button className="auth-submit-btn" disabled={busy} onClick={submit}>
            {busy ? 'Please wait...' : mode === 'signup' ? 'Create profile' : 'Log in'}
          </button>
          <p className="auth-note">No email needed. You will get a 7-digit Initial ID. There is no password recovery, so remember it.</p>
        </div>
      )}
    </div>
  );
}
