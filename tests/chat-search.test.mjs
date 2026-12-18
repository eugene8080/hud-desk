// Search in Messaging (2026-12-18; Eugene: "that is how most chat apps work"; app/src/chat-search.ts): typed filter,
// phonetic ranking, the disambiguation decision, spelled-out parsing, and picking by number. Invented names only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { appLoader } from './app-loader.mjs';

const load = appLoader();
const { phoneticKey, wordSimilarity, nameScore, rankChats, decideSearch, filterTyped, filterSpelled, parseSpelled, applyLetter,
  parseChoiceNumber, nameWords, WORD_MIN, CLOSE_MARGIN, MAX_CHOICES } = load('chat-search');

// Objects made inside the loader's vm have its own prototypes: compare their JSON.
const same = (actual, expected, message) => assert.deepEqual(JSON.parse(JSON.stringify(actual)), expected, message);
const chats = titles => titles.map((title, i) => ({ id: `c${i}`, title }));
const titles = list => list.map(item => item.title);

test('the phonetic key puts sound-alike names together', () => {
  for (const group of [['Veronika', 'Veronica'], ['Jon', 'John', 'Jan'], ['Aiden', 'Eiden', 'Ayden'], ['Catherine', 'Kathryn', 'Katherine'],
    ['Stephen', 'Steven'], ['Sara', 'Sarah'], ['Philip', 'Filip']]) {
    const keys = new Set(group.map(phoneticKey));
    assert.equal(keys.size, 1, `${group.join(', ')} -> ${[...keys].join(' / ')}`);
  }
  assert.notEqual(phoneticKey('Veronika'), phoneticKey('Valerie'));
  assert.notEqual(phoneticKey('Aiden'), phoneticKey('Adam'));
  // Characters outside Latin are their own key: those names match by spelling.
  assert.equal(phoneticKey('王小明'), '王小明');
});

test('word similarity: exact, prefix, sound, and the thresholds', () => {
  assert.equal(wordSimilarity('veronika', 'veronika'), 1);
  assert.equal(wordSimilarity('vero', 'veronika'), 0.95);
  assert.ok(Math.abs(wordSimilarity('veronica', 'veronika') - 0.88) < 1e-9);
  assert.ok(Math.abs(wordSimilarity('john', 'jon') - 0.88) < 1e-9);
  assert.ok(wordSimilarity('veron', 'veronika') >= 0.8);
  assert.ok(wordSimilarity('veronika', 'veronica') > WORD_MIN);
  assert.ok(wordSimilarity('adam', 'aiden') < WORD_MIN);
  assert.ok(wordSimilarity('maria', 'martin') < WORD_MIN);
  assert.equal(wordSimilarity('', 'x'), 0);
});

test('name score needs every query word and uses each name word once', () => {
  assert.ok(nameScore('veronika k', 'Veronika K. (work)') > 0.9);
  assert.ok(nameScore('veronica kovac', 'Veronika Kovacs') >= WORD_MIN);
  assert.equal(nameScore('veronika zebra', 'Veronika K'), 0);
  // One name word cannot answer two query words.
  assert.equal(nameScore('jon jon', 'Jon Smith'), 0);
  assert.equal(nameScore('', 'Jon'), 0);
  same(nameWords('Veronika K. (work)'), ['veronika', 'k', 'work']);
  same(nameWords('Zoë Müller'), ['zoe', 'muller']);
});

test('ranking: Veronika / Veronica, with the exact spelling first', () => {
  const list = chats(['Veronica chat', 'Ben Hall', 'Veronika K', 'Vera Lin']);
  const ranked = rankChats('Veronika', list);
  same(titles(ranked.map(match => match.item)), ['Veronika K', 'Veronica chat']);
  assert.equal(ranked[0].via, 'name');
  assert.ok(ranked[0].score > ranked[1].score);
});

