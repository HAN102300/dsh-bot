#!/usr/bin/env python
"""Convert rendered PNG banners (hero-light.png / hero-dark.png) to WebP and remove the PNG.

Usage: python dev/visuals/to-webp.py assets/hero-light.png assets/hero-dark.png
"""
import sys
from pathlib import Path
from PIL import Image

for raw in sys.argv[1:]:
    src = Path(raw)
    out = src.with_suffix(".webp")
    im = Image.open(src).convert("RGB")
    im.save(out, "WEBP", quality=90, method=6)
    src.unlink()
    print(f"{out.name}: {im.size} {out.stat().st_size} bytes")
