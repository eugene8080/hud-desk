# HUD Desk features (paste source for Even Hub)

Formerly Orca Glass (renamed 2026-11-27; the plugin ID stays com.eugene8080.orcaglass).

Updated: 2026-11-30. Current beta: **1.0.118**. Public: **1.0.36**.

Open this file when you update a release in Even Hub:

- **Description** (Store listing > Description > Edit): paste the block under "Paste: store
  description". Portal limit 2,000 characters. `store/description.txt` holds the same text; a test
  (`tests/store-features.test.mjs`) fails if the two differ or the block is over the limit.
  Category: Productivity (Eugene, 2026-11-30; was AI). The editor's other fields: Tags (5 at most:
  orca, claude, codex, email, chat).
- **Descriptions and taglines in other languages:** eight files `store/description.<tag>.txt` (ja,
  zh-Hans, zh-Hant, ko, fr, de, it, es: the languages of Even's own app), listed with their taglines
  under "Paste: other languages". Agent translations (Claude Opus 5.5, 2026-11-30) of the English
  block below; no native speaker has reviewed them. `store/translations.json` holds the sha256 of
  `store/description.txt` (LF line endings) they were made from; the test fails when the English
  changes and the hash does not. Not pasted anywhere: the Even Hub description editor has one About
  field and no language choice, and Basic info one tagline (Eugene in the portal, 2026-11-30). Only
  the review release notes are asked for per language (section "Paste: review release notes").
- **Changelog** (the build's release note): paste the block under "Paste: what's new". Limit 500
  characters (`npm run beta:update` refuses longer text).

Rule for every agent: each beta release updates this file in the release commit: the feature list,
"Paste: what's new", and the description block when a listed feature changed. See `CLAUDE.md`,
"Release policy". A release that changes the English description block re-translates all eight
`store/description.<tag>.txt` files (and the taglines if the English tagline changed) and writes
the new hash into `store/translations.json` in the same commit; each stays within 2,000 characters.

## Feature list (beta 1.0.89)

### All modules

- Row 0 of the home screen selects the module: [Coding], or [Email] when the bridge offers it (the
  brackets mark it as a button). Click cycles; the title "HUD Desk <version>" sits in the centre and the module's count on the right.
  The app reopens in the last module. A module opened before shows its last rows at once and
  refreshes in place.
- Phone page (in the Even app): the same module switch, linked both ways with row 0.
- Reader shared by every module: nine text rows, whole-page swipes with `Pg X/Y` in the status row,
  hanging indents on wrapped lines, one Font list (Native ~10x27; single-pixel proportional pixel
  fonts that wrap by pixel width like Native text: Galmuri14, Helvetica 17 and Cronyx 17, and on
  trial since 1.0.105 Sony 8x16 (monospace), MS Sans Serif 20, Roboto 8x19 (Roboto Mono ExtraLight),
  Ark Pixel 16, Galmuri11 and Helvetica 14, and since 1.0.106 Blex 8x19 (IBM Plex Mono ExtraLight,
  strokes drawn 1 px); then the monospace pixel fonts UW ttyp0 8x15, Misc Fixed 7x14, Departure
  7x14, Misc Fixed 6x13, Terminus 6x12, GohuFont 6x11, Scientifica 5x11; Compare fonts screen,
  where every monospace font's name ends in 'mono'), App
  Brightness 15 down to 1. Both lists wrap at the ends.
- With a pixel font, the user's turns sit on a dim background so they stand out. The reader's
  long-press menu's Background row opens Compare backgrounds, where you choose: Halo On/Off, None,
  Dim replies (the default: no background, the other side's text dimmer; Email shows None), Ink
  5/16, 1/4 and 1/8, Lines 1/6 and 1/8 (dotted), Dots 1/6, 1/8 and 1/16, Tube 1/4, 1/8 and 1/2,
  1px frame, and two terminal-style marks that light nothing behind the letters: Left bar (a quote
  bar in place of the '/') and Underline. The patterns light their pixels at the dimmest grey the
  glasses show, so since 1.0.114 each lights half as many pixels as before to look dimmer.
  Halo (on by default, 2 px) keeps the background dark next to every letter. Font and Background open their comparison
  pages directly: swipe moves the '>' mark, click uses it (on the Halo row: toggles it), double-click
  goes back unchanged. Compare fonts lists Native text first, then the pixel fonts large to small
  on two pages (Native stays at the top of both), every font name starting at Native's left edge
  and every sample sentence in one column. Markdown tables line up in every pixel font (padded
  to the pixel in the proportional ones). The keys page, Usage and Compare backgrounds draw in a
  monospace font (UW ttyp0 8x15 or smaller) when the reader uses a proportional one. Native text is labelled with its measured size,
  ~10x27: letters about 10 px wide on average (proportional, 4-17 px), lines 27 px apart.
- Images: [Photo N] in Chat; [Image N: name] in a mail where the picture appears, including pictures a
  newsletter links to (fetched from the sender's server only when opened, https and public addresses
  only; tracking pixels, icons and ad servers skipped); [Image N] where a picture was pasted
  into a Claude or Codex session. A click on the page opens its first picture. A click cycles the
  views: Original Picture (whole; a chart or screenshot in four flat tones, a photo as thin bright outlines over a
  dot pattern, as G2oom draws its scenes; a mostly white picture in negative), Zoom (at least twice
  the size, in sections; a tall screenshot fills the width), AI Readout (the PC's local vision model reads it as text: chart values, screen text, or
  what a photo shows; its pages have no divider and "AI Readout 1/2" in the caption box) and AI
  Labels (when the PC has a vision model: the local AI reads every printed line of a chart,
  infographic or screenshot (title, legend, ticks, notes, source) and HUD Desk draws it back where it
  was printed, in Scientifica 5x11 with a 1 px dark halo, over the picture with its own tiny text
  cleared; positions come from the picture's own pixels, lines the AI misread or that match no
  printed text are left as printed; tick labels that would collide are thinned; a photo the AI
  finds no text in skips it; charts only before 1.0.101). A picture is read in the background from
  the moment it opens (AI Readout first, then AI Labels, one model call at a time), so both are
  usually ready when clicked; leaving the picture or the viewer stops that reading. Swipe moves through sections or text pages, then pictures; n toggles negative; a caption
  shows the view and position; double-click goes back.
  Tube 1/2 draws CRT scanlines on every third pixel row across the whole screen, over a half-lit
  band behind your turns; Tube 1/4 and 1/8 scan your turns only, over a quarter- and eighth-lit band.
  The 1px frame puts consecutive messages of yours in one frame.
  Native text has no background option in the SDK.
- Keeps loading with the phone screen off.
- Menus in English, 简体中文, 繁體中文, Français, Deutsch, Italiano, 日本語, 한국어 and Español, the
  languages of Even's own app (1.0.118). The phone's Settings > Language starts with Automatic
  (follows the phone's language); a saved English or Japanese stays. Chat days and Usage times
  follow the language. Every language but English is the agent's translation, pending native
  review; bridge messages and voice input stay English. Chinese (Traditional and Simplified),
  Japanese and Korean draw in every pixel font from one shared 12x12 table (Fusion Pixel 12: Hong Kong
  Traditional forms, GB2312 Simplified and the 2,350 common Hangul syllables; Korean and
  Simplified since 1.0.117).
- Bridge on Windows; macOS bridge scripts exist but are not verified on a real Mac.

### Coding (Orca and Hermes agents)

- Sessions from Claude, Codex, Cursor, OpenCode, OpenCode 2, Pi, OpenClaude and Hermes Agent
  (bots, sessions, scheduled jobs), with workspace and agent labels and the model name.
- Filter by Agent and Filter by Workspace (multi-select), on the glasses and the phone page.
- Read marks as in Email and Chat (1.0.95): '/' unread, '-' read, the moving dot while working.
  Orca sessions use Orca's own unread flag (its bell); other sessions turn '/' on new output since
  they were last opened on the glasses. Opening marks a session read on the glasses only: Orca's
  bell stays until the session is viewed in Orca (its CLI clears unread per worktree only).
- Reader opens at the start of the latest reply; swipe down on the last page to refresh. Status row
  shows working or waiting, the model, a spinner and the response timer. Markdown tables line up in
  small fonts.
- Voice: hold for a full-screen voice page, local Whisper on the PC with silence detection; release
  to review, click to send, double-click to cancel.
- Numbered choices: click opens the current question's choices; answer single-select Hermes
  clarify questions.
- Usage for Codex, Claude and Cursor with reset times in Computer, Phone or Absolute mode.

### Email (Gmail; only when the bridge has a mail set-up)

- Opening a thread marks it read in Gmail. With a Bluetooth keyboard: compose, reply, reply all and
  forward (plain text; a forward leaves out attachments), archive, delete (to Trash), mark unread or
  read, star, and undo (z) for a minute. Drafts show on the glasses; the bridge sends each draft once.
- Threads newest first, eight a page (seven with two mailboxes), sender and subject, time today or date, `/` for unread
  and `-` for read in the gutter, unread count on row 0. While a page loads, a moving dot shows
  Email is working (Loading email…, then Loading more… until the page is complete).
- Several Gmail accounts, one on screen at a time. With two or more, the row under row 0 shows the
  mailbox address and a click switches to the next one; the phone page has a choice per address.
  Each mailbox keeps its own label picks. A newly added mailbox starts with its Inbox.
- Filter by Label on the glasses and the phone page (shared picks): the labels of the mailbox on
  screen with unread counts, several at once. The phone has a type-to-narrow box; on the glasses,
  hold to search by voice (labels containing every spoken word; double-click clears).
- Threads read oldest to newest and open at the top of the newest message, which starts its own page
  (a one-message mail opens on page 1); quoted reply history is
  removed and hard-wrapped plain text is reflowed to the glasses' width.
- Mail routes answer only over the private Tailscale address, never through the public tunnel.

### Chat (Beeper; only when the bridge has a Beeper set-up)

- Chats from the networks Beeper Desktop connects (WhatsApp, Signal, Telegram, ...), eight a page,
  most recent first, `/` unread and `-` read, unread chats counted on row 0. Each row as in WhatsApp
  Desktop (1.0.113): the unread count after the name, then the time today, Yesterday, the weekday up
  to a week back, else the date, with the chat app: `EvryMan{3} [22:17|WhatsApp]`, in the phone's time zone (1.0.115).
- Filter by Network on the glasses and the phone page (shared picks). On the glasses, All networks
  while on turns every network off; with none or some on it turns them all on (1.0.116).
- Reader opens on the newest message: pages fill back from it, so the last page is full and the short
  page is the oldest (1.0.98); a newest message longer than a page starts its own page; your messages start `/ `, others `> ` with the sender, with
  no blank row between messages and line breaks kept.
- Voice notes and other media show as tags (`[Voice 0:12]`, `[Photo]`, ...). A click transcribes
  the voice notes on the page on screen, on the PC (FunASR SenseVoice, tuned for Cantonese, HK
  Traditional characters).
- Translate: English (reader menu and phone, off by default) adds an English translation in
  brackets after messages and transcripts in other languages, made by a local Ollama model.
- Each of these is offered only when the bridge PC has its engine: without FunASR and ffmpeg a
  click does not transcribe; without Ollama and the model, Translate is hidden.
- Voice reply as in Coding: hold, release to review, click to send, double-click to cancel. A send
  is never repeated automatically. Opening an unread chat marks it read in Beeper.

### Bluetooth keyboard (paired with the phone, while HUD Desk is open in the Even app)

- Gmail's PC shortcuts in every module: j/k or Up/Down move (in a reader j/k open the next or
  previous row of its list and Up/Down turn pages), o or Enter opens, u or Esc goes back (never closes
  the app), Space and Shift+Space (or Left/Right, PageUp/PageDown) turn pages, Tab switches module,
  ? shows the keys on the glasses, one row per action with its keys on the right.
- Email: c compose, r reply, a reply all, f forward, e archive, # delete, Shift+U unread, Shift+I
  read, s star, z undo. Coding and Chat: r types a reply.
- Drafts open on the glasses and are typed in the phone page's boxes (Tab moves between To, Cc,
  Subject and message). Mail: Enter is a new line, Ctrl+Enter reviews; a reply: Enter reviews,
  Shift+Enter is a new line. Enter on the review sends once; Esc edits; Esc while typing closes and
  keeps the draft.
- Typing in the Email label picker searches labels. Voice stays on the glasses' tap-and-hold.
- IDE keys (VS Code style): Ctrl+, the long-press menu's actions, Ctrl+P quick open (type to filter
  sessions, chats or mail), Ctrl+Shift+P command palette, Ctrl+Tab recent conversations (release
  Ctrl to open), Ctrl+F find in the conversation (Enter or F3 next), Ctrl+1/2/3 modules,
  Ctrl+Home/End first and last page, Ctrl+R refresh, Ctrl+N new session or mail, Alt+Left/Right
  back and forward. Ctrl+E is the recent list without holding Ctrl. The ? page shows every key in
  two columns in the pixel font. An "Enable BT keyboard" button at the top of the phone page connects
  the keyboard with one press and shows whether keys arrive. Pages opened from Ctrl+, or Ctrl+Shift+P
  go back one layer, to that menu.

### Not yet built

- Reader for documents. Sign-in for other people's own Google accounts (each
  user runs the bridge with a mail set-up on their own PC today).

## Paste: store description

<!-- description:start -->
Read your agent sessions, email and chats on G2. Talk, type on a Bluetooth keyboard, open pictures.

HUD Desk (renamed from Orca Glass) connects G2 to the coding agents, email and Beeper chats on your Windows PC or Mac. The top row switches Coding, Email and Chat.

Coding:
- Claude Code and Codex sessions, with or without Orca; through Orca also Cursor, OpenCode, Pi, OpenClaude and Hermes Agent, with model and status.
- Filter by Agent and Workspace. Usage bars: Codex, Claude, Cursor.
- Hold to talk: Whisper on your PC, review, then send. Answer numbered choices.

Email (Gmail, or any IMAP/SMTP account):
- One mailbox at a time, Filter by Label with voice or typed search. Opening a thread marks it read.
- With a keyboard: compose, reply, reply all, forward, archive, delete, star, undo. Drafts show on the glasses; review, then send.
- Pictures in mail and newsletters.

Chat (Beeper: WhatsApp, Signal, Telegram and more):
- Rows show the day and the app; Filter by Network; formatting kept.
- Voice notes transcribed (Cantonese tuned). English under each line. Photos open on the glasses.

Pictures: Original Picture (tuned for G2), Zoom in sections, AI Readout (a local AI describes it) and AI Labels (printed text redrawn sharp).

Keyboard: Gmail-style keys everywhere, VS Code-style Ctrl+P, Ctrl+Shift+P, Ctrl+F; ? shows every key.

Display: book-style pages in Native text or pixel fonts, down to Scientifica 5x11 (114 columns), with Chinese, Japanese and Korean; backgrounds (lines, dots, scanlines, left bar, underline); App Brightness. Menus in English, 简体中文, 繁體中文, Français, Deutsch, Italiano, 日本語, 한국어 and Español.

Requires G2, the Even Realities app (iPhone untested), Tailscale on your phone, the bridge on your PC. Setup is one command on Windows or macOS. Everything runs on your PC. Try the demo without a PC.

Source: https://github.com/eugene8080/hud-desk
Fork of: https://github.com/2ero20ne/orca-glass under MIT License
<!-- description:end -->

## Paste: other languages

Each file is the description block above in that language, to paste as it is: within 2,000
characters, the same lines as the English, every URL kept. The files and the taglines are agent
translations (Claude Opus 5.5, 2026-11-30); no native speaker has reviewed them. **Not verified:
whether the Even Hub portal takes a description and a tagline per language** (not checked, nothing
pasted, as of 2026-11-30). Tagline limit: 1 to 50 characters (Even Hub CLI
`--tagline`); the test checks each row.

| Language | Description file | Tagline |
| --- | --- | --- |
| English (en) | `store/description.txt` | Agents, inbox, chats. Heads up, hands free. |
| 日本語 (ja) | `store/description.ja.txt` | エージェント、受信トレイ、チャット。前を向いたまま、手ぶらで。 |
| 简体中文 (zh-Hans) | `store/description.zh-Hans.txt` | 智能体、收件箱、聊天。抬头即看，解放双手。 |
| 繁體中文 (zh-Hant) | `store/description.zh-Hant.txt` | AI 代理、收件匣、聊天。抬頭就看，雙手自由。 |
| 한국어 (ko) | `store/description.ko.txt` | 에이전트, 받은편지함, 채팅. 고개는 들고, 손은 자유롭게. |
| Français (fr) | `store/description.fr.txt` | Agents, e-mails, chats. Tête haute, mains libres. |
| Deutsch (de) | `store/description.de.txt` | Agents, Mails, Chats. Blick nach vorn, Hände frei. |
| Italiano (it) | `store/description.it.txt` | Agenti, posta, chat. Sguardo avanti, mani libere. |
| Español (es) | `store/description.es.txt` | Agentes, correo, chats. Cabeza alta, manos libres. |

Menu, view, module and gesture words in the translations are the app's own (app/src/i18n/<tag>.ts,
beta 1.0.118; checked 2026-11-30):

