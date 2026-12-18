# Even SDK feature requests
Updated: 2026-12-16

## Submitted requests

2026-11-03 user explicitly authorizes filing the requests in GitHub and Discord.
Used the user-designated dedicated Chrome profile (Eugene), not the restricted
<work domain> profile. Verified published issue/thread bodies after submission.

| Request | GitHub | Discord |
| --- | --- | --- |
| Native near-field framed popup | [#44](https://github.com/even-realities/everything-evenhub/issues/44) | [Forum thread](https://discord.com/channels/1301124787740868620/1484753075590664332/threads/1567124600658202754) |
| Scroll-to-bottom / auto-follow | [#45](https://github.com/even-realities/everything-evenhub/issues/45) | [Forum thread](https://discord.com/channels/1301124787740868620/1484753075590664332/threads/1567124754475909202) |

Popup clarification: hold-to-talk is the PRIMARY use case. A larger native input
window must show more rows of dictated/transcribed text and support longer draft
review. After Send or Cancel closes it, the underlying LLM session must stay at
exactly the same position, with no top jump, refresh/reset or text movement. Agent
choice menus are secondary. GitHub #44 body edited to make this explicit; matching
clarification posted in the existing Discord popup thread and verified visible.

SDK response/implementation pending; filing is complete. No other requests filed.
The earlier search notes below predate these submissions.


## Current priorities and submission route

2026-11-03 user narrows the main requests to these two; other ideas below are
background, not the current feature-request scope:

1. Native near-field framed popup menus/custom content, shown and dismissed without
   rebuilding the underlying reader or losing its scroll position.
2. Native text scroll-to-bottom/auto-follow for newest live LLM output; pause when
   reading older text and resume when returning to the bottom.

Read-only search of user's logged-in Even Realities Discord on2026-11-03:
- even-hub-help is a forum, not a text channel. Individual request posts get threads:
  https://discord.com/channels/1301124787740868620/1484753075590664332
- Existing SDK authentication feature-request thread by Dale H links a GitHub issue
  "to track this on github":
  https://discord.com/channels/1301124787740868620/1484753075590664332/threads/1536380592369705010
  https://github.com/even-realities/everything-evenhub/issues/25
- Official repo has other SDK feature-request issues:
  https://github.com/even-realities/everything-evenhub/issues
- Server search for scroll found Oden's Oct31 thread "Things that would make a great
  difference", describing list scroll events, multi-row scrolling, selection on
  rebuild, scroll deltas and event sources. Related, not the exact auto-follow ask.
- Popup and near-field searches did not identify an exact equivalent in inspected
  results. Search was bounded, not an exhaustive duplicate audit. No promise of
  maintainer response or official required filing route was found.
- Recommended route: separate forum posts for the two requests; GitHub issues for
  durable tracking, cross-linked in Discord. This is a recommendation based on the
  observed precedent, not an official submission rule. No message/issue was sent.

## Save or share an image from a plugin (drafted 2026-12-16, rewritten 2026-12-17, not submitted)

The camera part of this request is moot for HUD Desk (2026-12-17). The SDK HUD Desk ships (0.0.16) already has
`captureImageFromCamera()` and `pickImageFromAlbum()`, and Even staff confirmed on the everything-evenhub issue tracker
(#62) that the camera call opens the phone's camera UI under the `camera` permission, while WebView `getUserMedia`
stays unsupported. HUD Desk's camera overlay feature now uses those two calls (app.json declares `camera` and `album`)
and no longer needs `getUserMedia` or a `capture` file input. History, kept for the record: on 2026-12-16 (Android,
Even app with the camera permission granted) `getUserMedia` rejected at once with `NotAllowedError` and no prompt
(betas 1.0.400-1.0.401), and a file input with `capture="environment"` opened the camera but returned no photo
(1.0.402 and 1.0.403); the same input without `capture` worked.

Still open, and what the request now asks for:

1. **Save an image to the phone.** A plugin cannot put a picture it made into the phone's gallery or Downloads.
   Observed 2026-12-16 and 2026-12-17 (Android, betas 1.0.402 and 1.0.403): `<a download>` on a blob URL does nothing
   in the Even WebView (no file, no prompt), and the SDK has no call to save an image or to open a URL in the system
   browser, where a download would work. HUD Desk removed its Download button and saves through its PC bridge only.
2. **Share an image.** `navigator.share({ files: [png] })` opens no share sheet (1.0.402: every share fell back).
3. **The back gesture (to confirm).** In 1.0.403 the Android back gesture inside a full-screen plugin view showed the
   Even app's "Do you wish to exit? This action will stop the current feature." dialog. HUD Desk now keeps a history
   entry while such a view is open and closes the view on `popstate`; if the Even app still shows its dialog, it does
   not pass back to the WebView's history, and a plugin needs an SDK back event (or `canGoBack` honoured) instead.
   Not yet checked on the phone with the new build.
4. **One-tap capture (2026-12-18).** `captureImageFromCamera()` takes no options. On Android it opens a camera
   screen that, after the shutter, shows a review step (check mark / X) before the photo returns to the plugin, so every
   capture costs two taps. A plugin cannot skip it. Ask for an option such as `captureImageFromCamera({ review: false })`
   that returns the photo straight after the shutter.

Draft message for Eugene to post (Even Realities developer Discord, even-hub-help forum, or support). Not posted:

> **Saving and sharing an image from an Even Hub plugin**
>
> Thanks for `captureImageFromCamera` and `pickImageFromAlbum`; they cover our camera use. Three gaps remain on Android:
>
> - A plugin cannot save a picture it made to the phone: `<a download>` on a blob URL does nothing in the Even
>   WebView, and there is no SDK call to save an image to the gallery or to open a URL in the system browser. Could the
>   SDK offer `saveImageToAlbum(base64, name)` (or an open-in-browser call)?
> - `captureImageFromCamera()` always shows a review step (check mark) after the shutter. Could it take an option
>   to return the photo straight after the shutter, e.g. `captureImageFromCamera({ review: false })`?
> - `navigator.share({ files: [png] })` opens no share sheet. Could the WebView support Web Share with files, or the
>   SDK offer a share call?
>
> Use case: HUD Desk lets the user compose one photo with a HUD over it and keep or share it. Today we can only save it
> to the user's PC through our own bridge.
>
> Thanks!

## Earlier ideas


Historical project requests, based on installed SDK0.0.16 investigations. This is
not a fresh audit of a newer SDK. User has Discord open; no agent message/ticket sent.

1. Native reader scroll controls: scroll down/page down/end/latest, read and restore
   scroll offset, and append/update content without resetting the user's position.
2. Native voice/transcription foreground panel like Terminal/Even AI, with opaque
   background, show/hide/update without rebuilding the underlying conversation,
   and independent draft scrolling/focus. Border/z-order alone is not optical depth.
3. Native transcription access: obtain device/phone STT partial/final text, language
   and completion/cancel events rather than only raw microphone PCM.
4. Contextual-menu navigation: supported submenus or programmatic open/replace so
   selecting Filter by Agent can open native agent choices without a second Menu press.
5. Native text layout controls: compact font/line height, explicit alignment and
   documented glyph coverage consistent between simulator and G2. Native dots now
   replace Braille image markers in our session list; no claim about Terminal internals.
6. Optional scrollbar visibility: newly raised request to hide the thick native
   reader scrollbar while retaining smooth scrolling. Exact reported bar location
   still awaiting user confirmation.

Prioritize scroll preservation/controls and native voice panel. User previously
said not to submit SDK tickets; preparing this list does not authorize sending one.
