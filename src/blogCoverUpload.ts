import {supabase} from './supabaseClient';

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
type SupabaseErrorLike={message?:string;status?:number|string;statusCode?:number|string;code?:string};
export function describeBlogCoverUploadError(reason:unknown):string{
 const err=(reason??{}) as SupabaseErrorLike;
 const status=Number(err.statusCode??err.status??0);
 const code=String(err.code??'').toLowerCase();
 const detail=String(err.message??'').toLowerCase();
 if(status===401 || /jwt|unauthorized|invalid token/.test(detail))
  return 'نشست ورود شما معتبر نیست. دوباره با حساب مدیر وارد شوید و آپلود را تکرار کنید.';
 if(status===403 || /row-level|row level|permission denied|not authorized|insufficient_privilege/.test(detail) || code==='42501')
  return 'دسترسی آپلود در مخزن public-assets مجاز نیست. سیاست «public_assets_admin_insert» و حساب مدیر را در Supabase بررسی کنید.';
 if(status===404 || /bucket not found|bucket does not exist|not found/i.test(detail))
  return 'مخزن public-assets در Supabase یافت نشد. Migration پایهٔ BioPlot مربوط به Storage را بررسی کنید.';
 if(status===413 || /too large|size limit|maximum file size|exceeds/.test(detail))
  return 'حجم تصویر بیش از سقف مجاز در Supabase Storage است. تصویر کوچک‌تری انتخاب کنید.';
 if(status===415 || /mime|content.?type|not allowed|unsupported/.test(detail))
  return 'فرمت تصویر در تنظیمات مخزن مجاز نیست؛ فقط JPG، PNG یا WebP بارگذاری کنید.';
 if(detail.includes('fetch') || detail.includes('network') || detail.includes('timeout') || status===502 || status===503)
  return 'ارتباط با سرویس تصاویر برقرار نشد. اتصال شبکه و مسیر /api/supabase/storage را بررسی کنید.';
 const hint=status>0 ? ' (کد '+status+')' : '';
 return 'آپلود تصویر کامل نشد'+hint+'. بخش Storage و سیاست‌های دسترسی public-assets را بررسی کنید.';
}

/** Return a portable same-origin public image URL for staging and production. */
export async function uploadBlogCover(file:File):Promise<string>{
 const check=validateBlogCoverFile(file);
 if(check)throw new Error(check);
 const ext=EXTENSION[file.type];
 const filename=crypto.randomUUID()+'.'+ext;
 const storagePath='blog/'+filename;
 const {error}=await supabase.storage.from(BLOG_COVER_BUCKET).upload(storagePath,file,{
  contentType:file.type,
  upsert:false,
  cacheControl:'3600',
 });
 if(error)throw new Error(describeBlogCoverUploadError(error));
 const publicUrl=supabase.storage.from(BLOG_COVER_BUCKET).getPublicUrl(storagePath).data.publicUrl;
 const path=new URL(publicUrl).pathname;
 const expected='/api/supabase/storage/v1/object/public/'+BLOG_COVER_BUCKET+'/'+storagePath;
 if(path!==expected)throw new Error('آدرس عمومی تصویر با مسیر ذخیره‌سازی سایت سازگار نیست. تنظیمات Supabase را بررسی کنید.');
 return path;
}
