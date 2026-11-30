from html.parser import HTMLParser
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
PAGES = ("index.html", "chat.html", "owner-console.html")
VOID = {"area","base","br","col","embed","hr","img","input","link","meta","param","source","track","wbr"}

class Audit(HTMLParser):
    def __init__(self, path):
        super().__init__(convert_charrefs=True)
        self.path = path
        self.ids = set()
        self.errors = []
        self.tags = set()
        self.links = []

    def handle_starttag(self, tag, attrs):
        self.tags.add(tag)
        attrs = dict(attrs)
        element_id = attrs.get("id")
        if element_id:
            if element_id in self.ids:
                self.errors.append(f"duplicate id: {element_id}")
            self.ids.add(element_id)
        href = attrs.get("href")
        if href and not href.startswith(("#", "http://", "https://", "mailto:", "tel:", "data:")):
            self.links.append(href.split("#", 1)[0])

def main():
    failures = []
    for name in PAGES:
        path = ROOT / name
        if not path.exists():
            failures.append(f"{name}: missing file")
            continue
        parser = Audit(path)
        try:
            parser.feed(path.read_text(encoding="utf-8"))
            parser.close()
        except Exception as exc:
            failures.append(f"{name}: HTML parsing failed: {exc}")
            continue
        for error in parser.errors:
            failures.append(f"{name}: {error}")
        for href in parser.links:
            if href and not (ROOT / href).exists():
                failures.append(f"{name}: local link target missing: {href}")
        if "html" not in parser.tags or "body" not in parser.tags:
            failures.append(f"{name}: missing html/body structure")
        print(f"CHECKED {name}: {len(parser.tags)} tag types, {len(parser.ids)} unique IDs")
    if failures:
        print("\\n".join("FAIL: " + item for item in failures))
        return 1
    print("PASS: static site structure and local links look consistent.")
    return 0

if __name__ == "__main__":
    sys.exit(main())
