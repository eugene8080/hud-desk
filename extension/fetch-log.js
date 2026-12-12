import { FETCH_LOG_STORE, fetchLogTiming, fetchLogVerdict, readFetchLog, supportReport } from './lib/fetch-log.js';

export async function showFetchLog({ document, chrome, clipboard }) {
  const all = document.getElementById('all');
  const failed = document.getElementById('failed');
  const copy = document.getElementById('copy');
  const status = document.getElementById('log-status');
  const jobs = document.getElementById('jobs');
  const table = document.querySelector('table');
  let entries = [];
  let visible = [];
  let onlyFailed = false;
  let revision = 0;

  function render() {
    visible = onlyFailed ? entries.filter(entry => entry.result !== 'full') : entries;
    const rows = visible.map(entry => {
      const row = document.createElement('tr');
      const fields = [new Date(entry.at).toISOString(), entry.site, entry.url, `${entry.result} (${entry.code})`,
        entry.profile, fetchLogTiming(entry), fetchLogVerdict(entry)];
      for (const value of fields) {
        const cell = document.createElement('td');
        cell.textContent = value || '—';
        row.append(cell);
      }
      return row;
    });
    jobs.replaceChildren(...rows);
    table.hidden = copy.disabled = visible.length === 0;
    all.setAttribute('aria-pressed', String(!onlyFailed));
    failed.setAttribute('aria-pressed', String(onlyFailed));
    status.textContent = visible.length ? `${visible.length} ${visible.length === 1 ? 'fetch' : 'fetches'}`
      : onlyFailed ? 'No incomplete or failed fetches.' : 'No fetches recorded yet.';
  }

  async function refresh() {
    const request = ++revision;
    try {
      const latest = await readFetchLog(chrome.storage.local);
      if (request !== revision) return;
      entries = latest;
      render();
    } catch {
      if (request === revision) status.textContent = 'Could not read the fetch log.';
    }
  }

  all.addEventListener('click', () => { onlyFailed = false; render(); });
  failed.addEventListener('click', () => { onlyFailed = true; render(); });
  copy.addEventListener('click', async () => {
    try {
      await clipboard.writeText(supportReport(visible, chrome.runtime.getManifest().version));
      status.textContent = 'Support report copied.';
    } catch {
      status.textContent = 'Could not copy the support report.';
    }
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && Object.hasOwn(changes, FETCH_LOG_STORE)) void refresh();
  });
  await refresh();
}

if (globalThis.chrome?.runtime?.id) {
  void showFetchLog({ document, chrome, clipboard: navigator.clipboard });
}
