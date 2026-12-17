// デモモード: 中継サーバなしで全画面を試せる架空データ(審査・ストア画像用)。実在の名前や会話は入れない
import { LANGS, type Lang } from './i18n';
import type { BoardCard, BoardLane, ChatConversation, MailThread, ReaderSettings } from './api';
import { articleChatText, articleTextFile, shareLimits, utf8Length } from './chat-article.mjs';
import { leadSnippet, matchesWords, matchSnippet, queryWords } from './text-match.mjs';
import { DEMO_MARKETS_PROVIDER, demoMarkets } from './markets-demo';

type Thread = { handle: string; title: string; agent: string; state: 'idle' | 'busy' | 'unknown'; unread?: boolean; needsYouAt?: number };

const demoBoardLanes = [
  { id: 'todo', label: 'Todo' },
  { id: 'in-progress', label: 'In progress' },
  { id: 'in-review', label: 'In review' },
  { id: 'verify', label: 'Ready to test' },
  { id: 'completed', label: 'Done' },
];
const demoBoardCards: BoardCard[] = [
  { id: 'demo-ws-1', selector: 'id:demo-ws-1', project: 'my-app', name: 'Release checklist', branch: 'release-checklist',
    status: 'todo', pinned: false, unread: true, lastActivityAt: null, agentState: 'waiting', linkedPR: null },
  { id: 'demo-ws-2', selector: 'id:demo-ws-2', project: 'website', name: 'Search filters', branch: 'search-filters',
    status: 'in-progress', pinned: false, unread: false, lastActivityAt: null, agentState: 'working', linkedPR: 18 },
  { id: 'demo-ws-3', selector: 'id:demo-ws-3', project: 'my-app', name: 'Import samples', branch: 'import-samples',
    status: 'in-review', pinned: false, unread: true, lastActivityAt: null, agentState: 'none', linkedPR: 24 },
];

const demoLabels = ['Inbox', 'Bulletins', 'Events', 'Logistics', 'Planning', 'Projects', 'Reading', 'Reference', 'Travel', 'Updates'];
const demoSubjects = ['Field notes newsletter', 'Workshop schedule', 'Revised packing list', 'Trail opening', 'Reading list', 'A new meeting room', 'Map corrections', 'April notes', 'Survey draft', 'Volunteer schedule'];
const marked = new Set<string>();
// Keyboard actions in the demo (2026-11-27): kept in memory; the demo never sends mail anywhere.
const demoArchived = new Set<string>(), demoTrashed = new Set<string>(), demoUnread = new Set<string>(), demoStarred = new Set<string>();
const mailDate = (i: number) => Date.now() - (i === 0 ? 21 : i * 480) * 60_000;
const demoNetworks = ['Signal', 'Telegram', 'WhatsApp'];
const demoChatTitles = ['Trail work', 'Workshop', 'Reading group', 'Garden planning', 'Equipment', 'Volunteer rota',
  'Map review', 'Field reports', 'Walking group', 'Library room'];
const demoChat = () => demoChatTitles.map((title, i) => ({
  id: `demo-chat-${i}`, title, network: demoNetworks[i % demoNetworks.length], date: mailDate(i), unread: i % 3 !== 1,
  unreadCount: i % 3 !== 1 ? i % 4 + 1 : 0, // '{N}' after the title (2026-11-29)
  // How long a shared text may be (2026-12-02), as the bridge's list sends it for the network. 'Workshop'
  // has a per-chat cap from Beeper (Chat.capabilities.maxTextLength; an invented 2,000 bytes, below the
  // sample article), so the demo also shows an article that goes as its .txt.
  shareLimit: shareLimits({ network: demoNetworks[i % demoNetworks.length], ...(i === 1 && { capabilities: { maxTextLength: 2_000 } }) }),
}));
const demoReplies = new Map<string, ChatConversation['messages']>();
const homeSubjects = ['Garden club picnic', 'Library card renewal', 'Weekend market list'];
const demoMail = () => demoMailRows().filter(row => !demoTrashed.has(row.id)).map(row => ({
  ...row, labels: demoArchived.has(row.id) ? row.labels.filter(label => label !== 'INBOX') : row.labels,
  unread: row.unread || demoUnread.has(row.id), starred: demoStarred.has(row.id),
}));
const demoMailRows = () => [...demoSubjects.map((subject, i): MailThread & { labels: string[] } => ({
  account: 'work', id: `demo-mail-${i}`, from: ['Field Notes Desk', 'Workshop Desk', 'Trail Team'][i % 3], subject,
  date: mailDate(i), unread: i % 3 !== 2 && !marked.has(`demo-mail-${i}`), count: i === 0 ? 3 : 1,
  labels: [...(i !== 3 ? ['INBOX'] : []), `Label_${i % (demoLabels.length - 1) + 1}`],
})), ...homeSubjects.map((subject, i): MailThread & { labels: string[] } => ({
  account: 'home', id: `demo-home-${i}`, from: ['Garden Club', 'City Library', 'Market Stall'][i], subject,
  date: mailDate(i) - 90 * 60_000, unread: i !== 2 && !marked.has(`demo-home-${i}`), count: 1, labels: ['INBOX'],
}))];

