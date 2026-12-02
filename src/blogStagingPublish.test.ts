import {describe,expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
const read=(file:string)=>readFileSync(file,'utf8');

describe('Editorial Staging publication safety',()=>{
 it('never carries a GitHub token or a Supabase service role into the browser bundle',()=>{
  const browser=read('src/blogStagingPublisher.ts');
  expect(browser).toContain("supabase.functions.invoke");
  expect(browser).toContain('body:{slug,revision}');
  expect(browser).not.toContain('GITHUB_WORKFLOW_TOKEN');
  expect(browser).not.toContain('SUPABASE_SERVICE_ROLE_KEY');
  expect(browser).not.toContain("api.github.com");
 });
 it('authenticates actual admin identity before dispatching a revision-locked workflow',()=>{
  const edge=read('supabase/functions/request-blog-staging/index.ts');
  expect(edge).toContain('client.auth.getUser(token)');
  expect(edge).toContain("client.rpc('is_bioplot_admin')");
  expect(edge).toContain("from('blog_article_drafts')");
  expect(edge).toContain('draft.revision !== revision');
  expect(edge).toContain("Deno.env.get('GITHUB_WORKFLOW_TOKEN')");
  expect(edge).toContain("ref:'main'");
  expect(edge).not.toContain('service_role');
  expect(edge).toContain("upstream.status !== 204");
 });
 it('deploys only to staging and uses the same FTPS concurrency lock',()=>{
  const workflow=read('.github/workflows/preview-blog-staging.yml');
  const base=read('.github/workflows/deploy-bioplot.yml');
  expect(workflow).toContain('group: bioplot-deploy-staging');
  expect(base).toContain("bioplot-deploy-");
  expect(workflow).toContain('name: staging');
  expect(workflow).not.toContain('name: production');
  expect(workflow).toContain('secrets.SUPABASE_SERVICE_ROLE_KEY');
  expect(workflow).toContain('python3 scripts/stage_blog_draft.py');
  expect(workflow).toContain('python3 scripts/noindex_staging_blog.py');
  expect(workflow).toContain('test -s "dist/blog/fa/$ARTICLE_SLUG/index.html"');
  expect(workflow).toContain('test -s "dist/blog/en/$ARTICLE_SLUG/index.html"');
  expect(workflow).toContain('prepare_blog_only.py --target staging');
  expect(workflow).toContain('deploy_ftps.py --scope blog');
  expect(workflow).not.toContain('npm run build');
  expect(workflow).not.toContain('git push');
  expect(workflow).not.toContain('contents: write');
 });
 it('admin offers action only for saved, current and complete bilingual drafts',()=>{
  const editor=read('src/AdminBlogPage.tsx');
  expect(editor).toContain('requestBlogStaging(article.slug,revision)');
  expect(editor).toContain('disabled={busy||dirty||revision===null||issues.length>0||!storageReady}');
  expect(editor).toContain('این پیام به معنای اتمام Deploy نیست');
  expect(editor).toContain('ارسال به Staging');
 });
 it('build validates article and never commits or updates Production',()=>{
  const build=read('scripts/stage_blog_draft.py');
  expect(build).toContain('validate(output)');
  expect(build).toContain('row.get("revision") != revision');
  expect(build).toContain('row.get("slug") != slug');
  expect(build).toContain('SOURCE.write_text(');
  expect(build).not.toContain('subprocess');
  expect(build).not.toContain('git push');
  expect(read('scripts/noindex_staging_blog.py')).toContain('noindex,nofollow');
 });
});
