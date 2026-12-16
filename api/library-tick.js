// Queue consumer (vercel.json: topic "library-tick"): starts the library run 75 s before the hour, so it can book as
// the hour turns. The queue trigger makes this function private: it has no public URL.
import { QueueClient } from '@vercel/queue';
import { runLibraryTick } from '../lib/app.js';

const queue = new QueueClient();
// No queue retries: a retry would land after the hour, and the hourly schedule is already the backup for that.
export default queue.handleNodeCallback(async () => { await runLibraryTick(); }, { retry: () => ({ acknowledge: true }) });