test('ranking: Aiden / Eiden, Jon / John, Catherine / Kathryn', () => {
  const found = (query, names) => titles(rankChats(query, chats(names)).map(match => match.item));
  same(found('Eiden', ['Aiden Cole', 'Adam Fox', 'Eiden Ross']), ['Eiden Ross', 'Aiden Cole']);
  same(found('John', ['Jon Park', 'Mary Lee', 'John Reyes']), ['John Reyes', 'Jon Park']);
  same(found('Catherine', ['Kathryn Webb', 'Kate Webb', 'Catherine Doe']), ['Catherine Doe', 'Kathryn Webb']);
  same(found('Kathryn', ['Catherine Doe']), ['Catherine Doe']);
});

test('ranking also matches per name part (first or last)', () => {
  const list = chats(['Alex Johnson', 'Bruna Meyer', 'Meyers & Sons']);
  assert.equal(titles(rankChats('jonson', list).map(m => m.item))[0], 'Alex Johnson');
  assert.equal(titles(rankChats('meyer', list).map(m => m.item))[0], 'Bruna Meyer');
});

test('last-message text ranks after the names and is never listed twice', () => {
  const list = [{ id: 'a', title: 'Ben Hall', last: 'see you at the lighthouse' }, { id: 'b', title: 'Lighthouse Club', last: 'lighthouse' },
    { id: 'c', title: 'Dana', last: 'nothing' }];
  const ranked = rankChats('lighthouse', list);
  same(ranked.map(match => [match.item.id, match.via]), [['b', 'name'], ['a', 'text']]);
});

test('decision: one clear match, a numbered list for close names, none', () => {
  const one = decideSearch(rankChats('Veronika', chats(['Veronika K', 'Ben Hall'])));
  assert.equal(one.kind, 'one');
  assert.equal(one.item.title, 'Veronika K');
  const choose = decideSearch(rankChats('Veronika', chats(['Veronika K', 'Veronica chat', 'Ben Hall'])));
  assert.equal(choose.kind, 'choose');
  same(titles(choose.choices), ['Veronika K', 'Veronica chat']);
  assert.equal(choose.extra, 0);
  assert.deepEqual(JSON.parse(JSON.stringify(decideSearch(rankChats('Zed', chats(['Ben Hall']))))), { kind: 'none' });
  // A name that is far clearly better than the other (further than the margin) is one match.
  assert.ok(CLOSE_MARGIN < 0.2);
  const far = decideSearch(rankChats('Veronika', chats(['Veronika K', 'Vera Lin'])));
  assert.equal(far.kind, 'one');
  // A short start that fits two names is a choice, not a guess.
  assert.equal(decideSearch(rankChats('vero', chats(['Veronika K', 'Vera Lin']))).kind, 'choose');
});

test('decision: at most five choices, with the rest counted', () => {
  const many = chats(Array.from({ length: 8 }, (_, i) => `Jon ${String.fromCharCode(65 + i)}`));
  const choose = decideSearch(rankChats('John', many));
  assert.equal(choose.kind, 'choose');
  assert.equal(choose.choices.length, MAX_CHOICES);
  assert.equal(choose.extra, 3);
});

test('decision: no name but last messages match gives the text list', () => {
  const list = [{ id: 'a', title: 'Ben Hall', last: 'the lighthouse keeper' }, { id: 'b', title: 'Dana', last: 'hello' }];
  const outcome = decideSearch(rankChats('lighthouse keeper', list));
  assert.equal(outcome.kind, 'texts');
  same(outcome.items.map(item => item.id), ['a']);
});

test('typed search: names first, then last messages, as you type', () => {
  const list = [{ id: '1', title: 'Ben Hall', last: 'ver soon' }, { id: '2', title: 'Veronika K', last: 'ok' }, { id: '3', title: 'Dana Vera' },
    { id: '4', title: 'Zoë Müller', last: 'hi' }];
  same(filterTyped('v', list).map(item => item.id), ['2', '3', '1']);
  same(filterTyped('ver', list).map(item => item.id), ['2', '3', '1']);
  same(filterTyped('veron', list).map(item => item.id), ['2']);
  same(filterTyped('zoe muller', list).map(item => item.id), ['4']);
  same(filterTyped('VERONIKA K', list).map(item => item.id), ['2']);
  same(filterTyped('', list).map(item => item.id), ['1', '2', '3', '4']);
  same(filterTyped('qqq', list), []);
});

