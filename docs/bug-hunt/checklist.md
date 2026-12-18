# HUD Desk bug-hunt checklist

Updated 2026-12-18 UTC

For each screen in the assigned unit, record its entry path, fixture, font, device/surface and result. Record `passed`, `candidate`, `blocked` or `not applicable` for each applicable check and include the reason for gaps. Use the current [`docs/ui-guards.md`](../ui-guards.md) when present. The regression checks below also cover the recent cases recorded in `docs/worklog.md`.

## On every reachable screen

1. Start with the largest selectable pixel font, then repeat the vulnerable steps with Blex and Dogi. Confirm the saved font after returning and reopening. Check long rows, wrapping, descenders, line pitch, headers and footers, redraws, and the first and last visible/selectable rows. Traverse empty, one-row, full, and overflow/paged lists. Check that the cursor, hit area, and visible rows agree at page boundaries and when size changes.
2. Exercise tap, double tap, hold and release, upward and downward swipe, and ring navigation/select/back. Use official automation actions (`click`, `double_click`, `long_press`, `long_press_release`, `up`, `down`) for the simulated glasses. Test the phone preview separately with actual touch input or CDP touch (`scripts/check-preview-gestures-simulator.mjs`). Check event ownership under popups and confirm an input produces one action. Record simulator ring emulation as such.
3. Exercise all arrows, Enter, Esc and digits, then Ctrl shortcuts including Ctrl+F, Ctrl+P, Ctrl+Shift+F and Ctrl+I. Compare the active `?` page and the documented target on each screen. Try while the page, search field, menu or popup has focus. Check ignored shortcuts and text entry where appropriate. Esc and the back gesture should give the right parent, focus, filter, scroll and selection from every detail, picker, preview, empty view and deep link.
4. Apply input on the phone then glasses, and reverse the direction, in the same simulator session via **On your glasses**. Watch both views after each step. Compare shared selections, opened item, unread indicators, font and status when applicable. A standalone phone preview with a separate session cannot verify this.
5. Exercise no content, no matches, very long text, slow/rejected responses and repeated events if the fixture can supply them. Compare the phone and native glasses layout. Open a pick/review/send/delete/Ask AI flow and cancel at each available step. Inspect synthetic state for new rows, draft activity, read marks or writes that should not happen. Check initial state, failure, and recovery. Use read and send fixtures where they exist.
6. Switch between bridge, Chesly and No PC mode on the phone with invented connection values and no live services. Check unsupported states, safe fallback, preserved selection and purposeful reconnection. Use a local fake backend when testing connected behavior. Record a fixture gap when only the UI state can be tested. Background the phone app, restore it, reload, and check the last screen, scroll, keyboard reconnect, and selection. Record simulated visibility changes separately from physical suspend/resume.

## Unit routes

| Unit | Walkthrough and fixtures |
| --- | --- |
| Coding | Recent → workspace and agent filters → session → numbered choices or voice review → cancel → list; workspace/Orca board → item → back. Store samples for sessions and board, `--state` for mutable working/waiting/menu and send journal when supported. Never launch or send input to a real agent. |
| Email | Mailbox and labels → unread/long thread → image or attachment → find/next match → reply review/cancel → Ask AI → back. Demo and store samples. |
| Messaging | Chat list → filter/network picker → Ctrl+F → matching list → open hit → back to search → no match → clear. Try Search result vs direct unread open, then return, refresh, and compare HUD count. Try canceling a reply and Ask AI. Demo for keyboard search, `--state` for fake Beeper read receipts and stale unread counts. Read `/__fixture/beeper` on the fixture's app port for the synthetic call and send journal. |
| Reader | Saved copy/news/library → long document → flip or swipe to a boundary → search → image/font picker → Ask AI or share review/cancel → list. Use invented Demo/store documents such as the field station handbook and trail-maintenance article. |
| AI Chat | Recent and empty list → new/continue → engine/model/effort → fake reply or failed start → back. Enter via Ask AI from an invented document/thread/chat, cancel or force failure, and check Recent for orphan empty chats. A fixture that always rejects create can only cover the rejection path. |
| Markets | Demo watchlist → quote → company, charts and estimates → lookup with an unknown symbol → share picker and cancel → back. Use the fictional Demo securities and keep real providers disconnected. |
| HUD home and menus | Cards and unread counts → Ctrl+P command palette → last row/next page → return → More actions paging → Jarvis popup (`--wake`) with number keys and ring → Ctrl+Shift+F fonts → `?` and back. Check header/footer capacity and popup input capture. |
| Phone Settings | Connection and source toggles → collapsible cards → module settings → preview and keyboard reconnect → fonts/language/Help → resume and back. Use the simulator phone page for paired preview and `--phone` for isolated narrow/wide phone layouts. Keep external links closed. |

Use the first failing and last good states for evidence. Capture the glasses screenshot from `/api/screenshot/glasses` on the assigned automation port and the phone via the matching WebView page or Orca browser. Native PNGs may need compositing on black for viewing. Store the sanitized PNG and any synthetic state excerpts under `.local/bug-hunt/<run-id>/<unit-slug>/`.
