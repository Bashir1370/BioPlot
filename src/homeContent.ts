import {normalizeHomeBanner, HOME_BANNER_FIELDS, type HomeBannerContent} from './homeBannerContent';
import {normalizeHomeBrandIntro, HOME_BRAND_INTRO_FIELDS, type HomeBrandIntroContent} from './homeBrandIntroContent';
import { supabase } from './supabaseClient';
export const HOME_TEXT_FIELDS = ['eyebrow','title','highlight','description','primaryText','secondaryText','socialProof'] as const;
export type HomeText = Record<typeof HOME_TEXT_FIELDS[number], string>;
export const HOME_FONT_FAMILIES = ['vazirmatn','inter'] as const;
export type HomeFontFamily = typeof HOME_FONT_FAMILIES[number];
export const HOME_FONT_OPTIONS: {value:HomeFontFamily;label:string}[] = [
 {value:'vazirmatn',label:'وزیرمتن — فارسی خوانا و حرفه‌ای'},
 {value:'inter',label:'Inter — مدرن و خوانا'},
];
export const HOME_FONT_STACKS: Record<HomeFontFamily,string> = {
 vazirmatn:'"Vazirmatn Variable",sans-serif',
 inter:'"Inter Variable","Vazirmatn Variable",sans-serif',
};
export type HomeLocaleContent = HomeText & {fontFamily:HomeFontFamily};
export type HomeContent = Record<'en'|'fa', HomeLocaleContent> & {banner?: HomeBannerContent; brandIntro?: HomeBrandIntroContent; servicePages?: Record<string, Record<string,string>>};

// Empty copy is intentional: the Home page only shows text saved by an admin.
export const HOME_TEXT_DEFAULTS: HomeContent = {
 en: {eyebrow:'',title:'',highlight:'',description:'',primaryText:'',secondaryText:'',socialProof:'',fontFamily:'inter'},
 fa: {eyebrow:'',title:'',highlight:'',description:'',primaryText:'',secondaryText:'',socialProof:'',fontFamily:'vazirmatn'},
};

