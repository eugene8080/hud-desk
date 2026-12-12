// HUD Desk website: rotating glasses screens, module tabs, copy buttons, and click-to-load tour
// video. No libraries. No network calls of its own; the tour iframe is created only after the
// visitor presses play (embed URL comes from a data attribute on the page, not from this file).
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
        // The clipboard API needs a secure context (https or localhost), which GitHub Pages is.
        await navigator.clipboard.writeText(text);
        ok = true;
      } catch {
        // Fallback: select the text so the visitor can press Ctrl+C or Cmd+C.
        const range = document.createRange();
        range.selectNodeContents(target);
        const selection = window.getSelection();
        if (selection) { selection.removeAllRanges(); selection.addRange(range); }
      }
      const old = btn.textContent;
      btn.textContent = ok ? 'Copied' : 'Selected';
      window.setTimeout(() => { btn.textContent = old; }, 1600);
    });
  }

  /**
   * Keep the scanlines sharp: the pitch (3 CSS px) and the dark row (1 CSS px) are rounded to whole device
   * pixels. At 2.25x a 3 px pitch is 6.75 device pixels, which the browser would smear across rows; 7 and 2
   * device pixels draw clean lines. Runs again when the ratio changes (browser zoom, another screen).
   */
  function crispScanlines() {
    const dpr = window.devicePixelRatio || 1;
    const pitch = Math.max(3, Math.round(3 * dpr)) / dpr;
    const dark = Math.max(1, Math.round(dpr)) / dpr;
    const root = document.documentElement.style;
    root.setProperty('--scan-pitch', `${pitch}px`);
    root.setProperty('--scan-dark', `${dark}px`);
    // A media query on the current ratio fires once when it stops matching; listen again after that.
    window.matchMedia(`(resolution: ${dpr}dppx)`).addEventListener('change', crispScanlines, { once: true });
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
      // The heading starts with an aria-hidden '>' prompt; the tab shows only the words.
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
        iframe.title = 'HUD Desk 4-minute tour';
        iframe.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture; fullscreen');
        root.replaceChildren(iframe);
      };
      poster.addEventListener('click', load);
    });
  }

  function init() {
    crispScanlines();
    setupTabs();
    setupVideoEmbeds();
    document.querySelectorAll('[data-rotator]').forEach(el => setupRotator(/** @type {HTMLElement} */ (el)));
    document.querySelectorAll('button.copy[data-copy]').forEach(el => setupCopy(/** @type {HTMLButtonElement} */ (el)));
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
