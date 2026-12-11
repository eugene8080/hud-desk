// Shared language and script detection for Messaging on-demand and automatic translation (2026-12-11).
// Script detection decides certain cross-script cases (CJK, kana, hangul, other scripts vs Latin) with
// zero network calls; for Latin-script text a lightweight diacritic + function-word detector tells
// English, French, German, Italian and Spanish apart without calling Ollama while Translate is Off.

const SAME_LANGUAGE = {
  en: /^(?:en(?:[-_].+)?|english)$/i,
  'zh-Hans': /^(?:zh[-_]hans(?:[-_].+)?|zh[-_](?:cn|sg))$/i,
  'zh-Hant': /^(?:zh[-_]hant(?:[-_].+)?|zh[-_](?:tw|hk|mo))$/i,
  fr: /^(?:fr(?:[-_].+)?|french)$/i,
  de: /^(?:de(?:[-_].+)?|german)$/i,
  it: /^(?:it(?:[-_].+)?|italian)$/i,
  ja: /^(?:ja(?:[-_].+)?|japanese)$/i,
  ko: /^(?:ko(?:[-_].+)?|korean)$/i,
  es: /^(?:es(?:[-_].+)?|spanish)$/i,
};

export function sameLanguage(lang, target = 'en') {
  const value = typeof lang === 'string' ? lang.trim() : '';
  return Boolean(value && SAME_LANGUAGE[target]?.test(value));
}

const URL_RE = /https?:\/\/\S+/giu;
const HAS_LETTER = /\p{L}/u;
const HAS_HAN = /\p{Script=Han}/u;
const HAS_KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;
const HAS_HANGUL = /\p{Script=Hangul}/u;
const HAS_LATIN = /\p{Script=Latin}/u;
const HAS_OTHER_SCRIPT = /[^\p{Script=Latin}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\P{L}]/u;
const NON_ASCII = /[^\x00-\x7f]/u;

const LATIN_TARGETS = new Set(['en', 'fr', 'de', 'it', 'es']);
const LATIN_WORDS = {
  en: new Set(['the', 'is', 'are', 'was', 'were', 'have', 'has', 'had', 'will', 'would', 'should', 'could',
    'with', 'this', 'that', 'from', 'they', 'them', 'their', 'what', 'when', 'where', 'which', 'your', 'you',
    'about', 'there', 'here', 'not', 'but', 'and', 'for', 'please', 'thanks', 'thank', 'tomorrow', 'today',
    'still', 'meeting', 'ready', 'hello', 'morning', 'evening', 'can', 'cannot', 'need', 'want']),
  fr: new Set(['le', 'la', 'les', 'des', 'une', 'est', 'sont', 'dans', 'pour', 'avec', 'mais', 'pas', 'nous',
    'vous', 'ils', 'elles', 'qui', 'que', 'sur', 'très', 'tres', 'bonjour', 'merci', 'demain', 'aujourd',
    'oui', 'non', 'cette', 'tout', 'tous', 'bien', 'suis', 'sommes', 'avez', 'être', 'etre', 'avoir', 'faire']),
  de: new Set(['der', 'die', 'das', 'den', 'dem', 'und', 'ist', 'sind', 'nicht', 'mit', 'auf', 'für', 'fur',
    'ich', 'wir', 'sie', 'ein', 'eine', 'einen', 'haben', 'werden', 'aber', 'oder', 'bitte', 'danke',
    'morgen', 'heute', 'noch', 'schon', 'auch', 'wenn', 'kann', 'können', 'konnen', 'treffen', 'hallo']),
  it: new Set(['il', 'lo', 'gli', 'una', 'che', 'non', 'per', 'con', 'sono', 'siamo', 'siete', 'anche',
    'come', 'questo', 'questa', 'ciao', 'grazie', 'domani', 'oggi', 'tutto', 'tutti', 'bene', 'molto',
    'della', 'delle', 'degli', 'nella', 'quando', 'dove', 'perché', 'perche', 'allora', 'buongiorno']),
  es: new Set(['el', 'los', 'las', 'una', 'unos', 'unas', 'que', 'por', 'para', 'con', 'pero', 'como',
    'está', 'esta', 'están', 'estan', 'muy', 'hola', 'gracias', 'mañana', 'manana', 'hoy', 'también',
    'tambien', 'porque', 'donde', 'dónde', 'cuando', 'cuándo', 'buenos', 'buenas', 'todo', 'todos', 'nos']),
};

export function detectLatinLanguage(text) {
  const scores = { en: 0, fr: 0, de: 0, it: 0, es: 0 };
  if (/ß/.test(text)) scores.de += 3;
  if (/[äöüÄÖÜ]/.test(text)) scores.de += 2;
  if (/[ñÑ¿¡]/.test(text)) scores.es += 3;
  if (/[çÇœŒ]/.test(text)) scores.fr += 2;
  if (/[êîôûÊÎÔÛàÀéÉèÈ]/.test(text)) scores.fr += 1;
  if (/[ìòùÌÒÙ]/.test(text)) scores.it += 1;
  if (/[áíóúÁÍÓÚ]/.test(text)) scores.es += 1;
  const words = text.toLowerCase().match(/\p{Script=Latin}+/gu) ?? [];
  for (const word of words) {
    for (const lang of LATIN_TARGETS) {
      if (LATIN_WORDS[lang].has(word)) scores[lang] += 1;
    }
  }
  return scores;
}

export function isForeignText(text, target = 'en') {
  if (typeof text !== 'string' || !text.trim()) return false;
  const clean = text.replace(URL_RE, ' ');
  if (!HAS_LETTER.test(clean)) return false;
  if (HAS_OTHER_SCRIPT.test(clean)) return true;
  const hasHan = HAS_HAN.test(clean);
  const hasKana = HAS_KANA.test(clean);
  const hasHangul = HAS_HANGUL.test(clean);
  const hasLatin = HAS_LATIN.test(clean);

  if (LATIN_TARGETS.has(target)) {
    if (hasHan || hasKana || hasHangul) return true;
    if (!hasLatin) return false;
    const scores = detectLatinLanguage(clean);
    const targetScore = scores[target] ?? 0;
    let bestOther = 0;
    for (const lang of LATIN_TARGETS) {
      if (lang !== target && scores[lang] > bestOther) bestOther = scores[lang];
    }
    if (bestOther >= 2 && bestOther > targetScore) return true;
    if (target === 'en' && NON_ASCII.test(clean) && targetScore <= bestOther) return true;
    return false;
  }

  if (target === 'zh-Hans' || target === 'zh-Hant') {
    if (hasKana || hasHangul) return true;
    if (hasLatin && !hasHan) return true;
    if (hasLatin && hasHan) {
      const latinChars = (clean.match(/\p{Script=Latin}/gu) ?? []).length;
      return latinChars >= 10;
    }
    return false;
  }

  if (target === 'ja') {
    if (hasHangul) return true;
    if (hasLatin && !hasKana) return true;
    if (hasHan && !hasKana) return (clean.match(/\p{Script=Han}/gu) ?? []).length >= 2;
    return false;
  }

  if (target === 'ko') {
    if (hasKana) return true;
    if ((hasLatin || hasHan) && !hasHangul) return true;
    return false;
  }

  return false;
}

export function isForeignVoice(voice, target = 'en') {
  if (!voice?.transcript?.trim()) return false;
  const lang = typeof voice.language === 'string' ? voice.language.trim().toLowerCase() : '';
  if (lang && lang !== 'und') {
    if (lang === 'mul') return true;
    return !sameLanguage(lang, target);
  }
  return isForeignText(voice.transcript, target);
}
