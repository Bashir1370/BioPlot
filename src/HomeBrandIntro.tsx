import { useEffect, useState } from 'react';
import { loadHomeContent } from './homeContent';
import {
  HOME_BRAND_INTRO_DEFAULTS,
  normalizeHomeBrandIntro,
  type HomeBrandIntroContent,
} from './homeBrandIntroContent';
import './home-brand-intro.css';

/** A restrained, editable brand introduction between the existing hero and services. */
export function HomeBrandIntro({locale}: {locale: 'fa' | 'en'}) {
  const [content, setContent] = useState<HomeBrandIntroContent>(HOME_BRAND_INTRO_DEFAULTS);

  useEffect(() => {
    let active = true;
    const refresh = () => {
      void loadHomeContent()
        .then(data => {
          if (active) setContent(normalizeHomeBrandIntro(data.brandIntro));
        })
        .catch(() => { /* Keep the published bilingual introduction if CMS is unavailable. */ });
    };
    refresh();
    window.addEventListener('focus', refresh);
    return () => { active = false; window.removeEventListener('focus', refresh); };
  }, []);

  const copy = content[locale];
  return <section
    className="home-brand-intro"
    aria-labelledby="home-brand-intro-title"
    lang={locale}
    dir={locale === 'fa' ? 'rtl' : 'ltr'}
  >
    <div className="home-brand-intro-inner">
      {copy.eyebrow && <span className="home-brand-intro-eyebrow">{copy.eyebrow}</span>}
      {copy.title && <h2 id="home-brand-intro-title">{copy.title}</h2>}
      {copy.description && <p>{copy.description}</p>}
    </div>
  </section>;
}
