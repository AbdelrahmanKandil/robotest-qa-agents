// The sidebar, the landing page and the number-claims check all read this one list, so a page
// added here appears everywhere and the count of learn steps cannot disagree with itself.
export const NAV_GROUPS = [
  { label: 'Start here', links: [
    { slug: 'index', title: 'Overview' },
    { slug: 'README', title: 'README' },
  ] },
  { label: 'Learn, in order', links: [
    { slug: '11-commands', title: 'Install the squad', n: '01' },
    { slug: '03-harness', title: 'Write one task file', n: '02' },
    { slug: '06-test-design', title: 'Design tests that can fail', n: '03' },
    { slug: '09-pipeline', title: 'Run the pipeline', n: '04' },
    { slug: '05-false-green', title: 'Audit your own suite', n: '05' },
    { slug: '07-ci', title: 'Put the gate in CI', n: '06' },
    { slug: '16-test-results', title: 'Read the first report', n: '07' },
  ] },
  { label: 'How it works', links: [
    { slug: '01-architecture', title: 'Architecture' },
    { slug: '02-orchestrator', title: 'The orchestrator' },
    { slug: '04-adapters', title: 'One source, five CLIs' },
    { slug: '14-evidence', title: 'Evidence' },
    { slug: '15-evals', title: 'Evals' },
  ] },
  { label: 'Running it', links: [
    { slug: '10-integrations', title: 'Integrations' },
    { slug: '12-hooks', title: 'Hooks' },
    { slug: '13-security', title: 'Security' },
    { slug: '17-story-folder', title: 'The story folder' },
    { slug: '18-explore', title: 'Exploratory runs' },
    { slug: '19-pocket', title: 'qa-pocket' },
  ] },
  { label: 'Reference', links: [
    { slug: '08-extending', title: 'Extend the squad' },
    { slug: '20-code-standard', title: 'Code standard' },
    { slug: '21-instruction-style', title: 'How we write instructions' },
  ] },
];

// The learn path is the one group a reader is meant to walk in order.
export const LEARN = NAV_GROUPS.find((g) => g.label.startsWith('Learn')).links;

// The estimate on the landing page, by slug. A step without one gets a plain default, so adding
// a step to LEARN never leaves a hole in the landing page.
const MINUTES = {
  '11-commands': '~2 min',
  '03-harness': '~5 min',
  '06-test-design': '~10 min',
  '09-pipeline': '~5 min',
  '05-false-green': '~10 min',
  '07-ci': '~5 min',
  '16-test-results': '~10 min',
};
export const LEARN_STEPS = LEARN.map((link) => ({ ...link, est: MINUTES[link.slug] ?? '~5 min' }));
