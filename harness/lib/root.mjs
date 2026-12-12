import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

// The ledger and the story state live at the repository root, not wherever the command was
// run from. A check evaluated with --cwd examples/bookstore-api must still find them.
export function findRoot(from = process.cwd()) {
  let dir = resolve(from);
  for (;;) {
    if (existsSync(join(dir, 'qa.config.json')) || existsSync(join(dir, '.git'))) return dir;
    const up = dirname(dir);
    if (up === dir) return resolve(from);
    dir = up;
  }
}
