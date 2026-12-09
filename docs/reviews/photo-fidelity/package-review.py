"""Create a portable offline copy of the completed native-render review."""
import argparse
import hashlib
import json
import zipfile
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit


class Targets(HTMLParser):
    def __init__(self):
        super().__init__()
        self.targets = set()

    def handle_starttag(self, tag, attrs):
        for key, value in attrs:
            if key not in {"href", "src", "poster", "data-clip"} or not value:
                continue
            u = urlsplit(value)
            if not u.netloc and not u.scheme and u.path:
                self.targets.add(unquote(u.path))


def package(root, target):
    root = root.resolve(strict=True)
    target = target.resolve()
    if root in target.parents:
        raise ValueError("Write the portable archive outside its source directory")
    names = sorted(p.relative_to(root).as_posix() for p in root.rglob("*")
                   if p.is_file() and p.suffix not in {".part", ".tmp"}
                   and ".next" not in p.parts)
    wanted = {"index.html", "sources.json", "REVIEW.md", "checks/gallery-index.json"}
    for scene in ("daylight", "broken", "sunset"):
        for arm in ("original", "previous", "candidate"):
            wanted.update(f"{arm}/{scene}/{f}" for f in ("manifest.json", "still.png", "track.json", "flight.mp4"))
        for base in ("original", "previous"):
            wanted.add(f"compare/{base}-vs-candidate/{scene}.mp4")
    missing = wanted.difference(names)
    if missing:
        raise ValueError("Incomplete media: " + ", ".join(sorted(missing)))
    links = []
    for name in names:
        f = root / name
        if f.suffix != ".html":
            continue
        page = Targets()
        page.feed(f.read_text(encoding="utf-8"))
        for rel in page.targets:
            dst = (f.parent / rel).resolve(strict=True)
            if root not in dst.parents or dst.relative_to(root).as_posix() not in names:
                raise ValueError(f"Missing offline target in {name}: {rel}")
            links.append((name, rel))
    with zipfile.ZipFile(target, "w", allowZip64=True) as z:
        for name in names:
            f = root / name
            media = f.suffix.lower() in {".mp4", ".webp", ".png", ".jpeg", ".jpg", ".zip"}
            z.write(f, name, compress_type=zipfile.ZIP_STORED if media else zipfile.ZIP_DEFLATED)
    with zipfile.ZipFile(target) as z:
        assert z.testzip() is None
        assert z.namelist() == names
    with target.open("rb") as f:
        digest = hashlib.file_digest(f, "sha256").hexdigest()
    evidence = dict(file=target.name, bytes=target.stat().st_size, files=len(names),
                    offlineLinks=len(links), allCRCsVerified=True, sha256=digest)
    target.with_name(target.stem+"-receipt.json").write_text(json.dumps(evidence,indent=2)+"\n",encoding="utf-8")
    print(json.dumps(evidence))


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("root", nargs="?", type=Path, default=Path(".graphics-review/photo-fidelity"))
    ap.add_argument("target", nargs="?", type=Path, default=Path(".graphics-review/Skyloom-photo-fidelity.zip"))
    a = ap.parse_args()
    package(a.root, a.target)
