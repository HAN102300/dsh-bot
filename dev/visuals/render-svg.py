#!/usr/bin/env python
"""Rasterize an SVG via local Edge to a PNG for visual review."""
import pathlib, sys
from playwright.sync_api import sync_playwright
src = pathlib.Path(sys.argv[1]).resolve()
out = pathlib.Path(sys.argv[2]).resolve()
w = int(sys.argv[3]) if len(sys.argv) > 3 else 1440
h = int(sys.argv[4]) if len(sys.argv) > 4 else 940
scale = float(sys.argv[5]) if len(sys.argv) > 5 else 1.5
html = '<!doctype html><html><body style="margin:0;background:#fff">' + src.read_text(encoding='utf-8') + '</body></html>'
with sync_playwright() as p:
    b = p.chromium.launch(headless=True, channel='msedge')
    ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=scale)
    pg = ctx.new_page()
    pg.set_content(html, wait_until='load')
    pg.wait_for_timeout(400)
    pg.screenshot(path=str(out))
    b.close()
print('rendered', out)
