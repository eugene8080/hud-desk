# User changelog

Updated: 2026-12-16

Eugene, 2026-12-16: "there should be a running change log for users and it should be on our website ... Github read
me and a section in the Even App settings help section".

## One source, three outputs

`CHANGELOG.md` at the repo root is the only file you edit. `scripts/changelog.mjs` (`npm run changelog`) renders it:

| Output                      | What it holds                                                     |
| --------------------------- | ----------------------------------------------------------------- |
| `README.md`, "What's new"   | the newest 3 versions, between `<!-- changelog:start/end -->`    |
| `site/changelog.html`       | every version, anchor `#v1-0-394`, linked from the menu and footer |
| `app/src/changelog-data.ts` | every entry as text, bundled into the phone app (offline)         |

`tests/changelog.test.mjs` fails when app/app.json's version has no entry (or is not the newest), when an output is
stale, when a bullet carries internal detail (worker names, file paths, test counts) or private data, and when a
version from 1.0.233 up is missing.

## Format

```
## 1.0.394 — 2026-12-16                    one version (UTC date of the beta build)
## 1.0.362–1.0.363 — 2026-12-15            versions folded together (date of the newest)
## 1.0.300 — 2026-12-12 — public release   the build published on Even Hub
- One user-facing change, at most two sentences, plain words.
Published on Even Hub on 2026-12-15. ...   a paragraph (public releases)
## Older versions                          a heading without a version ends the list (footer text)
```

Removed features say so ("Removed: ..."). Betas with no user-visible change read "Fixes and polish." or fold into a
neighbour's run. Bridge-only changes for HUD Watch read "HUD Watch (Garmin): ...". Unreleased private HUD styles and
licence work are not named.

## Release step

`npm run changelog:add -- 1.0.395 "First change." "Second change."` (each argument one bullet; `--public` for a
public release, `--date YYYY-MM-DD`, `--replace` to rewrite the newest entry). It adds the entry, regenerates the
three outputs and writes the same text into `store/features.md`'s "Paste: what's new" block and its "Current beta"
line (500-character Even Hub limit). `npm run beta:update` refuses a version without an entry. Use the same text for
the beta:update build note.

## Phone app

Settings > Help > What's new (first section of the Help card, `app/index.html`) previews the newest ten entries.
Full changelog opens every entry in a full-screen view, including grouped version ranges. Close or Android Back
returns to the same Help card. Both views work offline. The changes stay in English and non-English phones show
a translated note in each view.

## Phone link audit

The installed Even Hub SDK (0.0.16) has no external-browser method. Buttons for web destinations show the URL
in a dismissible dialog with Copy text and a selectable URL. This keeps the current view open.

| Phone location | Destination | Action |
| --- | --- | --- |
| Settings > Help > What's new | Project website changelog | Full-screen changelog inside HUD Desk |
| Pairing help | HUD Desk website setup guide | Show URL and Copy |
| Settings > Help > Setup | Orca GitHub repo and HUD Desk GitHub repo | Show URL and Copy |
| Settings > Markets | Twelve Data pricing and FMP registration | Show URL and Copy |
| Markets quote attribution, including standalone HUD Markets | Twelve Data homepage and FMP homepage | Show URL and Copy |
| Settings > Markets > Own keys | Twelve Data terms and FMP terms | Show URL and Copy |
| Settings > AI Chat and wake intent | OpenRouter API key page and Jev Router pricing | Show URL and Copy |
| HUD style preview and licence options | Configured premium purchase URL | Show URL and Copy |
| HUD Desk privacy and terms | Website and store listing | No link in the phone UI |

After an update, a note under the header reads "Updated to 1.0.NNN — What's new" (`app/src/whats-new.ts`). A tap
opens the section and the × hides it. Both store the version under `whats-new-seen` in the Even app's storage, outside
the demo namespace, so it shows once. A fresh install stores the version silently. A phone that was paired before
the note existed (a stored pairing code, nothing under `whats-new-seen`) counts as updated and sees the note once.

## Backfill (2026-12-16)

Versions 1.0.233 (public release) to 1.0.394, from the Beta commit subjects, `store/features.md` and
`docs/worklog.md`. Older history: GitHub releases and `docs/beta-install.md`.