function newsletterText(i: number): string {
  const history = i ? '\n\nOn Tuesday the Field Notes Desk wrote:\n> The early route plan is available.\n> Follow the signs to the footbridge.' : '';
  const paragraphs = [
    'Morning survey. The team checked the eastern loop after the first rain. The gravel approach held up well and the creek was still below the footbridge.',
    'Route notes. Take the branch at the white trail post. The side path closer to the water ends at the reed bed. Record observations from the marked lookout.',
    'Equipment. Bring a small notebook and a pencil. The survey cards have space for the time, cloud cover, and any changes you notice in the trail surface.',
    'Next meeting. We will compare the north and east loops at the field station. Leave the completed survey cards in the tray on the left by the door.',
  ];
  // The sample source carries quoted history. The fixture API serves the same
  // cleaned message shape as the bridge, which removes the old quoted lines.
  const edition = ['First field report.', 'Second field report.', 'Latest field report.'][i];
  return ([edition, ...paragraphs].join('\n\n') + history).replace(/\n\nOn Tuesday the Field Notes Desk wrote:\n(?:>[^\n]*(?:\n|$))+$/, '');
}

// Reader documents (2026-11-30): invented text only. An article, a PDF with a table, a note, a
// Markdown agenda and a scanned PDF that failed. Conversions, places and removals stay in memory; a
// conversion finishes four seconds later with the same text.
type DemoDoc = { id: string; title: string; kind: 'article' | 'pdf' | 'text' | 'markdown'; source: 'link' | 'text' | 'folder';
  addedAt: number; engine: 'readability' | 'text' | 'marker' | 'claude' | 'codex' | 'plain' | null; opened: boolean; position: number;
  failed?: string; text: string; convertingUntil?: number; removed?: boolean; url?: string };
const journalText = [
  '# Keeping a field journal',
  '',
  'A field journal is a plain notebook that you write in while you are outside. It is not a diary. Its job is to record what you saw, where, and when, so that a reader can check it later.',
  '',
  '## Start every page the same way',
  '',
  'Write the date, the place and the weather at the top of each page. Add the time when you start and when you stop. These four facts make every later note useful.',
  '',
  '## Write what you see, not what you expect',
  '',
  'Describe the thing in front of you before you name it. Count when you can. A note such as "six small birds, brown backs, feeding in the reeds" is worth more than a confident name that turns out to be wrong.',
  '',
  '> Draw before you identify. The drawing makes you look.',
  '',
  '## Keep a list of questions',
  '',
  'At the back of the notebook, keep a running list of questions. Each one is a reason to come back. Mark a question with a tick when a later page answers it.',
  '',
  ...Array.from({ length: 12 }, (_, i) => `Week ${i + 1}. Walk the same loop and note one change: a path that is wetter, a plant that has flowered, a bird that has gone quiet. Small changes add up to a record that nobody else has.`),
].join('\n');
const handbookText = [
  '# Trail maintenance handbook',
  '',
  'This handbook covers the routine work on the east and north loops. Each task lists the tools, the crew size and how often it is done.',
  '',
  '| Task | Tools | Crew | Every |',
  '|---|---|:-:|---:|',
  '| Clear drains | Rake, spade | 2 | 2 weeks |',
  '| Cut back growth | Loppers | 2 | Month |',
  '| Check signs | Notebook | 1 | Month |',
  '| Repair steps | Saw, drill | 3 | Season |',
  '',
  '## Drains',
  '',
  'Water is the main cause of damage. Clear every drain after heavy rain and after leaf fall. A blocked drain sends water down the path, and the path becomes a stream.',
  '',
  '## Steps',
  '',
  'Check each step for a loose tread. Replace a tread that moves when you stand on its edge. Record the step number and the work done in the log.',
  '',
  ...Array.from({ length: 20 }, (_, i) => `Section ${i + 1}. Walk the section from the lower gate. Note the drains, the steps and the signs in order, then mark the section done on the map board at the station.`),
].join('\n');
const packingText = 'Packing list for the spring survey\n\n- Notebook and two pencils\n- Survey cards (20)\n- Hand lens\n- Water and a snack\n- Rain jacket\n- Map of the east loop\n\nMeet at the field station at 8:30. The survey ends at noon.';
const agendaText = '# Workshop agenda\n\n1. Welcome and safety (10 minutes)\n2. Reading the trail map (20 minutes)\n3. Practice: one section of the north loop (60 minutes)\n4. Compare notes and questions (20 minutes)\n\nBring the packing list items. Lunch is at the station.';
const hour = 3_600_000;
const demoDocs: DemoDoc[] = [
  { id: 'demo-doc-1', title: 'Keeping a field journal', kind: 'article', source: 'link', addedAt: Date.now() - 25 * 60_000, engine: 'readability', opened: false, position: 0, text: journalText,
    url: 'https://example.org/field-journal' },
  { id: 'demo-doc-2', title: 'Trail maintenance handbook', kind: 'pdf', source: 'folder', addedAt: Date.now() - 3 * hour, engine: 'text', opened: true, position: handbookText.indexOf('## Steps'), text: handbookText },
  { id: 'demo-doc-3', title: 'Packing list for the spring survey', kind: 'text', source: 'text', addedAt: Date.now() - 26 * hour, engine: 'plain', opened: true, position: 0, text: packingText },
  { id: 'demo-doc-4', title: 'Workshop agenda', kind: 'markdown', source: 'folder', addedAt: Date.now() - 50 * hour, engine: 'plain', opened: false, position: 0, text: agendaText },
  { id: 'demo-doc-5', title: 'Scanned station logbook', kind: 'pdf', source: 'folder', addedAt: Date.now() - 200 * hour, engine: null, opened: false, position: 0, failed: 'scanned PDF: no text layer', text: '' },
];
function demoDocItem(doc: DemoDoc) {
  const converting = doc.convertingUntil !== undefined && Date.now() < doc.convertingUntil;
  return { id: doc.id, title: doc.title, kind: doc.kind, source: doc.source, addedAt: doc.addedAt, engine: doc.engine, opened: doc.opened,
    position: doc.position, length: doc.text.length, status: converting ? 'converting' : doc.failed && !doc.text ? 'failed' : 'ready',
    ...(doc.failed ? { error: doc.failed } : {}) };
}
const demoDoc = (id: unknown) => {
  const doc = demoDocs.find(row => row.id === id && !row.removed);
  if (!doc) throw new Error('not found');
  return doc;
};
const demoFolderSuggestions = ['Documents', 'OneDrive', 'Desktop'].map(place => `C:\\Users\\Sample\\${place}\\HUD Desk Reader`);
let demoFolderPath = demoFolderSuggestions[0];
let demoFolderSource: 'default' | 'phone' = 'default';
// Save on the PC (2026-12-01): the demo has no PC; it answers with an invented path and writes nothing.
let demoExportFolder = 'C:\\Users\\Sample\\Documents\\HUD Desk exports';
let demoExportSource: 'default' | 'phone' = 'default';
const demoExports = () => ({ ok: true, folder: { path: demoExportFolder, source: demoExportSource, exists: true } });
const demoExportName = (name: unknown, ext: string) =>
  `${String(name ?? '').replace(/[\u0000-\u001f<>:"/\\|?*]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'HUD Desk export'}.${ext}`;