const LEGACY_HOME_COPY: Record<'en'|'fa', Partial<HomeText>[]> = {
 en: [
  {eyebrow:'SCIENTIFIC FIGURE DESIGN',title:'Turn your research idea',highlight:'into a clear scientific figure.',description:'Design it yourself in the BioPlot Studio, or submit a design request for support from a specialist. Follow your work and order updates through your account.',primaryText:'Design in the Studio',secondaryText:'Request a design',socialProof:'Editable vector tools · Custom design service · Order tracking'},
  {eyebrow:'BIOPLOT FIGURE STUDIO',title:'Your science.',highlight:'Clearly illustrated.',description:'Turn complex biology into clear, editable, publication-ready figures. One focused workspace for your next discovery.',primaryText:'Create scientific figure',secondaryText:'My dashboard',socialProof:'Native vector export · Structured autosave · Persian + English'},
 ],
 fa: [
  {eyebrow:'خدمات طراحی شکل علمی',title:'ایدهٔ پژوهشی‌ات را',highlight:'به شکل علمی تبدیل کن',description:'خودت در استودیوی BioPlot طراحی کن، یا درخواست طراحی ثبت کن تا طراح متخصص در کنارت باشد. روند کار و به‌روزرسانی سفارش را از حساب کاربری‌ات دنبال کن.',primaryText:'شروع طراحی در استودیو',secondaryText:'ثبت درخواست طراحی',socialProof:'ابزارهای وکتور قابل‌ویرایش · طراحی سفارشی · پیگیری سفارش'},
  {eyebrow:'BIOPLOT FIGURE STUDIO',title:'علم شما؛',highlight:'روشن و تماشایی.',description:'ایده‌های پیچیده زیستی را به شکل‌هایی روشن، قابل‌ویرایش و آماده انتشار تبدیل کن؛ در یک فضای طراحی علمی.',primaryText:'ساخت شکل علمی',secondaryText:'داشبورد من',socialProof:'خروجی وکتور واقعی · ذخیره ساختاریافته · فارسی + انگلیسی'},
 ],
};
export function normalizeHomeContent(value: unknown): HomeContent {
 const input = value as Partial<HomeContent> | null;
 const normalized: HomeContent = Object.fromEntries((['en','fa'] as const).map(locale => {
  const text = Object.fromEntries(HOME_TEXT_FIELDS.map(key => {
   const stored = input?.[locale]?.[key];
   if (typeof stored !== 'string') return [key, HOME_TEXT_DEFAULTS[locale][key]];
   const legacyDefault = LEGACY_HOME_COPY[locale].some(copy => copy[key] === stored)
     || key === 'secondaryText' && ['Browse templates','مشاهده قالب‌ها'].includes(stored);
   return [key, legacyDefault ? HOME_TEXT_DEFAULTS[locale][key] : stored];
  })) as HomeText;
  const storedFont = input?.[locale]?.fontFamily;
  const fontFamily = typeof storedFont === 'string' && (HOME_FONT_FAMILIES as readonly string[]).includes(storedFont)
   ? storedFont as HomeFontFamily
   : HOME_TEXT_DEFAULTS[locale].fontFamily;
  return [locale,{...text,fontFamily}];
 })) as Record<'en'|'fa', HomeLocaleContent>;
 if(input?.banner !== undefined) normalized.banner = normalizeHomeBanner(input.banner);
 // Keep the editable introduction separate from the existing hero banner.
 if(input?.brandIntro !== undefined) normalized.brandIntro = normalizeHomeBrandIntro(input.brandIntro);
 // Preserve service landing-page CMS copy when the existing Home banner admin saves.
 // Without this, normalizing Home content would silently erase service edits.
 if(input?.servicePages && typeof input.servicePages === 'object' && !Array.isArray(input.servicePages)) {
  normalized.servicePages = Object.fromEntries(Object.entries(input.servicePages)
   .filter(([key,value]) => /^[a-z-]+:(fa|en)$/.test(key) && value && typeof value === 'object' && !Array.isArray(value))
   .map(([key,value]) => [key,Object.fromEntries(Object.entries(value)
     .filter(([field,text]) => /^[a-zA-Z0-9]+$/.test(field) && typeof text === 'string' && text.length <= 4000))]));
 }
 return normalized;
}
export async function loadHomeContent(): Promise<HomeContent> {
 const {data,error} = await supabase.from('home_hero_content').select('content').eq('id',1).maybeSingle();
 if(error) throw error;
 return normalizeHomeContent(data?.content);
}
export async function saveHomeContent(content: HomeContent) {
 for(const locale of ['en','fa'] as const) for(const key of HOME_TEXT_FIELDS) {
  if(typeof content[locale][key] !== 'string' || content[locale][key].length > 2000) throw new Error('حداکثر طول هر متن ۲۰۰۰ کاراکتر است.');
 }
 if(content.banner) for(const locale of ['en','fa'] as const) for(const key of HOME_BANNER_FIELDS) {
  if(typeof content.banner[locale][key] !== 'string' || content.banner[locale][key].length > 2000) throw new Error('حداکثر طول هر متن ۲۰۰۰ کاراکتر است.');
 }
 if(content.brandIntro) for(const locale of ['en','fa'] as const) for(const key of HOME_BRAND_INTRO_FIELDS) {
  if(typeof content.brandIntro[locale]?.[key] !== 'string' || content.brandIntro[locale][key].length > 2000) throw new Error('حداکثر طول هر متن معرفی برند ۲۰۰۰ کاراکتر است.');
 }
 const {data:auth,error:authError}=await supabase.auth.getUser();
 if(authError || !auth.user) throw new Error('برای ذخیره وارد حساب مدیر شوید.');
 const {error}=await supabase.from('home_hero_content').upsert({id:1,content:normalizeHomeContent(content),updated_by:auth.user.id,updated_at:new Date().toISOString()},{onConflict:'id'});
 if(error) throw error;
}
