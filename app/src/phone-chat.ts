// Send to a chat on the phone (Eugene, 2026-12-02; app/src/chat-share.ts): the Reader share panel and the
// glasses picture's sheet show this in place. Two steps:
//   1. Pick a chat: a search box over the recent chats (every network, newest first, the bridge's list 40
//      at a time, 'More chats' for the next 40) and one row per chat as the Chats card draws them ('/' or
//      '-', the title with its '{3}', '[22:17|WhatsApp]'). A read-only chat is shown but cannot be picked.
//   2. Review: 'To: <chat> [network]', the message exactly as it goes, the file with it, then Send, Other
//      chat and Cancel. Send sends once: the review keeps one send id, so a second tap while it is sent is
//      ignored and a retry after a failure is answered by the bridge with the first result if the first
//      did arrive. 'delivery uncertain' (the bridge sent it and Beeper did not answer) offers no retry.
// Every value from the PC is set with textContent. The phone never uploads a document: send() asks the
// bridge, which reads the document's file from the Reader library itself; only the picture's PNG, made
// on the phone, travels from here.
import type { ChatItem, ChatPage } from './api';
import { t } from './i18n';
import { chatColumns } from './chat';
import { chatShareError, chatTarget, fileSize, matchChats } from './chat-share';
import { newSendId } from './compose';

// The bridge's largest page (beeper.mjs MAX_PAGE_SIZE).
export const PHONE_CHAT_PAGE = 40;

// What one review shows and its send carries: the message exactly as it goes (empty for the picture), the
// file the bridge attaches, and attach (2026-12-02): a web article's text goes as its .txt.
export type ChatReview = { message: string; file?: { name: string; size: number }; attach?: boolean };
export type SendToChat = {
  // A page of the recent chats, newest first, every network.
  chats(page: number): Promise<ChatPage>;
  // What goes to this chat (2026-12-02: per chat, as a web article's message depends on the chat's cap).
  what(chat: ChatItem): Promise<ChatReview>;
  // One send to the chat under the review's send id, carrying what that review showed.
  send(chat: ChatItem, sendId: string, reviewed: ChatReview): Promise<void>;
  // How it ended, for the diagnostic line: sent (with the chat it went to), or a send that failed.
  done(result: 'chat' | 'chat-failed', chat?: ChatItem): void;
  // The host leaves at once after a sent message (2026-12-18: send closes the screen it came from, one tap): the view then
  // does not show its own "Sent to ..." and Close. A failed send always stays on screen, with its reason.
  leaveOnSent?: boolean;
  // Cancel (and Close after a send): the host takes the view away.
  close(): void;
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}
function button(label: string, className = '') {
  const node = el('button', className, label);
  node.type = 'button';
  return node;
}

