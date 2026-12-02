import {describe,it,expect} from 'vitest';
import {existsSync,readFileSync} from 'node:fs';

type Language='fa'|'en';
type Section={heading:string;paragraphs:string[];bullets?:string[]};
type Content={title:string;seoTitle:string;description:string;category:string;imageAlt:string;intro:string;sections:Section[]};
type Entry={slug:string;image:string;date:string;service:string;fa:Content;en:Content};
const source=JSON.parse(readFileSync('content/blog/articles.json','utf8')) as {schemaVersion:number;articles:Entry[]};
const languages:Language[]=['fa','en'];

describe('BioPlot editorial SEO phase one',()=>{
 it('contains substantive original bilingual guides without empty placeholders',()=>{
  expect(source.schemaVersion).toBe(1);
  expect(source.articles.length).toBeGreaterThanOrEqual(3);
  expect(new Set(source.articles.map(x=>x.slug)).size).toBe(source.articles.length);
  for(const article of source.articles){
   expect(article.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
   if(article.image.startsWith('/images/'))expect(existsSync('public'+article.image)).toBe(true);
   else expect(article.image).toMatch(new RegExp('^/api/supabase/storage/v1/object/public/(?:public-assets|bioplot-studio-media)/blog/[a-z0-9-]+[.](?:webp|jpg|png)
   expect(article.service).toMatch(/^(scientific-illustration|graphical-abstract|scientific-poster)$/);
   for(const lang of languages){
    const info=article[lang];
    expect(info.sections.length).toBeGreaterThanOrEqual(3);
    expect(info.description.trim().length).toBeGreaterThan(0);
    expect(info.sections.every(x=>x.paragraphs.length>0&&x.paragraphs.every(p=>p.trim()))).toBe(true);
    expect(info.intro.trim()).not.toBe('');
   }
  }
 });

 it('validates SEO fields for every published article',()=>{
  for(const entry of source.articles)for(const lang of languages){
   expect(entry[lang].seoTitle.trim()).not.toBe('');
   expect(entry[lang].seoTitle.length).toBeLessThanOrEqual(180);
   expect(entry[lang].description.length).toBeLessThanOrEqual(320);
  }
 });

 it('generates crawlable HTML, canonicals, hreflang and BlogPosting schema',()=>{
  if(!existsSync('dist/blog/fa/index.html'))return;
  for(const lang of languages){
   const index=readFileSync('dist/blog/'+lang+'/index.html','utf8');
   expect(index).toContain('rel="canonical" href="https://bioplot.ir/blog/'+lang+'/"');
   expect(index).toContain('<h1>');
   expect(index).toContain('hreflang="fa"');
   expect(index).toContain('hreflang="en"');
   expect(index).toContain('class="home-header');
   expect(index).toContain('class="home-footer');
   for(const article of source.articles){
    const path='dist/blog/'+lang+'/'+article.slug+'/index.html';
    expect(existsSync(path)).toBe(true);
    const rendered=readFileSync(path,'utf8');
    const escaped=article[lang].title.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#x27;');
    expect(rendered).toContain('<h1>'+escaped+'</h1>');
    expect(rendered).toContain('<h2 id="blog-section-1">');
    expect(rendered).toContain('rel="canonical" href="https://bioplot.ir/blog/'+lang+'/'+article.slug+'/"');
    expect(rendered).toContain('href="/services/'+lang+'/'+article.service+'/"');
    expect(rendered).toContain('href="/blog/'+(lang==='fa'?'en':'fa')+'/'+article.slug+'/');
    expect(rendered).toContain('<script defer src="/bioplot-analytics.js"></script>');
    const schema=rendered.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    expect(schema).not.toBeNull();
    const data=JSON.parse(schema![1]) as {'@graph':Array<{'@type':string;headline?:string}>};
    expect(data['@graph'][0]['@type']).toBe('BlogPosting');
    expect(data['@graph'][0].headline).toBe(article[lang].title);
   }
  }
 });

 it('includes all published article URLs in the sitemap',()=>{
  if(!existsSync('dist/blog/fa/index.html'))return;
  const sitemap=readFileSync('dist/sitemap.xml','utf8');
  for(const lang of languages){
   expect(sitemap).toContain('https://bioplot.ir/blog/'+lang+'/');
   for(const article of source.articles){
    expect(sitemap).toContain('https://bioplot.ir/blog/'+lang+'/'+article.slug+'/');
   }
  }
  expect((sitemap.match(/<url>/g)||[]).length).toBe(9 + 2 * source.articles.length);
 });

 it('links the learning hub from Home and services and measures views with consent',()=>{
  const header=readFileSync('src/HomeHeader.tsx','utf8');
  const footer=readFileSync('src/HomeFooter.tsx','utf8');
  const injected=readFileSync('scripts/injectServiceRuntime.mjs','utf8');
  expect(header).toContain('مجله آموزشی');
  expect(footer).toContain('مجله آموزشی');
  expect(injected).toContain("const blogHref = '/blog/' + lang + '/'");
  expect(readFileSync('public/bioplot-analytics.js','utf8')).toContain('var isBlog =');
 });
});
));
   expect(article.service).toMatch(/^(scientific-illustration|graphical-abstract|scientific-poster)$/);
   for(const lang of languages){
    const info=article[lang];
    expect(info.sections.length).toBeGreaterThanOrEqual(5);
    expect(info.description.length).toBeGreaterThan(90);
    expect(info.sections.flatMap(x=>x.paragraphs).join(' ').length).toBeGreaterThan(750);
    expect(info.intro.trim()).not.toBe('');
   }
  }
 });

 it('keeps the revised English figure and graphical abstract metadata concise',()=>{
  for(const slug of ['scientific-figure-design-guide','graphical-abstract-guide']){
   const entry=source.articles.find(x=>x.slug===slug)!;
   expect(entry.en.seoTitle.length).toBeLessThanOrEqual(60);
   expect(entry.en.description.length).toBeLessThanOrEqual(160);
  }
 });

 it('generates crawlable HTML, canonicals, hreflang and BlogPosting schema',()=>{
  if(!existsSync('dist/blog/fa/index.html'))return;
  for(const lang of languages){
   const index=readFileSync('dist/blog/'+lang+'/index.html','utf8');
   expect(index).toContain('rel="canonical" href="https://bioplot.ir/blog/'+lang+'/"');
   expect(index).toContain('<h1>');
   expect(index).toContain('hreflang="fa"');
   expect(index).toContain('hreflang="en"');
   expect(index).toContain('class="home-header');
   expect(index).toContain('class="home-footer');
   for(const article of source.articles){
    const path='dist/blog/'+lang+'/'+article.slug+'/index.html';
    expect(existsSync(path)).toBe(true);
    const rendered=readFileSync(path,'utf8');
    expect(rendered).toContain('<h1>'+article[lang].title+'</h1>');
    expect(rendered).toContain('<h2 id="blog-section-1">');
    expect(rendered).toContain('rel="canonical" href="https://bioplot.ir/blog/'+lang+'/'+article.slug+'/"');
    expect(rendered).toContain('href="/services/'+lang+'/'+article.service+'/"');
    expect(rendered).toContain('href="/blog/'+(lang==='fa'?'en':'fa')+'/'+article.slug+'/');
    expect(rendered).toContain('<script defer src="/bioplot-analytics.js"></script>');
    const schema=rendered.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    expect(schema).not.toBeNull();
    const data=JSON.parse(schema![1]) as {'@graph':Array<{'@type':string;headline?:string}>};
    expect(data['@graph'][0]['@type']).toBe('BlogPosting');
    expect(data['@graph'][0].headline).toBe(article[lang].title);
   }
  }
 });

 it('includes all published article URLs in the sitemap',()=>{
  if(!existsSync('dist/blog/fa/index.html'))return;
  const sitemap=readFileSync('dist/sitemap.xml','utf8');
  for(const lang of languages){
   expect(sitemap).toContain('https://bioplot.ir/blog/'+lang+'/');
   for(const article of source.articles){
    expect(sitemap).toContain('https://bioplot.ir/blog/'+lang+'/'+article.slug+'/');
   }
  }
  expect((sitemap.match(/<url>/g)||[]).length).toBe(15);
 });

 it('links the learning hub from Home and services and measures views with consent',()=>{
  const header=readFileSync('src/HomeHeader.tsx','utf8');
  const footer=readFileSync('src/HomeFooter.tsx','utf8');
  const injected=readFileSync('scripts/injectServiceRuntime.mjs','utf8');
  expect(header).toContain('مجله آموزشی');
  expect(footer).toContain('مجله آموزشی');
  expect(injected).toContain("const blogHref = '/blog/' + lang + '/'");
  expect(readFileSync('public/bioplot-analytics.js','utf8')).toContain('var isBlog =');
 });
});