- ja: コーディング・メール・チャット; エージェントで絞り込み, 作業場所で絞り込み; ラベルで絞り込む;
  ネットワークで絞り込む; 元の画像, 拡大, AI 読み取り, AI ラベル; 横線, 点, 左の線, 下線;
  アプリの明るさ; 使用量; 長押し, 確認; グラス; 作成, 返信, 全員に返信, 転送, アーカイブ, 削除,
  スター, 元に戻す.
- zh-Hans: 编程、邮件、聊天; 按智能体筛选, 按工作区筛选; 按标签筛选; 按网络筛选; 原图, 放大,
  AI 识读, AI 标注; 横线, 圆点, 左侧竖条, 下划线; 应用亮度; 用量; 长按, 检查; 眼镜; 写邮件, 回复,
  全部回复, 转发, 归档, 删除, 星标, 撤销.
- zh-Hant: 程式、郵件、聊天; 依代理篩選, 依工作區篩選; 依標籤篩選; 依網路篩選; 原始圖片, 放大,
  AI 判讀, AI 標示; 橫線, 圓點, 左側直條, 底線; App 亮度; 用量; 長按, 確認; 眼鏡; 撰寫, 回覆,
  全部回覆, 轉寄, 封存, 刪除, 星號, 復原.
- ko: 코딩, 이메일, 채팅; 에이전트별 필터, 작업 공간별 필터; 라벨별 필터; 네트워크별 필터; 원본 이미지,
  확대, AI 판독, AI 라벨; 선, 점, 왼쪽 막대, 밑줄; 앱 밝기; 사용량; 길게 눌러, 확인; 글래스;
  메일 쓰기, 답장, 전체 답장, 전달, 보관, 삭제, 별표, 실행 취소.
