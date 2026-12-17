# Feedback and support links
Updated: 2026-12-18 UTC

Settings > Help has three rows (`app/index.html`, `app/src/help-links.ts`, `app/src/support-links.ts`).

| Row | Constant | Behaviour |
| --- | --- | --- |
| Support HUD Desk | `BMC_URL` (empty) | Opens in place. Hidden while the constant is empty. |
| Send feedback / Report a bug | `FEEDBACK_FORM_URL` (empty) | Opens in place with the prefill below. Hidden while empty. |
| Report on GitHub | `GITHUB_ISSUES_URL` | Show URL and Copy; the new-issue URL has a title and a body with the same facts. |

"In place" means the Even WebView navigates to the page, saves the phone page first (`app/src/last-page.ts`) and the
user returns by reopening HUD Desk. A small line under each such button says so, in nine languages.

## Links that open in place

The list is `IN_PLACE_LINKS` in `app/src/in-place-link.ts`; `tests/links-help.test.mjs` pins it. Every other link
keeps the Copy dialog (`app/src/external-url.ts`).

- FMP sign-up (`FMP_SIGNUP_URL`, `app/src/markets-fmp.ts`; the affiliate link later)
- Twelve Data sign-up (`TWELVE_DATA_SIGNUP_URL`, `app/src/markets-twelve-data.ts`)
- Premium purchase (`PREMIUM_BUY_URL`, `app/src/licence.ts`, empty)
- Buy Me a Coffee (`BMC_URL`, empty)
- Feedback form (`FEEDBACK_FORM_URL`, empty)

A URL matches by origin and path, over https only, so the prefilled form link matches the form's base URL.

## Feedback form prefill

Each parameter is added to the form URL as a query parameter. The coordinator maps each to the Google Form's
`entry.<id>` (Form > Get pre-filled link) and renames the key in `FEEDBACK_PARAMS` and `feedbackUrl` in
`app/src/support-links.ts` when the form exists.

| Parameter | Value |
| --- | --- |
| `app_version` | HUD Desk version, for example `1.0.413` |
| `bridge_version` | Connected bridge version, or `none` |
| `phone_os` | `Android 14` or `iOS 17.2` from the user agent, else `unknown` |
| `even_app_version` | `unknown` (the Even app does not report its version to the page) |
| `module` | The glasses module on screen at the tap (`coding`, `markets` ...) |
| `language` | The app language code (`en`, `de` ...) |

Each value is cut to 80 characters with control characters removed. No name, mail address, pairing code, key,
document or chat text is sent. The GitHub issue body repeats the same fields as text.

## Return to the last page

`app/src/last-page.ts` stores `{ v, page, scroll, at }` under `last-page` in the phone storage: just before an
in-place link and on `visibilitychange` (hidden) and `pagehide`. `page` is `home` (the module page) or `settings`.
The glasses module is restored by its own `module` preference. On the next cold open the saved page and scroll
position are shown after the HUD preview page. Anything missing, malformed, from another version, older than 24 hours
or out of range is ignored. Nothing is written before the restore has run, so the boot default cannot overwrite the
real place. The Markets company view scroll is not saved separately: the page scroll covers it.
