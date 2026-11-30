import {supabase} from './supabaseClient';

export type BlogStagingRequest={
 ok:true;
 message:string;
 workflowUrl:string;
 previewFa:string;
 previewEn:string;
 slug:string;
 revision:number;
};

const PUBLISH_FN = 'request-blog-staging';
const VALID_SLUG=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Only the saved draft slug and revision leave the browser.
 * Admin identity, draft existence and GitHub dispatch are verified server-side.
 * A successful response means QUEUED, not deployed.
 */
export async function requestBlogStaging(slug:string, revision:number):Promise<BlogStagingRequest>{
 if(slug.length>100||!VALID_SLUG.test(slug)||!Number.isSafeInteger(revision)||revision<1)
  throw new Error('ابتدا یک پیش‌نویس معتبر را ذخیره کنید.');
 const {data,error}=await supabase.functions.invoke<BlogStagingRequest>(PUBLISH_FN,{
  body:{slug,revision},
 });
 if(error){
  let message='';
  try{
   const context=error.context;
   if(context instanceof Response){
    const info=await context.clone().json() as {error?:string};
    message=typeof info.error==='string'?info.error:'';
    if(context.status===404&&!message)
     message='تابع انتشار Staging هنوز در Supabase نصب نشده است. راهنمای راه‌اندازی انتشار را بررسی کنید.';
   }
  }catch{/* Supabase may return a non-JSON error. */}
  throw new Error(message||'ارسال درخواست به سرویس انتشار انجام نشد. استقرار Edge Function و اتصال GitHub را بررسی کنید.');
 }
 if(!data?.ok||data.slug!==slug||data.revision!==revision)
  throw new Error('پاسخ سرویس انتشار کامل نیست؛ وضعیت GitHub Actions را بررسی کنید.');
 return data;
}
