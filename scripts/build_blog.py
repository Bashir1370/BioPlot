#!/usr/bin/env python3
"""Generate crawler-readable blog listing/article HTML from reviewed repository content.

Runs only AFTER Vite and injectServiceRuntime.mjs, so it can reuse the same
header/footer chrome and compiled Home CSS as the existing service pages.
No database keys, network access, user-generated HTML, or JS rendering needed.
"""
from __future__ import annotations

import html
import json
import re
from urllib.parse import urlsplit
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
SOURCE = ROOT / "content/blog/articles.json"
BASE = "https://bioplot.ir"
LANGS = ("fa", "en")
SERVICES = {"scientific-illustration", "graphical-abstract", "scientific-poster"}


def e(value: object) -> str:
    return html.escape(str(value), quote=True)


def inline_text(value: str) -> str:
    """Escape all plain text; allow only explicit, safe HTTPS links."""
    result = []
    cursor = 0
    for match in re.finditer(r"\[([^\[\]\r\n]+)\]\(([^()\s]+)\)", value):
        label, href = match.groups()
        result.append(e(value[cursor:match.start()]))
        valid = re.fullmatch(r"https://[a-z0-9.-]+(?::[0-9]+)?(?:[/?#][^\s<>\"'\\()]*)?", href, re.I)
        try:
            url = urlsplit(href)
            valid = bool(valid and url.scheme == "https" and url.hostname and not url.username and not url.password)
            if valid:
                _ = url.port
        except ValueError:
            valid = False
        result.append(f'<a href="{e(href)}" target="_blank" rel="noopener noreferrer">{e(label)}</a>' if valid else e(match.group(0)))
        cursor = match.end()
    return "".join(result) + e(value[cursor:])


def validate_image(image: str) -> None:
    local = re.fullmatch(r"/images/services/[a-z0-9-]+\.(?:webp|jpg|png)", image)
    stored = re.fullmatch(r"/api/supabase/storage/v1/object/public/(?:public-assets|bioplot-studio-media)/blog/[a-z0-9-]+\.(?:webp|jpg|png)", image)
    if not local and not stored:
        raise ValueError("Invalid image path")
    if local and not (ROOT / "public" / image.lstrip("/")).is_file():
        raise ValueError("Missing local artwork: " + image)


def validate_size(value: dict) -> None:
    if not isinstance(value, dict) or any(type(value.get(k)) is not int or not 1 <= value[k] <= 1920 for k in ("width", "height")):
        raise ValueError("Invalid image dimensions")


def article_images(article: dict) -> set[str]:
    images = {article["image"]} | {figure["image"] for lang in LANGS for section in article[lang]["sections"] for figure in section.get("figures", [])}
    if article.get("thumbnail"):
        images.add(article["thumbnail"]["image"])
    return images


def target(lang: str, slug: str | None = None, absolute: bool = False) -> str:
    url = f"/blog/{lang}/" + (f"{slug}/" if slug else "")
    return BASE + url if absolute else url


def t(lang: str, fa: str, en: str) -> str:
    return fa if lang == "fa" else en


def validate(data: dict) -> list[dict]:
    if data.get("schemaVersion") != 1 or not isinstance(data.get("articles"), list):
        raise ValueError("Invalid blog JSON schema")
    seen: set[str] = set()
    for article in data["articles"]:
        slug = article.get("slug", "")
        if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", slug) or slug in seen:
            raise ValueError(f"Unsafe or duplicate slug: {slug}")
        seen.add(slug)
        if article.get("service") not in SERVICES:
            raise ValueError(f"Unknown service for {slug}")
        validate_image(article.get("image", ""))
        if "imageSize" in article:
            validate_size(article["imageSize"])
        if "thumbnail" in article:
            small = article["thumbnail"]
            validate_size(small)
            validate_image(small.get("image", ""))
            full = article.get("imageSize")
            if not full or max(small["width"], small["height"]) > 800 or any(small[k] > full[k] for k in ("width","height")):
                raise ValueError("Invalid thumbnail dimensions")
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", article.get("date", "")):
            raise ValueError(f"Invalid article date: {slug}")
        for lang in LANGS:
            entry = article.get(lang, {})
            for key in ("title", "seoTitle", "description", "category", "imageAlt", "intro"):
                if not isinstance(entry.get(key), str) or not entry[key].strip():
                    raise ValueError(f"Missing {key}: {slug}/{lang}")
            if len(entry["seoTitle"]) > 180 or len(entry["description"]) > 320:
                raise ValueError(f"Excessive SEO field length: {slug}/{lang}")
            sections = entry.get("sections")
            if not isinstance(sections, list) or len(sections) < 3:
                raise ValueError(f"Article is too short: {slug}/{lang}")
            figure_count = 0
            for section in sections:
                if not section.get("heading") or not isinstance(section.get("paragraphs"), list) or not section["paragraphs"]:
                    raise ValueError(f"Invalid section: {slug}/{lang}")
                if any(not isinstance(p, str) or not p.strip() for p in section["paragraphs"]):
                    raise ValueError(f"Empty paragraph: {slug}/{lang}")
                figures = section.get("figures", [])
                if not isinstance(figures, list) or len(figures) > 5:
                    raise ValueError("Invalid section figures")
                figure_count += len(figures)
                for figure in figures:
                    if not isinstance(figure, dict):
                        raise ValueError("Invalid figure")
                    validate_image(figure.get("image", ""))
                    if "size" in figure:
                        validate_size(figure["size"])
                    for field, limit in (("alt", 300), ("caption", 1000)):
                        value = figure.get(field)
                        if not isinstance(value, str) or not value.strip() or len(value) > limit:
                            raise ValueError("Invalid figure " + field)
            if figure_count > 20:
                raise ValueError("Too many figures")
    return data["articles"]


