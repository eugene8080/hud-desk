// Draft AI chats (2026-12-18). Eugene: his AI Chat list showed several empty 'New chat' rows. Every way into a new
// chat (New chat, Ask AI, Hey Jarvis) used to create the chat on the bridge or phone before anything was asked, and
// back or cancel left it behind. Now a new chat starts as a DRAFT that lives only in this app: the chat page opens on
// it at once (same page, hold to talk, review, cancel and re-record, Engine menu), and the real chat is created when
// the first question is sent (materialize). Leaving without a question leaves nothing.
//
// A draft keeps its own id ('draft:<n>') for as long as its page lives, also after it was created for real: every
// call with that id goes to the real chat, and the details that come back carry the draft id, so the open page, its
// reply target and its menus never see the id change. The real id is what the AI Chat list shows next time.
import type { AiDetail, AiEngineChoice, AiItem, AiTools } from './api';

export const AI_DRAFT_PREFIX = 'draft:';
export const isAiDraft = (id: string) => id.startsWith(AI_DRAFT_PREFIX);

// What the real chat is created with. engine: the id sent to the bridge, which may be an old plain id ('claude') so
// the bridge opens the workspace engine with its tools off (ai-chat.ts resolveAiDefault legacy). shown: the engine
// the page names. source: the page text of an Ask AI page item.
export type AiDraftSpec = {
  engine: AiEngineChoice['engine']; shown?: AiEngineChoice['engine']; model?: string; modelLabel?: string;
  effort?: string | null; item: AiItem | null; title?: string; source?: string; tools?: Partial<AiTools>;
};

// The AI desk calls the drafts layer needs (app/src/ai-phone.ts deskAi, or a test fake).
export type AiDraftDesk = {
  create(engine: AiEngineChoice['engine'], item: AiItem | null, title?: string, model?: string, effort?: string | null,
    source?: string, tools?: Partial<AiTools>): Promise<AiDetail>;
};

type Draft = { id: string; spec: AiDraftSpec; real?: string; creating?: Promise<string>; created: number };

// At most this many drafts are remembered; the oldest one never sent goes first (a page left open long ago).
const MAX_DRAFTS = 24;

export function createAiDrafts(desk: AiDraftDesk, now: () => number = Date.now) {
  const drafts = new Map<string, Draft>();
  let next = 0;
  const draftOf = (id: string) => isAiDraft(id) ? drafts.get(id) : undefined;
  function prune() {
    if (drafts.size <= MAX_DRAFTS) return;
    for (const draft of drafts.values()) {
      if (!draft.real && !draft.creating) { drafts.delete(draft.id); if (drafts.size <= MAX_DRAFTS) return; }
    }
  }
  // The page's view of a draft not yet sent: no history, not working, the engine and model it will use.
  function preview(draft: Draft): AiDetail {
    const { spec } = draft;
    return { id: draft.id, item: spec.item, title: spec.title ?? '', updatedAt: draft.created,
      engine: spec.shown ?? spec.engine, model: spec.model ?? '', ...(spec.modelLabel && { modelLabel: spec.modelLabel }),
      ...(spec.effort !== undefined && { effort: spec.effort }), history: [], working: false, elapsedSeconds: null };
  }
  return {
    // A new draft and its page detail.
    open(spec: AiDraftSpec): AiDetail {
      const id = AI_DRAFT_PREFIX + (++next);
      const draft: Draft = { id, spec: { ...spec }, created: now() };
      drafts.set(id, draft);
      prune();
      return preview(draft);
    },
    isDraft: isAiDraft,
    // The real chat id once created, else undefined (a draft not sent, or not a draft).
    realId: (id: string) => draftOf(id)?.real,
    // The id to call the desk with: the real chat for a created draft, the id itself otherwise. A draft never sent
    // has no chat: callers check sent() first.
    target: (id: string) => draftOf(id)?.real ?? id,
    // True for any id that is not a draft never sent.
    sent: (id: string) => !isAiDraft(id) || !!draftOf(id)?.real,
    // The page detail of a draft never sent (undefined for anything else).
    preview: (id: string): AiDetail | undefined => {
      const draft = draftOf(id);
      return draft && !draft.real ? preview(draft) : undefined;
    },
    // Rewrites a detail of the real chat with the draft id the page knows.
    alias<T extends { id: string }>(id: string, detail: T): T {
      return isAiDraft(id) && draftOf(id)?.real === detail.id ? { ...detail, id } : detail;
    },
    // The Engine menu on a draft never sent: the choice applies to the chat it will create.
    choose(id: string, choice: AiEngineChoice): AiDetail | undefined {
      const draft = draftOf(id);
      if (!draft || draft.real) return undefined;
      draft.spec = { ...draft.spec, engine: choice.engine, shown: choice.engine, model: choice.model,
        modelLabel: choice.modelLabel, effort: choice.effort };
      return preview(draft);
    },
    // Creates the real chat once (concurrent callers share one create) and returns its id. A failed create leaves the
    // draft as it was, so the next send tries again.
    materialize(id: string): Promise<string> {
      const draft = draftOf(id);
      if (!draft) return Promise.resolve(id);
      if (draft.real) return Promise.resolve(draft.real);
      draft.creating ??= (async () => {
        const { spec } = draft;
        try {
          const chat = await desk.create(spec.engine, spec.item, spec.title, spec.model, spec.effort, spec.source, spec.tools);
          draft.real = chat.id;
          return chat.id;
        } finally { draft.creating = undefined; }
      })();
      return draft.creating;
    },
    // Delete or leave: a draft never sent just goes; a created one is deleted by the caller through the real id.
    discard(id: string) { drafts.delete(id); },
    get size() { return drafts.size; },
  };
}
export type AiDrafts = ReturnType<typeof createAiDrafts>;

