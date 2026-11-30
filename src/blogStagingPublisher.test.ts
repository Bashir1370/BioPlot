import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';

vi.mock('./supabaseClient',()=>({
 directSupabaseUrl:'https://project.supabase.co',
 supabasePublishableKey:'sb_publishable_test_public',
 supabase:{
  auth:{getSession:vi.fn(async()=>({data:{session:{access_token:'test-user-jwt'}},error:null}))},
  functions:{invoke:vi.fn()},
 },
}));
import {supabase} from './supabaseClient';
import {requestBlogStaging} from './blogStagingPublisher';

const slug='scientific-figure-design-guide';
const revision=2;
const accepted={
 ok:true,slug,revision,message:'Queued',
 workflowUrl:'https://github.com/Bashir1370/BioPlot/actions/workflows/preview-blog-staging.yml',
 previewFa:'https://staging.bioplot.ir/blog/fa/'+slug+'/',
 previewEn:'https://staging.bioplot.ir/blog/en/'+slug+'/',
};
const invoke=vi.mocked(supabase.functions.invoke);

beforeEach(()=>{vi.clearAllMocks();});
afterEach(()=>vi.unstubAllGlobals());

describe('admin publication from hosts without Edge proxy routing',()=>{
 it('uses a valid same-origin result without re-dispatching',async()=>{
  invoke.mockResolvedValueOnce({data:accepted,error:null} as never);
  const direct=vi.fn();
  vi.stubGlobal('fetch',direct);
  expect(await requestBlogStaging(slug,revision)).toEqual(accepted);
  expect(direct).not.toHaveBeenCalled();
 });
 it('falls back to authenticated Supabase Edge endpoint on an HTML SPA response',async()=>{
  invoke.mockResolvedValueOnce({data:'<!doctype html><html><body>BioPlot</body></html>',error:null} as never);
  const direct=vi.fn(async(url:string,opts:RequestInit)=>{
   expect(url).toBe('https://project.supabase.co/functions/v1/request-blog-staging');
   const headers=opts.headers as Record<string,string>;
   expect(headers.apikey).toBe('sb_publishable_test_public');
   expect(headers.authorization).toBe('Bearer test-user-jwt');
   expect(JSON.parse(opts.body as string)).toEqual({slug,revision});
   return new Response(JSON.stringify(accepted),{status:202,headers:{'content-type':'application/json'}});
  });
  vi.stubGlobal('fetch',direct);
  expect(await requestBlogStaging(slug,revision)).toEqual(accepted);
  expect(direct).toHaveBeenCalledOnce();
 });
 it('surfaces the actual Edge Function missing-configuration error',async()=>{
  const proxyError=Object.assign(new Error('HTTP error'),{
   context:new Response(JSON.stringify({error:'اتصال امن انتشار به GitHub هنوز تنظیم نشده است.'}),{
    status:503,headers:{'content-type':'application/json'},
   }),
  });
  invoke.mockResolvedValueOnce({data:null,error:proxyError} as never);
  const direct=vi.fn();
  vi.stubGlobal('fetch',direct);
  await expect(requestBlogStaging(slug,revision)).rejects.toThrow('اتصال امن انتشار به GitHub');
  expect(direct).not.toHaveBeenCalled();
 });
 it('provides a clear hosting message when direct Supabase is unreachable',async()=>{
  invoke.mockResolvedValueOnce({data:'<html>Fallback</html>',error:null} as never);
  vi.stubGlobal('fetch',vi.fn(async()=>{throw new Error('blocked');}));
  await expect(requestBlogStaging(slug,revision)).rejects.toThrow('/api/supabase/functions/v1');
 });
});
