# Interface languages and macOS support: plan

Generated: 2026-11-10
Updated: 2026-11-30 (nine interface languages; section below)

## Nine interface languages (2026-11-30)

Eugene, 2026-11-30: "I think we should mirror the even apps own language support." Even's app UI
is English, Simplified Chinese, Traditional Chinese, French, German, Italian, Japanese, Korean and
Spanish (support article 13755354799247; docs/growth-options.md). HUD Desk now has the same nine.

Done:

- Dictionaries: `app/src/i18n/<tag>.ts`, one file per language (`en`, `zh-Hans`, `zh-Hant`, `fr`,
  `de`, `it`, `ja`, `ko`, `es`); `app/src/i18n/en.ts` is the source and defines `Key`; every other
  file is `Record<Key, string>`, so a missing or extra key fails the TypeScript build.
  `app/src/i18n.ts` holds the logic. The seven new files are agent translations, native review
  pending; each file's header says so and lists its touch words.
- Language choice: the phone Settings list is Automatic, then the nine in their own names
  (English, 简体中文, 繁體中文, Français, Deutsch, Italiano, 日本語, 한국어, Español). The saved
  value is `lang` = `auto` or a tag. Nothing saved (every install before this change that never
  touched the list) or `auto` follows `navigator.languages`, first tag that maps: zh-TW, zh-HK,
  zh-MO and zh-Hant* to zh-Hant; any other zh to zh-Hans; other tags by their primary subtag;
  anything else English. A saved `en` or `ja` stays. The app re-reads the list on the WebView's
  `languagechange` event. SDK 0.0.16 has no call for the Even app's own language (`getUserInfo`
  returns uid, name, avatar and country only), so the WebView's languages are the signal; whether
  the Even app's WebView reports the Even app's language or Android's system language is not
  verified on a phone.
- Touch words: Even's own pages give them only in German (Tippen, Doppeltippen, Drücken & Halten;
  evenrealities.com/de-DE touchbar guide) and Japanese (タップ, ダブルタップ, 長押し; the existing
  Japanese strings keep their upstream クリック). support.evenrealities.com refused automated
  reads (403). The others use plain words: fr appuyer / appuyer deux fois / maintenir / balayer;
  es tocar / tocar dos veces / mantener pulsado / deslizar; it toccare / toccare due volte /
  tenere premuto / scorrere; ko 탭 / 두 번 탭 / 길게 누르기 / 스와이프; zh-Hans 单击 / 双击 / 长按 /
  滑动; zh-Hant 點一下 / 點兩下 / 長按 / 滑動. The tiny status hint stays `[T&H]` in every language.
- Chat time labels: 'Yesterday' from the dictionary, the weekday from Intl in the interface
  language ('Donnerstag', 'jeudi', '목요일', '星期四'), in the phone's zone read at every call as
  in 1.0.115; HH:MM and DD/MM/YYYY unchanged. Usage phone-mode reset times use the interface
  locale (English and Japanese keep their 12-hour clock); mail header dates too.
- Compare fonts: a sample sentence per language. fr/de/it/es use their accents; Cronyx 17 has
  printable ASCII only, so its row draws the accents with the phone's fallback font; Sony 8x16
  and Scientifica lack Œ œ Ÿ, so the samples avoid them. zh-Hant, zh-Hans and ko draw from the
  shared 12x12 CJK table (Hangul and GB2312 added in 1.0.117).
- Widths: `tests/ui-languages.test.mjs` checks every glasses string in every language against its
  row: long-press menu rows (210 px, 32 bytes), row 0 (module button left of the centred version,
  count right of it), filter rows beside their right label (242 px column), list rows, the
  reader status row (same hint step as English), the voice page's one-row hints, status-row notes
  (they must end before the hint and page counter), Native's label in Compare fonts, and in every
  pixel font the keys page, Compare fonts/backgrounds back rows, background labels and the Usage
  title row. Native text is measured as the app measures it: the firmware's ASCII advances, and
  for every other character the canvas's 21 px Arial (from `tests/fixtures/arial-21px-advances.json`,
  Windows arial.ttf) or 21 px for CJK and Hangul. The firmware's real CJK advance is not measured.
  Measured this way, some existing Japanese strings overflowed and were shortened ('フォント:' to
  '書体:', 'すべてのコーディングセッション' to 'すべてのセッション' in the 242 px right column,
  'アーカイブしました' to 'アーカイブ済み', '[クリックで選択]' to '[クリック:選択]', 'トークン消費中' to
  'トークン燃焼').
