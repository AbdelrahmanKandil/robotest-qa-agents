// The only place where tool-specific vocabulary lives.
//
// Canonical capability -> each tool's native name. When a vendor renames a tool or a
// model, this file changes and nothing else does. Every entry is checked by
// tools/verify.mjs against the field list documented for that tool.

export const CAPABILITIES = ['read', 'edit', 'shell', 'web', 'delegate'];

export const claude = {
  tools: {
    read: ['Read', 'Grep', 'Glob'],
    edit: ['Edit', 'Write'],
    shell: ['Bash'],
    web: ['WebFetch', 'WebSearch'],
    delegate: ['Task'],
  },
  models: { fast: 'haiku', standard: 'sonnet', deep: 'opus' },
};

export const codex = {
  // Codex custom agents cannot override sandbox or approval policy; the closest honest
  // mapping for "no shell" is disabling the shell feature flag.
  features: { shell: 'features.shell_tool' },
  models: {
    fast: { model: 'gpt-6-luna', effort: 'low' },
    standard: { model: 'gpt-6.2-sol', effort: 'medium' },
    deep: { model: 'gpt-6.3-astra', effort: 'high' },
  },
};

export const antigravity = {
  tools: {
    read: ['view_file', 'grep_search', 'find_by_name'],
    edit: ['edit_file'],
    shell: ['run_command'],
    web: ['search_web', 'read_url'],
    delegate: ['define_subagent'],
  },
  models: { fast: 'flash', standard: 'pro', deep: 'pro' },
};

export const opencode = {
  // v2 permission actions, denied for the capabilities an agent does not have.
  denyAction: { edit: 'edit', shell: 'shell', delegate: 'subagent' },
};

export const cursor = {
  // Cursor has a single write switch: readonly, derived from the edit capability.
};
