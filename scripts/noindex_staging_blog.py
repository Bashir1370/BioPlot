#!/usr/bin/env python3
"""Mark generated Staging blog previews as noindex; prevent accidental indexing."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BLOG = ROOT / "dist/blog"


def mark_noindex(source: str) -> str:
    needle = "<head>"
    if source.count(needle) != 1:
        raise ValueError("Cannot locate a unique HTML <head> in Staging blog")
    if 'content="noindex,nofollow"' in source:
        return source
    return source.replace(needle, needle + '\n<meta name="robots" content="noindex,nofollow">', 1)


def main() -> None:
    files = list(BLOG.rglob("index.html"))
    if len(files) < 4:
        raise ValueError("Expected bilingual blog landing and article pages")
    for path in files:
        content = path.read_text(encoding="utf-8")
        path.write_text(mark_noindex(content), encoding="utf-8")
    print("Marked %d Staging blog pages noindex; Production and source files unchanged" % len(files))


if __name__ == "__main__":
    main()
