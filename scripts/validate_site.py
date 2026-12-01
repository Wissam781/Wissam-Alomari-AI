from html.parser import HTMLParser
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
PAGES = ("index.html", "chat.html", "owner-console.html", "worlds.html")
REQUIRED_BACKEND = ("functions/api/chat.js", "functions/api/health.js")


class Audit(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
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
        if href and not href.startswith(
            ("#", "http://", "https://", "mailto:", "tel:", "data:", "javascript:")
        ):
            self.links.append(href.split("#", 1)[0].split("?", 1)[0])


def main():
    failures = []

    for name in PAGES:
        path = ROOT / name
        if not path.exists():
            failures.append(f"{name}: missing file")
            continue

        parser = Audit()
        try:
            parser.feed(path.read_text(encoding="utf-8"))
            parser.close()
        except Exception as exc:
            failures.append(f"{name}: HTML parsing failed: {exc}")
            continue

        failures.extend(f"{name}: {error}" for error in parser.errors)
        for href in parser.links:
            if href and not (ROOT / href).exists():
                failures.append(f"{name}: local link target missing: {href}")
        if "html" not in parser.tags or "body" not in parser.tags:
            failures.append(f"{name}: missing html/body structure")
        print(f"CHECKED {name}: {len(parser.tags)} tag types, {len(parser.ids)} unique IDs")

    for name in REQUIRED_BACKEND:
        if not (ROOT / name).is_file():
            failures.append(f"{name}: required Pages Function is missing")
        else:
            print(f"CHECKED {name}: present")

    wrangler = ROOT / "wrangler.toml"
    if not wrangler.is_file():
        failures.append("wrangler.toml: missing Cloudflare Pages configuration")
    else:
        config = wrangler.read_text(encoding="utf-8")
        if 'pages_build_output_dir = "."' not in config:
            failures.append('wrangler.toml: expected pages_build_output_dir = "."')
        if 'OPENAI_ENABLED = "false"' not in config:
            failures.append('wrangler.toml: paid AI must remain disabled by default')
        print("CHECKED wrangler.toml: Pages output and safe default")

    if failures:
        print("\n".join("FAIL: " + item for item in failures))
        return 1

    print("PASS: platform pages, local links, backend routes, and safe deployment defaults look consistent.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
