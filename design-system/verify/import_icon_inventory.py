"""Refresh the historical icon index from the eight experiments; no runtime dependency."""
import hashlib
import json
import re
import subprocess
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

PROJECT = Path(__file__).resolve().parents[1]
SITE = PROJECT / "site"
BASE = Path(sys.argv[1] if len(sys.argv) == 2 else PROJECT.parent).resolve()
MAPPED = {row[0]: row[4] for row in json.loads((PROJECT / "spec/standards.json").read_text(encoding="utf-8"))["experiments"]}
EXPS = list(MAPPED)
SVG = re.compile(r"<svg\b([^>]*?)>.*?</svg\s*>", re.I | re.S)
CONTROL = re.compile(r"icon|glyph|aria-hidden\s*=\s*['\"]true|width\s*=\s*['\"](?:16|18|20|22|24|28|32|36|40|44|48)['\"]", re.I)
BUTTON = re.compile(r"<(?:button|label)\b[^>]*>(?:(?!</(?:button|label)>).){0,180}$", re.I | re.S)
GEOMETRY = {"svg", "g", "path", "circle", "ellipse", "rect", "line", "polyline", "polygon", "defs", "mask", "clipPath", "title", "linearGradient", "radialGradient", "stop"}
ATTRS = {"viewBox", "d", "cx", "cy", "r", "rx", "ry", "x", "y", "x1", "x2", "y1", "y2", "width", "height", "transform", "points", "fill", "fill-rule", "fill-opacity", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-opacity", "opacity", "id", "mask", "clip-path", "offset", "stop-color", "stop-opacity", "gradientUnits", "gradientTransform"}
SKIP = {"dist", "vendor", "references", "archive", "docs", "tests", "tooling", "previews", "review", "benchmarks"}

def local(name):
    return name.rsplit("}", 1)[-1]

def preview_svg(fragment):
    if any(token in fragment.lower() for token in ("<!doctype", "<!entity")):
        return None
    try:
        root = ET.fromstring(fragment)
    except ET.ParseError:
        return None
    if local(root.tag) != "svg" or chr(36) + "{" in fragment:
        return None
    root.set("viewBox", root.get("viewBox", "0 0 24 24"))
    def keep_shape(node):
        node.tag = local(node.tag)
        for key, value in list(node.attrib.items()):
            if key not in ATTRS or ("url(" in value and not re.fullmatch(r"url\(#[-\w:.]+\)", value)):
                del node.attrib[key]
        for child in list(node):
            if local(child.tag) not in GEOMETRY:
                node.remove(child)
            else:
                keep_shape(child)
    keep_shape(root)
    if not any(node.tag in {"path", "circle", "ellipse", "rect", "line", "polyline", "polygon"} for node in root.iter()):
        return None
    for key in ("width", "height"):
        root.attrib.pop(key, None)
    root.set("xmlns", "http://www.w3.org/2000/svg")
    return ET.tostring(root, encoding="utf-8")

def save_preview(asset, suffix):
    if not asset:
        return None
    digest = hashlib.sha256(asset).hexdigest()[:20]
    relative = "icon-samples/" + digest + suffix
    (SITE / relative).write_bytes(asset)
    return relative

def file_asset(path):
    lower = path.as_posix().lower()
    words = "icon" in lower or "lamp-heads/" in lower
    ui_file = "/city-night/assets/ui/" in lower or "/solar-lunar-eclipses/assets/ui/" in lower
    return (words or ui_file) and path.suffix.lower() in {".svg", ".png", ".webp"}

(SITE / "icon-samples").mkdir(exist_ok=True)
tracked = subprocess.check_output(["git", "-C", str(BASE), "ls-files", "-z", "--", "experiments"], text=False).decode("utf-8").split("\x00")
rows = []
seen = set()
for path_str in sorted(filter(None, tracked)):
    path = Path(path_str)
    if path.parts[1] not in EXPS or any(part in SKIP for part in path.parts):
        continue
    source = BASE / path
    experiment = path.parts[1]
    if not source.is_file():
        continue
    if file_asset(path):
        asset = preview_svg(source.read_text(encoding="utf-8-sig")) if path.suffix.lower() == ".svg" else source.read_bytes()
        rows.append({"experiment": experiment, "name": path.stem, "source": path.as_posix(),
                     "kind": "现有 SVG 文件" if path.suffix == ".svg" else "现有位图",
                     "preview": save_preview(asset, path.suffix.lower())})
        continue
    if path.suffix.lower() not in {".html", ".js", ".mjs"}:
        continue
    if path.suffix.lower() == ".html" and path.relative_to(Path("experiments") / experiment).as_posix() != MAPPED[experiment]:
        continue
    if any(term in path.name.lower() for term in (".min.", "standalone", "legacy", "archive", "backup", "test-", "preview", "orbit-overview")):
        continue
    if source.stat().st_size > 2_000_000:
        continue
    contents = source.read_text(encoding="utf-8-sig", errors="replace")
    for match in SVG.finditer(contents):
        nearby = contents[max(0, match.start() - 200):match.start()]
        if not (CONTROL.search(match.group(1)) or BUTTON.search(nearby)):
            continue
        asset = preview_svg(match.group())
        if not asset and not re.search(r"<(?:use|path|rect|circle|polygon|polyline|ellipse|line)\b|\$[{]", match.group()):
            continue
        key = (experiment, hashlib.sha256(asset or match.group().encode()).digest())
        if key in seen:
            continue
        seen.add(key)
        name = re.search(r"(?:aria-label|title)\s*=\s*['\"]([^'\"\${}]{2,48})['\"]", match.group(1))
        line = contents.count("\n", 0, match.start()) + 1
        rows.append({"experiment": experiment, "name": name[1] if name else path.name + " · " + str(line),
                     "source": path.as_posix() + ":" + str(line), "kind": "内联 SVG" if asset else "运行时模板 · 待回看",
                     "preview": save_preview(asset, ".svg")})
used = {row["preview"] for row in rows}
for stale in (SITE / "icon-samples").iterdir():
    if stale.is_file() and re.fullmatch(r"[0-9a-f]{20}\.(?:svg|png|webp)", stale.name) and "icon-samples/" + stale.name not in used:
        stale.unlink()
rows.sort(key=lambda item: (EXPS.index(item["experiment"]), item["preview"] is None, item["source"]))
(SITE / "icon-inventory.json").write_text(json.dumps(rows, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"{len(rows)} observations across {len({row['experiment'] for row in rows})} experiments; {sum(item['preview'] is None for item in rows)} require runtime review.")