test('spelled-out parsing', () => {
  const spelled = text => { const out = parseSpelled(text); return out && out.text; };
  assert.equal(spelled('veronika with a K'), 'veronika');
  assert.equal(spelled('Veronica with a K'), 'veronika');
  assert.equal(spelled('veronika with a C'), 'veronica');
  assert.equal(spelled('Eiden spelled E-I-D-E-N'), 'eiden');
  assert.equal(spelled('eiden spelled E-I-D-E-N.'), 'eiden');
  assert.equal(spelled('E I D E N'), 'eiden');
  assert.equal(spelled('E-I-D-E-N'), 'eiden');
  assert.equal(spelled('E.I.D.E.N.'), 'eiden');
  assert.equal(spelled('J dash O dash H dash N'), 'john');
  assert.equal(spelled('e double l a'), 'ella');
  assert.equal(spelled('A double L E N'), 'allen');
  assert.equal(spelled('j o h n space s m i t h'), 'john smith');
  assert.equal(spelled('spell it e i d e n'), 'eiden');
  assert.equal(spelled('search for E I D E N'), 'eiden');
  assert.equal(parseSpelled('Veronika with a K').via, 'with-letter');
  assert.equal(parseSpelled('E I D E N').via, 'letters');
  // Plain names and words are not spelled.
  assert.equal(parseSpelled('Veronika'), null);
  assert.equal(parseSpelled('Bo Li'), null);
  assert.equal(parseSpelled('see you later'), null);
  assert.equal(parseSpelled(''), null);
  assert.equal(parseSpelled('J'), null);
});

test('applyLetter swaps the letter that sounds alike', () => {
  assert.equal(applyLetter('veronica', 'k'), 'veronika');
  assert.equal(applyLetter('katherine', 'c'), 'catherine');
  assert.equal(applyLetter('jon', 'h'), 'jon');
  assert.equal(applyLetter('veronika', 'k'), 'veronika');
});

test('spelled search matches exactly: a prefix or a whole name word', () => {
  const list = chats(['Veronika K', 'Veronica chat', 'Eiden Ross', 'Aiden Cole', 'Eidenberg Ltd', 'Ella Fox', 'Zoë Müller']);
  same(titles(filterSpelled('veronika', list)), ['Veronika K']);
  same(titles(filterSpelled('veronica', list)), ['Veronica chat']);
  same(titles(filterSpelled('eiden', list)), ['Eiden Ross', 'Eidenberg Ltd']);
  same(titles(filterSpelled('EIDEN ROSS', list)), ['Eiden Ross']);
  // Order matters: first name, then last.
  same(titles(filterSpelled('ross eiden', list)), []);
  same(titles(filterSpelled('zoe', list)), ['Zoë Müller']);
  same(titles(filterSpelled('ella', list)), ['Ella Fox']);
  same(filterSpelled('', list), []);
});

test('picking from the list by number, in nine languages', () => {
  for (const [text, value] of [['one', 1], ['1', 1], ['Two.', 2], ['number three', 3], ['Option 4', 4], ['five', 5], ['the second', 2], ['１', 1],
    ['eins', 1], ['zwei', 2], ['Nummer drei', 3], ['uno', 1], ['dos', 2], ['tres', 3], ['un', 1], ['deux', 2], ['trois', 3], ['numéro quatre', 4],
    ['uno', 1], ['due', 2], ['tre', 3], ['cinque', 5], ['いち', 1], ['二', 2], ['さん', 3], ['三番', 3], ['하나', 1], ['둘', 2], ['셋', 3],
    ['一', 1], ['第二', 2], ['三号', 3], ['參', 3]]) assert.equal(parseChoiceNumber(text), value, text);
  for (const text of ['six', '6', '0', 'seven', 'veronika', 'one two', '', 'cinco por favor da']) assert.equal(parseChoiceNumber(text), null, text);
  assert.equal(parseChoiceNumber('six', 9), 6);
  assert.equal(parseChoiceNumber('cinco por favor'), 5);
});
