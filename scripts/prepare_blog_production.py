#!/usr/bin/env python3
"""Compare the successful Staging artifact with the current saved draft.
Never accept arbitrary HTML or publish any other draft. Does not deploy or commit."""
import json
import os
import sys
import urllib.request
from pathlib import Path
from stage_blog_draft import SOURCE, check_inputs, fetch_draft, overlay_article
from build_blog import article_images

def reviewed_article(manifest, slug, current):
    matches = [a for a in manifest.get("articles", []) if a.get("slug") == slug]
    if len(matches) != 1 or matches[0] != current:
        raise ValueError("Current draft differs from the successful Staging preview; save and preview again")
    return matches[0]

def check_image_path(path, base):
    if not path.startswith("/api/supabase/"):
        return
    url = base.rstrip("/") + path.removeprefix("/api/supabase")
    with urllib.request.urlopen(urllib.request.Request(url, method="GET"), timeout=25) as response:
        if response.headers.get_content_type() not in ("image/jpeg", "image/png", "image/webp"):
            raise ValueError("Published cover is not a supported public image")
        raw = response.read(5 * 1024 * 1024 + 1)
        if not raw or len(raw) > 5 * 1024 * 1024:
            raise ValueError("Published cover is empty or too large")

def check_public_image(article, base):
    for path in sorted(article_images(article)):
        check_image_path(path, base)

def main():
    slug = os.environ["ARTICLE_SLUG"]
    revision = check_inputs(slug, os.environ["ARTICLE_REVISION"])
    base = os.environ["SUPABASE_URL"]
    current = fetch_draft(slug, revision, base, os.environ["SUPABASE_SERVICE_ROLE_KEY"])
    preview = json.loads(Path("reviewed-preview/articles.json").read_text(encoding="utf-8"))
    article = reviewed_article(preview, slug, current)
    manifest = overlay_article(json.loads(SOURCE.read_text(encoding="utf-8")), article)
    check_public_image(article, base)
    SOURCE.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("Validated the exact previously previewed revision; no other draft was read or applied.")

if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print("Editorial publication stopped: " + str(exc), file=sys.stderr)
        sys.exit(1)
