import {supabase,directSupabaseUrl,supabasePublishableKey} from './supabaseClient';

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

function isStagingResponse(value:unknown,slug:string,revision:number):value is BlogStagingRequest{
 if(!value||typeof value!=='object')return false;
 const body=value as Partial<BlogStagingRequest>;
 return body.ok===true && body.slug===slug && body.revision===revision
  && typeof body.workflowUrl==='string'
  && typeof body.previewFa==='string'
  && typeof body.previewEn==='string';
}

function readServerError(data:unknown):string{
 if(data&&typeof data==='object'&&'error' in data){
  const value=(data as {error?:unknown}).error;
  if(typeof value==='string'&&value.length<350)return value;
 }
 return '';
}

/**
 * Some BioPlot hosts proxy only /auth, /rest and /storage and respond with
 * the React SPA HTML for /functions/v1. Call the Supabase Edge Function
 * directly as a fallback, using the CURRENT user's JWT and public apikey.
 * No service_role key or GitHub credentials are handled in the browser.
 */
async function callDirectEdgeFunction(slug:string,revision:number):Promise<BlogStagingRequest>{
 const {data:{session},error:sessionError}=await supabase.auth.getSession();
 if(sessionError||!session?.access_token)
  throw new Error('برای انتشار باید دوباره با حساب مدیر وارد شوید.');
 let response:Response;
 try{
  response=await fetch(directSupabaseUrl.replace(/\/$/,'')+'/functions/v1/'+PUBLISH_FN,{
   method:'POST',
   mode:'cors',
   credentials:'omit',
   headers:{
    'content-type':'application/json',
    'apikey':supabasePublishableKey,
    'authorization':'Bearer '+session.access_token,
   },
   body:JSON.stringify({slug,revision}),
  });
 }catch{
  throw new Error('پراکسی هاست مسیر /functions/v1 را پشتیبانی نمی‌کند و ارتباط مستقیم با Supabase نیز برقرار نشد. مسیر /api/supabase/functions/v1 را در تنظیمات پراکسی هاست فعال کنید.');
 }
 const contentType=response.headers.get('content-type')||'';
 let data:unknown=null;
 if(contentType.includes('application/json'))
  try{data=await response.json();}catch{/* Invalid upstream JSON. */}
 if(!response.ok){
  throw new Error(readServerError(data)||('سرویس انتشار پاسخ HTTP '+response.status+' داد. تنظیمات تابع و GitHub Secrets را بررسی کنید.'));
 }
 if(!isStagingResponse(data,slug,revision))
  throw new Error('پاسخ تابع انتشار معتبر نیست. وضعیت تابع Supabase را بررسی کنید.');
 return data;
}

/** Requesting merely QUEUES a Staging build; success is not publication. */
export async function requestBlogStaging(slug:string,revision:number):Promise<BlogStagingRequest>{
 if(slug.length>100||!VALID_SLUG.test(slug)||!Number.isSafeInteger(revision)||revision<1)
  throw new Error('ابتدا یک پیش‌نویس معتبر را ذخیره کنید.');

 const {data,error}=await supabase.functions.invoke<unknown>(PUBLISH_FN,{body:{slug,revision}});
 if(!error){
  if(isStagingResponse(data,slug,revision))return data;
  // Only retry on a confirmed HTML SPA fallback. Never issue a duplicate
  // dispatch when the upstream returned a meaningful JSON response.
  if(typeof data==='string'&&/<(?:!doctype\s+html|html\b)/i.test(data))
   return callDirectEdgeFunction(slug,revision);
  throw new Error('پاسخ سرویس انتشار کامل نیست. محتوای پاسخ سرور با ساختار مورد انتظار مطابقت ندارد.');
 }

 const context=error.context;
 if(context instanceof Response){
  let body:unknown=null;
  try{body=await context.clone().json();}catch{/* The host may return HTML. */}
  const message=readServerError(body);
  if(message)throw new Error(message);
  // 404 / 405 without Supabase JSON means the same-origin gateway did not
  // forward the function route; request the direct Supabase Edge Function.
  const type=context.headers.get('content-type')||'';
  if((context.status===404||context.status===405)&&!type.includes('application/json'))
   return callDirectEdgeFunction(slug,revision);
  throw new Error('سرویس انتشار پاسخ HTTP '+context.status+' داد. اتصال Supabase و GitHub را بررسی کنید.');
 }
 // Fetch failed before obtaining any response; the direct endpoint is a
 // reasonable fallback and its errors explain the hosting proxy issue.
 return callDirectEdgeFunction(slug,revision);
}
