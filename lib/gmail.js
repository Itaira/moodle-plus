// University Gmail (TAU mail runs on Google Workspace) → items in the הודעות tab, next to Moodle's.
//
// OAuth 2.0 web flow with the read-only Gmail scope. The app never sees the password: Google's own page asks for
// consent, we get a refresh token (stored like the Moodle token: in the store, never sent to the browser) and read
// recent inbox messages' headers + snippet on each sync. Nothing in the mailbox is changed (read state stays local).
// Needs GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET (a Google Cloud OAuth client, see docs/gmail.md).

const AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN = 'https://oauth2.googleapis.com/token';
const API = 'https://gmail.googleapis.com/gmail/v1/users/me';
export const GMAIL_SCOPE = 'https://www.googleapis.com/auth/gmail.readonly';

export class GmailError extends Error {
  constructor(message, code) { super(message); this.code = code; }
}

export const gmailConfigured = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

export function authUrl({ redirectUri, state, loginHint }) {
  const p = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID, redirect_uri: redirectUri, response_type: 'code',
    scope: `${GMAIL_SCOPE} email`, access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state,
  });
  if (loginHint) p.set('login_hint', loginHint);
  return `${AUTH}?${p}`;
}

async function tokenCall(body, fetchImpl) {
  const res = await fetchImpl(TOKEN, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET, ...body }),
    signal: AbortSignal.timeout(20000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (data.error === 'invalid_grant') throw new GmailError('החיבור ל־Gmail פג או בוטל. צריך לחבר מחדש בהגדרות.', 'reconnect');
    throw new GmailError(`Google החזיר שגיאה: ${data.error_description || data.error || res.status}`, 'google');
  }
  return data;
}

/** Authorization code → { refreshToken, accessToken, email }. */
export async function exchangeCode(code, redirectUri, fetchImpl = fetch) {
  const t = await tokenCall({ code, redirect_uri: redirectUri, grant_type: 'authorization_code' }, fetchImpl);
  if (!t.refresh_token) throw new GmailError('Google לא החזיר הרשאה קבועה. אפשר לנסות לחבר שוב.', 'norefresh');
  if (!String(t.scope || '').includes(GMAIL_SCOPE)) throw new GmailError('לא אישרת קריאה של הדואר. צריך לסמן את ההרשאה ב־Google ולחבר שוב.', 'scope');
  const profile = await gget('/profile', t.access_token, fetchImpl);
  return { refreshToken: t.refresh_token, accessToken: t.access_token, email: profile.emailAddress };
}

async function gget(path, accessToken, fetchImpl) {
  const res = await fetchImpl(`${API}${path}`, { headers: { authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(20000) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) throw new GmailError('החיבור ל־Gmail פג. צריך לחבר מחדש בהגדרות.', 'reconnect');
    if (res.status === 403) throw new GmailError(`Gmail סירב לגשת לתיבה (${data.error?.message || '403'}). ייתכן שהאוניברסיטה חוסמת אפליקציות חיצוניות.`, 'forbidden');
    throw new GmailError(`Gmail החזיר שגיאה ${res.status}`, 'gmail');
  }
  return data;
}

const header = (m, name) => (m.payload?.headers || []).find((h) => h.name.toLowerCase() === name)?.value || '';
/** "Dr. Cohen <cohen@tauex.tau.ac.il>" → { name, email } */
export function parseFrom(v) {
  const m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(v || '');
  if (m) return { name: m[1].trim() || m[2], email: m[2].trim() };
  return { name: (v || '').trim(), email: (v || '').trim() };
}
const decodeEntities = (s) => String(s || '').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

/** One Gmail message (format=metadata) → an alert item like Moodle's news items. */
export function toItem(m, email) {
  const from = parseFrom(header(m, 'from'));
  return {
    id: `gmail-${m.id}`, source: 'gmail', courseId: null,
    subject: header(m, 'subject').trim() || '(ללא נושא)', message: decodeEntities(m.snippet).slice(0, 2000),
    author: from.name, fromEmail: from.email, time: Number(m.internalDate) || Date.now(), pinned: false,
    url: `https://mail.google.com/mail/u/?authuser=${encodeURIComponent(email || '')}#inbox/${m.threadId || m.id}`,
    sourceRead: !(m.labelIds || []).includes('UNREAD'),
  };
}

/** Recent inbox messages (default: last 21 days, up to 40). */
export async function fetchInbox(refreshToken, { email, days = 21, max = 40, fetchImpl = fetch } = {}) {
  const { access_token: token } = await tokenCall({ refresh_token: refreshToken, grant_type: 'refresh_token' }, fetchImpl);
  const list = await gget(`/messages?${new URLSearchParams({ q: `in:inbox newer_than:${days}d`, maxResults: String(max) })}`, token, fetchImpl);
  const ids = (list.messages || []).map((m) => m.id);
  const meta = new URLSearchParams([['format', 'metadata'], ['metadataHeaders', 'From'], ['metadataHeaders', 'Subject'], ['metadataHeaders', 'Date']]);
  const out = new Array(ids.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(6, ids.length) }, async () => {
    while (i < ids.length) { const n = i++; out[n] = await gget(`/messages/${ids[n]}?${meta}`, token, fetchImpl).catch(() => null); }
  }));
  return out.filter(Boolean).map((m) => toItem(m, email)).sort((a, b) => b.time - a.time);
}

export async function revoke(refreshToken, fetchImpl = fetch) {
  await fetchImpl(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(refreshToken)}`, { method: 'POST', signal: AbortSignal.timeout(10000) }).catch(() => {});
}
