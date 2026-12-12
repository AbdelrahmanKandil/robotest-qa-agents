// The handoff contract: every agent ends its turn with one fenced json block.
// The harness reads the last block that has an "agent" key, so prose cannot fake a result.
export function extractVerdict(text) {
  if (!text) return null;
  const blocks = [...text.matchAll(/```json\s*\n([\s\S]*?)```/g)].map((m) => m[1]);
  for (const block of blocks.reverse()) {
    try {
      const parsed = JSON.parse(block);
      if (parsed && typeof parsed === 'object' && 'agent' in parsed) return parsed;
    } catch { /* not the block we want */ }
  }
  // Fall back to a bare trailing JSON object, which some CLIs print without fences.
  const bare = text.trim().match(/\{[\s\S]*\}\s*$/);
  if (bare) {
    try {
      const parsed = JSON.parse(bare[0]);
      if (parsed && 'agent' in parsed) return parsed;
    } catch { /* ignore */ }
  }
  return null;
}
