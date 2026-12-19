#!/usr/bin/env node
/**
 * Generic narration-to-slide sync validator for any rendered video.
 *
 * Verifies every narration clip's bounds against its slide cue(s) and every word-level
 * anchor against the actual visual cue timestamps emitted by the compositor (`cues.json`).
 *
 * Supports two word-timing sources (pass either or both):
 *   --words <words.json>     Clip-relative word timings (e.g. ElevenLabs words.json)
 *   --eyes  <id-or-video>    Re-measures absolute word timings from the FINAL rendered video
 *                            using `eyes transcript <id> --words` (cached Eyes index).
 *
 * Exits 0 only when there are 0 violations across all checked sources; exits 1 with a
 * violation table otherwise.
 *
 * Usage:
 *   node scripts/video-sync-check.mjs --cues cues.json --sync sync-map.json --words words.json
 *   node scripts/video-sync-check.mjs --cues cues.json --sync sync-map.json --eyes <eyes-id>
 *   node scripts/video-sync-check.mjs --cues cues.json --sync sync-map.json --words words.json --eyes <eyes-id> [--json]
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') { args.json = true; continue; }
    if (a === '--help' || a === '-h') { args.help = true; continue; }
    if (a.startsWith('--') && i + 1 < argv.length) {
      args[a.slice(2)] = argv[++i];
    }
  }
  return args;
}

function usage() {
  console.log(
    'Usage: node scripts/video-sync-check.mjs --cues <cues.json> --sync <sync-map.json> ' +
    '[--words <words.json>] [--eyes <eyes-id-or-mp4>] [--json]',
  );
}

/** Normalize a token for word matching (strip punctuation, lowercase). */
function normWord(w) {
  return String(w || '').toLowerCase().replace(/^[^a-z0-9%.]+|[^a-z0-9%.]+$/g, '');
}

/**
 * Parse `eyes transcript <id> --words` output lines like:
 *   0:40.4-0:40.5 It
 *   0:42.0-0:43.2 4.1%,
 */
function parseEyesWords(text) {
  const words = [];
  const re = /^\s*(\d+):(\d+(?:\.\d+)?)\s*-\s*(\d+):(\d+(?:\.\d+)?)\s+(.+?)\s*$/;
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(re);
    if (!m) continue;
    const start = Number(m[1]) * 60 + Number(m[2]);
    const end = Number(m[3]) * 60 + Number(m[4]);
    const raw = m[5].trim();
    if (!raw) continue;
    words.push({ raw, norm: normWord(raw), start, end });
  }
  return words;
}

function loadEyesWords(target) {
  const out = execFileSync('eyes', ['transcript', target, '--words'], {
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
  });
  return parseEyesWords(out);
}

function loadWordsJson(path) {
  const raw = JSON.parse(readFileSync(path, 'utf8'));
  const map = new Map();
  for (const [k, list] of Object.entries(raw)) {
    const entries = (Array.isArray(list) ? list : []).map(item => {
      if (Array.isArray(item)) {
        return { raw: String(item[0]), norm: normWord(item[0]), start: Number(item[1]), end: Number(item[2]) };
      }
      return {
        raw: String(item.word ?? item.text ?? ''),
        norm: normWord(item.word ?? item.text ?? ''),
        start: Number(item.start),
        end: Number(item.end ?? item.start),
      };
    });
    map.set(k, entries);
    map.set(basename(k), entries);
  }
  return map;
}

/** Check if a spoken token matches an anchor word or any of its aliases (Whisper numeric/compound variants). */
function tokenMatches(tok, anchor) {
  const targets = [anchor.word, ...(anchor.aliases || [])].map(normWord).filter(Boolean);
  if (!tok.norm) return false;
  for (const t of targets) {
    if (tok.norm === t) return true;
    // Allow prefix/substring match for Whisper compounds like "hudddesk" or "4.1%" or "pdfs"
    if (t.length >= 3 && (tok.norm.includes(t) || t.includes(tok.norm) && tok.norm.length >= 3)) return true;
  }
  return false;
}

