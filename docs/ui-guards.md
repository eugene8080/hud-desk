# UI guards

Generated: 2026-12-18 UTC (worker ui-guards, Claude Sonnet 5.5).

The guards are automatic checks that run in `npm test` (and so in every release). They fail on the classes of G2 UI
bug that kept coming back: text cut off, a last row that cannot be reached, a popup that ignores its keys, a Back that
goes somewhere unexpected, and a flow that stores something when it is cancelled.

Files:

- `tests/ui-guards.mjs`: the registry (`scene()` and `flow()` entries) and the six checks. It has no tests of its own
  until `tests/ui.test.mjs` calls `registerGuards()` at its end, because the checks use the controller harness in that
  file (the real `app/src/main.ts`, run in a VM with a fake glasses bridge).
- `tests/plain-markdown.test.mjs`: unit tests of `plainMarkdown()` (`app/src/text.ts`).

Run only the guards: `node --test --test-name-pattern "ui-guard" tests/ui.test.mjs` (about 2 minutes).

## The checks

| Test | What fails it |
|---|---|
| `ui-guard registry` | A duplicate scene id; a `type Screen` kind in `app/src/main.ts` that no scene covers; a back target that is not a scene; a font in the picker that the guards do not run; a known failure with no reason. |
| `ui-guard 1 text overflow` | In native: a fixed-row container line wider than its container (ASCII lines only), more rows than the container height, an ellipsis that is not an authored dictionary string, any `Page limits` finding from `app/src/page-limits.ts`. In every pixel font: a glyph run (`Surface.text`) that needs more cells than it was given, or that ends in an ellipsis. Authored strings that end in `…` on purpose (`Loading email…`) are exempt. Scenes with `plain: true` also fail on a visible `**bold**`, `__bold__` or `` `code` `` marker. |
| `ui-guard long assistant name` | The scene `coding-reader-long-name` (a 12-character name, `Maximilianus`) in the largest pixel font, Blex and native: the standby label is missing, is not `<start of the name>… standby`, or any glyph run needs more room than it was given. In the overflow check this scene allows only that one ellipsis. |
| `ui-guard 2 reachability` | Scrolling a list `steps` times never draws its last row, or draws it cut off. |
| `ui-guard 3 input` | A key the screen shows does nothing: a digit, Enter, a ring swipe and tap, Esc. A screen "acts" when it sends a new page or, in a pixel font, new tiles. |
| `ui-guard 4 back target` | A double click lands anywhere but the registered target. The page is compared with the target scene by its container names, head text and image count. `exit` means the app asks the glasses to close, `same` means a popup closes in place. |
| `ui-guard 5 no side effects` | A flow that is opened and then cancelled with Back changes stored settings (navigation memory keys excepted), or calls a write API (a send, a choice, an AI chat create, delete or engine change). |

Variants. Every scene runs in native text and in all 18 pixel fonts, in English. A scene with `langs: true` also runs in
the other eight languages in four fonts (native, Scientifica, Blex, Galmuri14). The native width check is exact only
for ASCII lines: the harness has no canvas and measures a non-ASCII character differently from the app, so the
language runs depend on the pixel fonts for CJK text. A change to the check or the harness must keep that in mind.

## How to add a screen, menu or popup

Add ONE `scene({...})` to `tests/ui-guards.mjs`:

```js
scene({ id: 'my-screen', area: 'what it is', kinds: ['text'], langs: true,
  make: dataModule('email'),            // a harness maker: (font) => harness; default is the Coding fixture
  open: async h => { await h.pickRow(2); await settle(h); },
  back: 'email-list' });                 // a scene id, 'same' or 'exit'
```

Optional fields: `fonts` (a list, default all), `reach: { last: 'Row text', steps: 30 }` for a list,
`keys: [{ label, press(h), ok(h, font, before) }]` for the keys a popup shows, `plain: true` for a page that shows
agent Markdown, `allowCut` and `allowEllipsis` (regular expressions) where a cut or an ellipsis is the design.
A flow that must store nothing when cancelled is a `flow({...})` entry (it has `open(h)`; the guard presses Back).

List row indexes: row 0 of a module list is the module button, the body starts at row 1 (`h.pickRow(n)`).

The registry check fails when a new `kind` appears in `type Screen` in `app/src/main.ts` and no scene lists it. Fix it by
adding a scene whose `kinds` names it. A kind that cannot be driven in the harness goes into `waived` in that test with
the reason (it is empty today).

## Known failures

`KNOWN_FAILURES` in `tests/ui-guards.mjs` lists a violation that is not fixed yet: `{ scene, font?, lang?, check, why }`.
The guard still runs the entry and then asserts that the violation still happens. When the cause is fixed the test fails
with "known failure no longer happens; delete it", so the list cannot rot. Never add an entry to skip a check.

Open entries: none. `ai-new-chat` was removed on 2026-12-18 (ask-ai worker): a new AI chat is a draft until its first
question (`app/src/ai-draft.ts`), so New chat opened and left creates nothing. The same worker added the flows
`ask-ai-messaging-menu`, `ask-ai-email-ctrl-i`, `ask-ai-chat-page` and `ask-ai-markets-company`. Krakora's "ask AI
<words>" cancel window is covered by the `Jarvis ask AI with words` test in `tests/ui.test.mjs` (no create after Cancel
or a double tap), not by a guard flow: the guard context has no wake-word helper.

## Rules the guards enforce, and where the code applies them

- **Standby slot (Krakora) in a proportional pixel font.** The slot counted cells, but a proportional font's cell is one
  pixel, so `Jarvis standby` was clipped to `J…` in Blex and every larger font. `standbySlotCells()` in
  `app/src/wake-targets.ts` now sizes the slot to the widest short standby label of any language, measured in that font.
- **The assistant's name in a slot (2026-12-18).** The name is a setting (`app/src/assistant-name.ts`, at most 12
  characters). Where a label holding it does not fit, `fitWithName()` shortens the NAME with `…` and keeps the other
  words (`Maximili… standby`); a monospace font counts characters, a proportional one pixels. The slots are sized for
  the default name, so they never move with the setting (the native text-page slot is 160 px since 2026-12-18).
- **Left status beside the slot (Coding page).** `fitStatusLeft()` in `app/src/main.ts` drops, in this order: the
  animated dots (`Processing...` to `Processing`), the second word (`Burning Tokens` to `Burning`), the model name. The
  spinner and the state word are never cut. An ellipsis remains only when nothing fits.
- **Numbered lists take their digit.** The Claude question dialog lists `1. ...` to `4. ...`: the keyboard digit now picks
  that row (`choiceDigits` in `app/src/main.ts`), as a tap does.
- **Coding text choices.** The `coding-text-choices` scene opens a nine-item
  list with a long label. The registry checks all fonts for width and access to
  row 9, exercises digits and ring input, and verifies Back returns to the reply
  without a send. Long labels use three dots at the width limit, and the phone
  buttons wrap the full labels.
- **Coding replies are plain text on the glasses.** `plainMarkdown()` in `app/src/text.ts` removes `**`, `__`, `*`, `_`,
  `~~` and backtick markers and keeps the words and the line count. AI Chat answers are not changed.
