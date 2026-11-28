import { useEffect, useState, type FormEvent } from 'react';
import { loadHomeContent, saveHomeContent, type HomeContent } from './homeContent';
import { HOME_BANNER_DEFAULTS, HOME_BANNER_FIELDS, normalizeHomeBanner } from './homeBannerContent';
import { HOME_BRAND_INTRO_DEFAULTS, HOME_BRAND_INTRO_FIELDS, normalizeHomeBrandIntro } from './homeBrandIntroContent';
import './admin-home-text.css';
const labels = { title: 'عنوان اصلی بنر', subtitle: 'متن زیر عنوان', primaryText: 'متن دکمه سفارش طراحی', secondaryText: 'متن دکمه نمونه‌کارها' };
const introLabels = {eyebrow: 'متن بالای عنوان معرفی', title: 'جمله معرفی برند', description: 'توضیح کوتاه معرفی برند'};
export function AdminHomeBanner() {
  const [content, setContent] = useState<HomeContent | null>(null);
  const [locale, setLocale] = useState<'fa' | 'en'>('fa');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const load = () => {
    setMessage('');
    void loadHomeContent().then(next => setContent({...next, banner: normalizeHomeBanner(next.banner), brandIntro: normalizeHomeBrandIntro(next.brandIntro)}))
      .catch(() => setMessage('دریافت متن بنر انجام نشد؛ دوباره تلاش کنید.'));
  };
  useEffect(load, []);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!content?.banner || !content.brandIntro) return;
    setBusy(true); setMessage('');
    try {
      // Refresh the legacy text before saving, preserving edits in its archived panel.
      const latest = await loadHomeContent();
      await saveHomeContent({...latest, banner: content.banner, brandIntro: content.brandIntro});
      setMessage('نوشته‌های فارسی و انگلیسی بنر و معرفی برند ذخیره شدند.');
    } catch { setMessage('ذخیره انجام نشد؛ تغییرات شما در فرم باقی مانده‌اند.'); }
    finally { setBusy(false); }
  };
  return <section className="admin-template-hero admin-home-text">
    <div className="admin-template-hero-head"><div><span>HOME CONTENT</span><h2>بنر اصلی و معرفی برند</h2><p>متن بنر و بخش مستقل «بیوپلات؛ از ایده پژوهشی تا تصویر علمی» را برای هر زبان جداگانه ویرایش کنید.</p></div><a href="/" target="_blank" rel="noreferrer">مشاهده صفحه</a></div>
    {message && <p role="status">{message}</p>}
    {!content?.banner || !content.brandIntro ? <button onClick={load}>دریافت محتوای صفحه اصلی</button> : <form onSubmit={submit}>
      <div className="home-text-languages">{(['fa','en'] as const).map(lang => <button key={lang} type="button" aria-pressed={locale === lang} onClick={() => setLocale(lang)}>{lang === 'fa' ? 'فارسی' : 'English'}</button>)}</div>
      <fieldset disabled={busy}><div className="home-text-fields">{HOME_BANNER_FIELDS.map(key => <label key={key}><span>{labels[key]}</span><textarea rows={key === 'title' ? 3 : 2} maxLength={2000} dir={locale === 'fa' ? 'rtl' : 'ltr'} value={content.banner![locale][key]} onChange={event => {
        setMessage('');
        setContent({...content, banner: {...content.banner!, [locale]: {...content.banner![locale], [key]: event.target.value}}});
      }}/></label>)}</div>
      <div className="home-text-fields" style={{marginTop: 28, paddingTop: 24, borderTop: '1px solid #dce6e9'}}>
        <div style={{gridColumn:'1 / -1'}}>
          <h3 style={{margin: '0 0 5px'}}>معرفی مستقل برند در Home</h3>
          <p style={{margin: '0 0 13px', color: '#617d84'}}>این بخش بعد از بنر اصلی نمایش داده می‌شود. ویرایش آن تصویر، تیتر یا دکمه‌های بنر را تغییر نمی‌دهد.</p>
        </div>
        {HOME_BRAND_INTRO_FIELDS.map(key => <label key={key}>
          <span>{introLabels[key]}</span>
          <textarea rows={key === 'description' ? 4 : 2} maxLength={2000} dir={locale === 'fa' ? 'rtl' : 'ltr'}
            value={content.brandIntro![locale][key]}
            onChange={event => {
              setMessage('');
              setContent({...content, brandIntro: {...content.brandIntro!, [locale]: {...content.brandIntro![locale], [key]: event.target.value}}});
            }}/>
        </label>)}
      </div>
      <div className="home-text-actions"><button type="submit">{busy ? 'در حال ذخیره…' : 'ذخیره بنر و معرفی برند'}</button><button type="button" onClick={() => {
        setContent({...content, banner: {...content.banner!, [locale]: {...HOME_BANNER_DEFAULTS[locale]}}});
        setMessage('متن پیشنهادی بازیابی شد؛ برای اعمال، ذخیره کنید.');
      }}>بازیابی متن بنر این زبان</button><button type="button" onClick={() => {
        setContent({...content, brandIntro: {...content.brandIntro!, [locale]: {...HOME_BRAND_INTRO_DEFAULTS[locale]}}});
        setMessage('متن پیشنهادی معرفی برند بازیابی شد؛ برای اعمال، ذخیره کنید.');
      }}>بازیابی متن معرفی برند</button></div></fieldset>
    </form>}
  </section>;
}
