import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aiRouteFile, clipboardCommand, cursorChatsDir, hermesHome, hermesLauncher,
  opencodeDatabase, orcaExecutable, orcaProfileDir, orcaUserDataDir, piSessionRoots,
  resolveWhisperModel, transcriptRoots, whisperBinaries, whisperModelIsMultilingual, whisperModelCandidates,
} from '../bridge/platform.mjs';
import { looksLikeShellPrompt } from '../bridge/orca.mjs';

const win = { platform: 'win32', home: 'C:\\Users\\alex', env: { APPDATA: 'C:\\Users\\alex\\AppData\\Roaming', LOCALAPPDATA: 'C:\\Users\\alex\\AppData\\Local', PATH: 'C:\\bin' }, exists: () => false };
const mac = { platform: 'darwin', home: '/Users/alex', env: { PATH: '/usr/bin' }, exists: () => false };

test('Orca CLI and profile paths follow each OS layout', () => {
  const orcaExe = 'C:\\Users\\alex\\AppData\\Local\\Programs\\orca\\resources\\bin\\orca.exe';
  assert.equal(orcaExecutable({ ...win, exists: () => true }), orcaExe);
  assert.equal(orcaExecutable(win), 'orca');
  assert.equal(orcaExecutable({ ...win, env: { ...win.env, ORCA_BIN: '/custom/orca' } }), '/custom/orca');
  assert.equal(orcaExecutable(mac), 'orca');
  assert.equal(orcaExecutable({ ...mac, exists: p => p === '/Applications/Orca.app/Contents/Resources/bin/orca' }), '/Applications/Orca.app/Contents/Resources/bin/orca');
  assert.equal(orcaUserDataDir(win), 'C:\\Users\\alex\\AppData\\Roaming\\orca');
  assert.equal(orcaUserDataDir(mac), '/Users/alex/Library/Application Support/orca');
  assert.equal(orcaProfileDir({ ...win, env: { ...win.env, ORCA_GLASS_PROFILE_DIR: 'D:\\profile' } }), 'D:\\profile');
  assert.equal(orcaProfileDir(win), 'C:\\Users\\alex\\AppData\\Roaming\\orca\\profiles\\local-default');
  assert.equal(orcaProfileDir(mac), '/Users/alex/Library/Application Support/orca/profiles/local-default');
});

test('Hermes, Pi, OpenCode and Cursor locations', () => {
  assert.equal(hermesHome(win), 'C:\\Users\\alex\\AppData\\Local\\hermes');
  assert.equal(hermesHome(mac), '/Users/alex/.hermes');
  assert.equal(hermesLauncher('C:\\Users\\alex\\AppData\\Local\\hermes', win), 'C:\\Users\\alex\\AppData\\Local\\hermes\\bin\\hermes.exe');
  assert.equal(
    hermesLauncher('/Users/alex/.hermes', { ...mac, exists: p => p === '/Users/alex/.local/bin/hermes' }),
    '/Users/alex/.local/bin/hermes',
  );
  assert.deepEqual(piSessionRoots(mac), ['/Users/alex/.pi/agent/sessions']);
  assert.equal(piSessionRoots(win).length, 2);
  assert.ok(piSessionRoots(win)[1].includes('PiQwopusTrial'));
  assert.equal(opencodeDatabase(mac), '/Users/alex/.local/share/opencode/opencode.db');
  assert.equal(cursorChatsDir(mac), '/Users/alex/.cursor/chats');
});

test('transcript roots and Windows-only routing', () => {
  assert.equal(transcriptRoots('claude', mac)[0], '/Users/alex/.claude/projects');
  assert.equal(transcriptRoots('openclaude', mac)[0], '/Users/alex/.openclaude/projects');
  assert.deepEqual(transcriptRoots('codex', win), ['C:\\Users\\alex\\.codex', 'C:\\Users\\alex\\AppData\\Roaming\\orca\\codex-runtime-home']);
  assert.equal(aiRouteFile(win), 'C:\\Users\\alex\\AppData\\Local\\PcSettings\\AiRouting\\route.json');
  assert.equal(aiRouteFile(mac), null);
  assert.equal(clipboardCommand(win), 'clip.exe');
  assert.equal(clipboardCommand(mac), 'pbcopy');
});

