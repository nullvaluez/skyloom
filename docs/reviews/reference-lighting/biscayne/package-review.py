"""Make and verify the portable offline review. Run against the finished gallery."""
import hashlib
import json
import re
import sys
import zipfile
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit

root = Path(sys.argv[1]).resolve(strict=True)
target = Path(sys.argv[2]).resolve()
if target.parent == root or root in target.parents:
    raise ValueError("Place the archive outside its source directory")

class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.paths = set()
    def handle_starttag(self, tag, attrs):
        for key, value in attrs:
            if key in {"href", "src", "poster", "data-before", "data-after"} and value:
                u = urlsplit(value)
                if not u.scheme and not u.netloc and u.path:
                    self.paths.add(unquote(u.path))

html = (root / "index.html").read_text(encoding="utf-8")
links = Links()
links.feed(html)
files = set(links.paths)
files.update(["index.html", "qa.json", "regions.json", "timing.json", "READ-ME.txt"])
files.update(f.name for f in root.glob("timing-*.json") if f.is_file())
for part in ["before", "after", "repeat", "off", "compare", "checks", "timing", "airliner-probe-original-a", "airliner-probe-minus-a", "compat-smoke"]:
    for f in (root / part).rglob("*"):
        if f.is_file() and f.name != "encode.log":
            files.add(f.relative_to(root).as_posix())
for f in (root / "inspection").glob("*"):
    if f.is_file() and (f.suffix in {".json",".txt",".log"} or re.search(r"flight-samples|motion-crops|cloud-crops",f.name)):
        files.add(f.relative_to(root).as_posix())
for name in files:
    p = (root / name).resolve(strict=True)
    if root not in p.parents or not p.is_file():
        raise ValueError("Review path escapes folder: " + name)
sources = sorted(files)
with zipfile.ZipFile(target,"w",allowZip64=True) as z:
    for name in sources:
        media = Path(name).suffix.lower() in {".mp4",".png",".jpg",".jpeg",".webp"}
        z.write(root/name, name, compress_type=zipfile.ZIP_STORED if media else zipfile.ZIP_DEFLATED)
with zipfile.ZipFile(target) as z:
    assert z.testzip() is None
    assert set(z.namelist()) == files
    assert links.paths.issubset(z.namelist())
    assert len(json.loads(z.read("inspection/playback.json"))["files"]) == 12
    assert json.loads(z.read("qa.json"))["physicalIPhone"]["status"] == "unmeasured"
with target.open("rb") as f:
    receipt = {"name":target.name,"bytes":target.stat().st_size,"sha256":hashlib.file_digest(f,"sha256").hexdigest(),
               "files":len(sources),"localPageTargets":len(links.paths),"allCrcsVerified":True}
(target.parent / (target.stem + "-receipt.json")).write_text(json.dumps(receipt,indent=2)+"\n",encoding="utf-8")
print(json.dumps(receipt))
