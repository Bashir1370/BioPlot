import {describe, expect, it} from 'vitest';
import {readFileSync} from 'node:fs';

const read=(path:string)=>readFileSync(path,'utf8');
const css={
 editorial:read('public/seo-services.css'),
 brand:read('src/home-brand-intro.css'),
 cards:read('src/home-order-services.css'),
 footer:read('src/home-footer.css'),
 design:read('src/orders/orders.css'),
};

describe('Public BioPlot typography alignment',()=>{
 it('justifies reading paragraphs in articles without changing headings and controls',()=>{
  expect(css.editorial).toContain('.blog-prose p');
  expect(css.editorial).toContain('.blog-prose li');
  expect(css.editorial).toContain('.blog-lead');
  expect(css.editorial).toContain('.blog-card-content p');
  expect(css.editorial).toContain('text-align: justify');
  expect(css.editorial).toContain('text-align-last: start');
  expect(css.editorial).toContain('text-justify: inter-word');
  expect(css.editorial).not.toMatch(/(?:^|\n)\s*(?:h1|button|a)\s*\{\s*text-align:\s*justify/m);
 });

 it('uses the same selective rule for services and public Home copy',()=>{
  for(const selector of ['.hero .lead','.section-heading p','.service-editorial > p','.service-faq-list dd','.steps li']){
   expect(css.editorial).toContain(selector);
  }
  expect(css.brand).toMatch(/\.home-shell \.home-brand-intro p \{\s*text-align: justify/);
  expect(css.cards).toMatch(/\.home-shell \.home-order-service-content p \{\s*text-align: justify/);
  expect(css.footer).toMatch(/\.home-footer-description \{\s*text-align: justify/);
  expect(css.design).toContain('.design-hub :is(');
  expect(css.design).toContain('.design-hero p');
  expect(css.design).toContain('.service-card p');
 });

 it('keeps source page templates connected to the shared editorial stylesheet',()=>{
  for(const lang of ['fa','en']){
   expect(read('public/services/'+lang+'/graphical-abstract/index.html')).toContain('href="/seo-services.css"');
  }
  const generator=read('scripts/build_blog.py');
  expect(generator).toContain('href="/seo-services.css"');
 });
});
