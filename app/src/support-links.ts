// Support and feedback destinations (Eugene, 2026-12-18). The Help rows hide while their URL is empty; the
// coordinator fills BMC_URL and FEEDBACK_FORM_URL in when the pages exist. Prefill parameter names: docs/feedback.md.
export const BMC_URL = 'https://buymeacoffee.com/quietsignal.apps/membership';
export const FEEDBACK_FORM_URL = '';
export const GITHUB_ISSUES_URL = 'https://github.com/eugene8080/hud-desk/issues/new';

// Facts the feedback form and the GitHub issue get. No personal data: nothing from the user's mail, chats,
// pairing code, keys or documents.
export type FeedbackContext = {
  appVersion: string;
  bridgeVersion: string; // '' when no bridge is connected
  phoneOs: string; // '' when unknown
  evenApp: string; // '' when unknown
  module: string;
  language: string;
};

// The names are the query parameters the form link carries. The coordinator maps each to the Google Form's
// entry.<id> (docs/feedback.md). Keep this list and that document in step: tests pin it.
export const FEEDBACK_PARAMS = ['app_version', 'bridge_version', 'phone_os', 'even_app_version', 'module', 'language'] as const;

const clean = (value: string, fallback: string) => {
  const text = String(value ?? '').replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').trim().slice(0, 80);
  return text || fallback;
};

export function feedbackFields(ctx: FeedbackContext): Record<(typeof FEEDBACK_PARAMS)[number], string> {
  return {
    app_version: clean(ctx.appVersion, 'unknown'),
    bridge_version: clean(ctx.bridgeVersion, 'none'),
    phone_os: clean(ctx.phoneOs, 'unknown'),
    even_app_version: clean(ctx.evenApp, 'unknown'),
    module: clean(ctx.module, 'unknown'),
    language: clean(ctx.language, 'unknown'),
  };
}

/** The form URL with the context added as query parameters; '' while the form is not set or is not https. */
export function feedbackUrl(base: string, ctx: FeedbackContext): string {
  const url = parseHttps(base);
  if (!url) return '';
  for (const [key, value] of Object.entries(feedbackFields(ctx))) url.searchParams.set(key, value);
  return url.toString();
}

/** The GitHub new-issue URL with a title and a body that carry the same facts. '' while the base is not https. */
export function githubIssueUrl(base: string, ctx: FeedbackContext): string {
  const url = parseHttps(base);
  if (!url) return '';
  const f = feedbackFields(ctx);
  url.searchParams.set('title', `[${f.app_version}] `);
  url.searchParams.set('body', [
    'What happened:', '', 'What you expected:', '', 'Steps:', '', '---',
    `HUD Desk: ${f.app_version}`, `Bridge: ${f.bridge_version}`, `Phone: ${f.phone_os}`,
    `Even app: ${f.even_app_version}`, `Module: ${f.module}`, `Language: ${f.language}`,
  ].join('\n'));
  return url.toString();
}

function parseHttps(base: string): URL | null {
  if (!base) return null;
  try {
    const url = new URL(base);
    return url.protocol === 'https:' ? url : null;
  } catch { return null; }
}