- fr: Code, E-mail, Discussions; Filtrer par agent, Filtrer par espace de travail; Filtrer par
  libellé; Filtrer par réseau; Image d'origine, Zoom, Lecture IA, Étiquettes IA; Lignes, Points,
  Barre à gauche, Souligné; Luminosité de l'appli; Utilisation; Maintenir pour parler, vérifier;
  lunettes; clavier BT; rédiger, répondre, répondre à tous, transférer, archiver, supprimer, annuler.
- de: Coding, E-Mail, Chat; Nach Agent filtern, Nach Arbeitsbereich filtern; Nach Label filtern;
  Nach Netzwerk filtern; Originalbild, Zoom, KI-Auslesen, KI-Beschriftung; Linien, Punkte, Linker
  Balken, Unterstrich; App-Helligkeit; Nutzung; Halten, prüfen; Brille; Leseansicht; BT-Tastatur;
  verfassen, antworten, allen antworten, weiterleiten, archivieren, löschen, rückgängig.
- it: Codice, Email, Chat; Filtra per agente, Filtra per area di lavoro; Filtra per etichetta;
  Filtra per rete; Immagine originale, Zoom, Lettura IA, Etichette IA; Righe, Punti, Barra a
  sinistra, Sottolineato; Luminosità app; Utilizzo; Tieni premuto, rivedi; occhiali; scrivi,
  rispondi, rispondi a tutti, inoltra, archivia, elimina, Speciale, annulla.
