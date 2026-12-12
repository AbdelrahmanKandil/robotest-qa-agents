// Turn-end and approval-wait detection, from what the terminal already prints.
//
// There is no per-vendor integration here on purpose. Claude Code, Codex, Cursor,
// Antigravity, OpenCode and a plain shell all write to a pane, and a pane is what
// qa-pocket can read. These are heuristics with named patterns, and the docs say where
// they are wrong: an agent that prints its own "do you want to proceed" line, a prompt
// scrolled out of the captured tail, a full-screen TUI that redraws.

export const WAITING_PATTERNS = [
  { label: 'yes/no prompt', re: /\(y\/n\)|\[y\/n\]/i },
  { label: 'numbered choice', re: /^\s*(❯|>)\s*\d+\.\s/m },
  { label: 'proceed prompt', re: /do you want to proceed|would you like to proceed/i },
  { label: 'approval request', re: /waiting for (your )?approval|allow this (tool|command|action)|approve this (change|edit|command)/i },
  { label: 'press enter', re: /press enter to continue/i },
];

export const WORKING_PATTERNS = [
  { label: 'interrupt hint', re: /esc to interrupt/i },
  { label: 'spinner', re: /[⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏]/ },
  { label: 'token counter', re: /\btokens?\b[^\n]*\b(used|left)\b/i },
];

export const tail = (text, n = 12) => String(text ?? '').trimEnd().split('\n').slice(-n).join('\n');

/**
 * @returns {{state:'working'|'waiting'|'idle', reason:string}}
 */
export function classify(paneText, { idleMs = 4000, lastChangeAt = Date.now(), now = Date.now() } = {}) {
  const t = tail(paneText);
  for (const p of WAITING_PATTERNS) if (p.re.test(t)) return { state: 'waiting', reason: p.label };
  for (const p of WORKING_PATTERNS) if (p.re.test(t)) return { state: 'working', reason: p.label };
  const quiet = Math.max(0, now - lastChangeAt);
  if (quiet >= idleMs) return { state: 'idle', reason: `no output for ${Math.round(quiet / 1000)}s` };
  return { state: 'working', reason: 'output still changing' };
}

/** A transition worth waking a phone for: into waiting, or into idle. */
export const isWorthNotifying = (prev, next) => next !== prev && (next === 'waiting' || next === 'idle');
