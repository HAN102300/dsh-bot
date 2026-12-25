#!/usr/bin/env python
"""Render README.md like GitHub (marked + GFM) into a local HTML for visual review.

Usage: python dev/visuals/preview-readme.py [--out <html>] [--marked <dir>]
Requires the optional 'marked' package in a scratch directory (not a repo dependency).
"""
import argparse, os, pathlib, re, subprocess

ROOT = pathlib.Path(__file__).resolve().parents[2]
ap = argparse.ArgumentParser()
ap.add_argument("--out", default=str(ROOT / "dev" / "visuals" / ".preview" / "readme.html"))
ap.add_argument("--marked", default=os.environ.get("MARKED_DIR", ""), help="directory containing the 'marked' npm package")
a = ap.parse_args()

js = (
    "import('file:///' + process.argv[1].replace(/\\\\/g,'/') + '/lib/marked.esm.js').then(async ({marked}) => {"
    " const fs = await import('node:fs');"
    " const src = process.argv[2] === '-' ? fs.readFileSync(0,'utf8') : fs.readFileSync(process.argv[2],'utf8');"
    " process.stdout.write(marked.parse(src,{gfm:true,breaks:false}));"
    "})"
)
if not a.marked:
    raise SystemExit("Pass --marked <dir> or set MARKED_DIR to a directory containing the 'marked' npm package (npm install marked in a scratch dir).")
md_text = (ROOT / "README.md").read_text(encoding="utf-8")
# GitHub-flavoured alerts: > [!NOTE] / [!IMPORTANT] ... -> styled div for preview only
ALERT = re.compile(r"> \[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\n((?:> .*\n?)+)")
COLORS = {"NOTE": "#0969da", "TIP": "#1a7f37", "IMPORTANT": "#8250df", "WARNING": "#9a6700", "CAUTION": "#cf222e"}
LABELS = {"NOTE": "Note", "TIP": "Tip", "IMPORTANT": "Important", "WARNING": "Warning", "CAUTION": "Caution"}
def _inline(s):
    s = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", s)
    s = re.sub(r"`([^`]+)`", r"<code>\1</code>", s)
    return s
def _alert(m):
    kind, body = m.group(1), m.group(2)
    body = " ".join(line[2:].strip() if line.startswith("> ") else line[1:].strip() for line in body.splitlines(True)).strip()
    return f'<div class="alert" style="border-color:{COLORS[kind]}"><p><strong>{LABELS[kind]}</strong></p><p>{_inline(body)}</p></div>\n'
md_text = ALERT.sub(_alert, md_text)
html_body = subprocess.run(
    ["node", "-e", js, a.marked, "-"],
    input=md_text, capture_output=True, text=True, encoding="utf-8", check=True,
).stdout


def fix_src(m):
    p = m.group(2)
    if p.startswith(("http", "data:", "#", "mailto:")):
        return m.group(0)
    return f'{m.group(1)}="{(ROOT / p).as_uri()}"'


html_body = re.sub(r'(src|srcset)="([^"]+)"', fix_src, html_body)
html_body = re.sub(r'href="(\./[^"]+)"', lambda m: 'href="' + (ROOT / m.group(1)[2:]).as_uri() + '"', html_body)

css = """
body{margin:0;background:#fff;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans SC","Microsoft YaHei",sans-serif;color:#1f2328;line-height:1.6;}
.markdown-body{max-width:1012px;margin:0 auto;padding:32px 40px 64px;font-size:16px;}
.markdown-body h1,.markdown-body h2,.markdown-body h3{border-bottom:1px solid #d1d9e0;padding-bottom:.3em;margin-top:24px;margin-bottom:16px;font-weight:600;}
.markdown-body h1{font-size:2em}.markdown-body h2{font-size:1.5em}.markdown-body h3{font-size:1.25em}
.markdown-body p{margin:0 0 16px}
.markdown-body a{color:#0969da;text-decoration:none}.markdown-body a:hover{text-decoration:underline}
.markdown-body img{max-width:100%;box-sizing:content-box}
.markdown-body table{border-collapse:collapse;display:block;width:max-content;max-width:100%;overflow:auto;margin:0 0 16px}
.markdown-body th,.markdown-body td{border:1px solid #d1d9e0;padding:6px 13px}
.markdown-body th{background:#f6f8fa;font-weight:600}
.markdown-body code{background:rgba(175,184,193,.2);border-radius:6px;padding:.2em .4em;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:85%}
.markdown-body pre{background:#f6f8fa;border-radius:6px;padding:16px;overflow:auto}
.markdown-body pre code{background:none;padding:0;font-size:85%}
.markdown-body blockquote{border-left:4px solid #d1d9e0;color:#59636e;margin:0 0 16px;padding:0 1em}
.markdown-body details{border:1px solid #d1d9e0;border-radius:6px;padding:8px 16px;margin:0 0 16px}
.markdown-body summary{cursor:pointer;font-weight:600}
.markdown-body hr{border:0;border-top:1px solid #d1d9e0;margin:24px 0}
.markdown-body div[align=center]{text-align:center}
.markdown-body div[align=center] img{display:inline-block}
.markdown-body p[align=center]{text-align:center}
.markdown-body table td[align=center]{text-align:center}
.markdown-body .alert{border-left:4px solid;padding:8px 16px;margin:0 0 16px;border-radius:4px}
"""
html = (
    '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">'
    '<meta name="viewport" content="width=device-width,initial-scale=1">'
    '<title>README preview · dsh-bot</title><style>' + css + '</style></head><body>'
    '<article class="markdown-body">' + html_body + '</article></body></html>'
)
out = pathlib.Path(a.out)
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(html, encoding="utf-8")
print("wrote", out)