const demoReaderSettings = (): ReaderSettings => ({
  ok: true, pdfEngine: 'local', options: ['local', 'ask', 'text'],
  accepted: ['.pdf', '.txt', '.md', '.markdown'],
  folder: { path: demoFolderPath, exists: true, watching: true, source: demoFolderSource, suggestions: demoFolderSuggestions,
    fileCount: demoFolderPath === demoFolderSuggestions[0] ? demoDocs.filter(doc => doc.source === 'folder' && !doc.removed).length : 0 },
});

const content = {
  en: {
    threads: [
      ['demo-1', 'Refactor auth middleware', 'claude', 'idle'],
      ['demo-2', 'Fix flaky CI test', 'codex', 'busy'],
      ['demo-3', 'Draft release notes', 'claude', 'idle'],
    ],
    texts: {
      'demo-1':
        'Session validation now lives in one place.\n- Expired tokens return 401\n- Admin routes use the same check\n\nAll 42 tests pass. Shall I commit this?\n1. Yes\n2. No, show me the diff',
      'demo-2': 'Looking into the timeouts.\nParallel tests shared one port, so each test now picks a free port.',
      'demo-3': 'Drafted release notes for v2.3.0.\n- New: CSV export\n- Fixed: date display offset\n\nPlease review the wording before publishing.',
    },
    replies: ['1 (Yes)', "2 (Yes, don't ask again)", '3 (No)', 'Continue', 'OK go', 'Status in 3 lines'],
    prompts: ['Start without a prompt', 'Run tests and report', 'Summarize changes'],
    heard: 'Looks good, go ahead with that plan',
    week: 'week',
  },
} as const;

// The '/' picker's sample commands (2026-12-03): two invented project commands and a skill, then a few of the
// agent's own commands as the bridge lists them (bridge/slash-commands.mjs BUILTIN). Nothing is run in the demo.
function demoCommands(agent: string | undefined) {
  const custom = [
    { name: 'release-notes-draft', description: 'Draft release notes from the merged changes', source: 'project' },
    { name: 'check-links', description: 'Check every link in the docs folder', source: 'project' },
    { name: 'tidy-imports', description: 'Sort and group the imports of the changed files', source: 'skill' },
  ];
  if (agent === 'codex') return [{ name: 'prompts:triage', description: 'Triage the newest failing test', source: 'prompt' },
    ...[['model', 'choose what model and reasoning effort to use'], ['review', 'review my current changes and find issues'],
      ['compact', 'summarize conversation to prevent hitting the context limit'], ['diff', 'show git diff (including untracked files)'],
      ['status', 'show current session configuration and token usage'], ['new', 'start a new chat during a conversation']]
      .map(([name, description]) => ({ name, description, source: 'builtin' }))];
  return [...custom, ...[['clear', 'Start a new session with empty context'], ['compact', 'Free up context by summarizing the conversation so far'],
    ['config', 'Open settings'], ['context', 'Visualize current context usage as a colored grid'],
    ['help', 'Show help and available commands'], ['init', 'Initialize a CLAUDE.md file with codebase documentation'],
    ['memory', 'Edit CLAUDE.md files and memory settings'], ['model', 'Set the AI model for Claude Code'],
    ['plan', 'Enable plan mode or view the current session plan'], ['rewind', 'Restore the code and/or conversation to a previous point'],
    ['status', 'Show version, model, account, connectivity and tool status'],
    ['usage', 'Show session cost, plan usage, and activity stats']].map(([name, description]) => ({ name, description, source: 'builtin' }))];
}

