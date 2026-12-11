// Shared Chat script and Latin-language detection (2026-12-11): app/src/chat-lang.mjs and its use in bridge/beeper.mjs.
// Synthetic text only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sameLanguage, detectLatinLanguage, isForeignText, isForeignVoice } from '../app/src/chat-lang.mjs';

test('sameLanguage matches BCP-47 tags and full English language names for each target', () => {
  assert.equal(sameLanguage('en', 'en'), true);
  assert.equal(sameLanguage('en-GB', 'en'), true);
  assert.equal(sameLanguage('English', 'en'), true);
  assert.equal(sameLanguage('yue', 'en'), false);
  assert.equal(sameLanguage('zh', 'en'), false);
  assert.equal(sameLanguage('ja', 'ja'), true);
  assert.equal(sameLanguage('Japanese', 'ja'), true);
  assert.equal(sameLanguage('zh-Hant', 'zh-Hant'), true);
  assert.equal(sameLanguage('zh-HK', 'zh-Hant'), true);
  assert.equal(sameLanguage('zh-CN', 'zh-Hans'), true);
  assert.equal(sameLanguage('zh-CN', 'zh-Hant'), false);
  assert.equal(sameLanguage('', 'en'), false);
});

test('isForeignText detects cross-script text across CJK, Kana, Hangul, Cyrillic and Latin targets', () => {
  // Target English: CJK, Japanese, Korean, Cyrillic are foreign; plain English and bare URLs/digits are not.
  assert.equal(isForeignText('今晚七點見面。', 'en'), true);
  assert.equal(isForeignText('明日の会議は十時です。', 'en'), true);
  assert.equal(isForeignText('내일 오전에 만나요.', 'en'), true);
  assert.equal(isForeignText('Привет, встретимся завтра.', 'en'), true);
  assert.equal(isForeignText('See you at the harbour tomorrow morning.', 'en'), false);
  assert.equal(isForeignText('https://example.org/bonjour', 'en'), false);
  assert.equal(isForeignText('12:30 👍', 'en'), false);

  // Target Japanese: English, Korean, Chinese-only hanzi are foreign; Japanese with kana is not.
  assert.equal(isForeignText('See you tomorrow.', 'ja'), true);
  assert.equal(isForeignText('안녕하세요', 'ja'), true);
  assert.equal(isForeignText('今晚七點見面', 'ja'), true);
  assert.equal(isForeignText('明日の会議は十時です。', 'ja'), false);

  // Target Korean: English, Japanese, Chinese are foreign; Korean is not.
  assert.equal(isForeignText('See you tomorrow.', 'ko'), true);
  assert.equal(isForeignText('明日の会議', 'ko'), true);
  assert.equal(isForeignText('今晚見面', 'ko'), true);
  assert.equal(isForeignText('내일 오전에 만나요.', 'ko'), false);

  // Target Traditional / Simplified Chinese: English, Kana, Hangul are foreign; Chinese is not.
  assert.equal(isForeignText('See you tomorrow.', 'zh-Hant'), true);
  assert.equal(isForeignText('明日の会議です', 'zh-Hans'), true);
  assert.equal(isForeignText('내일 만나요', 'zh-Hant'), true);
  assert.equal(isForeignText('今晚七點見面。', 'zh-Hant'), false);
});

test('isForeignText distinguishes Latin-script languages (en, fr, de, it, es) without network calls', () => {
  // Unaccented and accented French, German, Italian, Spanish against English target.
  assert.equal(isForeignText('Bonjour, nous sommes tous dans le train pour demain.', 'en'), true);
  assert.equal(isForeignText('Wir treffen uns morgen nicht auf dem Platz, danke.', 'en'), true);
  assert.equal(isForeignText('Ciao, grazie per tutto quello che hai fatto oggi.', 'en'), true);
  assert.equal(isForeignText('Hola, gracias por todo, nos vemos manana.', 'en'), true);
  assert.equal(isForeignText('¿Dónde estás hoy?', 'en'), true);
  assert.equal(isForeignText('Die Straße ist heute gesperrt.', 'en'), true);
  assert.equal(isForeignText('Thanks, we will be ready for the meeting tomorrow.', 'en'), false);

  // English is foreign when target is French, German, Italian, or Spanish.
  const english = 'Please check the schedule and tell me when you are ready tomorrow.';
  assert.equal(isForeignText(english, 'fr'), true);
  assert.equal(isForeignText(english, 'de'), true);
  assert.equal(isForeignText(english, 'it'), true);
  assert.equal(isForeignText(english, 'es'), true);

  // Target language matches itself (not foreign).
  assert.equal(isForeignText('Bonjour, merci pour cette réunion demain.', 'fr'), false);
  assert.equal(isForeignText('Hallo, wir können das Treffen morgen machen, danke.', 'de'), false);
  assert.equal(isForeignText('Ciao, grazie per questo messaggio di oggi.', 'it'), false);
  assert.equal(isForeignText('Hola, gracias por la información de hoy.', 'es'), false);

  const scores = detectLatinLanguage('Wir treffen uns morgen mit dem Team.');
  assert.ok(scores.de > scores.en);
});

test('isForeignVoice trusts ASR language tag when present and falls back to transcript text otherwise', () => {
  assert.equal(isForeignVoice({ transcript: 'Hello there.', language: 'en' }, 'en'), false);
  assert.equal(isForeignVoice({ transcript: 'Hello there.', language: 'yue' }, 'en'), true);
  assert.equal(isForeignVoice({ transcript: '今晚見。', language: 'yue' }, 'en'), true);
  assert.equal(isForeignVoice({ transcript: 'Mixed clip.', language: 'mul' }, 'en'), true);
  assert.equal(isForeignVoice({ transcript: 'Bonjour tout le monde.', language: 'fr' }, 'fr'), false);
  assert.equal(isForeignVoice({ transcript: 'Bonjour tout le monde.', language: 'fr' }, 'en'), true);
  // Missing or undetermined tag falls back to text detection.
  assert.equal(isForeignVoice({ transcript: '今晚七點見。', language: 'und' }, 'en'), true);
  assert.equal(isForeignVoice({ transcript: 'See you tomorrow morning.' }, 'en'), false);
  assert.equal(isForeignVoice({ transcript: '' }, 'en'), false);
});
