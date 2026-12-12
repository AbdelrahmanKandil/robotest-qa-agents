// tmux is the whole mechanism: qa-pocket holds the terminal, so every agent CLI runs inside
// it unchanged and nobody installs a per-vendor integration. Nothing here needs compiling.

import { execFile } from 'node:child_process';

const run = (args) =>
  new Promise((resolve) => {
    execFile('tmux', args, { maxBuffer: 8 * 1024 * 1024 }, (err, stdout, stderr) =>
      resolve({ err, stdout: stdout ?? '', stderr: stderr ?? '' }));
  });

export const KEYS = [
  'Enter', 'Escape', 'Tab', 'BTab', 'Space',
  'Up', 'Down', 'Left', 'Right',
  'C-c', 'C-d', 'C-z', 'C-l',
  'PageUp', 'PageDown', 'Home', 'End',
];

export async function available() {
  const { err } = await run(['-V']);
  return !err;
}

export async function version() {
  const { err, stdout } = await run(['-V']);
  return err ? null : stdout.trim();
}

export async function listSessions() {
  const { err, stdout } = await run(['list-sessions', '-F', '#{session_name}\t#{session_windows}\t#{session_attached}']);
  if (err) return [];
  return stdout.trim().split('\n').filter(Boolean).map((line) => {
    const [name, windows, attached] = line.split('\t');
    return { name, windows: Number(windows), attached: Number(attached) };
  });
}

export async function newSession(name) {
  const { err, stderr } = await run(['new-session', '-d', '-s', name]);
  return err ? { error: stderr.trim() || err.message } : { ok: true };
}

export async function killSession(name) {
  const { err, stderr } = await run(['kill-session', '-t', name]);
  return err ? { error: stderr.trim() || err.message } : { ok: true };
}

export async function capture(name, lines = 600) {
  const { err, stdout, stderr } = await run(['capture-pane', '-p', '-J', '-t', name, '-S', `-${lines}`]);
  if (err) return { error: stderr.trim() || err.message };
  return { text: stdout };
}

export async function sendKeys(name, keys) {
  const bad = keys.filter((k) => !KEYS.includes(k));
  if (bad.length) return { error: `unsupported key: ${bad.join(', ')}` };
  const { err, stderr } = await run(['send-keys', '-t', name, ...keys]);
  return err ? { error: stderr.trim() || err.message } : { ok: true };
}

export async function sendText(name, text) {
  const { err, stderr } = await run(['send-keys', '-t', name, '-l', '--', text]);
  return err ? { error: stderr.trim() || err.message } : { ok: true };
}
