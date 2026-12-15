import assert from 'node:assert/strict';

// Runs against the real phone page in the simulator's 360 px WebView. A native
// picker cannot be operated through the WebView's CDP, so dispatch its change event.
export async function checkHudPickerScroll(evaluate) {
  const measurements = await evaluate(`(${measure})()`);
  for (const { name, before, after, value } of measurements) {
    assert.equal(after.value, value, name + ' applied');
    assert.equal(after.focused, true, name + ' retains focus');
    for (const key of ['x', 'y', 'scroll', 'hudTop', 'previewHeight']) {
      assert.ok(Math.abs(before[key] - after[key]) <= 1,
        `${name} ${key}: ${before[key]} → ${after[key]}`);
    }
  }
  return measurements;
}

async function measure() {
  const get = selector => document.querySelector(selector);
  if (!get('#demo-mode').checked || get('#page-settings').hidden) throw new Error('Open Settings in Demo first');
  const fold = get('#set-hud-toggle');
  const wasOpen = fold.getAttribute('aria-expanded') === 'true';
  const advanced = get('#hud-slots').closest('details');
  const advancedWasOpen = advanced?.open;
  const savedScroll = scrollY;
  const style = '#hud-style select:has(option[value="vector-ledger"])';
  const originalStyle = get(style)?.value;
  const settle = () => new Promise(resolve => setTimeout(resolve, 300));
  const measurements = [];
  const geometry = select => {
    const { x, y } = select.getBoundingClientRect();
    return { x, y, scroll: scrollY, value: select.value, focused: document.activeElement === select,
      hudTop: get('#hud-card').getBoundingClientRect().top + scrollY,
      previewHeight: get('#glasses-preview-card').getBoundingClientRect().height };
  };
  async function change(selector, value) {
    const select = get(selector);
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await settle();
  }
  async function check(name, selector, choice) {
    const select = get(selector);
    if (!select) throw new Error('Missing HUD control: ' + selector);
    const original = select.value;
    const value = [...select.options].find(option =>
      option.value !== original && !option.disabled && choice(option.value))?.value;
    if (value === undefined) throw new Error('No distinct HUD choice for ' + name);
    select.scrollIntoView({ block: 'center' });
    select.focus({ preventScroll: true });
    await settle();
    const before = geometry(select);
    try {
      await change(selector, value);
      measurements.push({ name, value, before, after: geometry(get(selector)) });
    } finally {
      await change(selector, original);
    }
  }
  if (!wasOpen) fold.click();
  if (advanced) advanced.open = true;
  try {
    await document.fonts.ready;
    if (originalStyle) {
      await change(style, 'vector-ledger');
      if (get(`${style} option[value="prism-chassis"]`)) {
        await check('HUD style with added perspective picker', style, value => value === 'prism-chassis');
      }
    }
    const index = '#hud-slots [data-slot="spx"] select + select';
    const otherIndex = get(index).value === 'TSX' ? 'SPX' : 'TSX';
    await check('Index with a different-length summary', index, value => value === otherIndex);
    const prism = get(`${style} option[value="prism-chassis"]`);
    if (prism) {
      await change(style, 'prism-chassis');
      await check('Text perspective', '#hud-style select:has(option[value="subtle"])', () => true);
    }
    await check('Slot field with added or removed exchange picker', '#hud-slots [data-slot="time"] select',
      value => ['market.open', 'time.clock'].includes(value));
    await check('Exchange', `#hud-slots [data-slot="${prism ? 'mkt' : 'nyse'}"] select + select`, () => true);
    await check('Ticker entering custom symbol mode', `#hud-slots [data-slot="${prism ? 'tk1' : 'nvda'}"] select + select`, value => value === '*type*');
    await check('Weather unit', '#hud-slots .hud-weather select', () => true);
  } finally {
    if (originalStyle) await change(style, originalStyle);
    if (advanced) advanced.open = advancedWasOpen;
    if (!wasOpen) fold.click();
    scrollTo(0, savedScroll);
  }
  return measurements;
}
