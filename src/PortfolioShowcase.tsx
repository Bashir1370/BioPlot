import { CSSProperties, useEffect, useRef, useState } from 'react';
import { HomeIcon } from './HomeIcon';
import { loadPublishedShowcaseItems, ShowcaseItem, showcasePublicUrl } from './showcasePortfolio';
import './portfolio-showcase.css';

type Locale = 'en' | 'fa';
const AUTOPLAY_MS = 5200;
const MIN_RATIO = 0.62;
const MAX_RATIO = 2.6;

function safeImageRatio(image: HTMLImageElement) {
  if (!image.naturalWidth || !image.naturalHeight) return 1.65;
  return Math.min(MAX_RATIO, Math.max(MIN_RATIO, image.naturalWidth / image.naturalHeight));
}

export function PortfolioShowcase({ locale }: { locale: Locale }) {
  const [slides, setSlides] = useState<ShowcaseItem[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [retry, setRetry] = useState(0);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [ratios, setRatios] = useState<Record<string, number>>({});
  const pointerStart = useRef<number | null>(null);


  // Fetch only six small metadata records on mount, without an intersection gate.
  // Browser-native lazy loading still defers non-active image downloads.
  useEffect(() => {
    let cancelled = false;
    let inFlight = false;
    let lastSuccess = 0;
    async function load() {
      if (inFlight || (lastSuccess && Date.now() - lastSuccess < 60_000)) return;
      inFlight = true;
      try {
        const next = await loadPublishedShowcaseItems();
        if (!cancelled) {
          lastSuccess = Date.now();
          setSlides(next);
          setActive(current => next.length ? Math.min(current, next.length - 1) : 0);
          setStatus('ready');
        }
      } catch {
        if (!cancelled) setStatus('error');
      } finally {
        inFlight = false;
      }
    }
    void load();
    const refresh = () => void load();
    window.addEventListener('focus', refresh);
    window.addEventListener('online', refresh);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', refresh);
      window.removeEventListener('online', refresh);
    };
  }, [retry]);

  useEffect(() => {
    if (paused || slides.length < 2 || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => setActive(current => (current + 1) % slides.length), AUTOPLAY_MS);
    return () => window.clearInterval(timer);
  }, [paused, slides.length]);

  const previous = () => setActive(current => (current - 1 + slides.length) % slides.length);
  const next = () => setActive(current => (current + 1) % slides.length);
  const title = locale === 'fa' ? 'نمونه‌کارهای طراحی شکل علمی' : 'Scientific figure design examples';
  const previousLabel = locale === 'fa' ? 'تصویر قبلی' : 'Previous image';
  const nextLabel = locale === 'fa' ? 'تصویر بعدی' : 'Next image';

  const current = slides[active];
  const currentTitle = locale === 'fa' ? current?.titleFa : current?.titleEn;
  const currentDescription = locale === 'fa' ? current?.descriptionFa : current?.descriptionEn;
  if (status === 'ready' && !slides.length) return <div id="portfolio" className="portfolio-showcase-load-anchor" style={{height:1}}/>;
  return <section id="portfolio" className="portfolio-showcase home-section" aria-labelledby="portfolio-showcase-title" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocusCapture={() => setPaused(true)} onBlurCapture={() => setPaused(false)}>
      <div className="portfolio-showcase-heading">
        <h2 id="portfolio-showcase-title">{title}</h2>
        {slides.length > 1 && <div className="portfolio-showcase-controls" aria-label={locale === 'fa' ? 'کنترل نمونه‌کارها' : 'Design examples carousel controls'}>
          <button type="button" onClick={previous} aria-label={previousLabel}><HomeIcon name="arrow"/></button>
          <button type="button" onClick={next} aria-label={nextLabel}><HomeIcon name="arrow"/></button>
        </div>}
      </div>

      {status === 'loading' && <p className="portfolio-status" role="status">{locale === 'fa' ? 'در حال دریافت نمونه‌کارها…' : 'Loading design examples…'}</p>}
      {status === 'error' && <div className="portfolio-status" role="status">{locale === 'fa' ? 'دریافت نمونه‌کارها کامل نشد.' : 'Design examples could not be refreshed.'} <button type="button" onClick={() => {setStatus('loading'); setRetry(n => n + 1);}}>{locale === 'fa' ? 'تلاش دوباره' : 'Try again'}</button></div>}
      {slides.length > 0 && <div className="portfolio-squeeze" role="region" aria-roledescription="carousel" onPointerDown={event => { pointerStart.current = event.clientX; }} onPointerUp={event => {
        if (pointerStart.current === null) return;
        const delta = event.clientX - pointerStart.current;
        pointerStart.current = null;
        if (Math.abs(delta) < 44) return;
        const moveNext = locale === 'fa' ? delta > 0 : delta < 0;
        moveNext ? next() : previous();
      }}>
        {slides.map((slide, index) => {
          const isActive = index === active;
          const style = { '--slide-ratio': String(ratios[slide.id] ?? 1.65) } as CSSProperties;
          const imageTitle = locale === 'fa' ? slide.titleFa : slide.titleEn;
          const imageAlt = (locale === 'fa' ? slide.altFa : slide.altEn) || imageTitle || (locale === 'fa' ? 'نمونه‌کار طراحی علمی' : 'Scientific design example');
          return <button type="button" key={slide.id} style={style} className={`portfolio-slide ${isActive ? 'active' : ''}`} aria-label={imageTitle || imageAlt} aria-current={isActive ? 'true' : undefined} onClick={() => setActive(index)}>
            <img src={showcasePublicUrl(slide.storagePath)} alt={imageAlt} loading="lazy" decoding="async" onLoad={event => {
              const ratio = safeImageRatio(event.currentTarget);
              setRatios(current => current[slide.id] === ratio ? current : { ...current, [slide.id]: ratio });
            }}/>
          </button>;
        })}
      </div>}
      {(currentTitle || currentDescription) && <div className="portfolio-caption">
        {currentTitle && <h3>{currentTitle}</h3>}
        {currentDescription && <p>{currentDescription}</p>}
      </div>}
    </section>;
}
