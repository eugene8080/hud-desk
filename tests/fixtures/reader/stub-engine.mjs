// Stand-in for marker_single, claude and codex in the Reader tests (2026-11-30). It never calls a
// model. argv: <mode> <record file> <the engine's own arguments...>. Each run appends one JSON line
// to the record file: its mode, arguments, working folder, stdin, the files it saw and its times.
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [mode, record, ...args] = process.argv.slice(2);
const started = Date.now();
let stdin = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', chunk => { stdin += chunk; });
process.stdin.on('end', async () => {
  const value = flag => args[args.indexOf(flag) + 1];
  // The proxy variables it was given (2026-11-30: cloud runs go through the user's proxy).
  const proxy = Object.fromEntries(['HTTPS_PROXY', 'HTTP_PROXY', 'ALL_PROXY', 'NO_PROXY', 'https_proxy', 'http_proxy', 'all_proxy', 'no_proxy']
    .filter(key => Object.keys(process.env).includes(key)).map(key => [key, process.env[key]]));
  const entry = { mode, args, cwd: process.cwd(), stdin, files: readdirSync(process.cwd()), started, proxy };
  const pdf = join(process.cwd(), 'document.pdf');
  entry.pdfHead = existsSync(pdf) ? readFileSync(pdf).subarray(0, 5).toString('latin1') : null;
  let code = 0;
  if (args[0] === '--help') {
    code = 0;
  } else if (mode === 'marker') {
    const out = value('--output_dir');
    entry.inputHead = readFileSync(args[0]).subarray(0, 5).toString('latin1');
    mkdirSync(join(out, 'document'), { recursive: true });
    writeFileSync(join(out, 'document', 'document.md'), '# Marker Heading\n\nMarker body text.\n\n![](_page_0_Picture_1.jpeg)\n');
  } else if (mode === 'claude' || mode === 'claude-slow') {
    if (mode === 'claude-slow') await new Promise(resolve => setTimeout(resolve, 400));
    process.stdout.write('```markdown\n# Claude Transcript\n\nTranscribed by the stub.\n```\n');
  } else if (mode === 'codex' || mode === 'codex-slow') {
    if (mode === 'codex-slow') await new Promise(resolve => setTimeout(resolve, 400));
    // Resolve both paths before the caller removes the workspace. On macOS,
    // TMPDIR can use /var while the child's cwd is reported under /private/var.
    entry.resolvedCwd = realpathSync.native(entry.cwd);
    entry.resolvedCdArg = realpathSync.native(value('--cd'));
    const images = args.filter((arg, i) => args[i - 1] === '--image');
    entry.imageHeads = images.map(file => readFileSync(file).subarray(1, 4).toString('latin1'));
    writeFileSync(value('--output-last-message'), `# Codex Part\n\nPages seen: ${images.length}\n`);
  } else if (mode === 'sleep') {
    await new Promise(resolve => setTimeout(resolve, 20_000));
  } else {
    code = 1;
  }
  entry.ended = Date.now();
  appendFileSync(record, `${JSON.stringify(entry)}\n`);
  process.exit(code);
});
