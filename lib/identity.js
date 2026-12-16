import crypto from 'node:crypto';

export const TAU_BASE = 'https://moodle.tau.ac.il';

// Stable, URL-safe id for a Moodle user: first 16 hex chars of
// sha256(normalizedBase + '|' + moodleUserId).
export function moodleUid(baseUrl, moodleUserId) {
  const u = new URL(String(baseUrl));
  const normalizedBase = `${u.protocol}//${u.host.toLowerCase()}${u.pathname.replace(/\/+$/, '')}`;
  return crypto.createHash('sha256')
    .update(`${normalizedBase}|${moodleUserId}`)
    .digest('hex')
    .slice(0, 16);
}
