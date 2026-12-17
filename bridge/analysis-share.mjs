import { createHash } from 'node:crypto';
import { MarketsError } from './markets.mjs';
import { exportFileName } from './reader-export.mjs';
import { analysisLayout } from './analysis-layout.mjs';
import { APP_THEMES } from '../app/src/design/tokens.mjs';
import { analysisBrowser, printAnalysis, PRINT_ATTACHMENT_LIMIT } from './analysis-print.mjs';

export const ANALYSIS_INPUT_LIMIT = 2 * 1024 * 1024;
const SEND_WINDOW = 10 * 60_000;
const mime = { pdf: 'application/pdf', png: 'image/png', md: 'text/markdown' };
const fields = { name: 120, title: 300, subtitle: 250, source: 1200, omitted: 300, attached: 300, content: ANALYSIS_INPUT_LIMIT };
const badRequest = () => new MarketsError('bad request', 400);
const uncertain = code => ['delivery uncertain', 'send-uncertain', 'analysis-album-uncertain'].includes(code);
const digest = value => createHash('sha256').update(value).digest('hex');

export function analysisShareRoutes({ chat, mail, printer = printAnalysis, hasPrinter = analysisBrowser }) {
  const ownChat = async () => await chat?.selfWhatsApp().catch(() => null);
  const mailboxes = () => mail?.selfMailboxes() ?? [];
  const sends = new Map();
  let albumSending = false;
  const file = (name, ext, bytes) => ({ name: exportFileName(name, ext), mimeType: mime[ext], bytes });

  async function deliverAlbum(selected, report, files, sendId, entry) {
    const total = files.length;
    const album = entry.album ??= { chatId: selected.id, total, sent: 0 };
    if (album.chatId !== selected.id || album.total !== total) throw new MarketsError('send id already used', 409);
    const caption = report.caption?.replace('{pages}', String(total)) ??
      `${report.name}, ${report.subtitle.split(' · ').at(-1)}, ${total} pages`;
    const id = `analysis-${digest(sendId).slice(0, 40)}`;
    const captionText = Buffer.byteLength(caption) <= selected.limits.caption ? caption : '';
    for (; album.sent < total; album.sent++) {
      const index = album.sent;
      try {
        await chat.share({
          chatId: selected.id, sendId: `${id}-${index + 1}`, text: index === 0 ? captionText : '',
          verifiedLimits: selected.limits, file: async () => ({ ...files[index], asImage: true }),
        });
      } catch (cause) {
        const code = uncertain(cause.code) ? 'analysis-album-uncertain' : 'analysis-album-failed';
        const error = new MarketsError(code, cause.status ?? 500);
        error.shareProgress = { sent: album.sent, total };
        throw error;
      }
    }
    return { ok: true };
  }

  async function deliver(input, entry) {
    const { target, account, format, report, sendId } = input;
    const selectedChat = target === 'whatsapp' ? await ownChat() : null;
    if (target === 'whatsapp' && !selectedChat) throw new MarketsError('no-self-whatsapp', 409);
    if (target === 'email' && !(await mailboxes()).some(box => box.id === account)) throw new MarketsError('no-self-email', 409);
    const layout = analysisLayout(report);
    let files, text = '';
    if (format === 'text') {
      text = layout.markdown;
      const bytes = Buffer.from(text);
      if (bytes.length > 256 * 1024) throw new MarketsError('analysis-size', 413);
      files = [file(report.name, 'md', bytes)];
      if (selectedChat) {
        if (bytes.length <= selectedChat.limits.text) files = [];
        // A long report still goes in a single WhatsApp message, with the complete Markdown attached.
        else text = Buffer.byteLength(report.attached) <= selectedChat.limits.caption ? report.attached : '';
      }
    } else {
      const actual = format === 'images' && selectedChat ? 'whatsapp-images' : format;
      const printed = await printer(layout, actual);
      if (!printed.length || printed.reduce((sum, bytes) => sum + bytes.length, 0) > PRINT_ATTACHMENT_LIMIT) {
        throw new MarketsError('analysis-size', 413);
      }
      files = printed.map((bytes, i) => file(format === 'images' ? `${report.name} ${i + 1}-of-${printed.length}` : report.name,
        format === 'pdf' ? 'pdf' : 'png', bytes));
      if (actual === 'whatsapp-images') return deliverAlbum(selectedChat, report, files, sendId, entry);
    }
    const id = `analysis-${sendId}`;
    try {
      if (selectedChat) return await chat.share({
        chatId: selectedChat.id, sendId: id, text, verifiedLimits: selectedChat.limits,
        file: files.length ? async () => files[0] : null,
      });
      return await mail.selfAttachment(account, {
        subject: exportFileName(report.name, 'txt').slice(0, -4), text, files, ...(format === 'text' && { html: layout.emailHtml }),
      }, id);
    } catch (error) {
      throw new MarketsError(error.code ?? 'internal', error.status ?? 500);
    }
  }

  return {
    'GET /api/markets/share': async () => {
      const [whatsapp, accounts] = await Promise.all([ownChat(), mailboxes()]);
      // palettes: the colour themes a share can print in (the phone sends its own only when listed here: an older
      // bridge without this list refuses the extra report field).
      return { whatsapp: Boolean(whatsapp), accounts, print: Boolean(hasPrinter()), palettes: [...APP_THEMES] };
    },
    'POST /api/markets/share': (query, input) => {
      const keys = Object.keys(input ?? {}).sort().join(',');
      const { target, account, format, report, sendId } = input ?? {};
      if ([...query.keys()].some(key => key !== 'lang') || keys !== (target === 'email' ? 'account,format,report,sendId,target' : 'format,report,sendId,target') ||
          !['email', 'whatsapp'].includes(target) || !['pdf', 'images', 'text'].includes(format) ||
          (target === 'email' && (typeof account !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(account))) ||
          typeof sendId !== 'string' || !/^[A-Za-z0-9-]{8,54}$/.test(sendId) ||
          !report || Object.keys(report).length !== Object.keys(fields).length + Number(Object.hasOwn(report, 'caption')) +
            Number(Object.hasOwn(report, 'palette')) ||
          (Object.hasOwn(report, 'palette') && !APP_THEMES.includes(report.palette)) ||
          (Object.hasOwn(report, 'caption') && (typeof report.caption !== 'string' || report.caption.length > 300 ||
            !report.caption.isWellFormed() || !report.caption.includes('{pages}'))) ||
          Object.entries(fields).some(([key, max]) => typeof report[key] !== 'string' || !report[key].trim() || report[key].length > max)) {
        throw badRequest();
      }
      for (const [id, entry] of sends) if (entry.finished && Date.now() - entry.finished >= SEND_WINDOW) sends.delete(id);
      const album = target === 'whatsapp' && format === 'images';
      const destination = JSON.stringify([target, account, format, album ? digest(JSON.stringify(report)) : null]);
      const previous = sends.get(sendId);
      if (previous) {
        if (previous.destination !== destination) throw new MarketsError('send id already used', 409);
        if (previous.result) return previous.result;
      }
      if ((album && albumSending) || (!previous && sends.size >= 128)) throw new MarketsError('analysis-print-busy', 503);
      const entry = previous ?? { destination };
      entry.finished = undefined;
      if (album) albumSending = true;
      entry.result = deliver(input, entry).then(result => {
        entry.finished = Date.now();
        return result;
      }, error => {
        if (uncertain(error.code)) entry.finished = Date.now();
        else if (entry.album) {
          entry.finished = Date.now();
          entry.result = undefined;
        }
        else sends.delete(sendId);
        throw error;
      }).finally(() => {
        if (album) albumSending = false;
      });
      sends.set(sendId, entry);
      return entry.result;
    },
  };
}
