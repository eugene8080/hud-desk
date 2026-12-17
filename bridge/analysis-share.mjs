import { MarketsError } from './markets.mjs';
import { exportFileName, isPng, MAX_EXPORT_IMAGE_BYTES } from './reader-export.mjs';

export function analysisShareRoutes({ chat, mail }) {
  const ownChat = async () => await chat?.selfWhatsApp().catch(() => null);
  const ownMail = async () => await mail?.selfImageAvailable?.().catch(() => false);
  return {
    'GET /api/markets/share': async () => {
      const [whatsapp, email] = await Promise.all([ownChat(), ownMail()]);
      return { options: [...(whatsapp ? ['whatsapp'] : []), ...(email ? ['email'] : [])] };
    },
    'POST /api/markets/share': async (query, bytes) => {
      const keys = [...query.keys()].filter(key => key !== 'lang').sort().join(',');
      const target = query.get('target'), name = query.get('name'), id = query.get('sendId');
      if (keys !== 'name,sendId,target' || !['whatsapp', 'email'].includes(target) ||
          !name || name.length > 120 || !/^[a-zA-Z0-9-]{8,54}$/.test(id ?? '') || !isPng(bytes)) {
        throw new MarketsError('bad request', 400);
      }
      if (bytes.length > MAX_EXPORT_IMAGE_BYTES) throw new MarketsError('image over 8 MB', 413);
      const file = { name: exportFileName(name.replace(/\.png$/i, ''), 'png'), mimeType: 'image/png', bytes };
      const sendId = `analysis-${id}`;
      if (target === 'whatsapp') {
        const chatId = await ownChat();
        if (!chatId) throw new MarketsError('no-self-whatsapp', 409);
        try { return await chat.share({ chatId, sendId, text: '', file: async () => file }); }
        catch (error) { throw new MarketsError(error.code ?? 'internal', error.status ?? 500); }
      }
      if (!await ownMail()) throw new MarketsError('no-self-email', 409);
      try { return await mail.selfImage(file, sendId); }
      catch (error) { throw new MarketsError(error.code ?? 'internal', error.status ?? 500); }
    },
  };
}
