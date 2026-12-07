// Declared paywalls: ONE reading of a page's schema.org paywall markup, shared by the bridge and the extension
// (2026-12-05, worker paywall-wait).
// - The bridge (bridge/reader-markdown.mjs teaserOf) reads it on the HTML it fetched itself or was sent.
// - The extension (extension/lib/browser-jobs.js) injects it into the fetch tab with chrome.scripting.executeScript
//   and holds the copy while the page declares a paywalled part that is not there yet.
//
// Why this file lives in extension/lib: an unpacked extension can load only files inside its own folder. The bridge
// imports it from here, as it already does browser-sites.js and send-core.js. Plain ES module; nothing runs at import.
//
// Why pageAccess is ONE self-contained function: Chrome serialises an injected function's source and runs it inside
// the page, where no import and no module-level name exists. So every helper is defined inside the function body,
// and the body reads only JavaScript built-ins and the document. tests/extension.test.mjs runs its source in a bare
// context to prove it.
//
// The markup (Google Search's "Subscription and paywalled content"): isAccessibleForFree false on the article, and a
// hasPart WebPageElement, also isAccessibleForFree false, whose cssSelector names the paywalled part of the page.
// pageAccess(doc, drop) reads, before Readability changes the document (Readability removes the scripts):
//   notFree    the article (or the page, or a part of either) says isAccessibleForFree false
//   wordCount  the smallest declared wordCount of the article or page (null when none): the conservative choice,
//              as a larger count would call more pages teasers
//   partChars  when the paywalled parts name CSS selectors: how many characters of text the page's elements
//              matching them hold (null when no selector, or none the DOM can read)
//   loading    only in a page (doc null): the document's readyState is still 'loading'. The JSON-LD in <head> may
//              not be parsed yet, so the extension does not copy on this reading.
//   placeholder only in a page (doc null): the article region holds an element whose whole visible text is a
//              loading placeholder (isLoadingPlaceholder). The extension holds the copy until it clears.
// Only nodes that describe this page count: top-level JSON-LD items (and @graph members) of an article or page type,
// their mainEntity, and their hasPart; a JSON-LD block may hold one item or an array of them. A list of related
// articles (an ItemList whose items are paywalled NewsArticles) on a free article's page is not a signal about this
// page. Microdata (itemprop isAccessibleForFree / cssSelector / wordCount) is read the same way.
//
// `drop` (the extension's PAGE_DROP selector): measure each part without the elements the copy will not carry
// (scripts, styles, frames, media), so the count in the page equals the count the bridge then makes on the copy.
// The bridge passes nothing and measures the HTML as it is.

// The paywalled part counts as there from this many characters of text (the bridge's 500-character rule, TINY_ARTICLE
// in bridge/reader-markdown.mjs): under it, the part is missing or (nearly) empty.
export const PART_MIN_CHARS = 500;

// A loading placeholder (2026-12-05, extension 1.0.8): the whole text is "loading", optionally with "..." or "…",
// case-insensitive, after whitespace is collapsed. Used by the fetch-tab wait and by the bridge when it drops a
// leftover block from article markdown. Light Markdown wrappers from the HTML converter (*…*, _…_, **…**, ~~…~~)
// are stripped so an italic placeholder still matches.
export function isLoadingPlaceholder(text) {
  let value = String(text ?? '').replace(/\s+/g, ' ').trim();
  value = value.replace(/^(?:\*{1,2}|_|~~)([\s\S]+?)(?:\*{1,2}|_|~~)$/, '$1').trim();
  return /^loading(?:\.\.\.|…)?$/i.test(value);
}

// Does the page declare a paywalled part that is not in it? (teaserOf's 'part missing', and the extension's wait.)
export function partMissing(access) {
  return !!access?.notFree && Number.isFinite(access.partChars) && access.partChars < PART_MIN_CHARS;
}

