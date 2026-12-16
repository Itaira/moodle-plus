// Per-user sessions: the cookie carries the user's id (see docs/deploy.md).
// mo_session = <uid>.<exp>.<hmac>, hmac = HMAC-SHA256(SESSION_SECRET, `${uid}|${exp}`).
import crypto from 'node:crypto';

const COOKIE = 'mo_session';
const MAX_AGE_S = 60 * 24 * 3600; // stay signed in on your phone for 60 days

let localSecret = null;
function secret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  if (process.env.VERCEL) return null; // hosted: never sign with a guessable key
  if (!localSecret) {
    localSecret = crypto.randomBytes(32).toString('hex');
    console.warn('SESSION_SECRET is not set: using a per-process secret (sessions reset on restart).');
  }
  return localSecret;
}

/** False when no usable signing secret exists (hosted without SESSION_SECRET). */
export const sessionSecretReady = () => !!process.env.SESSION_SECRET || !process.env.VERCEL;

const sign = (uid, exp) => crypto.createHmac('sha256', secret()).update(`${uid}|${exp}`).digest('base64url');

export function sessionCookie(uid, secure) {
  if (!sessionSecretReady()) throw new Error('SESSION_SECRET is not configured');
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE_S;
  return `${COOKIE}=${uid}.${exp}.${sign(uid, exp)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${MAX_AGE_S}${secure ? '; Secure' : ''}`;
}
export const clearCookie = (secure) => `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? '; Secure' : ''}`;

/** The uid from a valid, unexpired, correctly signed cookie, else null. */
export function currentUser(req) {
  if (!sessionSecretReady()) return null;
  const raw = (req.headers?.cookie || '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`));
  if (!raw) return null;
  const parts = raw.slice(COOKIE.length + 1).split('.');
  if (parts.length !== 3) return null;
  const [uid, exp, mac] = parts;
  if (!uid || !/^\d+$/.test(exp) || Number(exp) < Date.now() / 1000) return null;
  const expected = sign(uid, exp);
  const ok = mac.length === expected.length && crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(expected));
  return ok ? uid : null;
}
