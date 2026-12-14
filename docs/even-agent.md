# Hey Even read-only pilot

HUD Desk can answer a few English questions from native Even AI on the paired
phone and glasses. The phone calls the PC over private Tailscale HTTPS. HUD Desk
can be closed on the glasses. The PC, bridge, and configured providers must
be available.

## Set up

1. Use the existing private Tailscale Serve setup and connect the phone's
   Tailscale VPN. Use the bridge origin from [self-host setup](self-host.md).
2. In the bridge checkout on the PC, run **npm run even-agent:key -- new**.
   It prints the new token once and invalidates any previous token immediately.
3. In Even App, open **Even AI > Settings > Agent configuration > Custom agent**.
   Name the connection (for example, **HUD Desk test**). Paste the full URL
   and the token into their separate fields.

   `https://<pc>.<tailnet>.ts.net:8443/even-agent/v1/chat/completions`

   HUD Desk shows the URL in **Settings > Help > Advanced > Hey Even (test)**.
   Replace the example origin and port if your private bridge uses a different
   one. Use the final HTTPS address with no trailing slash.
4. Tap **Save**, select the saved agent, and say **Hey Even, are you connected?**
   While this agent is selected, Even's built-in voice commands are off. Hold
   on the glasses dashboard, open **Switch agent**, then choose **Even Agent**
   to restore them. Even also documents switching from full-screen Even AI.

## Questions

- “Catch me up on my messages” gives the unread chat count and up to three
  Beeper chat previews. Each line gives the chat title, unread count when
  available, and its latest preview. The latest message can differ from the
  message that made the chat unread.
- “Anything from Sam?” looks for a chat by title. “What did Sam and I last say?”
  reads the latest outgoing and incoming entries in a single matching chat. The lookup
  checks up to 120 recent chats and asks for a fuller name when several match.
- “Any new email?” gives a count of unread inbox threads and up to three
  Gmail sender names and subjects. “Emails from Sam?” uses Gmail's sender
  search across the Gmail API accounts configured on the bridge and gives up
  to three matching subjects. Counts are for threads and can be lower bounds
  if a search reaches the existing bridge cap or an account is unavailable.
- “And from Sam?” uses the previous read's source for up to two minutes.
  Continuous Listening in Even AI lets you ask it without repeating the wake
  phrase. Say the source again when the context expires.

The pilot uses deterministic matching and short excerpts. It cannot send,
reply, mark items read, change labels, fetch attachments, use IMAP accounts,
or control the glasses. It does not infer what notification is on screen.

## HTTP contract and data handling

- The existing private-host check applies to both routes. The outbound relay
  and public photo listener do not expose them. Keep the listener private
  and use Tailscale Serve without Funnel.
- **GET /even-agent/v1/models** returns a model list with **hud-desk**. The
  Even app uses it when saving the connection.
- **POST /even-agent/v1/chat/completions** accepts UTF-8 JSON with exactly one
  user message, up to 320 characters, in a body of up to 4 KiB. The model and
  Even routing header are ignored, and streaming is unsupported. The reply
  has up to 390 characters of text at **choices[0].message.content**.
- Send **Authorization: Bearer &lt;token&gt;** on either route. The bridge
  stores only a SHA-256 hash of the 256-bit random token in
  **.local/even-agent-key.sha256**. Run **npm run even-agent:key -- status**
  to check whether a key is configured, or **npm run even-agent:key -- revoke**
  to disable the pilot immediately. Restarting the bridge is unnecessary for
  key changes. Store the token only where needed for the native connection.
- The agent accepts up to 20 authenticated requests per one-minute rate
  window and has a 4.5-second response deadline. It uses the existing read
  calls, some of which can finish later. One pilot read can be in flight at
  a time. Responses carry **Cache-Control: no-store**.
- For follow-ups the agent keeps only the key fingerprint, source and expiry
  in memory. Separate Even chats using the same connection share that context.
  Agent logs contain an intent label, result count and elapsed time.
- The native Even app supplies the recognized text and receives the response.
  Even's own voice processing and history policies apply. HUD Desk uses no AI
  engine for the pilot. Message text stays data and cannot trigger actions.

[Even Custom Agent Setup Guide](https://support.evenrealities.com/hc/en-us/articles/18505639031055-Custom-Agent-Setup-Guide)
· [Even AI](https://support.evenrealities.com/hc/en-us/articles/14274515708559-Even-AI)
· [Even privacy policy](https://support.evenrealities.com/hc/en-us/articles/14270525749519-Privacy-Policy-Device-APP)
