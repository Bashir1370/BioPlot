import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { SERVICE_DEFAULT_CONTENT, servicePageKey, SERVICE_SLUGS } from './servicePageContent';

const readPublic = (relativePath: string) => readFileSync(resolve(process.cwd(), 'public', relativePath), 'utf8');
const slugs = ['scientific-illustration', 'graphical-abstract', 'scientific-poster'] as const;
const images = ['scientific-signaling', 'graphical-abstract', 'conference-poster'] as const;

describe('BioPlot SEO service pages', () => {
  it('publishes distinct, static English and Persian pages with reciprocal language alternates', () => {
    for (const slug of slugs) {
      for (const lang of ['en', 'fa'] as const) {
        const path = `services/${lang}/${slug}/index.html`;
        const html = readPublic(path);
        const canonical = `https://bioplot.ir/services/${lang}/${slug}/`;
        const other = lang === 'fa' ? 'en' : 'fa';
        expect(html).toContain(`<html lang="${lang}" dir="${lang === 'fa' ? 'rtl' : 'ltr'}">`);
        expect(html).toContain(`<link rel="canonical" href="${canonical}">`);
        expect(html).toContain(`hreflang="${other}" href="https://bioplot.ir/services/${other}/${slug}/"`);
        expect(html).toContain('name="description"');
        expect(html).toContain('<h1>');
        expect(html).toContain('<script type="application/ld+json">');
        expect(html).toContain('alt="');
        expect(html).toContain('srcset="');
        expect(html).toContain('<a class="primary" href="/design?kind=');
        expect(html).not.toContain('noindex');
      }
    }
  });


  it('keeps crawlable static SEO copy aligned with editable defaults for all six pages', () => {
    const htmlEscape = (value: string) => value
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    for (const slug of SERVICE_SLUGS) for (const lang of ['fa','en'] as const) {
      const fields = SERVICE_DEFAULT_CONTENT[servicePageKey(slug, lang)];
      const html = readPublic(`services/${lang}/${slug}/index.html`);
      expect(html).toContain(`<title>${htmlEscape(fields.metaTitle)}</title>`);
      expect(html).toContain(`name="description" content="${htmlEscape(fields.metaDescription)}"`);
      expect(html).toContain(`<h1>${htmlEscape(fields.title)}</h1>`);
      for (const field of [
        'lead','detailsTitle','detailsBody','audienceTitle','audienceBody',
        'specsTitle','specsBody','faqTitle','faq1Question','faq1Answer',
        'faq2Question','faq2Answer',
      ] as const) expect(html).toContain(htmlEscape(fields[field]));
      for (const id of [
        'audience-title','audience-body','specs-title','specs-body',
        'faq-title','faq1-question','faq1-answer','faq2-question','faq2-answer',
      ]) expect(html).toContain(`id="${id}"`);
      expect((html.match(/<h1>/g) ?? [])).toHaveLength(1);
      expect((html.match(/<dt id="faq/g) ?? [])).toHaveLength(2);
    }
  });

  it('references real, optimized illustration assets', () => {
    for (const file of images) {
      for (const width of [480, 800, 1200]) {
        expect(existsSync(resolve(process.cwd(), 'public', 'images', 'services', `${file}-${width}.webp`))).toBe(true);
      }
    }
  });

  it('includes only the public home and service pages in the sitemap', () => {
    const xml = readPublic('sitemap.xml');
    expect(xml).toContain('<loc>https://bioplot.ir/</loc>');
    for (const slug of slugs) for (const lang of ['fa', 'en'] as const) {
      expect(xml).toContain(`<loc>https://bioplot.ir/services/${lang}/${slug}/</loc>`);
    }
    expect((xml.match(/<loc>/g) ?? []).length).toBe(7);
    expect(xml).not.toContain('/dashboard');
    expect(xml).not.toContain('/admin');
    expect(xml).not.toContain('/orders');
  });

  it('serves a real, visible Persian Home shell and navigable service links before React loads', () => {
    const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
    const fallback = html.split('<main id="home-static-fallback"')[1]?.split('</main>')[0] ?? '';
    expect(fallback).toContain('<h1>ما براتون شکل‌های علمی و آکادمیک طراحی می‌کنیم</h1>');
    expect(fallback).toContain('بیوپلات؛ از ایده پژوهشی تا تصویر علمی');
    expect(fallback).toContain('href="/blog/fa/"');
    expect(fallback).toContain('href="/design"');
    for (const slug of slugs) expect(fallback).toContain('href="/services/fa/' + slug + '/"');
    expect(fallback).not.toContain('hidden');
    expect(html).toContain("document.getElementById('home-static-fallback')?.remove()");
  });

  it('keeps the revised English scientific illustration metadata concise', () => {
    const fields = SERVICE_DEFAULT_CONTENT[servicePageKey('scientific-illustration', 'en')];
    expect(fields.metaTitle.length).toBeLessThanOrEqual(60);
    expect(fields.metaDescription.length).toBeLessThanOrEqual(160);
  });

  it('keeps the homepage canonical and the early SPA private-path noindex guard', () => {
    const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
    expect(html).toContain('<link rel="canonical" href="https://bioplot.ir/"');
    expect(html).toContain("robots.content = 'noindex, nofollow'");
    expect(html).toContain("path !== '/'");
    expect(readFileSync(resolve(process.cwd(), 'templates.html'), 'utf8')).toContain('name="robots" content="noindex, nofollow"');
  });
});
