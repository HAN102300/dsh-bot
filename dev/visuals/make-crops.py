#!/usr/bin/env python
"""Derive clean panel captures from the real v0.4.0 screenshots.

Crops away the DSH sidebar / menubar, resizes to 1400px wide and encodes WebP
so README and the npm tarball stay small. Source pixels are untouched.
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / "assets"

# (source screenshot, output name, crop box left, crop box top, target width)
SHOTS = [
    ("screenshot-v040-1.png", "panel-overview.webp", 616, 106, 1400),
    ("screenshot-v040-2.png", "panel-runs.webp", 616, 106, 1400),
    ("screenshot-v040-3.png", "panel-settings.webp", 616, 106, 1400),
    ("screenshot-v040-4.png", "panel-doctor.webp", 616, 106, 1400),
]

for src, dst, left, top, width in SHOTS:
    im = Image.open(ASSETS / src).convert("RGB")
    w, h = im.size
    crop = im.crop((left, top, w, h))
    if crop.width != width:
        crop = crop.resize((width, round(crop.height * width / crop.width)), Image.LANCZOS)
    out = ASSETS / dst
    crop.save(out, "WEBP", quality=86, method=6)
    print(f"{dst}: {crop.size} {out.stat().st_size} bytes")
