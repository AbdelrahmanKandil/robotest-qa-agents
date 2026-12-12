#!/usr/bin/env node
// Start qa-pocket in the terminal you want to drive.
//
//   node pocket/cli.mjs                 localhost only
//   node pocket/cli.mjs --lan           bind the LAN (asks for nothing, but warns)
//   node pocket/cli.mjs --webhook <url> Slack or Telegram webhook for turn-end / approval
//
// The pairing code is printed here. A QR is printed only when qrencode is installed,
// because qa-pocket does not vendor a QR encoder.

import { startPocket } from './server.mjs';
import { webhookKind } from './notify.mjs';
import * as tmux from './tmux.mjs';
import { execFile } from 'node:child_process';
import { networkInterfaces } from 'node:os';

const argv = process.argv.slice(2);
const flag = (name, fallback = null) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : fallback;
};
const lan = argv.includes('--lan');
const port = Number(flag('port', 7717));
const webhook = flag('webhook', process.env.QA_POCKET_WEBHOOK || null);
const idleMs = Number(flag('idle-ms', 4000));

if (!(await tmux.available())) {
  console.error('qa-pocket needs tmux, and tmux is not on PATH.');
  console.error('  macOS:  brew install tmux');
  console.error('  Debian: sudo apt install tmux');
  console.error('Nothing was started, so nothing is half-configured. Install tmux and run this again.');
  process.exit(2);
}

const lanAddress = () => {
  for (const list of Object.values(networkInterfaces())) {
    for (const net of list || []) if (net.family === 'IPv4' && !net.internal) return net.address;
  }
  return null;
};

const app = await startPocket({ port, host: lan ? '0.0.0.0' : '127.0.0.1', webhook, idleMs, log: (m) => console.log(`pocket: ${m}`) });
const url = lan ? `http://${lanAddress() ?? 'this-machine'}:${app.port}` : app.url;

console.log('');
console.log(`  qa-pocket  ${lan ? 'on the LAN' : 'localhost only'}`);
console.log(`  open      ${url}`);
console.log(`  code      ${app.code}`);
if (webhook) console.log(`  webhook   ${webhookKind(webhook)}`);
console.log('');

const qr = await new Promise((resolve) => {
  execFile('qrencode', ['-t', 'ansiutf8', '-m', '1', url], (err, stdout) => resolve(err ? null : stdout));
});
if (qr) console.log(qr);
else console.log('  (no QR: install qrencode to print one, or type the URL on the phone)');

if (lan) {
  console.log('');
  console.log('  Bound to 0.0.0.0. Anyone on this network who has the code can pair a device,');
  console.log('  and the traffic is plain HTTP. Use it on a network you trust, and revoke devices');
  console.log('  you no longer hold. For access from outside, put it behind Tailscale yourself:');
  console.log('  qa-pocket ships no tunnel.');
}
console.log('  ctrl-c to stop. Pairing codes and device tokens live in memory only.');
