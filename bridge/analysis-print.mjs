import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import WebSocket from 'ws';
import { analysisHtml, paginateAnalysis } from './analysis-layout.mjs';
import { MarketsError } from './markets.mjs';

export const PRINT_ATTACHMENT_LIMIT = 9 * 1024 * 1024;
export const analysisBrowser = () => [
  process.env.CHROME_PATH,
  join(process.env.ProgramFiles || 'C:/Program Files', 'Google/Chrome/Application/chrome.exe'),
  join(process.env['ProgramFiles(x86)'] || 'C:/Program Files (x86)', 'Microsoft/Edge/Application/msedge.exe'),
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/chromium', '/usr/bin/google-chrome', '/usr/bin/microsoft-edge',
].find(path => path && existsSync(path));

async function connect(profile, child) {
  for (let attempt = 0; attempt < 200 && child.exitCode === null && !child.killed; attempt++) {
    let port;
    try { [port] = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split(/\r?\n/); } catch { /* Chrome is starting. */ }
    if (/^\d{1,5}$/.test(port ?? '')) {
      const reply = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(3000) });
      const target = (await reply.json()).find(tab => tab.type === 'page');
      const url = new URL(target.webSocketDebuggerUrl);
      if (url.hostname !== '127.0.0.1' || url.port !== port) break;
      const socket = new WebSocket(url, { handshakeTimeout: 3000, maxPayload: 32 * 1024 * 1024 });
      await new Promise((resolve, reject) => { socket.once('open', resolve); socket.once('error', reject); });
      return socket;
    }
    await delay(50);
  }
  throw new Error('renderer did not start');
}

function commands(socket) {
  const pending = new Map();
  let nextId = 0;
  const closed = () => {
    for (const finish of pending.values()) finish(null, new Error('renderer closed'));
  };
  socket.on('error', closed);
  socket.on('close', closed);
  socket.on('message', bytes => {
    const { id, result, error } = JSON.parse(bytes);
    if (id) pending.get(id)?.(result, error && new Error('renderer rejected command'));
  });
  return (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++nextId;
    const timer = setTimeout(() => finish(null, new Error('renderer timed out')), 15000);
    function finish(result, error) {
      clearTimeout(timer);
      pending.delete(id);
      if (error) reject(error);
      else resolve(result);
    }
    pending.set(id, finish);
    socket.send(JSON.stringify({ id, method, params }), error => { if (error) finish(null, error); });
  });
}

let busy = false;
export async function printAnalysis(layout, format) {
  const browser = analysisBrowser();
  if (!browser) throw new MarketsError('analysis-no-browser', 503);
  if (busy) throw new MarketsError('analysis-print-busy', 503);
  busy = true;
  let profile, child, socket;
  try {
    profile = await mkdtemp(join(tmpdir(), 'hud-analysis-'));
    // A disposable offline profile, with no access to the user's browser session.
    child = spawn(browser, ['--headless', '--no-first-run', '--no-default-browser-check', '--disable-extensions',
      '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-crash-reporter',
      '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=<-loopback>', '--host-resolver-rules=MAP * ~NOTFOUND',
      '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'],
    { windowsHide: true, stdio: 'ignore' });
    child.on('error', () => { child.kill(); });
    socket = await connect(profile, child);
    const send = commands(socket);
    await send('Network.enable');
    await send('Network.setBlockedURLs', { urls: ['*'] });
    await send('Emulation.setDeviceMetricsOverride', { width: 794, height: 1123, mobile: false, deviceScaleFactor: 2 });
    const { frameTree } = await send('Page.getFrameTree');
    await send('Page.setDocumentContent', { frameId: frameTree.frame.id, html: analysisHtml(layout) });
    const measured = await send('Runtime.evaluate', {
      expression: `(${paginateAnalysis.toString()})()`, returnByValue: true,
    });
    const pages = measured.result.value;
    if (!pages?.length) throw new Error('analysis pagination failed');
    if (format === 'pdf') {
      const { data } = await send('Page.printToPDF', { preferCSSPageSize: true, printBackground: true, displayHeaderFooter: false });
      const bytes = Buffer.from(data, 'base64');
      if (bytes.length > PRINT_ATTACHMENT_LIMIT) throw new MarketsError('analysis-size', 413);
      return [bytes];
    }
    if (format === 'image-sheet') {
      // Beeper accepts one attachment. Preserve the A4 page boundaries in a single PNG, using
      // additional columns for long reports so the capture stays within Chromium's texture bounds.
      const { result } = await send('Runtime.evaluate', { returnByValue: true, expression: `(() => {
        const sheets = Array.from(document.querySelectorAll('.sheet'));
        const columns = Math.ceil(sheets.length / 6);
        document.body.style.display = 'grid';
        document.body.style.gridTemplateColumns = 'repeat(' + columns + ', 210mm)';
        const { width, height } = sheets[0].getBoundingClientRect();
        return { x: 0, y: 0, width: width * columns, height: height * Math.ceil(sheets.length / columns) };
      })()` });
      const clip = result.value;
      const capture = async scale => {
        const { data } = await send('Page.captureScreenshot', {
          format: 'png', clip: { ...clip, scale }, captureBeyondViewport: true,
        });
        return Buffer.from(data, 'base64');
      };
      let bytes = await capture(pages.length <= 6 ? 1 : 0.5);
      if (bytes.length > PRINT_ATTACHMENT_LIMIT && pages.length <= 6) bytes = await capture(0.5);
      if (bytes.length > PRINT_ATTACHMENT_LIMIT) throw new MarketsError('analysis-size', 413);
      return [bytes];
    }
    const images = [];
    let size = 0;
    for (const clip of pages) {
      const { data } = await send('Page.captureScreenshot', { format: 'png', clip: { ...clip, scale: 1 }, captureBeyondViewport: true });
      const bytes = Buffer.from(data, 'base64');
      size += bytes.length;
      if (size > PRINT_ATTACHMENT_LIMIT) throw new MarketsError('analysis-size', 413);
      images.push(bytes);
    }
    return images;
  } catch (error) {
    if (error instanceof MarketsError) throw error;
    throw new MarketsError('analysis-render-failed', 502);
  } finally {
    busy = false;
    if (child && child.exitCode === null) {
      const exited = new Promise(resolve => child.once('exit', resolve));
      if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ id: -1, method: 'Browser.close' }));
      else child.kill();
      await Promise.race([exited, delay(1500)]);
      if (child.exitCode === null) child.kill();
    }
    socket?.terminate();
    if (profile) await rm(profile, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 }).catch(() => {});
  }
}
