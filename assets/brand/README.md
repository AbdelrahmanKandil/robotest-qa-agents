# The mark

`mark.svg` is the only file that defines the brand. Everything else here is derived from it:

| file | made by | used for |
| --- | --- | --- |
| `mark-dark.svg` | `npm run brand` | the mark with light ink, for any surface that is dark |
| `mark-small.svg`, `mark-small-dark.svg` | `npm run brand` | the simplified drawing, used at 16 and 24 only |
| `banner.svg` | `npm run brand` | a wide lockup, 1200x240, for slides and the site |
| `og.svg` | `npm run brand` | the social card source, 1200x630 |
| `sizes.json` | `npm run brand` | the PNG list below, with what each one is for |
| `favicon-16.png`, `favicon-24.png` | `npm run brand:png` | browser tabs at 1x; the simplified drawing |
| `favicon-32.png`, `favicon-48.png` | `npm run brand:png` | browser tabs at 2x, bookmark bars, taskbar |
| `apple-touch-icon.png` (180) | `npm run brand:png` | iOS home screen, opaque |
| `icon-512.png`, `icon-1024.png` | `npm run brand:png` | PWA manifest, slides, store listings |
| `og.png` (1200x630) | `npm run brand:png` | `og:image`; social platforms do not accept SVG |
| `lockup.png` (1760x352) | `npm run brand:png` | the README hero; GitHub does not draw an SVG inside an HTML `img` tag |

## Swapping the mark

1. Put your mark at `assets/brand/mark.svg`. It must be square (`viewBox="x y N N"`), contain no
   `<text>`, reference nothing remote, and stay under 40 KB. `npm run brand` refuses it otherwise
   and says which rule it broke.
2. `npm run brand` regenerates the SVG outputs and `sizes.json`.
3. `npm run brand:png` regenerates the PNGs. It needs a browser to rasterise; without one it says
   so and leaves the SVG outputs in place.

Nothing else in the repo names a file inside this folder except the site header, the site footer,
the README and the `og:image` tag, and all of them point at `mark.svg`, `mark-dark.svg`,
`banner.svg` or `og.png` by name, not by content. A new mark is one file and two commands.

The mark is two colours, and near-black cells disappear on a dark page, so `mark-dark.svg` carries
the same drawing with the ink set to the light ink. The swap is one CSS rule on the ink's own
attributes, not a second copy of the geometry: a mark whose ink is not `#141414` will not invert,
and the site header would then need its own fix.

`mark.svg` is the owner's own drawing: three orange sources on the left feeding a grid of results
on the right, inked in the RoboTest near-black rather than the tool's own. Its geometry is his and
is not edited here; only the ink is set to the palette.

How it holds up small: at 32px and up the dots, the three connectors and the six cells all read.
At 16px they do not: six cells across fourteen pixels leaves the gaps below a pixel and the grid
becomes one block. So there is a second drawing for 16 and 24, generated from the same file by
the same command: it keeps the three dots and the three connectors, and collapses the grid into
three rows with a gap between them. It is used at 16 and 24 and nowhere else; the mark is the
mark everywhere above that.

Every raster carries a plate, because a near-black mark on a dark tab bar is invisible and the
raster is what every browser that will not take an SVG icon falls back to. The tab sizes use the
dark plate with the light ink, which reads on a light tab bar and on a dark one; the launcher
sizes use a white plate, because a home screen or a store listing expects an app tile. There is
no SVG favicon: a browser renders an SVG icon at whatever size it likes, so it cannot honour the
16px rule, and the raster set can.