def chrome(lang: str) -> tuple[str, str, str]:
    fallback = (DIST / "services" / lang / "graphical-abstract" / "index.html").read_text(encoding="utf-8")
    h = re.search(r'(<div id="service-header-root">.*?</header>\s*</div>)', fallback, re.S)
    f = re.search(r'(<div id="service-footer-root">.*?</footer>\s*</div>)', fallback, re.S)
    if not h or not f:
        raise ValueError(f"Cannot find shared Home chrome in {lang} service HTML")
    css = re.findall(r'<link\b[^>]*rel="stylesheet"[^>]*href="/assets/[^"]+"[^>]*>', fallback)
    if not css:
        raise ValueError("Compiled Home chrome CSS is absent")
    return h.group(1), f.group(1), "\n".join(css)


def dimensions(size: dict | None) -> str:
    return f'width="{size["width"]}" height="{size["height"]}" ' if size else ""


def picture(article: dict, lang: str, eager: bool = False, listing: bool = False) -> str:
    full = article["image"]
    size = article.get("imageSize")
    small = article.get("thumbnail")
    source = small["image"] if listing and small else full
    display_size = small if listing and small else size
    responsive = ""
    if not listing and size and small and small["width"] < size["width"]:
        responsive = f'srcset="{e(small["image"])} {small["width"]}w, {e(full)} {size["width"]}w" sizes="(max-width: 650px) 94vw, 762px" '
    priority = 'fetchpriority="high" ' if eager and not listing else ""
    return (f'<img src="{e(source)}" alt="{e(article[lang]["imageAlt"])}" '
            f'{dimensions(display_size)}{responsive}{priority}loading="{"eager" if eager else "lazy"}" decoding="async">')


def card(article: dict, lang: str, eager: bool = False) -> str:
    info, link = article[lang], target(lang, article["slug"])
    return (
        f'<article class="blog-card"><a class="blog-card-image" href="{link}">'
        f'{picture(article, lang, eager=eager, listing=True)}</a><div class="blog-card-content">'
        f'<span class="blog-category">{e(info["category"])}</span>'
        f'<h2><a href="{link}">{e(info["title"])}</a></h2>'
        f'<p>{e(info["description"])}</p><div class="blog-card-bottom">'
        f'<time datetime="{article["date"]}">{article["date"]}</time>'
        f'<a href="{link}">{t(lang, "مطالعه مقاله", "Read guide")} '
        f'<span aria-hidden="true">{t(lang, "←", "→")}</span></a></div></div></article>'
    )


def section_figure(figure: dict) -> str:
    return (f'<figure class="blog-article-image"><img src="{e(figure["image"])}" alt="{e(figure["alt"])}" '
            f'{dimensions(figure.get("size"))}loading="lazy" decoding="async"><figcaption>{inline_text(figure["caption"])}</figcaption></figure>')


