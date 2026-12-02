// Types for chat-article.mjs (a web article's text for a chat message; shared by the bridge and the app).
export function utf8Length(text: string): number;
export const DEFAULT_TEXT_CAP: number;
export const MAX_SHARE_TEXT_BYTES: number;
export function shareLimits(chat?: { network?: string; capabilities?: unknown }): { text: number; caption: number };
export function articleChatText(markdown: string, options?: { title?: string }): string;
export function articlePlainText(markdown: string, options?: { title?: string }): string;
export function articleTextFile(article: { title: string; url: string; markdown: string }): string;
