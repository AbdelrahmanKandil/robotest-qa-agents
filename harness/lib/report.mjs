import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function writeReport(outDir, result) {
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'report.json'), JSON.stringify(result, null, 2) + '\n');
  const rows = result.checks
    .map((c) => `| ${c.status === 'pass' ? 'pass' : c.status} | ${c.id} | ${c.detail.replace(/\|/g, '\\|')} |`)
    .join('\n');
  const findings = result.findings.length
    ? result.findings.map((f) => `| ${f.id} | ${f.severity} | ${f.kind} | ${f.file ?? ''}${f.line ? ':' + f.line : ''} | ${f.title} |`).join('\n')
    : '| - | - | - | - | none |';
  const md = `# QA run: ${result.task} - ${result.startedAt}

Verdict: **${result.verdict}**
Tool: \`${result.tool}\` · suite exit: \`${result.runner.exitCode ?? 'n/a'}\` · duration: ${(result.runner.durationMs / 1000).toFixed(1)}s
Trust score: ${result.trust == null ? 'not run' : result.trust.toFixed(2)}

## Checks

| status | id | detail |
| --- | --- | --- |
${rows}

## Findings

| id | severity | kind | where | what |
| --- | --- | --- | --- | --- |
${findings}

## Evidence

\`\`\`
$ ${result.runner.command}
exit ${result.runner.exitCode}${result.runner.timedOut ? ' (timed out)' : ''}
${(result.runner.stdout || result.runner.stderr || '').trim().split('\n').slice(-25).join('\n')}
\`\`\`

## Agent verdict

\`\`\`json
${JSON.stringify(result.verdictBlock ?? null, null, 2)}
\`\`\`
`;
  writeFileSync(join(outDir, 'report.md'), md);
  return { json: join(outDir, 'report.json'), markdown: join(outDir, 'report.md') };
}
