// One outbound webhook, because in-browser notifications are not dependable on iOS unless
// the page is installed to the home screen. Slack and Telegram both take a JSON POST, so
// the same function covers them; anything else gets the raw JSON.

export function webhookKind(url) {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.hostname === 'hooks.slack.com') return 'slack';
    if (u.hostname === 'api.telegram.org') return 'telegram';
    return 'generic';
  } catch {
    return null;
  }
}

export function webhookBody(kind, { session, state, reason, text }) {
  const line = `${session ? `[${session}] ` : ''}${state}${reason ? ` - ${reason}` : ''}`;
  const body = text ? `${text}\n${line}` : line;
  if (kind === 'slack') return { text: body };
  if (kind === 'telegram') return { chat_id: null, text: body }; // filled from the URL
  return { text: body, session, state, reason };
}

/**
 * @returns {Promise<{ok:boolean, kind?:string, status?:number, skipped?:string, error?:string}>}
 */
export async function send(url, msg, { fetchImpl = globalThis.fetch } = {}) {
  const kind = webhookKind(url);
  if (!kind) return { ok: false, skipped: 'no webhook configured' };
  const body = webhookBody(kind, msg);
  if (kind === 'telegram') {
    const chat = new URL(url).searchParams.get('chat_id');
    if (!chat) return { ok: false, error: 'a Telegram webhook needs ?chat_id=<id> on the bot URL' };
    body.chat_id = chat;
  }
  try {
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    return { ok: res.ok, kind, status: res.status };
  } catch (err) {
    return { ok: false, kind, error: err.message };
  }
}
