/** Display copies only: do not use for customer originals or editable vectors. */
export type PublicImageKind='cover'|'thumbnail'|'figure'|'showcase'|'hero';
export type ImageDimensions={width:number;height:number};
export type OptimizedImage=ImageDimensions & {file:File;originalBytes:number};
export const PUBLIC_IMAGE_CACHE_SECONDS='31536000';
const profiles:Record<PublicImageKind,{edge:number;target:number;qualities:number[]}>={
 cover:{edge:1600,target:300000,qualities:[0.94,0.91,0.88]},
 thumbnail:{edge:800,target:120000,qualities:[0.91,0.87,0.84]},
 figure:{edge:1920,target:350000,qualities:[0.96,0.93,0.90]},
 showcase:{edge:1920,target:400000,qualities:[0.96,0.93,0.90]},
 hero:{edge:1600,target:300000,qualities:[0.94,0.91,0.88]},
};
export function fitImage(width:number,height:number,maxEdge:number):ImageDimensions{
 if(![width,height,maxEdge].every(n=>Number.isSafeInteger(n)&&n>0))throw new Error('ابعاد تصویر معتبر نیست.');
 const ratio=Math.min(1,maxEdge/Math.max(width,height));
 return {width:Math.max(1,Math.round(width*ratio)),height:Math.max(1,Math.round(height*ratio))};
}
export function displayFileName(name:string,ext:string):string{
 const stem=name.replace(/\.[^.]+$/,'').toLowerCase().replace(/[^a-z0-9-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,55).replace(/-+$/,'')||'scientific-image';
 return stem+'.'+ext;
}
export async function optimizePublicImage(file:File,kind:PublicImageKind):Promise<OptimizedImage>{
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||!file.size)throw new Error('فرمت یا محتوای تصویر معتبر نیست.');
 const url=URL.createObjectURL(file), image=new Image(), canvas=document.createElement('canvas');
 try{
  await new Promise<void>((resolve,reject)=>{
   image.onload=()=>resolve();
   image.onerror=()=>reject(new Error('خواندن تصویر انجام نشد. فایل سالم انتخاب کنید.'));
   image.src=url;
  });
  const w=image.naturalWidth,h=image.naturalHeight;
  if(w*h>40_000_000)throw new Error('ابعاد تصویر بیش از حد بزرگ است.');
  const profile=profiles[kind],size=fitImage(w,h,profile.edge);
  if(file.type==='image/webp'&&w===size.width&&h===size.height&&file.size<=profile.target)
   return {...size,file,originalBytes:file.size};
  canvas.width=size.width;canvas.height=size.height;
  const ctx=canvas.getContext('2d');
  if(!ctx)throw new Error('مرورگر امکان بهینه‌سازی تصویر را ندارد.');
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  ctx.drawImage(image,0,0,size.width,size.height);
  let best:Blob|undefined;
  for(const quality of profile.qualities){
   const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/webp',quality));
   if(!blob||blob.type!=='image/webp'||!blob.size)throw new Error('مرورگر از تبدیل WebP پشتیبانی نمی‌کند؛ با Chrome یا Firefox به‌روز امتحان کنید.');
   if(!best||blob.size<best.size)best=blob;
   if(blob.size<=profile.target)break;
  }
  if(!best)throw new Error('فشرده‌سازی تصویر انجام نشد.');
  if(w===size.width&&h===size.height&&file.size<=best.size)return {...size,file,originalBytes:file.size};
  return {...size,file:new File([best],displayFileName(file.name,'webp'),{type:'image/webp'}),originalBytes:file.size};
 }finally{URL.revokeObjectURL(url);canvas.width=0;canvas.height=0;}
}
export function imageReduction(before:number,after:number):string{
 const kb=(n:number)=>Math.round(n/1024).toLocaleString('fa-IR');
 return kb(before)+' به '+kb(after)+' کیلوبایت'+(before>after?' (کاهش '+Math.round((1-after/before)*100).toLocaleString('fa-IR')+'٪)':'');
}
