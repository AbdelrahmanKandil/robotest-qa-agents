import { spawn } from 'node:child_process';

// Runs a command with a hard timeout and returns everything the report needs:
// the exact command, the exit code, both streams and the duration.
// Windows: agent CLIs are usually driven from Git Bash, but if the harness is started
// from cmd or PowerShell, fall back to the system shell rather than failing to spawn.
const defaultShell = () => (process.platform === 'win32' ? process.env.ComSpec || 'cmd.exe' : '/bin/sh');

export function exec(command, { cwd = process.cwd(), timeoutMs = 600000, shell = defaultShell() } = {}) {
  return new Promise((resolve) => {
    const started = Date.now();
    // NODE_TEST_CONTEXT leaks from a parent test runner into child `node --test` runs and
    // makes them report no tests. Strip it so the harness behaves the same everywhere.
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    const flag = shell.endsWith('cmd.exe') || shell.endsWith('cmd') ? '/c' : '-c';
    const child = spawn(shell, [flag, command], { cwd, env });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL'); }, timeoutMs);
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ command, cwd, exitCode: null, stdout, stderr: stderr + String(err), durationMs: Date.now() - started, timedOut, spawnError: String(err) });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ command, cwd, exitCode: code, stdout, stderr, durationMs: Date.now() - started, timedOut });
    });
  });
}
