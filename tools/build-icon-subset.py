#!/usr/bin/env python3
"""
Builds the SMALL icon font WUfix actually ships.

Bootstrap Icons has ~2000 icons (130 KB font + 86 KB CSS); the app uses about a hundred. This script reads the full set from
tools/icons-source/, keeps only the icons whose names appear in public/js, public/html or public/css, and writes
public/vendor/bootstrap-icons/ (font + CSS). Run it again after you start using a NEW icon in the code:

    pip install fonttools brotli
    python tools/build-icon-subset.py

Icon names are taken from every word in the source files, so dynamic names (e.g. the menu list in js/config/role-menus.js) are found too.
"""
import re
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "tools" / "icons-source"
OUT = ROOT / "public" / "vendor" / "bootstrap-icons"

css = (SRC / "bootstrap-icons.min.css").read_text(encoding="utf-8")
all_icons = {name: int(code, 16) for name, code in re.findall(r'\.bi-([a-z0-9-]+)::before\{content:"\\([0-9a-f]+)"\}', css)}

words = set()
for folder in ("js", "html", "css"):
    for path in (ROOT / "public" / folder).rglob("*"):
        if path.suffix in {".js", ".html", ".css"}:
            words.update(re.findall(r"[a-z0-9]+(?:-[a-z0-9]+)*", path.read_text(encoding="utf-8").lower()))
words.update(re.findall(r"[a-z0-9]+(?:-[a-z0-9]+)*", (ROOT / "public" / "index.html").read_text(encoding="utf-8").lower()))

used = {name: code for name, code in all_icons.items() if name in words or f"bi-{name}" in words}
print(f"{len(used)} of {len(all_icons)} icons are used")

options = subset.Options()
options.flavor = "woff2"
options.layout_features = []
options.name_IDs = [1, 2]
options.notdef_outline = False
options.glyph_names = False
font = TTFont(SRC / "bootstrap-icons.woff2")
subsetter = subset.Subsetter(options)
subsetter.populate(unicodes=sorted(used.values()))
subsetter.subset(font)
font.flavor = "woff2"
(OUT / "fonts").mkdir(parents=True, exist_ok=True)
for old in (OUT / "fonts").glob("*"):
    old.unlink()
font.save(OUT / "fonts" / "bootstrap-icons.woff2")

rules = "".join(f'.bi-{name}::before{{content:"\\{code:x}"}}' for name, code in sorted(used.items()))
header = (
    "/*! Bootstrap Icons v1.11.3 (https://icons.getbootstrap.com/) - MIT license, see LICENSE. "
    "Reduced to the icons WUfix uses by tools/build-icon-subset.py */"
)
base = (
    '@font-face{font-display:block;font-family:bootstrap-icons;src:url("fonts/bootstrap-icons.woff2") format("woff2")}'
    '.bi::before,[class*=" bi-"]::before,[class^=bi-]::before{display:inline-block;font-family:bootstrap-icons!important;'
    "font-style:normal;font-weight:400!important;font-variant:normal;text-transform:none;line-height:1;vertical-align:-.125em;"
    "-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale}"
)
(OUT / "bootstrap-icons.min.css").write_text(header + base + rules, encoding="utf-8")
print("font:", (OUT / "fonts" / "bootstrap-icons.woff2").stat().st_size, "bytes | css:", (OUT / "bootstrap-icons.min.css").stat().st_size, "bytes")
