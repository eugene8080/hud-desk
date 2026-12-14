// Footer and prompt shapes from the installed terminal clients. Require the
// surrounding UI before treating an empty line as a writable composer.
export const isOpenCode = agent => agent === 'opencode' || agent === 'opencode2';
export const isGrok = agent => agent === 'grok' || agent === 'grok-build';
const rule = /^\s*─{10,}\s*$/u;
const openCodeEnd = /^\s*╹▀{8,}/u;
const openCodeFooter = /^\s*┃\s+\S+ · (.+?)\s*$/u;
const openCodeTurnEnd = /^\s+\S+ · .+ · \d+(?:\.\d+)?(?:ms|s|m)(?: · .*)?$/u;
const openCodeEvent = /^(?:[+#→-] |Error:|Switched model to\b|Retrying\b|Connected to\b)/u;
const piFooter = /\b\d+(?:\.\d+)?%\/\s*[\d.]+[km]\b.*?\s{2,}(\S+)\s*$/i;
const grokFooter = /^\s*└─+\s+(Grok [\w. -]+? \((?:minimal|low|medium|high|xhigh)\))\s+·\s+.+?─+┘\s*$/u;
const grokPrompt = /^\s*>\s+(.+?)\s{2,}\d\d?:\d\d\s+(?:AM|PM)\s*$/i;

export function codingScreenModel(lines, agent) {
  for (const raw of lines.slice(-12).reverse()) {
    if (agent === 'pi') {
      const model = piFooter.exec(raw)?.[1];
      if (model) return model;
    } else if (isOpenCode(agent)) {
      const model = openCodeFooter.exec(raw)?.[1];
      if (model) return model.replace(/\s+Ollama \(local\)$/i, '');
    } else if (isGrok(agent)) {
      const model = grokFooter.exec(raw)?.[1];
      if (model) return model;
    }
  }
  return '';
}

export function codingInputReady(lines, agent) {
  const bottom = lines.filter(line => line.trim()).slice(-14);
  if (isOpenCode(agent)) {
    const end = bottom.findLastIndex(line => openCodeEnd.test(line));
    return end >= 3 && openCodeFooter.test(bottom[end - 1]) && /^\s*┃\s*$/.test(bottom[end - 2]) &&
      /^\s*┃(?:\s+Ask anything…(?:\s.*)?)?\s*$/.test(bottom[end - 3]) &&
      !bottom.slice(end).some(line => /\besc (?:interrupt|cancel)\b/i.test(line)) &&
      !bottom.slice(0, end).some(line => /^\s+(?:Commands|Select model)\s+esc\s*$/i.test(line));
  }
  if (agent === 'pi') {
    const footer = bottom.findLastIndex(line => piFooter.test(line));
    return footer >= 3 && rule.test(bottom[footer - 2]) && rule.test(bottom[footer - 3]) && !/esc to interrupt/i.test(bottom[footer - 4] || '');
  }
  if (isGrok(agent)) {
    const footer = bottom.findLastIndex(line => grokFooter.test(line));
    return footer >= 2 && /^\s*│\s*>\s*│\s*$/u.test(bottom[footer - 1]) && /^\s*┌─+┐\s*$/u.test(bottom[footer - 2]);
  }
  if (agent === 'openclaude') {
    const end = bottom.findLastIndex(line => rule.test(line));
    return end >= 2 && /^\s*[❯>]\s*$/.test(bottom[end - 1]) && rule.test(bottom[end - 2]);
  }
  return false;
}

export function codingScreenMessages(lines, agent) {
  if (isGrok(agent)) return lines.flatMap(line => {
    const text = grokPrompt.exec(line)?.[1];
    return text ? [{ role: 'user', text }] : [];
  });
  if (!isOpenCode(agent)) return [];
  const end = lines.findLastIndex(line => openCodeEnd.test(line));
  const footer = lines.findLastIndex((line, i) => i < end && openCodeFooter.test(line));
  // Three rows above the mode/model line belong to the live editor.
  const body = lines.slice(0, footer >= 3 ? footer - 3 : lines.length);
  const messages = [];
  let prompt = [];
  let answer = [], answerColumn = 0;
  for (const raw of body) {
    const line = raw.match(/^\s*┃(?: {2}(.*))?\s*$/u);
    if (line?.[1]?.trim()) {
      prompt.push(line[1].trimEnd());
      answer = [];
      answerColumn = raw.indexOf('┃') + 3;
    } else if (prompt.length) {
      messages.push({ role: 'user', text: prompt.join('\n') });
      prompt = [];
    } else if (openCodeTurnEnd.test(raw)) {
      if (answer.some(text => text.trim())) messages.push({ role: 'assistant', text: answer.join('\n') });
      answer = [];
    } else if (!raw.trim() && answer.length) {
      answer.push('');
    } else if (answerColumn && raw.startsWith(' '.repeat(answerColumn)) && !openCodeEvent.test(raw.trim())) {
      if (answer.length || raw.trimStart().length === raw.length - answerColumn) answer.push(raw.slice(answerColumn));
    } else if (raw.trim()) {
      answer = [];
    }
  }
  return messages;
}

export function codingScreenProgress(lines, agent) {
  const bottom = lines.map(line => line.trim()).filter(Boolean).slice(-14);
  if (agent === 'pi' && bottom.some(line => /(?:esc to interrupt|esc interrupt ·|escape interrupt ·)/i.test(line) && /\b(?:working|thinking|streaming)\b/i.test(line))) return 'Working…';
  if (isOpenCode(agent)) {
    if (bottom.some(line => /^→ Explored: \d+ reads?\b/u.test(line))) return 'Reading files';
    if (bottom.some(line => /^\+ Thought · \d/u.test(line))) return 'Thinking…';
    if (bottom.some(line => /\besc interrupt\b/i.test(line))) return 'Working…';
  }
  return '';
}
