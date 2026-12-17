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

## Camera for Even Hub plugins (drafted 2026-12-16, updated 2026-12-16, not submitted)

Request, three parts, all inside the Even app's WebView:

1. Grant `getUserMedia` video to Even Hub plugins, with the Android / iOS permission prompt, per plugin and revocable
   in the Even app (audio only when a plugin asks for it, under the same rules). Today the WebView answers a plugin's
   camera request with a refusal and no prompt.
2. Return the photo from a camera capture file input (`<input type="file" accept="image/*" capture="environment">`).
   Today the camera opens, the user takes and confirms a photo, and nothing comes back to the page.
3. Support the Web Share API with files (`navigator.share({ files })`), or offer an equivalent "share / save image"
   bridge call. Today no share sheet opens for a PNG.

What HUD Desk would use it for: a camera overlay feature. The phone's rear camera fills the phone screen behind the
glasses' HUD while a power level runs, and the shutter makes one PNG of the camera with the HUD over it, which the
user shares or saves. The camera starts only after a tap, every track stops when the page hides, and nothing is
recorded or uploaded.

Observed 2026-12-16 (Eugene's Android phone, Even app with the Android camera permission granted, last used
2026-12-11; HUD Desk beta 1.0.400): `navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' },
audio: false })` exists and rejects with `NotAllowedError` at once (under 350 ms), with no prompt. The bridge log has
the camera line `NotAllowedError -> unavailable` three times (the time was not logged then; the line now carries it).
This looks like the WebView's `WebChromeClient.onPermissionRequest` not granting `RESOURCE_VIDEO_CAPTURE`.

Observed 2026-12-16 (same phone, HUD Desk beta 1.0.402), camera capture dropped: the file input with
`capture="environment"` opened the camera; after the photo was taken and confirmed, the bridge log shows only
`picker opened (shutter, camera)` and no `change` event, no file on the input when the page returned, and no reload.
The same input without `capture` (the gallery chooser) worked end to end: the picked photo arrived, decoded and was
composed. This looks like the WebView's `WebChromeClient.onShowFileChooser` launching the camera intent without an
output URI, or dropping its result. HUD Desk now opens the gallery chooser by default with the hint "Take the photo
with your camera first, then pick it here", and uses `capture` only on a phone where it has returned a photo before.

Observed 2026-12-16 (same phone, beta 1.0.402), no Web Share with files: every share of the PNG fell back; no share
sheet opened. A download link (`<a download>` on a blob URL) gave no file the user could find. Saving through the HUD
Desk bridge to the PC worked. HUD Desk now offers Save on the PC first and Download second when the share sheet is not
available, and says where the file went.

Draft message for Eugene to post (Even Realities developer Discord, even-hub-help forum, or support). Not posted:

> **Camera access for Even Hub plugins (getUserMedia)**
>
> Could the Even app let Even Hub plugins use the phone camera through `getUserMedia`, with the normal Android / iOS
> permission prompt, per plugin and revocable in the app?
>
> Today, on Android with the Even app's camera permission granted, a plugin's
> `navigator.mediaDevices.getUserMedia({ video: true })` rejects at once with `NotAllowedError` and no prompt. It looks
> like the WebView's `onPermissionRequest` does not grant `RESOURCE_VIDEO_CAPTURE` (iOS: `WKUIDelegate`'s media capture
> decision).
>
> Two related gaps on Android (Even app with the camera permission granted):
>
> - A file input with `capture="environment"` opens the camera, but after the photo is taken and confirmed nothing
>   comes back to the page (no `change` event, no file). Without `capture` (the gallery chooser) the picked photo does
>   come back. It looks like `onShowFileChooser` drops the camera intent's result.
> - `navigator.share({ files: [png] })` opens no share sheet. Could the WebView support the Web Share API with files,
>   or could the SDK offer a "share / save image" call?
> - A download link (`<a download>` with a blob URL) does nothing: no file lands in the phone's Downloads folder.
>
> Use case: HUD Desk shows the phone's rear camera behind a HUD that mirrors the glasses, and lets the user take a
> photo of it to share. The camera starts only after a tap and stops when the page hides; nothing is recorded or
> uploaded. For now we ask the user to take the photo with the camera app and pick it from the gallery, and we save
> the picture through our PC bridge.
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
