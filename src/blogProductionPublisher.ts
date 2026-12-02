import {supabase,directSupabaseUrl,supabasePublishableKey} from './supabaseClient';
export type EditorialRun={id:number;status:string;conclusion:string|null;url:string};
export type EditorialStatus={ok:true;slug:string;revision:number;preview:EditorialRun|null;production:EditorialRun|null};
type RequestBody={action:'status'|'publish';slug:string;revision:number;previewRunId?:number;approved?:boolean};
const FN='request-blog-production';
async function call(body:RequestBody):Promise<Record<string,unknown>>{
 if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(body.slug)||body.slug.length>100||!Number.isSafeInteger(body.revision)||body.revision<1)throw new Error('نسخه معتبر مقاله را ذخیره کنید.');
 const {data:{session},error}=await supabase.auth.getSession();
 if(error||!session?.access_token)throw new Error('ابتدا دوباره وارد حساب مدیر شوید.');
 const response=await fetch(directSupabaseUrl.replace(/\/$/,'')+'/functions/v1/'+FN,{
  method:'POST',credentials:'omit',headers:{'content-type':'application/json',apikey:supabasePublishableKey,authorization:'Bearer '+session.access_token},body:JSON.stringify(body),
 });
 const result=await response.json().catch(()=>null);
 if(!response.ok||result?.ok!==true||result.slug!==body.slug||result.revision!==body.revision)throw new Error(typeof result?.error==='string'?result.error:'ارتباط با سرویس انتشار برقرار نشد (HTTP '+response.status+').');
 return result;
}
export async function getEditorialStatus(slug:string,revision:number):Promise<EditorialStatus>{
 const result=await call({action:'status',slug,revision});
 return result as unknown as EditorialStatus;
}
export async function requestBlogProduction(slug:string,revision:number,previewRunId:number){
 return call({action:'publish',slug,revision,previewRunId,approved:true});
}