// One page of a sample search's results, as the bridge pages them (bridge/search.mjs pageOf).
function demoSearchPage<T>(params: URLSearchParams, results: T[]) {
  const size = Number(params.get('size') ?? 8);
  const start = Number(params.get('page') ?? 0) * size;
  return { items: results.slice(start, start + size), hasMore: start + size < results.length, total: results.length };
}

export function demoCall(lang: Lang, method: string, path: string, body: unknown): unknown {
  // Sample data is English only; another language falls back to it.
  const c = (content as Partial<Record<Lang, typeof content.en>>)[lang] ?? content.en;
  // APIパスとクエリだけが必要。ホスト名を持つ仮URLは作らない。
  const queryStart = path.indexOf('?');
  const pathname = queryStart === -1 ? path : path.slice(0, queryStart);
  const searchParams = new URLSearchParams(queryStart === -1 ? '' : path.slice(queryStart + 1));
  const b = (body ?? {}) as Record<string, unknown>;
  // Markets (2026-12-10; app/src/markets-demo.ts): invented companies and prices, source 'Demo data'.
  if (pathname.startsWith('/api/markets/')) {
    const answer = demoMarkets(method, pathname, searchParams, b);
    if (answer !== undefined) return answer;
  }
  switch (`${method} ${pathname}`) {
    case 'GET /api/markets/share': return { whatsapp: true, print: true, accounts: [
      { id: 'personal', address: 'personal@example.test' }, { id: 'work', address: 'work@example.test' },
    ] };
    case 'POST /api/markets/share':
      // Demo simulates both destinations in-app. It never sends an email or WhatsApp message.
      if (['pdf', 'images', 'text'].includes(String(b.format)) && b.report &&
          (b.target === 'whatsapp' || b.target === 'email' && ['personal', 'work'].includes(String(b.account)))) return { ok: true };
      throw new Error('bad request');
    case 'GET /api/capabilities':
      return { voice: true, modules: ['coding', 'email', 'chat', 'reader', 'markets'], readerEngines: { text: true, marker: true, claude: true, codex: true }, readerArchive: true, readerPage: true, readerDelete: true,
        readerExport: true, chatShare: true, chatSort: ['recent', 'unread'], chatFeatures: { transcribe: true, translate: true }, chatTranslateTargets: [...LANGS], codingSort: ['recent', 'activity'], codingBoard: true,
        // Content search (2026-12-02): the sample data answers it (the search cases below).
        search: ['coding', 'email', 'chat', 'reader'],
        // The '/' picker (2026-12-03): the sample sessions answer GET /api/commands (below).
        slashCommands: ['claude', 'codex'],
        // Local or cloud AI (2026-12-05): sample Settings card.
        localCloudAi: true,
        // Hey Even (2026-12-15): the '?' voice page shows its section; the demo answers no Even agent route.
        evenAgent: true,
        // Markets (2026-12-10): the demo provider (app/src/markets-demo.ts).
        markets: { providers: [DEMO_MARKETS_PROVIDER] } };
    case 'GET /api/coding/board': {
      const lanes: BoardLane[] = demoBoardLanes.map(lane => ({
        ...lane, movable: true, cards: demoBoardCards.filter(card => card.status === lane.id),
      }));
      return { lanes };
    }
    case 'POST /api/coding/board/move': {
      const card = demoBoardCards.find(item => item.id === b.id);
      if (!card || typeof b.status !== 'string' || !demoBoardLanes.some(lane => lane.id === b.status)) throw new Error('bad-board-move');
      card.status = b.status;
      return { id: card.id, status: card.status };
    }
    case 'GET /api/local-cloud-ai':
    case 'POST /api/local-cloud-ai':
      return {
        ok: true, prefer: 'local', voice: 'local-cpu', cantonese: 'local', image: 'local', pdf: 'local',
        pdfOptions: ['local', 'text', 'ask', 'claude', 'codex'], fallback: 'none',
        gpu: { found: false, message: 'no NVIDIA GPU found', tasks: [] },
        rows: [
          { task: 'voice', value: 'local-cpu', local: true, cloud: false, choices: [
            { id: 'local-cpu', available: true, local: true, cloud: false, leaves: 'Nothing leaves the PC.' },
            { id: 'local-gpu', available: false, local: true, cloud: false, why: 'Demo has no GPU Whisper model.' },
            { id: 'openrouter', available: false, local: false, cloud: true, why: 'Demo has no OpenRouter key.' },
            { id: 'gemini', available: false, local: false, cloud: true, why: 'Demo has no Gemini key.' },
          ] },
          { task: 'cantonese', value: 'local', local: true, cloud: false, choices: [
            { id: 'local', available: true, local: true, cloud: false, leaves: 'Nothing leaves the PC.' },
          ] },
          { task: 'pdf', value: 'local', local: true, cloud: false, choices: [
            { id: 'local', available: true, local: true, cloud: false, leaves: 'Nothing leaves the PC.' },
            { id: 'text', available: true, local: true, cloud: false, leaves: 'Nothing leaves the PC.' },
            { id: 'ask', available: true, local: true, cloud: false, leaves: 'Nothing leaves the PC.' },
            { id: 'claude', available: true, local: false, cloud: true, leaves: 'The PDF leaves the PC to Anthropic.' },
            { id: 'codex', available: true, local: false, cloud: true, leaves: 'Page pictures leave the PC to OpenAI.' },
          ] },
          { task: 'image', value: 'local', local: true, cloud: false, choices: [
            { id: 'local', available: true, local: true, cloud: false, leaves: 'Nothing leaves the PC.' },
          ] },
          { task: 'ai-chat', value: null, pointer: 'settings-ai-chat',
            note: 'AI Chat already picks a local or cloud engine per chat. Open Settings → AI Chat.' },
        ],
      };
    case 'GET /api/commands':
      return { commands: demoCommands(c.threads.find(([id]) => id === searchParams.get('handle'))?.[2]) };
    case 'GET /api/reader/exports':
      return demoExports();
    case 'POST /api/reader/exports':
      if (b.folder === null) { demoExportFolder = 'C:\\Users\\Sample\\Documents\\HUD Desk exports'; demoExportSource = 'default'; return demoExports(); }
      if (typeof b.folder !== 'string' || !/^(?:[a-z]:[\\/]|[\\/]{2}|\/)/i.test(b.folder)) {
        throw Object.assign(new Error('Enter a full absolute path.'), { folderIssue: 'absolute' });
      }
      if (b.folder.toLowerCase().startsWith(demoFolderPath.toLowerCase())) {
        throw Object.assign(new Error('The export folder must be outside the Reader folder.'), { folderIssue: 'reader' });
      }
      demoExportFolder = b.folder;
      demoExportSource = 'phone';
      return demoExports();
    case 'POST /api/reader/export': {
      if (typeof b.text !== 'string' || !b.text.trim()) throw new Error('empty text');
      const name = demoExportName(b.name, 'md');
      return { ok: true, name, folder: demoExportFolder, path: `${demoExportFolder}\\${name}` };
    }
    case 'POST /api/reader/export-image': {
      if (!(body instanceof Uint8Array) || body[0] !== 0x89) throw new Error('PNG only');
      const name = demoExportName(searchParams.get('name'), 'png');
      return { ok: true, name, folder: demoExportFolder, path: `${demoExportFolder}\\${name}` };
    }
    case 'GET /api/reader/settings':
      return demoReaderSettings();
    case 'POST /api/reader/settings':
      if (typeof b.folder !== 'string' || !/^(?:[a-z]:[\\/]|[\\/]{2}|\/)/i.test(b.folder)) {
        throw Object.assign(new Error('Enter a full absolute path.'), { folderIssue: 'absolute' });
      }
      if (b.folder !== demoFolderPath && !demoFolderSuggestions.includes(b.folder) && b.create !== true) {
        throw Object.assign(new Error('This folder does not exist.'), { folderIssue: 'missing' });
      }
      demoFolderPath = b.folder;
      demoFolderSource = 'phone';
      return demoReaderSettings();
    case 'GET /api/reader/list': {
      const rows = demoDocs.filter(doc => !doc.removed).sort((a, b) => b.addedAt - a.addedAt);
      const size = Number(searchParams.get('size') ?? 8);
      const start = Number(searchParams.get('page')) * size;
      return { ok: true, size, items: rows.slice(start, start + size).map(demoDocItem), hasMore: rows.length > start + size, total: rows.length,
        unread: rows.filter(doc => !doc.opened).length };
    }
    case 'GET /api/reader/doc': {
      const doc = demoDoc(searchParams.get('id'));
      if (demoDocItem(doc).status === 'converting') throw new Error('converting');
      return { ok: true, id: doc.id, title: doc.title, text: doc.text, engine: doc.engine, position: doc.position, kind: doc.kind, ...(doc.url && { url: doc.url }) };
    }
    case 'POST /api/reader/add': {
      const id = `demo-doc-${demoDocs.length + 1}`;
      const url = typeof b.url === 'string' ? b.url : '';
      const text = typeof b.text === 'string' ? b.text : '';
      if (url ? !url.startsWith('https://') : !text.trim()) throw new Error('bad request');
      demoDocs.push({ id, title: url ? new URL(url).hostname : String(b.title || 'Note'), kind: url ? 'article' : 'text', source: url ? 'link' : 'text',
        addedAt: Date.now(), engine: url ? 'readability' : 'plain', opened: false, position: 0,
        text: url ? 'The demo does not fetch web pages. With your PC connected, the article text appears here.' : text,
        ...(url ? { convertingUntil: Date.now() + 4000 } : {}) });
      return { ok: true, id };
    }
    case 'POST /api/reader/position': {
      const doc = demoDoc(b.id);
      doc.position = Math.max(0, Number(b.position) || 0);
      doc.opened = true;
      return { ok: true };
    }
    case 'POST /api/reader/convert': {
      const doc = demoDoc(b.id);
      if (doc.kind !== 'pdf' || !['text', 'marker', 'claude', 'codex'].includes(String(b.engine))) throw new Error('bad request');
      doc.engine = b.engine as DemoDoc['engine'];
      doc.convertingUntil = Date.now() + 4000;
      return { ok: true, status: 'converting' };
    }
    // Fetch again and Save to Wayback (2026-11-30): the demo fetches nothing and sends nothing to the
    // Wayback Machine; the document converts for four seconds and keeps its text and state.
    case 'POST /api/reader/refetch':
    case 'POST /api/reader/archive': {
      const doc = demoDoc(b.id);
      if (doc.source !== 'link') throw new Error('links only');
      doc.convertingUntil = Date.now() + 4000;
      return { ok: true, status: 'converting' };
    }
    // 'Send to HUD Desk' (2026-11-30): the demo's bookmark sends nothing (no PC, no key); its setup address
    // (2026-12-04) points at an address that does not exist, with a placeholder in place of a key.
    case 'GET /api/reader/bookmarklet':
    case 'POST /api/reader/bookmarklet':
      return { ok: true, origin: 'https://demo.invalid', code: 'javascript:void("HUD Desk demo: pair this phone with your PC for the real bookmark")',
        setup: 'https://demo.invalid/share/#key=demo-key-pair-with-your-pc-first' };
    // Delete (2026-11-30): the demo has no PC folder; the sample leaves the demo list until a reload.
    case 'POST /api/reader/delete':
    case 'POST /api/reader/remove':
      demoDoc(b.id).removed = true;
      return { ok: true };
    case 'GET /api/chat/networks':
      return demoNetworks;
    case 'GET /api/chat/list': {
      const networks = searchParams.get('networks');
      const rows = demoChat().filter(row => !networks || networks.split(',').includes(row.network));
      // ?sort=unread (2026-12-02), as the bridge sorts before paging: unread first, each part newest first.
      if (searchParams.get('sort') === 'unread') rows.sort((a, b) => Number(b.unread) - Number(a.unread) || b.date - a.date);
      const size = Number(searchParams.get('size') ?? 8);
      const start = Number(searchParams.get('page')) * size;
      // total/totalExact: row 0's '1-8 of 10' (2026-11-30), as a bridge that has read every chat.
      return { size, items: rows.slice(start, start + size), hasMore: rows.length > start + size, unread: rows.filter(row => row.unread).length,
        total: rows.length, totalExact: true };
    }
    case 'GET /api/chat/messages': {
      const chat = demoChat().find(row => row.id === searchParams.get('id'));
      if (!chat) throw new Error('Unknown sample chat');
      return { messages: [
        { id: `${chat.id}-1`, own: true, from: '', date: chat.date - 180_000, text: 'Is the sample schedule ready?' },
        { id: `${chat.id}-2`, own: false, from: 'Fixture sender', date: chat.date - 120_000, text: 'The sample schedule is ready for review.' },
        { id: `${chat.id}-3`, own: false, from: 'Fixture sender', date: chat.date - 60_000, text: '', media: 'Voice', voice: { id: `${chat.id}-3`, duration: 11 } },
        { id: `${chat.id}-4`, own: false, from: 'Fixture sender', date: chat.date, text: '', media: 'Voice', voice: { id: `${chat.id}-4`, duration: 8 } },
        ...(demoReplies.get(chat.id) ?? []),
      ] };
    }
    case 'POST /api/chat/transcribe':
      return { text: String(b.messageId).endsWith('-3') ? '明天早上九點在北門集合。' : '記得帶水壺和外套。', language: 'zh' };
    case 'POST /api/chat/translate': {
      const target = typeof b.target === 'string' ? b.target : 'en';
      const ids = Array.isArray(b.messageIds) ? b.messageIds.map(String) : [];
      const translated: Record<string, [string, string]> = {
        en: ['Meet at the north gate at 9 tomorrow.', 'Remember a water bottle and jacket.'],
        de: ['Morgen um 9 Uhr am Nordtor treffen.', 'Wasserflasche und Jacke nicht vergessen.'],
        fr: ['Rendez-vous demain à 9 h à la porte nord.', 'N’oubliez pas une gourde et une veste.'],
        es: ['Nos vemos mañana a las 9 en la puerta norte.', 'Recuerda llevar agua y chaqueta.'],
        it: ['Ci vediamo domani alle 9 alla porta nord.', 'Ricorda borraccia e giacca.'],
        ja: ['明日の朝9時に北門で集合です。', '水筒と上着を忘れずに。'],
        ko: ['내일 아침 9시에 북문에서 만나요.', '물병과 겉옷을 챙기세요.'],
        'zh-Hans': ['明天早上九点在北门集合。', '记得带水壶和外套。'],
        'zh-Hant': ['明天早上九點在北門集合。', '記得帶水壺和外套。'],
      };
      const pair = translated[target] ?? translated.en;
      return { items: ids.map(id => ({ id, ...(id.endsWith('-3') ? { voice: pair[0] } : id.endsWith('-4') ? { voice: pair[1] } : {}) })) };
    }
    // Send to a chat (2026-12-02): what a sample document's message carries, and the sends, which the demo
    // keeps in its sample chat (the document's message, or '[Picture]'); nothing leaves the phone.
    case 'GET /api/reader/share': {
      const doc = demoDoc(searchParams.get('id'));
      // A web article's text (2026-12-02), converted as the bridge converts it (app/src/chat-article.mjs).
      if (doc.url) {
        const body = articleChatText(doc.text, { title: doc.title });
        const size = utf8Length(articleTextFile({ title: doc.title, url: doc.url, markdown: doc.text }));
        return { ok: true, id: doc.id, title: doc.title, url: doc.url, body, ...(body && { textFile: { name: `${doc.title}.txt`, type: 'text/plain', size } }) };
      }
      const pdf = doc.kind === 'pdf';
      const name = `${doc.title}.${pdf ? 'pdf' : 'md'}`;
      return { ok: true, id: doc.id, title: doc.title, file: { name, type: pdf ? 'application/pdf' : 'text/markdown', size: pdf ? 412_300 : new TextEncoder().encode(doc.text).length } };
    }
    case 'POST /api/chat/share':
    case 'POST /api/chat/share-image': {
      const share = pathname === '/api/chat/share';
      const id = share ? String(b.chatId) : searchParams.get('chatId') ?? '';
      if (!demoChat().some(row => row.id === id)) throw new Error('Invalid sample chat');
      const text = share ? `${String(b.text ?? '')}${demoDocs.find(doc => doc.id === b.readerId)?.url && b.attach !== true ? '' : ' [File]'}`.trim() : '[Picture]';
      demoReplies.set(id, [...(demoReplies.get(id) ?? []), { own: true, from: '', date: Date.now(), text }]);
      return { ok: true };
    }
    case 'POST /api/chat/send': {
      const id = String(b.chatId);
      if (!demoChat().some(row => row.id === id) || typeof b.text !== 'string' || !b.text.trim()) throw new Error('Invalid sample reply');
      demoReplies.set(id, [...(demoReplies.get(id) ?? []), { own: true, from: '', date: Date.now(), text: b.text }]);
      return { ok: true };
    }
    case 'GET /api/mail/accounts':
      return [{ id: 'work', short: 'W', address: 'work@example.com', ok: true, provider: 'gmail' },
        { id: 'home', short: 'H', address: 'home@example.com', ok: true, provider: 'imap' }];
    case 'GET /api/mail/labels':
      if (searchParams.get('account') === 'home') {
        return [{ id: 'INBOX', name: 'Inbox', unread: demoMail().filter(row => row.account === 'home' && row.unread).length }];
      }
      return demoLabels.map((name, i) => {
        const id = i === 0 ? 'INBOX' : `Label_${i}`;
        return { id, name, unread: demoMail().filter(row => row.account === 'work' && row.unread && row.labels.includes(id)).length };
      });
    case 'GET /api/mail/threads': {
      const filter = new Set(searchParams.get('filter')?.split(','));
      const page = Number(searchParams.get('page'));
      const size = Number(searchParams.get('size')) || 8;
      const rows = demoMail().filter(row => row.labels.some(label => filter.has(`${row.account}:${label}`)));
      return { size, items: rows.slice(page * size, (page + 1) * size).map(({ labels, ...row }) => row), hasMore: rows.length > (page + 1) * size,
        unread: rows.filter(row => row.unread).length, total: rows.length, totalExact: true };
    }
    case 'GET /api/mail/thread': {
      const thread = demoMail().find(row => row.account === searchParams.get('account') && row.id === searchParams.get('id'));
      if (!thread) throw new Error('Unknown sample thread');
      return { subject: thread.subject, messages: Array.from({ length: thread.count }, (_, i) => ({
        id: `${thread.id}-${i}`, from: thread.from, to: 'Sample Reader', cc: '', date: thread.date - (thread.count - 1 - i) * 86400000,
        text: thread.count > 1 ? newsletterText(i) : 'The updated notes are ready for the next meeting.',
      })) };
    }
    case 'POST /api/mail/read':
      if (!demoMail().some(row => row.account === b.account && row.id === b.threadId)) throw new Error('Unknown sample thread');
      marked.add(String(b.threadId));
      demoUnread.delete(String(b.threadId));
      return { ok: true };
    case 'POST /api/mail/modify': {
      const id = String(b.threadId);
      if (!demoMailRows().some(row => row.account === b.account && row.id === id)) throw new Error('Unknown sample thread');
      const sets: Record<string, [Set<string>, boolean]> = { archive: [demoArchived, true], unarchive: [demoArchived, false],
        trash: [demoTrashed, true], untrash: [demoTrashed, false], unread: [demoUnread, true], star: [demoStarred, true], unstar: [demoStarred, false] };
      if (b.action === 'read') { marked.add(id); demoUnread.delete(id); return { ok: true }; }
      const change = sets[String(b.action)];
      if (!change) throw new Error('bad request');
      if (change[1]) change[0].add(id); else change[0].delete(id);
      return { ok: true };
    }
    case 'GET /api/mail/compose': {
      const thread = demoMail().find(row => row.account === searchParams.get('account') && row.id === searchParams.get('id'));
      if (!thread) throw new Error('Unknown sample thread');
      const mode = searchParams.get('mode');
      const sender = `"${thread.from}" <desk@example.com>`;
      return mode === 'forward' ? { to: '', cc: '', subject: `Fwd: ${thread.subject}` }
        : { to: sender, cc: mode === 'replyAll' ? 'team@example.com' : '', subject: `Re: ${thread.subject}` };
    }
    case 'POST /api/mail/send':
      if (typeof b.to !== 'string' || !/@/.test(`${b.to}${b.cc ?? ''}`)) throw new Error('no recipient');
      return { ok: true, id: 'demo-sent' };
    // Content search (2026-12-02; bridge/search.mjs): the same match rule over the sample data only.
    case 'GET /api/mail/search': {
      const words = queryWords(searchParams.get('q'));
      const account = searchParams.get('account') ?? 'work';
      const body = (row: MailThread) => row.count > 1 ? newsletterText(0) : 'The updated notes are ready for the next meeting.';
      return demoSearchPage(searchParams, demoMail().filter(row => row.account === account && matchesWords(`${row.from}\n${row.subject}\n${body(row)}`, words))
        .map(({ labels, ...row }) => ({ ...row, snippet: matchSnippet(body(row), words) || matchSnippet(row.subject, words) || leadSnippet(body(row)) })));
    }
    case 'GET /api/chat/search': {
      const words = queryWords(searchParams.get('q'));
      const networks = searchParams.get('networks');
      const text = (row: { id: string }) => ['Is the sample schedule ready?', 'The sample schedule is ready for review.',
        ...(demoReplies.get(row.id) ?? []).map(reply => reply.text)];
      return demoSearchPage(searchParams, demoChat().filter(row => (!networks || networks.split(',').includes(row.network)) && matchesWords(text(row).join('\n'), words))
        .map(row => ({ ...row, snippet: `Fixture sender: ${matchSnippet(text(row).slice(1).join('\n'), words) || leadSnippet(text(row)[1])}` })));
    }
    case 'GET /api/reader/search': {
      const words = queryWords(searchParams.get('q'));
      return { ok: true, ...demoSearchPage(searchParams, demoDocs.filter(doc => !doc.removed && matchesWords(`${doc.title}\n${doc.text}`, words))
        .sort((a, b) => b.addedAt - a.addedAt).map(doc => ({ ...demoDocItem(doc), snippet: matchSnippet(doc.text, words) || matchSnippet(doc.title, words) }))) };
    }
    case 'GET /api/threads/search': {
      const words = queryWords(searchParams.get('q'));
      const handles = (searchParams.get('handles') ?? '').split(',').filter(Boolean);
      const text = (handle: string) => c.texts[handle as keyof typeof c.texts] ?? '';
      const title = (handle: string) => c.threads.find(([id]) => id === handle)?.[1] ?? '';
      const hits = handles.filter(handle => matchesWords(`${title(handle)}\n${text(handle)}`, words))
        .map(handle => ({ handle, snippet: matchSnippet(text(handle), words) || matchSnippet(title(handle), words) }));
      return { ...demoSearchPage(searchParams, hits), searched: handles.length, of: handles.length };
    }
    case 'GET /healthz':
      return { ok: true };
    case 'GET /api/threads':
      // demo-1 waits for an answer, so it starts unread ('/'); opening it marks it read ('-'). It asked two
      // minutes ago (needsYouAt, 2026-12-02: Agent activity puts it first).
      return c.threads.map(([handle, title, agent, state]) => ({ handle, title, agent, state, unread: handle === 'demo-1',
        ...(handle === 'demo-1' && { needsYouAt: Date.now() - 2 * 60_000 }), workspaceId: handle === 'demo-3' ? 'demo-ws-2' : 'demo-ws-1', workspaceName: handle === 'demo-3' ? 'website' : 'my-app', workspaceLabel: handle === 'demo-3' ? 'website' : 'my-app' }) as Thread);
    case 'GET /api/thread':
    case 'GET /api/history':
      return { text: '/ Please review this session.\n> ' + (c.texts[searchParams.get('handle') as keyof typeof c.texts] ?? '').replaceAll('\n', '\n  ') };
    case 'GET /api/activity':
      return { state: searchParams.get('handle') === 'demo-2' ? 'working' : 'waiting', elapsedSeconds: searchParams.get('handle') === 'demo-2' ? 812 : null };
    case 'GET /api/replies':
      return c.replies;
    case 'POST /api/reply':
      return { sent: c.replies[Number(b.index)] ?? '' };
    case 'POST /api/transcribe':
      return { text: c.heard };
    case 'POST /api/say':
      return { sent: String(b.text ?? '') };
    case 'GET /api/usage': {
      const limit = (usedPercent: number, minutes: number) => {
        const resetsAt = Date.now() + minutes * 60000;
        return { usedPercent, resetsAt, resetDescription: '', computerResetDescription: new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', hour: 'numeric', minute: '2-digit', hour12: true }).format(resetsAt).replace(',', '') };
      };
      const gemini = { session: limit(18, 97), weekly: limit(42, 5712) };
      return {
        claude: { provider: 'claude', status: 'ok', session: limit(12, 120), weekly: limit(30, 3192), fable: limit(24, 4316) },
        codex: { provider: 'codex', status: 'ok', session: null, weekly: limit(55, 3192) },
        cursor: { provider: 'cursor', status: 'ok', monthly: limit(38, 12575), groups: {
          cursorModels: { monthly: limit(46, 12575) }, otherModels: { monthly: limit(6, 12575) },
        } },
        antigravity: {
          provider: 'antigravity', status: 'ok', ...gemini,
          groups: { gemini, claudeGpt: {
            session: { usedPercent: 9, resetsAt: null, resetDescription: '' },
            weekly: { usedPercent: 27, resetsAt: null, resetDescription: '' },
          } },
        },
      };
    }
    case 'GET /api/providers':
      return [
        { id: 'claude', models: ['default', 'opus', 'sonnet', 'haiku'], ok: true, note: `5h 12% ${c.week} 30%` },
        { id: 'codex', models: ['default'], ok: true, note: `${c.week} 55%` },
      ];
    case 'GET /api/workspaces':
      return [
        { id: 'demo-ws-1', name: 'my-app' },
        { id: 'demo-ws-2', name: 'website' },
      ];
    case 'GET /api/prompts':
      return c.prompts;
    case 'POST /api/session':
      return { handle: 'demo-new', sent: true };
    default:
      throw new Error(`demo: ${method} ${pathname}`);
  }
}