test('whisper model helpers distinguish English-only and multilingual files', () => {
  assert.equal(whisperModelIsMultilingual('.local/voice/ggml-base.en.bin'), false);
  assert.equal(whisperModelIsMultilingual('.local/voice/ggml-base.bin'), true);
  const local = '/repo/.local/voice';
  const exists = f => f.endsWith('ggml-base.bin');
  assert.equal(resolveWhisperModel(local, { ...mac, exists }), '/repo/.local/voice/ggml-base.bin');
  const candidates = whisperModelCandidates(local, mac);
  assert.ok(candidates[0].includes('ggml-base.en.bin'));
});

test('Whisper keeps the bundled pair ahead of a Windows PATH shim', () => {
  const local = 'C:/repo/.local/voice';
  const bin = 'C:\\repo\\.local\\voice\\bin\\whisper-cli.exe';
  const server = 'C:\\repo\\.local\\voice\\bin\\whisper-server.exe';
  const files = new Set(['C:\\bin\\whisper-cli.cmd', bin, server]);
  assert.deepEqual(whisperBinaries(local, { ...win, exists: file => files.has(file) }), { bin, server });
});

test('Whisper uses native PATH binaries without a bundle and still finds Homebrew off PATH', () => {
  const bin = 'D:\\whisper\\whisper-cli.exe';
  const server = 'D:\\whisper\\whisper-server.exe';
  const files = new Set(['C:\\bin\\whisper-cli.cmd', 'C:\\bin\\whisper-server.cmd', bin, server]);
  const context = { ...win, env: { PATH: 'C:\\bin;D:\\whisper' }, exists: file => files.has(file) };
  assert.deepEqual(whisperBinaries('C:/repo/.local/voice', context), { bin, server });
  files.delete(bin);
  assert.equal(whisperBinaries('C:/repo/.local/voice', context).server, server, 'the server can be installed alone');
  assert.notEqual(whisperBinaries('C:/repo/.local/voice', context).bin, 'C:\\bin\\whisper-cli.cmd');
  assert.deepEqual(whisperBinaries('/repo/.local/voice', { ...mac, exists: file => file.startsWith('/opt/homebrew/bin/whisper-') }), {
    bin: '/opt/homebrew/bin/whisper-cli', server: '/opt/homebrew/bin/whisper-server',
  });
});

test('Whisper honors existing server and CLI overrides and falls back from a missing override', () => {
  const local = '/repo/.local/voice';
  const bin = '/custom/whisper-cli';
  const server = '/custom/whisper-server';
  const bundled = local + '/bin/whisper-server';
  const files = new Set([bin, server, bundled, '/explicit/server', '/usr/bin/whisper-server']);
  const ctx = { platform: 'linux', env: { PATH: '/usr/bin', WHISPER_BIN: bin, WHISPER_SERVER: '/explicit/server' },
    exists: file => files.has(file) };
  assert.deepEqual(whisperBinaries(local, ctx), { bin, server: '/explicit/server' });
  files.delete('/explicit/server');
  assert.deepEqual(whisperBinaries(local, ctx), { bin, server });
  files.delete(server);
  assert.equal(whisperBinaries(local, ctx).server, bundled);
  files.delete(bundled);
  assert.equal(whisperBinaries(local, ctx).server, '/usr/bin/whisper-server');
});

test('shell prompt detection covers PowerShell, cmd, zsh and bash', () => {
  assert.ok(looksLikeShellPrompt('PS D:\\dev\\orca-glass>'));
  assert.ok(looksLikeShellPrompt('C:\\Users\\alex>'));
  assert.ok(looksLikeShellPrompt('eugen@macbook orca-glass %'));
  assert.ok(looksLikeShellPrompt('$'));
  assert.ok(!looksLikeShellPrompt(' › Working on task'));
});