- es: Código, Correo, Chats; Filtrar por agente, Filtrar por espacio de trabajo; Filtrar por
  etiqueta; Filtrar por red; Imagen original, Zoom, Lectura IA, Etiquetas IA; Líneas, Puntos, Barra
  izquierda, Subrayado; Brillo de la app; Uso; Mantén pulsado, revisa; gafas; redactar, responder,
  responder a todos, reenviar, archivar, eliminar, destacar, deshacer.

Differences from the app's words, kept on purpose:

- Every language: the two filters as one phrase, as the English "Filter by Agent and Workspace"
  (エージェントと作業場所で絞り込み, 按智能体和工作区筛选, 依代理和工作區篩選, 에이전트별, 작업 공간별 필터,
  Filtrer par agent et espace de travail, Nach Agent und Arbeitsbereich filtern, Filtra per agente
  e area di lavoro, Filtrar por agente y espacio de trabajo).
- Every language: the scanline background by what it draws, as the English "scanlines" does
  (走査線, 扫描线, 掃描線, 주사선, balayage, Scanlines, scansione, barrido), not the option name Tube
  (ブラウン管, 显像管, 映像管, 브라운관, Tube, Röhre, Tubo, Tubo).
- Every language: Native text with a noun added (標準フォント, 原生文字, 原生文字, 기본 텍스트, texte
  natif, nativer ... Schrift, testo nativo, texto nativo); the Font menu shows the word alone (標準,
  原生, 原生, 기본, Natif, Nativ, Nativo, Nativa).
