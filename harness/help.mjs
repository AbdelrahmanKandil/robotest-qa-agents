// The usage text. One string, so a new command is documented in one place.
export const HELP = `rqa - QA squad harness

  rqa run          --task <task.json> --tool <claude|codex|cursor|opencode|antigravity|stub>
                   [--cwd <dir>] [--out <dir>] [--stub <transcript>] [--timeout <s>] [--dry-run]
  rqa audit        --cwd <dir> --suite "<command>" --mutations <file.json> [--label <name>] [--min <0-1>] [--json]
  rqa review add   --kind <artifact|test|code|heal|run> --verdict <approved|changes-requested|noted>
                   --summary "<one line>" [--artifact <path>] [--findings <file.json>]
  rqa review list  [--artifact <path>] [--kind <k>] [--since <iso>] [--json]
  rqa story open   --key <KEY>
  rqa story decide --key <KEY> --who <name> --said "<their words>" [--about <topic>]
  rqa story link   --key <KEY> --kind <test|run|evidence|review|eval> --path <path>
  rqa story check  --key <KEY>
  rqa story sync   --story <path> --artifacts <dir>
  rqa story status --artifacts <dir>
  rqa hooks install [--git-only]
  rqa integrations check [--json]
  rqa integrations test --provider <id> [--story KEY | --query "text"] [--prefer mcp|api]
  rqa pull         --story <KEY> | --design <figma url> [--prefer mcp|api]
  rqa push         --provider <xray|zephyr|azure-test-plans|clickup> --story <key> --cases <file> --run <report.json> [--execute]
  rqa report       --run <dir> [--json]
  rqa eval run     --suite <suite.json> [--runs 3] [--degrade] [--target <module.mjs>] [--json]
  rqa evidence collect [--out .qa/evidence]     per-test screenshots and videos, indexed
  rqa evidence prune [--keep-days 7] [--max-mb 500]
  rqa config check
  rqa security scan [--kinds secrets,static,deps,container,iac,dynamic] [--target <url>] [--json]
  rqa tools
`;
