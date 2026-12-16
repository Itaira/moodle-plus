// Sharing library bookings with friends (docs/library-share.md): the rules that need neither the store nor HTTP.
// Sharing is mutual: one asks, the friend approves, and from then on each sees the other's coming bookings. What a
// friend sees of a booking is only its day, hours and room (or the rooms it is waiting for): never the rules, the
// library reference or anything about the account. The requests and pairs themselves live in lib/app.js.
import { ROOMS, endMs } from './library.js';

export const SHARE_MAX = 30;    // open requests one person may have
export const ITEMS_MAX = 14;    // bookings a friend sees (two weeks of one a day)
const LIVE = new Set(['waiting', 'trying', 'booked']);
const ROOM_IDS = new Set(ROOMS.map((r) => r.id));

/** Someone's coming bookings as a friend may see them, soonest first. */
export function shareItems(lib, now = Date.now()) {
  return (lib?.bookings || [])
    .filter((b) => LIVE.has(b.status) && /^\d{4}-\d{2}-\d{2}$/.test(b.date) && endMs(b) > now)
    .map((b) => {
      const booked = !!b.ref && ROOM_IDS.has(Number(b.roomId));
      return {
        date: b.date, start: b.start,
        // A booking whose next hour was taken ends where it was booked to; one still extending shows the hours asked for.
        end: booked && b.blocked && b.bookedEnd ? b.bookedEnd : b.end,
        room: booked ? Number(b.roomId) : null,
        want: booked ? [] : (b.rooms || []).map(Number).filter((r) => ROOM_IDS.has(r)).slice(0, 3),
      };
    })
    .sort((a, b) => (a.date + a.start < b.date + b.start ? -1 : 1))
    .slice(0, ITEMS_MAX);
}

/** Do two bookings of the same day overlap in time? */
export const overlaps = (a, b) => a.date === b.date && a.start < b.end && b.start < a.end;
