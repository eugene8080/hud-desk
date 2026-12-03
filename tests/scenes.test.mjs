import test from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { checkScenes } from '../scripts/check-scenes.mjs';

async function temporaryScenes(t) {
  const directory = await mkdtemp(join(tmpdir(), 'hud-desk-scenes-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

test('the checker measures raster scenes after the centered 2:1 cover crop and writes their scrims', async t => {
  const directory = await temporaryScenes(t);
  const make = background => sharp({ create: { width: 1152, height: 576, channels: 3, background } });
  const center = await make('#202020').png().toBuffer();
  const square = await sharp({ create: { width: 1152, height: 1152, channels: 3, background: '#fff' } })
    .composite([{ input: center, gravity: 'center' }]).png().toBuffer();
  await Promise.all([
    sharp(center).webp().toFile(join(directory, 'office.webp')),
    make('#fff').jpeg().toFile(join(directory, 'cafe.jpeg')),
    sharp(square).toFile(join(directory, 'street.png')),
    make('#fff').png().toFile(join(directory, 'plain.png')),
  ]);
  const info = [], warnings = [];
  const generated = await checkScenes(directory, { info: msg => info.push(msg), warn: msg => warnings.push(msg) });
  assert.equal(generated.office.scrim, 0, 'dark image');
  // A white pixel stays at sRGB 97 or lower when rounded to a display byte.
  assert.equal(generated.cafe.scrim, 0.62);
  assert.equal(generated.street.scrim, 0, 'the bright top and bottom are cropped away');
  assert.deepEqual(generated.plain, { file: 'plain.png', scrim: generated.cafe.scrim });
  assert.match(info[0], /^office\.webp: 1152 × 576 px, 2:1, \d+ bytes, WEBP, scrim 0\.000$/);
  assert.match(info[1], /JPEG/);
  assert.deepEqual(warnings, ['street.png: aspect is not 2:1. The preview crops it to fill.']);
  assert.deepEqual(JSON.parse(await readFile(join(directory, 'scrims.json'), 'utf8')), generated);
});

test('the shipped manifest matches the scene files and the gradient fallback', async t => {
  const directory = await temporaryScenes(t);
  const source = new URL('../app/src/scenes/', import.meta.url);
  await cp(source, directory, { recursive: true });
  const shipped = JSON.parse(await readFile(new URL('scrims.json', source), 'utf8'));
  const measured = await checkScenes(directory, { info() {}, warn() {} });
  assert.deepEqual(measured, shipped);
  for (const scene of ['office', 'cafe', 'street']) {
    assert.ok(shipped[scene].file);
    assert.ok(shipped[scene].scrim >= 0 && shipped[scene].scrim <= 1);
  }
  if (!shipped.plain.file) assert.equal(shipped.plain.scrim, 0);
});