/** Find the Nth matching word (1-indexed occurrence, default 1) inside a time window [winStart, winEnd]. */
function findWordInWindow(words, anchor, winStart, winEnd) {
  const occ = Math.max(1, Number(anchor.occurrence || 1));
  const pad = Number(anchor.windowPad ?? 0.35);
  const lo = winStart - pad;
  const hi = winEnd + pad;
  const matches = words.filter(w => w.start >= lo && w.start <= hi && tokenMatches(w, anchor));
  if (matches.length >= occ) return matches[occ - 1];
  return null;
}

function fmt(n) {
  return Number.isFinite(n) ? `${n.toFixed(2)}s` : 'n/a';
}

function evaluateAnchor(sourceName, clipRec, anchor, cue, found) {
  const rule = anchor.rule || 'while_visible';
  const minOffset = Number(anchor.minOffset ?? 0);
  const maxOffset = anchor.maxOffset !== undefined ? Number(anchor.maxOffset) : null;
  const tol = Number(anchor.tolerance ?? (sourceName === 'eyes' ? 0.12 : 0.02));

  if (!found) {
    return {
      source: sourceName,
      clip: clipRec.id,
      word: anchor.word,
      cue: anchor.cue,
      rule,
      wordStart: null,
      cueAppear: cue.appear,
      cueDisappear: cue.disappear,
      delta: null,
      ok: false,
      reason: `word "${anchor.word}" not found in [${fmt(clipRec.start)}, ${fmt(clipRec.end)}]`,
    };
  }

  const ws = found.start;
  const delta = ws - cue.appear;
  let ok = true;
  let reason = 'ok';

  if (rule === 'after_appear') {
    if (ws + tol < cue.appear + minOffset) {
      ok = false;
      reason = `word at ${fmt(ws)} < cue.appear(${fmt(cue.appear)}) + ${fmt(minOffset)} (early by ${fmt((cue.appear + minOffset) - ws)})`;
    } else if (ws - tol > cue.disappear) {
      ok = false;
      reason = `word at ${fmt(ws)} > cue.disappear(${fmt(cue.disappear)})`;
    } else if (maxOffset !== null && ws - tol > cue.appear + maxOffset) {
      ok = false;
      reason = `word at ${fmt(ws)} > cue.appear(${fmt(cue.appear)}) + ${fmt(maxOffset)}`;
    }
  } else if (rule === 'while_visible') {
    if (ws + tol < cue.appear + minOffset) {
      ok = false;
      reason = `word at ${fmt(ws)} before cue.appear(${fmt(cue.appear)}) + ${fmt(minOffset)}`;
    } else if (ws - tol > cue.disappear) {
      ok = false;
      reason = `word at ${fmt(ws)} after cue.disappear(${fmt(cue.disappear)})`;
    }
  } else if (rule === 'before_disappear') {
    const we = found.end ?? found.start;
    if (we - tol > cue.disappear - minOffset) {
      ok = false;
      reason = `word end ${fmt(we)} > cue.disappear(${fmt(cue.disappear)}) - ${fmt(minOffset)}`;
    }
  } else {
    ok = false;
    reason = `unknown rule "${rule}"`;
  }

  return {
    source: sourceName,
    clip: clipRec.id,
    word: anchor.word,
    matched: found.raw,
    cue: anchor.cue,
    rule,
    wordStart: Number(ws.toFixed(3)),
    cueAppear: Number(cue.appear.toFixed(3)),
    cueDisappear: Number(cue.disappear.toFixed(3)),
    delta: Number(delta.toFixed(3)),
    ok,
    reason,
  };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.cues || !args.sync) {
    usage();
    process.exit(args.help ? 0 : 2);
  }
  if (!args.words && !args.eyes) {
    console.error('Error: pass at least one of --words <words.json> or --eyes <eyes-id-or-mp4>.');
    process.exit(2);
  }

  const cuesDoc = JSON.parse(readFileSync(args.cues, 'utf8'));
  const syncDoc = JSON.parse(readFileSync(args.sync, 'utf8'));

  const cueById = new Map((cuesDoc.cues || []).map(c => [c.id, c]));
  const beatById = new Map((cuesDoc.beats || []).map(b => [b.id, b]));
  const clipById = new Map((cuesDoc.clips || []).map(c => [c.id, c]));

  const wordsMap = args.words ? loadWordsJson(args.words) : null;
  const eyesWords = args.eyes ? loadEyesWords(args.eyes) : null;

  const defaults = {
    minLead: Number(syncDoc.defaults?.minLead ?? 0.15),
    minTail: Number(syncDoc.defaults?.minTail ?? 0.10),
    maxDuration: syncDoc.maxDuration !== undefined ? Number(syncDoc.maxDuration) : null,
  };

  const clipChecks = [];
  const anchorChecks = [];
  const violations = [];

  // 0. Check total video duration cap if configured
  if (defaults.maxDuration !== null && Number(cuesDoc.duration) > defaults.maxDuration + 0.05) {
    violations.push({
      kind: 'duration',
      message: `Total video duration ${fmt(cuesDoc.duration)} exceeds cap ${fmt(defaults.maxDuration)}`,
    });
  }

  // 1. Check clip overlap & clip bounds against their slide/beat cues
  const orderedClips = [...(cuesDoc.clips || [])].sort((a, b) => a.start - b.start);
  for (let i = 1; i < orderedClips.length; i++) {
    const prev = orderedClips[i - 1];
    const curr = orderedClips[i];
    if (curr.start < prev.end - 0.01) {
      violations.push({
        kind: 'overlap',
        clip: curr.id,
        message: `Clip ${curr.id} starts at ${fmt(curr.start)} before ${prev.id} ends at ${fmt(prev.end)}`,
      });
    }
  }

  for (const spec of syncDoc.clips || []) {
    const clipRec = clipById.get(spec.id);
    if (!clipRec) {
      violations.push({ kind: 'missing_clip', clip: spec.id, message: `Clip ${spec.id} missing from cues.json` });
      continue;
    }

    // Resolve the clip's allowed visual span (explicit slideCues, single slideCue, or whole beat)
    const spanIds = Array.isArray(spec.slideCues) ? spec.slideCues : (spec.slideCue ? [spec.slideCue] : []);
    let spanAppear;
    let spanDisappear;
    let spanLabel;
    if (spanIds.length) {
      const resolved = spanIds.map(id => cueById.get(id)).filter(Boolean);
      if (resolved.length !== spanIds.length) {
        violations.push({ kind: 'missing_cue', clip: spec.id, message: `Unknown slideCue in ${JSON.stringify(spanIds)}` });
        continue;
      }
      spanAppear = Math.min(...resolved.map(c => c.appear));
      spanDisappear = Math.max(...resolved.map(c => c.disappear));
      spanLabel = spanIds.join('..');
    } else {
      const beat = beatById.get(spec.beat || clipRec.beat);
      if (!beat) {
        violations.push({ kind: 'missing_beat', clip: spec.id, message: `Unknown beat ${spec.beat || clipRec.beat}` });
        continue;
      }
      spanAppear = beat.start;
      spanDisappear = beat.end;
      spanLabel = beat.id;
    }

    const minLead = Number(spec.minLead ?? defaults.minLead);
    const minTail = Number(spec.minTail ?? defaults.minTail);
    const leadActual = clipRec.start - spanAppear;
    const tailActual = spanDisappear - clipRec.end;
    let ok = true;
    const reasons = [];
    if (leadActual + 0.02 < minLead) {
      ok = false;
      reasons.push(`lead ${fmt(leadActual)} < ${fmt(minLead)}`);
    }
    if (tailActual + 0.02 < minTail) {
      ok = false;
      reasons.push(`tail ${fmt(tailActual)} < ${fmt(minTail)}`);
    }

    // Measure first spoken word from eyes (preferred) or words.json for the summary table
    let firstWordTime = clipRec.start;
    if (eyesWords) {
      const inClip = eyesWords.filter(w => w.start >= clipRec.start - 0.15 && w.start <= clipRec.end + 0.15);
      if (inClip.length) firstWordTime = inClip[0].start;
    } else if (wordsMap) {
      const list = wordsMap.get(spec.file) || wordsMap.get(basename(clipRec.file || ''));
      if (list && list.length) firstWordTime = clipRec.start + list[0].start;
    }

    const row = {
      clip: spec.id,
      file: spec.file || clipRec.file,
      span: spanLabel,
      cueAppear: Number(spanAppear.toFixed(3)),
      cueDisappear: Number(spanDisappear.toFixed(3)),
      clipStart: Number(clipRec.start.toFixed(3)),
      clipEnd: Number(clipRec.end.toFixed(3)),
      firstWord: Number(firstWordTime.toFixed(3)),
      lead: Number(leadActual.toFixed(3)),
      tail: Number(tailActual.toFixed(3)),
      ok,
      reason: reasons.length ? reasons.join('; ') : 'ok',
    };
    clipChecks.push(row);
    if (!ok) violations.push({ kind: 'clip_bounds', clip: spec.id, message: `${spec.id} (${spanLabel}): ${row.reason}` });

    // 2. Check every word anchor against each active timing source
    for (const anchor of spec.anchors || []) {
      const cue = cueById.get(anchor.cue);
      if (!cue) {
        violations.push({ kind: 'missing_cue', clip: spec.id, message: `Anchor "${anchor.word}" references missing cue "${anchor.cue}"` });
        continue;
      }

      if (wordsMap) {
        const relWords = wordsMap.get(spec.file) || wordsMap.get(basename(clipRec.file || ''));
        if (relWords && relWords.length) {
          const absWords = relWords.map(w => ({
            raw: w.raw,
            norm: w.norm,
            start: clipRec.start + w.start,
            end: clipRec.start + w.end,
          }));
          const found = findWordInWindow(absWords, anchor, clipRec.start, clipRec.end);
          const res = evaluateAnchor('words.json', clipRec, anchor, cue, found);
          anchorChecks.push(res);
          if (!res.ok) violations.push({ kind: 'anchor', source: 'words.json', clip: spec.id, message: `${spec.id} "${anchor.word}" -> ${anchor.cue}: ${res.reason}` });
        }
      }

      if (eyesWords) {
        const found = findWordInWindow(eyesWords, anchor, clipRec.start, clipRec.end);
        const res = evaluateAnchor('eyes', clipRec, anchor, cue, found);
        anchorChecks.push(res);
        if (!res.ok) violations.push({ kind: 'anchor', source: 'eyes', clip: spec.id, message: `${spec.id} "${anchor.word}" -> ${anchor.cue}: ${res.reason}` });
      }
    }
  }

  const summary = {
    ok: violations.length === 0,
    duration: cuesDoc.duration,
    clipCount: clipChecks.length,
    anchorCount: anchorChecks.length,
    violationCount: violations.length,
    clips: clipChecks,
    anchors: anchorChecks,
    violations,
  };

  if (args.json) {
    console.log(JSON.stringify(summary, null, 2));
  } else {
    console.log(`\n=== Video Sync Check (${cuesDoc.video || 'render'}, duration ${fmt(cuesDoc.duration)}) ===\n`);
    console.log('Clip bounds (line | first word | cue appear | clip window | lead / tail | status):');
    console.log('-----------------------------------------------------------------------------------------');
    for (const c of clipChecks) {
      const st = c.ok ? 'OK' : `FAIL (${c.reason})`;
      console.log(
        `${c.clip.padEnd(5)} | first=${fmt(c.firstWord).padStart(7)} | cue=${fmt(c.cueAppear).padStart(7)} (${c.span.padEnd(26)}) | ` +
        `[${fmt(c.clipStart)}..${fmt(c.clipEnd)}] | lead=${fmt(c.lead)} tail=${fmt(c.tail)} | ${st}`,
      );
    }
    console.log('\nWord anchors (source | clip | word | word_t | cue [appear..disappear] | delta | status):');
    console.log('-----------------------------------------------------------------------------------------');
    for (const a of anchorChecks) {
      const st = a.ok ? 'OK' : `FAIL (${a.reason})`;
      const deltaStr = a.delta !== null ? `${a.delta >= 0 ? '+' : ''}${a.delta.toFixed(2)}s` : 'n/a';
      console.log(
        `${a.source.padEnd(10)} | ${a.clip.padEnd(4)} | ${a.word.padEnd(12)} | ${fmt(a.wordStart).padStart(7)} | ` +
        `${a.cue.padEnd(15)} [${fmt(a.cueAppear)}..${fmt(a.cueDisappear)}] | ${deltaStr.padStart(7)} | ${st}`,
      );
    }
    if (violations.length) {
      console.log(`\nVIOLATIONS (${violations.length}):`);
      for (const v of violations) console.log(`  - [${v.kind}] ${v.message}`);
    } else {
      console.log(`\nPASS: 0 violations (${clipChecks.length} clips, ${anchorChecks.length} word anchors verified).`);
    }
  }

  process.exit(violations.length === 0 ? 0 : 1);
}

main();
