import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { executable } from './platform.mjs';

export const WATCH_AUDIO_BYTES = 1024 * 1024;
const MAX_PCM_BYTES = 60 * 16_000 * 2;
const WAV_CODECS = 'pcm_u8,pcm_s16le,pcm_s24le,pcm_s32le,pcm_s16be,pcm_s24be,pcm_s32be';

export class WatchError extends Error {
  constructor(code, status) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

export const watchFfmpeg = configured => executable('ffmpeg') || (configured && existsSync(configured) ? configured : null);

export async function decodeWatchAudio(ffmpeg, audio, fmt) {
  const ogg = fmt === 'ogg';
  if (ogg ? audio.toString('ascii', 0, 4) !== 'OggS'
    : fmt !== 'wav' || audio.toString('ascii', 0, 4) !== 'RIFF' || audio.toString('ascii', 8, 12) !== 'WAVE') {
    throw new WatchError('bad-audio', 415);
  }
  if (!ffmpeg) throw new WatchError('voice-unavailable', 503);
  // Allow enough output to detect a recording past 60 seconds without decoding its entire duration.
  // Stdin is the only input. Neither FFmpeg errors nor process output go into logs.
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpeg, [
      '-nostdin', '-loglevel', 'error', '-xerror', '-protocol_whitelist', 'pipe',
      '-format_whitelist', fmt, '-codec_whitelist', ogg ? 'opus' : WAV_CODECS,
      '-f', fmt, '-i', 'pipe:0', '-map', '0:a:0', '-vn', '-ac', '1', '-ar', '16000',
      '-t', '60.1', '-c:a', 'pcm_s16le', '-f', 's16le', 'pipe:1',
    ], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'], signal: AbortSignal.timeout(10_000) });
    const chunks = [];
    let size = 0;
    let failedToStart = false;
    child.on('error', error => { failedToStart = error.name !== 'AbortError'; });
    child.stdin.on('error', () => {}); // The decoder may reject or stop before consuming stdin.
    child.stdout.on('data', chunk => {
      size += chunk.length;
      if (size > MAX_PCM_BYTES) child.kill();
      else chunks.push(chunk);
    });
    child.on('close', code => {
      if (failedToStart) reject(new WatchError('voice-unavailable', 503));
      else if (size > MAX_PCM_BYTES) reject(new WatchError('too-large', 413));
      else if (code !== 0 || size === 0) reject(new WatchError('bad-audio', 415));
      else resolve(Buffer.concat(chunks, size));
    });
    child.stdin.end(audio);
  });
}
