import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { check as integrationCheck, render as renderIntegrations, getStory, search, describe, ALL } from '../lib/integrations.mjs';
import { getTracker } from '../lib/trackers/index.mjs';
import { figma } from '../lib/providers/figma.mjs';

export async function integrationsCommand(a, ctx) {
  const { cwd, root, config, env, inputPath, sub } = ctx;
  const rows = integrationCheck(config, env);
  if (sub === 'check' || !sub) {
    if (a.json) { console.log(JSON.stringify(rows, null, 2)); return 0; }
    console.log(renderIntegrations(rows));
    console.log('\nlogin per provider:');
    for (const r of rows) if (r.login) console.log(`  ${r.provider.padEnd(18)} ${r.login}`);
    return 0;
  }
  if (sub === 'test') {
    const providerId = a.provider ?? config.integrations?.tracker?.provider;
    if (!providerId) { console.error('integrations test needs --provider'); return 2; }
    const d = describe(ALL[providerId], env);
    console.log(`${d.id}: ${d.label}`);
    console.log(`  login:   ${d.login}`);
    console.log(`  mcp:     ${d.mcp ? (d.mcp.ready ? `ready at ${d.mcp.url}` : `${d.mcp.url ?? 'none'} (needs ${d.mcp.oauth ? 'host OAuth or ' + d.mcp.tokenVar : 'the desktop app running'})`) : 'none'}`);
    console.log(`  api:     ${d.api.ready ? 'credentials present' : `missing ${d.missing.join(', ') || 'nothing'}`}`);
    try {
      if (a.story) {
        const story = await getStory(providerId, a.story, env, { prefer: a.prefer ?? 'mcp', config, cwd: root });
        console.log(`  result:  answered over ${story.transport}${story.transport === 'browser' ? ' (through the UI, slower and more fragile)' : ''}: ${story.key} ${story.title ?? ''}`);
      } else if (a.query) {
        const res = await search(providerId, a.query, env, { prefer: a.prefer ?? 'mcp' });
        console.log(`  result:  ${res.results.length} hit(s) over ${res.transport}`);
      } else {
        console.log('  (add --story KEY or --query "text" to make a real call)');
      }
      return 0;
    } catch (err) {
      console.error(`  failed:  ${err.message}`);
      return 1;
    }
  }
  console.error('integrations needs check or test');
  return 2;
}

export async function pullCommand(a, ctx) {
  const { cwd, root, config, env, inputPath, sub } = ctx;
  try {
    if (a.design) {
      const m = /figma\.com\/(?:design|file)\/([A-Za-z0-9]+)/.exec(a.design);
      const key = a.file ?? (m ? m[1] : a.design);
      const nodeParam = /node-id=([0-9]+-[0-9]+)/.exec(a.design);
      const nodeId = a.node ?? (nodeParam ? nodeParam[1].replace('-', ':') : null);
      const file = await figma.getFile(env, key, nodeId ? [nodeId] : []);
      const node = nodeId ? file.nodes?.[nodeId]?.document : null;
      const facts = node ? figma.factsFromNode(node) : { frame: null, texts: [], controls: [], states: [], facts: [] };
      const out = resolve(root, a.out ?? join('.qa/design', key));
      mkdirSync(out, { recursive: true });
      writeFileSync(join(out, `${(facts.frame ?? 'file').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.facts.json`), JSON.stringify({ ...facts, transport: 'api', fetched_at: new Date().toISOString() }, null, 2) + '\n');
      console.log(`figma: ${facts.texts.length} texts, ${facts.controls.length} controls -> ${out}`);
      return 0;
    }
    const providerId = a.provider ?? config.integrations?.tracker?.provider;
    if (!a.story || !providerId) { console.error('pull needs --story KEY (and a tracker in qa.config.json), or --design <figma url>'); return 2; }
    const story = await getStory(providerId, a.story, env, { prefer: a.prefer ?? 'mcp', config, cwd: root });
    const out = resolve(root, a.out ?? join('.qa/stories', a.story));
    mkdirSync(out, { recursive: true });
    writeFileSync(join(out, 'story.json'), JSON.stringify(story, null, 2) + '\n');
    writeFileSync(join(out, 'story.md'), `# ${story.key} ${story.title ?? ''}\n\nSource: ${story.source} over ${story.transport}, fetched ${story.fetched_at}\n\n${story.description ?? ''}\n\n## Comments\n\n${(story.comments ?? []).map((c) => `- ${c.at} ${c.author}: ${c.body}`).join('\n') || '(none)'}\n`);
    console.log(`${providerId} over ${story.transport}: ${story.key} -> ${out}`);
    return 0;
  } catch (err) {
    console.error(err.message);
    return 1;
  }
}

export async function pushCommand(a, ctx) {
  const { cwd, root, config, env, inputPath, sub } = ctx;
  const provider = a.provider ?? config.integrations?.testManagement?.provider;
  if (!provider) { console.error('push needs --provider or integrations.testManagement in qa.config.json'); return 2; }
  const tracker = getTracker(provider);
  const cases = JSON.parse(readFileSync(inputPath(a.cases), 'utf8'));
  const report = JSON.parse(readFileSync(inputPath(a.run), 'utf8'));
  const story = a.story ?? 'story';
  const plan = tracker.buildPlan({ story, cases: cases.cases ?? cases });
  const result = tracker.buildResult({ story, run: report.task, report });
  const out = resolve(cwd, a.out ?? join('.qa/push', provider));
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'plan.json'), JSON.stringify(plan, null, 2) + '\n');
  writeFileSync(join(out, 'result.json'), JSON.stringify(result, null, 2) + '\n');
  if (!a.execute) {
    console.log(`payloads written to ${out} (${plan.length} cases). Not sent: pass --execute to make the API calls.`);
    console.log(`provider ${provider}: see ${tracker.docs}`);
    return 0;
  }
  try {
    const created = await tracker.pushPlan(env, { story, cases: cases.cases ?? cases });
    const pushed = await tracker.pushResults(env, result);
    writeFileSync(join(out, 'created.json'), JSON.stringify({ created, pushed }, null, 2) + '\n');
    console.log(`pushed ${created.length} case(s) and the run to ${provider}`);
    return 0;
  } catch (err) {
    console.error(`push failed: ${err.message}`);
    return 1;
  }
}
