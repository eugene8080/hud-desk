import { randomBytes } from 'node:crypto';
import { allowedBrowserUrl } from '../extension/lib/browser-sites.js';

const MAX_PENDING = 20;
const nonce = () => randomBytes(16).toString('hex');

// Transient by design. After a bridge restart Reader's usual interrupted-link recovery fetches the link.
export function createBrowserJobs({ sites, now, freshnessMs = 180_000, deadlineMs = 90_000 }) {
  const jobs = new Map();
  let lastPoll = -Infinity;

  function finish(job, page = null) {
    if (jobs.get(job.id) !== job) return false;
    jobs.delete(job.id);
    clearTimeout(job.timer);
    job.resolve(page);
    return true;
  }

  function live(job) {
    if (!job) return false;
    if (job.deadline <= now() || !allowedBrowserUrl(job.url, sites())) {
      finish(job);
      return false;
    }
    return true;
  }

  return {
    eligible: url => now() - lastPoll < freshnessMs && jobs.size < MAX_PENDING && allowedBrowserUrl(url, sites()),
    enqueue(record) {
      const id = nonce();
      const job = { id, recordId: record.id, url: record.url, deadline: now() + deadlineMs };
      const result = new Promise(resolve => { job.resolve = resolve; });
      job.timer = setTimeout(() => finish(job), deadlineMs);
      job.timer.unref?.();
      jobs.set(id, job);
      return result;
    },
    pending: recordId => [...jobs.values()].some(job => job.recordId === recordId),
    poll() {
      lastPoll = now();
      return [...jobs.values()].filter(job => live(job) && !job.claim).map(job => job.id);
    },
    claim(id) {
      const job = jobs.get(id);
      if (!live(job) || job.claim) return null;
      job.claim = nonce();
      return { id, claim: job.claim, url: job.url, remainingMs: job.deadline - now() };
    },
    claimed(id, claim) {
      const job = jobs.get(id);
      return live(job) && typeof claim === 'string' && job.claim === claim ? job : null;
    },
    finish,
    prune() { for (const job of jobs.values()) live(job); },
    reset() {
      lastPoll = -Infinity;
      for (const job of jobs.values()) finish(job);
    },
  };
}
