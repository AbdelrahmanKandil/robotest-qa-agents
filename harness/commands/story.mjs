import { sync as storySync, status as storyStatus } from '../lib/story.mjs';
import { openStory, recordDecision, link as linkStory, checkStory } from '../lib/storyfolder.mjs';

export async function storyCommand(a, ctx) {
  const { cwd, root, config, env, inputPath, sub } = ctx;
  if (sub === 'open') { const r = openStory({ cwd: root, key: a.key }); console.log(`story folder: ${r.dir}`); return 0; }
  if (sub === 'decide') {
    try { const rec = recordDecision({ cwd: root, key: a.key, who: a.who, said: a.said, about: a.about }); console.log(`${rec.id} recorded for ${a.key}`); return 0; }
    catch (err) { console.error(err.message); return 2; }
  }
  if (sub === 'link') { const rec = linkStory({ cwd: root, key: a.key, kind: a.kind, path: a.path, note: a.note }); console.log(`linked ${rec.kind} ${rec.path}`); return 0; }
  if (sub === 'check') {
    const res = checkStory({ cwd: root, key: a.key });
    console.log(res.problems.length ? res.problems.join('\n') : `${res.dir}: ${res.cases} cases, ${res.decisions} decisions, ${res.links} links, complete`);
    return res.problems.length ? 1 : 0;
  }
  if (sub === 'sync') {
    if (!a.story || !a.artifacts) { console.error('story sync needs --story and --artifacts'); return 2; }
    const r = storySync({ cwd: root, story: a.story, artifacts: a.artifacts });
    console.log(`story ${r.storyChanged ? 'changed' : 'unchanged'}; ${r.artifactChanges.length} artifact(s) changed`);
    for (const f of r.artifactChanges) console.log(`  ${f}`);
    return 0;
  }
  if (sub === 'status') {
    const r = storyStatus({ cwd: root, artifacts: a.artifacts });
    console.log(JSON.stringify(r));
    return r.stale ? 1 : 0;
  }
  console.error('story needs sync or status');
  return 2;
}
