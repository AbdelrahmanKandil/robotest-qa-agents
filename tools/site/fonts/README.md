# Site fonts

Two pixel fonts, self-hosted, because the published site has to work with no network: a
webfont request to someone else's CDN would mean the docs render in a fallback face the first
time a reader opens a page, and not at all when they are offline.

| file | face | used for | licence |
| --- | --- | --- | --- |
| `press-start-2p.woff2` | Press Start 2P | page titles, section headings, panel labels, buttons, table headers | OFL 1.1, `OFL-PressStart2P.txt` |
| `vt323.woff2` | VT323 | body copy, navigation, tables, the landing page | OFL 1.1, `OFL-VT323.txt` |

Both are the Latin subset from Google Fonts, taken from the SIL Open Font License release of
each family. `THIRD_PARTY_NOTICES.md` at the repository root is the entry a reader is meant to
find; the licence files here are the full text.

Press Start 2P is uppercase-shaped and very wide, so it is used only where a short string has
to be read: a heading, a label, a button. Body copy is VT323, which is a pixel face that stays
legible at 20px, and code is a real monospace, because a pixel font in a command is a guessing
game about which glyph is which.

`node tools/verify.mjs` fails if a font listed here is missing, if the stylesheet declares a
face whose file is not in this folder, or if a copy did not reach `docs/assets/fonts/`.
