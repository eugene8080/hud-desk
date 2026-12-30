// HUD Desk website: rotating glasses screens, module tabs, copy buttons, the colour-theme switcher and
// click-to-load videos. No libraries. No network calls of its own; a video iframe is created only after the
// visitor presses play on it (embed URL comes from a data attribute on the page, not from this file).
//
// A rotator is a [data-rotator] element holding .slide children and an empty .rotator-controls
// box. Without this script every slide stays visible (stacked); with it one slide shows at a time
// and the controls appear. data-autoplay="<ms>" advances on its own, with a Pause button
// (WCAG 2.2.2: moving content that starts on its own must be possible to pause).
'use strict';

(() => {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /** @param {HTMLElement} root */
  function setupRotator(root) {
    const slides = Array.from(root.querySelectorAll('.slide'));
    const controls = root.querySelector('.rotator-controls');
    if (slides.length === 0) return;
    if (slides.length === 1 || !controls) {
      slides[0].classList.add('is-active');
      return;
    }

    const label = root.getAttribute('aria-label') || 'screens';
    const delay = Number.parseInt(root.dataset.autoplay || '', 10);
    const canAutoplay = Number.isFinite(delay) && delay >= 2000;
    const slidesBox = root.querySelector('.slides');

    let index = 0;
    let timer = 0;
    // userPaused: the visitor pressed Pause (or asked the system for reduced motion).
    // hoverHold: the pointer or keyboard focus is inside the rotator; resume when it leaves.
    let userPaused = canAutoplay ? reduceMotion.matches : true;
    let hoverHold = false;

    const button = (className, text, ariaLabel) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = className;
      b.textContent = text;
      if (ariaLabel) b.setAttribute('aria-label', ariaLabel);
      return b;
    };

    const prev = button('prev', '<', `Previous ${label.toLowerCase()}`);
    const next = button('next', '>', `Next ${label.toLowerCase()}`);
    const dotsBox = document.createElement('div');
    dotsBox.className = 'dots';
    const dots = slides.map((slide, i) => {
      const cap = slide.querySelector('.slide-cap');
      const text = cap ? cap.textContent.replace(/\s+/g, ' ').trim() : `Screen ${i + 1}`;
      const dot = button('dot', '', `Show screen ${i + 1} of ${slides.length}: ${text}`);
      dot.addEventListener('click', () => { show(i); restart(); });
      dotsBox.append(dot);
      return dot;
    });
    controls.append(prev, dotsBox, next);

    let play = null;
    if (canAutoplay) {
      play = button('play', '', '');
      controls.append(play);
      play.addEventListener('click', () => {
        userPaused = !userPaused;
        syncPlay();
        restart();
      });
    }

    function syncPlay() {
      if (!play) return;
      play.textContent = userPaused ? 'Play' : 'Pause';
      play.setAttribute('aria-label', userPaused ? `Play ${label.toLowerCase()}` : `Pause ${label.toLowerCase()}`);
      // Announce slide changes to screen readers only while the rotator stands still; announcing
      // every automatic change would interrupt them (WAI-ARIA carousel pattern).
      if (slidesBox) slidesBox.setAttribute('aria-live', userPaused ? 'polite' : 'off');
    }

    function show(i) {
      index = (i + slides.length) % slides.length;
      slides.forEach((slide, k) => {
        const active = k === index;
        slide.classList.toggle('is-active', active);
        slide.setAttribute('aria-hidden', active ? 'false' : 'true');
      });
      dots.forEach((dot, k) => dot.setAttribute('aria-current', k === index ? 'true' : 'false'));
    }

    function stop() {
      window.clearTimeout(timer);
      timer = 0;
    }

    // One pending timeout at most: every change of state calls restart(), which clears the old one.
    function restart() {
      stop();
      if (!canAutoplay || userPaused || hoverHold || document.hidden) return;
      timer = window.setTimeout(() => { show(index + 1); restart(); }, delay);
    }

    prev.addEventListener('click', () => { show(index - 1); restart(); });
    next.addEventListener('click', () => { show(index + 1); restart(); });

    root.addEventListener('keydown', event => {
      if (event.key === 'ArrowLeft') { show(index - 1); restart(); event.preventDefault(); }
      if (event.key === 'ArrowRight') { show(index + 1); restart(); event.preventDefault(); }
    });

    if (canAutoplay) {
      root.addEventListener('pointerenter', () => { hoverHold = true; restart(); });
      root.addEventListener('pointerleave', () => { hoverHold = false; restart(); });
      root.addEventListener('focusin', () => { hoverHold = true; restart(); });
      root.addEventListener('focusout', event => {
        if (!root.contains(/** @type {Node|null} */ (event.relatedTarget))) {
          hoverHold = false;
          restart();
        }
      });
      document.addEventListener('visibilitychange', restart);
      reduceMotion.addEventListener('change', () => {
        if (reduceMotion.matches) userPaused = true;
        syncPlay();
        restart();
      });
    }

    show(0);
    syncPlay();
    restart();
  }

  /** Copy the text of the element named by data-copy (an id) to the clipboard. */
  function setupCopy(btn) {
    const target = document.getElementById(btn.dataset.copy || '');
    if (!target) { btn.remove(); return; }
    btn.addEventListener('click', async () => {
      const text = target.textContent || '';
      let ok = false;
      try {
        // The clipboard API needs a secure context (https or localhost), which GitHub Pages is. It is called
        // first in the click handler, with no await before it, so phone browsers count it as the user's gesture.
        await navigator.clipboard.writeText(text);
        ok = true;
      } catch {
        // Older phone browsers: copy from a temporary off-screen textarea with execCommand (still the same tap).
        const scratch = document.createElement('textarea');
        scratch.value = text;
        scratch.setAttribute('readonly', '');
        scratch.style.position = 'fixed';
        scratch.style.top = '-1000px';
        document.body.appendChild(scratch);
        scratch.select();
        scratch.setSelectionRange(0, text.length);
        try { ok = document.execCommand('copy'); } catch { ok = false; }
        scratch.remove();
        if (!ok && !target.hidden) {
          // Last fallback: select the visible text so the visitor can press Ctrl+C or Cmd+C.
          const range = document.createRange();
          range.selectNodeContents(target);
          const selection = window.getSelection();
          if (selection) { selection.removeAllRanges(); selection.addRange(range); }
        }
      }
      const old = btn.textContent;
      btn.textContent = ok ? 'Copied' : target.hidden ? 'Copy failed' : 'Selected';
      window.setTimeout(() => { btn.textContent = old; }, 1600);
    });
  }

  /**
   * Site colours: the footer (and the home page hero) offer the app's colour themes as a segmented control.
   * The choice is html[data-site-theme] and stays in this browser's localStorage (no cookie, nothing sent);
   * Auto removes it, so the page follows the system (Tokyo Night dark, Light light). The inline script in <head>
   * applies a saved choice before the first paint. Without JavaScript the control stays hidden.
   */
  const THEME_KEY = 'huddesk-site-theme';
  function setupThemes() {
    const groups = Array.from(document.querySelectorAll('[data-theme-switch]'));
    if (groups.length === 0) return;
    const html = document.documentElement;
    const sync = () => {
      const current = html.getAttribute('data-site-theme') || '';
      document.querySelectorAll('[data-theme-choice]').forEach(btn => {
        btn.setAttribute('aria-pressed', btn.getAttribute('data-theme-choice') === current ? 'true' : 'false');
      });
    };
    const choose = id => {
      if (id) html.setAttribute('data-site-theme', id);
      else html.removeAttribute('data-site-theme');
      try {
        if (id) window.localStorage.setItem(THEME_KEY, id);
        else window.localStorage.removeItem(THEME_KEY);
      } catch {
        // Storage can be off (private mode, blocked): the choice then lasts for this page only.
      }
      sync();
    };
    groups.forEach(group => {
      group.hidden = false;
      group.querySelectorAll('[data-theme-choice]').forEach(btn => {
        btn.addEventListener('click', () => choose(btn.getAttribute('data-theme-choice') || ''));
      });
    });
    sync();
  }

  // Module tabs: Markets, Reader, Coding, Email, Messaging, AI Chat and Set up, one panel at a time. The tab list is built here, so
  // without JavaScript there are no tabs and every panel stays open, in reading order. WAI-ARIA tabs pattern: role=tablist,
  // roving tabindex, Left/Right/Home/End move and select, and the URL hash (#reader, #coding ...) opens a tab.
  function setupTabs() {
    const host = document.querySelector('[data-tablist-host]');
    const panels = Array.from(document.querySelectorAll('[data-tab-panel]'));
    if (!host || panels.length < 2) return;
    const list = document.createElement('div');
    list.className = 'tablist';
    list.setAttribute('role', 'tablist');
    list.setAttribute('aria-label', 'Modules and set up');
    const tabs = panels.map((panel) => {
      const title = panel.querySelector('h2');
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = 'tab';
      tab.id = `tab-${panel.id}`;
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-controls', panel.id);
      tab.textContent = (title ? title.textContent : panel.id).replace(/^\s*>\s*/, '').replace(/\s+/g, ' ').trim();
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-labelledby', tab.id);
      list.append(tab);
      return tab;
    });
    host.append(list);
    host.closest('.module-tabs').classList.add('is-tabbed');

    const select = (index, focus) => {
      tabs.forEach((tab, i) => {
        const on = i === index;
        tab.setAttribute('aria-selected', on ? 'true' : 'false');
        tab.tabIndex = on ? 0 : -1;
        panels[i].hidden = !on;
      });
      if (focus) tabs[index].focus();
    };
    const fromHash = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      const index = panels.findIndex(panel => panel.id === id);
      return index;
    };
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => {
        select(i, false);
        // replaceState keeps the Back button for real navigation; the hash still names the tab for a shared link.
        history.replaceState(null, '', `#${panels[i].id}`);
      });
      tab.addEventListener('keydown', (event) => {
        const last = tabs.length - 1;
        const target = event.key === 'ArrowRight' ? (i === last ? 0 : i + 1)
          : event.key === 'ArrowLeft' ? (i === 0 ? last : i - 1)
          : event.key === 'Home' ? 0 : event.key === 'End' ? last : -1;
        if (target < 0) return;
        event.preventDefault();
        select(target, true);
        history.replaceState(null, '', `#${panels[target].id}`);
      });
    });
    select(Math.max(0, fromHash()), false);
    // A link such as <a href="#coding"> (the module list, the top menu) opens that tab and scrolls to it.
    window.addEventListener('hashchange', () => {
      const index = fromHash();
      if (index < 0) return;
      select(index, false);
      panels[index].scrollIntoView();
    });
    if (fromHash() >= 0) requestAnimationFrame(() => panels[fromHash()].scrollIntoView());
  }

  /**
   * Click-to-load YouTube: the poster stays a plain watch link without this script. With it, the
   * first activation replaces the poster with a youtube-nocookie iframe (URL from data-embed-src).
   * No request to YouTube or Google until then.
   */
  function setupVideoEmbeds() {
    document.querySelectorAll('[data-youtube-embed]').forEach(root => {
      const poster = root.querySelector('a.video-poster');
      const embedSrc = root.dataset.embedSrc || '';
      if (!poster || !embedSrc) return;
      const load = (event) => {
        event.preventDefault();
        poster.removeEventListener('click', load);
        const iframe = document.createElement('iframe');
        const joiner = embedSrc.includes('?') ? '&' : '?';
        iframe.src = `${embedSrc}${joiner}autoplay=1`;
        iframe.title = root.dataset.title || 'HUD Desk video';
        iframe.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture; fullscreen');
        root.replaceChildren(iframe);
      };
      poster.addEventListener('click', load);
    });
  }

  function init() {
    setupThemes();
    setupTabs();
    setupVideoEmbeds();
    document.querySelectorAll('[data-rotator]').forEach(el => setupRotator(/** @type {HTMLElement} */ (el)));
    document.querySelectorAll('button.copy[data-copy]').forEach(el => setupCopy(/** @type {HTMLButtonElement} */ (el)));
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