- Glyphs: every pixel-drawn string in every language draws from the pixel tables
  (`fine-text.ts missingGlyphs`), except what English already lacks (… and ’ in Sony 8x16 and
  Cronyx 17) and Cronyx 17's accents.

Not done, or open:

- Native review of all eight translations (Japanese included).
- G2 check of native-text CJK and Hangul widths and of the pixel pages in each language.
- `app/app.json` `supported_languages` still lists `en` (store listing; not changed here).
- Voice: the bridge maps every `lang` but `ja` to English, and the default Whisper model is
  English-only, so spoken replies in the new languages need the multilingual model (J2).
- The bridge stays English. Text it sends that the glasses or phone show verbatim: thrown error
  messages shown as 'Error: …' pages or after 'Not sent:' / 'Not changed:' (bridge/orca.mjs,
  hermes.mjs, local-agents.mjs, choices.mjs, conversation.mjs, server.mjs, usage.mjs,
  whisper.mjs, chat-voice.mjs, chat-translate.mjs); new-session `reason` and provider `note`
  (server.mjs `L`: 'usage unknown', 'not installed', 'the agent did not become ready', …);
  history `reason` ('No verified saved conversation is associated with this terminal.');
  Chat media tags ('Voice', 'Audio', 'Photo', 'Video', 'Sticker', 'File', 'Location';
  bridge/beeper.mjs) and '[Image N]' rows (bridge/conversation.mjs); the 'Inbox' label name
  (bridge/mail.mjs, mail-imap.mjs); Usage computer-mode reset descriptions ('Thu 1:12 AM');
  AI Readout and AI Labels text (the vision model answers in English). The app's own English
  errors in app/src/api.ts ('Bridge is not connected', 'Delivery uncertain. …') and the phone's
  diagnostic log are not in the dictionary either.
- Email list dates stay 'DD Mon' in English (app/src/mail.ts mailDate).

Eugene, 2026-11-10: "can we re-enable japanese and Mac support? i realize those are
popular for G2 users. but i don't have a mac and i cannot read japanese." He chose
"Both, Japanese first". Betas upload automatically as each stage lands (CLAUDE.md
Release policy). Neither he nor the agent can verify by native reading or on a Mac,
so each stage states what was and was not verified.

## Starting point (checked 2026-11-10)

- `app/src/i18n.ts` keeps the dictionary/`t()`/`applyPage()` plumbing with English
  only; the upstream Japanese dictionary (~60 strings by the original native-speaking
  author) is in git history at 5323bb0. Most strings added since the fork are
  hard-coded English in `app/src/main.ts`, `app/src/phone.ts`, `app/index.html`,
  `app/src/reader-status.ts`, `app/src/footer-hint.ts`, `app/src/filters.ts`,
  `app/src/fine-text.ts` and bridge error messages.
- Whisper uses `ggml-base.en.bin` (English-only); `bridge/whisper.mjs` rejects any
  language but `en`. Japanese needs a multilingual model.
- Small-text bitmap fonts have no Japanese glyphs (canvas fallback only).
- Bridge: Node, Orca CLI, Whisper and Tailscale are portable; about nine spots are
  Windows-only (Task Scheduler startup, PowerShell setup, %APPDATA%/%LOCALAPPDATA%
  paths for Orca, Cursor, OpenCode, Pi, Hermes, clipboard). Upstream Mac scripts
  `scripts/doctor.sh` and `scripts/get-model.sh` remain.

## Japanese stages

1. Language setting (phone Settings: English / 日本語, saved as `lang`), Japanese
   dictionary: upstream wording where it exists (Mac -> PC), new strings translated by
   the agent and marked for native review. Move hard-coded glasses/phone strings into
   the dictionary.
