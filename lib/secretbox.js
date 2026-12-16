// Sealing of secrets that must be stored (today: a person's library password, see docs/library.md).
// AES-256-GCM. The key is SHA-256 of the server secret LIBRARY_ENC_KEY (any random text of 32+ characters), so it
// lives only in the server's environment, never in the database. Sealed form: v1.<iv>.<tag>.<ciphertext> (base64url).
// Changing LIBRARY_ENC_KEY makes everything sealed with the old one unreadable (people re-enter their password).
import crypto from 'node:crypto';

const fail = (code, msg) => Object.assign(new Error(msg), { code });
/** True when this server can seal and open (LIBRARY_ENC_KEY is set and long enough). */
export const sealReady = () => (process.env.LIBRARY_ENC_KEY || '').length >= 32;
const key = () => crypto.createHash('sha256').update(process.env.LIBRARY_ENC_KEY).digest();

export function seal(plain) {
  if (!sealReady()) throw fail('nokey', 'LIBRARY_ENC_KEY is not configured');
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const body = Buffer.concat([c.update(String(plain), 'utf8'), c.final()]);
  return ['v1', iv.toString('base64url'), c.getAuthTag().toString('base64url'), body.toString('base64url')].join('.');
}

/** The plain text, or an error with code 'unsealable' (wrong key, changed text, bad shape, no key). Never logs. */
export function open(sealed) {
  try {
    if (!sealReady()) throw new Error('no key');
    const [v, iv, tag, body] = String(sealed).split('.');
    if (v !== 'v1' || !iv || !tag || body === undefined) throw new Error('shape');
    const d = crypto.createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64url'), { authTagLength: 16 }); // no shortened tags
    d.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([d.update(Buffer.from(body, 'base64url')), d.final()]).toString('utf8');
  } catch {
    throw fail('unsealable', 'This secret cannot be opened with the current key');
  }
}