- de: "Hintergründe" (the app shortened Background to "Stil" to fit the menu row); "markieren" for
  star (keys page "Stern", status "Mit Stern markiert").
- fr: "suivre" for star (the app's "Suivi" is a noun); "chats" in the first two lines, where the
  English describes chats (the module is "Discussions"); key names Ctrl and Shift, not Maj.
- es: "fuentes de píxeles" (the app shortened Font to "Letra"; the phone label is "Tipo de letra");
  "chats" in the first two lines (the module is "Chats").
- it: "Luminosità app" is the menu row; the page title is "Luminosità dell'app".
- zh-Hant: "程式設計代理" in line 3 describes coding agents; the module is 程式.
- Every language: key names as on the app's keys page (Ctrl, Shift; not Strg/Umschalt, Maj,
  Mayús, Maiusc); Spanish as in Spain (gafas, mantén pulsado); Traditional Chinese as written in
  Taiwan (工作階段, 封存, 轉寄, 復原).

## Paste: review release notes (public submission of 1.0.118)

Even Hub asks for release notes for each language in app/app.json supported_languages when a build
is submitted for review (docs/ship/app-submission, 'Release notes': 1-3 lines per locale, what changed
for the user). The public build is 1.0.36, so these describe what is new since then. Agent
translations (Claude Opus 5.5, 2026-11-30), not reviewed by native speakers. 'zh' is one field for
both scripts: Simplified first line, Traditional second.