2. Voice: multilingual Whisper model as a setup option; app passes the language;
   bridge accepts `ja` only when a multilingual model is installed.
3. Glasses font: confirm native Japanese rendering in the simulator; add Shinonome 12
   (public domain; 6x12 half-width + 12x12 full-width) as the small-text font for
   Japanese text.
4. Store listing / README: Japanese description, README.ja.md refresh.

Checks the user can do without reading Japanese: nothing overflows or clips, no boxes
or blank glyphs, layouts match the English ones.

## macOS stages

1. Platform layer: per-OS paths (Orca app/profile, Cursor, OpenCode, Pi, Hermes),
   clipboard, Whisper binary names.
2. Startup: launchd agent instead of Task Scheduler; shell setup instead of PowerShell.
3. CI: GitHub Actions macOS job running `npm test` and a bridge smoke test on every
   push. Real Orca/G2/microphone on a Mac remain unverified until a Mac user tries it.

## Progress

- 2026-11-10 user clarified: code and comments are not translated; the app supports
  English and Japanese; some pixel fonts must show Japanese; the language is chosen in
  the phone companion app only, not on the G2.
- J1 done (6f1061f): phone Settings English / 日本語 (saved as `lang`), 140-key `en`
  and `ja` dictionaries (49 upstream-author entries tagged `// upstream`, the rest
  agent-translated, native review pending); glasses and phone text from the dictionary.
- J3 done: Shinonome 0.9.11 (public domain, app/src/fonts/SHINONOME-LICENSE.txt).
  'Shinonome 6x12' is a small font of its own; its 12x12 Japanese table (JIS level 1
  kanji, kana, symbols: 3,489 glyphs) draws two-cell characters in every small font,
  baseline-aligned. Exact fit in 6x12, 6x13, 7x14; 11-row fonts overflow one row up,
  Scientifica one column right. Level 2 kanji fall back to the WebView font. The
  reader wraps Japanese between characters with simple kinsoku. Bundle 340 -> 535 KB
  (168 KB gzip). The glasses menu is now at the SDK's 10-item maximum.
- Not verified: native-text Japanese on the G2 (upstream used it), real Japanese text
  width in the firmware font, translation quality.
- Open: J2 (Japanese voice: multilingual Whisper), J4 (store listing / README.ja.md),
  then the macOS stages.
- 2026-11-10 user: Japanese voice model is downloaded by each Japanese user in their
  own setup (nothing downloaded on this PC); J2 code (opt-in multilingual model in the
  setup scripts, bridge accepts `ja` only with a multilingual model) is folded into
  macOS stage 2. Store listing (J4) deferred until the macOS port is finished. macOS
  stages 1-3 started the same day.
- 2026-11-10 Progress (Cursor Composer): macOS stages 1-3 landed in source. Stage 1:
  `bridge/platform.mjs` centralizes Orca/Hermes/OpenCode/Cursor/Pi/Whisper paths with
  injectable context; bridge modules and `scripts/pair.mjs` migrated; zsh/bash shell
  prompt guard in `bridge/orca.mjs`; `tests/platform.test.mjs` (158 tests total).
  Stage 2: `scripts/start-macos.sh`, `install-macos-startup.sh`, `setup-voice.sh`
  (verified ggml-base.bin sha256 `60ed5bc3…` on this PC); `-Multilingual` /
  `--multilingual` on both setup scripts; bridge accepts `lang=ja` when the model name
  has no `.en.`; `docs/macos.md` + README dual-OS setup; `scripts/doctor.mjs` voice
  check. Stage 3: `.github/workflows/test.yml` matrix windows-latest + macos-latest,
  `scripts/ci-bridge-smoke.sh` curls `/healthz`. Verified: `npm test`, app `tsc`/build
  on Windows; `bash -n` on shell scripts. Not verified: real Mac hardware, LaunchAgent,
  Homebrew whisper, J2 on G2. Open: J4 listing, native Japanese translation review,
  Mac user acceptance.
