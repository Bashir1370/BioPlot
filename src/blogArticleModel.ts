import editorial from '../content/blog/articles.json';
export type BlogLocale = 'fa' | 'en';
export type BlogImageSize = {width:number;height:number};
export type BlogFigure = {image:string; alt:string; caption:string;size?:BlogImageSize};
export type BlogSection = {heading: string; paragraphs: string[]; bullets?: string[]; figures?: BlogFigure[]};
export type BlogTranslation = {title: string; seoTitle: string; description: string; category: string; imageAlt: string; intro: string; sections: BlogSection[]};
export type BlogArticle = {slug: string; date: string; image: string; imageSize?:BlogImageSize; thumbnail?:BlogImageSize & {image:string}; service: 'scientific-illustration'|'graphical-abstract'|'scientific-poster'; fa: BlogTranslation; en: BlogTranslation};
export const BLOG_SERVICES = ['scientific-illustration','graphical-abstract','scientific-poster'] as const;
export const blogInitialArticles: BlogArticle[] = JSON.parse(JSON.stringify(editorial.articles)) as BlogArticle[];
export const emptyTranslation = ():BlogTranslation => ({title:'',seoTitle:'',description:'',category:'',imageAlt:'',intro:'',sections:[{heading:'',paragraphs:['']} ]});
export function blankBlogArticle():BlogArticle {
 return {slug:'',date:new Date().toISOString().slice(0,10),image:'/images/services/scientific-signaling-800.webp',service:'scientific-illustration',fa:emptyTranslation(),en:emptyTranslation()};
}
export function copyBlogArticle(article:BlogArticle):BlogArticle{return JSON.parse(JSON.stringify(article)) as BlogArticle;}
export function validBlogImage(path:unknown):path is string {
 return typeof path==='string' && (/^\/images\/services\/[a-z0-9-]+\.(?:webp|png|jpg)$/.test(path)||/^\/api\/supabase\/storage\/v1\/object\/public\/(?:public-assets|bioplot-studio-media)\/blog\/[a-z0-9-]+\.(?:webp|png|jpg)$/.test(path));
}
function validImageSize(value:unknown):value is BlogImageSize {
 if(!value||typeof value!=='object')return false;
 const {width,height}=value as BlogImageSize;
 return Number.isInteger(width)&&Number.isInteger(height)&&width>=1&&height>=1&&width<=1920&&height<=1920;
}
export function validateBlogDraft(article:BlogArticle) {
 if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(article.slug) || article.slug.length>100 || article.slug.length<3)throw new Error('آدرس مقاله (slug) باید ۳ تا ۱۰۰ حرف لاتین کوچک، عدد یا خط تیره داشته باشد.');
 if(!BLOG_SERVICES.includes(article.service))throw new Error('نوع خدمت معتبر نیست.');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(article.date) || Number.isNaN(Date.parse(article.date)))throw new Error('تاریخ مقاله معتبر نیست.');
 if(!validBlogImage(article.image))throw new Error('تصویر باید از کتابخانه خدمات یا مخزن عمومی تصاویر BioPlot باشد.');
 if(article.imageSize!==undefined&&!validImageSize(article.imageSize))throw new Error('ابعاد کاور نامعتبر است.');
 if(article.thumbnail!==undefined&&(!validImageSize(article.thumbnail)||!validBlogImage(article.thumbnail.image)||!article.imageSize||Math.max(article.thumbnail.width,article.thumbnail.height)>800||article.thumbnail.width>article.imageSize.width||article.thumbnail.height>article.imageSize.height))throw new Error('تصویر کوچک کاور نامعتبر است.');
 for(const lang of ['fa','en'] as const){
  const x=article[lang];
  for(const field of ['title','seoTitle','description','category','imageAlt','intro'] as const){if(typeof x[field]!=='string'||x[field].length>({title:180,seoTitle:180,description:320,category:100,imageAlt:300,intro:3000}[field]))throw new Error('طول متن در '+lang+' برای '+field+' مجاز نیست.');}
  if(!Array.isArray(x.sections)||x.sections.length>40)throw new Error('حداکثر ۴۰ بخش در هر زبان مجاز است.');
  for(const section of x.sections){if(typeof section.heading!=='string'||section.heading.length>300||!Array.isArray(section.paragraphs)||section.paragraphs.length>15||section.paragraphs.some(s=>typeof s!=='string'||s.length>6000)||section.bullets?.some(s=>typeof s!=='string'||s.length>1000))throw new Error('ساختار بخش‌های مقاله نامعتبر است.');
   if(section.figures!==undefined&&(!Array.isArray(section.figures)||section.figures.length>5||section.figures.some(f=>!f||!validBlogImage(f.image)||typeof f.alt!=='string'||f.alt.length>300||typeof f.caption!=='string'||f.caption.length>1000||(f.size!==undefined&&!validImageSize(f.size)))))throw new Error('تصاویر داخل متن نامعتبرند.');
  }
  if(x.sections.reduce((n,s)=>n+(s.figures?.length??0),0)>20)throw new Error('حداکثر ۲۰ تصویر برای هر زبان مجاز است.');
 }
 if(JSON.stringify(article).length>175000)throw new Error('حجم مقاله از سقف مجاز بیشتر است.');
}
export function blogPublicationIssues(article:BlogArticle):string[]{
 const problems:string[]=[];
 try{validateBlogDraft(article);}catch(error){problems.push(error instanceof Error?error.message:'ساختار نامعتبر');}
 for(const lang of ['fa','en'] as const){const x=article[lang];
  if(!x.title.trim()||!x.seoTitle.trim()||!x.description.trim()||!x.intro.trim())problems.push('عنوان، سئو، توضیحات و مقدمه '+lang+' کامل نیست.');
  if(x.sections.some(s=>s.figures?.some(f=>!f.alt.trim()||!f.caption.trim())))problems.push('برای هر تصویر در '+lang+' متن جایگزین و توضیح تصویر لازم است.');
  if(x.sections.length<3||x.sections.some(s=>!s.heading.trim()||!s.paragraphs.some(p=>p.trim())))problems.push('حداقل ۳ بخش با متن در زبان '+lang+' لازم است.');
 }
 return problems;
}

/** Public, deployed catalog; no draft endpoint or privileged key is involved. */
export async function loadPublishedBlogCatalog():Promise<BlogArticle[]>{
 const response=await fetch('/blog/articles.json',{cache:'no-store',credentials:'same-origin'});
 if(!response.ok)throw new Error('Public catalog unavailable');
 const data=await response.json();
 if(data?.schemaVersion!==1||!Array.isArray(data.articles))throw new Error('Invalid public catalog');
 const seen=new Set<string>();
 for(const article of data.articles){validateBlogDraft(article);if(seen.has(article.slug)||blogPublicationIssues(article).length)throw new Error('Invalid published article');seen.add(article.slug);}
 return data.articles;
}