en:

```
New since 1.0.36: Email (Gmail or IMAP) and Chat (Beeper: WhatsApp, Signal, Telegram and more) beside your coding agents. Pictures on the glasses with AI Readout and AI Labels. Bluetooth keyboard, pixel fonts, reader backgrounds and menus in nine languages.
```

zh:

```
1.0.36 以来新增：在编程智能体之外，加入邮件（Gmail 或 IMAP）和聊天（Beeper：WhatsApp、Signal、Telegram 等）。在眼镜上查看图片，支持 AI 识读和 AI 标注。蓝牙键盘、像素字体、阅读背景，菜单支持九种语言。
自 1.0.36 起新增：在程式代理之外，加入郵件（Gmail 或 IMAP）與聊天（Beeper：WhatsApp、Signal、Telegram 等）。在眼鏡上檢視圖片，支援 AI 判讀與 AI 標示。藍牙鍵盤、像素字型、閱讀背景，選單支援九種語言。
```

fr:

```
Nouveau depuis 1.0.36 : E-mail (Gmail ou IMAP) et Discussions (Beeper : WhatsApp, Signal, Telegram…) à côté de vos agents de code. Images sur les lunettes avec Lecture IA et Étiquettes IA. Clavier Bluetooth, polices pixel, fonds de lecture et menus en neuf langues.
```

