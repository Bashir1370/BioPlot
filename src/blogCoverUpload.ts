import {supabase} from './supabaseClient';
import {optimizePublicImage,PUBLIC_IMAGE_CACHE_SECONDS,type ImageDimensions,type OptimizedImage} from './publicImageOptimizer';
import {validBlogImage} from './blogArticleModel';

/**
 * Blog images are PUBLIC marketing assets, never customer attachments.
 * The existing public-assets bucket is provisioned by the BioPlot foundation
 * and its insert policy requires public.is_bioplot_admin().
 */
export const BLOG_COVER_BUCKET='public-assets';
export const BLOG_COVER_MAX_BYTES=5*1024*1024;
export const BLOG_COVER_TYPES=['image/jpeg','image/png','image/webp'] as const;
const EXTENSION:Record<string,string>={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'};

export function validateBlogCoverFile(file:Pick<File,'type'|'size'>):string|null{
 if(!BLOG_COVER_TYPES.some(type=>type===file.type))return 'فرمت مجاز برای تصویر مقاله JPG، PNG یا WebP است.';
 if(file.size===0)return 'فایل تصویر خالی است.';
 if(file.size>BLOG_COVER_MAX_BYTES)return 'حجم تصویر نباید بیشتر از ۵ مگابایت باشد.';
 return null;
}
type SupabaseErrorLike={
 message?:string;
 status?:number|string;
 statusCode?:number|string;
 code?:string;
 error?:string;
};

/** Supabase Storage can return HTTP 400 for multiple unrelated failures.
 * Show a redacted, bounded excerpt of its real error rather than guessing
 * that every HTTP 400 means broken bucket RLS. Never show credentials.
 */
function safeStorageDiagnostic(value:unknown):string{
 if(typeof value!=='string')return '';
 return value
  .replace(/Bearer\s+\S+/gi,'Bearer [redacted]')
  .replace(/(access_token|refresh_token|apikey|service_role|password)\s*["=:]\s*["']?[^"',\s}]+/gi,'$1=[redacted]')
  .replace(/\beyJ[A-Za-z0-9_-]{40,}(?:\.[A-Za-z0-9_-]+){1,2}\b/g,'[redacted-token]')
  .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi,'[redacted-email]')
  .replace(/[<>]/g,'')
  .slice(0,280)
  .trim();
}

export function describeBlogCoverUploadError(reason:unknown):string{
 const err=(reason??{}) as SupabaseErrorLike;
 const status=Number(err.statusCode??err.status??0);
 const code=safeStorageDiagnostic(err.code);
 const raw=safeStorageDiagnostic(err.message??err.error);
 const detail=raw.toLowerCase();
 const errCode=code.toLowerCase();
 const context=raw ? ' — پاسخ Storage: '+raw+(code?' ['+code+']':'') : (code ? ' — خطای Storage: '+code : '');
 const suffix=status>0 ? ' (HTTP '+status+')' : '';
 if(status===401 || /jwt|unauthorized|invalid token/.test(detail))
  return 'نشست ورود شما معتبر نیست. دوباره با حساب مدیر وارد شوید و آپلود را تکرار کنید.'+suffix+context;
 if(status===403 || /row-level|row level|permission denied|not authorized|insufficient_privilege/.test(detail) || errCode==='42501' || errCode==='unauthorized')
  return 'دسترسی آپلود در مخزن public-assets مجاز نیست. سیاست‌های Storage و حساب مدیر را بررسی کنید.'+suffix+context;
 // Supabase Storage often uses HTTP 400 even for a missing bucket or bad type.
 if(status===404 || /bucket not found|bucket does not exist|bucketnotfound|no such bucket/.test(detail+' '+errCode))
  return 'مخزن public-assets در پروژه‌ای که سایت به آن متصل است پیدا نشد.'+suffix+context;
 if(status===413 || /too large|size limit|maximum file size|exceeds|entitytoolarge|payloadtoolarge/.test(detail+' '+errCode))
  return 'حجم تصویر از سقف مجاز Storage بیشتر است. تصویر کوچک‌تری انتخاب کنید.'+suffix+context;
 if(status===415 || /mime|content.?type|not allowed|unsupported|invalidmime/.test(detail+' '+errCode))
  return 'فرمت تصویر در تنظیمات مخزن مجاز نیست؛ JPG، PNG یا WebP را بررسی کنید.'+suffix+context;
 if(/no content provided|nocontentprovided/.test(detail+' '+errCode))
  return 'محتوای تصویر به Supabase Storage نرسیده است. فایل اکنون به‌صورت باینری ارسال می‌شود؛ اگر این خطا تکرار شد، پراکسی /api/supabase/storage در هاست باید طوری اصلاح شود که بدنهٔ POST را کامل منتقل کند.'+suffix+context;
 if(detail.includes('fetch') || detail.includes('network') || detail.includes('timeout') || status===502 || status===503)
  return 'ارتباط با سرویس تصاویر برقرار نشد. اتصال شبکه و مسیر /api/supabase/storage را بررسی کنید.'+suffix+context;
 if(/invalidkey|invalid key|invalid path|invalidpath|duplicate|resourcealreadyexists/.test(detail+' '+errCode))
  return 'Storage آدرس فایل را نپذیرفت یا فایل از قبل وجود دارد.'+suffix+context;
 return 'آپلود تصویر انجام نشد'+suffix+context+'. در صورت تکرار، پاسخ Network درخواست /storage/v1/object را بررسی کنید.';
}

