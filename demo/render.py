#!/usr/bin/env python3
"""Render the audit demo from the real output of two audit runs.

    node harness/cli.mjs audit --cwd examples/bookstore-api \
        --suite "node --test tests/weak.test.mjs" \
        --mutations examples/bookstore-api/mutations.json --label weak  > demo/out/weak.txt
    ... same with strong.test.mjs > demo/out/strong.txt

    python3 demo/render.py

Nothing here is typed by hand: the ids, statuses and the trust numbers are parsed out of
the two captured outputs, so the video cannot drift from what the harness prints.
"""
import os, re, subprocess, sys
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "frames")
W, H = 1080, 848   # cropped to the content: the terminal, no dead space under the last line
BG = (11, 15, 20)
CHROME = (22, 27, 34)
TEXT = (201, 209, 217)
DIM = (139, 148, 158)
GREEN = (63, 185, 80)
AMBER = (240, 136, 62)
RED = (255, 123, 114)
WHITE = (240, 246, 252)

MONO = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"
MONO_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf"
FONT = ImageFont.truetype(MONO, 30)
FONT_B = ImageFont.truetype(MONO_BOLD, 30)
BIG = ImageFont.truetype(MONO_BOLD, 44)
SMALL = ImageFont.truetype(MONO, 24)
LINE_H = 44
PAD = 52
TOP = 96
VIEW = (H - TOP - 40) // LINE_H


def parse(path):
    rows, summary = [], ""
    for line in open(path, encoding="utf-8").read().splitlines():
        if not line.strip():
            continue
        if re.match(r"^(weak|strong): trust", line):
            summary = line.strip()
            continue
        m = re.match(r"^(\S+)\s{2,}(caught|SURVIVED|error)\s{2,}(.*)$", line)
        if m:
            rows.append(m.groups())
    if not rows or not summary:
        sys.exit(f"could not parse {path}")
    return rows, summary


weak_rows, weak_sum = parse(os.path.join(HERE, "out/weak.txt"))
strong_rows, strong_sum = parse(os.path.join(HERE, "out/strong.txt"))

CMD1 = ['$ node harness/cli.mjs audit \\',
        '    --cwd examples/bookstore-api \\',
        '    --suite "node --test tests/weak.test.mjs" \\',
        '    --mutations examples/bookstore-api/mutations.json']
CMD2 = ['$ node harness/cli.mjs audit \\',
        '    --cwd examples/bookstore-api \\',
        '    --suite "node --test tests/strong.test.mjs" \\',
        '    --mutations examples/bookstore-api/mutations.json']

def wrap(text, width=52):
    """Terminal-style wrap: a long line becomes continuation lines, no indent, same text."""
    words, out, cur = text.split(' '), [], ''
    for w in words:
        if not cur:
            cur = w
        elif len(cur) + 1 + len(w) <= width:
            cur += ' ' + w
        else:
            out.append(cur)
            cur = w
    out.append(cur)
    return out


# events: (kind, payload, colour, seconds after the previous event)
ev = []
def add(kind, payload="", colour=TEXT, hold=0.0):
    ev.append((kind, payload, colour, hold))

# The loop opens on the weak result, not on an empty prompt. A hero image whose first frame
# is a blank terminal reads as broken, so the screen is already populated when it starts and
# the last frame is the card, which means the loop never returns to nothing either.
for line in CMD1:
    add("seed", line, WHITE)
for mid, status, detail in weak_rows:
    colour = AMBER if status == "SURVIVED" else GREEN
    add("seed", f"{mid:<19}{status:<10}{detail}", colour)
weak_pieces = wrap(weak_sum)
for piece in weak_pieces:
    add("seed", piece, RED)
add("wait", hold=2.8)

for line in CMD2:
    add("type", line, WHITE, 0.004 * len(line))
add("wait", hold=0.2)
for mid, status, detail in strong_rows:
    add("out", f"{mid:<19}{status:<10}{detail}", GREEN, 0.22)
add("wait", hold=0.2)
for i, piece in enumerate(wrap(strong_sum)):
    add("out", piece, GREEN, 1.8 if i == len(wrap(strong_sum)) - 1 else 0.12)
add("card", hold=4.0)

# build a frame list: (lines_on_screen, cursor_on, card_alpha)
frames = []
lines = []
typed = ""
card_alpha = 0.0
FPS = 24
for kind, payload, colour, hold in ev:
    if kind == "type":
        for i, ch in enumerate(payload):
            typed += ch
            if i % 2 == 0:
                frames.append((lines + [(typed, colour)], True, 0.0))
    elif kind == "out":
        lines.append((payload, colour))
        frames.append((lines[:], True, 0.0))
    elif kind == "seed":
        # part of the opening state: on screen from frame 0, no frame of its own
        lines.append((payload, colour))
        continue
    elif kind == "wait":
        pass
    elif kind == "card":
        for i in range(int(hold * FPS)):
            card_alpha = min(1.0, card_alpha + 1 / (0.5 * FPS))
            frames.append((lines[:], False, card_alpha))
        continue
    if kind == "type":
        lines.append((typed, colour)); typed = ""
    n = max(1, int(hold * FPS))
    for _ in range(n):
        frames.append((lines[:], True, 0.0))

def draw_terminal(lines, cursor_on, card_alpha):
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, W, 62], fill=CHROME)
    for i, c in enumerate([(255, 95, 86), (255, 189, 46), (39, 201, 63)]):
        d.ellipse([26 + i * 34, 22, 42 + i * 34, 38], fill=c)
    d.text((W - 240, 20), "robotest-qa-agents · audit", font=SMALL, fill=DIM)
    visible = lines[-VIEW:]
    y = TOP
    for text, colour in visible:
        d.text((PAD, y), text, font=FONT, fill=colour)
        y += LINE_H
    if cursor_on and visible:
        last = visible[-1][0]
        x = PAD + d.textlength(last, font=FONT)
        d.rectangle([x + 4, y - LINE_H + 6, x + 20, y - 6], fill=TEXT)
    if card_alpha > 0:
        overlay = Image.new("RGB", (W, H), BG)
        od = ImageDraw.Draw(overlay)
        od.text((PAD, 400), "both suites pass.", font=BIG, fill=WHITE)
        od.text((PAD, 480), "only one would have noticed", font=BIG, fill=WHITE)
        od.text((PAD, 560), "a discount on an order", font=BIG, fill=AMBER)
        od.text((PAD, 640), "that should not get one.", font=BIG, fill=AMBER)
        od.text((PAD, 780), "robotest-qa-agents · trust = mutations caught / applied", font=SMALL, fill=DIM)
        img = Image.blend(img, overlay, card_alpha)
    return img

# Fail loudly rather than shipping a frame with text running off the edge.
_probe = ImageDraw.Draw(Image.new("RGB", (10, 10)))
_all = ([c for c in CMD1 + CMD2]
        + [f"{m:<19}{s:<10}{d}" for m, s, d in weak_rows + strong_rows]
        + wrap(weak_sum) + wrap(strong_sum))
_widest = max(_probe.textlength(t, font=FONT) for t in _all)
if _widest > W - 2 * PAD:
    sys.exit(f"a line is {int(_widest)}px wide, the frame allows {W - 2 * PAD}")

os.makedirs(OUT, exist_ok=True)
for f in os.listdir(OUT):
    os.remove(os.path.join(OUT, f))
for i, (lines, cursor, alpha) in enumerate(frames):
    draw_terminal(lines, cursor and (i // 6) % 2 == 0, alpha).save(os.path.join(OUT, f"{i:05d}.png"))
print(f"{len(frames)} frames, {len(frames)/FPS:.1f}s")