de:

```
Neu seit 1.0.36: E-Mail (Gmail oder IMAP) und Chat (Beeper: WhatsApp, Signal, Telegram u. a.) neben deinen Coding-Agenten. Bilder auf der Brille mit KI-Auslesen und KI-Beschriftung. Bluetooth-Tastatur, Pixelschriften, Lese-Hintergründe und Menüs in neun Sprachen.
```

it:

```
Novità dalla 1.0.36: Email (Gmail o IMAP) e Chat (Beeper: WhatsApp, Signal, Telegram e altro) accanto ai tuoi agenti di codice. Immagini sugli occhiali con Lettura IA ed Etichette IA. Tastiera Bluetooth, font pixel, sfondi di lettura e menu in nove lingue.
```

ja:

```
1.0.36 からの新機能: コーディングエージェントに加えて、メール (Gmail または IMAP) とチャット (Beeper: WhatsApp、Signal、Telegram など)。画像をグラスで表示し、AI 読み取りと AI ラベルに対応。Bluetooth キーボード、ピクセルフォント、背景、9 言語のメニュー。
```

ko:

```
1.0.36 이후 새 기능: 코딩 에이전트와 함께 이메일(Gmail 또는 IMAP)과 채팅(Beeper: WhatsApp, Signal, Telegram 등). 글래스에서 이미지 보기, AI 판독과 AI 라벨. 블루투스 키보드, 픽셀 글꼴, 리더 배경, 9개 언어 메뉴.
```

es:

```
Novedades desde 1.0.36: Correo (Gmail o IMAP) y Chats (Beeper: WhatsApp, Signal, Telegram y más) junto a tus agentes de código. Imágenes en las gafas con Lectura IA y Etiquetas IA. Teclado Bluetooth, fuentes de píxeles, fondos de lectura y menús en nueve idiomas.
```

## Paste: what's new

<!-- whatsnew:start -->
1.0.118: Menus in the nine languages of the Even app: English, 简体中文, 繁體中文, Français, Deutsch, Italiano, 日本語, 한국어, Español. HUD Desk follows your phone's language; choose another under Settings > Language. Chat days and Usage times follow it too. The translations are new: corrections are welcome.
<!-- whatsnew:end -->