/** Return a portable same-origin public image URL for staging and production. */
async function uploadDisplayFile(file:File):Promise<string>{
 const check=validateBlogCoverFile(file);
 if(check)throw new Error(check);
 const ext=EXTENSION[file.type];
 const filename=crypto.randomUUID()+'.'+ext;
 const storagePath='blog/'+filename;
 // A File/Blob makes storage-js use multipart/form-data. Our same-origin
 // /api/supabase proxy can forward metadata while losing multipart payload.
 // Send raw bytes instead: storage-js uses application-specific content-type
 // and the actual ArrayBuffer as the POST body, without FormData wrapping.
 const bytes=await file.arrayBuffer();
 if(bytes.byteLength!==file.size || bytes.byteLength===0)
  throw new Error('خواندن محتوای تصویر کامل نشد. فایل را دوباره انتخاب کنید.');
 const {error}=await supabase.storage.from(BLOG_COVER_BUCKET).upload(storagePath,bytes,{
  contentType:file.type,
  upsert:false,
  cacheControl:PUBLIC_IMAGE_CACHE_SECONDS,
 });
 if(error)throw new Error(describeBlogCoverUploadError(error));
 const publicUrl=supabase.storage.from(BLOG_COVER_BUCKET).getPublicUrl(storagePath).data.publicUrl;
 const path=new URL(publicUrl).pathname;
 const expected='/api/supabase/storage/v1/object/public/'+BLOG_COVER_BUCKET+'/'+storagePath;
 if(path!==expected)throw new Error('آدرس عمومی تصویر با مسیر ذخیره‌سازی سایت سازگار نیست. تنظیمات Supabase را بررسی کنید.');
 return path;
}

export type BlogDisplayUpload={image:string;size:ImageDimensions;thumbnail?:ImageDimensions & {image:string};originalBytes:number;displayBytes:number;thumbnailBytes:number};
async function storeOptimized(result:OptimizedImage){
 const image=await uploadDisplayFile(result.file);
 return {image,width:result.width,height:result.height};
}
export async function uploadBlogDisplayImage(file:File,kind:'cover'|'figure'='cover'):Promise<BlogDisplayUpload>{
 const issue=validateBlogCoverFile(file);
 if(issue)throw new Error(issue);
 const main=await optimizePublicImage(file,kind);
 const small=kind==='cover'&&Math.max(main.width,main.height)>800?await optimizePublicImage(file,'thumbnail'):undefined;
 const stored=await storeOptimized(main);
 const thumbnail=small?await storeOptimized(small):undefined;
 return {image:stored.image,size:{width:stored.width,height:stored.height},thumbnail,originalBytes:file.size,displayBytes:main.file.size,thumbnailBytes:small?.file.size??0};
}
export async function uploadBlogCover(file:File):Promise<string>{
 return (await uploadBlogDisplayImage(file,'figure')).image;
}
export async function optimizeExistingBlogImage(path:string,kind:'cover'|'figure'):Promise<BlogDisplayUpload>{
 if(!validBlogImage(path)||!path.startsWith('/api/supabase/storage/v1/object/public/'))throw new Error('فقط تصاویر عمومی بارگذاری‌شده قابل بهینه‌سازی هستند.');
 const response=await fetch(path,{credentials:'same-origin',redirect:'error'});
 if(!response.ok)throw new Error('دریافت تصویر قبلی انجام نشد.');
 const blob=await response.blob();
 const file=new File([blob],path.split('/').pop()||'image',{type:blob.type});
 return uploadBlogDisplayImage(file,kind);
}
