#!/usr/bin/env python
"""Render dev/visuals/*.html to PNG using local Edge (Playwright) or an SVG via Chromium."""
import argparse, pathlib, sys
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).resolve().parent

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("src", help="html or svg path")
    ap.add_argument("out", help="png output path")
    ap.add_argument("--width", type=int, default=1600)
    ap.add_argument("--height", type=int, default=800)
    ap.add_argument("--scale", type=float, default=2.0)
    ap.add_argument("--query", default="")
    ap.add_argument("--channel", default="msedge")
    a = ap.parse_args()
    src = pathlib.Path(a.src).resolve()
    out = pathlib.Path(a.out).resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True, channel=a.channel)
        ctx = b.new_context(viewport={"width": a.width, "height": a.height}, device_scale_factor=a.scale)
        pg = ctx.new_page()
        url = src.as_uri() + (("?" + a.query) if a.query else "")
        pg.goto(url, wait_until="networkidle")
        pg.wait_for_timeout(300)
        pg.screenshot(path=str(out), full_page=False)
        b.close()
    print("rendered", out)

if __name__ == "__main__":
    main()
