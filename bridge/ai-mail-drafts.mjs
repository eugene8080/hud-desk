import { constants } from 'node:fs';
import { open, realpath, stat } from 'node:fs/promises';
import { basename, isAbsolute, relative, resolve } from 'node:path';
import MailComposer from 'nodemailer/lib/mail-composer/index.js';
import { simpleParser } from 'mailparser';
import { MailError, MAX_DRAFT_RAW } from './gmail.mjs';
import { MAX_BODY, MAX_RECIPIENTS, MAX_SUBJECT, parseAddresses, replyFields } from './mail-compose.mjs';
import { header } from './mail-text.mjs';

export const DRAFT_BYTES = 10 * 1024 * 1024;
const FILES = 8;
const ID = /^[a-zA-Z0-9_-]{1,256}$/;
const MESSAGE_ID = /^<[^<>\s\p{Cc}]+>$/u;
const MIME = /^[\w.+-]+\/[\w.+-]+$/;
const nameOf = value => String(value ?? '').replace(/[\p{Cc}]/gu, ' ').trim().slice(0, 80).split(/[\\/]/).at(-1) || 'attachment';
const reject = (message, status = 400) => { throw new MailError(message, status); };

async function localAttachment(folder, path, budget) {
  if (!folder) reject('Files from a working folder require Claude (workspace).');
  if (typeof path !== 'string' || path.length > 1024 || /[:\p{Cc}]/u.test(path) || /^[\\/]/.test(path) ||
      path.split(/[\\/]/).some(segment => !segment || segment === '..' ||
        /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(segment.trim()))) {
    reject('Use a file path relative to the working folder.');
  }
  const root = await realpath(folder);
  if (root !== folder) reject('The working folder has moved.');
  const filename = resolve(root, path.replace(/[\\/]/g, '/'));
  const inside = target => {
    const part = relative(root, target);
    return part && !isAbsolute(part) && !/^\.\.(?:[\\/]|$)/.test(part);
  };
  let handle;
  try {
    const canonical = await realpath(filename);
    if (!inside(canonical)) reject('The attachment must resolve inside the working folder.');
    const expected = await stat(canonical);
    if (!expected.isFile()) reject('The attachment must be a regular file.');
    handle = await open(canonical, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
    const info = await handle.stat();
    // Recheck the open file and resolved path before reading any content.
    if (!info.isFile() || info.dev !== expected.dev || info.ino !== expected.ino ||
        await realpath(filename) !== canonical || await realpath(canonical) !== canonical) {
      reject('The attachment changed while it was being opened.');
    }
    if (info.size > budget) reject('Draft attachments can total at most 10 MB.');
    const buffer = Buffer.alloc(info.size + 1);
    let length = 0;
    while (length < buffer.length) {
      const { bytesRead } = await handle.read(buffer, length, buffer.length - length, length);
      if (!bytesRead) break;
      length += bytesRead;
    }
    if (length !== info.size) reject('The attachment changed while it was being read.');
    return { filename: basename(filename), content: buffer.subarray(0, length) };
  } catch (error) {
    if (error instanceof MailError) throw error;
    reject('The working-folder attachment could not be opened.');
  } finally {
    await handle?.close();
  }
}

function namedParts(messages, name) {
  const found = [];
  function visit(part, messageId) {
    if (part?.filename && nameOf(part.filename) === name && (part.body?.attachmentId || typeof part.body?.data === 'string')) {
      found.push({ part, messageId });
    }
    for (const child of part?.parts ?? []) visit(child, messageId);
  }
  for (const message of messages) visit(message.payload, message.id);
  return found;
}

async function collectAttachments({ files, folder, messages, getAttachment }) {
  if (!Array.isArray(files) || files.length > FILES) reject('Specify at most eight attachments.');
  let budget = DRAFT_BYTES;
  const attachments = [];
  for (const file of files) {
    const keys = Object.keys(file ?? {});
    if (keys.length !== 1 || !['path', 'name'].includes(keys[0]) || typeof file[keys[0]] !== 'string' || !file[keys[0]]) {
      reject('Give either a working-folder path or one attachment name from the source email.');
    }
    let attachment;
    if (file.path !== undefined) {
      attachment = await localAttachment(folder, file.path, budget);
    } else {
      const matches = namedParts(messages, file.name);
      if (matches.length !== 1) reject(matches.length ? 'That attachment name is ambiguous in the source thread.' : 'That attachment was not found in the source thread.');
      const [{ part, messageId }] = matches;
      if (!Number.isSafeInteger(part.body.size) || part.body.size < 0) reject('The source attachment size is unavailable.');
      if (part.body.size > budget) reject('Draft attachments can total at most 10 MB.');
      const data = part.body.attachmentId ? await getAttachment(messageId, part.body.attachmentId) : part.body.data;
      if (typeof data !== 'string' || data.length > Math.ceil(budget * 4 / 3) + 2 || !/^[\w-]*={0,2}$/.test(data)) {
        reject('The source attachment is invalid or exceeds the size limit.');
      }
      attachment = { filename: nameOf(part.filename), content: Buffer.from(data, 'base64url'),
        ...(MIME.test(part.mimeType) && { contentType: part.mimeType }) };
    }
    budget -= attachment.content.length;
    if (budget < 0) reject('Draft attachments can total at most 10 MB.');
    attachments.push(attachment);
  }
  return attachments;
}

function textField(value, max, subject = false) {
  if (typeof value !== 'string' || value.length > max ||
      (subject ? /\p{Cc}/u : /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/u).test(value)) {
    reject(subject ? 'Invalid draft subject.' : 'Invalid draft body.');
  }
  return value;
}

function fieldsForBody(input, fallback = {}) {
  if (input.body === undefined && input.html === undefined) return fallback;
  if (input.body !== undefined && input.html !== undefined) reject('Give either body (plain text) or html.');
  return input.html === undefined ? { text: textField(input.body, MAX_BODY) } : { html: textField(input.html, MAX_BODY) };
}

// MailComposer builds MIME only. Give it buffers and validated addresses, with file and network reads disabled.
async function mime(from, { to, cc, bcc = [], subject, body, parent, references, attachments }) {
  if (!to.length && !cc.length && !bcc.length) reject('The draft needs a recipient.');
  if (to.length + cc.length + bcc.length > MAX_RECIPIENTS) reject('The draft has too many recipients.');
  const composer = new MailComposer({ from, to, cc, bcc, subject, ...body, attachments,
    inReplyTo: parent, references, disableFileAccess: true, disableUrlAccess: true });
  const message = composer.compile();
  message.keepBcc = true;
  const raw = (await message.build()).toString('base64url');
  if (raw.length > MAX_DRAFT_RAW) reject('The complete draft is too large.');
  return raw;
}

const addresses = value => (Array.isArray(value) ? value : [value]).flatMap(row => row?.value ?? [])
  .flatMap(entry => entry.group ?? [entry]).filter(entry => typeof entry.address === 'string');
const chain = (value, parent) => [...new Set([...String(value ?? '').split(/\s+/).filter(id => MESSAGE_ID.test(id) && id !== parent), parent])];

// These dependencies are mailbox-bound. The draft facade has no generic write method.
export function gmailAiDrafts({ address, drafts, getThread, getAttachment, getHeaders }) {
  const updates = new Map();
  async function save(input, folder, canWrite, key) {
    const updating = key !== undefined;
    let threadId = input.threadId;
    let parent, references, previous, to, cc, bcc, subject, sourceMessages;
    if (updating) {
      const stored = (await drafts.get(key))?.message;
      if (typeof stored?.raw !== 'string' || stored.raw.length > MAX_DRAFT_RAW) reject('The existing draft is unavailable or too large to edit.');
      previous = await simpleParser(Buffer.from(stored.raw, 'base64url'), {
        skipHtmlToText: true, skipTextToHtml: true, skipImageLinks: true,
      });
      if (previous.inReplyTo) {
        parent = previous.inReplyTo;
        if (!MESSAGE_ID.test(parent) || !ID.test(stored.threadId ?? '')) reject('The existing reply has invalid thread headers.');
        threadId = stored.threadId;
        references = chain(previous.references, parent);
        if (input.to !== undefined || input.cc !== undefined || input.subject !== undefined) {
          reject('Reply draft recipients and subject come from the thread. Edit the body or attachments.');
        }
      }
      to = input.to === undefined ? addresses(previous.to) : parseAddresses(input.to);
      cc = input.cc === undefined ? addresses(previous.cc) : parseAddresses(input.cc);
      bcc = addresses(previous.bcc);
      subject = input.subject ?? previous.subject ?? '';
    }
    if (!updating && threadId) {
      const messages = await getThread(threadId);
      const original = messages.at(-1);
      if (!original) reject('The source thread has no message to reply to.', 404);
      parent = header(original, 'message-id').trim();
      if (!MESSAGE_ID.test(parent)) reject('The source message has no valid Message-ID for a reply.');
      references = chain(header(original, 'references'), parent);
      const reply = replyFields({
        from: header(original, 'from'), replyTo: header(original, 'reply-to'), to: header(original, 'to'),
        cc: header(original, 'cc'), subject: header(messages[0], 'subject') || header(original, 'subject'),
      }, input.mode, address);
      to = parseAddresses(reply.to);
      cc = parseAddresses(reply.cc);
      subject = reply.subject;
      sourceMessages = messages;
    } else if (!updating) {
      to = parseAddresses(input.to);
      cc = parseAddresses(input.cc);
      subject = input.subject ?? '';
    }
    if (threadId && input.sourceThreadId && input.sourceThreadId !== threadId) reject('Use attachments from the reply’s own source thread.');
    const source = input.sourceThreadId ?? threadId;
    const keepFiles = updating && input.attachments === undefined;
    const files = input.attachments ?? [];
    const messages = !keepFiles && Array.isArray(files) && files.some(file => file?.name) && source
      ? (sourceMessages && source === threadId ? sourceMessages : await getThread(source)) : [];
    const attachments = keepFiles ? previous.attachments.map(({ filename, content, contentType, contentDisposition, cid }) =>
      ({ filename: filename || 'attachment', content, contentType, contentDisposition, cid }))
      : await collectAttachments({ files, folder, messages, getAttachment });
    if (attachments.reduce((total, file) => total + file.content.length, 0) > DRAFT_BYTES) reject('Draft attachments can total at most 10 MB.');
    subject = textField(subject, MAX_SUBJECT, true);
    const body = fieldsForBody(input, previous ? { text: previous.text, html: previous.html || undefined } : { text: '' });
    const raw = await mime(address, { to, cc, bcc, subject, body, parent, references, attachments });
    if (!canWrite()) reject('Mail and messages is off for this chat.');
    const receipt = updating ? await drafts.update(key, raw, threadId) : await drafts.create(raw, threadId);
    if (!ID.test(receipt?.id ?? '') || (updating && receipt.id !== key)) reject('Gmail did not confirm that the draft was saved.', 502);
    return { id: receipt.id, to: to.map(entry => entry.address), cc: cc.map(entry => entry.address),
      bcc: (bcc ?? []).map(entry => entry.address), subject, attachments: attachments.map(file => file.filename) };
  }
  return Object.freeze({
    create: (input, folder, canWrite) => save(input, folder, canWrite),
    async update(key, input, folder, canWrite) {
      // An update reads the previous draft before replacing it. Preserve earlier edits from overlapping AI chats.
      const pending = (updates.get(key) ?? Promise.resolve()).catch(() => {}).then(() => save(input, folder, canWrite, key));
      updates.set(key, pending);
      try { return await pending; }
      finally { if (updates.get(key) === pending) updates.delete(key); }
    },
    async list() {
      const result = await drafts.list();
      const rows = (result?.drafts ?? []).filter(draft => ID.test(draft.id) && ID.test(draft.message?.id ?? '')).slice(0, 8);
      return (await Promise.all(rows.map(async draft => {
        try {
          const message = await getHeaders(draft.message.id);
          return { id: draft.id, to: header(message, 'to'), subject: header(message, 'subject') };
        } catch (error) {
          if (error?.status !== 404) throw error;
          return null;
        }
      }))).filter(Boolean);
    },
  });
}
