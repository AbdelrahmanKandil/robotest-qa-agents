// The one place a request leaves the process. No dependencies: Node 20+ has fetch.
export class HttpError extends Error {
  constructor(message, { status, url, body } = {}) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.url = url;
    this.body = body;
  }
}

export async function request(url, { method = 'GET', headers = {}, body, timeoutMs = 20000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method,
      headers: { accept: 'application/json', ...headers },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await res.text();
    let parsed = null;
    try { parsed = text ? JSON.parse(text) : null; } catch { parsed = text; }
    if (!res.ok) {
      throw new HttpError(`${method} ${url} -> ${res.status}`, { status: res.status, url, body: parsed });
    }
    return parsed;
  } catch (err) {
    if (err instanceof HttpError) throw err;
    if (err.name === 'AbortError') throw new HttpError(`${method} ${url} timed out after ${timeoutMs}ms`, { url });
    throw new HttpError(`${method} ${url} -> ${err.message}`, { url });
  } finally {
    clearTimeout(timer);
  }
}

export const basic = (user, pass) => 'Basic ' + Buffer.from(`${user}:${pass}`).toString('base64');
export const bearer = (token) => `Bearer ${token}`;
