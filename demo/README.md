# The demo video

`assets/demo/audit-demo.mp4` (15s, 1080x848) and `.gif` are rendered from the real output
of two audit runs, not typed by hand and not screen-recorded.

```bash
# 1. capture the real output of both runs
node harness/cli.mjs audit --cwd examples/bookstore-api \
  --suite "node --test tests/weak.test.mjs" \
  --mutations examples/bookstore-api/mutations.json --label weak > demo/out/weak.txt
node harness/cli.mjs audit --cwd examples/bookstore-api \
  --suite "node --test tests/strong.test.mjs" \
  --mutations examples/bookstore-api/mutations.json --label strong > demo/out/strong.txt

# 2. render frames from those two files, then encode
python3 demo/render.py
ffmpeg -framerate 24 -i demo/frames/%05d.png -c:v libx264 -pix_fmt yuv420p -crf 20 \
  -movflags +faststart assets/demo/audit-demo.mp4
```

`render.py` parses `demo/out/*.txt`, so the ids, statuses and the trust numbers in the video
are the harness's own output. It refuses to render a line wider than the frame, which is why
the long summary lines wrap instead of running off the edge.

Timing lives in the event list at the top of `render.py`: change a hold there and re-render.
