import {useEffect,useMemo,useRef,useState,type ChangeEvent} from 'react';
import {getAdminSessionState,signOutAdmin} from './adminAuth';
import {uploadBlogDisplayImage,optimizeExistingBlogImage,validateBlogCoverFile,describeBlogCoverUploadError,type BlogDisplayUpload} from './blogCoverUpload';
import {imageReduction} from './publicImageOptimizer';
import {blankBlogArticle,blogInitialArticles,loadPublishedBlogCatalog,blogPublicationIssues,copyBlogArticle,type BlogArticle,type BlogLocale,type BlogSection,type BlogTranslation} from './blogArticleModel';
import {deleteBlogDraft,listBlogDrafts,saveBlogDraft,type BlogDraftRecord} from './blogDraftRepository';
import {requestBlogStaging,type BlogStagingRequest} from './blogStagingPublisher';
import {getEditorialStatus,requestBlogProduction,type EditorialStatus} from './blogProductionPublisher';
import {BlogInlineText,safeBlogHref} from './blogInlineText';
import './admin-blog.css';

const names:Record<BlogArticle['service'],string>={
 'scientific-illustration':'طراحی شکل علمی',
 'graphical-abstract':'گرافیکال ابسترکت',
 'scientific-poster':'پوستر علمی',
};
const translationFields:{key:Exclude<keyof BlogTranslation,'sections'>;label:string;rows?:number;max:number}[]=[
 {key:'title',label:'عنوان مقاله (H1)',max:180},
 {key:'seoTitle',label:'عنوان گوگل (SEO Title)',max:180},
 {key:'description',label:'توضیح متا (SEO Description)',max:320,rows:3},
 {key:'category',label:'دسته‌بندی',max:100},
 {key:'imageAlt',label:'متن جایگزین تصویر (Alt)',max:300,rows:2},
 {key:'intro',label:'مقدمه مقاله',max:3000,rows:5},
];
type Access='checking'|'denied'|'admin';
function LinkedParagraph({value,onChange,label,max=6000,rows=4}:{value:string;onChange:(v:string)=>void;label:string;max?:number;rows?:number}){
 const input=useRef<HTMLTextAreaElement>(null);
 const [open,setOpen]=useState(false),[link,setLink]=useState(''),[word,setWord]=useState('');
 const selection=useRef({start:0,end:0});
 return <div><label>{label}<textarea ref={input} rows={rows} maxLength={max} value={value} onChange={e=>onChange(e.target.value)}/></label>
 <button type="button" onClick={()=>{const el=input.current;if(!el)return;selection.current={start:el.selectionStart,end:el.selectionEnd};setWord(value.slice(el.selectionStart,el.selectionEnd));setLink('');setOpen(true);}}>+ افزودن لینک</button>
 {open&&<div className="blog-admin-grid"><label>متن لینک<input value={word} onChange={e=>setWord(e.target.value)}/></label><label>آدرس HTTPS<input dir="ltr" value={link} onChange={e=>setLink(e.target.value)}/></label><div><button type="button" disabled={!word.trim()||/[\[\]\r\n]/.test(word)||!safeBlogHref(link)||value.length-(selection.current.end-selection.current.start)+word.length+link.length+4>max} onClick={()=>{const {start,end}=selection.current;onChange(value.slice(0,start)+'['+word+']('+link+')'+value.slice(end));setOpen(false);}}>درج لینک</button> <button type="button" onClick={()=>setOpen(false)}>انصراف</button></div></div>}</div>;
}
function downloadDraft(article:BlogArticle){
 const data=new Blob([JSON.stringify({schemaVersion:1,exportedAt:new Date().toISOString(),articles:[article]},null,2)],{type:'application/json'});
 const url=URL.createObjectURL(data);const anchor=document.createElement('a');
 anchor.href=url;anchor.download=article.slug+'-blog-draft.json';document.body.appendChild(anchor);anchor.click();anchor.remove();URL.revokeObjectURL(url);
}
export function AdminBlogPage(){
 const [access,setAccess]=useState<Access>('checking'),[email,setEmail]=useState('');
 const [rows,setRows]=useState<BlogDraftRecord[]>([]);
 const [published,setPublished]=useState<BlogArticle[]>(blogInitialArticles);
 const [article,setArticle]=useState<BlogArticle|null>(null);
 const [revision,setRevision]=useState<number|null>(null);
 const [language,setLanguage]=useState<BlogLocale>('fa');
 const [loading,setLoading]=useState(false),[saving,setSaving]=useState(false),[uploading,setUploading]=useState(false),[publishing,setPublishing]=useState(false);
 const [dirty,setDirty]=useState(false),[preview,setPreview]=useState(false);
 const [message,setMessage]=useState(''),[error,setError]=useState('');
 const [storageReady,setStorageReady]=useState(true);
 const [stagingRequest,setStagingRequest]=useState<BlogStagingRequest|null>(null);
 const [editorialStatus,setEditorialStatus]=useState<EditorialStatus|null>(null);
 const [checkingStatus,setCheckingStatus]=useState(false);
 const [reviewed,setReviewed]=useState(false);
 const currentStatus=article&&editorialStatus?.slug===article.slug&&editorialStatus.revision===revision&&!dirty?editorialStatus:null;
 const saveLock=useRef(false);
 const busy=saving||uploading||publishing||checkingStatus;
 const entries=useMemo(()=>{
  const merged=new Map<string,{article:BlogArticle;revision:number|null;kind:'existing'|'draft'}>();
  for(const item of published)merged.set(item.slug,{article:item,revision:null,kind:'existing'});
  for(const row of rows)merged.set(row.slug,{article:row.content,revision:row.revision,kind:'draft'});
  return Array.from(merged.values());
 },[rows,published]);
 const refresh=async()=>{
  setLoading(true);setError('');
  void loadPublishedBlogCatalog().then(setPublished).catch(()=>{/* Keep bundled fallback until first full deploy. */});
  try{setRows(await listBlogDrafts());setStorageReady(true);}
  catch{setStorageReady(false);setError('دریافت پیش‌نویس‌ها ممکن نیست. برای فعال‌سازی ذخیره ابری، ابتدا Migration مربوط به blog_article_drafts را در Supabase اجرا کنید.');}
  finally{setLoading(false);}
 };
 useEffect(()=>{let live=true;
  void getAdminSessionState().then(s=>{if(!live)return;setEmail(s.user?.email??'');setAccess(s.user&&s.isAdmin?'admin':'denied');if(s.user&&s.isAdmin)void refresh();}).catch(()=>{if(live)setAccess('denied');});
  return()=>{live=false;};
 },[]);
 useEffect(()=>{const before=(event:BeforeUnloadEvent)=>{if(dirty||busy){event.preventDefault();event.returnValue='';}};window.addEventListener('beforeunload',before);return()=>window.removeEventListener('beforeunload',before);},[dirty,busy]);
 const edit=(next:BlogArticle,version:number|null)=>{
  if(dirty&&!window.confirm('تغییرات ذخیره‌نشده کنار گذاشته شوند؟'))return;
  setArticle(copyBlogArticle(next));setRevision(version);setLanguage('fa');setDirty(false);setPreview(false);setMessage('');setError('');setStagingRequest(null);setEditorialStatus(null);setReviewed(false);
 };
 const change=(fn:(previous:BlogArticle)=>BlogArticle)=>{
  setArticle(current=>current?fn(current):current);setDirty(true);setMessage('');setError('');setStagingRequest(null);setEditorialStatus(null);setReviewed(false);
 };
 const setField=(key:Exclude<keyof BlogTranslation,'sections'>,value:string)=>change(current=>({...current,[language]:{...current[language],[key]:value}}));
 const sections=(next:BlogSection[])=>change(current=>({...current,[language]:{...current[language],sections:next}}));
 const updateSection=(index:number,patch:Partial<BlogSection>)=>{
  if(!article)return;
  const next=[...article[language].sections];next[index]={...next[index],...patch};sections(next);
 };
 const save=async()=>{
  if(!article||saveLock.current||!storageReady)return;
  saveLock.current=true;setSaving(true);setError('');setMessage('');
  try{
   const saved=await saveBlogDraft(article,revision);
   setRows(items=>[saved,...items.filter(i=>i.slug!==saved.slug)]);
   setRevision(saved.revision);setDirty(false);setStagingRequest(null);setEditorialStatus(null);setReviewed(false);setMessage('پیش‌نویس با موفقیت در Supabase ذخیره شد. نسخه عمومی سایت تغییر نکرده است.');
  }catch(cause){setError(cause instanceof Error?cause.message:'ذخیره انجام نشد؛ تغییرات در فرم باقی مانده‌اند.');}
  finally{saveLock.current=false;setSaving(false);}
 };
 const erase=async()=>{
  if(!article||revision===null||busy)return;
  if(!window.confirm('این پیش‌نویس حذف شود؟ نسخه مقاله منتشرشده (در صورت وجود) همچنان در سایت باقی می‌ماند.'))return;
  setSaving(true);setError('');
  try{await deleteBlogDraft(article.slug,revision);setRows(v=>v.filter(x=>x.slug!==article.slug));setArticle(null);setRevision(null);setDirty(false);setStagingRequest(null);setEditorialStatus(null);setReviewed(false);setMessage('پیش‌نویس حذف شد؛ هیچ صفحه منتشرشده‌ای تغییر نکرد.');}
  catch(e){setError(e instanceof Error?e.message:'حذف انجام نشد.');}
  finally{setSaving(false);}
 };
 const publishStaging=async()=>{
  if(!article||revision===null||busy||dirty||blogPublicationIssues(article).length>0)return;
  if(!window.confirm('پیش‌نویس ذخیره‌شده نسخه '+revision+' به Staging ارسال شود؟ تا زمان موفقیت GitHub Actions تغییری در سایت ایجاد نمی‌شود.'))return;
  setPublishing(true);setError('');setMessage('');setStagingRequest(null);setEditorialStatus(null);setReviewed(false);
  try{
   const queued=await requestBlogStaging(article.slug,revision);
   setStagingRequest(queued);
   setMessage('درخواست انتشار آزمایشی ثبت شد. این پیام به معنای اتمام Deploy نیست؛ پس از سبزشدن GitHub Actions، صفحات Staging را بررسی کنید.');
  }catch(cause){setError(cause instanceof Error?cause.message:'ارسال درخواست انتشار انجام نشد.');}
  finally{setPublishing(false);}
 };
 const checkPublication=async()=>{
  if(!article||revision===null||busy||dirty)return;
  setCheckingStatus(true);setError('');setReviewed(false);
  try{const status=await getEditorialStatus(article.slug,revision);setEditorialStatus(status);if(status.production?.conclusion==='success')void loadPublishedBlogCatalog().then(setPublished).catch(()=>{});}
  catch(cause){setError(cause instanceof Error?cause.message:'دریافت وضعیت انتشار انجام نشد.');}
  finally{setCheckingStatus(false);}
 };
 const publishProduction=async()=>{
  const run=currentStatus?.preview;
  if(!article||revision===null||dirty||busy||!reviewed||!run||run.status!=='completed'||run.conclusion!=='success'||blogPublicationIssues(article).length)return;
  if(!window.confirm('نسخه '+revision+' هر دو زبان را بررسی کرده‌اید و انتشار دائمی در سایت اصلی را تأیید می‌کنید؟'))return;
  setPublishing(true);setError('');setMessage('');setReviewed(false);
  try{
   await requestBlogProduction(article.slug,revision,run.id);
   setEditorialStatus(null);
   setMessage('درخواست انتشار Production ثبت شد. بعد از اجرای Workflow با دکمه بررسی وضعیت، نتیجه را دریافت کنید؛ این پیام به معنای انتشار موفق نیست.');
  }catch(cause){setError(cause instanceof Error?cause.message:'ثبت درخواست انتشار انجام نشد.');}
  finally{setPublishing(false);}
 };
 const upload=(event:ChangeEvent<HTMLInputElement>,sectionIndex?:number)=>{
  const file=event.target.files?.[0];event.target.value='';
  if(!file)return;
  const validation=validateBlogCoverFile(file);
  if(validation){setError(validation);return;}
  const locale=language,slug=article?.slug;
  setUploading(true);setError('');setMessage('');
  void (async()=>{
   try{
    const result=await uploadBlogDisplayImage(file,sectionIndex===undefined?'cover':'figure');
    change(a=>{
     if(a.slug!==slug)return a;
     if(sectionIndex===undefined)return {...a,image:result.image,imageSize:result.size,thumbnail:result.thumbnail};
     const next=[...a[locale].sections], section=next[sectionIndex];
     if(!section||(section.figures?.length??0)>=5)return a;
     next[sectionIndex]={...section,figures:[...(section.figures??[]),{image:result.image,size:result.size,alt:'',caption:''}]};
     return {...a,[locale]:{...a[locale],sections:next}};
    });
    setMessage('تصویر بارگذاری شد: '+imageReduction(result.originalBytes,result.displayBytes)+(result.thumbnail?'؛ نسخه کارت '+Math.round(result.thumbnailBytes/1024).toLocaleString('fa-IR')+' کیلوبایت':'')+'. پیش‌نویس را ذخیره کنید.');
   }catch(cause){
    setError(cause instanceof Error ? cause.message : describeBlogCoverUploadError(cause));
   }finally{setUploading(false);}
  })();
 };
 const optimizeExisting=()=>{
  if(!article||busy)return;
  const snapshot=copyBlogArticle(article);
  const remote=(p:string)=>p.startsWith('/api/supabase/storage/v1/object/public/');
  const coverNeeded=remote(snapshot.image)&&!snapshot.imageSize;
  const figures=new Set<string>();
  for(const lang of ['fa','en'] as const)for(const section of snapshot[lang].sections)
   for(const f of section.figures??[])if(remote(f.image)&&!f.size)figures.add(f.image);
  if(!coverNeeded&&!figures.size){setMessage('تصاویر این مقاله قبلاً بهینه شده‌اند یا از کتابخانه سبک سایت هستند.');return;}
  setUploading(true);setError('');setMessage('در حال دریافت و بهینه‌سازی تصاویر قبلی…');
  void (async()=>{
   try{
    let before=0,after=0,thumb=0;
    const tally=(r:BlogDisplayUpload)=>{before+=r.originalBytes;after+=r.displayBytes;thumb+=r.thumbnailBytes;return r;};
    const cover=coverNeeded?tally(await optimizeExistingBlogImage(snapshot.image,'cover')):undefined;
    const converted=new Map<string,BlogDisplayUpload>();
    for(const path of figures)converted.set(path,tally(await optimizeExistingBlogImage(path,'figure')));
    change(current=>{
     if(current.slug!==snapshot.slug)return current;
     const next=cover&&current.image===snapshot.image?{...current,image:cover.image,imageSize:cover.size,thumbnail:cover.thumbnail}:{...current};
     for(const lang of ['fa','en'] as const)next[lang]={...next[lang],sections:next[lang].sections.map(s=>s.figures?{...s,figures:s.figures.map(f=>{
      const r=converted.get(f.image);return r?{...f,image:r.image,size:r.size}:f;
     })}:s)};
     return next;
    });
    setMessage('بهینه‌سازی تصاویر مقاله انجام شد: '+imageReduction(before,after)+(thumb?'؛ نسخه کوچک کاور '+Math.round(thumb/1024).toLocaleString('fa-IR')+' کیلوبایت':'')+'. تصاویر اصلی حذف نشده‌اند؛ پیش‌نویس را ذخیره و بازبینی کنید.');
   }catch(cause){setError((cause instanceof Error?cause.message:'بهینه‌سازی ناموفق بود.')+'؛ آدرس تصاویر مقاله تغییر نکرده است.');}
   finally{setUploading(false);}
  })();
 };
 if(access==='checking')return <main className="blog-admin-loading">در حال بررسی دسترسی مدیر…</main>;
 if(access==='denied')return <main className="blog-admin-loading" dir="rtl"><h1>ورود مدیر لازم است</h1><p>برای مدیریت مقالات ابتدا با حساب مدیر وارد شوید.</p><a href="/admin/library">ورود به پنل مدیر</a></main>;
 const issues=article?blogPublicationIssues(article):[];
 return <div className="blog-admin" dir="rtl">
  <header className="blog-admin-header"><a href="/" className="blog-admin-brand"><b>B</b><span>BioPlot Admin</span></a>
   <nav><a href="/admin/showcase">مدیریت محتوای سایت</a><a href="/blog/fa/" target="_blank" rel="noreferrer">مجله آموزشی</a><a href="/dashboard">داشبورد</a><span>{email}</span><button type="button" onClick={()=>void signOutAdmin().then(()=>location.href='/admin/library')}>خروج</button></nav>
  </header>
  <main className="blog-admin-main">
   <div className="blog-admin-intro"><div><span>BIOPLOT · EDITORIAL DESK</span><h1>مدیریت مقالات مجله آموزشی</h1><p>ساخت و ویرایش مقاله‌های فارسی و انگلیسی، تنظیمات سئو، تصاویر، پیش‌نمایش و ذخیره امن پیش‌نویس‌ها.</p></div><button type="button" disabled={busy} onClick={()=>edit(blankBlogArticle(),null)}>+ مقاله جدید</button></div>
   <div className="blog-admin-note" role="note"><strong>فرآیند انتشار</strong> — ابتدا پیش‌نویس را ذخیره کنید؛ سپس با «ارسال به Staging» از آن نسخه دقیق، HTML فارسی و انگلیسی تولید می‌شود. پس از موفقیت GitHub Actions، هر دو نسخه را بررسی کنید. بعد از بررسی هر دو زبان، وضعیت را دریافت کنید و همان نسخه را برای انتشار دائمی Production تأیید کنید.</div>
   {message&&<p className="blog-admin-message" role="status">{message}</p>}
    {stagingRequest&&<div className="blog-admin-staging-result" role="status"><strong>درخواست نسخه {stagingRequest.revision} ثبت شد؛ وضعیت Deploy را در GitHub بررسی کنید.</strong><div><a href={stagingRequest.workflowUrl} target="_blank" rel="noreferrer">مشاهده GitHub Actions</a><a href={stagingRequest.previewFa} target="_blank" rel="noreferrer">پیش‌نمایش فارسی در Staging</a><a href={stagingRequest.previewEn} target="_blank" rel="noreferrer">English Staging preview</a></div><small>این لینک‌ها فقط پس از موفقیت Workflow به نسخه جدید اشاره می‌کنند؛ درخواست ثبت‌شده به معنای انتشار کامل نیست.</small></div>}
   {error&&<p className="blog-admin-error" role="alert">{error}</p>}
   <div className="blog-admin-layout">
    <aside className="blog-admin-list"><div className="blog-admin-list-head"><h2>مقالات</h2><button type="button" disabled={loading} onClick={()=>void refresh()}>بازیابی</button></div>
     {entries.map(entry=><button type="button" className={'blog-admin-list-item '+(article?.slug===entry.article.slug?'is-active':'')} key={entry.article.slug} disabled={busy} onClick={()=>edit(entry.article,entry.revision)}>
      <strong>{entry.article.fa.title||entry.article.en.title||entry.article.slug}</strong><small>{entry.article.slug}</small><em>{entry.kind==='draft'?'پیش‌نویس ابری':'نسخه منتشرشده / GitHub'}</em>
     </button>)}
    </aside>
    <section className="blog-admin-editor">
     {!article?<div className="blog-admin-empty"><h2>یک مقاله را انتخاب کنید</h2><p>می‌توانید مقالات فعلی سایت را برای ایجاد نسخه ویرایشی باز کنید یا مقاله جدید بسازید.</p></div>:<>
      <div className="blog-admin-editor-title"><div><span>{revision===null?'پیش‌نویس ذخیره‌نشده':'پیش‌نویس ذخیره‌شده'}</span><h2>{article.fa.title||article.en.title||'مقاله جدید'}</h2></div><div className="blog-admin-editor-actions"><button type="button" onClick={()=>setPreview(v=>!v)}>{preview?'بازگشت به ویرایش':'پیش‌نمایش'}</button><button type="button" onClick={()=>downloadDraft(article)}>خروجی JSON</button></div></div>
      {preview?<article className="blog-admin-preview" dir={language==='fa'?'rtl':'ltr'}>
       <h1>{article[language].title||'عنوان مقاله'}</h1><p className="blog-admin-preview-lead"><BlogInlineText value={article[language].intro}/></p>
       <img src={article.image} alt={article[language].imageAlt||''}/>
       {article[language].sections.map((s,i)=><section key={i}><h2>{s.heading||'عنوان بخش'}</h2>{s.paragraphs.map((p,j)=><p key={j}><BlogInlineText value={p}/></p>)}{Boolean(s.bullets?.length)&&<ul>{s.bullets?.map((p,j)=><li key={j}><BlogInlineText value={p}/></li>)}</ul>}{s.figures?.map((f,j)=><figure key={j}><img src={f.image} alt={f.alt}/><figcaption><BlogInlineText value={f.caption}/></figcaption></figure>)}</section>)}
       <p className="blog-admin-preview-seo"><strong>پیش‌نمایش عنوان گوگل:</strong> {article[language].seoTitle}<br/><strong>توضیحات:</strong> {article[language].description}</p>
      </article>:<div className="blog-admin-fields">
       <div className="blog-admin-grid">
        <label>آدرس مقاله (Slug)<input dir="ltr" maxLength={100} placeholder="scientific-figure-design" disabled={revision!==null} value={article.slug} onChange={e=>change(a=>({...a,slug:e.target.value.toLowerCase().replace(/[^a-z0-9-]/g,'')}))}/><small>پس از اولین ذخیره، آدرس ثابت می‌ماند تا لینک‌ها و سئو خراب نشوند.</small></label>
        <label>تاریخ انتشار پیشنهادی<input dir="ltr" type="date" value={article.date} onChange={e=>change(a=>({...a,date:e.target.value}))}/></label>
        <label>خدمت مرتبط<select value={article.service} onChange={e=>change(a=>({...a,service:e.target.value as BlogArticle['service']}))}>{Object.entries(names).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
        <label>تصویر اصلی<input dir="ltr" value={article.image} maxLength={2048} onChange={e=>change(a=>({...a,image:e.target.value,imageSize:undefined,thumbnail:undefined}))}/><small>تصاویر کتابخانه یا فایل عمومیِ بارگذاری‌شده در BioPlot</small></label>
       </div>
       <div className="blog-admin-image"><img src={article.image} alt="پیش‌نمایش تصویر مقاله"/><label className="blog-admin-image-upload">{uploading?'در حال بهینه‌سازی و آپلود…':'آپلود تصویر جدید'}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={e=>upload(e)}/></label></div><div><button type="button" className="blog-admin-stage" disabled={busy} onClick={optimizeExisting}>بهینه‌سازی تصاویر موجود مقاله</button><small> کاور و تصاویر داخل متن؛ فایل‌های قبلی حذف نمی‌شوند.</small></div>
       <div className="blog-admin-languages"><button type="button" aria-pressed={language==='fa'} onClick={()=>setLanguage('fa')}>فارسی</button><button type="button" aria-pressed={language==='en'} onClick={()=>setLanguage('en')}>English</button></div>
       <div dir={language==='fa'?'rtl':'ltr'} className="blog-admin-copy">
        <div className="blog-admin-grid">{translationFields.map(field=><label key={field.key}>{field.label}
         {field.rows?<textarea rows={field.rows} maxLength={field.max} value={article[language][field.key]} onChange={e=>setField(field.key,e.target.value)}/>:<input maxLength={field.max} value={article[language][field.key]} onChange={e=>setField(field.key,e.target.value)}/>}
        </label>)}</div>
        <div className="blog-admin-sections-head"><h3>بخش‌های مقاله</h3><button type="button" onClick={()=>sections([...article[language].sections,{heading:'',paragraphs:['']}])}>+ بخش جدید</button></div>
        {article[language].sections.map((s,i)=><section className="blog-admin-section" key={i}>
         <div className="blog-admin-section-head"><b>بخش {i+1}</b><div><button type="button" disabled={busy||i===0} onClick={()=>{const next=[...article[language].sections];[next[i-1],next[i]]=[next[i],next[i-1]];sections(next);}}>↑</button><button type="button" disabled={busy||i===article[language].sections.length-1} onClick={()=>{const next=[...article[language].sections];[next[i+1],next[i]]=[next[i],next[i+1]];sections(next);}}>↓</button><button type="button" disabled={busy||article[language].sections.length===1} onClick={()=>sections(article[language].sections.filter((_,j)=>i!==j))}>حذف</button></div></div>
         <label>تیتر بخش<input maxLength={300} value={s.heading} onChange={e=>updateSection(i,{heading:e.target.value})}/></label>
         {s.paragraphs.map((p,j)=><LinkedParagraph key={language+'-'+i+'-'+j} label={'پاراگراف '+(j+1)} value={p} onChange={v=>updateSection(i,{paragraphs:s.paragraphs.map((old,k)=>k===j?v:old)})}/>)}
         {s.figures?.map((f,j)=><div className="blog-admin-image" key={j}><img src={f.image} alt={f.alt}/><div><label>متن جایگزین تصویر<input maxLength={300} value={f.alt} onChange={e=>updateSection(i,{figures:s.figures?.map((old,k)=>k===j?{...old,alt:e.target.value}:old)})}/></label><LinkedParagraph label="توضیح زیر تصویر" max={1000} rows={2} value={f.caption} onChange={v=>updateSection(i,{figures:s.figures?.map((old,k)=>k===j?{...old,caption:v}:old)})}/><button type="button" disabled={busy} onClick={()=>updateSection(i,{figures:s.figures?.filter((_,k)=>k!==j)})}>حذف تصویر از بخش</button></div></div>)}
         <label className="blog-admin-image-upload">{uploading?'در حال بهینه‌سازی و آپلود…':'+ افزودن تصویر به این بخش'}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy||(s.figures?.length??0)>=5} onChange={e=>upload(e,i)}/></label>
         {(s.bullets??[]).map((bullet,k)=><label key={'bullet-'+k}>نکته {k+1}<input maxLength={1000} value={bullet} onChange={e=>updateSection(i,{bullets:(s.bullets??[]).map((old,j)=>j===k?e.target.value:old)})}/></label>)}
         <div className="blog-admin-section-actions"><button type="button" onClick={()=>updateSection(i,{paragraphs:[...s.paragraphs,'']})}>+ پاراگراف</button>{s.paragraphs.length>1&&<button type="button" onClick={()=>updateSection(i,{paragraphs:s.paragraphs.slice(0,-1)})}>حذف پاراگراف آخر</button>}<button type="button" onClick={()=>updateSection(i,{bullets:[...(s.bullets??[]),'']})}>+ نکته فهرستی</button>{Boolean(s.bullets?.length)&&<button type="button" onClick={()=>updateSection(i,{bullets:s.bullets?.slice(0,-1)})}>حذف نکته آخر</button>}</div>
        </section>)}
       </div>
      </div>}
      {revision!==null&&<section className="blog-admin-publication" aria-label="وضعیت انتشار">
       <h3>انتشار دائمی مقاله</h3>
       <p>نسخه ذخیره‌شده: {revision} — بعد از انتشار آزمایشی موفق، هر دو زبان را بررسی و تأیید کنید.</p>
       <button type="button" className="blog-admin-stage" disabled={busy||dirty} onClick={()=>void checkPublication()}>{checkingStatus?'در حال بررسی…':'بررسی وضعیت انتشار'}</button>
       {currentStatus&&<>
        <p>Staging: {currentStatus.preview?(currentStatus.preview.status==='completed'?(currentStatus.preview.conclusion==='success'?'موفق':'ناموفق'): 'در حال اجرا یا صف'):'پیش‌نمایش معتبر ثبت نشده است؛ دوباره ارسال به Staging را بزنید.'} {currentStatus.preview&&<a href={currentStatus.preview.url} target="_blank" rel="noreferrer">اجرای GitHub</a>}</p>
        <p>Production: {currentStatus.production?(currentStatus.production.status==='completed'?(currentStatus.production.conclusion==='success'?'انتشار موفق گزارش شده':'ناموفق؛ ممکن است نسخه مرجع ثبت شده ولی آپلود کامل نشده باشد'):'در صف یا در حال اجرا'):'انتشار این نسخه هنوز گزارش نشده است.'} {currentStatus.production&&<a href={currentStatus.production.url} target="_blank" rel="noreferrer">اجرای GitHub</a>}</p>
        {currentStatus.preview?.conclusion==='success'&&currentStatus.preview.status==='completed'&&<>
         <div className="blog-admin-publication-links"><a href={'https://staging.bioplot.ir/blog/fa/'+article.slug+'/'} target="_blank" rel="noreferrer">پیش‌نمایش فارسی</a><a href={'https://staging.bioplot.ir/blog/en/'+article.slug+'/'} target="_blank" rel="noreferrer">English preview</a></div>
         <label><input type="checkbox" checked={reviewed} disabled={busy||dirty} onChange={event=>setReviewed(event.target.checked)}/> هر دو نسخه Staging همین پیش‌نمایش را بررسی کردم و انتشار در سایت اصلی را تأیید می‌کنم.</label>
         <button type="button" className="blog-admin-save" disabled={busy||dirty||!reviewed||issues.length>0||Boolean(currentStatus.production&&(currentStatus.production.status!=='completed'||currentStatus.production.conclusion==='success'))} onClick={()=>void publishProduction()}>تأیید و انتشار در Production</button>
        </>}
        {currentStatus.production?.conclusion==='success'&&<div className="blog-admin-publication-links"><a href={'https://bioplot.ir/blog/fa/'+article.slug+'/'} target="_blank" rel="noreferrer">مقاله فارسی منتشرشده</a><a href={'https://bioplot.ir/blog/en/'+article.slug+'/'} target="_blank" rel="noreferrer">Published English article</a></div>}
       </>}
      </section>}
      {issues.length>0&&<p className="blog-admin-check" role="note"><strong>موارد لازم پیش از انتشار:</strong> {issues.slice(0,3).join(' | ')}</p>}
      <div className="blog-admin-bottom"><button type="button" className="blog-admin-save" disabled={busy||!storageReady} onClick={()=>void save()}>{saving?'در حال ذخیره…':'ذخیره پیش‌نویس'}</button><button type="button" className="blog-admin-stage" disabled={busy||dirty||revision===null||issues.length>0||!storageReady} onClick={()=>void publishStaging()}>{publishing?'در حال ارسال…':'ارسال به Staging'}</button>{revision!==null&&<button type="button" className="blog-admin-delete" disabled={busy} onClick={()=>void erase()}>حذف پیش‌نویس</button>}{dirty&&<span>تغییرات ذخیره‌نشده</span>}</div>
     </>}
    </section>
   </div>
  </main>
 </div>;
}
