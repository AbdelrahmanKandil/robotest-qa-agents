# Third-party notices

This repository ships two font files so the published documentation works with no network. Both
are under the SIL Open Font License 1.1, which allows them to be bundled and served with the
site. The full licence text for each is beside the file in `tools/site/fonts/`.

| file | family | copyright | licence |
| --- | --- | --- | --- |
| `tools/site/fonts/press-start-2p.woff2` | Press Start 2P | Copyright 2012 The Press Start 2P Project Authors (cody@zone38.net), with Reserved Font Name "Press Start 2P" | SIL OFL 1.1, `tools/site/fonts/OFL-PressStart2P.txt` |
| `tools/site/fonts/vt323.woff2` | VT323 | Copyright 2011, The VT323 Project Authors (peter.hull@oikoi.com) | SIL OFL 1.1, `tools/site/fonts/OFL-VT323.txt` |

Both are the Latin subset published in the Google Fonts repository
(https://github.com/google/fonts/tree/main/ofl/pressstart2p and
https://github.com/google/fonts/tree/main/ofl/vt323). Neither file has been modified: the
subsetting was done by the foundry, not here.

`node tools/verify.mjs` fails if a font listed above is missing, if the stylesheet declares a
face whose file is not in `tools/site/fonts/`, if a copy did not reach `docs/assets/fonts/`, or
if a font has no entry here.
