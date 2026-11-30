// @vitest-environment jsdom
import {beforeEach,describe,it,expect,vi} from 'vitest';

const mocked=vi.hoisted(()=>({
 bucket:'',path:'',error:null as null|{message:string;statusCode?:string},
}));
vi.mock('./supabaseClient',()=>({
 supabase:{storage:{from:(bucket:string)=>({
  upload:async(path:string)=>{mocked.bucket=bucket;mocked.path=path;return {error:mocked.error};},
  getPublicUrl:(path:string)=>({data:{publicUrl:'https://staging.bioplot.ir/api/supabase/storage/v1/object/public/'+bucket+'/'+path}})
 })}}
}));

import {BLOG_COVER_BUCKET,uploadBlogCover,validateBlogCoverFile,describeBlogCoverUploadError} from './blogCoverUpload';

beforeEach(()=>{
 mocked.bucket='';mocked.path='';mocked.error=null;
 vi.stubGlobal('crypto',{randomUUID:()=>'f471b834-282c-42e8-8ef8-abcabcabcabc'});
});
const img=(type:string,size=500)=>new File([new Uint8Array(size)],'cover',{type});

describe('Admin blog cover upload',()=>{
 it('saves safe images into the existing public-assets bucket',async()=>{
  const path=await uploadBlogCover(img('image/png'));
  expect(BLOG_COVER_BUCKET).toBe('public-assets');
  expect(mocked.bucket).toBe('public-assets');
  expect(mocked.path).toBe('blog/f471b834-282c-42e8-8ef8-abcabcabcabc.png');
  expect(path).toBe('/api/supabase/storage/v1/object/public/public-assets/'+mocked.path);
 });
 it('rejects an invalid file before sending it to storage',async()=>{
  expect(validateBlogCoverFile(img('text/plain'))).toContain('JPG');
  expect(validateBlogCoverFile(img('image/png',0))).toContain('خالی');
  expect(validateBlogCoverFile({type:'image/jpeg',size:5*1024*1024+1})).toContain('۵ مگابایت');
  await expect(uploadBlogCover(img('text/plain'))).rejects.toThrow();
  expect(mocked.path).toBe('');
 });
 it('explains bucket, policy and file size failures without hiding the reason',async()=>{
  expect(describeBlogCoverUploadError({message:'Bucket not found',statusCode:'404'})).toContain('مخزن public-assets');
  expect(describeBlogCoverUploadError({message:'new row violates row-level security policy',statusCode:'403'})).toContain('public_assets_admin_insert');
  expect(describeBlogCoverUploadError({message:'Payload too large',status:413})).toContain('حجم');
  // HTTP 400 is not a diagnosis. Show Supabase's actual error class/message.
  expect(describeBlogCoverUploadError({message:'Bucket not found',statusCode:'400',code:'BucketNotFound'})).toContain('مخزن public-assets');
  expect(describeBlogCoverUploadError({message:'The mime type image/png is not supported',statusCode:'400',code:'InvalidMimeType'})).toContain('فرمت');
  expect(describeBlogCoverUploadError({message:'unexpected storage response',statusCode:'400',code:'BadRequest'})).toContain('پاسخ Storage: unexpected storage response');
  expect(describeBlogCoverUploadError({message:'Bearer eyJabcdefghijABCDEFGHIJabcdefghijABCDEFGHIJabcdefghijABCDEFGHIJ.secret.payload failed',statusCode:'400'})).not.toContain('Bearer eyJ');
  expect(describeBlogCoverUploadError({message:'User admin@example.com cannot upload',statusCode:'400'})).not.toContain('admin@example.com');
  mocked.error={message:'new row violates row-level security policy',statusCode:'403'};
  await expect(uploadBlogCover(img('image/webp'))).rejects.toThrow('public_assets_admin_insert');
 });
});
