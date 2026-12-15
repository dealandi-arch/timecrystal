import { createHmac, timingSafeEqual } from 'crypto';

export interface SessionPayload {
  id: string;
  nickname: string;
  exp?: number; // when the session ends (ms); older sessions without one end with their cookie
}

const COOKIE_NAME = 'tc_session';
const MAX_AGE_S = 60 * 60 * 24 * 90; // 90 days

function getSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error('Backend not configured: set SESSION_SECRET');
  return secret;
}

function base64url(input: string): string {
  return Buffer.from(input, 'utf8').toString('base64url');
}

function sign(data: string): string {
  return createHmac('sha256', getSecret()).update(data).digest('base64url');
}

export function createSessionToken(payload: SessionPayload): string {
  const body = base64url(JSON.stringify({ id: payload.id, nickname: payload.nickname, exp: Date.now() + MAX_AGE_S * 1000 }));
  return `${body}.${sign(body)}`;
}

export function verifySessionToken(token: string | undefined | null): SessionPayload | null {
  if (!token) return null;
  const dot = token.lastIndexOf('.');
  if (dot < 0) return null;
  const body = token.slice(0, dot);
  const signature = token.slice(dot + 1);
  let expected: string;
  try {
    expected = sign(body);
  } catch {
    return null;
  }
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionPayload;
    if (typeof payload.exp === 'number' && payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

// How the cookie is set. "Secure" only when the page really is https: a browser throws a Secure cookie away on http,
// which looked like being logged out straight after logging in.
export function sessionCookieOptions(req: { headers: Headers; nextUrl: { protocol: string } }) {
  const proto = (req.headers.get('x-forwarded-proto') ?? req.nextUrl.protocol).split(',')[0].trim().replace(':', '');
  return { httpOnly: true, sameSite: 'lax' as const, secure: proto === 'https', path: '/', maxAge: MAX_AGE_S };
}

export const SESSION_COOKIE_NAME = COOKIE_NAME;
export const SESSION_MAX_AGE_S = MAX_AGE_S;
