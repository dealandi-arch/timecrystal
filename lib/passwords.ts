import bcrypt from 'bcryptjs';
import { getSupabase } from './supabase';

// Passwords: hashed with bcrypt (stronger for new and returning players), checked in the same time whether or not
// the nickname exists, and too many wrong guesses lock that nickname (and that connection) for a while.

export const HASH_COST = 12;
export const MIN_PASSWORD = 8;
const MAX_BYTES = 72; // bcrypt only reads the first 72 bytes
const COMMON = new Set(['password', 'password1', 'password123', '12345678', '123456789', '1234567890', 'qwertyui', 'qwerty123', 'iloveyou', '11111111', '00000000', 'abcdefgh', 'abc12345', 'letmein1', 'timecrystal', 'football', 'baseball', 'superman', 'princess', 'sunshine', 'welcome1', 'admin123', 'minecraft', 'roblox123']);

export const hashPassword = (password: string) => bcrypt.hash(password, HASH_COST);

// a hash of nothing, so a wrong nickname takes as long as a wrong password
const DUMMY = bcrypt.hashSync('not-a-real-password', HASH_COST);
export async function checkPassword(password: string, hash: string | null | undefined): Promise<boolean> {
  if (!hash) {
    await bcrypt.compare(password, DUMMY);
    return false;
  }
  try {
    return await bcrypt.compare(password, hash);
  } catch {
    return false;
  }
}
export function needsRehash(hash: string): boolean {
  try {
    return bcrypt.getRounds(hash) < HASH_COST;
  } catch {
    return false;
  }
}

// what's wrong with a new password, if anything (said plainly, one thing at a time)
export function passwordProblem(password: unknown, nickname = ''): string | null {
  if (typeof password !== 'string' || !password) return 'Enter a password.';
  if (password.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters for your password.`;
  if (Buffer.byteLength(password, 'utf8') > MAX_BYTES) return 'That password is too long (72 characters at most).';
  const low = password.toLowerCase();
  if (nickname && low.includes(nickname.trim().toLowerCase())) return 'Your password can’t contain your nickname.';
  if (COMMON.has(low) || /^(.)\1+$/.test(password)) return 'That password is too easy to guess. Try another.';
  return null;
}
// a login only needs a password of a sane size (older accounts may have shorter ones)
export const loginPassword = (password: unknown): string | null => (typeof password === 'string' && password.length > 0 && Buffer.byteLength(password, 'utf8') <= 200 ? password : null);

// nicknames are matched without caring about case, and _ or % in a nickname are taken literally
export const likeExact = (text: string) => text.replace(/[\\%_]/g, (c) => `\\${c}`);

// ----- too many wrong guesses -----
export const MAX_FAILS = 5; // per nickname
export const MAX_FAILS_IP = 25; // per connection
export const LOCK_MS = 15 * 60_000;
type Fail = { count: number; first: number; lockedUntil: number };
const memory = new Map<string, Fail>(); // used when the database table isn't there yet

async function readFail(key: string): Promise<Fail | null> {
  try {
    const { data, error } = await getSupabase().from('login_failures').select('count, first_at, locked_until').eq('key', key).maybeSingle();
    if (error) throw error;
    const row = data as { count: number; first_at: string; locked_until: string | null } | null;
    return row ? { count: row.count, first: new Date(row.first_at).getTime(), lockedUntil: row.locked_until ? new Date(row.locked_until).getTime() : 0 } : null;
  } catch {
    return memory.get(key) ?? null;
  }
}
async function writeFail(key: string, f: Fail | null) {
  if (f) memory.set(key, f);
  else memory.delete(key);
  try {
    if (f) await getSupabase().from('login_failures').upsert({ key, count: f.count, first_at: new Date(f.first).toISOString(), locked_until: f.lockedUntil ? new Date(f.lockedUntil).toISOString() : null });
    else await getSupabase().from('login_failures').delete().eq('key', key);
  } catch {
    // the memory copy is enough
  }
}
const keysFor = (nickname: string, ip: string) => [`n:${nickname.trim().toLowerCase()}`, `ip:${ip}`];

// how long until you can try again (0 = go ahead)
export async function lockedFor(nickname: string, ip: string, now = Date.now()): Promise<number> {
  let wait = 0;
  for (const key of keysFor(nickname, ip)) {
    const f = await readFail(key);
    if (f && f.lockedUntil > now) wait = Math.max(wait, f.lockedUntil - now);
  }
  return wait;
}
export async function noteFailure(nickname: string, ip: string, now = Date.now()) {
  const [nick, conn] = keysFor(nickname, ip);
  for (const [key, max] of [
    [nick, MAX_FAILS],
    [conn, MAX_FAILS_IP],
  ] as const) {
    const old = await readFail(key);
    const fresh = !old || now - old.first > LOCK_MS;
    const count = fresh ? 1 : old.count + 1;
    await writeFail(key, { count, first: fresh ? now : old.first, lockedUntil: count >= max ? now + LOCK_MS : 0 });
  }
}
export async function noteSuccess(nickname: string) {
  await writeFail(`n:${nickname.trim().toLowerCase()}`, null);
}
export const ipOf = (headers: Headers) => (headers.get('x-forwarded-for')?.split(',')[0] ?? headers.get('x-real-ip') ?? 'local').trim().slice(0, 64);
