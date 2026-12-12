import { request, bearer } from '../http.mjs';
import { missing } from '../env.mjs';

// Figma has three doors, checked 2026-12-12 against developers.figma.com/docs/figma-mcp-server:
//   1. the remote MCP server at https://mcp.figma.com/mcp (recommended, OAuth, no desktop app);
//   2. the desktop MCP server at http://127.0.0.1:3845/mcp, which needs Figma Desktop open
//      and a Dev or Full seat on a paid plan;
//   3. the REST API with a personal access token (file_read), which is what CI uses.
// The harness tries MCP first and falls back to the token.
export const figma = {
  id: 'figma',
  role: 'design',
  label: 'Figma',
  login: 'Personal access token (file_read) in FIGMA_TOKEN; file key in the URL or FIGMA_FILE_KEY.',
  env: ['FIGMA_TOKEN'],
  mcp: { url: 'https://mcp.figma.com/mcp', oauth: true, tools: { getFrame: 'get_design_context' }, desktop: 'http://127.0.0.1:3845/mcp' },
  async getFile(env, fileKey, nodeIds = []) {
    const gone = missing(env, this.env);
    if (gone.length) throw new Error(`figma: missing ${gone.join(', ')}`);
    const q = nodeIds.length ? `?ids=${nodeIds.join(',')}&depth=4` : '?depth=2';
    return request(`https://api.figma.com/v1/files/${encodeURIComponent(fileKey)}${q}`, {
      headers: { authorization: bearer(env.FIGMA_TOKEN) },
    });
  },
  // A frame becomes facts a test can assert, not an image: the copy, the controls, the
  // states. Everything here is derived from the document tree.
  factsFromNode(node) {
    const texts = [];
    const controls = [];
    const walk = (n) => {
      if (!n) return;
      if (n.type === 'TEXT' && n.characters) texts.push(n.characters.trim());
      if (['INSTANCE', 'COMPONENT'].includes(n.type) && n.name) controls.push(n.name);
      for (const child of n.children ?? []) walk(child);
    };
    walk(node);
    return {
      frame: node?.name ?? null,
      frameId: node?.id ?? null,
      texts: [...new Set(texts)],
      controls: [...new Set(controls)],
      size: node?.absoluteBoundingBox ? { w: Math.round(node.absoluteBoundingBox.width), h: Math.round(node.absoluteBoundingBox.height) } : null,
    };
  },
};
