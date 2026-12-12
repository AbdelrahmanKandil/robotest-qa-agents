# qa-pocket: your agents from your phone

A run takes eleven minutes. You are not at the desk for eight of them. qa-pocket puts the
terminal on your phone so you can read what the agent is doing, answer an approval prompt,
and leave again.

## The mechanism, and why it is this one

qa-pocket holds the **terminal**, not the agent.

```
tmux session  ->  capture-pane  ->  the phone
              <-  send-keys     <-
```

Every agent CLI ends up writing to a pane and reading keys from it. So Claude Code, Codex,
Cursor, Antigravity, OpenCode and a plain shell all work with no per-vendor integration, no
plugin, no SDK and nothing to keep in step with a vendor release. A contributor installs
`tmux` and nothing else: no native modules, no websocket library, no mobile app.

```bash
tmux new -s agent          # then start your agent inside it, as usual
node pocket/cli.mjs        # prints the URL and a pairing code
```

If `tmux` is missing, qa-pocket says so and exits before starting anything. It does not
half-run.

## Pairing

The server prints a short code. You open the URL on the phone, type the code, and that
device gets its own token. Tokens are per device and revocable:

```bash
curl -s -X POST localhost:7717/api/devices/revoke -H 'x-pocket-token: <token>' \
  -d '{"id":"<device id>"}' -H 'content-type: application/json'
```

A wrong code is refused, and eight wrong codes in a minute stops the endpoint for a minute.

A QR is printed only when `qrencode` is installed. qa-pocket does not vendor a QR encoder,
because a hand-written one that nobody can scan is worse than a URL you type once.

## The phone screen

Three things, sized for a 390px viewport:

- **Sessions**: every tmux session on the host, with a dot for working, waiting or idle.
- **The pane**: the real scrollback from `capture-pane`, refreshed while the page is open.
  It follows the tail unless you have scrolled up, and starts following again when you
  return to the bottom.
- **The key bar**: Enter, Esc, Ctrl-C, Tab, the four arrows, plus a sticky **Ctrl** so
  Ctrl-C, Ctrl-D and Ctrl-L are one tap away, and a text field for a reply. The keys are an
  allowlist: the phone can send `Enter`, it cannot send `rm -rf /`.

## Turn end, and approval

The pane is classified every second into `working`, `waiting` or `idle`:

- `waiting` when the tail matches an approval prompt: `(y/n)`, a numbered `❯ 1.` choice,
  "do you want to proceed", "allow this command", "press enter to continue".
- `working` when the tail shows a spinner or "esc to interrupt".
- `idle` when the output has not changed for the idle window (`--idle-ms`, four seconds by
  default).

A move into `waiting` or `idle` is worth a notification; a move back into `working` is not.

**Where this is wrong.** It is a heuristic over text, so: an agent that prints one of those
phrases as part of its own output will read as waiting; a prompt that has scrolled out of
the captured tail is invisible; a full-screen TUI that redraws constantly can read as
working when it is waiting for you. It is a prompt to look, not a guarantee.

## The webhook

In-browser notifications do not work reliably on iOS unless the page has been added to the
home screen, so qa-pocket also posts to one outbound webhook:

```bash
node pocket/cli.mjs --webhook https://hooks.slack.com/services/T.../B.../xxx
node pocket/cli.mjs --webhook 'https://api.telegram.org/bot<token>/sendMessage?chat_id=<id>'
```

Slack gets `{text}`; Telegram gets `{chat_id, text}` with the id taken from the URL; anything
else gets the raw `{session, state, reason}` JSON. What was tested is the payload shape and
the failure path, against a local HTTP server in `tests/pocket.test.mjs`. No live Slack or
Telegram workspace was messaged from this repo.

## The security boundary

- **Localhost by default.** The server binds `127.0.0.1` unless you pass `--lan`.
- **`--lan` is a decision you make, not a default.** It prints what it means: anyone on that
  network who has the code can pair a device.
- **Plain HTTP.** There is no TLS here. On a LAN you do not control, someone can read the
  traffic.
- **No tunnel.** qa-pocket ships no public exposure. If you want it from outside, put it
  behind Tailscale or an SSH tunnel yourself; that is your perimeter, and it stays yours.
- **Tokens live in memory.** Restart the server and every device has to pair again. Nothing
  is written to disk.

**What it does not protect against.** A device that has already paired and is not revoked; a
shoulder behind you reading the pane, which contains everything your agent has printed,
including secrets it echoed; a malicious process already running as you, which can read the
same panes with or without qa-pocket. It is a remote control for a terminal you own, not a
sandbox.

## Tests

```bash
node --test tests/pocket.test.mjs
```

Twelve tests: the classifier on waiting, working and idle panes, the notification rule, the
webhook payloads for Slack, Telegram and generic, a refused Telegram webhook with no
`chat_id`, a real POST to a local server, and the server itself driven over HTTP: wrong code
refused, token required, allowlisted keys only, device revoked, page served without a token.
