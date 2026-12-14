export const isAntigravity = agent => agent === 'antigravity' || agent === 'agy';

const rule = /^─{10,}$/u;
const footerModel = /(?:^|\s{2,})((?:Gemini|Claude) [\w. -]{1,40}?) · (minimal|low|medium|high|xhigh|thinking)(?=\s*(?:·|$))/i;
const step = /^(?:[⠁-⣿]\s+)?(\d+\/\d+ steps) ·\s+([^()]+)$/u;
const action = /^(?:[○●]\s+((?:Thought for \d+(?:\.\d+)?[hms](?: \d+(?:\.\d+)?[hms])*|Thinking|Ran(?: \d+ commands?)?|Running|Edited \d+ files?|Explored \d+ files?))(?=\s*(?:\(|$))|…\s+(\d+ more actions?)\b)/u;
const working = /^(?:[⠁-⣿]\s+|○\s+(?:Running|Thinking)\b|▸\s+|●\s+\[\d)/u;
const chrome = /^(?:[⎿│╭╰]|[✓●○]\s|[⠁-⣿]\s|▸\s|\? for shortcuts\b|Press up to edit queued messages\b|You have \d+ orchestration messages?\.)/u;
const orchestrationPrompt = /^> You have \d+ orchestration messages?\./;

export function antigravityFrame(lines) {
  const footer = lines.findLastIndex(line => footerModel.test(line));
  const rules = lines.flatMap((line, i) => rule.test(line.trim()) ? [i] : []);
  const composer = footer >= 0 && rules.length >= 2 ? rules.findLastIndex((at, i) =>
    i > 0 && at < footer && lines.slice(rules[i - 1] + 1, at).some(line => /^\s*>(?:\s|$)/.test(line))) : -1;
  const box = composer >= 0 ? lines.slice(rules[composer - 1] + 1, rules[composer]) : [];
  const body = lines.slice(0, composer >= 0 ? rules[composer - 1] : footer >= 0 ? footer : lines.length);
  const prose = body.findLastIndex(raw => /^ {2,}\S/.test(raw) &&
    !chrome.test(raw.trim()) && !action.test(raw.trim()) && !step.test(raw.trim()));
  const belowComposer = composer >= 0 ? lines.slice(rules[composer] + 1) : footer >= 0 ? lines.slice(footer) : [];
  const tail = [...body.slice(Math.max(prose + 1, body.length - 12)), ...belowComposer];
  const busy = tail.some(line => working.test(line.trim()) || step.test(line.trim())) || / · [1-9]\d* task\(s\)/.test(lines[footer] || '');
  const model = footer >= 0 ? footerModel.exec(lines[footer]) : null;
  return { body, busy, model: model ? `${model[1]} · ${model[2]}` : '',
    inputReady: box.some(line => line.trim() === '>') && box.every(line => !line.trim() || line.trim() === '>') && !busy };
}

export function antigravityProgress(lines) {
  const body = antigravityFrame(lines).body;
  for (const raw of body.slice().reverse()) {
    const line = raw.trim();
    const plan = step.exec(line);
    if (plan) return `${plan[1]} · ${plan[2].replace(/\s+\d+(?:\.\d+)?s$/, '')}`;
    const match = action.exec(line);
    if (match) return match[1] || match[2];
  }
  return '';
}

export function antigravityRows(lines) {
  const { body } = antigravityFrame(lines);
  const messages = [];
  let current = null;
  let orchestration = false;
  for (const raw of body) {
    const line = raw.trim();
    const indent = raw.length - raw.trimStart().length;
    // The screen indents assistant output by two columns. Submitted prompts start at column zero.
    if (rule.test(line) || chrome.test(line) || action.test(line) || step.test(line) || footerModel.test(raw)) {
      current = null;
      orchestration = false;
    } else if (raw.startsWith('> ')) {
      orchestration = orchestrationPrompt.test(raw);
      if (orchestration) { current = null; continue; }
      current = { role: 'user', rows: [{ text: raw.slice(2), column: 2 }] };
      messages.push(current);
    } else if (!line && current) {
      if (current.role === 'user') current = null;
      else current.rows.push({ text: '', column: 2 });
    } else if (line && indent >= 2 && !orchestration) {
      if (!current) {
        current = { role: 'assistant', rows: [] };
        messages.push(current);
      }
      current.rows.push({ text: raw.slice(2), column: 2 });
    } else if (line) current = null;
  }
  return messages;
}
