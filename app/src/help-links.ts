// Settings > Help rows (Eugene, 2026-12-18): Support HUD Desk (Buy Me a Coffee), Send feedback / Report a bug
// (a Google Form) and Report on GitHub. The first two open in place and hide while their URL is empty
// (support-links.ts); GitHub keeps the show-and-copy dialog. The feedback and GitHub links carry the app and bridge
// version, the phone OS, the module and the language, and nothing personal. The button's URL is refreshed at the
// moment of the tap, so the module is the one on screen then.
import { BMC_URL, FEEDBACK_FORM_URL, GITHUB_ISSUES_URL, feedbackUrl, githubIssueUrl, type FeedbackContext } from './support-links';
import { inPlaceNote } from './in-place-link';

/** "Android 14" or "iOS 17.2" from a user agent; '' when the string says neither. */
export function phoneOsFromUserAgent(ua: string): string {
  const android = /Android\s+([\d.]+)/i.exec(ua);
  if (android) return `Android ${android[1]}`;
  const ios = /(?:iPhone|CPU) OS\s+([\d_]+)/i.exec(ua);
  if (ios) return `iOS ${ios[1].replace(/_/g, '.')}`;
  return '';
}

export type HelpLinksDeps = {
  doc: Document;
  context(): FeedbackContext;
  urls?: { support: string; feedback: string; github: string };
};

export function createHelpLinks(deps: HelpLinksDeps) {
  const urls = deps.urls ?? { support: BMC_URL, feedback: FEEDBACK_FORM_URL, github: GITHUB_ISSUES_URL };
  const byId = (id: string) => deps.doc.getElementById(id);
  const rows = [
    { row: 'help-support-row', button: 'help-support', url: () => urls.support, inPlace: true },
    { row: 'help-feedback-row', button: 'help-feedback', url: () => feedbackUrl(urls.feedback, deps.context()), inPlace: true },
    { row: 'help-github-row', button: 'help-github', url: () => githubIssueUrl(urls.github, deps.context()), inPlace: false },
  ];
  const note = (rowId: string) => {
    const row = byId(rowId);
    if (!row) return;
    const existing = row.querySelector('.in-place-note');
    if (existing) existing.remove();
    row.append(inPlaceNote(deps.doc));
  };
  function refresh(entry: (typeof rows)[number]): boolean {
    const row = byId(entry.row);
    const button = byId(entry.button);
    if (!row || !button) return false;
    const url = entry.url();
    row.hidden = !url;
    if (url) button.dataset.externalUrl = url;
    else delete button.dataset.externalUrl;
    return Boolean(url);
  }
  function render() {
    for (const entry of rows) {
      const shown = refresh(entry);
      const row = byId(entry.row);
      if (entry.inPlace && shown) note(entry.row);
      else row?.querySelector('.in-place-note')?.remove();
    }
  }
  for (const entry of rows) {
    // Runs before the page-wide handler (external-url.ts), so the URL carries the module on screen at the tap.
    byId(entry.button)?.addEventListener('click', () => { refresh(entry); });
  }
  return { render };
}
