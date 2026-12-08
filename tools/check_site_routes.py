"""Audit generated pages, assets, metadata and local fragments without network access."""
import argparse
from collections import Counter
from html.parser import HTMLParser
import json
from pathlib import Path
from urllib.parse import unquote, urlsplit
from xml.etree import ElementTree

class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.links = []
        self.ids = set()
        self.headings = []
        self.meta = {}
        self.canonical = None
        self.schemas = []
        self.title = ''
        self.collect = None
        self.feed(path.read_text(encoding="utf-8"))

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if "id" in a:
            self.ids.add(a["id"])
        for attr in ("href", "src", "action", "poster", "data-thanks-url"):
            if a.get(attr):
                self.links.append((tag, attr, a[attr]))
        if a.get("srcset"):
            self.links.extend((tag, "srcset", part.strip().split()[0])
                              for part in a["srcset"].split(",") if part.strip())
        if tag in ("h1", "h2", "h3"):
            self.headings.append(tag)
        if tag == "link" and a.get("rel") == "canonical":
            self.canonical = a.get("href")
        if tag == "meta":
            self.meta[a.get("name") or a.get("property")] = a.get("content")
        if tag == "script" and a.get("type") == "application/ld+json" or tag == "title":
            self.collect = tag
        if tag == "img" and "alt" not in a:
            self.links.append((tag, "missing-alt", a.get("src", "")))

    def handle_data(self, data):
        if self.collect == "script":
            self.schemas.append(json.loads(data))
        elif self.collect == "title":
            self.title += data

    def handle_endtag(self, tag):
        if tag == self.collect:
            self.collect = None


def audit(root, base, noindex):
    prefix = urlsplit(base).path
    pages = {"/" + str(p.relative_to(root)).removesuffix("index.html"): Page(p)
             for p in root.rglob("index.html")}
    pages["/404.html"] = Page(root / "404.html")
    errors, warnings = [], []
    expected = {base + route for route in pages if route not in ("/404.html", "/spasibo/")}
    sitemap = [x.text for x in ElementTree.parse(root / "sitemap.xml").iter()
               if x.tag.endswith("}loc")]
    if len(sitemap) != len(expected) or set(sitemap) != expected:
        errors.append("Sitemap differs from the set of clean indexable content URLs")
    titles, descriptions = Counter(), Counter()
    for route, page in pages.items():
        required_robots = "noindex, follow" if noindex or route in ("/404.html", "/spasibo/") else "index, follow"
        if (page.canonical, page.meta.get("og:url"), page.meta.get("robots")) != (base+route, base+route, required_robots):
            errors.append((route, "metadata mismatch"))
        if page.headings.count("h1") != 1:
            errors.append((route, "H1 count", page.headings.count("h1")))
        if "h3" in page.headings and ("h2" not in page.headings or page.headings.index("h3") < page.headings.index("h2")):
            warnings.append((route, "H3 before H2"))
        titles[page.title] += 1
        descriptions[page.meta.get("description")] += 1
        for tag, attr, ref in page.links:
            if attr == "missing-alt":
                warnings.append((route, "missing image alt", ref))
                continue
            u = urlsplit(ref)
            if u.scheme or u.netloc:
                continue
            if u.path and not u.path.startswith(prefix + "/"):
                errors.append((route, "incorrect mount prefix", ref))
                continue
            target = unquote(u.path[len(prefix):]) if u.path else route
            if target in pages:
                if u.fragment and u.fragment not in pages[target].ids:
                    errors.append((route, "missing fragment", ref))
            elif target.endswith(".html") or not (root / target.lstrip("/")).is_file():
                errors.append((route, "missing or obsolete route", ref))
        for schema in page.schemas:
            def check(value):
                if isinstance(value, dict):
                    for v in value.values():
                        check(v)
                elif isinstance(value, list):
                    for v in value:
                        check(v)
                elif isinstance(value, str) and value.startswith(base + "/"):
                    target = urlsplit(value).path[len(prefix):]
                    if target not in pages and not (target.startswith("/assets/") and (root / target.lstrip("/")).is_file()):
                        errors.append((route, "invalid Schema.org link", value))
            check(schema)
    for label, counts in (("Title", titles), ("Description", descriptions)):
        for value, n in counts.items():
            if not value or n > 1:
                warnings.append((label, "missing or duplicate", value, n))
    print(f"{len(pages)} pages, {len(sitemap)} sitemap entries, {sum(len(p.links) for p in pages.values())} references, {sum(len(p.schemas) for p in pages.values())} schemas")
    for item in sorted(set(map(str, warnings))):
        print("WARN", item)
    for item in sorted(set(map(str, errors))):
        print("FAIL", item)
    return bool(errors)


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("site", type=Path)
    cli.add_argument("base")
    cli.add_argument("--noindex", action="store_true")
    args = cli.parse_args()
    raise SystemExit(audit(args.site, args.base, args.noindex))
