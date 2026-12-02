import {describe,expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {blankBlogArticle,blogInitialArticles,blogPublicationIssues,copyBlogArticle,validateBlogDraft} from './blogArticleModel';

describe('Admin article editor foundation',()=>{
 it('preloads the current published bilingual guides without modifying their source',()=>{
  expect(blogInitialArticles.length).toBeGreaterThanOrEqual(3);
  for(const article of blogInitialArticles){
   expect(()=>validateBlogDraft(article)).not.toThrow();
   expect(blogPublicationIssues(article)).toEqual([]);
   const clone=copyBlogArticle(article);
   clone.fa.title='عنوان آزمایشی';
   expect(article.fa.title).not.toBe('عنوان آزمایشی');
  }
 });
 it('validates safe slugs and allows incomplete new drafts without publishing',()=>{
  const article=blankBlogArticle();
  expect(()=>validateBlogDraft(article)).toThrow(/slug/);
  article.slug='new-research-guide';
  expect(()=>validateBlogDraft(article)).not.toThrow();
  expect(blogPublicationIssues(article).length).toBeGreaterThan(0);
  article.slug='../dashboard';
  expect(()=>validateBlogDraft(article)).toThrow();
  article.slug='admin-blog';
  article.image='https://untrusted.example.org/tracker.png';
  expect(()=>validateBlogDraft(article)).toThrow();
 });
 it('accepts a portable uploaded image path on both production and staging',()=>{
  const article=blankBlogArticle();
  article.slug='my-new-guide';
  article.image='/api/supabase/storage/v1/object/public/public-assets/blog/f471b834-282c-42e8-8ef8-abcabcabcabc.webp';
  expect(()=>validateBlogDraft(article)).not.toThrow();
  const source=readFileSync('scripts/build_blog.py','utf8');
  expect(source).toContain('(?:public-assets|bioplot-studio-media)/blog/');
 });
 it('enforces admin-only RLS for reading and writing drafts',()=>{
  const sql=readFileSync('supabase/migrations/20261130110000_blog_article_drafts.sql','utf8');
  expect(sql).toContain('enable row level security');
  expect(sql).toContain('revoke all on public.blog_article_drafts from public,anon,authenticated');
  expect(sql).toContain("using (public.is_bioplot_admin()) with check (public.is_bioplot_admin())");
  const repository=readFileSync('src/blogDraftRepository.ts','utf8');
  expect(repository).toContain(".eq('revision',revision)");
  expect(repository).toContain("supabase.auth.getUser()");
 });
 it('only exposes the editor via an admin-gated lazy route and dashboard link',()=>{
  expect(readFileSync('src/main.tsx','utf8')).toContain("location.pathname.replace(/\\/+$/,'')==='/admin/blog'");
  expect(readFileSync('src/WorkspaceSidebar.tsx','utf8')).toContain('href="/admin/blog"');
  const editor=readFileSync('src/AdminBlogPage.tsx','utf8');
  expect(editor).toContain("getAdminSessionState");
  expect(editor).toContain("access==='denied'");
  expect(editor).toContain('ذخیره پیش‌نویس');
  expect(editor).toContain('نسخه عمومی سایت تغییر نکرده است');
  expect(editor).not.toContain('publishBlogArticle(');
 });
});
