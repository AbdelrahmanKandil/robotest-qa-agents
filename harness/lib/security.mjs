import { execFileSync } from 'node:child_process';
import { exec } from './exec.mjs';

// Security is a set of kinds, not one pass. Each kind names the tools that can answer it.
// A kind with no installed tool is a GAP in the report, never a pass: a security gate that
// silently does nothing is the same false green in a different coat.
export const KINDS = ['secrets', 'static', 'deps', 'container', 'iac', 'dynamic'];

export const CATALOG = {
  secrets: [
    { tool: 'gitleaks', cmd: 'gitleaks detect --no-git --redact -f json -r /dev/stdout' },
    { tool: 'trufflehog', cmd: 'trufflehog filesystem . --json --no-update' },
  ],
  static: [
    { tool: 'semgrep', cmd: 'semgrep --config auto --json --quiet --error .' },
    { tool: 'bandit', cmd: 'bandit -r . -f json -q' },
  ],
  deps: [
    { tool: 'npm', cmd: 'npm audit --json', needs: 'package-lock.json' },
    { tool: 'osv-scanner', cmd: 'osv-scanner -r .' },
    { tool: 'pip-audit', cmd: 'pip-audit -f json' },
  ],
  container: [{ tool: 'trivy', cmd: 'trivy fs --format json --quiet .' }],
  iac: [
    { tool: 'checkov', cmd: 'checkov -d . --output json --quiet' },
    { tool: 'hadolint', cmd: 'hadolint Dockerfile' },
  ],
  // Dynamic checks need a running target and a scanner pointed at it. Declared, never
  // silently satisfied: without --target this kind is reported as not run.
  dynamic: [{ tool: 'nuclei', cmd: 'nuclei -u {target} -jsonl -silent', needsTarget: true }],
};

const installed = (tool) => {
  try { execFileSync('sh', ['-c', `command -v ${tool}`], { stdio: 'ignore' }); return true; } catch { return false; }
};

const countFindings = (stdout) => {
  try {
    const data = JSON.parse(stdout);
    if (Array.isArray(data)) return data.length;
    if (Array.isArray(data?.results)) return data.results.length;
    if (Array.isArray(data?.vulnerabilities)) return data.vulnerabilities.length;
    if (Array.isArray(data?.results?.results)) return data.results.results.length;
    if (typeof data?.metadata?.vulnerabilities === 'object') {
      const v = data.metadata.vulnerabilities;
      return Object.values(v).reduce((a, b) => a + (Number(b) || 0), 0);
    }
    return null;
  } catch { return null; }
};

export async function scan({ cwd, kinds = KINDS, target = null, timeoutMs = 240000 }) {
  const results = [];
  for (const kind of kinds) {
    const tools = CATALOG[kind] ?? [];
    const available = tools.filter((t) => (!t.needsTarget || target) && installed(t.tool));
    if (!available.length) {
      const why = tools.some((t) => t.needsTarget && !target)
        ? `needs a running target (pass --target); ${tools.map((t) => t.tool).join('/')} not installed either`
        : `no scanner installed for ${kind} (${tools.map((t) => t.tool).join(', ')})`;
      results.push({ kind, status: 'skipped', tool: null, findings: null, reason: why });
      continue;
    }
    const pick = available[0];
    if (pick.needs) {
      try { execFileSync('sh', ['-c', `test -f ${pick.needs}`], { cwd, stdio: 'ignore' }); }
      catch { results.push({ kind, status: 'skipped', tool: pick.tool, findings: null, reason: `${pick.tool} needs ${pick.needs} in this directory` }); continue; }
    }
    const cmd = pick.cmd.replace('{target}', target ?? '');
    const run = await exec(cmd, { cwd, timeoutMs });
    if (run.timedOut) { results.push({ kind, status: 'error', tool: pick.tool, findings: null, reason: 'timed out' }); continue; }
    // Most scanners exit 1 when they find something, 0 when clean, and >1 on their own error.
    const findings = countFindings(run.stdout);
    if (run.exitCode !== null && run.exitCode > 1 && findings === null) {
      results.push({ kind, status: 'error', tool: pick.tool, findings: null, reason: `exit ${run.exitCode}: ${(run.stderr || run.stdout).split('\n')[0].slice(0, 160)}` });
      continue;
    }
    results.push({ kind, status: 'ran', tool: pick.tool, findings, exitCode: run.exitCode });
  }
  const gaps = results.filter((r) => r.status !== 'ran').map((r) => r.kind);
  return { results, gaps, covered: results.filter((r) => r.status === 'ran').map((r) => r.kind) };
}

export function render({ results, gaps }) {
  const w = Math.max(...results.map((r) => r.kind.length));
  const lines = results.map((r) => {
    const mark = r.status === 'ran' ? 'ran    ' : r.status === 'error' ? 'ERROR  ' : 'GAP    ';
    return `${mark} ${r.kind.padEnd(w)}  ${(r.tool ?? '-').padEnd(10)} ${r.status === 'ran' ? (r.findings == null ? 'findings not parsed' : `${r.findings} finding(s)`) : r.reason}`;
  });
  if (gaps.length) lines.push(`\n${gaps.length} of ${results.length} kinds did not run: ${gaps.join(', ')}. That is a gap in the report, not a clean result.`);
  return lines.join('\n');
}
