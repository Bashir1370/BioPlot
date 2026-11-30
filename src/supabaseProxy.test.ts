import {afterEach,describe,expect,it,vi} from 'vitest';
import {onRequest} from '../functions/api/supabase/[[path]]';

const env={SUPABASE_URL:'https://project.supabase.co'};
afterEach(()=>vi.unstubAllGlobals());

describe('same-origin Supabase proxy',()=>{
 it('forwards a password auth request without sending site cookies',async()=>{
  const upstream=vi.fn(async(request:Request)=>{
   expect(request.url).toBe('https://project.supabase.co/auth/v1/token?grant_type=password');
   expect(request.method).toBe('POST');
   expect(request.headers.get('authorization')).toBe('Bearer public-key');
   expect(request.headers.get('cookie')).toBeNull();
   expect(await request.text()).toBe('{"email":"test@example.com"}');
   return new Response('{"access_token":"token"}',{headers:{'content-type':'application/json'}});
  });
  vi.stubGlobal('fetch',upstream);
  const request=new Request('https://bioplot.pages.dev/api/supabase/auth/v1/token?grant_type=password',{
   method:'POST',headers:{authorization:'Bearer public-key',cookie:'private-site-cookie'},body:'{"email":"test@example.com"}',
  });
  const response=await onRequest({request,env});
  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(await response.json()).toEqual({access_token:'token'});
  expect(upstream).toHaveBeenCalledOnce();
 });
 it('forwards published images and rejects paths outside Supabase APIs',async()=>{
  const upstream=vi.fn(async(request:Request)=>{
   expect(request.url).toBe('https://project.supabase.co/storage/v1/object/public/public-assets/image.png');
   return new Response('image',{headers:{'content-type':'image/png'}});
  });
  vi.stubGlobal('fetch',upstream);
  const image=await onRequest({request:new Request('https://bioplot.pages.dev/api/supabase/storage/v1/object/public/public-assets/image.png'),env});
  expect(await image.text()).toBe('image');
  expect((await onRequest({request:new Request('https://bioplot.pages.dev/api/supabase/evil'),env})).status).toBe(404);
  expect(upstream).toHaveBeenCalledOnce();
 });
 it('forwards uploaded raw image bytes and MIME type without an empty request body',async()=>{
  const binary=new Uint8Array([137,80,78,71,13,10,26,10,10,20,30,40]);
  const upstream=vi.fn(async(request:Request)=>{
   expect(request.url).toBe('https://project.supabase.co/storage/v1/object/public-assets/blog/cover.png');
   expect(request.method).toBe('POST');
   expect(request.headers.get('content-type')).toBe('image/png');
   expect(request.headers.get('authorization')).toBe('Bearer test-user-token');
   expect(Array.from(new Uint8Array(await request.arrayBuffer()))).toEqual(Array.from(binary));
   return new Response('{"Key":"public-assets/blog/cover.png"}',{status:200,headers:{'content-type':'application/json'}});
  });
  vi.stubGlobal('fetch',upstream);
  const response=await onRequest({request:new Request('https://staging.bioplot.ir/api/supabase/storage/v1/object/public-assets/blog/cover.png',{
   method:'POST',headers:{authorization:'Bearer test-user-token','content-type':'image/png'},
   body:binary,
  }),env});
  expect(response.status).toBe(200);
  expect(upstream).toHaveBeenCalledOnce();
 });
 it('forwards protected Edge Function POST requests with the current user JWT',async()=>{
  const payload=JSON.stringify({slug:'scientific-figure-design-guide',revision:2});
  const upstream=vi.fn(async(request:Request)=>{
   expect(request.url).toBe('https://project.supabase.co/functions/v1/request-blog-staging');
   expect(request.method).toBe('POST');
   expect(request.headers.get('authorization')).toBe('Bearer session-jwt');
   expect(request.headers.get('apikey')).toBe('sb_publishable_public');
   expect(request.headers.get('cookie')).toBeNull();
   expect(await request.text()).toBe(payload);
   return new Response(JSON.stringify({ok:true,slug:'scientific-figure-design-guide',revision:2}),{
    status:202,headers:{'content-type':'application/json'},
   });
  });
  vi.stubGlobal('fetch',upstream);
  const result=await onRequest({request:new Request('https://bioplot.pages.dev/api/supabase/functions/v1/request-blog-staging',{
   method:'POST',
   headers:{authorization:'Bearer session-jwt',apikey:'sb_publishable_public',cookie:'site-private', 'content-type':'application/json'},
   body:payload,
  }),env});
  expect(result.status).toBe(202);
  expect((await result.json()).ok).toBe(true);
  expect(upstream).toHaveBeenCalledOnce();
 });
 it('returns a real HTTP error when the upstream network fails',async()=>{
  vi.stubGlobal('fetch',vi.fn(async()=>{throw new TypeError('Failed to fetch');}));
  const response=await onRequest({request:new Request('https://bioplot.pages.dev/api/supabase/auth/v1/user'),env});
  expect(response.status).toBe(502);
 });
});
