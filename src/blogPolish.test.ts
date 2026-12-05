import {describe,expect,it} from 'vitest';
import {readFileSync,existsSync} from 'node:fs';

const read=(path:string)=>readFileSync(path,'utf8');

describe('BioPlot blog listing visual polish and homepage Persian SEO',()=>{
 it('sets distinct Persian SEO and sharing titles without replacing Home artwork or header branding',()=>{
  const html=read('index.html');
  expect(html).toContain('<html lang="fa" dir="rtl">');
  expect(html).toContain('<title>بیوپلات | طراحی و تصویرسازی علمی برای پژوهشگران</title>');
  expect(html).toContain('property="og:title" content="بیوپلات | از ایده پژوهشی تا تصویر علمی"');
  expect(html).toContain('name="twitter:title" content="بیوپلات | از ایده پژوهشی تا تصویر علمی"');
  const socialDescription=html.match(/property="og:description" content="([^"]+)"/)?.[1];
  expect(socialDescription).toBeTruthy();
  expect(html).toContain('name="twitter:description" content="'+socialDescription+'"');
  expect(html).toContain('name="description" content="بیوپلات؛ خدمات طراحی شکل علمی مقاله');
  expect(html).toContain('rel="canonical" href="https://bioplot.ir/"');
  const header=read('src/HomeHeader.tsx');
  expect(header).toContain('home-header-logo-tail');
  expect(header).toContain('home-header-mark');
 });
 it('generates each blog landing without a visible introduction while keeping its accessible H1',()=>{
  const generator=read('scripts/build_blog.py');
  expect(generator).not.toContain('class="blog-index-heading"><span class="blog-overline"');
  expect(generator).toContain('class="blog-visually-hidden"');
  expect(generator).toContain('blog-cards blog-index-cards');
  const styles=read('public/blog.css');
  expect(styles).toContain('.blog-visually-hidden{position:absolute');
  expect(styles).toContain('.blog-index-cards{margin-top:');
  for(const lang of ['fa','en'] as const){
   const path='dist/blog/'+lang+'/index.html';
   if(!existsSync(path))continue;
   const html=read(path);
   expect(html).not.toContain('class="blog-index-heading"');
   expect(html).toContain('class="blog-visually-hidden"><h1>');
   expect(html).toContain('class="blog-cards blog-index-cards"');
  }
 });
 it('shows exactly one learning-hub link in the shared header and footer in both languages',()=>{
  const script=read('scripts/build_blog.py');
  expect(script).toContain('if blog_href not in header:');
  expect(script).toContain('if blog_href not in footer:');
  for(const lang of ['fa','en'] as const) {
   const path='dist/blog/'+lang+'/index.html';
   if(!existsSync(path))continue;
   const html=read(path);
   const header=html.match(/<nav class="home-header-nav"[\s\S]*?<\/nav>/)?.[0];
   const footer=html.match(/<nav class="home-footer-links"[\s\S]*?<\/nav>/)?.[0];
   expect(header).toBeTruthy();
   expect(footer).toBeTruthy();
   const link='href="/blog/'+lang+'/"';
   expect((header!.match(new RegExp(link,'g'))??[])).toHaveLength(1);
   expect((footer!.match(new RegExp(link,'g'))??[])).toHaveLength(1);
  }
 });
 it('makes card borders slightly stronger while keeping the current blog theme',()=>{
  const css=read('public/blog.css');
  expect(css).toContain('border:1px solid #c6dcda');
  expect(css).toContain('border-color:#a8ceca');
  expect(css).toContain('body.blog-body{background:#f6faf9');
  expect(css).toContain('.blog-card-image{display:block;background:#eef8f7');
 });
});
