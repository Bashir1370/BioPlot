#!/usr/bin/env python3
"""Build a narrow editorial release using the target's already deployed chrome.
Read only three known remote paths through verified FTPS; never deploy code.
The uploader's separate blog allowlist excludes the downloaded template pages.
"""
import argparse
import ftplib
import json
import os
from pathlib import Path
import re
import shutil
import ssl
import sys
import xml.etree.ElementTree as ET

from build_blog import ROOT, DIST, SOURCE, validate, build, article_images
from noindex_staging_blog import main as mark_staging
sys.path.insert(0, str(ROOT / ".github/scripts"))
from deploy_ftps import connect_ftp, remote_cd, read_remote, require_env, close_ftp

NS = "{http://www.sitemaps.org/schemas/sitemap/0.9}"
BLOG_URL = re.compile(r"https://bioplot\.ir/blog/(?:fa|en)(?:/.*)?$")

def without_blog(sitemap: str) -> str:
    root = ET.fromstring(sitemap)
    if root.tag != NS + "urlset" or "xmlns:xhtml=" not in sitemap:
        raise ValueError("Target sitemap does not have the expected namespaces")
    def remove(match):
        fragment = match.group(0)
        loc = re.search(r"<loc>([^<]+)</loc>", fragment)
        if loc and BLOG_URL.fullmatch(loc.group(1).strip()):
            return ""
        return fragment
    clean = re.sub(r"<url(?:\s[^>]*)?>[\s\S]*?</url>", remove, sitemap)
    actual = ET.fromstring(clean)
    before = [x.findtext(NS+"loc") for x in root.findall(NS+"url")]
    after = [x.findtext(NS+"loc") for x in actual.findall(NS+"url")]
    if not after or after != [x for x in before if x and not BLOG_URL.fullmatch(x)]:
        raise ValueError("Cannot safely preserve non-blog sitemap entries")
    # Normalize only trailing whitespace so repeat releases produce identical bytes.
    return clean[:clean.rindex("</urlset>")].rstrip() + "\n</urlset>\n"

def fetch_target(ftp, target, relative):
    parent, name = relative.rsplit("/", 1) if "/" in relative else ("", relative)
    remote_cd(ftp, target.rstrip("/") + "/" + parent)
    return read_remote(ftp, name, 5*1024*1024).decode("utf-8")

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--target", choices=("staging", "production"), required=True)
    parser.add_argument("--catalog", type=Path, help="Committed article manifest for Staging admin catalog")
    args = parser.parse_args()
    articles = validate(json.loads(SOURCE.read_text(encoding="utf-8")))
    if DIST.exists():
        raise ValueError("Expected a fresh worktree, not a pre-existing full build")
    target = os.getenv("FTP_REMOTE_DIR") or "/"
    ftp = connect_ftp(require_env("FTP_HOST"), int(os.getenv("FTP_PORT") or "21"),
                      require_env("FTP_USERNAME"), require_env("FTP_PASSWORD"), ssl.create_default_context())
    try:
        for lang in ("fa", "en"):
            relative = f"services/{lang}/graphical-abstract/index.html"
            content = fetch_target(ftp, target, relative)
            # The generator will extract the shared header, footer and hashed CSS
            # from the real destination rather than compile a new React bundle.
            path = DIST / relative
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(content, encoding="utf-8")
        sitemap = fetch_target(ftp, target, "sitemap.xml")
        (DIST / "sitemap.xml").write_text(without_blog(sitemap), encoding="utf-8")
        for image in sorted({image for a in articles for image in article_images(a) if image.startswith("/images/")}):
            parent, name = image.lstrip("/").rsplit("/", 1)
            remote_cd(ftp, target.rstrip("/") + "/" + parent)
            ftp.voidcmd("TYPE I")
            if not ftp.size(name):
                raise ValueError("Local cover not deployed on target; run full deployment first: "+image)
    finally:
        try:
            ftp.quit()
        except (OSError, EOFError, ftplib.Error):
            close_ftp(ftp)
    build()
    # Do not expose the downloaded service templates as part of this package.
    shutil.rmtree(DIST / "services")
    if args.catalog:
        catalog = json.loads(args.catalog.read_text(encoding="utf-8"))
        validate(catalog)
        (DIST / "blog/articles.json").write_text(json.dumps(catalog, ensure_ascii=False, indent=2)+"\n", encoding="utf-8")
    if args.target == "staging":
        (DIST / "robots.txt").write_text("User-agent: *\nDisallow: /\n", encoding="utf-8")
        mark_staging()
    for lang in ("fa", "en"):
        for slug in [None]+[a["slug"] for a in articles]:
            path = DIST / "blog" / lang / (slug or "") / "index.html"
            body = path.read_text(encoding="utf-8")
            canonical = "https://bioplot.ir/blog/"+lang+"/"+(slug+"/" if slug else "")
            if f'rel="canonical" href="{canonical}"' not in body or 'hreflang="fa"' not in body or 'hreflang="en"' not in body:
                raise ValueError("Incomplete SEO metadata: "+str(path))
            if ('content="noindex,nofollow"' in body) != (args.target=="staging"):
                raise ValueError("Incorrect robots directive: "+str(path))
    ET.parse(DIST / "sitemap.xml")
    print("Blog-only release generated; no React build, no unrelated website files.")

if __name__ == "__main__":
    main()
