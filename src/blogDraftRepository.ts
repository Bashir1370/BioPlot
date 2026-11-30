import {supabase} from './supabaseClient';
import {type BlogArticle,validateBlogDraft} from './blogArticleModel';

export type BlogDraftRecord={slug:string;content:BlogArticle;revision:number;updated_at:string};
export async function listBlogDrafts():Promise<BlogDraftRecord[]>{
 const {data,error}=await supabase.from('blog_article_drafts').select('slug,content,revision,updated_at').order('updated_at',{ascending:false});
 if(error)throw error;
 return (data??[]) as BlogDraftRecord[];
}
/** Optimistic updates prevent one admin tab from silently overwriting another. */
export async function saveBlogDraft(article:BlogArticle,revision:number|null):Promise<BlogDraftRecord>{
 validateBlogDraft(article);
 const {data:user,error:authError}=await supabase.auth.getUser();
 if(authError||!user.user)throw new Error('برای ذخیره باید وارد حساب مدیر شوید.');
 const now=new Date().toISOString();
 if(revision===null){
  const {data,error}=await supabase.from('blog_article_drafts').insert({slug:article.slug,content:article,revision:1,updated_at:now,updated_by:user.user.id}).select('slug,content,revision,updated_at').single();
  if(error)throw error;
  return data as BlogDraftRecord;
 }
 const {data,error}=await supabase.from('blog_article_drafts').update({content:article,revision:revision+1,updated_at:now,updated_by:user.user.id}).eq('slug',article.slug).eq('revision',revision).select('slug,content,revision,updated_at').maybeSingle();
 if(error)throw error;
 if(!data)throw new Error('پیش‌نویس در حساب دیگری تغییر کرده است. برای جلوگیری از بازنویسی، صفحه را تازه‌سازی کنید.');
 return data as BlogDraftRecord;
}
export async function deleteBlogDraft(slug:string,revision:number):Promise<void>{
 const {data,error}=await supabase.from('blog_article_drafts').delete().eq('slug',slug).eq('revision',revision).select('slug').maybeSingle();
 if(error)throw error;
 if(!data)throw new Error('پیش‌نویس تغییر کرده یا حذف شده است. فهرست را دوباره دریافت کنید.');
}