export function sendToChatView(options: SendToChat): HTMLElement {
  const root = el('div', 'chat-send');
  const status = el('p', 'note', '');
  status.setAttribute('role', 'status');
  let chats: ChatItem[] = [];
  let page = 0;
  let more = false;
  let loading = false;
  let query = '';

  // ---- Step 1: the chat list ----
  const label = el('label', '', t('shareChatSearch'));
  const search = el('input', 'chat-send-search');
  search.type = 'search';
  search.autocomplete = 'off';
  // The visible label names the box; a placeholder repeating it would only add noise.
  label.htmlFor = search.id = `chat-send-search-${Math.random().toString(36).slice(2, 8)}`;
  const list = el('div', 'glist chat-send-list');
  const moreButton = button(t('shareChatMore'), 'sec');
  const cancel = button(t('cancel'), 'sec');
  const pickButtons = el('div', 'btns');
  pickButtons.append(moreButton, cancel);
  search.addEventListener('input', () => { query = search.value; renderList(); });
  moreButton.addEventListener('click', () => { void load(page + 1); });
  cancel.addEventListener('click', () => options.close());

  function renderList() {
    const shown = matchChats(chats, query);
    list.replaceChildren(...shown.map(row));
    moreButton.hidden = !more || loading;
    if (loading) status.textContent = t('shareChatLoading');
    else status.textContent = chats.length && !shown.length ? t('shareChatNone') : '';
  }
  function row(chat: ChatItem) {
    const columns = chatColumns(chat);
    const node = button('', `glist-row${chat.unread ? ' unread' : ''}`);
    node.setAttribute('aria-label', [chatTarget(chat), chat.readOnly ? t('shareReadOnlyShort') : ''].filter(Boolean).join(' · '));
    if (chat.readOnly) node.setAttribute('aria-disabled', 'true');
    const mark = el('span', 'glist-m', columns.marker);
    mark.setAttribute('aria-hidden', 'true');
    const text = el('span', 'glist-b');
    const head = el('span', 'glist-t');
    head.append(el('span', 'glist-tt', columns.title));
    if (columns.titleSuffix) head.append(el('span', 'glist-s', columns.titleSuffix));
    text.append(head, el('span', 'glist-r', chat.readOnly ? `${columns.right} · ${t('shareReadOnlyShort')}` : columns.right));
    node.append(mark, text);
    node.addEventListener('click', () => {
      if (chat.readOnly) { status.textContent = t('shareChatReadOnly'); return; }
      void review(chat);
    });
    return node;
  }
  async function load(next: number) {
    if (loading) return;
    loading = true;
    renderList();
    try {
      const answer = await options.chats(next);
      const known = new Set(chats.map(chat => chat.id));
      chats = [...chats, ...answer.items.filter(chat => !known.has(chat.id))];
      page = next;
      more = answer.hasMore;
      loading = false;
      renderList();
    } catch (e) {
      loading = false;
      renderList();
      status.textContent = t('error', (e as Error).message || t('chatUnavailable'));
    }
  }
  function showList() {
    root.replaceChildren(label, search, list, pickButtons, status);
    renderList();
  }

  // ---- Step 2: the review ----
  async function review(chat: ChatItem) {
    status.textContent = t('sharePreparing');
    let what: ChatReview;
    try { what = await options.what(chat); }
    catch (e) { status.textContent = chatShareError((e as Error).message); return; }
    const sendId = newSendId();
    let sending = false, sent = false;
    const to = el('p', 'chat-send-to', t('shareTo', chatTarget(chat)));
    const message = el('pre', 'share-box chat-send-message', what.message);
    message.hidden = !what.message.trim();
    const file = el('p', 'note', what.file ? t('shareAttached', what.file.name, fileSize(what.file.size)) : '');
    file.hidden = !what.file;
    const send = button(t('shareSend'));
    const other = button(t('shareChange'), 'sec');
    const close = button(t('cancel'), 'sec');
    const buttons = el('div', 'btns');
    buttons.append(send, other, close);
    const note = el('p', 'note', '');
    note.setAttribute('role', 'status');
    other.addEventListener('click', () => { if (!sending) showList(); });
    close.addEventListener('click', () => { if (!sending) options.close(); });
    send.addEventListener('click', async () => {
      if (sending || sent) return;
      sending = true;
      send.disabled = other.disabled = true;
      note.textContent = t('sending');
      // Progress on the button itself, and no second tap while it is sent (the disabled button ignores clicks; `sending`
      // is the second guard, and the send id the bridge's: a repeat could not send twice anyway).
      send.textContent = t('sending');
      try {
        await options.send(chat, sendId, what);
        sent = true;
        // The host's own handling (closing its screen) must never read as a failed send: the message is already gone.
        if (options.leaveOnSent) { try { options.done('chat', chat); } catch { /* the host's problem, not the send's */ } return; }
        note.textContent = t('shareSentTo', chatTarget(chat));
        send.hidden = other.hidden = true;
        close.textContent = t('shareClose');
        options.done('chat', chat);
      } catch (e) {
        const reason = (e as Error).message;
        note.textContent = chatShareError(reason);
        options.done('chat-failed');
        // The bridge does not send it again under this id after an unanswered send: no retry offered.
        send.textContent = t('shareSend');
        if (reason === 'delivery uncertain') { sent = true; send.hidden = true; }
        other.disabled = false;
      } finally {
        sending = false;
        send.disabled = false;
      }
    });
    root.replaceChildren(to, message, file, buttons, note);
    status.textContent = '';
    send.focus?.();
  }

  showList();
  void load(0);
  return root;
}
