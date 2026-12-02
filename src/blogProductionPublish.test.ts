import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
const read=(p:string)=>readFileSync(p,'utf8');
describe('Permanent editorial workflow guards',()=>{
 it('requires explicit approval and a successful exact preview before persisting and uploading',()=>{
  const w=read('.github/workflows/publish-blog-production.yml');
  expect(w).toContain('inputs.approved');
  expect(w).toContain('editorial-preview-manifest');
  expect(w).toContain('group: bioplot-deploy-production');
  expect(w).toContain('python3 scripts/prepare_blog_production.py');
  expect(w.indexOf('git push origin HEAD:main')).toBeLessThan(w.indexOf('python3 .github/scripts/deploy_ftps.py'));
  expect(w).not.toContain('git push --force');
  expect(w).toContain('prepare_blog_only.py --target production');
  expect(w).toContain('deploy_ftps.py --scope blog');
  expect(w).not.toContain('npm run build');
  expect(read('.github/workflows/preview-blog-staging.yml')).toContain('name: editorial-preview-manifest');
 });
 it('keeps the privileged token server-side and authenticates administrators',()=>{
  const edge=read('supabase/functions/request-blog-production/index.ts');
  expect(edge).toContain('client.auth.getUser(token)');
  expect(edge).toContain("client.rpc('is_bioplot_admin')");
  expect(edge).toContain('args.approved!==true');
  expect(edge).toContain('draft.revision !== revision');
  expect(read('src/blogProductionPublisher.ts')).not.toContain('GITHUB_WORKFLOW_TOKEN');
  expect(read('src/AdminBlogPage.tsx')).toContain('تأیید و انتشار در Production');
 });
});
