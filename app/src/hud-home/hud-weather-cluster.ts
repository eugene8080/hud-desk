import type { HudWeather } from './hud-data';
import type { WeatherClusterArea } from './hud-catalog';
import type { HudContext, HudReport, HudSlot } from './hud-pure.mjs';
import type { HudFontSpec, HudStyleFrame } from './styles/types';

// Seven-pixel icons use integer coordinates in Day, Night and the dimming mask.
const ICONS = {
  sun: ['#..#..#', '.#...#.', '..###..', '#.#.#.#', '..###..', '.#...#.', '#..#..#'],
  moon: ['...##..', '..##...', '.##....', '.##....', '.##...#', '..####.', '...##..'],
  partly: ['#.#....', '.##....', '#.##...', '...###.', '..#...#', '.#....#', '..####.'],
  cloud: ['.......', '...##..', '..#..#.', '.#....#', '#.....#', '.#####.', '.......'],
  fog: ['.......', '.#####.', '.......', '#####..', '.......', '..#####', '.......'],
  drizzle: ['...##..', '..#..#.', '.#....#', '..####.', '.......', '..#.#..', '.......'],
  rain: ['...##..', '..#..#.', '.#....#', '..####.', '..#..#.', '.#..#..', '.......'],
  snow: ['...#...', '.#.#.#.', '..###..', '#######', '..###..', '.#.#.#.', '...#...'],
  storm: ['..###..', '.#...#.', '..###..', '...##..', '..###..', '...#...', '..#....'],
  drop: ['..#..', '.###.', '##.##', '#...#', '.###.'],
  umbrella: ['..#..', '.###.', '#####', '..#..', '.##..'],
};
type Icon = keyof typeof ICONS;
const PERCENT_GLYPHS: Record<string, string[]> = {
  '0': ['###', '#.#', '#.#', '#.#', '###'], '1': ['.#.', '##.', '.#.', '.#.', '###'],
  '2': ['###', '..#', '###', '#..', '###'], '3': ['###', '..#', '.##', '..#', '###'],
  '4': ['#.#', '#.#', '###', '..#', '..#'], '5': ['###', '#..', '###', '..#', '###'],
  '6': ['###', '#..', '###', '#.#', '###'], '7': ['###', '..#', '.#.', '.#.', '.#.'],
  '8': ['###', '#.#', '###', '#.#', '###'], '9': ['###', '#.#', '###', '..#', '###'],
  '%': ['##..#', '##.#.', '..#..', '.#.##', '#..##'],
};

function skyIcon(weather: HudWeather, night: boolean): Icon | undefined {
  if (weather.code === 2) return 'partly';
  if (weather.code !== undefined && weather.code >= 51 && weather.code <= 57) return 'drizzle';
  if (weather.cond === 'sun' && !(weather.isDay ?? !night)) return 'moon';
  return weather.cond;
}

export function drawWeatherCluster(ctx: HudContext, frame: HudStyleFrame, report: HudReport, slot: HudSlot,
  [x0, y0, x1, y1]: WeatherClusterArea, night: boolean) {
  const width = 52, height = 17;
  const x = Math.round((x0 + x1 - width) / 2), y = Math.round((y0 + y1 - height) / 2);
  const weather = (frame.data.weather ?? {}) as HudWeather;
  const resolved = frame.resolve(slot);
  const k = frame.textScale ?? 1;
  const main: HudFontSpec = { id: 'blexmono', cap: 6.5 * k };
  const smallHeight = Math.round(5 * k);
  const extraSpacing = frame.textSize === 'larger' ? 2 : frame.textSize === 'large' ? 1 : 0;
  const glyphAdvance = (ch: string) => PERCENT_GLYPHS[ch][0].length + 1 + extraSpacing;
  const bright = resolved.text === '--' ? slot.brightness : 15;
  const secondary = Math.min(12, bright);
  const temp = frame.hud.resolveField('weather.temp', {}, frame.data);
  const icon = skyIcon(weather, night);

  if (slot.style === 'box') {
    ctx.strokeStyle = frame.ink(6);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x0 + 4.5, y0 + 0.5);
    ctx.lineTo(x1 - 0.5, y0 + 0.5);
    ctx.lineTo(x1 - 0.5, y1 - 4.5);
    ctx.lineTo(x1 - 4.5, y1 - 0.5);
    ctx.lineTo(x0 + 0.5, y1 - 0.5);
    ctx.lineTo(x0 + 0.5, y0 + 4.5);
    ctx.closePath();
    ctx.stroke();
  }

  const drawPixels = (rows: readonly string[], left: number, top: number, level: number, pixelHeight = rows.length) => {
    ctx.fillStyle = frame.ink(level);
    for (let dy = 0; dy < pixelHeight; dy++) {
      const row = rows[Math.round(dy * (rows.length - 1) / (pixelHeight - 1))];
      for (let dx = 0; dx < row.length; dx++) if (row[dx] === '#') ctx.fillRect(left + dx, top + dy, 1, 1);
    }
  };
  const drawText = (value: string, left: number, base: number, font: HudFontSpec, level: number) => {
    left = Math.round(left);
    ctx.fillStyle = frame.ink(level);
    ctx.font = frame.css(font);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(value, left, base);
    report.texts.push({ slot: slot.id, text: value, x0: left, y0: base - font.cap, x1: left + frame.measure(value, font), y1: base, clipped: false });
  };

  const topWidth = frame.measure(temp.text, main) + (icon ? 10 : 0);
  const topLeft = x + Math.floor((width - topWidth) / 2);
  if (icon) drawPixels(ICONS[icon], topLeft, y + 1, bright);
  drawText(temp.text, topLeft + (icon ? 10 : 0), y + 9, main, bright);

  const measures = [
    { field: 'weather.humidity', icon: 'drop' },
    { field: 'weather.rain', icon: 'umbrella' },
  ] as const;
  const items = measures.flatMap(item => {
    const value = frame.hud.resolveField(item.field, {}, frame.data);
    if (value.value === null) return [];
    const text = `${Math.max(0, Math.min(100, Math.round(value.value)))}%`;
    return [{ ...item, text, width: 5 + [...text].reduce((sum, ch) => sum + glyphAdvance(ch), 0) - extraSpacing }];
  });
  const totalWidth = () => items.reduce((sum, item) => sum + item.width, 0) + (items.length > 1 ? 4 : 0);
  while (totalWidth() > width) items.pop();
  let pen = x + Math.floor((width - totalWidth()) / 2);
  for (const item of items) {
    drawPixels(ICONS[item.icon], pen, y + 11, secondary);
    const top = y + 17 - smallHeight;
    let glyphX = pen + 6;
    for (const ch of item.text) {
      drawPixels(PERCENT_GLYPHS[ch], glyphX, top, secondary, smallHeight);
      glyphX += glyphAdvance(ch);
    }
    report.texts.push({ slot: slot.id, text: item.text, x0: pen + 6, y0: top, x1: pen + item.width, y1: y + 17, clipped: false });
    pen += item.width + 4;
  }
  report.slots.push({ id: slot.id, kind: slot.kind, box: [x0, y0, x1, y1] });
}