export function pageAccess(doc, drop) {
  // In a page the extension passes null: the page's own document is read.
  const page = doc || document;
  const CONTENT_TYPE = /(?:Article|Posting|Page|Report|Reference)$|^(?:CreativeWork|Blog|Book|Chapter|Review|Recipe|Episode)$/;
  const single = text => String(text ?? '').replace(/\s+/g, ' ').trim();
  const typesOf = value => (Array.isArray(value) ? value : [value]).filter(v => typeof v === 'string')
    .map(v => v.trim().replace(/^(?:https?:\/\/schema\.org\/|schema:)/i, ''));
  const isContent = node => typesOf(node?.['@type']).some(type => CONTENT_TYPE.test(type));
  // false, "False", "false", schema.org's Boolean enumeration (https://schema.org/False), in a list or alone.
  const isFalse = value => Array.isArray(value) ? value.some(isFalse) : value === false ||
    (typeof value === 'string' && /^(?:false|(?:https?:\/\/)?schema\.org\/false|schema:false)$/i.test(value.trim()));
  // true / "True" / schema.org True: an article the site declares free (News meter: does not count as used).
  const isTrue = value => Array.isArray(value) ? value.some(isTrue) : value === true ||
    (typeof value === 'string' && /^(?:true|(?:https?:\/\/)?schema\.org\/true|schema:true)$/i.test(value.trim()));
  // A declared word count: a whole number from 1 to 1,000,000 (a number, or a string such as "1,240").
  const declaredWords = value => {
    const number = typeof value === 'number' ? value
      : typeof value === 'string' && /^\s*\d[\d,. ]*\s*$/.test(value) ? Number(value.replace(/[,. ]/g, '')) : NaN;
    return Number.isInteger(number) && number >= 1 && number <= 1_000_000 ? number : null;
  };
  const asList = value => Array.isArray(value) ? value : value && typeof value === 'object' ? [value] : [];
  // A JSON-LD block as data, or null. Some sites wrap it in an HTML comment or CDATA, or put raw line breaks inside
  // strings (invalid JSON): control characters become spaces, which is harmless between tokens.
  const ldData = text => {
    const clean = String(text).replace(/^\s*(?:<!--|\/\/\s*<!\[CDATA\[)/, '').replace(/(?:-->|\/\/\s*\]\]>)\s*$/, '')
      .replace(/[\u0000-\u001f]+/g, ' ');
    try { return JSON.parse(clean); } catch { return null; }
  };

  let notFree = false;
  let free = false;
  const counts = [];
  const selectors = [];
  // A hasPart that is not free (Google's markup: a WebPageElement with the paywalled part's cssSelector).
  const part = piece => {
    if (!piece || typeof piece !== 'object' || !isFalse(piece.isAccessibleForFree)) return;
    notFree = true;
    for (const selector of [piece.cssSelector].flat()) if (typeof selector === 'string') selectors.push(selector);
  };
  const visit = (node, depth) => {
    if (!node || typeof node !== 'object' || depth > 2 || !isContent(node)) return;
    if (isFalse(node.isAccessibleForFree)) notFree = true;
    else if (isTrue(node.isAccessibleForFree)) free = true;
    const words = declaredWords(node.wordCount);
    if (words !== null) counts.push(words);
    for (const piece of asList(node.hasPart)) part(piece);
    for (const entity of asList(node.mainEntity)) visit(entity, depth + 1);
  };
  // JSON-LD: at most 20 blocks of at most 1 MB each (a page has one to five).
  let blocks = 0;
  for (const script of page.querySelectorAll('script')) {
    if (!/^\s*application\/ld\+json\b/i.test(script.getAttribute('type') ?? '')) continue;
    if (++blocks > 20) break;
    const text = script.textContent ?? '';
    if (text.length > 1024 * 1024) continue;
    for (const root of asList(ldData(text))) {
      visit(root, 0);
      for (const member of asList(root?.['@graph'])) visit(member, 0);
    }
  }
  // Microdata: the property's item is the nearest itemscope element around it; an item that is itself a page's
  // hasPart counts when its own item is an article or page. A property outside every item is about the page.
  const itemType = item => item?.getAttribute('itemtype')?.split(/\s+/).map(type => type.replace(/^.*\//, '')) ?? [];
  const contentItem = item => itemType(item).some(type => CONTENT_TYPE.test(type));
  // The item a property belongs to: the nearest itemscope element around it (an element that is itself an item
  // and a property belongs to the item around it).
  const ownerOf = element => (element.hasAttribute('itemscope') ? element.parentElement?.closest('[itemscope]') : element.closest('[itemscope]')) ?? null;
  const aboutPage = owner => !owner || contentItem(owner) ||
    (/(?:^|\s)hasPart(?:\s|$)/.test(owner.getAttribute('itemprop') ?? '') && contentItem(ownerOf(owner)));
  const value = element => element.getAttribute('content') ?? element.textContent ?? '';
  for (const element of page.querySelectorAll('[itemprop~="isAccessibleForFree"]')) {
    const owner = ownerOf(element);
    if (!aboutPage(owner)) continue;
    if (isFalse(value(element))) {
      notFree = true;
      if (owner) for (const selector of owner.querySelectorAll('[itemprop~="cssSelector"]')) selectors.push(value(selector));
    } else if (isTrue(value(element))) free = true;
  }
  for (const element of page.querySelectorAll('[itemprop~="wordCount"]')) {
    const words = declaredWords(value(element));
    if (words !== null && aboutPage(ownerOf(element))) counts.push(words);
  }

  // The characters of text in the elements that the paywalled parts' selectors match (an element inside another
  // match counted once). Null when there is no selector, or none that the DOM can read (an invalid selector).
  const partText = () => {
    const usable = [...new Set(selectors.map(s => String(s).trim()).filter(s => s && s.length <= 300))].slice(0, 5);
    let read = false;
    const matched = new Set();
    for (const selector of usable) {
      try {
        for (const element of page.querySelectorAll(selector)) matched.add(element);
        read = true;
      } catch { /* a selector this DOM cannot parse: no measure from it */ }
    }
    if (!read) return null;
    let chars = 0;
    for (const element of matched) {
      let inner = false;
      for (let up = element.parentElement; up && !inner; up = up.parentElement) inner = matched.has(up);
      if (inner) continue;
      // A copy of the part without what the page copy drops; the live part stays untouched.
      let measured = element;
      if (typeof drop === 'string' && drop) {
        measured = element.cloneNode(true);
        for (const extra of measured.querySelectorAll(drop)) extra.remove();
      }
      chars += single(measured.textContent).length;
    }
    return chars;
  };

  // free: the article declares isAccessibleForFree true and does not also declare false (a not-free signal wins).
  const result = { notFree, free: free && !notFree, wordCount: counts.length ? Math.min(...counts) : null, partChars: notFree ? partText() : null };
  if (!doc) {
    result.loading = page.readyState === 'loading';
    // Same region the readiness check reads (send-core.js copyPage): article / [role=article] /
    // [itemprop~=articleBody], else main. True when a rendered element's whole visible text is a loading
    // placeholder. Hidden leftovers (display:none, zero-size) must not hold the copy; the bridge's markdown
    // drop still removes them if they reach the HTML.
    const region = page.querySelector('article, [role="article"], [itemprop~="articleBody"]') || page.querySelector('main');
    let placeholder = false;
    if (region) {
      const match = text => /^loading(?:\.\.\.|…)?$/i.test(single(text));
      const rendered = element => {
        if (element.checkVisibility?.() === false) return false;
        try {
          if (typeof element.getClientRects === 'function' && element.getClientRects().length === 0) return false;
        } catch { /* linkedom / odd hosts: treat as rendered */ }
        return true;
      };
      for (const element of region.querySelectorAll('*')) {
        // Cheap gate: a placeholder is at most "Loading..." (11 chars). Skip before reading innerText, which
        // walks descendants and is expensive when pageAccess runs every 250 ms.
        const raw = String(element.textContent ?? '').replace(/\s+/g, ' ').trim();
        if (raw.length === 0 || raw.length > 16) continue;
        if (!rendered(element)) continue;
        if (match(element.innerText ?? raw)) { placeholder = true; break; }
      }
    }
    result.placeholder = placeholder;
  }
  return result;
}