def article_body(article: dict, lang: str, all_articles: list[dict]) -> str:
    info = article[lang]
    sections = []
    for number, section in enumerate(info["sections"], 1):
        paragraphs = "".join(f"<p>{inline_text(p)}</p>" for p in section["paragraphs"])
        bullets = section.get("bullets", [])
        list_markup = "<ul>" + "".join(f"<li>{inline_text(b)}</li>" for b in bullets) + "</ul>" if bullets else ""
        figures = "".join(section_figure(figure) for figure in section.get("figures", []))
        sections.append(
            f'<section aria-labelledby="blog-section-{number}"><h2 id="blog-section-{number}">'
            f'{e(section["heading"])}</h2>{paragraphs}{list_markup}{figures}</section>'
        )
    labels = {
        "scientific-illustration": ("طراحی شکل علمی مقاله", "Scientific figure design"),
        "graphical-abstract": ("طراحی گرافیکال ابسترکت", "Graphical abstract design"),
        "scientific-poster": ("طراحی پوستر علمی", "Scientific poster design"),
    }
    service = article["service"]
    service_label = labels[service][0 if lang == "fa" else 1]
    related = [a for a in all_articles if a["slug"] != article["slug"]][:2]
    related_html = (
        f'<section class="blog-related"><h2>{t(lang, "مطالعه بیشتر", "More to explore")}</h2>'
        f'<div class="blog-cards">{"".join(card(a, lang) for a in related)}</div></section>'
    ) if related else ""
    return (
        f'<article class="blog-article"><header class="blog-article-header">'
        f'<h1>{e(info["title"])}</h1><p class="blog-lead">{inline_text(info["intro"])}</p></header>'
        f'<figure class="blog-article-image">{picture(article, lang, True)}'
        f'<figcaption>{e(info["imageAlt"])}</figcaption></figure>'
        f'<div class="blog-prose">{"".join(sections)}</div>'
        f'<aside class="blog-article-cta"><h2>'
        f'{t(lang, "برای طراحی حرفه‌ای شکل پژوهشتان کمک می‌خواهید؟", "Need help visualizing your research?")}'
        f'</h2><p>{t(lang, "خدمات تخصصی مرتبط را ببینید یا سفارش ثبت کنید.", "Explore the related design service or submit your brief.")}</p>'
        f'<div class="blog-cta-actions"><a class="blog-service-link" href="/services/{lang}/{service}/">'
        f'{e(service_label)}</a><a class="blog-cta-primary" href="/design">'
        f'{t(lang, "سفارش طراحی", "Request a design")}</a></div></aside></article>'
        + related_html
    )


def schema(article: dict | None, lang: str, title: str, desc: str, image: str) -> str:
    if article is None:
        obj = {"@context": "https://schema.org", "@type": "CollectionPage", "name": title,
               "url": target(lang, absolute=True), "inLanguage": lang}
    else:
        url = target(lang, article["slug"], True)
        obj = {"@context": "https://schema.org", "@graph": [
            {"@type": "BlogPosting", "headline": article[lang]["title"], "description": desc,
             "datePublished": article["date"], "dateModified": article["date"], "inLanguage": lang,
             "image": BASE+image, "mainEntityOfPage": url,
             "author": {"@type": "Organization", "name": "BioPlot", "url": BASE+"/"},
             "publisher": {"@type": "Organization", "name": "BioPlot", "url": BASE+"/"}},
            {"@type": "BreadcrumbList", "itemListElement": [
                {"@type": "ListItem", "position": 1, "name": t(lang, "خانه", "Home"), "item": BASE+"/"},
                {"@type": "ListItem", "position": 2, "name": t(lang, "مجله آموزشی", "Learning hub"), "item": target(lang, absolute=True)},
                {"@type": "ListItem", "position": 3, "name": article[lang]["title"], "item": url},
            ]},
        ]}
    return json.dumps(obj, ensure_ascii=False).replace("<", r"\u003c")


