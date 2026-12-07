// A sign-up box over an article (2026-12-07): the page marks the rest of the page aria-hidden or inert while the box
// is open, and Readability drops hidden nodes. pageArticle must read the article behind the box, never the box.
// Synthetic HTML only; no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pageArticle, articleFromHtml } from '../bridge/reader-markdown.mjs';

const URL_ = 'https://news.example.test/2026/12/07/harbour-lights.html';
const SENTENCE = 'The harbour committee voted to keep the lamps lit through the winter and to repaint the pier in spring.';
const PARAGRAPHS = Array.from({ length: 8 }, (_, i) => `<p>${SENTENCE} Detail ${i + 1} of the report follows here.</p>`).join('');
const ARTICLE = `<article><h1>Harbour Lights Stay On</h1>${PARAGRAPHS}</article>`;
const SIGNUP = 'Create a free account to keep reading. Subscribers get unlimited access to every story, newsletters and alerts, on every device. Already have an account? Log in.';
const BOX = `<div role="dialog" aria-modal="true"><h2>Sign up</h2><p>${SIGNUP}</p><button>No thanks</button></div>`;
const page = body => `<!doctype html><html><head><title>Harbour Lights Stay On - Example News</title></head><body>${body}</body></html>`;

test('aria-hidden app root with an open sign-up box gives the article and its heading', () => {
  const found = pageArticle(page(`<div id="app" aria-hidden="true">${ARTICLE}</div>${BOX}`), URL_);
  assert.ok(found);
  assert.equal(found.modal, 'unhidden');
  assert.equal(found.title, 'Harbour Lights Stay On');
  assert.match(found.markdown, /keep the lamps lit/);
  assert.doesNotMatch(found.markdown, /Create a free account/);
  assert.ok(found.length > 500);
});

test('inert app root gives the article', () => {
  // Readability does not drop inert nodes, so the first pass already has the article (no second pass).
  const found = pageArticle(page(`<div id="app" inert>${ARTICLE}</div>${BOX}`), URL_);
  assert.ok(found);
  assert.equal(found.title, 'Harbour Lights Stay On');
  assert.match(found.markdown, /keep the lamps lit/);
  assert.doesNotMatch(found.markdown, /Create a free account/);
});

test('a long box without aria-modal does not become the article', () => {
  const long = `<div role="dialog"><p>${SIGNUP} ${SIGNUP}</p></div>`;
  const found = pageArticle(page(`<div aria-hidden="true">${ARTICLE}</div>${long}`), URL_);
  assert.equal(found?.modal, 'unhidden');
  assert.doesNotMatch(found.markdown, /Create a free account/);
  assert.match(found.markdown, /keep the lamps lit/);
});

test('a <dialog> element is removed too', () => {
  const found = pageArticle(page(`<div aria-hidden="true">${ARTICLE}</div><dialog open><p>${SIGNUP} ${SIGNUP}</p></dialog>`), URL_);
  assert.equal(found?.modal, 'unhidden');
  assert.doesNotMatch(found.markdown, /Create a free account/);
});

test('the same page without the box and the hiding is read once, as before', () => {
  const found = pageArticle(page(ARTICLE), URL_);
  assert.ok(found);
  assert.equal(found.modal, undefined);
  assert.equal(found.title, 'Harbour Lights Stay On');
  // The visible modal over a visible article: still one pass, article only.
  const over = pageArticle(page(ARTICLE + BOX), URL_);
  assert.equal(over.modal, undefined);
  assert.equal(over.markdown, found.markdown);
});

test('a normal article with a small hidden menu or a closed dialog is unchanged', () => {
  const plain = pageArticle(page(ARTICLE), URL_);
  const extras = '<nav aria-hidden="true"><a href="/a">Home</a><a href="/b">World</a></nav><dialog><p>Closed box.</p></dialog>';
  const found = pageArticle(page(extras + ARTICLE), URL_);
  assert.equal(found.modal, undefined);
  assert.equal(found.markdown, plain.markdown);
  assert.equal(articleFromHtml(page(extras + ARTICLE), URL_).modal, undefined);
});

test('a page whose only text is the box is not presented as an article', () => {
  const found = pageArticle(page(`<div aria-hidden="true"><p>Menu</p></div><div role="dialog"><p>${SIGNUP}</p></div>`), URL_);
  assert.equal(found, null);
  const modalOnly = pageArticle(page(`<div role="dialog" aria-modal="true"><p>${SIGNUP}</p></div>`), URL_);
  assert.equal(modalOnly, null);
});
