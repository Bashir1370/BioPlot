#!/usr/bin/env python3
"""Apply exactly one admin-approved Supabase draft to an isolated Staging build.

This script never commits edited content. It runs in the GitHub Actions Staging
environment using server-only secrets and fails closed for stale revisions.
"""
from __future__ import annotations

import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from build_blog import validate

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "content/blog/articles.json"
SLUG_PATTERN = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
MAX_RESPONSE = 250_000


def check_inputs(slug: str, revision: str) -> int:
    if not SLUG_PATTERN.fullmatch(slug) or len(slug) > 100:
        raise ValueError("Invalid article slug")
    if not re.fullmatch(r"[1-9][0-9]{0,8}", revision):
        raise ValueError("Invalid draft revision")
    return int(revision)


def fetch_draft(slug: str, revision: int, base_url: str, server_key: str) -> dict:
    if not base_url.startswith("https://") or not server_key:
        raise ValueError("The Staging Supabase connection is not configured")
    query = urllib.parse.urlencode({"slug": "eq." + slug, "select": "slug,revision,content"})
    url = base_url.rstrip("/") + "/rest/v1/blog_article_drafts?" + query
    # New sb_secret_* keys must be sent as apikey only; legacy
    # service_role JWTs also support Authorization: Bearer <key>.
    headers = {"apikey": server_key, "Accept": "application/json"}
    if not server_key.startswith("sb_secret_"):
        headers["Authorization"] = "Bearer " + server_key
    req = urllib.request.Request(url, headers=headers, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=25) as response:
            raw = response.read(MAX_RESPONSE + 1)
    except urllib.error.HTTPError as exc:
        raise RuntimeError("Cannot read editorial draft from Supabase (HTTP %d)" % exc.code) from None
    if len(raw) > MAX_RESPONSE:
        raise ValueError("Draft exceeds maximum allowed size")
    records = json.loads(raw)
    if not isinstance(records, list) or len(records) != 1:
        raise ValueError("Requested draft was not found or was ambiguous")
    row = records[0]
    if row.get("revision") != revision:
        raise ValueError("Draft has changed since the Staging preview request; save and request again")
    article = row.get("content")
    if not isinstance(article, dict) or article.get("slug") != slug or row.get("slug") != slug:
        raise ValueError("Draft identifier mismatch")
    return article


def overlay_article(manifest: dict, article: dict) -> dict:
    if not isinstance(manifest, dict) or not isinstance(manifest.get("articles"), list):
        raise ValueError("Invalid repository blog manifest")
    articles = list(manifest["articles"])
    matches = [index for index, item in enumerate(articles) if item.get("slug") == article["slug"]]
    if len(matches) > 1:
        raise ValueError("Duplicate repository article slug")
    if matches:
        articles[matches[0]] = article
    else:
        articles.append(article)
    output = {"schemaVersion": 1, "articles": articles}
    validate(output)  # The same strict validator used by the public HTML generator
    return output


def main() -> int:
    slug = os.environ.get("ARTICLE_SLUG", "")
    revision = check_inputs(slug, os.environ.get("ARTICLE_REVISION", ""))
    base_url = os.environ.get("SUPABASE_URL", "")
    service_role = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
    article = fetch_draft(slug, revision, base_url, service_role)
    current = json.loads(SOURCE.read_text(encoding="utf-8"))
    preview_manifest = overlay_article(current, article)
    SOURCE.write_text(json.dumps(preview_manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Validated Staging preview overlay: slug={slug}, revision={revision}; no repository commit")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as exc:
        # Do not log the Supabase service key, user-generated content or raw API payloads.
        print("Staging preview halted: " + str(exc), file=sys.stderr)
        sys.exit(1)