def page(article: dict | None, lang: str, body: str) -> str:
    info = article[lang] if article else None
    title = info["seoTitle"] if info else t(lang,
        "مجله آموزشی بیوپلات | راهنماهای طراحی علمی",
        "BioPlot Learning Hub | Scientific Design Guides")
    desc = info["description"] if info else t(lang,
        "راهنماهای تخصصی و کاربردی طراحی شکل علمی مقاله، گرافیکال ابسترکت و پوستر کنفرانس در مجله آموزشی بیوپلات.",
        "Practical scientific illustration, graphical abstract and conference poster tutorials from BioPlot.")
    image = article["image"] if article else "/images/services/scientific-signaling-800.webp"
    url = target(lang, article["slug"] if article else None, True)
    other = "en" if lang == "fa" else "fa"
    header, footer, css = chrome(lang)
    header = re.sub(r'href="/services/(?:fa|en)/graphical-abstract/"',
                    f'href="{target(other, article["slug"] if article else None)}"', header)
    # Service runtime already injects this link into both shared chrome areas.
    # Guard the fallback rather than appending a second link to blog pages.
    blog_href = f'href="{target(lang)}"'
    if blog_href not in header:
        header = header.replace("</ul>", f'<li><a {blog_href}>{t(lang, "مجله آموزشی", "Learning hub")}</a></li></ul>', 1)
    if blog_href not in footer:
        footer = footer.replace("</nav>", f'<a {blog_href}>{t(lang, "مجله آموزشی", "Learning hub")}</a></nav>', 1)
    if article:
        crumbs = (f'<a href="/">{t(lang, "خانه", "Home")}</a><span aria-hidden="true">/</span>'
                  f'<a href="{target(lang)}">{t(lang, "مجله آموزشی", "Learning hub")}</a>'
                  f'<span aria-hidden="true">/</span><span>{e(info["title"])}</span>')
    else:
        crumbs = f'<a href="/">{t(lang, "خانه", "Home")}</a><span aria-hidden="true">/</span><span>{t(lang, "مجله آموزشی", "Learning hub")}</span>'
    slug = article["slug"] if article else None
    return f'''<!doctype html>
<html lang="{lang}" dir="{"rtl" if lang == "fa" else "ltr"}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#087f79">
<title>{e(title)}</title><meta name="description" content="{e(desc)}">
<link rel="canonical" href="{url}">
<link rel="alternate" hreflang="fa" href="{target("fa", slug, True)}">
<link rel="alternate" hreflang="en" href="{target("en", slug, True)}">
<link rel="alternate" hreflang="x-default" href="{target("fa", slug, True)}">
<meta property="og:type" content="{"article" if article else "website"}">
<meta property="og:site_name" content="BioPlot">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{BASE+image}">
<meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="/seo-services.css">
{css}
<link rel="stylesheet" href="/blog.css">
<style>.blog-prose a,.blog-lead a{{color:#087f79;text-decoration:underline;text-underline-offset:3px;overflow-wrap:anywhere}}.blog-prose figure figcaption{{font-size:13px}}.blog-prose figure{{margin:22px auto}}</style>
<script type="application/ld+json">{schema(article,lang,title,desc,image)}</script>
<script defer src="/bioplot-analytics.js"></script>
</head>
<body class="blog-body">
<a class="blog-skip" href="#main">{t(lang, "رفتن به محتوای اصلی", "Skip to content")}</a>
<div class="home-shell seo-service-shell blog-shell">{header}
<main id="main" class="blog-container">
<nav class="blog-breadcrumb" aria-label="{t(lang, "مسیر صفحه", "Breadcrumb")}">{crumbs}</nav>
{body}
</main>{footer}</div></body></html>'''


def sitemap_entries(articles: list[dict]) -> str:
    urls = []
    for article in [None] + articles:
        for lang in LANGS:
            slug = article["slug"] if article else None
            alternates = "".join(
                f'<xhtml:link rel="alternate" hreflang="{l}" href="{target(l, slug, True)}"/>'
                for l in LANGS
            )
            alternates += f'<xhtml:link rel="alternate" hreflang="x-default" href="{target("fa", slug, True)}"/>'
            lastmod = f'<lastmod>{article["date"]}</lastmod>' if article else ""
            urls.append(f"<url><loc>{target(lang,slug,True)}</loc>{lastmod}{alternates}</url>")
    return "\n".join(urls)


def build() -> None:
    articles = validate(json.loads(SOURCE.read_text(encoding="utf-8")))
    for lang in LANGS:
        title = t(lang, "مجله آموزشی بیوپلات", "BioPlot learning hub")
        cards = "".join(card(a, lang, eager=index<3) for index,a in enumerate(articles))
        # The visible hero/intro was intentionally removed. Preserve the semantic
        # H1 for accessible navigation and search, without hiding the card content.
        index = (f'<div class="blog-visually-hidden"><h1>{title}</h1></div>'
                 f'<section class="blog-cards blog-index-cards" aria-label="{title}">{cards}</section>')
        path = DIST / "blog" / lang / "index.html"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(page(None, lang, index), encoding="utf-8")
        for article in articles:
            out = DIST / "blog" / lang / article["slug"] / "index.html"
            out.parent.mkdir(parents=True, exist_ok=True)
            out.write_text(page(article, lang, article_body(article, lang, articles)), encoding="utf-8")
    path = DIST / "sitemap.xml"
    sitemap = path.read_text(encoding="utf-8")
    if "</urlset>" not in sitemap or 'xmlns:xhtml=' not in sitemap:
        raise ValueError("Cannot safely update the existing XML sitemap")
    sitemap = sitemap.replace("</urlset>", sitemap_entries(articles)+"\n</urlset>")
    path.write_text(sitemap, encoding="utf-8")
    # Public catalog lets the admin read the deployed content without a new JS bundle.
    (DIST / "blog/articles.json").write_text(json.dumps({"schemaVersion": 1, "articles": articles}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Generated {len(LANGS)*(len(articles)+1)} static blog pages and updated sitemap.xml")


if __name__ == "__main__":
    build()