// The id-based calls of the AI desk (ai-phone.ts deskAi). Each one on a draft goes to its real chat once it exists.
type IdDesk = AiDraftDesk & {
  detail(id: string): Promise<AiDetail>;
  chatCalendar(id: string, on: boolean): Promise<AiDetail>;
  chatMail(id: string, on: boolean): Promise<AiDetail>;
  chatEngine(id: string, choice: AiEngineChoice): Promise<AiDetail>;
  chatTools(id: string, tools: Partial<AiTools>): Promise<AiDetail>;
  delete(id: string): Promise<unknown>;
  read(id: string, upTo?: number): Promise<{ ok: true; working: boolean; unread: boolean; listUnread: number }>;
};

// The desk the app uses: the same calls, draft-aware. A draft never sent answers from memory: its detail, an engine
// choice, delete (forgets it) and read (nothing to mark). Its Calendar, Mail and tool switches need the real chat, so
// they create it first (a switch is a deliberate choice about this chat, unlike opening and leaving it).
export function withAiDrafts<D extends IdDesk>(desk: D, drafts: AiDrafts): D & { drafts: AiDrafts } {
  const real = async (id: string) => drafts.sent(id) ? drafts.target(id) : drafts.materialize(id);
  const aliased = async (id: string, call: (target: string) => Promise<AiDetail>) => drafts.alias(id, await call(await real(id)));
  return {
    ...desk,
    drafts,
    detail: (id: string) => {
      const shown = drafts.preview(id);
      return shown ? Promise.resolve(shown) : aliased(id, target => desk.detail(target));
    },
    chatCalendar: (id: string, on: boolean) => aliased(id, target => desk.chatCalendar(target, on)),
    chatMail: (id: string, on: boolean) => aliased(id, target => desk.chatMail(target, on)),
    chatTools: (id: string, tools: Partial<AiTools>) => aliased(id, target => desk.chatTools(target, tools)),
    chatEngine: (id: string, choice: AiEngineChoice) => {
      const shown = drafts.choose(id, choice);
      return shown ? Promise.resolve(shown) : aliased(id, target => desk.chatEngine(target, choice));
    },
    delete: async (id: string) => {
      if (!drafts.sent(id)) { drafts.discard(id); return { ok: true as const }; }
      const result = await desk.delete(drafts.target(id));
      drafts.discard(id);
      return result;
    },
    read: async (id: string, upTo?: number) => {
      if (!drafts.sent(id)) return { ok: true as const, working: false, unread: false, listUnread: 0 };
      return desk.read(drafts.target(id), upTo);
    },
  };
}
