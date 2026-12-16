// The on-the-hour trigger of the library bot (docs/library.md "How it runs"). On the Hobby plan a schedule starts
// anywhere in the 15 minutes after its minute and a function lives 5 minutes, so neither can reach the next hour.
// The hourly run therefore leaves a delayed message (Vercel Queues); api/library-tick.js gets it 75 s before the hour.
export const TOPIC = 'library-tick';
const HOUR = 3600_000;
const EARLY = 75_000; // must stay under runLibrary's 100 s lead: an earlier start would not wait for the hour

/** The next tick, or null when the hour is so near that the current run waits for it itself. */
export function nextTick(now) {
  const hour = Math.ceil((now + 1) / HOUR) * HOUR;
  const delaySeconds = Math.ceil((hour - EARLY - now) / 1000);
  return delaySeconds > 0 ? { hour, delaySeconds } : null;
}

/** → was it queued? Never throws and never takes more than 5 s: the booking matters more than the next trigger. */
export async function queueTick(now, send) {
  const next = nextTick(now);
  if (!next) return false;
  let timer;
  try {
    send ||= (await import('@vercel/queue')).send; // loaded only on Vercel: local runs need no npm install
    await Promise.race([
      send(TOPIC, { hour: next.hour }, { delaySeconds: next.delaySeconds, idempotencyKey: `${TOPIC}-${next.hour}`, retentionSeconds: 7200 }),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timed out')), 5000); }),
    ]);
    return true;
  } catch (e) {
    console.warn(`library tick not queued: ${e.message}`);
    return false;
  } finally {
    clearTimeout(timer);
  }
}
