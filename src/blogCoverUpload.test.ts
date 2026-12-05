// @vitest-environment jsdom
import {beforeEach,describe,it,expect,vi} from 'vitest';

const mocked=vi.hoisted(()=>({
 bucket:'',path:'',body:null as unknown,error:null as null|{message:string;statusCode?:string},
}));
vi.mock('./supabaseClient',()=>({
 supabase:{storage:{from:(bucket:string)=>({
  upload:async(path:string,body:unknown)=>{mocked.bucket=bucket;mocked.path=path;mocked.body=body;return {error:mocked.error};},
  getPublicUrl:(path:string)=>({data:{publicUrl:'https://staging.bioplot.ir/api/supabase/storage/v1/object/public/'+bucket+'/'+path}})
 })}}
}));

vi.mock('./publicImageOptimizer',()=>({PUBLIC_IMAGE_CACHE_SECONDS:'31536000',optimizePublicImage:async(file:File)=>({file,width:800,height:500,originalBytes:file.size})}));
import {BLOG_COVER_BUCKET,uploadBlogCover,validateBlogCoverFile,describeBlogCoverUploadError} from './blogCoverUpload';

beforeEach(()=>{
 mocked.bucket='';mocked.path='';mocked.body=null;mocked.error=null;
 vi.stubGlobal('crypto',{randomUUID:()=>'f471b834-282c-42e8-8ef8-abcabcabcabc'});
});
const img=(type:string,size=500)=>{
 const bytes=new Uint8Array(size);
 if(size>0)bytes[0]=137;
 const file=new File([bytes],'cover',{type});
 // jsdom's File may not implement arrayBuffer; real browsers do.
 Object.defineProperty(file,'arrayBuffer',{value:async()=>bytes.buffer,configurable:true});
 return file;
};

describe('Admin blog cover upload',()=>{
 it('saves safe images into the existing public-assets bucket',async()=>{
  const path=await uploadBlogCover(img('image/png'));
  expect(BLOG_COVER_BUCKET).toBe('public-assets');
  expect(mocked.bucket).toBe('public-assets');
  expect(mocked.path).toBe('blog/f471b834-282c-42e8-8ef8-abcabcabcabc.png');
  expect(mocked.body).toBeInstanceOf(ArrayBuffer);
  expect((mocked.body as ArrayBuffer).byteLength).toBe(500);
  expect(new Uint8Array(mocked.body as ArrayBuffer)[0]).toBe(137);
  expect(path).toBe('/api/supabase/storage/v1/object/public/public-assets/'+mocked.path);
 });
 it('rejects an invalid file before sending it to storage',async()=>{
  expect(validateBlogCoverFile(img('text/plain'))).toContain('JPG');
  expect(validateBlogCoverFile(img('image/png',0))).toContain('خالی');
  expect(validateBlogCoverFile({type:'image/jpeg',size:5*1024*1024+1})).toContain('۵ مگابایت');
  await expect(uploadBlogCover(img('text/plain'))).rejects.toThrow();
  expect(mocked.path).toBe('');
  const broken=img('image/png');
  Object.defineProperty(broken,'arrayBuffer',{value:async()=>new ArrayBuffer(1),configurable:true});
  await expect(uploadBlogCover(broken)).rejects.toThrow('خواندن محتوای تصویر');
  expect(mocked.path).toBe('');
 });
 it('explains bucket, policy and file size failures without hiding the reason',async()=>{
  expect(describeBlogCoverUploadError({message:'Bucket not found',statusCode:'404'})).toContain('مخزن public-assets');
  expect(describeBlogCoverUploadError({message:'new row violates row-level security policy',statusCode:'403'})).toContain('سیاست‌های Storage');
  expect(describeBlogCoverUploadError({message:'Payload too large',status:413})).toContain('حجم');
  // HTTP 400 is not a diagnosis. Show Supabase's actual error class/message.
  expect(describeBlogCoverUploadError({message:'Bucket not found',statusCode:'400',code:'BucketNotFound'})).toContain('مخزن public-assets');
  expect(describeBlogCoverUploadError({message:'No content provided',statusCode:'400',code:'InvalidRequest'})).toContain('محتوای تصویر');
  expect(describeBlogCoverUploadError({message:'The mime type image/png is not supported',statusCode:'400',code:'InvalidMimeType'})).toContain('فرمت');
  expect(describeBlogCoverUploadError({message:'unexpected storage response',statusCode:'400',code:'BadRequest'})).toContain('پاسخ Storage: unexpected storage response');
  expect(describeBlogCoverUploadError({message:'Bearer eyJabcdefghijABCDEFGHIJabcdefghijABCDEFGHIJabcdefghijABCDEFGHIJ.secret.payload failed',statusCode:'400'})).not.toContain('Bearer eyJ');
  expect(describeBlogCoverUploadError({message:'User admin@example.com cannot upload',statusCode:'400'})).not.toContain('admin@example.com');
  mocked.error={message:'new row violates row-level security policy',statusCode:'403'};
  await expect(uploadBlogCover(img('image/webp'))).rejects.toThrow('سیاست‌های Storage');
 });
});
